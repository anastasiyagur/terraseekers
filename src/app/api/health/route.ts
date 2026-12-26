import { connection } from "next/server";
import { createServerClient } from "@/lib/supabase/server";

/** Says whether the database is reachable, without revealing any data or error details. */
export async function GET() {
  await connection(); // check on every request, never at build time
  try {
    const { error } = await createServerClient().from("countries").select("code").limit(1);
    if (error) throw new Error(`${error.code}: ${error.message}`);
    return Response.json({ status: "ok" });
  } catch (cause) {
    console.error("Health check failed:", cause instanceof Error ? cause.message : cause);
    return Response.json(
      { error: { code: "DATABASE_UNAVAILABLE", message: "The database is not available." } },
      { status: 503 },
    );
  }
}
