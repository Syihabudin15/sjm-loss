const usageError =
  "⚠️ Format:\n" +
  "1. `@simulasi DD/MM/YYYY gaji [kantor bayar/jenis pembiayaan] [nominal pelunasan] [tenor=bulan] [plafond=rupiah]`\n" +
  "2. `@simulasi CODE_SUMDAN DD/MM/YYYY gaji [kantor bayar/jenis pembiayaan] [nominal pelunasan] [tenor=bulan] [plafond=rupiah]`\n" +
  "Contoh: `@simulasi 01/01/1955 2500000 Kantor ABC 5000000 tenor=24 plafond=100000000`\n" +
  "Contoh kode: `@simulasi HM 01/01/1955 2500000 Mantap 5000000 tenor=24 plafond=100000000`";
const invalidError =
  "⚠️ Tanggal lahir, gaji, tenor, plafond, nominal pelunasan, sisa gaji, atau BPP tidak valid.";
const formatUsageError =
  "⚠️ Format simulasi berlabel:\n" +
  "`@format_simulasi\nNama: examplename\nTanggal lahir: 11/08/1955\nGaji: 1.000.000\nBank: BWS\nTakeover: 50.000.000\nSisa Gaji: 500.000\nTenor: 24\nPlafond: 100.000.000\nMitra: (optional)`";

function parseBirthDate(value) {
  let year;
  let month;
  let day;

  const localDate = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const isoDate = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (localDate) {
    [, day, month, year] = localDate;
  } else if (isoDate) {
    [, year, month, day] = isoDate;
  } else {
    return null;
  }

  if (Number(year) < 1900 || Number(year) > new Date().getFullYear()) {
    return null;
  }

  const parsedDate = new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day)),
  );
  if (
    parsedDate.getUTCFullYear() !== Number(year) ||
    parsedDate.getUTCMonth() !== Number(month) - 1 ||
    parsedDate.getUTCDate() !== Number(day) ||
    parsedDate > new Date()
  ) {
    return null;
  }

  return `${year}-${month}-${day}`;
}

function parseAmount(value) {
  if (!/^\d[\d.,]*$/.test(value)) return null;
  const amount = Number(value.replace(/[.,]/g, ""));
  return Number.isSafeInteger(amount) ? amount : null;
}

function parseTenor(value) {
  if (!/^\d+$/.test(value)) return null;
  const tenor = Number(value);
  return Number.isSafeInteger(tenor) ? tenor : null;
}

export function parseSimulationArgs(args) {
  const parts = args.trim().split(/\s+/).filter(Boolean);
  const firstPartIsBirthDate = parseBirthDate(parts[0]) !== null;
  let sumdanCode = null;
  let birthDateInput;
  let salaryInput;
  let optionalArgs;

  if (firstPartIsBirthDate) {
    [birthDateInput, salaryInput, ...optionalArgs] = parts;
  } else {
    [sumdanCode, birthDateInput, salaryInput, ...optionalArgs] = parts;
  }

  if (!birthDateInput || !salaryInput) {
    return { ok: false, message: usageError };
  }

  const birthdate = parseBirthDate(birthDateInput);
  const salaryIsValid = /^[\d.,]+$/.test(salaryInput);
  const salary = Number(salaryInput.replace(/[.,]/g, ""));
  if (
    !birthdate ||
    !salaryIsValid ||
    !Number.isSafeInteger(salary) ||
    salary <= 0
  ) {
    return { ok: false, message: invalidError };
  }

  let tenor = null;
  let plafond = null;
  const simulationArgs = [];
  for (const arg of optionalArgs) {
    const match = arg.match(/^(tenor|plafond)[:=](.+)$/i);
    if (!match) {
      simulationArgs.push(arg);
      continue;
    }

    const field = match[1].toLowerCase();
    const value =
      field === "tenor" ? parseTenor(match[2]) : parseAmount(match[2]);
    if (value === null || value <= 0) {
      return { ok: false, message: invalidError };
    }
    if (
      (field === "tenor" && tenor !== null) ||
      (field === "plafond" && plafond !== null)
    ) {
      return { ok: false, message: invalidError };
    }
    if (field === "tenor") tenor = value;
    else plafond = value;
  }

  let payoffAmount = null;
  const lastArg = simulationArgs[simulationArgs.length - 1];
  if (simulationArgs.length >= 2 && /^\d[\d.,]*$/.test(lastArg)) {
    payoffAmount = Number(lastArg.replace(/[.,]/g, ""));
    simulationArgs.pop();
    if (!Number.isSafeInteger(payoffAmount) || payoffAmount < 0) {
      return { ok: false, message: invalidError };
    }
  }

  const payOffice = simulationArgs.join(" ").trim();
  if (payoffAmount !== null && !payOffice) {
    return {
      ok: false,
      message:
        "Sebutkan kantor bayar atau nama jenis pembiayaan sebelum nominal pelunasan.",
    };
  }

  return {
    ok: true,
    birthdate,
    salary,
    payOffice,
    payoffAmount,
    tenor,
    plafond,
    sumdanCode: sumdanCode ? "BPR " + sumdanCode.toUpperCase() : null,
  };
}

export function parseSimulationFormatArgs(args) {
  const fields = new Map();
  const fieldNames = new Map([
    ["mitra", "mitra"],
    ["nama", "fullName"],
    ["nama lengkap", "fullName"],
    ["tanggal lahir", "birthdate"],
    ["gaji", "salary"],
    ["bank", "payOffice"],
    ["kantor bayar", "payOffice"],
    ["takeover", "payoffAmount"],
    ["sisa gaji", "remainingSalary"],
    ["bpp", "bpp"],
    ["tenor", "tenor"],
    ["plafond", "plafond"],
  ]);

  for (const line of args.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = line.match(/^\s*([^:]+)\s*:\s*(.*?)\s*$/);
    if (!match) return { ok: false, message: formatUsageError };

    const field = fieldNames.get(match[1].trim().toLowerCase());
    if (!field || fields.has(field)) {
      return { ok: false, message: formatUsageError };
    }

    const value = match[2]
      .replace(/^\((?:optional|required|boleh kosong)\)\s*/i, "")
      .trim();
    fields.set(field, value);
  }

  const birthdate = parseBirthDate(fields.get("birthdate") || "");
  const salary = parseAmount(fields.get("salary") || "");
  const remainingSalaryInput = fields.get("remainingSalary") || undefined;
  const remainingSalary =
    remainingSalaryInput === undefined
      ? undefined
      : parseAmount(remainingSalaryInput);
  const payoffInput = fields.get("payoffAmount") || undefined;
  const payoffAmount = payoffInput ? parseAmount(payoffInput) : null;
  const bppInput = fields.get("bpp") || undefined;
  const bpp = bppInput === undefined ? 0 : parseAmount(bppInput);
  const tenorInput = fields.get("tenor");
  const tenor = fields.has("tenor") ? parseTenor(tenorInput) : undefined;
  const plafondInput = fields.get("plafond");
  const plafond =
    fields.has("plafond") ? parseAmount(plafondInput) : undefined;

  if (
    !birthdate ||
    salary === null ||
    salary <= 0 ||
    (remainingSalaryInput !== undefined && remainingSalary === null) ||
    (payoffInput !== undefined && payoffAmount === null) ||
    bpp === null ||
    (fields.has("tenor") && (tenor === null || tenor <= 0)) ||
    (fields.has("plafond") && (plafond === null || plafond <= 0))
  ) {
    return { ok: false, message: invalidError };
  }

  const plafondSalary =
    remainingSalaryInput === undefined ? undefined : remainingSalary;
  if (plafondSalary !== undefined && plafondSalary <= 0) {
    return { ok: false, message: invalidError };
  }

  return {
    ok: true,
    birthdate,
    salary,
    plafondSalary,
    fullName: fields.get("fullName") || "",
    payOffice: fields.get("payOffice") || "",
    payoffAmount,
    bpp,
    tenor,
    plafond,
    sumdanCode: fields.get("mitra")
      ? "BPR " + fields.get("mitra").toUpperCase()
      : null,
  };
}

async function requestSimulation(parsed, { appPort, workerSecret }) {
  if (!parsed.ok) return parsed.message;

  const url = new URL("/api/whatsapp/simulasi", `http://127.0.0.1:${appPort}`);
  url.searchParams.set("birthdate", parsed.birthdate);
  url.searchParams.set("salary", String(parsed.salary));
  if (parsed.plafondSalary !== undefined) {
    url.searchParams.set("plafondSalary", String(parsed.plafondSalary));
  }
  if (parsed.tenor !== null && parsed.tenor !== undefined) {
    url.searchParams.set("tenor", String(parsed.tenor));
  }
  if (parsed.plafond !== null && parsed.plafond !== undefined) {
    url.searchParams.set("plafond", String(parsed.plafond));
  }
  if (parsed.sumdanCode) {
    url.searchParams.set("sumdan", parsed.sumdanCode);
  }
  if (parsed.payOffice) url.searchParams.set("payoffice", parsed.payOffice);
  if (parsed.payoffAmount !== null) {
    url.searchParams.set("payoff", String(parsed.payoffAmount));
  }
  if (parsed.bpp > 0) url.searchParams.set("bpp", String(parsed.bpp));
  if (parsed.fullName) url.searchParams.set("name", parsed.fullName);

  const response = await fetch(url, {
    headers: { "x-api-key": workerSecret || "" },
  });
  if (response.headers.get("content-type")?.includes("image/png")) {
    return {
      image: Buffer.from(await response.arrayBuffer()),
    };
  }

  const data = await response.json();
  return data.msg || "❌ Simulasi gagal diproses oleh sistem.";
}

export async function simulate(args, context) {
  return requestSimulation(parseSimulationArgs(args), context);
}

export async function simulateFormat(args, context) {
  return requestSimulation(parseSimulationFormatArgs(args), context);
}
