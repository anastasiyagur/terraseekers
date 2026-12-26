import { GameError } from "./errors";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_BODY_LENGTH = 2000;

/** Reads a JSON object, refusing other websites, other formats and oversized bodies. */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const origin = request.headers.get("origin");
  if (origin && URL.parse(origin)?.host !== request.headers.get("host")) {
    throw new GameError("WRONG_ORIGIN");
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new GameError("INVALID_REQUEST");
  }
  const text = await request.text();
  if (text.length > MAX_BODY_LENGTH) throw new GameError("INVALID_REQUEST");
  try {
    const body: unknown = JSON.parse(text);
    if (typeof body === "object" && body !== null) return body as Record<string, unknown>;
  } catch {
    // Not JSON: refused below.
  }
  throw new GameError("INVALID_REQUEST");
}

export function requireUuid(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) throw new GameError("INVALID_REQUEST");
  return value;
}

export function requireText(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 200) {
    throw new GameError("INVALID_REQUEST");
  }
  return value;
}
