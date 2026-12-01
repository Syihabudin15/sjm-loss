import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestWaWebVersion,
} from "@whiskeysockets/baileys";
import pino from "pino";
import qrcode from "qrcode-terminal";
import { config } from "./config.mjs";
import { createWorkerHttpServer } from "./http_server.mjs";
import { handleCommandMessage } from "./command_service.mjs";

let sock = null;
let isConnected = false;
let pairingRequested = false;
let reconnectTimer = null;
let reconnectAttempt = 0;

function scheduleReconnect() {
  if (reconnectTimer) return;

  const delay = Math.min(3000 * 2 ** reconnectAttempt, 60000);
  reconnectAttempt += 1;
  console.log(`[WA] Mencoba reconnect dalam ${Math.round(delay / 1000)} detik.`);

  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    try {
      await startWhatsApp();
    } catch (error) {
      console.error("[WA] Gagal memulai ulang koneksi:", error);
      scheduleReconnect();
    }
  }, delay);
}

async function startWhatsApp() {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const { state, saveCreds } = await useMultiFileAuthState(config.authDir);
  const { version, isLatest, error } = await fetchLatestWaWebVersion();
  if (!isLatest) {
    const detail =
      error instanceof Error ? error.message : String(error ?? "unknown error");
    throw new Error(`Gagal mengambil versi WhatsApp Web terbaru: ${detail}`);
  }
  console.log(`[WA] Menggunakan WhatsApp Web versi ${version.join(".")}.`);

  const socket = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: "silent" }),
    browser: ["SJM-SIPP", "Chrome", "1.0.0"],
    printQRInTerminal: false,
  });
  sock = socket;

  socket.ev.on("creds.update", saveCreds);

  socket.ev.on("connection.update", async (update) => {
    if (socket !== sock) return;

    const { connection, lastDisconnect, qr } = update;

    if (qr && !socket.authState.creds.registered) {
      if (config.phoneNumber) {
        if (!pairingRequested) {
          pairingRequested = true;
          try {
            const cleanPhone = config.phoneNumber.replace(/\D/g, "");
            const code = await socket.requestPairingCode(cleanPhone);
            console.log("========================================");
            console.log("KODE PAIRING WHATSAPP:", code);
            console.log("========================================");
          } catch (error) {
            pairingRequested = false;
            console.error("[WA] Gagal meminta pairing code:", error);
          }
        }
      } else {
        console.log("[WA] Scan QR Code berikut:");
        qrcode.generate(qr, { small: true });
      }
    }

    if (connection === "open") {
      reconnectAttempt = 0;
      isConnected = true;
      pairingRequested = false;
      console.log("[WA] WhatsApp terhubung dan siap mengirim pesan.");
    }

    if (connection === "close") {
      if (socket !== sock) return;

      isConnected = false;
      pairingRequested = false;
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

      console.log(
        `[WA] Koneksi terputus (code: ${statusCode ?? "unknown"}). Reconnect: ${shouldReconnect}`,
      );

      if (shouldReconnect) {
        scheduleReconnect();
      } else {
        console.log(
          "[WA] Sesi ditolak (401/loggedOut). Pastikan tidak ada worker lain yang memakai auth_session yang sama. Jika tetap terjadi, sesi perlu dipasangkan ulang.",
        );
      }
    }
  });

  socket.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      await handleCommandMessage(socket, msg, {
        allowedGroups: config.allowedGroups,
        appPort: config.appPort,
        workerSecret: config.secret,
      });
    }
  });
}

const server = createWorkerHttpServer({
  getSocket: () => sock,
  isConnected: () => isConnected,
  secret: config.secret,
});

server.listen(config.port, "127.0.0.1", async () => {
  console.log(
    `[WA] Server lokal berjalan di http://127.0.0.1:${config.port}`,
  );
  try {
    await startWhatsApp();
  } catch (error) {
    console.error("[WA] Gagal memulai worker:", error);
    server.close(() => {
      process.exitCode = 1;
    });
  }
});
