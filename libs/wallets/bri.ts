const baseurl = process.env.TX_BASE_URL!;
const client_id = process.env.TX_CLIENT_ID!;
const client_secret = process.env.TX_CLIENT_SECRET!;
const private_key = process.env.TX_PRIVATE_KEY!;
const partner_id = process.env.TX_PARTNER_ID!;
const channel_id = process.env.TX_CHANNEL_ID!;

import crypto from "node:crypto";
import { getSnapToken } from "./utils";

export const CheckAccount = async (params: {
  account_no: string;
  beneficiaryBankCode: string;
  external_id: string;
}) => {
  const endpoint = "/intrabank/snap/v2.0/account-inquiry-internal";
  const time = new Date();
  const token = await getSnapToken(baseurl, private_key, client_id, time);
  const bodystr = JSON.stringify({
    beneficiaryAccountNo: params.account_no,
    beneficiaryBankCode: params.beneficiaryBankCode,
  });

  const timestamp = time.toISOString();
  const bodyHash = crypto
    .createHash("sha256")
    .update(bodystr, "utf8")
    .digest("hex")
    .toLocaleLowerCase();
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
