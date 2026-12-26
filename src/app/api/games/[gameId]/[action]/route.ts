import { errorResponse, GameError } from "@/lib/game/errors";
import { requireGuest } from "@/lib/game/guest";
import { readBody, requireText, requireUuid } from "@/lib/game/request";
import { callGame } from "@/lib/game/service";

/**
 * Plays one move. Every body needs { roundId }, plus:
 *   continent: { continent }   country: { countryCode }   town: { town }
 *   begin (the photo has loaded), timeup, skip and next: nothing else
 */
export async function POST(request: Request, ctx: RouteContext<"/api/games/[gameId]/[action]">) {
  const { gameId, action } = await ctx.params;
  try {
    const body = await readBody(request);
    const move = {
      p_game_id: requireUuid(gameId),
      p_round_id: requireUuid(body.roundId),
      p_token_hash: await requireGuest(),
    };
    switch (action) {
      case "begin":
        return Response.json(await callGame("begin_round", move));
      case "timeup":
        return Response.json(await callGame("time_up", move));
      case "continent":
        return Response.json(
          await callGame("guess_continent", { ...move, p_continent: requireText(body.continent) }),
        );
      case "country":
        return Response.json(
          await callGame("guess_country", { ...move, p_country_code: requireText(body.countryCode) }),
        );
      case "town":
        return Response.json(await callGame("guess_town", { ...move, p_town: requireText(body.town) }));
      case "skip":
        return Response.json(await callGame("skip_round", move));
      case "next":
        return Response.json(await callGame("next_round", move));
      default:
        throw new GameError("INVALID_REQUEST");
    }
  } catch (cause) {
    return errorResponse(cause);
  }
}
