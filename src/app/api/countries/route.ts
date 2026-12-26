import { connection } from "next/server";
import { errorResponse } from "@/lib/game/errors";
import { createServerClient } from "@/lib/supabase/server";

/** Every country a player can guess, for the search box. */
export async function GET() {
  await connection();
  try {
    const { data, error } = await createServerClient()
      .from("countries")
      .select("code, name")
      .order("name");
    if (error) throw new Error(`countries: ${error.code} ${error.message}`);
    return Response.json(data);
  } catch (cause) {
    return errorResponse(cause);
  }
}
