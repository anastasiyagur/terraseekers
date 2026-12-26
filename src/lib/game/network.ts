import "server-only";
import { createHmac } from "node:crypto";
import { networkOf } from "./address";

/**
 * A keyed hash of the player's internet connection, for daily limits. Null while developing.
 * Vercel sets these headers itself, so players cannot fake them. Check this before using another host.
 */
export function networkHash(request: Request): string | null {
  if (process.env.NODE_ENV !== "production") return null;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is missing.");
  const address =
    request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0];
  // Without an address, everyone shares one count. That is safer than having no limit.
  const network = address ? networkOf(address.trim()) : "unknown";
  return createHmac("sha256", secret).update(`network:${network}`).digest("hex");
}
