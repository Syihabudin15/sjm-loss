import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";

const { privateKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

const originalEnvironment = {
  baseUrl: process.env.TX_BASE_URL,
  clientId: process.env.TX_CLIENT_ID,
  clientSecret: process.env.TX_CLIENT_SECRET,
  secretKey: process.env.TX_SECRET_KEY,
  partnerId: process.env.TX_PARTNER_ID,
  channelId: process.env.TX_CHANNEL_ID,
};

process.env.TX_BASE_URL = "https://sandbox.partner.api.bri.co.id";
process.env.TX_CLIENT_ID = "test-client";
process.env.TX_CLIENT_SECRET = "test-secret";
process.env.TX_SECRET_KEY = privateKey;
process.env.TX_PARTNER_ID = "test-partner";
process.env.TX_CHANNEL_ID = "test-channel";

const { CreateSnapRequest, formatSnapTimestamp } = await import(
  "../libs/wallets/TXBRI"
);

for (const [key, value] of Object.entries({
  TX_BASE_URL: originalEnvironment.baseUrl,
  TX_CLIENT_ID: originalEnvironment.clientId,
  TX_CLIENT_SECRET: originalEnvironment.clientSecret,
  TX_SECRET_KEY: originalEnvironment.secretKey,
  TX_PARTNER_ID: originalEnvironment.partnerId,
  TX_CHANNEL_ID: originalEnvironment.channelId,
})) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

test("formats SNAP timestamps with milliseconds and Jakarta offset", () => {
  assert.equal(
    formatSnapTimestamp(new Date("2026-12-06T02:44:00.789Z")),
    "2026-12-06T09:44:00.789+07:00",
  );
});

test("sends the configured partner ID in the SNAP request header", async () => {
  const originalFetch = globalThis.fetch;
  const requests: RequestInit[] = [];
  globalThis.fetch = async (_input, init) => {
    requests.push(init ?? {});
    return requests.length === 1
      ? Response.json({ accessToken: "test-access-token", expiresIn: 900 })
      : Response.json({ responseCode: "success" });
  };

  try {
    await CreateSnapRequest({
      httpMethod: "POST",
      relativePath: "/test",
      requestBody: {},
      externalId: "test-external-id",
    });

    assert.equal(requests.length, 2);
    assert.equal(
      new Headers(requests[1].headers).get("x-partner-id"),
      "test-partner",
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
