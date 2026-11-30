import assert from "node:assert/strict";
import test from "node:test";
import { parseCommand } from "./index.mjs";
import { parseSimulationArgs } from "./simulasi.mjs";
import { showInfo } from "./info.mjs";
import { handleCommandMessage } from "../command_service.mjs";

test("info command includes both simulation formats", () => {
  const info = showInfo();

  assert.match(info, /@simulasi \[tgl lahir\] \[gaji\]/);
  assert.match(info, /@simulasi \[kode Sumdan\] \[tgl lahir\] \[gaji\]/);
  assert.match(info, /@simulasi HM 01\/01\/1955 2500000 Mantap 5000000/);
});

test("parses supported commands without accepting arguments on static commands", () => {
  assert.equal(parseCommand("@UPDATE_REPORT").name, "@update_report");
  assert.equal(parseCommand("@update_report today"), null);
  assert.equal(parseCommand("@unknown"), null);
  assert.equal(parseCommand("@simulasi_info").name, "@simulasi_info");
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
      sumdanCode: "HM",
    },
  );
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
        "@simulasi 01/01/1955 2500000",
      ),
      { appPort: 6001, workerSecret: "test-secret" },
    );
    assert.match(requestedUrl.toString(), /\/api\/whatsapp\/simulasi/);
    assert.ok(sentMessages.some(([, message]) => Buffer.isBuffer(message.image)));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
