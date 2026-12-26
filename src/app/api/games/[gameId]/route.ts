import { errorResponse } from "@/lib/game/errors";
import { requireGuest } from "@/lib/game/guest";
import { requireUuid } from "@/lib/game/request";
import { callGame } from "@/lib/game/service";

/** Returns the current state, so a page refresh can carry on with the game. */
export async function GET(_request: Request, ctx: RouteContext<"/api/games/[gameId]">) {
  const { gameId } = await ctx.params;
  try {
    const state = await callGame("get_game", {
      p_game_id: requireUuid(gameId),
      p_token_hash: await requireGuest(),
    });
    return Response.json(state, { headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    return errorResponse(cause);
  }
}
