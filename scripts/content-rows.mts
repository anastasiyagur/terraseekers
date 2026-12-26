// Turns the location pool file into database rows.
import type { LocationPool } from "../src/lib/content/location-pool.ts";

export function toLocationRows(pool: LocationPool) {
  return pool.candidates
    .filter((c) => c.status !== "unchecked" && c.status !== "no_imagery")
    .map((c) => ({
      geoname_id: c.geonameId,
      country_code: c.countryCode,
      town: c.town,
      latitude: c.latitude,
      longitude: c.longitude,
      population: c.population,
      heading: c.heading,
      pitch: c.pitch,
      suggested_difficulty: c.difficulty,
      coverage_status: "available",
      reviewed: c.status === "approved",
      // Rejected and undecided places are sent as inactive, in case an earlier import added them.
      active: c.status === "approved" || c.status === "auto_approved",
      source: pool.source.name,
      source_license: pool.source.license,
    }));
}
