import assert from "node:assert/strict";
import test from "node:test";
import { parseCommand } from "./index.mjs";
import {
  parseSimulationArgs,
  parseSimulationFormatArgs,
  simulateFormat,
} from "./simulasi.mjs";
import { showInfo } from "./info.mjs";
import { handleCommandMessage } from "../command_service.mjs";

test("info command includes both simulation formats", () => {
  const info = showInfo();

  assert.match(info, /@simulasi \[tgl lahir\] \[gaji\]/);
  assert.match(info, /@simulasi \[kode Sumdan\] \[tgl lahir\] \[gaji\]/);
  assert.match(info, /@simulasi HM 01\/01\/1955 2500000 Mantap 5000000/);
  assert.match(info, /@format_simulasi/);
});

test("parses supported commands without accepting arguments on static commands", () => {
  assert.equal(parseCommand("@UPDATE_REPORT").name, "@update_report");
  assert.equal(parseCommand("@update_report today"), null);
  assert.equal(parseCommand("@unknown"), null);
  assert.equal(parseCommand("@simulasi_info").name, "@simulasi_info");
  assert.equal(
    parseCommand("@format_simulasi\nGaji: 1.000.000").name,
    "@format_simulasi",
  );
  assert.equal(parseCommand("@simulasi_format\nGaji: 1.000.000"), null);
});

test("requires a complete birth date and a positive salary for simulasi", () => {
  const missingDate = parseSimulationArgs("1955 2500000");
  const invalidDate = parseSimulationArgs("31/02/1955 2500000");
  const validArgs = parseSimulationArgs("01/01/1955 2500000");
  const validCommand = parseCommand("@simulasi 01/01/1955 2500000");

  assert.equal(missingDate.ok, false);
  assert.equal(invalidDate.ok, false);
  assert.deepEqual(validArgs, {
    ok: true,
    birthdate: "1955-01-01",
    salary: 2500000,
    payOffice: "",
    payoffAmount: null,
    tenor: null,
    plafond: null,
    sumdanCode: null,
  });
  assert.equal(
    parseSimulationArgs("01/01/1955 0").ok,
    false,
  );
  assert.equal(parseSimulationArgs("01/01/1955 gaji").ok, false);
  assert.equal(validCommand.name, "@simulasi");
  assert.equal(validCommand.args, "01/01/1955 2500000");

  assert.deepEqual(
    parseSimulationArgs("01/01/1955 2.500.000 Kantor Bayar 5.000.000"),
    {
      ok: true,
      birthdate: "1955-01-01",
      salary: 2500000,
      payOffice: "Kantor Bayar",
      payoffAmount: 5000000,
      tenor: null,
      plafond: null,
      sumdanCode: null,
    },
  );
  assert.deepEqual(
    parseSimulationArgs("01/01/1955 2500000 Kantor Bayar 0"),
    {
      ok: true,
      birthdate: "1955-01-01",
      salary: 2500000,
      payOffice: "Kantor Bayar",
      payoffAmount: 0,
      tenor: null,
      plafond: null,
      sumdanCode: null,
    },
  );
  assert.deepEqual(
    parseSimulationArgs("01/01/1955 2500000 SK di tangan"),
    {
      ok: true,
      birthdate: "1955-01-01",
      salary: 2500000,
      payOffice: "SK di tangan",
      payoffAmount: null,
      tenor: null,
      plafond: null,
      sumdanCode: null,
    },
  );
  assert.deepEqual(
    parseSimulationArgs("HM 01/01/1955 2500000 Mantap 5000000"),
    {
      ok: true,
      birthdate: "1955-01-01",
      salary: 2500000,
      payOffice: "Mantap",
      payoffAmount: 5000000,
      tenor: null,
      plafond: null,
      sumdanCode: "BPR HM",
    },
  );
  assert.deepEqual(
    parseSimulationArgs(
      "01/01/1955 2500000 Mantap 5000000 tenor=24 plafond=100.000.000",
    ),
    {
      ok: true,
      birthdate: "1955-01-01",
      salary: 2500000,
      payOffice: "Mantap",
      payoffAmount: 5000000,
      tenor: 24,
      plafond: 100000000,
      sumdanCode: null,
    },
  );
  assert.equal(
    parseSimulationArgs("01/01/1955 2500000 tenor=invalid").ok,
    false,
  );
  assert.equal(
    parseSimulationArgs("01/01/1955 2500000 tenor=2.4").ok,
    false,
  );
});

test("accepts the concise Nama and Bank labels for format simulasi", () => {
  assert.deepEqual(
    parseSimulationFormatArgs(
      "Nama: examplename\n" +
        "Tanggal lahir: 11/08/1955\n" +
        "Gaji: 1.000.000\n" +
        "Bank: BWS",
    ),
    {
      ok: true,
      birthdate: "1955-08-11",
      salary: 1000000,
      plafondSalary: undefined,
      fullName: "examplename",
      payOffice: "BWS",
      payoffAmount: null,
      bpp: 0,
      tenor: undefined,
      plafond: undefined,
      sumdanCode: null,
    },
  );
});

test("keeps full salary and applies remaining salary to plafond calculations", () => {
  const parsed = parseSimulationFormatArgs(
    "Nama: (boleh kosong) examplename\n" +
      "Tanggal lahir: (required) 11/08/1955\n" +
      "Gaji: (required) 1.000.000\n" +
      "Bank: (optional) BWS\n" +
      "Takeover: (optional) 50.000.000\n" +
      "Sisa Gaji: (optional) 500.000\n" +
      "BPP: (optional) 125.000\n" +
      "Mitra: (optional) HM",
  );

  assert.deepEqual(parsed, {
    ok: true,
    birthdate: "1955-08-11",
    salary: 1000000,
    plafondSalary: 400000,
    fullName: "examplename",
    payOffice: "BWS",
    payoffAmount: 50000000,
    bpp: 125000,
    tenor: undefined,
    plafond: undefined,
    sumdanCode: "BPR HM",
  });

  assert.deepEqual(
    parseSimulationFormatArgs(
      "Tanggal lahir: 11/08/1955\nGaji: 1,000,000\nMitra: (optional)",
    ),
    {
      ok: true,
      birthdate: "1955-08-11",
      salary: 1000000,
      plafondSalary: undefined,
      fullName: "",
      payOffice: "",
      payoffAmount: null,
      bpp: 0,
      tenor: undefined,
      plafond: undefined,
      sumdanCode: null,
    },
  );
  assert.deepEqual(
    parseSimulationFormatArgs(
      "Nama Lengkap: examplename\n" +
        "Tanggal lahir: 11/08/1955\n" +
        "Gaji: 1.000.000\n" +
        "Kantor Bayar: BWS",
    ),
    {
      ok: true,
      birthdate: "1955-08-11",
      salary: 1000000,
      plafondSalary: undefined,
      fullName: "examplename",
      payOffice: "BWS",
      payoffAmount: null,
      bpp: 0,
      tenor: undefined,
      plafond: undefined,
      sumdanCode: null,
    },
  );
  assert.equal(
    parseSimulationFormatArgs(
      "Tanggal lahir: 11/08/1955\nGaji: 1.000.000\nSisa Gaji: 900.000",
    ).ok,
    false,
  );
  assert.equal(
    parseSimulationFormatArgs(
      "Tanggal lahir: 11/08/1955\nGaji: 1.000.000\nKantor Bayar: BWS\nTakeover: invalid",
    ).ok,
    false,
  );
  assert.equal(
    parseSimulationFormatArgs(
      "Tanggal lahir: 11/08/1955\nGaji: 1.000.000\nBPP: invalid",
    ).ok,
    false,
  );
});

test("parses optional BPP, tenor, and plafond and forwards them to the API", async () => {
  const parsed = parseSimulationFormatArgs(
    "Tanggal lahir: 11/08/1955\nGaji: 1.000.000\nBPP: 125.000\n" +
      "Tenor: 24\nPlafond: 10.000.000",
  );
  assert.deepEqual(parsed, {
    ok: true,
    birthdate: "1955-08-11",
    salary: 1000000,
    plafondSalary: undefined,
    fullName: "",
    payOffice: "",
    payoffAmount: null,
    bpp: 125000,
    tenor: 24,
    plafond: 10000000,
    sumdanCode: null,
  });
  assert.equal(
    parseSimulationFormatArgs(
      "Tanggal lahir: 11/08/1955\nGaji: 1.000.000",
    ).bpp,
    0,
  );
  assert.equal(
    parseSimulationFormatArgs(
      "Tanggal lahir: 11/08/1955\nGaji: 1.000.000\nBPP: invalid",
    ).ok,
    false,
  );

  const originalFetch = globalThis.fetch;
  let requestedUrl;
  globalThis.fetch = async (url) => {
    requestedUrl = url;
    return {
      headers: { get: () => "image/png" },
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    };
  };
  try {
    const result = await simulateFormat(
      "Tanggal lahir: 11/08/1955\nGaji: 1.000.000\nBPP: 125.000\n" +
        "Tenor: 24\nPlafond: 10.000.000",
      { appPort: 6001, workerSecret: "test-secret" },
    );
    assert.ok(Buffer.isBuffer(result.image));
    const requestUrl = new URL(requestedUrl);
    assert.equal(requestUrl.searchParams.get("bpp"), "125000");
    assert.equal(requestUrl.searchParams.get("tenor"), "24");
    assert.equal(requestUrl.searchParams.get("plafond"), "10000000");
    assert.equal(requestUrl.searchParams.get("sumdan"), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("supports simulation and its help command in private chats only", async () => {
  const sentMessages = [];
  const sock = {
    sendMessage: async (...args) => sentMessages.push(args),
  };
  const makeMessage = (remoteJid, text) => ({
    key: { remoteJid, id: `message-${remoteJid}`, fromMe: false },
    message: { conversation: text },
  });

  await handleCommandMessage(
    sock,
    makeMessage("628111111111@s.whatsapp.net", "@simulasi_info"),
    { appPort: 6001 },
  );
  assert.ok(sentMessages.some(([, message]) =>
    message.text?.includes("Kantor bayar") &&
    message.text?.includes("Nominal pelunasan"),
  ));

  sentMessages.length = 0;
  await handleCommandMessage(
    sock,
    makeMessage("628222222222@s.whatsapp.net", "@info"),
    { appPort: 6001 },
  );
  assert.equal(sentMessages.length, 0);

  const originalFetch = globalThis.fetch;
  let requestedUrl;
  globalThis.fetch = async (url) => {
    requestedUrl = url;
    return {
      headers: { get: () => "image/png" },
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    };
  };
  try {
    sentMessages.length = 0;
    await handleCommandMessage(
      sock,
      makeMessage(
        "628333333333@s.whatsapp.net",
        "@simulasi 01/01/1955 2500000 tenor=24 plafond=100000000",
      ),
      { appPort: 6001, workerSecret: "test-secret" },
    );
    assert.match(requestedUrl.toString(), /\/api\/whatsapp\/simulasi/);
    const simulationUrl = new URL(requestedUrl);
    assert.equal(simulationUrl.searchParams.get("tenor"), "24");
    assert.equal(simulationUrl.searchParams.get("plafond"), "100000000");
    assert.ok(sentMessages.some(([, message]) => Buffer.isBuffer(message.image)));

    sentMessages.length = 0;
    await handleCommandMessage(
      sock,
      makeMessage(
        "628444444444@s.whatsapp.net",
        "@format_simulasi\n" +
          "Nama: examplename\n" +
          "Tanggal lahir: 11/08/1955\n" +
          "Gaji: 1.000.000\n" +
          "Bank: BWS\n" +
          "Takeover: 50.000.000\n" +
          "Sisa Gaji: 500.000\n" +
          "BPP: 125.000\n" +
          "Mitra: HM",
      ),
      { appPort: 6001, workerSecret: "test-secret" },
    );
    const formatUrl = new URL(requestedUrl);
    assert.equal(formatUrl.searchParams.get("salary"), "1000000");
    assert.equal(formatUrl.searchParams.get("plafondSalary"), "400000");
    assert.equal(formatUrl.searchParams.get("sumdan"), "BPR HM");
    assert.equal(formatUrl.searchParams.get("name"), "examplename");
    assert.equal(formatUrl.searchParams.get("payoffice"), "BWS");
    assert.equal(formatUrl.searchParams.get("payoff"), "50000000");
    assert.equal(formatUrl.searchParams.get("bpp"), "125000");
    assert.ok(sentMessages.some(([, message]) => Buffer.isBuffer(message.image)));

    sentMessages.length = 0;
    await handleCommandMessage(
      sock,
      makeMessage(
        "628555555555@s.whatsapp.net",
        "@format_simulasi\nTanggal lahir: 11/08/1955\nGaji: 1.000.000\nTakeover: 50.000.000",
      ),
      { appPort: 6001, workerSecret: "test-secret" },
    );
    const optionalOfficeUrl = new URL(requestedUrl);
    assert.equal(optionalOfficeUrl.searchParams.get("payoffice"), null);
    assert.equal(optionalOfficeUrl.searchParams.get("payoff"), "50000000");
    assert.equal(optionalOfficeUrl.searchParams.get("salary"), "1000000");
    assert.equal(optionalOfficeUrl.searchParams.get("plafondSalary"), null);
    assert.equal(optionalOfficeUrl.searchParams.get("bpp"), null);
    assert.equal(optionalOfficeUrl.searchParams.get("sumdan"), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
