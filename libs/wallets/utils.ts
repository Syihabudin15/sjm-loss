import moment from "moment";
import crypto from "node:crypto";

export function getSnapTimestamp(date = new Date()): string {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const iso = wib.toISOString();
  return `${iso.slice(0, 23)}+07:00`;
}

export async function getSnapToken(
  BASEURL: string,
  PRIVATE_KEY: string,
  CLIENT_ID: string,
  times: Date,
  endpoint?: string,
) {
  const timestamp = moment(times).format("YYYY-MM-DDTHH:mm:ss.SSSZ");
  const stringToSign = `${CLIENT_ID}|${timestamp}`;
  const sign = crypto.createSign("RSA-SHA256");
  sign.update(stringToSign, "utf8");
  sign.end();

  const signature = sign.sign(PRIVATE_KEY, "base64");
  const url = `${BASEURL.replace(/\/+$/, "")}${endpoint ? endpoint : "/snap/v1.0/access-token/b2b"}`;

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

  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text}`);

  const json = JSON.parse(text);
  if (!json.accessToken) throw new Error(`Tidak ada accessToken: ${text}`);
  return json.accessToken;
}
