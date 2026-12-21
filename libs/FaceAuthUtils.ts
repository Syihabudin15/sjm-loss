import prisma from "./Prisma";
import { getJakartaDay, isFaceVector } from "./AbsenceUtils";
import { clearCacheHash, getCacheJSON, setCacheJSON } from "./redisservice";

/**
 * Masa berlaku status verifikasi wajah per user (lintas perangkat).
 * Setelah 2 jam tanpa interaksi, status hangus dan login berikutnya wajib
 * verifikasi wajah lagi.
 */
export const FACE_AUTH_GRACE_TTL = 2 * 60 * 60;
// Redis tidak boleh memblokir login/gate bila server cache lambat atau mati
const FACE_AUTH_REDIS_TIMEOUT = 1500;

const faceAuthCacheKey = (userId: string) => `faceauth:${userId}`;

const withTimeout = async <T>(task: Promise<T>, fallback: T): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), FACE_AUTH_REDIS_TIMEOUT);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

/** Apakah user sudah lolos verifikasi wajah di perangkat mana pun. */
export const isFaceAuthVerified = async (userId: string) => {
  const cached = await withTimeout(
    getCacheJSON<{ verified: boolean }>(faceAuthCacheKey(userId)),
    null,
  );
  return cached?.verified === true;
};

/** Menandai (atau memperpanjang) status verifikasi wajah user. */
export const setFaceAuthVerified = async (
  userId: string,
  ttlSeconds = FACE_AUTH_GRACE_TTL,
) => {
  await withTimeout(
    setCacheJSON(faceAuthCacheKey(userId), { verified: true }, ttlSeconds),
    undefined,
  );
};

/** Menghapus status verifikasi wajah user. */
export const clearFaceAuthVerified = async (userId: string) => {
  await withTimeout(clearCacheHash(faceAuthCacheKey(userId)), undefined);
};

/**
 * Membaca vektor wajah user. Kolom `vector` bertipe JSON sehingga dibaca
 * sebagai teks mentah agar tidak di-parse otomatis oleh driver database.
 */
export const readFaceVector = async (
  userId: string,
): Promise<number[] | null> => {
  const rows = await prisma.$queryRaw<{ vector: string | null }[]>`
    SELECT CAST(\`vector\` AS CHAR) AS vector
    FROM \`user\`
    WHERE \`id\` = ${userId}
    LIMIT 1
  `;
  const raw = rows[0]?.vector;
  if (!raw) return null;

  try {
    const vector: unknown = JSON.parse(raw);
    return isFaceVector(vector) ? vector : null;
  } catch (error) {
    console.error("User face vector contains invalid JSON", { userId, error });
    return null;
  }
};

export const hasFaceAuthAccess = async (roleId: string) => {
  const role = await prisma.role.findUnique({
    where: { id: roleId },
    select: { face_auth: true },
  });
  return role?.face_auth === true;
};

/**
 * Menyimpan hasil verifikasi wajah login ke absence detail dengan type
 * FACEAUTH. Absence harian dibuat otomatis jika belum tersedia.
 */
export const recordFaceAuthDetail = async (
  userId: string,
  description: string,
) => {
  const now = new Date();
  const day = getJakartaDay(now);

  return prisma.$transaction(async (transaction) => {
    let absence = await transaction.absence.findFirst({
      where: { userId, date: { gte: day.start, lt: day.end } },
      select: { id: true },
    });
    if (!absence) {
      absence = await transaction.absence.create({
        data: { userId, date: day.start },
        select: { id: true },
      });
    }

    return transaction.absenceDetail.create({
      data: {
        absenceId: absence.id,
        type: "FACEAUTH",
        time: now,
        geo_in: "",
        geo_out: "",
        desc: description,
      },
    });
  });
};
