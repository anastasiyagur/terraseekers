import type { Town } from "./geonames.mts";

const MIN_DISTANCE_KM = 50;
const SIMILAR_TOWNS = 12;

type Place = Pick<Town, "geonameId" | "town" | "countryCode" | "latitude" | "longitude" | "population">;

/**
 * Picks three other towns in the same country, of a similar size and not right next door.
 * Always gives the same result for the same data, so importing again changes nothing.
 * Returns an empty list if the country has too few towns.
 */
export function pickWrongTowns(answer: Place, towns: Place[]): string[] {
  const seen = new Set([answer.town]);
  const others = towns
    .filter((t) => t.countryCode === answer.countryCode)
    .sort((a, b) => sizeGap(answer, a) - sizeGap(answer, b) || a.geonameId - b.geonameId)
    .filter((t) => !seen.has(t.town) && seen.add(t.town));

  const far = others.filter((t) => distanceKm(answer, t) >= MIN_DISTANCE_KM);
  // Tiny countries such as Singapore have no towns that far apart.
  const choices = far.length >= 3 ? far : others;
  if (choices.length < 3) return [];
  return choices
    .slice(0, SIMILAR_TOWNS)
    .sort((a, b) => shuffleKey(answer, a) - shuffleKey(answer, b))
    .slice(0, 3)
    .map((t) => t.town);
}

function sizeGap(a: Place, b: Place): number {
  return Math.abs(Math.log(a.population / b.population));
}

/** A number that looks random but is always the same for the same pair of towns. */
function shuffleKey(a: Place, b: Place): number {
  return ((a.geonameId % 65521) * 31 + (b.geonameId % 65521) * 7919) % 65521;
}

export function distanceKm(a: Place, b: Place): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
