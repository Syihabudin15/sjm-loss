import "dotenv/config";
import cron from "node-cron";

const appPort = process.env.PORT || process.env.APP_PORT || "6001";
const appUrl =
  process.env.CRON_APP_URL || `http://127.0.0.1:${appPort}`;
const cronSecret = process.env.CRON_WORKER_SECRET || "";

async function runDailyOtsCleanup() {
  console.log("[CRON] Data OTS Menjalankan tugas pukul 01:00 WIB...");

  if (!cronSecret) {
    console.error("[CRON] CRON_WORKER_SECRET belum dikonfigurasi.");
    return;
  }

  try {
    const response = await fetch(
      new URL("/api/cron/ots-cleanup", appUrl),
      {
        method: "POST",
        headers: { "x-cron-secret": cronSecret },
      },
    );
    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.msg || `API gagal dengan status ${response.status}.`,
      );
    }

    console.log(
      `[CRON] Data OTS berhasil dijalankan. ${result.deleted} data berhasil dihapus.`,
    );
  } catch (error) {
    console.error("[CRON] Data OTS gagal menjalankan tugas:", error);
  }
}

cron.schedule("0 1 * * *", runDailyOtsCleanup, {
  timezone: "Asia/Jakarta",
});

if (!cronSecret) {
  console.error(
    "[CRON] CRON_WORKER_SECRET belum dikonfigurasi; request pembersihan akan gagal.",
  );
}

console.log(
  "[CRON] Worker aktif. Jadwal: setiap hari 01:00 WIB (Asia/Jakarta).",
);

function shutdown(signal) {
  console.log(`[CRON] Menerima sinyal ${signal}, worker dihentikan.`);
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
