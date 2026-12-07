import crypto from "node:crypto";

type BriConfig = {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
};

function getBriConfig(): BriConfig {
  const mode = process.env.TX_MODE?.trim().toLowerCase() || "sandbox";
  if (mode !== "sandbox" && mode !== "production") {
    throw new Error("TX_MODE harus bernilai sandbox atau production.");
  }

  const expectedBaseUrl =
    mode === "sandbox"
      ? "https://sandbox.partner.api.bri.co.id"
      : "https://partner.api.bri.co.id";
  const baseUrl = (process.env.TX_BASE_URL?.trim() || expectedBaseUrl).replace(
    /\/+$/,
    "",
  );
  const configuredUrl = new URL(baseUrl);
  if (
    configuredUrl.protocol !== "https:" ||
    configuredUrl.host !== new URL(expectedBaseUrl).host
  ) {
    throw new Error(`TX_BASE_URL tidak sesuai dengan mode ${mode}.`);
  }

  const clientId = process.env.TX_CLIENT_ID?.trim();
  const clientSecret = process.env.TX_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("TX_CLIENT_ID dan TX_CLIENT_SECRET wajib dikonfigurasi.");
  }

  return { baseUrl, clientId, clientSecret };
}

async function readJsonResponse(response: Response): Promise<unknown> {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      `BRI API mengembalikan respons bukan JSON (HTTP ${response.status}).`,
    );
  }
}

// 1. Ambil OAuth 2.0 Access Token
export async function getBriAccessToken(): Promise<string> {
  const { baseUrl, clientId, clientSecret } = getBriConfig();
  const form = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
  });
  const response = await fetch(
    `${baseUrl}/oauth/client_credential/accesstoken?grant_type=client_credentials`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: form.toString(),
      cache: "no-store",
    },
  );

  const data = await readJsonResponse(response);
  if (
    !response.ok ||
    !data ||
    typeof data !== "object" ||
    !("access_token" in data) ||
    typeof data.access_token !== "string"
  ) {
    throw new Error(`Gagal mendapatkan token BRI (HTTP ${response.status}).`);
  }
  return data.access_token;
}

// 2. Generate HMAC-SHA256 Signature
export function generateBriSignature(
  path: string,
  verb: string,
  token: string,
  timestamp: string,
  body: string,
  clientSecret = process.env.TX_CLIENT_SECRET,
): string {
  if (!clientSecret) {
    throw new Error("TX_CLIENT_SECRET wajib dikonfigurasi.");
  }
  const payload = `path=${path}&verb=${verb}&token=Bearer ${token}&timestamp=${timestamp}&body=${body}`;
  return crypto
    .createHmac("sha256", clientSecret)
    .update(payload)
    .digest("base64");
}

function formatJakartaDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );
  return `${values.day}-${values.month}-${values.year} ${values.hour}:${values.minute}:${values.second}`;
}

// 3. Eksekusi Transfer Sesama BRI
export async function executeBriInternalTransfer(params: {
  noReferral: string;
  sourceAccount: string;
  beneficiaryAccount: string;
  amount: string;
  remark: string;
}) {
  const { baseUrl, clientSecret } = getBriConfig();
  const token = await getBriAccessToken();
  const path = "/v3.1/transfer/internal";
  const verb = "POST";
  const timestamp = new Date().toISOString();
  const bodyString = JSON.stringify({
    ...params,
    feeType: "OUR",
    transactionDateTime: formatJakartaDateTime(new Date()),
  });

  const signature = generateBriSignature(
    path,
    verb,
    token,
    timestamp,
    bodyString,
    clientSecret,
  );

  const response = await fetch(`${baseUrl}${path}`, {
    method: verb,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      "BRI-Timestamp": timestamp,
      "BRI-Signature": signature,
    },
    body: bodyString,
    cache: "no-store",
  });

  const data = await readJsonResponse(response);
  return { status: response.status, data };
}
