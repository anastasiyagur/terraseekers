// Local curator tool: reads and updates content/location-pool.json. Disabled in production.
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseReview, type LocationPool } from "@/lib/content/location-pool";

const POOL_FILE = path.join(process.cwd(), "content", "location-pool.json");
const isDisabled = process.env.NODE_ENV === "production";

// Saves run one at a time so that two quick saves cannot overwrite each other.
let lastSave: Promise<unknown> = Promise.resolve();

async function readPool(): Promise<LocationPool> {
  return JSON.parse(await readFile(POOL_FILE, "utf8"));
}

/** Windows refuses to replace a file while another program (such as antivirus) has it open. */
async function replaceFile(from: string, to: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await rename(from, to);
    } catch (cause) {
      const { code } = cause as NodeJS.ErrnoException;
      if (attempt === 8 || !["EPERM", "EACCES", "EBUSY"].includes(code ?? "")) throw cause;
      await new Promise((resolve) => setTimeout(resolve, attempt * 25));
    }
  }
}

function error(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

export async function GET() {
  if (isDisabled) return error(404, "NOT_FOUND", "Not found.");
  try {
    return Response.json(await readPool());
  } catch {
    return error(503, "NO_POOL", "Could not read the location pool. Run: npm run pool:pick");
  }
}

export async function PATCH(request: Request) {
  if (isDisabled) return error(404, "NOT_FOUND", "Not found.");
  // Requiring JSON stops other websites from quietly submitting forms to this route.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return error(415, "NOT_JSON", "Send JSON.");
  }
  const review = parseReview(await request.json().catch(() => null));
  if (!review) return error(400, "INVALID_REVIEW", "That review is not valid.");

  const save = lastSave.then(async () => {
    const pool = await readPool();
    const candidate = pool.candidates.find((c) => c.geonameId === review.geonameId);
    if (!candidate) return null;
    Object.assign(candidate, review);
    // Write a copy first, so a crash cannot leave a half-written pool.
    await writeFile(`${POOL_FILE}.tmp`, JSON.stringify(pool, null, 2) + "\n");
    await replaceFile(`${POOL_FILE}.tmp`, POOL_FILE);
    return candidate;
  });
  lastSave = save.catch(() => {});

  try {
    const candidate = await save;
    return candidate ? Response.json(candidate) : error(404, "NOT_FOUND", "No such location.");
  } catch {
    return error(500, "SAVE_FAILED", "Could not save the review.");
  }
}
