export type SimulationTypeOption = {
  id: string;
  name: string;
  c_blokir: number;
  c_mutasi: number;
  status_mutasi: boolean;
  status_takeover: boolean;
};

const typeAliases = [
  { type: "sk", aliases: ["sk on hand", "on hand", "sk di tangan"] },
  { type: "mutasi_takeover", aliases: ["mutasi takeover", "mutasi take over"] },
  { type: "takeover", aliases: ["takeover", "take over"] },
  { type: "topup", aliases: ["topup", "top up"] },
  { type: "rehab", aliases: ["rehab"] },
  { type: "mutasi", aliases: ["mutasi"] },
];

function normalize(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function compact(value: string) {
  return normalize(value).replace(/\s/g, "");
}

function editDistance(left: string, right: string) {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= right.length; j++) {
      const current = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        previous + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
      previous = current;
    }
  }
  return row[right.length];
}

function resolveAlias(value: string) {
  const normalized = normalize(value);
  const compactValue = compact(value);
  return typeAliases.find(({ aliases }) =>
    aliases.some((alias) => {
      const normalizedAlias = normalize(alias);
      const compactAlias = compact(alias);
      return (
        normalized === normalizedAlias ||
        compactValue === compactAlias ||
        (compactAlias.length >= 5 &&
          editDistance(compactValue, compactAlias) <=
            Math.max(1, Math.floor(compactAlias.length * 0.15)))
      );
    }),
  );
}

function nameScore(name: string, aliases: string[]) {
  const normalizedName = normalize(name);
  const compactName = compact(name);
  let score = 0;
  for (const alias of aliases) {
    const normalizedAlias = normalize(alias);
    const compactAlias = compact(alias);
    if (normalizedName === normalizedAlias) score = Math.max(score, 100);
    else if (
      normalizedName.includes(normalizedAlias) ||
      normalizedAlias.includes(normalizedName)
    )
      score = Math.max(score, 85);
    else {
      const distance = editDistance(compactName, compactAlias);
      const similarity =
        1 - distance / Math.max(compactName.length, compactAlias.length, 1);
      if (similarity >= 0.7) score = Math.max(score, similarity * 80);
    }
  }
  return score;
}

function chooseByName(types: SimulationTypeOption[], aliases: string[]) {
  const candidate = types
    .map((type) => ({ type, score: nameScore(type.name, aliases) }))
    .sort((left, right) => right.score - left.score)[0];
  return candidate && candidate.score >= 55 ? candidate.type : null;
}

export function selectSimulationType(
  types: SimulationTypeOption[],
  selection: {
    explicitName?: string;
    isMitraOffice: boolean;
    hasPayOffice: boolean;
    hasPayoff: boolean;
  },
) {
  if (selection.explicitName) {
    const alias = resolveAlias(selection.explicitName);
    const aliases = [
      selection.explicitName,
      ...(alias?.aliases || []),
    ];
    return chooseByName(types, aliases);
  }

  if (selection.hasPayoff) {
    if (selection.isMitraOffice) {
      return (
        chooseByName(types, ["takeover", "take over"]) ||
        types.find((type) => type.status_takeover) ||
        null
      );
    }
    return (
      chooseByName(types, ["mutasi takeover", "mutasi take over"]) ||
      types.find((type) => type.status_mutasi && type.status_takeover) ||
      null
    );
  }

  if (!selection.hasPayOffice) {
    return (
      chooseByName(types, ["mutasi takeover", "mutasi take over"]) ||
      types.find((type) => type.status_mutasi && type.status_takeover) ||
      null
    );
  }

  if (selection.isMitraOffice) {
    return chooseByName(types, ["sk on hand", "on hand", "sk di tangan"]);
  }

  return chooseByName(types, ["mutasi"]);
}

export function isSimulationTypeAlias(value: string) {
  return Boolean(resolveAlias(value));
}
