// Downloads GeoNames files (CC BY 4.0) and reads the parts we use.
import fs from "node:fs";
import path from "node:path";

const BASE_URL = "https://download.geonames.org/export/dump";
const CACHE = path.join(import.meta.dirname, "..", ".cache", "geonames");

const MIN_COUNTRY_POPULATION = 300_000;
// Territories that would be confusing as a "country", plus codes with disputed status.
const EXCLUDED_CODES = new Set(["PR", "RE", "GP", "MQ", "HK", "MO", "EH", "XK"]);

export type Country = { code: string; name: string; continent: string };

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
    if (EXCLUDED_CODES.has(code) || Number(population) < MIN_COUNTRY_POPULATION) continue;
    countries.push({ code, name, continent });
  }
  return countries;
}
