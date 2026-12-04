import assert from "node:assert/strict";
import test from "node:test";
import { sendWaNotification } from "../libs/whatsapp";

test("treats a partial worker response as a failed WhatsApp notification", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        ok: false,
        results: [{ jid: "628123456789@s.whatsapp.net", ok: false }],
      }),
      { status: 207 },
    );

  try {
    assert.equal(
      await sendWaNotification("Konfirmasi buku tamu", "628123456789"),
      false,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("accepts a successful WhatsApp worker response", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ ok: true, results: [] }), { status: 200 });

  try {
    assert.equal(
      await sendWaNotification("Konfirmasi buku tamu", "628123456789"),
      true,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
