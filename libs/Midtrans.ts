import { createHash, randomUUID, timingSafeEqual } from "node:crypto";

type MidtransConfig = {
  serverKey: string;
  isProduction: boolean;
};

type SnapTransactionResponse = {
  token: string;
  redirect_url: string;
};

export type MidtransNotification = {
  orderId: string;
  transactionStatus: string;
  fraudStatus?: string;
  paymentType?: string;
  grossAmount: string;
};

export function getMidtransConfig(): MidtransConfig | null {
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
  if (!serverKey) return null;

  return {
    serverKey,
    isProduction: process.env.MIDTRANS_IS_PRODUCTION === "true",
  };
}

export function createMidtransOrderId() {
  return `SJM-${randomUUID()}`;
}

export async function createSnapTransaction(
  amount: number,
  orderId: string,
): Promise<SnapTransactionResponse> {
  const config = getMidtransConfig();
  if (!config) {
    throw new Error("Konfigurasi Midtrans belum lengkap.");
  }

  const baseUrl = config.isProduction
    ? "https://app.midtrans.com"
    : "https://app.sandbox.midtrans.com";
  const response = await fetch(`${baseUrl}/snap/v1/transactions`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.serverKey}:`).toString("base64")}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: orderId,
        gross_amount: amount,
      },
    }),
    cache: "no-store",
  });

  const data: unknown = await response.json();
  if (
    !response.ok ||
    !data ||
    typeof data !== "object" ||
    !("token" in data) ||
    typeof data.token !== "string" ||
    !("redirect_url" in data) ||
    typeof data.redirect_url !== "string"
  ) {
    throw new Error("Midtrans gagal membuat transaksi Snap.");
  }

  return {
    token: data.token,
    redirect_url: data.redirect_url,
  };
}

export function verifyMidtransNotification(
  input: unknown,
): MidtransNotification | null {
  const config = getMidtransConfig();
  if (!config || !input || typeof input !== "object") return null;

  const body = input as Record<string, unknown>;
  const orderId = body.order_id;
  const statusCode = body.status_code;
  const grossAmount = body.gross_amount;
  const signatureKey = body.signature_key;
  const transactionStatus = body.transaction_status;

  if (
    typeof orderId !== "string" ||
    (typeof statusCode !== "string" && typeof statusCode !== "number") ||
    typeof grossAmount !== "string" ||
    typeof signatureKey !== "string" ||
    typeof transactionStatus !== "string"
  ) {
    return null;
  }

  const expectedSignature = createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${config.serverKey}`)
    .digest("hex");
  const providedSignature = Buffer.from(signatureKey, "hex");
  const expectedBuffer = Buffer.from(expectedSignature, "hex");
  if (
    providedSignature.length !== expectedBuffer.length ||
    !/^[a-f\d]{128}$/i.test(signatureKey) ||
    !timingSafeEqual(providedSignature, expectedBuffer)
  ) {
    return null;
  }

  return {
    orderId,
    transactionStatus,
    fraudStatus:
      typeof body.fraud_status === "string" ? body.fraud_status : undefined,
    paymentType:
      typeof body.payment_type === "string" ? body.payment_type : undefined,
    grossAmount,
  };
}
