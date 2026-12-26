// Copies countries and the location pool into Supabase. Safe to run again: it updates
// existing rows instead of adding copies.
// Usage: npm run db:import -- --dry-run   (shows what would be sent, changes nothing)
//        npm run db:import
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { LocationPool } from "../src/lib/content/location-pool.ts";
import { toLocationRows } from "./content-rows.mts";
import { loadCountries, loadTowns } from "./geonames.mts";

const ROOT = path.join(import.meta.dirname, "..");
const pool: LocationPool = JSON.parse(
  fs.readFileSync(path.join(ROOT, "content", "location-pool.json"), "utf8"),
);
const countries = await loadCountries();
const locations = toLocationRows(pool, await loadTowns());
const active = locations.filter((row) => row.active).length;
console.log(`${countries.length} countries, ${locations.length} locations (${active} active).`);
const unplayable = locations.filter((row) => row.active && row.wrong_towns.length === 0);
if (unplayable.length > 0) {
  console.log(`Not playable, too few towns in the country: ${unplayable.map((r) => r.town).join(", ")}`);
}

if (process.argv.includes("--dry-run")) {
  console.log("Dry run: nothing was sent.");
} else {
  process.loadEnvFile(path.join(ROOT, ".env.local"));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY to .env.local first.");
  }
  console.log(`Sending to ${new URL(url).host}...`);
  const db = createClient(url, key, { auth: { persistSession: false } });

  // Countries go first, because every location points at one.
  const savedCountries = await db.from("countries").upsert(countries, { onConflict: "code" });
  if (savedCountries.error) throw new Error(`Countries: ${savedCountries.error.message}`);
  const savedLocations = await db.from("locations").upsert(locations, { onConflict: "geoname_id" });
  if (savedLocations.error) throw new Error(`Locations: ${savedLocations.error.message}`);

  for (const table of ["countries", "locations"]) {
    const { count, error } = await db.from(table).select("*", { count: "exact", head: true });
    if (error) throw new Error(`Counting ${table}: ${error.message}`);
    console.log(`${table}: ${count} rows in the database.`);
  }
}
