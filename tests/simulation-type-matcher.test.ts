import assert from "node:assert/strict";
import test from "node:test";
import { selectSimulationType } from "../libs/SimulationTypeMatcher";

const types = [
  {
    id: "sk",
    name: "SK Di Tangan",
    c_blokir: 0,
    c_mutasi: 0,
    status_mutasi: false,
    status_takeover: false,
  },
  {
    id: "mutasi",
    name: "Mutasi",
    c_blokir: 0,
    c_mutasi: 10000,
    status_mutasi: true,
    status_takeover: false,
  },
  {
    id: "combined",
    name: "Mutasi Take Over",
    c_blokir: 0,
    c_mutasi: 10000,
    status_mutasi: true,
    status_takeover: true,
  },
  {
    id: "takeover",
    name: "Takeover",
    c_blokir: 0,
    c_mutasi: 0,
    status_mutasi: false,
    status_takeover: true,
  },
  {
    id: "topup",
    name: "Top Up",
    c_blokir: 0,
    c_mutasi: 0,
    status_mutasi: false,
    status_takeover: false,
  },
  {
    id: "rehab",
    name: "Rehab",
    c_blokir: 0,
    c_mutasi: 0,
    status_mutasi: false,
    status_takeover: false,
  },
];

test("selects financing types using office status and payoff amount", () => {
  assert.equal(
    selectSimulationType(types, {
      isMitraOffice: false,
      hasPayOffice: true,
      hasPayoff: true,
    })?.id,
    "combined",
  );
  assert.equal(
    selectSimulationType(types, {
      isMitraOffice: true,
      hasPayOffice: true,
      hasPayoff: true,
    })?.id,
    "takeover",
  );
  assert.equal(
    selectSimulationType(types, {
      isMitraOffice: false,
      hasPayOffice: true,
      hasPayoff: false,
    })?.id,
    "mutasi",
  );
  assert.equal(
    selectSimulationType(types, {
      isMitraOffice: false,
      hasPayOffice: false,
      hasPayoff: false,
    })?.id,
    "combined",
  );
  assert.equal(
    selectSimulationType(types, {
      isMitraOffice: true,
      hasPayOffice: true,
      hasPayoff: false,
    })?.id,
    "sk",
  );
});

test("matches explicitly requested financing type names", () => {
  for (const [name, id] of [
    ["SK on hand", "sk"],
    ["mutasi", "mutasi"],
    ["mutasi takeover", "combined"],
    ["takeover", "takeover"],
    ["topup", "topup"],
    ["rehab", "rehab"],
  ]) {
    assert.equal(
      selectSimulationType(types, {
        explicitName: name,
        isMitraOffice: false,
        hasPayOffice: false,
        hasPayoff: false,
      })?.id,
      id,
    );
  }
});
