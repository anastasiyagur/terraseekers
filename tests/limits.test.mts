// Daily limits, against the real migrations.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { afterEach, before, beforeEach, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { networkOf } from "../src/lib/game/address.ts";

const migrations = path.join(import.meta.dirname, "..", "supabase", "migrations");
const db = new PGlite();

before(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  `);
  for (const file of fs.readdirSync(migrations).sort()) {
    await db.exec(fs.readFileSync(path.join(migrations, file), "utf8"));
  }
  for (let i = 0; i < 5; i++) {
    const code = `A${String.fromCharCode(65 + i)}`;
    await db.query("insert into countries values ($1,$1,'EU')", [code]);
    await db.query(
      `insert into locations (country_code, town, latitude, longitude, coverage_status, active,
         suggested_difficulty, wrong_towns, source, source_license)
       values ($1,$1,$2,0,'available',true,'easy','{x,y,z}','t','t')`,
      [code, i],
    );
  }
});
beforeEach(async () => {
  await db.exec("begin; update usage_limits set games_per_day = case name when 'site' then 5 else 3 end; set local role service_role;");
});
afterEach(async () => void (await db.exec("rollback")));

const start = (network: string | null, difficulty = "easy") =>
  db.query("select start_limited_game('me',$1,true,$2)", [difficulty, network]);
async function refused(code: string, network: string | null, difficulty?: string) {
  await db.exec("savepoint s");
  await assert.rejects(start(network, difficulty), new RegExp(code));
  await db.exec("rollback to savepoint s");
}
const count = async (sql: string) => (await db.query<{ n: number }>(`select (${sql})::int n`)).rows[0].n;

test("one connection is stopped at its limit, and others can still play", async () => {
  for (let i = 0; i < 3; i++) await start("home");
  await refused("TOO_MANY_GAMES", "home");
  await start("school");
  assert.equal(await count("select count(*) from games"), 4);
});

test("the whole site stops at its limit, also for new connections", async () => {
  for (let i = 0; i < 5; i++) await start(`home-${i}`);
  await refused("SITE_LIMIT_REACHED", "someone-new");
  await refused("SITE_LIMIT_REACHED", null);
});

test("a game that fails to start is not counted", async () => {
  await refused("INVALID_DIFFICULTY", "home", "silly");
  assert.equal(await count("select count(*) from usage_counts"), 0);
});

test("a new day starts from zero and forgets old addresses", async () => {
  for (let i = 0; i < 3; i++) await start("home");
  await db.exec("update usage_counts set day = day - 1");
  await start("home");
  assert.equal(await count("select games from usage_counts where counter='home'"), 1);
  assert.equal(await count("select count(*) from usage_counts where counter='site'"), 2);
});

test("players cannot read or change the limits", async () => {
  await db.exec("reset role; set local role anon;");
  for (const sql of ["select * from usage_limits", "select * from usage_counts", "select start_limited_game('a','easy',true,null)"]) {
    await db.exec("savepoint s");
    await assert.rejects(db.query(sql), /permission denied/);
    await db.exec("rollback to savepoint s");
  }
});

test("addresses from one home count as one connection", () => {
  assert.equal(networkOf("203.0.113.7"), "203.0.113.7");
  assert.equal(networkOf("::ffff:203.0.113.7"), "203.0.113.7");
  assert.equal(networkOf("2001:db8:1:2:aaaa::1"), networkOf("2001:0DB8:0001:0002:bbbb:cccc:dddd:eeee"));
  assert.equal(networkOf("2001:db8::1"), "2001:db8:0:0");
  assert.notEqual(networkOf("2001:db8:1:2::1"), networkOf("2001:db8:1:3::1"));
});
