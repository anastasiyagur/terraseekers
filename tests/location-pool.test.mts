import assert from "node:assert/strict";
import { test } from "node:test";
import { parseReview } from "../src/lib/content/location-pool.ts";

test("a valid review is kept and unknown fields are dropped", () => {
  assert.deepEqual(parseReview({ geonameId: 1, status: "approved", heading: 359, town: "x" }), {
    geonameId: 1,
    status: "approved",
    heading: 359,
  });
});
test("invalid reviews are refused", () => {
  const good = { geonameId: 1, status: "approved" };
  for (const bad of [
    null,
    {},
    { ...good, geonameId: "1" },
    { ...good, status: "published" },
    { ...good, difficulty: "extreme" },
    { ...good, heading: 360 },
    { ...good, heading: NaN },
    { ...good, pitch: -91 },
    { ...good, note: "x".repeat(1001) },
  ]) {
    assert.equal(parseReview(bad), null, JSON.stringify(bad)?.slice(0, 60));
  }
});
