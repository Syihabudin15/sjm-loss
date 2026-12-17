export function showInfo() {
  return `> - Perintah laporan dan informasi umum hanya bisa dipanggil di group internal yang sudah dikonfigurasi oleh Tim IT SJM atau group mitra yang terdaftar di SJM.
> - Dapat dijalankan di group mitra dengan mengkonfigurasikan dulu group id di data mitra. 
> - Jika dipanggil di group mitra, maka data yang ditampilkan hanya data yang terhubung dengan mitra tersebut. 
> - Simulasi pembiayaan dan panduannya juga tersedia di chat pribadi melalui \`@simulasi\`, \`@format_simulasi\`, dan \`@simulasi_info\`.
> - Format tanpa pilihan Sumdan: \`@simulasi [tgl lahir] [gaji] [kantor bayar/jenis pembiayaan] [pelunasan] [tenor=bulan] [plafond=rupiah]\`.
> - Format dengan pilihan Sumdan: \`@simulasi [kode Sumdan] [tgl lahir] [gaji] [kantor bayar/jenis pembiayaan] [pelunasan] [tenor=bulan] [plafond=rupiah]\`, misalnya \`@simulasi HM 01/01/1955 2500000 Mantap 5000000 tenor=24 plafond=100000000\`.
> - Daftar perintah yang tersedia dapat di cek di \`@list_command\`. 
> - Fitur ini masih dalam tahap pengembangan. Mohon pengertiannya jika dalam penggunaanya masih terdapat beberapa kendala.

> @SJM Notify`;
}
