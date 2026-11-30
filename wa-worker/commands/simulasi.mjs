const usageError =
  "⚠️ Format:\n" +
  "1. `@simulasi DD/MM/YYYY gaji [kantor bayar/jenis pembiayaan] [nominal pelunasan]`\n" +
  "2. `@simulasi CODE_SUMDAN DD/MM/YYYY gaji [kantor bayar/jenis pembiayaan] [nominal pelunasan]`\n" +
  "Contoh: `@simulasi 01/01/1955 2500000 Kantor ABC 5000000`\n" +
  "Contoh kode: `@simulasi HM 01/01/1955 2500000 Mantap 5000000`";
const invalidError =
  "⚠️ Tanggal lahir, gaji, atau nominal pelunasan tidak valid.";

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

  let payoffAmount = null;
  const lastArg = optionalArgs[optionalArgs.length - 1];
  if (optionalArgs.length >= 2 && /^\d[\d.,]*$/.test(lastArg)) {
    payoffAmount = Number(lastArg.replace(/[.,]/g, ""));
    optionalArgs.pop();
    if (!Number.isSafeInteger(payoffAmount) || payoffAmount < 0) {
      return { ok: false, message: invalidError };
    }
  }

  const payOffice = optionalArgs.join(" ").trim();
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
    sumdanCode: sumdanCode ? "BPR " + sumdanCode.toUpperCase() : null,
  };
}

export async function simulate(args, { appPort, workerSecret }) {
  const parsed = parseSimulationArgs(args);
  if (!parsed.ok) return parsed.message;

  const url = new URL("/api/whatsapp/simulasi", `http://127.0.0.1:${appPort}`);
  url.searchParams.set("birthdate", parsed.birthdate);
  url.searchParams.set("salary", String(parsed.salary));
  if (parsed.sumdanCode) {
    url.searchParams.set("sumdan", parsed.sumdanCode);
  }
  if (parsed.payOffice) url.searchParams.set("payoffice", parsed.payOffice);
  if (parsed.payoffAmount !== null) {
    url.searchParams.set("payoff", String(parsed.payoffAmount));
  }

  const response = await fetch(url, {
    headers: { "x-api-key": workerSecret || "" },
  });
  if (response.headers.get("content-type")?.includes("image/png")) {
    return {
      image: Buffer.from(await response.arrayBuffer()),
      caption: "Hasil Analisa Simulasi Pembiayaan.",
    };
  }

  const data = await response.json();
  return data.msg || "❌ Simulasi gagal diproses oleh sistem.";
}
