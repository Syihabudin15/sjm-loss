import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  createSnapTransaction,
  verifyMidtransNotification,
} from "../libs/Midtrans";

const originalServerKey = process.env.MIDTRANS_SERVER_KEY;
const originalProduction = process.env.MIDTRANS_IS_PRODUCTION;

function restoreEnvironment() {
  if (originalServerKey === undefined) delete process.env.MIDTRANS_SERVER_KEY;
  else process.env.MIDTRANS_SERVER_KEY = originalServerKey;

  if (originalProduction === undefined) delete process.env.MIDTRANS_IS_PRODUCTION;
  else process.env.MIDTRANS_IS_PRODUCTION = originalProduction;
}

test("validates Midtrans notifications with the server-key signature", () => {
  process.env.MIDTRANS_SERVER_KEY = "server-key-test";
  const orderId = "SJM-test-order";
  const statusCode = "200";
  const grossAmount = "10000.00";
  const signatureKey = createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}server-key-test`)
    .digest("hex");

  try {
    assert.deepEqual(
      verifyMidtransNotification({
        order_id: orderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        signature_key: signatureKey,
        transaction_status: "settlement",
        fraud_status: "accept",
        payment_type: "bank_transfer",
      }),
      {
        orderId,
        transactionStatus: "settlement",
        fraudStatus: "accept",
        paymentType: "bank_transfer",
        grossAmount,
      },
    );
    assert.equal(
      verifyMidtransNotification({
        order_id: orderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        signature_key: "0".repeat(128),
        transaction_status: "settlement",
      }),
      null,
    );
  } finally {
    restoreEnvironment();
  }
});

test("creates Snap transactions against the configured environment", async () => {
  process.env.MIDTRANS_SERVER_KEY = "server-key-test";
  process.env.MIDTRANS_IS_PRODUCTION = "false";
  const originalFetch = globalThis.fetch;
  let requestUrl = "";
  let requestInit: RequestInit | undefined;

  globalThis.fetch = async (input, init) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(
      JSON.stringify({
        token: "snap-token",
        redirect_url: "https://app.sandbox.midtrans.com/snap/v2/vtweb/token",
      }),
      { status: 201 },
    );
  };

  try {
    const result = await createSnapTransaction(10000, "SJM-test-order");
    assert.equal(requestUrl, "https://app.sandbox.midtrans.com/snap/v1/transactions");
    assert.equal(
      new Headers(requestInit?.headers).get("authorization"),
      `Basic ${Buffer.from("server-key-test:").toString("base64")}`,
    );
    assert.deepEqual(JSON.parse(String(requestInit?.body)), {
      transaction_details: {
        order_id: "SJM-test-order",
        gross_amount: 10000,
      },
    });
    assert.deepEqual(result, {
      token: "snap-token",
      redirect_url: "https://app.sandbox.midtrans.com/snap/v2/vtweb/token",
    });
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnvironment();
  }
});
