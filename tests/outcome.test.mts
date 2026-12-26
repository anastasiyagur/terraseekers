import assert from "node:assert/strict";
import { test } from "node:test";
import { outcomeOf } from "../src/lib/game/outcome.ts";
import type { GameState, Round } from "../src/lib/game/types.ts";

const state = (round: Partial<Round>) =>
  ({
    round: { id: "r1", stage: "continent", guesses: [], continentPoints: 0, countryPoints: 0, townPoints: 0, skipped: false, ...round },
  }) as unknown as GameState;
const guess = { code: "FR", name: "France", correct: false };

test("each kind of move gets the right outcome", () => {
  const country = { stage: "country", continentPoints: 20 } as const;
  const town = { ...country, stage: "town", countryPoints: 80, guesses: [guess] } as const;
  const cases: [string, Partial<Round>, Partial<Round>, ReturnType<typeof outcomeOf>][] = [
    ["right continent", {}, country, "continent"],
    ["wrong continent", {}, { stage: "country" }, "wrong"],
    ["wrong country", country, { ...country, guesses: [guess] }, "wrong"],
    ["right country", country, { ...town, guesses: [guess] }, "country"],
    ["right town", { ...town, guesses: [guess] }, { ...town, guesses: [guess], stage: "done", townPoints: 100 }, "town"],
    ["wrong town", { ...town, guesses: [guess] }, { ...town, guesses: [guess], stage: "done" }, "wrong"],
    ["out of time", country, { ...country, stage: "done", timedOut: true }, "wrong"],
    ["skipped", country, { ...country, stage: "done", skipped: true }, null],
    ["repeated request", country, country, null],
    ["next round", { stage: "done" }, { id: "r2" }, null],
  ];
  for (const [name, before, after, expected] of cases) {
    assert.equal(outcomeOf(state(before), state(after)), expected, name);
  }
});
