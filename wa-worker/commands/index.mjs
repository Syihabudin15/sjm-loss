import { showInfo } from "./info.mjs";
import { listCommands } from "./list-command.mjs";
import { getReport } from "./report.mjs";
import { simulate } from "./simulasi.mjs";

const commandHandlers = new Map([
  ["@list_command", () => listCommands()],
  ["@update_report", (_, context) => getReport("@update_report", context)],
  ["@pending_report", (_, context) => getReport("@pending_report", context)],
  ["@info", () => showInfo()],
  ["@simulasi", (args, context) => simulate(args, context)],
  ["@simulasi_info", () => showSimulationInfo()],
]);

function showSimulationInfo() {
  return `❖ *Panduan Simulasi Pembiayaan*

Format: \`@simulasi [tanggal lahir DD/MM/YYYY] [nominal gaji] [nama bank kantor bayar] [nominal pelunasan]\`

• Tanggal lahir gunakan format \`DD/MM/YYYY\` (atau \`YYYY-MM-DD\`); gaji diisi dalam rupiah.
• Gaji diisi dalam rupiah, tanpa tanda titik maupun koma contoh (2500000) sama dengan senilai Rp. 2.500.000.
• Kantor bayar bersifat opsional. Jika diisi, gunakan nama atau kode kantor bayar yang aktif. Sistem memakainya untuk menentukan jenis pembiayaan;
• Sebagai alternatif kantor bayar, Anda dapat mengisi jenis pembiayaan, misalnya \`SK di tangan\`, \`mutasi\`, \`mutasi takeover\`, \`takeover\`, \`topup\`, atau \`rehab\`.
• Nominal pelunasan adalah jumlah kewajiban pembiayaan lama yang akan dilunasi (takeover). Nilai ini mengurangi jumlah *Terima Bersih* pada hasil simulasi. Untuk memasukkan nominal pelunasan, isi kantor bayar atau jenis pembiayaan terlebih dahulu.
• Jika tidak ada pelunasan, cukup hilangkan bagian nominal pelunasan.

Contoh:
\`@simulasi 01/01/1955 2500000\`
\`@simulasi 01/01/1955 2500000 Mantap\`
\`@simulasi 01/01/1955 2500000 Mantap 5000000\`
\`@simulasi 01/01/1955 2500000 Bws 5000000\`

> @SJM Notify`;
}

export function parseCommand(text) {
  const match = text.trim().match(/^(@[\w]+)(?:\s+([\s\S]*))?$/i);
  if (!match) return null;

  const name = match[1].toLowerCase();
  const handler = commandHandlers.get(name);
  if (!handler) return null;
  if (name !== "@simulasi" && match[2]) return null;

  return { name, args: match[2] || "", handler };
}

export function executeCommand(command, context) {
  return command.handler(command.args, context);
}
