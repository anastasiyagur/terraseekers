import { connection } from "next/server";
import { errorResponse } from "@/lib/game/errors";
import { createServerClient } from "@/lib/supabase/server";

/** Every country a player can guess, for the search box. */
export async function GET() {
  await connection();
  try {
    const { data, error } = await createServerClient()
      .from("countries")
      .select("code, name, continent, also_continent")
      .order("name");
    if (error) throw new Error(`countries: ${error.code} ${error.message}`);
    return Response.json(
      data.map(({ code, name, continent, also_continent }) => ({
        code,
        name,
        continents: also_continent ? [continent, also_continent] : [continent],
      })),
      // The host answers repeat visits itself, so they do not reach the database.
      { headers: { "Cache-Control": "public, max-age=0, s-maxage=3600" } },
    );
  } catch (cause) {
    return errorResponse(cause);
  }
}
