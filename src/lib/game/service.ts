import "server-only";
import { createServerClient } from "@/lib/supabase/server";
import { GameError } from "./errors";
import type { GameState } from "./types";

/** Runs one of the game functions from supabase/migrations. Each is a single transaction. */
export async function callGame(name: string, args: Record<string, string | boolean | null>): Promise<GameState> {
  const { data, error } = await createServerClient().rpc(name, args);
  // P0001 is an error raised on purpose by our own functions, with a code as its message.
  if (error?.code === "P0001") throw new GameError(error.message);
  if (error) throw new Error(`${name}: ${error.code} ${error.message}`);
  return data as GameState;
}
