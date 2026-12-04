import assert from "node:assert/strict";
import test from "node:test";
import { normalizeGuestPhone } from "../libs/GuestBookUtils";

test("normalizes Indonesian phone number formats for same-day matching", () => {
  const expected = "08123456789";

  assert.equal(normalizeGuestPhone("0812 3456 789"), expected);
  assert.equal(normalizeGuestPhone("+62 812-3456-789"), expected);
  assert.equal(normalizeGuestPhone("0062 (0)812 3456 789"), expected);
  assert.equal(normalizeGuestPhone("8123456789"), expected);
});

test("keeps non-Indonesian phone numbers as digits", () => {
  assert.equal(normalizeGuestPhone("+1 (415) 555-2671"), "14155552671");
});
