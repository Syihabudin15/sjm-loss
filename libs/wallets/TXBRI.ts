import crypto from "node:crypto";
import "dotenv/config";

// ============ CONFIG ============
const BASE_URL = process.env.TX_BASE_URL!;
const CLIENT_ID = process.env.TX_CLIENT_ID!;
const CLIENT_SECRET = process.env.TX_CLIENT_SECRET!;
const PRIVATE_KEY = process.env.TX_PRIVATE_KEY!.replace(/\\n/g, "\n");
const PUBLIC_KEY = process.env.TX_PUBLIC_KEY?.replace(/\\n/g, "\n");
const PARTNER_ID = process.env.TX_PARTNER_ID!;
const CHANNEL_ID = process.env.TX_CHANNEL_ID!;

// ============ TIMESTAMP ============
function snapTimestamp(date = new Date()): string {
  // Geser ke WIB (+07:00), format: yyyy-MM-ddTHH:mm:ss.SSS+07:00
  // const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  // const iso = wib.toISOString();
  // return `${iso.slice(0, 23)}+07:00`;
  return date.toISOString().replace("Z", "+00:00");
}

// ============ SIGNATURE ============
function signToken(timestamp: string): string {
  const stringToSign = `${CLIENT_ID}|${timestamp}`;
  console.log("[sign] stringToSign Token:", stringToSign);
  return crypto
    .createSign("RSA-SHA256")
    .update(stringToSign, "utf8")
    .sign(PRIVATE_KEY, "base64");
}

function verifyToken(timestamp: string, signature: string): boolean {
  if (!PUBLIC_KEY) return true; // skip kalau tidak ada public key
  const stringToSign = `${CLIENT_ID}|${timestamp}`;
  return crypto
    .createVerify("RSA-SHA256")
    .update(stringToSign, "utf8")
    .verify(PUBLIC_KEY, signature, "base64");
}

// ============ GET TOKEN ============
async function getAccessToken(): Promise<string> {
  const timestamp = snapTimestamp();
  const signature = signToken(timestamp);

  // Self-verify: pastikan private key cocok dengan public key
  if (PUBLIC_KEY) {
    const ok = verifyToken(timestamp, signature);
    console.log("[verify] key pair cocok:", ok);
    if (!ok) throw new Error("Private key tidak cocok dengan public key!");
  }

  const url = `${BASE_URL.replace(/\/+$/, "")}/snap/v1.0/access-token/b2b`;
  console.log("[request] POST", url, "| timestamp:", timestamp);

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CLIENT-KEY": CLIENT_ID,
      "X-TIMESTAMP": timestamp,
      "X-SIGNATURE": signature,
    },
    body: JSON.stringify({ grantType: "client_credentials" }),
  });

  const text = await res.text();
  console.log("[response]", res.status, text);

  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text}`);

  const json = JSON.parse(text);
  if (!json.accessToken) throw new Error(`Tidak ada accessToken: ${text}`);
  return json.accessToken;
}

// ============ CALL TRANSACTION API ============
export async function callApi(method: string, path: string, body?: unknown) {
  const token = await getAccessToken();
  const timestamp = snapTimestamp();
  const externalId = `12345678901234567890`;

  // HMAC-SHA512 signature untuk transaksi
  const bodyStr = body ? JSON.stringify(body) : "";
  const bodyHash = crypto
    .createHash("sha256")
    .update(bodyStr, "utf8")
    .digest("hex");
  const stringToSign = [
    method.toUpperCase(),
    path,
    token,
    bodyHash,
    timestamp,
  ].join(":");
  console.log("[sign] stringToSign request:", stringToSign);
  const signature = crypto
    .createHmac("sha512", CLIENT_SECRET)
    .update(stringToSign, "utf8")
    .digest("base64");

  const url = `${BASE_URL.replace(/\/+$/, "")}${path}`;
  console.log(`[request] ${method} ${url} | externalId: ${externalId}`);

  const res = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "X-PARTNER-ID": PARTNER_ID,
      "X-EXTERNAL-ID": externalId,
      "X-TIMESTAMP": timestamp,
      "X-SIGNATURE": signature,
      "CHANNEL-ID": CHANNEL_ID,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  console.log("[response]", res.status, text);
  return JSON.parse(text);
}

// ============ TEST ============
// (async () => {
//   try {
//     console.log("=== TEST GET TOKEN ===");
//     const token = await getAccessToken();
//     console.log("✅ token OK:", token.slice(0, 20) + "...");
//   } catch (e) {
//     console.error("❌ GAGAL:", (e as Error).message);
//     process.exit(1);
//   }
// })();
