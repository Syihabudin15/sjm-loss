import { getJakartaDay } from "@/libs/AbsenceUtils";
import {
  createGuestBookOncePerDay,
  normalizeGuestPhone,
  parseGuestBook,
} from "@/libs/GuestBookUtils";
import { Prisma } from "../../../../generated/prisma/client";
import { NextRequest, NextResponse } from "next/server";

const SUBMISSION_COOKIE = "guest_book_submitted_today";

const getCookieMaxAge = () => {
  const { end } = getJakartaDay();
  return Math.max(1, Math.ceil((end.getTime() - Date.now()) / 1000));
};

function lockedResponse(message: string) {
  const response = NextResponse.json({ msg: message }, { status: 409 });
  response.cookies.set(SUBMISSION_COOKIE, "1", {
    httpOnly: true,
    maxAge: getCookieMaxAge(),
    path: "/api/guest_book/public",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function GET(request: NextRequest) {
  return NextResponse.json(
    {
      alreadySubmitted:
        request.cookies.get(SUBMISSION_COOKIE)?.value === "1",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  if (request.cookies.get(SUBMISSION_COOKIE)?.value === "1") {
    return lockedResponse(
      "Buku tamu sudah diisi dari perangkat ini hari ini. Silakan isi kembali besok.",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ msg: "Data tidak valid." }, { status: 400 });
  }

  const parsed = parseGuestBook(body);
  if (!parsed || !parsed.phone) {
    return NextResponse.json(
      { msg: "Nama, nomor telepon, tanggal, dan data peserta wajib valid." },
      { status: 400 },
    );
  }

  const normalizedPhone = normalizeGuestPhone(parsed.phone);
  if (normalizedPhone.length < 8 || normalizedPhone.length > 15) {
    return NextResponse.json(
      { msg: "Nomor telepon tidak valid. Periksa kembali nomor Anda." },
      { status: 400 },
    );
  }

  const now = new Date();

  try {
    const created = await createGuestBookOncePerDay({
      ...parsed,
      date_come: now,
      status_come: true,
      result_desc: null,
      file: null,
    });

    if (!created) {
      return lockedResponse(
        "Nomor telepon ini sudah digunakan untuk mengisi buku tamu hari ini. Silakan isi kembali besok.",
      );
    }

    const response = NextResponse.json(
      { msg: "Data kunjungan berhasil dicatat." },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(SUBMISSION_COOKIE, "1", {
      httpOnly: true,
      maxAge: getCookieMaxAge(),
      path: "/api/guest_book/public",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    return response;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      return lockedResponse(
        "Buku tamu sedang diproses. Muat ulang halaman untuk memastikan status pengisian.",
      );
    }
    console.error("Gagal menyimpan pengisian buku tamu publik:", error);
    return NextResponse.json(
      { msg: "Gagal menyimpan data buku tamu." },
      { status: 500 },
    );
  }
}
