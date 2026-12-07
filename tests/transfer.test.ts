import assert from "node:assert/strict";
import test from "node:test";
import {
  executeBriInternalTransfer,
  generateBriSignature,
} from "../libs/Transfer";

test("sends a signed internal transfer to BRI sandbox with valid OAuth and payload", async () => {
  const originalEnvironment = {
    mode: process.env.TX_MODE,
    baseUrl: process.env.TX_BASE_URL,
    clientId: process.env.TX_CLIENT_ID,
    clientSecret: process.env.TX_CLIENT_SECRET,
  };
  const originalFetch = globalThis.fetch;
  process.env.TX_MODE = "sandbox";
  process.env.TX_BASE_URL = "https://sandbox.partner.api.bri.co.id";
  process.env.TX_CLIENT_ID = "test-client";
  process.env.TX_CLIENT_SECRET = "test-secret";

  const requests: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = async (input, init) => {
    requests.push({ url: String(input), init });
    if (requests.length === 1) {
      return Response.json({ access_token: "sandbox-token" });
    }
    return Response.json({ transferId: "sandbox-transfer" }, { status: 201 });
  };

  try {
    const result = await executeBriInternalTransfer({
      noReferral: "TRX123456789",
      sourceAccount: "888801000003301",
      beneficiaryAccount: "888801000157508",
      amount: "50000.00",
      remark: "Tes transfer sandbox",
    });

    assert.equal(requests.length, 2);
    assert.equal(
      requests[0].url,
      "https://sandbox.partner.api.bri.co.id/oauth/client_credential/accesstoken?grant_type=client_credentials",
    );
    assert.equal(
      new Headers(requests[0].init?.headers).get("content-type"),
      "application/x-www-form-urlencoded",
    );
    assert.deepEqual(
      Object.fromEntries(new URLSearchParams(String(requests[0].init?.body))),
      { client_id: "test-client", client_secret: "test-secret" },
    );

    assert.equal(
      requests[1].url,
      "https://sandbox.partner.api.bri.co.id/v3.1/transfer/internal",
    );
    const transferBody = JSON.parse(String(requests[1].init?.body));
    assert.deepEqual(
      {
        noReferral: transferBody.noReferral,
        sourceAccount: transferBody.sourceAccount,
        beneficiaryAccount: transferBody.beneficiaryAccount,
        amount: transferBody.amount,
        feeType: transferBody.feeType,
        remark: transferBody.remark,
      },
      {
        noReferral: "TRX123456789",
        sourceAccount: "888801000003301",
        beneficiaryAccount: "888801000157508",
        amount: "50000.00",
        feeType: "OUR",
        remark: "Tes transfer sandbox",
      },
    );
    assert.match(
      transferBody.transactionDateTime,
      /^\d{2}-\d{2}-\d{4} \d{2}:\d{2}:\d{2}$/,
    );

    const headers = new Headers(requests[1].init?.headers);
    assert.equal(headers.get("authorization"), "Bearer sandbox-token");
    assert.equal(
      headers.get("BRI-Signature"),
      generateBriSignature(
        "/v3.1/transfer/internal",
        "POST",
        "sandbox-token",
        headers.get("BRI-Timestamp")!,
        String(requests[1].init?.body),
        "test-secret",
      ),
    );
    assert.deepEqual(result, {
      status: 201,
      data: { transferId: "sandbox-transfer" },
    });
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries({
      TX_MODE: originalEnvironment.mode,
      TX_BASE_URL: originalEnvironment.baseUrl,
      TX_CLIENT_ID: originalEnvironment.clientId,
      TX_CLIENT_SECRET: originalEnvironment.clientSecret,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("rejects a BRI base URL that does not match sandbox mode", async () => {
  const originalEnvironment = {
    mode: process.env.TX_MODE,
    baseUrl: process.env.TX_BASE_URL,
    clientId: process.env.TX_CLIENT_ID,
    clientSecret: process.env.TX_CLIENT_SECRET,
  };
  process.env.TX_MODE = "sandbox";
  process.env.TX_BASE_URL = "https://partner.api.bri.co.id";
  process.env.TX_CLIENT_ID = "test-client";
  process.env.TX_CLIENT_SECRET = "test-secret";

  try {
    await assert.rejects(
      executeBriInternalTransfer({
        noReferral: "TRX123456789",
        sourceAccount: "888801000003301",
        beneficiaryAccount: "888801000157508",
        amount: "50000.00",
        remark: "Tes transfer sandbox",
      }),
      /TX_BASE_URL tidak sesuai dengan mode sandbox/,
    );
  } finally {
    for (const [key, value] of Object.entries({
      TX_MODE: originalEnvironment.mode,
      TX_BASE_URL: originalEnvironment.baseUrl,
      TX_CLIENT_ID: originalEnvironment.clientId,
      TX_CLIENT_SECRET: originalEnvironment.clientSecret,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
