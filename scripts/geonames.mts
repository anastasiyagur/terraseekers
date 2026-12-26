// Downloads GeoNames files (CC BY 4.0) and reads the parts we use.
import fs from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";

const BASE_URL = "https://download.geonames.org/export/dump";
const CACHE = path.join(import.meta.dirname, "..", ".cache", "geonames");

const MIN_COUNTRY_POPULATION = 300_000;
// Territories that would be confusing as a "country", plus codes with disputed status.
const EXCLUDED_CODES = new Set(["PR", "RE", "GP", "MQ", "HK", "MO", "EH", "XK"]);
// Still in the GeoNames file, but these countries no longer exist.
const FORMER_CODES = new Set(["CS", "AN"]);
// GeoNames lists Crimea under Ukraine; skip it because the border is disputed.
const EXCLUDED_TIMEZONES = new Set(["Europe/Simferopol"]);
// Parts of towns, and places that are historical, abandoned or destroyed.
const EXCLUDED_FEATURES = new Set(["PPLX", "PPLH", "PPLQ", "PPLW", "PPLCH"]);

export type Country = { code: string; name: string; continent: string };
export type Town = {
  geonameId: number;
  town: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  population: number;
};

export async function download(name: string): Promise<Buffer> {
  const file = path.join(CACHE, name);
  if (!fs.existsSync(file)) {
    console.log(`Downloading ${name} from GeoNames...`);
    const response = await fetch(`${BASE_URL}/${name}`);
    if (!response.ok) throw new Error(`Download of ${name} failed: HTTP ${response.status}`);
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  return fs.readFileSync(file);
}

export async function loadCountries(): Promise<Country[]> {
  const text = (await download("countryInfo.txt")).toString("utf8");
  const countries: Country[] = [];
  for (const line of text.split("\n")) {
    if (!line || line.startsWith("#")) continue;
    const [code, , , , name, , , population, continent] = line.split("\t");
    if (EXCLUDED_CODES.has(code) || FORMER_CODES.has(code)) continue;
    if (Number(population) < MIN_COUNTRY_POPULATION) continue;
    countries.push({ code, name, continent });
  }
  return countries;
}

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

export async function loadTowns(): Promise<Town[]> {
  const towns: Town[] = [];
  for (const line of unzipSingle(await download("cities5000.zip")).split("\n")) {
    const c = line.split("\t");
    const population = Number(c[14]);
    if (!(population >= 5000)) continue;
    if (EXCLUDED_FEATURES.has(c[7]) || EXCLUDED_TIMEZONES.has(c[17])) continue;
    towns.push({
      geonameId: Number(c[0]),
      town: c[1],
      countryCode: c[8],
      latitude: Number(c[4]),
      longitude: Number(c[5]),
      population,
    });
  }
  return towns;
}
