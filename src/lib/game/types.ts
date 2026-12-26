import type { Difficulty } from "@/lib/content/location-pool";

/** What the server sends the browser. Built by the game_state database function. */
export type GameState = {
  gameId: string;
  difficulty: Difficulty;
  status: "active" | "completed";
  totalRounds: number;
  score: number;
  round: Round;
  /** Only once the game is completed. */
  summary: RoundSummary[] | null;
};

export type Round = {
  id: string;
  number: number;
  stage: "country" | "town" | "done";
  view: View;
  guesses: { code: string; name: string; correct: boolean }[];
  guessesLeft: number;
  hints: { continent: string | null; population: number | null; firstLetter: string | null };
  countryPoints: number;
  townPoints: number;
  skipped: boolean;
  chosenTown: string | null;
  townOptions: string[] | null;
  /** The answer, once the country is guessed or the round is over. */
  country: Country | null;
  /** The answer, once the round is over. */
  town: string | null;
};

export type View = { latitude: number; longitude: number; heading: number; pitch: number };
export type Country = { code: string; name: string };
export type RoundSummary = {
  number: number;
  country: string;
  town: string;
  points: number;
  skipped: boolean;
};
