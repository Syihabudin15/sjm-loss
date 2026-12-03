import assert from "node:assert/strict";
import test from "node:test";
import {
  faceVectorsMatch,
  getJakartaDay,
  isFaceVector,
} from "../libs/AbsenceUtils";

test("Jakarta attendance window closes at exactly noon", () => {
  const beforeNoon = getJakartaDay(new Date("2026-12-03T04:59:59.000Z"));
  const atNoon = getJakartaDay(new Date("2026-12-03T05:00:00.000Z"));

  assert.equal(beforeNoon.beforeNoon, true);
  assert.equal(atNoon.beforeNoon, false);
  assert.equal(beforeNoon.start.toISOString(), "2026-12-02T17:00:00.000Z");
  assert.equal(beforeNoon.end.toISOString(), "2026-12-03T17:00:00.000Z");
});

test("face vectors must contain 128 finite values", () => {
  assert.equal(isFaceVector(Array(128).fill(0.1)), true);
  assert.equal(isFaceVector(Array(127).fill(0.1)), false);
  assert.equal(isFaceVector([...Array(127).fill(0.1), Number.NaN]), false);
});

test("face matching accepts distances up to the configured threshold", () => {
  const reference = Array(128).fill(0);
  const matching = [...reference];
  matching[0] = 0.5;
  const notMatching = [...reference];
  notMatching[0] = 0.51;

  assert.equal(faceVectorsMatch(reference, matching), true);
  assert.equal(faceVectorsMatch(reference, notMatching), false);
});
