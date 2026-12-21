import Redis from "ioredis";

// Timeout + tanpa antrean offline agar aplikasi tidak menggantung ketika
// server cache lambat/tidak terjangkau. Semua pemakaian cache di
// redisservice.ts sudah menangani error (fallback ke database).
const redisClient = new Redis(
  process.env.REDIS_URL || "redis://localhost:6379",
  {
    lazyConnect: true,
    connectTimeout: 4000,
    commandTimeout: 2500,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  },
);

// Catatan: koneksi dibuat otomatis (lazy) saat command cache pertama dipanggil.
// Dengan enableOfflineQueue=false, command gagal cepat bila cache tidak
// terjangkau sehingga request tidak menggantung.

// Anda tetap bisa memantau event jika terjadi error atau berhasil koneksi
redisClient.on("error", (err) => console.error("Redis Client Error", err));

export default redisClient;
