// Runs the real migration on PGlite, a Postgres that runs inside Node.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { before, beforeEach, afterEach, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { LocationPool } from "../src/lib/content/location-pool.ts";
import { toLocationRows } from "../scripts/content-rows.mts";

const root = path.join(import.meta.dirname, "..");
const migrations = path.join(root, "supabase", "migrations");
const db = new PGlite();

before(async () => {
  // Copy Supabase's roles, with its most open default: every role gets every new table.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  `);
  for (const file of fs.readdirSync(migrations).sort()) {
    await db.exec(fs.readFileSync(path.join(migrations, file), "utf8"));
  }
});
beforeEach(async () => {
  await db.exec(`begin; set local role service_role;
    insert into countries values ('PT','Portugal','EU'),('ES','Spain','EU'),('FR','France','EU'),
      ('IT','Italy','EU'),('GR','Greece','EU');`);
});
afterEach(async () => void (await db.exec("rollback")));

async function addQuestion(options = ["PT", "ES", "FR", "IT"], explanation = "Tiled walls.") {
  const location = await db.query<{ id: string }>(
    `insert into locations (country_code, town, latitude, longitude, coverage_status, active, source, source_license)
     values ('PT','Porto',41.1,-8.6,'available',true,'test','test') returning id`,
  );
  const question = await db.query<{ id: string }>(
    "insert into questions (location_id, difficulty, explanation) values ($1,'easy',$2) returning id",
    [location.rows[0].id, explanation],
  );
  const id = question.rows[0].id;
  for (const code of options) await db.query("insert into question_options values ($1,$2)", [id, code]);
  return { id, locationId: location.rows[0].id };
}
const publish = (id: string) => db.query("update questions set status='published' where id=$1", [id]);

test("a complete question can be published, then retired", async () => {
  const { id } = await addQuestion();
  await publish(id);
  const { rows } = await db.query<{ published_at: Date }>("select published_at from questions where id=$1", [id]);
  assert.ok(rows[0].published_at);
  await db.query("update questions set status='retired' where id=$1", [id]);
});

test("three options are refused", async () => {
  await assert.rejects(publish((await addQuestion(["PT", "ES", "FR"])).id), /exactly four/);
});
test("five options are refused", async () => {
  await assert.rejects(publish((await addQuestion(["PT", "ES", "FR", "IT", "GR"])).id), /exactly four/);
});
test("options without the correct country are refused", async () => {
  await assert.rejects(publish((await addQuestion(["GR", "ES", "FR", "IT"])).id), /correct one/);
});
test("the same country twice is refused", async () => {
  await assert.rejects(addQuestion(["PT", "PT"]), /duplicate key/);
});
test("a blank explanation is refused", async () => {
  await assert.rejects(publish((await addQuestion(undefined, "  ")).id), /explanation/);
});
test("an inactive location is refused", async () => {
  const { id, locationId } = await addQuestion();
  await db.query("update locations set active=false where id=$1", [locationId]);
  await assert.rejects(publish(id), /active/);
});
test("a question cannot be created already published", async () => {
  const { locationId } = await addQuestion();
  await assert.rejects(
    db.query("insert into questions (location_id,difficulty,status) values ($1,'easy','published')", [locationId]),
    /start as drafts/,
  );
});

for (const [name, sql] of [
  ["edited", "update questions set explanation='x' where id=$1"],
  ["turned back into a draft", "update questions set status='draft' where id=$1"],
  ["edited while being retired", "update questions set status='retired', difficulty='hard' where id=$1"],
  ["deleted", "delete from questions where id=$1"],
  ["given another option", "insert into question_options values ($1,'GR')"],
  ["given a different option", "update question_options set country_code='GR' where question_id=$1 and country_code='ES'"],
  ["stripped of options", "delete from question_options where question_id=$1"],
] as const) {
  test(`a published question cannot be ${name}`, async () => {
    const { id } = await addQuestion();
    await publish(id);
    await assert.rejects(db.query(sql, [id]), /published|Only draft/i);
  });
}

test("a location used by a published question cannot move, but can be switched off", async () => {
  const { id, locationId } = await addQuestion();
  await publish(id);
  await db.query("update locations set active=false, heading=90 where id=$1", [locationId]);
  await assert.rejects(db.query("update locations set country_code='ES' where id=$1", [locationId]), /moved/);
});
test("a draft can be deleted along with its options", async () => {
  const { id } = await addQuestion();
  await db.query("delete from questions where id=$1", [id]);
  assert.equal((await db.query("select 1 from question_options")).rows.length, 0);
});
test("impossible coordinates are refused", async () => {
  await assert.rejects(
    db.query(`insert into locations (country_code,town,latitude,longitude,source,source_license)
      values ('PT','Nowhere',91,0,'t','t')`),
    /check constraint/,
  );
});

for (const role of ["anon", "authenticated"]) {
  for (const table of ["countries", "locations", "questions", "question_options"]) {
    test(`${role} cannot read ${table}`, async () => {
      await db.exec(`reset role; set local role ${role}`);
      await assert.rejects(db.query(`select * from ${table}`), /permission denied/);
    });
  }
}

test("the real location pool imports, and importing twice adds no copies", async () => {
  const pool: LocationPool = JSON.parse(
    fs.readFileSync(path.join(root, "content", "location-pool.json"), "utf8"),
  );
  for (const c of pool.candidates) {
    await db.query("insert into countries values ($1,$2,$3) on conflict do nothing", [c.countryCode, c.countryName, c.continent]);
  }
  const rows = toLocationRows(pool, pool.candidates);
  const columns = Object.keys(rows[0]).join(",");
  for (let run = 0; run < 2; run++) {
    await db.query(
      `insert into locations (${columns}) select ${columns} from json_populate_recordset(null::locations, $1)
       on conflict (geoname_id) do update set active = excluded.active`,
      [JSON.stringify(rows)],
    );
  }
  const { rows: found } = await db.query<{ n: number }>("select count(*)::int n from locations");
  assert.equal(found[0].n, rows.length);
});
