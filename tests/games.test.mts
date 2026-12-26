// Plays games against the real migrations, on a Postgres that runs inside Node.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { afterEach, before, beforeEach, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { GameState } from "../src/lib/game/types.ts";
import { distanceKm, pickWrongTowns } from "../scripts/wrong-towns.mts";

const migrations = path.join(import.meta.dirname, "..", "supabase", "migrations");
const db = new PGlite();
const ME = "my-hash";

before(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  `);
  for (const file of fs.readdirSync(migrations).sort()) {
    await db.exec(fs.readFileSync(path.join(migrations, file), "utf8"));
  }
});

// Six countries with a place each, plus six more to use as wrong guesses.
beforeEach(async () => {
  await db.exec("begin; set local role service_role;");
  for (let i = 0; i < 12; i++) {
    const code = `A${String.fromCharCode(65 + i)}`;
    await db.query("insert into countries values ($1,$2,'EU')", [code, `Country ${code}`]);
    if (i >= 6) continue;
    await db.query(
      `insert into locations (country_code, town, latitude, longitude, population, coverage_status,
         active, suggested_difficulty, wrong_towns, source, source_license)
       values ($1,$2,$3,0,517802,'available',true,'easy',$4,'t','t')`,
      [code, `Town ${code}`, i, [`${code} x`, `${code} y`, `${code} z`]],
    );
  }
});
afterEach(async () => void (await db.exec("rollback")));

async function call(name: string, ...args: (string | null)[]): Promise<GameState> {
  const marks = args.map((_, i) => `$${i + 1}`).join(",");
  const { rows } = await db.query<{ state: GameState }>(`select ${name}(${marks}) state`, args);
  return rows[0].state;
}
/** Expects a refusal, without spoiling the test's transaction. */
async function refused(code: string, name: string, ...args: (string | null)[]) {
  await db.exec("savepoint s");
  await assert.rejects(call(name, ...args), new RegExp(code));
  await db.exec("rollback to savepoint s");
}
const start = () => call("start_game", ME, "easy");
const guess = (g: GameState, code: string) => call("guess_country", g.gameId, ME, g.round.id, code);
const town = (g: GameState, name: string) => call("guess_town", g.gameId, ME, g.round.id, name);
const next = (g: GameState) => call("next_round", g.gameId, ME, g.round.id);
async function answer(g: GameState) {
  const { rows } = await db.query<{ code: string; town: string }>(
    "select country_code code, town from game_rounds where id=$1",
    [g.round.id],
  );
  return rows[0];
}
const wrongCodes = ["AG", "AH", "AI", "AJ", "AK", "AL"];

test("a perfect game scores 1000 over five different countries", async () => {
  let game = await start();
  const seen = new Set<string>();
  for (let i = 1; i <= 5; i++) {
    assert.equal(game.round.number, i);
    const { code, town: name } = await answer(game);
    seen.add(code);
    game = await guess(game, code);
    assert.equal(game.round.countryPoints, 100);
    assert.equal(new Set(game.round.townOptions).size, 4);
    game = await town(game, name);
    assert.equal(game.score, i * 200);
    if (i < 5) game = await next(game);
  }
  assert.equal(game.status, "completed");
  assert.equal(game.summary?.length, 5);
  assert.equal(seen.size, 5);
  assert.equal((await next(game)).round.number, 5);
});

test("later guesses earn less and unlock hints one at a time", async () => {
  let game = await start();
  const { code } = await answer(game);
  const hints = () => Object.values(game.round.hints).filter((h) => h !== null).length;
  for (let misses = 0; misses < 4; misses++) {
    assert.equal(hints(), Math.min(misses, 3));
    assert.equal(game.round.guessesLeft, 5 - misses);
    game = await guess(game, wrongCodes[misses]);
  }
  assert.equal(game.round.hints.population, 520000);
  game = await guess(game, code);
  assert.equal(game.round.countryPoints, 20);
});

test("five misses end the round with no points and show the answer", async () => {
  let game = await start();
  const expected = await answer(game);
  for (const code of wrongCodes.slice(0, 5)) game = await guess(game, code);
  assert.equal(game.round.stage, "done");
  assert.equal(game.score, 0);
  assert.equal(game.round.country?.code, expected.code);
  assert.equal(game.round.town, expected.town);
  assert.equal(game.round.townOptions, null);
  await refused("COUNTRY_ALREADY_DECIDED", "guess_country", game.gameId, ME, game.round.id, expected.code);
});

test("the answer never appears before it is due", async () => {
  let game = await start();
  const { code, town: name } = await answer(game);
  game = await guess(game, "AG");
  for (const secret of [`"${code}"`, `Country ${code}`, name]) {
    assert.ok(!JSON.stringify(game).includes(secret), secret);
  }
  assert.equal(game.summary, null);
  game = await guess(game, code);
  assert.equal(game.round.town, null, "the town stays hidden while it is being guessed");
});

test("a wrong town keeps the country points, and cannot be changed", async () => {
  let game = await start();
  const { code, town: name } = await answer(game);
  game = await guess(game, code);
  const wrong = game.round.townOptions!.find((t) => t !== name)!;
  game = await town(game, wrong);
  assert.equal(game.score, 100);
  await refused("TOWN_NOT_OPEN", "guess_town", game.gameId, ME, game.round.id, name);
  assert.equal((await town(game, wrong)).score, 100);
});

test("repeating a request never counts twice", async () => {
  let game = await start();
  const { code, town: name } = await answer(game);
  await guess(game, "AG");
  assert.equal((await guess(game, "AG")).round.guessesLeft, 4);
  await guess(game, code);
  assert.equal((await guess(game, code)).score, 80);
  await town(game, name);
  game = await town(game, name);
  assert.equal(game.score, 180);
  await next(game);
  assert.equal((await next(game)).round.number, 2);
});

test("moves out of order are refused", async () => {
  const game = await start();
  const round = game.round.id;
  await refused("TOWN_NOT_OPEN", "guess_town", game.gameId, ME, round, "Town AA");
  await refused("ROUND_NOT_FINISHED", "next_round", game.gameId, ME, round);
  await refused("UNKNOWN_COUNTRY", "guess_country", game.gameId, ME, round, "ZZ");
  await refused("UNKNOWN_COUNTRY", "guess_country", game.gameId, ME, round, null);
  const { rows } = await db.query<{ id: string }>("select id from game_rounds where round_number=2");
  await refused("WRONG_ROUND", "guess_country", game.gameId, ME, rows[0].id, "AA");
  await refused("WRONG_ROUND", "skip_round", game.gameId, ME, rows[0].id);
  const open = await guess(game, (await answer(game)).code);
  await refused("UNKNOWN_TOWN", "guess_town", open.gameId, ME, round, "Atlantis");
});

test("skipping is safe to repeat and works on the last round", async () => {
  let game = await start();
  for (let i = 1; i <= 5; i++) {
    await call("skip_round", game.gameId, ME, game.round.id);
    game = await call("skip_round", game.gameId, ME, game.round.id);
    assert.ok(game.round.skipped);
    if (i < 5) game = await next(game);
  }
  assert.equal(game.status, "completed");
  assert.equal(game.score, 0);
});

test("nobody else can see or play my game, and it expires", async () => {
  const game = await start();
  await refused("GAME_NOT_FOUND", "get_game", game.gameId, "other-hash");
  await refused("GAME_NOT_FOUND", "guess_country", game.gameId, "other-hash", game.round.id, "AA");
  assert.deepEqual(await call("get_game", game.gameId, ME), game, "refreshing changes nothing");
  await db.query("update games set expires_at = now() - interval '1 minute'");
  await refused("GAME_NOT_FOUND", "get_game", game.gameId, ME);
});

test("a game cannot start with a bad level or too few places, and leaves nothing behind", async () => {
  await refused("INVALID_DIFFICULTY", "start_game", ME, "extreme");
  await refused("INVALID_DIFFICULTY", "start_game", ME, null);
  await refused("NOT_ENOUGH_LOCATIONS", "start_game", ME, "hard");
  assert.equal((await db.query("select 1 from games")).rows.length, 0);
});

test("editing a place does not change a game in progress", async () => {
  const game = await start();
  await db.query("update locations set town='Moved', wrong_towns='{}', latitude=80");
  assert.deepEqual(await call("get_game", game.gameId, ME), game);
});

for (const role of ["anon", "authenticated"]) {
  test(`${role} cannot use the game tables or functions`, async () => {
    const game = await start();
    await db.exec(`reset role; set local role ${role}`);
    for (const sql of [
      "select * from games",
      "select * from game_rounds",
      "select * from round_guesses",
      "select start_game('x','easy')",
      `select game_state('${game.gameId}')`,
      `select get_game('${game.gameId}','${ME}')`,
    ]) {
      await db.exec("savepoint s");
      await assert.rejects(db.query(sql), /permission denied/, sql);
      await db.exec("rollback to savepoint s");
    }
  });
}

test("wrong towns are in the same country, similar in size, not nearby, and stable", () => {
  const place = (geonameId: number, town: string, latitude: number, population: number, countryCode = "PT") =>
    ({ geonameId, town, countryCode, latitude, longitude: 0, population });
  const answerTown = place(1, "Answer", 0, 1000);
  const towns = [
    answerTown,
    place(2, "Next door", 0.1, 1000),
    place(3, "Answer", 5, 1000),
    place(4, "Abroad", 5, 1000, "ES"),
    ...Array.from({ length: 12 }, (_, i) => place(10 + i, `Similar ${i}`, 5 + i, 1100)),
    place(99, "Huge", 30, 9_000_000),
  ];
  const picked = pickWrongTowns(answerTown, towns);
  assert.equal(new Set(picked).size, 3);
  assert.ok(picked.every((name) => name.startsWith("Similar")));
  assert.deepEqual(pickWrongTowns(answerTown, [...towns].reverse()), picked);
  assert.equal(pickWrongTowns(answerTown, towns.slice(0, 4)).length, 0);
  assert.ok(Math.abs(distanceKm(place(1, "a", 0, 1), place(2, "b", 1, 1)) - 111.2) < 0.1);
});
