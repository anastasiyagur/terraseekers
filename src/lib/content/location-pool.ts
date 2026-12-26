// The pool of candidate locations, kept in a file until the database exists (Phase 1).
// It holds GeoNames data and our own review decisions only. Do not add anything returned
// by Google (addresses, panorama IDs, imagery dates, panorama coordinates).

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

// auto_approved: has imagery and was added to the game without anyone looking at it.
export const STATUSES = [
  "unchecked",
  "no_imagery",
  "pending",
  "auto_approved",
  "approved",
  "rejected",
] as const;
export type Status = (typeof STATUSES)[number];

export type Candidate = {
  geonameId: number;
  town: string;
  countryCode: string;
  countryName: string;
  continent: string;
  latitude: number;
  longitude: number;
  population: number;
  /** A guess from town size, until a reviewer sets it. */
  difficulty: Difficulty;
  /** unchecked -> pending or no_imagery -> approved, auto_approved or rejected */
  status: Status;
  heading: number;
  pitch: number;
  note: string;
};

export type LocationPool = {
  source: { name: string; url: string; license: string };
  candidates: Candidate[];
};

export type Review = Pick<Candidate, "geonameId" | "status"> &
  Partial<Pick<Candidate, "difficulty" | "heading" | "pitch" | "note">>;

/** Returns the validated review, or null if anything in it is not allowed. */
export function parseReview(input: unknown): Review | null {
  if (typeof input !== "object" || input === null) return null;
  const { geonameId, status, difficulty, heading, pitch, note } = input as Record<string, unknown>;

  if (!Number.isSafeInteger(geonameId)) return null;
  if (!STATUSES.includes(status as Status)) return null;
  if (difficulty !== undefined && !DIFFICULTIES.includes(difficulty as Difficulty)) return null;
  if (heading !== undefined && !inRange(heading, 0, 360, true)) return null;
  if (pitch !== undefined && !inRange(pitch, -90, 90, false)) return null;
  if (note !== undefined && (typeof note !== "string" || note.length > 1000)) return null;

  const review = { geonameId, status, difficulty, heading, pitch, note };
  return Object.fromEntries(
    Object.entries(review).filter(([, value]) => value !== undefined),
  ) as Review;
}

function inRange(value: unknown, min: number, max: number, excludeMax: boolean): boolean {
  return (
    typeof value === "number" && value >= min && (excludeMax ? value < max : value <= max)
  );
}
