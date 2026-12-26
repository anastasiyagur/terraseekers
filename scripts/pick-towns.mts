// Adds random towns from GeoNames to content/location-pool.json.
// Usage: npm run pool:pick -- 150
// Existing entries and review decisions are kept, so it is safe to run again.
import fs from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import type { Candidate, Difficulty, LocationPool } from "../src/lib/content/location-pool.ts";
import { download, loadCountries, type Country } from "./geonames.mts";

const ROOT = path.join(import.meta.dirname, "..");
const POOL_FILE = path.join(ROOT, "content", "location-pool.json");

const CONTINENTS = ["EU", "AS", "AF", "NA", "SA", "OC"];
const TIERS: Difficulty[] = ["easy", "medium", "hard"];
const MAX_PER_COUNTRY = 3;

// GeoNames lists Crimea under Ukraine; skip it because the border is disputed.
const EXCLUDED_TIMEZONES = new Set(["Europe/Simferopol"]);
// Parts of towns, and places that are historical, abandoned or destroyed.
const EXCLUDED_FEATURES = new Set(["PPLX", "PPLH", "PPLQ", "PPLW", "PPLCH"]);

type Town = Omit<Candidate, "status" | "heading" | "pitch" | "note">;

/** Reads the only file inside a simple zip archive, using the archive's index. */
function unzipSingle(zip: Buffer): string {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error("Not a valid zip file. Delete .cache/geonames and retry.");
  const index = zip.readUInt32LE(end + 16);
  const compressedSize = zip.readUInt32LE(index + 20);
  const local = zip.readUInt32LE(index + 42);
  const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  return inflateRawSync(zip.subarray(start, start + compressedSize)).toString("utf8");
}

function readTowns(text: string, countries: Map<string, Country>): Town[] {
  const towns: Town[] = [];
  for (const line of text.split("\n")) {
    const c = line.split("\t");
    const country = countries.get(c[8]);
    const population = Number(c[14]);
    if (!country || population < 5000) continue;
    if (EXCLUDED_FEATURES.has(c[7]) || EXCLUDED_TIMEZONES.has(c[17])) continue;
    towns.push({
      geonameId: Number(c[0]),
      town: c[1],
      countryCode: c[8],
      countryName: country.name,
      continent: country.continent,
      latitude: Number(c[4]),
      longitude: Number(c[5]),
      population,
      difficulty: population >= 500_000 ? "easy" : population >= 50_000 ? "medium" : "hard",
    });
  }
  return towns;
}

function randomItem<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/** Rotates through continents and town sizes, preferring countries used least so far. */
function pick(towns: Town[], existing: Candidate[], count: number): Town[] {
  const usedIds = new Set(existing.map((c) => c.geonameId));
  const perCountry = new Map<string, number>();
  for (const c of existing) perCountry.set(c.countryCode, (perCountry.get(c.countryCode) ?? 0) + 1);

  const groups = new Map<string, Map<string, Town[]>>(); // continent+size -> country -> towns
  for (const town of towns) {
    if (usedIds.has(town.geonameId)) continue;
    const key = `${town.continent}:${town.difficulty}`;
    const group = groups.get(key) ?? new Map<string, Town[]>();
    groups.set(key, group);
    group.set(town.countryCode, [...(group.get(town.countryCode) ?? []), town]);
  }

  const picked: Town[] = [];
  let foundAny = true;
  while (picked.length < count && foundAny) {
    foundAny = false;
    for (const tier of TIERS) {
      for (const continent of CONTINENTS) {
        if (picked.length >= count) break;
        const group = groups.get(`${continent}:${tier}`) ?? new Map<string, Town[]>();
        const open = [...group].filter(
          ([code, list]) => list.length > 0 && (perCountry.get(code) ?? 0) < MAX_PER_COUNTRY,
        );
        if (open.length === 0) continue;
        const least = Math.min(...open.map(([code]) => perCountry.get(code) ?? 0));
        const [code, list] = randomItem(open.filter(([c]) => (perCountry.get(c) ?? 0) === least));
        const [town] = list.splice(Math.floor(Math.random() * list.length), 1);
        perCountry.set(code, (perCountry.get(code) ?? 0) + 1);
        picked.push(town);
        foundAny = true;
      }
    }
  }
  return picked;
}

const count = Number(process.argv[2] ?? 150);
if (!Number.isInteger(count) || count < 1 || count > 1000) {
  throw new Error("Give a number of towns from 1 to 1000.");
}

const pool: LocationPool = fs.existsSync(POOL_FILE)
  ? JSON.parse(fs.readFileSync(POOL_FILE, "utf8"))
  : {
      source: {
        name: "GeoNames cities5000",
        url: "https://www.geonames.org/",
        license: "CC BY 4.0",
      },
      candidates: [],
    };

const countries = new Map((await loadCountries()).map((c) => [c.code, c]));
const towns = readTowns(unzipSingle(await download("cities5000.zip")), countries);
const added = pick(towns, pool.candidates, count);
pool.candidates.push(
  ...added.map((town) => ({ ...town, status: "unchecked" as const, heading: 0, pitch: 0, note: "" })),
);

fs.mkdirSync(path.dirname(POOL_FILE), { recursive: true });
fs.writeFileSync(POOL_FILE, JSON.stringify(pool, null, 2) + "\n");

const tally = (key: "continent" | "difficulty") =>
  Object.entries(Object.groupBy(added, (t) => t[key])).map(([k, v]) => `${k} ${v?.length}`).join(", ");
console.log(`Added ${added.length} of ${count} towns, from ${new Set(added.map((t) => t.countryCode)).size} countries.`);
console.log(`By continent: ${tally("continent")}`);
console.log(`By suggested difficulty: ${tally("difficulty")}`);
if (added.length < count) console.log(`Stopped early: at most ${MAX_PER_COUNTRY} towns per country.`);
