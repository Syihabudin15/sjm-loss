import { showInfo } from "./info.mjs";
import { listCommands } from "./list-command.mjs";
import { getReport } from "./report.mjs";
import { simulate, simulateFormat } from "./simulasi.mjs";

const commandHandlers = new Map([
  ["@list_command", () => listCommands()],
  ["@update_report", (_, context) => getReport("@update_report", context)],
  ["@pending_report", (_, context) => getReport("@pending_report", context)],
  ["@info", () => showInfo()],
  ["@simulasi", (args, context) => simulate(args, context)],
  ["@format_simulasi", (args, context) => simulateFormat(args, context)],
  ["@simulasi_info", () => showSimulationInfo()],
]);

function showSimulationInfo() {
  return `❖ *Panduan Simulasi Pembiayaan*

Ada 2 format:
1. \`@simulasi [tanggal lahir DD/MM/YYYY] [nominal gaji] [nama bank/kode kantor bayar atau jenis pembiayaan] [nominal pelunasan] [tenor=bulan] [plafond=rupiah]\`
2. \`@simulasi [kode mitra] [tanggal lahir DD/MM/YYYY] [nominal gaji] [nama bank/kode kantor bayar atau jenis pembiayaan] [nominal pelunasan] [tenor=bulan] [plafond=rupiah]\`

• Tanggal lahir gunakan format \`DD/MM/YYYY\` (atau \`YYYY-MM-DD\`).
• Gaji diisi dalam rupiah, tanpa tanda titik maupun koma contoh (2500000) sama dengan senilai Rp. 2.500.000.
• Kantor bayar bersifat opsional. Jika diisi, gunakan nama atau kode kantor bayar yang aktif. Sistem memakainya untuk menentukan jenis pembiayaan;
• Sebagai alternatif kantor bayar, Anda dapat mengisi jenis pembiayaan, misalnya \`SK di tangan\`, \`mutasi\`, \`mutasi takeover\`, \`takeover\`, atau \`topup\`.
• Nominal pelunasan adalah jumlah kewajiban pembiayaan lama yang akan dilunasi (takeover). Nilai ini mengurangi jumlah *Terima Bersih* pada hasil simulasi. Untuk memasukkan nominal pelunasan, isi kantor bayar atau jenis pembiayaan terlebih dahulu.
• Jika tidak ada pelunasan, cukup hilangkan bagian nominal pelunasan.
• Untuk memilih mitra tertentu, letakkan kode mitra di awal, misalnya \`@simulasi HM 11/11/1955 2500000\`.

Format berlabel juga tersedia melalui \`@format_simulasi\`:
\`@format_simulasi
Nama: examplename
Tanggal lahir: 11/08/1955
Gaji: 1.000.000
Bank: BWS
Takeover: 50.000.000
Sisa Gaji: 500.000
BPP: (optional) 100.000
Tenor: (optional) 24
Plafond: (optional) 100.000.000
Mitra: (optional)\`

• Mitra (kode mitra), nama, kantor bayar, takeover, sisa gaji, BPP, tenor, dan plafond bersifat opsional. BPP dan plafond diisi sebagai nominal rupiah. Tenor diisi dalam bulan. Jika tenor atau plafond melebihi batas maksimum berdasarkan usia, gaji, dan produk, sistem menggunakan batas maksimum tersebut. Letakkan Mitra di baris terakhir. Gaji pada gambar tetap menampilkan gaji penuh. Jika sisa gaji diisi, perhitungan plafon menggunakan gaji dikurangi sisa gaji dan Rp100.000.

Contoh:
\`@simulasi 01/01/1955 2500000\`
\`@simulasi 01/01/1955 2500000 Mantap\`
\`@simulasi 01/01/1955 2500000 Mantap 5000000\`
\`@simulasi 01/01/1955 2500000 Bws 5000000\`
\`@simulasi HM 01/01/1955 2500000 Mantap 5000000\`

> _@SJM Notify_`;
}

export function parseCommand(text) {
  const match = text.trim().match(/^(@[\w]+)(?:\s+([\s\S]*))?$/i);
  if (!match) return null;

  const name = match[1].toLowerCase();
  const handler = commandHandlers.get(name);
  if (!handler) return null;
  if (!["@simulasi", "@format_simulasi"].includes(name) && match[2]) {
    return null;
  }

  return { name, args: match[2] || "", handler };
}

export function executeCommand(command, context) {
  return command.handler(command.args, context);
}
