This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Absensi mobile

Absensi hanya ditampilkan pada perangkat mobile untuk pengguna dengan izin
absensi pada role-nya. Kamera memproses wajah di browser; face descriptor
disimpan pada kolom `User.vector` dan dicocokkan oleh API saat absensi. Saat
masuk/pulang, satu frame kamera dikirim ke server, diberi watermark nama,
waktu, alamat lengkap, dan koordinat, lalu disimpan di Azure. URL foto
disimpan pada `AbsenceDetail.file`; `AbsenceDetail.files` tidak digunakan
karena disediakan untuk Visit. Browser harus mengakses aplikasi melalui HTTPS
agar kamera dan geolocation dapat digunakan. Pencocokan descriptor ini belum
menyediakan deteksi liveness/anti-spoof.

Alamat lokasi dibaca melalui OpenStreetMap Nominatim. Koordinat dikirim ke
layanan tersebut untuk reverse geocoding. Atur `NOMINATIM_USER_AGENT` menjadi
identitas aplikasi beserta kontak operator sebelum deployment dan ikuti
kebijakan penggunaan layanan Nominatim.

## Data Visit

Menu Data Visit menggunakan permission `/visit`: `read` untuk membuka rekap dan
`write` untuk menambahkan kunjungan. Rekap mengikuti `Role.data_status`, dapat
difilter dengan rentang tanggal dan nama user, serta menampilkan detail absensi
dan kunjungan per tanggal. Visit ditambahkan langsung ke `AbsenceDetail` dengan
`type: VISIT`, keterangan pada `desc`, URL foto ber-watermark pada `files`, dan
field `file` kosong. Foto diambil dari kamera (maksimal 10 foto JPEG per
kunjungan), diberi watermark nama, waktu, alamat, dan koordinat, lalu disimpan
di Azure. Kamera serta geolocation memerlukan HTTPS.

## BRIAPI transfer

Atur `TX_MODE=sandbox`, `TX_BASE_URL=https://sandbox.partner.api.bri.co.id`,
`TX_CLIENT_ID`, dan `TX_CLIENT_SECRET` di environment server. Pastikan host
`TX_BASE_URL` cocok dengan `TX_MODE`; aplikasi menolak konfigurasi yang
berbeda. Transfer dilakukan melalui halaman `/transfer` dan endpoint
`POST /api/transfer`. Kredensial BRIAPI hanya digunakan di server.
Untuk permintaan SNAP, atur juga `TX_SECRET_KEY` sebagai private key RSA PEM
yang public key-nya terdaftar untuk `TX_CLIENT_ID`, serta `TX_PARTNER_ID` dan
`TX_CHANNEL_ID`.

## Midtrans (fondasi)

Atur `MIDTRANS_SERVER_KEY` sebagai secret server dan `MIDTRANS_IS_PRODUCTION`
menjadi `false` untuk Sandbox atau `true` untuk Production. Jangan gunakan
Server Key di browser. Buat transaksi Snap melalui `POST /api/midtrans/transactions`
dengan session login dan body JSON `{"amount": 10000}`. API mengembalikan
`orderId`, `token`, dan `redirect_url`; `amount` adalah nominal rupiah berupa
bilangan bulat positif.

Daftarkan `https://<domain-aplikasi>/api/midtrans/webhook` sebagai Payment
Notification URL di dashboard Midtrans. Endpoint ini memverifikasi
`signature_key` dengan Server Key. Tahap fondasi ini belum menyimpan transaksi
atau mengaitkan `orderId` dengan user. Notifikasi valid hanya diakui, tanpa
menambah saldo wallet. Simpan relasi transaksi-user dan proses saldo secara
idempoten saat model wallet/ledger ditambahkan.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
