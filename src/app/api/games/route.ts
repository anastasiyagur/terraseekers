import { errorResponse } from "@/lib/game/errors";
import { getOrCreateGuest } from "@/lib/game/guest";
import { readBody, requireText } from "@/lib/game/request";
import { callGame } from "@/lib/game/service";

/** Starts a game. Body: { difficulty, timed }. The timer is on unless timed is false. */
export async function POST(request: Request) {
  try {
    const { difficulty, timed } = await readBody(request);
    const state = await callGame("start_game", {
      p_difficulty: requireText(difficulty),
      p_timed: timed !== false,
      p_token_hash: await getOrCreateGuest(),
    });
    return Response.json(state, { status: 201 });
  } catch (cause) {
    return errorResponse(cause);
  }
}
