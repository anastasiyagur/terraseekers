import { errorResponse } from "@/lib/game/errors";
import { getOrCreateGuest } from "@/lib/game/guest";
import { networkHash } from "@/lib/game/network";
import { readBody, requireText } from "@/lib/game/request";
import { callGame } from "@/lib/game/service";

/** Starts a game. Body: { difficulty }. Every game is timed. */
export async function POST(request: Request) {
  try {
    const { difficulty } = await readBody(request);
    const state = await callGame("start_limited_game", {
      p_difficulty: requireText(difficulty),
      p_timed: true,
      p_token_hash: await getOrCreateGuest(),
      p_network_hash: networkHash(request),
    });
    return Response.json(state, { status: 201 });
  } catch (cause) {
    return errorResponse(cause);
  }
}
