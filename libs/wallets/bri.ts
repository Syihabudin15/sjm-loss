const baseurl = process.env.BRI_BASE_URL!;
const client_id = process.env.BRI_CLIENT_ID!;
const client_secret = process.env.BRI_CLIENT_SECRET!;
const private_key = process.env.BRI_PRIVATE_KEY!.replace(/\\n/g, "\n");
const partner_id = process.env.BRI_PARTNER_ID!;
const channel_id = process.env.BRI_CHANNEL_ID!;

import crypto from "node:crypto";
import { getSnapTimestamp, getSnapToken } from "./utils";

export const CheckAccount = async (params: {
  account_no: string;
  external_id: string;
}) => {
  const endpoint = "/intrabank/snap/v2.0/account-inquiry-internal";
  const timestamp = getSnapTimestamp();
  const token = await getSnapToken(baseurl, private_key, client_id, timestamp);
  const bodystr = JSON.stringify({ beneficiaryAccountNo: params.account_no });

  const bodyHash = crypto
    .createHash("sha256")
    .update(bodystr, "utf8")
    .digest("hex");
  const stringToSign = ["POST", endpoint, token, bodyHash, timestamp].join(":");
  const signature = crypto
    .createHmac("sha512", client_secret)
    .update(stringToSign, "utf8")
    .digest("base64");

  const res = await fetch(`${baseurl}:${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "X-PARTNER-ID": partner_id,
      "X-EXTERNAL-ID": params.external_id,
      "X-TIMESTAMP": timestamp,
      "X-SIGNATURE": signature,
      "CHANNEL-ID": channel_id,
    },
    body: bodystr,
  });

  const text = await res.text();
  return JSON.parse(text);
};
