import { cookies } from "next/headers";
import { jwtVerify, SignJWT } from "jose";
import { NextRequest, NextResponse } from "next/server";
import { JwtPayload } from "jsonwebtoken";
import { IUser } from "./IInterfaces";
import prisma from "./Prisma";
import { getAccessForPath } from "./AccessUtils";
import { Role } from "../generated/prisma/client";
import { clearCacheHash, getCacheJSON, setCacheJSON } from "./redisservice";
import {
  FACE_AUTH_GRACE_TTL,
  isFaceAuthVerified,
  setFaceAuthVerified,
} from "./FaceAuthUtils";

const secretKey = new TextEncoder().encode(process.env.APP_KEY || "secretcode");
const CACHE_TTL = 5 * 60 * 60; // 5 jam dalam detik untuk Redis

// Sesi role dengan face_auth dibatasi 2 jam sejak interaksi terakhir
export const FACE_AUTH_SESSION_TTL = 2 * 60 * 60;
export const FACE_AUTH_PATH = "/face-auth";
const DEFAULT_SESSION_TTL = 24 * 60 * 60; // 1 hari
// Sesi face_auth hanya diperpanjang maksimal sekali per menit (sliding expiry)
const FACE_AUTH_RENEW_INTERVAL = 60;

export const isFaceAuthSession = (payload: JwtPayload | null | undefined) =>
  payload?.user?.Role?.face_auth === true;

const sessionCookieOptions = (expires: Date) => ({
  expires,
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
});

export async function encrypt(
  payload: JwtPayload,
  ttlSeconds = DEFAULT_SESSION_TTL,
) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttlSeconds)
    .sign(secretKey);
}

export async function decrypt(params: string): Promise<JwtPayload> {
  const { payload } = await jwtVerify(params, secretKey, {
    algorithms: ["HS256"],
  });
  return payload;
}

export async function signIn(user: IUser, faceVerified = false) {
  const faceAuth = user.Role?.face_auth === true;
  const ttl = faceAuth ? FACE_AUTH_SESSION_TTL : DEFAULT_SESSION_TTL;
  const expires = new Date(Date.now() + ttl * 1000);
  const session = await encrypt(
    { user, expires, face_verified: !faceAuth || faceVerified },
    ttl,
  );

  (await cookies()).set("session", session, sessionCookieOptions(expires));
}

export async function signOut() {
  (await cookies()).set("session", "", {
    expires: new Date(0),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}
export async function getSession(): Promise<JwtPayload | null> {
  const session = (await cookies()).get("session")?.value;
  if (!session) return null;
  try {
    return await decrypt(session);
  } catch {
    return null;
  }
}

/**
 * Menandai sesi saat ini sudah lolos verifikasi wajah.
 * Sesi face_auth langsung diperpanjang 2 jam sejak verifikasi berhasil.
 */
export async function markFaceVerified(): Promise<boolean> {
  const token = (await cookies()).get("session")?.value;
  if (!token) return false;
  const payload = await decrypt(token).catch(() => null);
  if (!payload) return false;

  const ttl = isFaceAuthSession(payload)
    ? FACE_AUTH_SESSION_TTL
    : DEFAULT_SESSION_TTL;
  const expires = new Date(Date.now() + ttl * 1000);
  const session = await encrypt(
    { user: payload.user, expires, face_verified: true },
    ttl,
  );
  (await cookies()).set("session", session, sessionCookieOptions(expires));
  if (isFaceAuthSession(payload))
    await setFaceAuthVerified(payload.user.id, FACE_AUTH_GRACE_TTL);
  return true;
}

/**
 * Memperpanjang sesi face_auth selama masih ada interaksi user.
 * Mengembalikan payload terbaru, atau null jika sesi bukan face_auth.
 */
export async function renewSession(): Promise<JwtPayload | null> {
  const token = (await cookies()).get("session")?.value;
  if (!token) return null;
  const payload = await decrypt(token).catch(() => null);
  if (!payload || !isFaceAuthSession(payload)) return null;

  const ttl = FACE_AUTH_SESSION_TTL;
  const expires = new Date(Date.now() + ttl * 1000);
  const session = await encrypt(
    { user: payload.user, expires, face_verified: payload.face_verified === true },
    ttl,
  );
  (await cookies()).set("session", session, sessionCookieOptions(expires));
  if (payload.face_verified === true)
    await setFaceAuthVerified(payload.user.id, FACE_AUTH_GRACE_TTL);
  return { ...payload, expires, face_verified: payload.face_verified === true };
}

export async function refreshToken(request: NextRequest) {
  const sessionToken = request.cookies.get("session")?.value;
  if (!sessionToken) return NextResponse.redirect(new URL("/", request.url));

  // Optimasi: Gunakan decrypt langsung agar tidak double-read cookies
  const payload = await decrypt(sessionToken).catch(() => null);
  if (!payload) return NextResponse.redirect(new URL("/", request.url));

  const pathname = request.nextUrl.pathname;

  // Status verifikasi wajah berlaku lintas perangkat (Redis). Jika user sudah
  // verifikasi di perangkat lain, sesi di perangkat ini langsung dianggap lolos.
  let sessionPayload = payload;
  let forceRenew = false;
  if (
    isFaceAuthSession(payload) &&
    payload.face_verified !== true &&
    (await isFaceAuthVerified(payload.user.id))
  ) {
    sessionPayload = { ...payload, face_verified: true };
    forceRenew = true;
  }

  // Role dengan face_auth wajib verifikasi wajah sebelum membuka dashboard
  if (isFaceAuthSession(sessionPayload)) {
    if (pathname === FACE_AUTH_PATH) {
      if (sessionPayload.face_verified === true)
        return NextResponse.redirect(new URL("/dash", request.url));
      return await renewSessionOnResponse(
        sessionPayload,
        NextResponse.next(),
        forceRenew,
      );
    }
    if (sessionPayload.face_verified !== true)
      return NextResponse.redirect(new URL(FACE_AUTH_PATH, request.url));
  }

  if (payload && pathname === "/") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // Cek menu access
  const menuaccess = listMenuServer.find((f) => f.key === pathname);
  const needaccess = menuaccess ? menuaccess.needaccess : true;
  if (!needaccess)
    return await renewSessionOnResponse(
      sessionPayload,
      NextResponse.next(),
      forceRenew,
    );

  // OPTIMASI UTAMA: Menggunakan fungsi Cache menggantikan Prisma langsung
  const permission = await getRoleWithCache(payload.user.roleId);
  if (!permission)
    return NextResponse.redirect(new URL("/unauthorize", request.url));

  // Sesuaikan instansiasi object Role untuk fungsi hasAccess Anda
  const access = hasAccess(
    { id: payload.user.roleId, permission } as Role,
    pathname,
    "read",
  );

  if (!access)
    return NextResponse.redirect(new URL("/unauthorize", request.url));

  return await renewSessionOnResponse(
    sessionPayload,
    NextResponse.next(),
    forceRenew,
  );
}

/**
 * Sliding expiry: sesi face_auth diperpanjang 2 jam setiap ada interaksi
 * (navigasi halaman). Jika tidak ada interaksi selama 2 jam, cookie & JWT
 * kedaluwarsa sehingga sesi otomatis hilang.
 */
async function renewSessionOnResponse(
  payload: JwtPayload,
  response: NextResponse,
  force = false,
) {
  if (!isFaceAuthSession(payload)) return response;

  const nowSeconds = Math.floor(Date.now() / 1000);
  const issuedAt = typeof payload.iat === "number" ? payload.iat : 0;
  if (!force && nowSeconds - issuedAt < FACE_AUTH_RENEW_INTERVAL)
    return response;

  const expires = new Date((nowSeconds + FACE_AUTH_SESSION_TTL) * 1000);
  const session = await encrypt(
    {
      user: payload.user,
      expires,
      face_verified: payload.face_verified === true,
    },
    FACE_AUTH_SESSION_TTL,
  );
  response.cookies.set("session", session, sessionCookieOptions(expires));
  if (payload.face_verified === true)
    await setFaceAuthVerified(payload.user.id, FACE_AUTH_GRACE_TTL);
  return response;
}

async function getRoleWithCache(roleId: string) {
  // Cek Redis cache terlebih dahulu
  const cached = await getCacheJSON<{ permission: string }>(`role:${roleId}`);

  if (cached) {
    return cached.permission;
  }

  // Jika tidak ada di cache, ambil dari Database
  const role = await prisma.role.findUnique({
    where: { id: roleId },
    select: { permission: true },
  });

  if (role) {
    // Simpan ke Redis cache untuk request berikutnya
    await setCacheJSON(`role:${roleId}`, role, CACHE_TTL);
    return role.permission;
  }

  return null;
}

export async function clearRoleCache(roleId?: string) {
  if (roleId) {
    await clearCacheHash(`role:${roleId}`, "");
  } else {
    // Untuk menghapus semua role cache, gunakan clearCachePrefix
    const { clearCachePrefix } = await import("./redisservice");
    await clearCachePrefix("role:");
  }
}

function hasAccess(role: Role, path: string, action: string): boolean {
  return getUserAccess(role, path).includes(action);
}
function getUserAccess(role: Role, path: string): string[] {
  try {
    const permissions: { path: string; access: string[] }[] = JSON.parse(
      role.permission || "[]",
    );

    return getAccessForPath(permissions, path);
  } catch {
    return [];
  }
}

export const listMenuServer: { key: string; needaccess: boolean }[] = [
  {
    key: "/dash",
    needaccess: false,
  },
  {
    key: "/face-auth",
    needaccess: false,
  },
  {
    key: "/dashboard",
    needaccess: true,
  },
  {
    key: "/dashboardbis",
    needaccess: true,
  },
  {
    key: "/dashboard_fronting",
    needaccess: true,
  },
  {
    key: "/simulasi",
    needaccess: true,
  },
  {
    key: "/forms",
    needaccess: true,
  },
  {
    key: "/monitoring",
    needaccess: true,
  },
  {
    key: "/pendingdata",
    needaccess: true,
  },
  {
    key: "/proses/verif",
    needaccess: true,
  },
  {
    key: "/proses/slik",
    needaccess: true,
  },
  {
    key: "/proses/approv",
    needaccess: true,
  },
  {
    key: "/pencairan/print",
    needaccess: true,
  },
  {
    key: "/pencairan/dropping",
    needaccess: true,
  },
  {
    key: "/ttpb/print",
    needaccess: true,
  },
  {
    key: "/ttpb/dropping",
    needaccess: true,
  },
  {
    key: "/ttpj/print",
    needaccess: true,
  },
  {
    key: "/ttpj/dropping",
    needaccess: true,
  },
  {
    key: "/nominatif",
    needaccess: true,
  },
  {
    key: "/tmftb",
    needaccess: true,
  },
  {
    key: "/tagihan",
    needaccess: true,
  },
  {
    key: "/debitur",
    needaccess: true,
  },
  {
    key: "/pelunasan",
    needaccess: true,
  },
  {
    key: "/lapkeu/coa",
    needaccess: true,
  },
  {
    key: "/lapkeu/jurnal",
    needaccess: true,
  },
  {
    key: "/lapkeu/neraca",
    needaccess: true,
  },
  {
    key: "/lapkeu/neraca-rugilaba",
    needaccess: true,
  },
  {
    key: "/lapkeu/rugilaba",
    needaccess: true,
  },
  {
    key: "/database",
    needaccess: true,
  },
  {
    key: "/master/users",
    needaccess: true,
  },
  {
    key: "/profile",
    needaccess: false,
  },
  {
    key: "/master/roles",
    needaccess: true,
  },
  {
    key: "/master/mitra",
    needaccess: true,
  },
  {
    key: "/master/user",
    needaccess: true,
  },
  {
    key: "/master/area",
    needaccess: true,
  },
  {
    key: "/master/jenis",
    needaccess: true,
  },
  {
    key: "/master/agent",
    needaccess: true,
  },
  {
    key: "/master/payoffice",
    needaccess: true,
  },
  {
    key: "/master/insurance",
    needaccess: true,
  },
  {
    key: "/visit",
    needaccess: true,
  },
  {
    key: "/visit/report",
    needaccess: true,
  },
];
