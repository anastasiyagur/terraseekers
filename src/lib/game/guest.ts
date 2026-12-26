import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { GameError } from "./errors";

// Players have no account. A random secret in a cookie proves which games are theirs.
const COOKIE = "terraseekers_guest";
const THIRTY_DAYS = 60 * 60 * 24 * 30;

/** The database stores only this hash, so a leak would not let anyone take over a game. */
function hash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function requireGuest(): Promise<string> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) throw new GameError("GAME_NOT_FOUND");
  return hash(token);
}

export async function getOrCreateGuest(): Promise<string> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value ?? randomBytes(32).toString("base64url");
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: THIRTY_DAYS,
  });
  return hash(token);
}
