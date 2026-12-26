/** Errors players may see. The codes match the ones raised by the database functions. */
const GAME_ERRORS: Record<string, { status: number; message: string }> = {
  INVALID_REQUEST: { status: 400, message: "That request is not valid." },
  INVALID_DIFFICULTY: { status: 400, message: "Choose easy, medium or hard." },
  UNKNOWN_CONTINENT: { status: 400, message: "Choose one of the six continents." },
  UNKNOWN_COUNTRY: { status: 400, message: "Choose a country from the list." },
  UNKNOWN_TOWN: { status: 400, message: "Choose one of the four towns." },
  WRONG_ORIGIN: { status: 403, message: "That request is not allowed." },
  GAME_NOT_FOUND: { status: 404, message: "That game was not found or has expired." },
  WRONG_ROUND: { status: 409, message: "That round is not being played now." },
  CONTINENT_ALREADY_DECIDED: { status: 409, message: "The continent is already decided." },
  COUNTRY_NOT_OPEN: { status: 409, message: "Choose the continent first." },
  COUNTRY_ALREADY_DECIDED: { status: 409, message: "The country is already decided." },
  TOWN_NOT_OPEN: { status: 409, message: "You cannot choose a town now." },
  ROUND_FINISHED: { status: 409, message: "This round is already finished." },
  ROUND_NOT_FINISHED: { status: 409, message: "Finish this round first." },
  TOO_MANY_GAMES: { status: 429, message: "You've played all your games for today. Come back tomorrow!" },
  SITE_LIMIT_REACHED: { status: 429, message: "All of today's free games have been played. Come back tomorrow!" },
  NOT_ENOUGH_LOCATIONS: { status: 503, message: "There are not enough places for this level yet." },
};

export class GameError extends Error {
  constructor(readonly code: keyof typeof GAME_ERRORS | string) {
    super(code);
  }
}

export function errorResponse(cause: unknown): Response {
  const known = cause instanceof GameError ? GAME_ERRORS[cause.code] : undefined;
  if (cause instanceof GameError && known) {
    return Response.json(
      { error: { code: cause.code, message: known.message } },
      { status: known.status },
    );
  }
  // Details go to the server log only.
  console.error("Game request failed:", cause instanceof Error ? cause.message : cause);
  return Response.json(
    { error: { code: "SERVER_ERROR", message: "Something went wrong. Please try again." } },
    { status: 500 },
  );
}
