import type { GameState } from "./types";

export type Outcome = "continent" | "country" | "town" | "wrong";

/** What the last move achieved, or null if it was not an answer (such as skipping). */
export function outcomeOf(before: GameState, after: GameState): Outcome | null {
  const [was, now] = [before.round, after.round];
  if (was.id !== now.id || now.skipped) return null;
  if (now.townPoints > was.townPoints) return "town";
  if (now.countryPoints > was.countryPoints) return "country";
  if (now.continentPoints > was.continentPoints) return "continent";
  const answered = now.stage !== was.stage || now.guesses.length > was.guesses.length;
  return answered ? "wrong" : null;
}
