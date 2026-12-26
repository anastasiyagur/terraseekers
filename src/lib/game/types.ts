import type { Difficulty } from "@/lib/content/location-pool";

/** What the server sends the browser. Built by the game_state database function. */
export type GameState = {
  gameId: string;
  difficulty: Difficulty;
  timed: boolean;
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
  stage: "continent" | "country" | "town" | "done";
  view: View;
  /** Time left when the server answered. Null while the clock is not running. */
  msLeft: number | null;
  timedOut: boolean;
  chosenContinent: Continent | null;
  continentPoints: number;
  /** The answer, once the player has chosen a continent or the round is over. */
  continent: Continent | null;
  guesses: { code: string; name: string; correct: boolean }[];
  guessesLeft: number;
  hints: { population: number | null; firstLetter: string | null };
  countryPoints: number;
  townPoints: number;
  skipped: boolean;
  chosenTown: string | null;
  townOptions: string[] | null;
  /** The answer, once the country is guessed or the round is over. */
  country: { code: string; name: string } | null;
  /** The answer, once the round is over. */
  town: string | null;
};

export const CONTINENTS = {
  AF: "Africa",
  AS: "Asia",
  EU: "Europe",
  NA: "North & Central America",
  SA: "South America",
  OC: "Oceania",
};
export type Continent = keyof typeof CONTINENTS;

export type View = { latitude: number; longitude: number; heading: number; pitch: number };
/** A country in the search box. A few lie on two continents. */
export type Country = { code: string; name: string; continents: Continent[] };
export type RoundSummary = {
  number: number;
  country: string;
  town: string;
  points: number;
  continentRight: boolean;
  countryRight: boolean;
  townRight: boolean;
  skipped: boolean;
  timedOut: boolean;
};
