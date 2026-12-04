import { getJakartaDay } from "@/libs/AbsenceUtils";
import {
  createGuestBookOncePerDay,
  normalizeGuestPhone,
  parseGuestBook,
} from "@/libs/GuestBookUtils";
import { sendWaNotification } from "@/libs/whatsapp";
import { Prisma } from "../../../../generated/prisma/client";
import { NextRequest, NextResponse } from "next/server";

const SUBMISSION_COOKIE = "guest_book_submitted_today";

function formatMessageValue(value: string | null, maxLength: number) {
  const formatted = value?.replace(/\s+/g, " ").trim().slice(0, maxLength);
  return formatted || "-";
}

function createGuestBookWhatsAppMessage(
  guest: NonNullable<ReturnType<typeof parseGuestBook>>,
  companyName: string,
) {
  const visitDate = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "full",
    timeStyle: "short",
  }).format(guest.date_come);
  const participants = guest.participants.length
    ? guest.participants
        .map(
          (participant, index) =>
            `${index + 1}. ${formatMessageValue(participant.name, 150)} | ` +
            `Telepon: ${formatMessageValue(participant.phone, 30)} | ` +
            `Keterangan: ${formatMessageValue(participant.desc, 200)}`,
        )
        .join("\n")
    : "-";

  return [
    `Halo ${formatMessageValue(guest.name, 150)},`,
    `Terima kasih telah mengisi buku tamu ${companyName}.`,
    "",
    "Berikut detail kunjungan yang Anda isi:",
    `Nama: ${formatMessageValue(guest.name, 150)}`,
    `Nomor telepon: ${formatMessageValue(guest.phone, 30)}`,
    `Email: ${formatMessageValue(guest.email, 150)}`,
    `Alamat / instansi: ${formatMessageValue(guest.address, 300)}`,
    `Tanggal kunjungan: ${visitDate}`,
    `Keperluan: ${formatMessageValue(guest.desc, 1000)}`,
    "Peserta lain:",
    participants,
    "",
    "Data kunjungan Anda telah tercatat di buku tamu.",
  ].join("\n");
}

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
  if (
    parsed.name.length > 150 ||
    (parsed.email?.length || 0) > 150 ||
    (parsed.address?.length || 0) > 500 ||
    (parsed.desc?.length || 0) > 2000 ||
    parsed.participants.length > 20 ||
    parsed.participants.some(
      (participant) =>
        participant.name.length > 150 ||
        (participant.phone?.length || 0) > 30 ||
        (participant.desc?.length || 0) > 500,
    )
  ) {
    return NextResponse.json(
      { msg: "Ada data yang melebihi batas panjang yang diizinkan." },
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

    const companyName =
      process.env.NEXT_PUBLIC_APP_FULLNAME ||
      process.env.NEXT_PUBLIC_APP_SHORTNAME ||
      "Koperasi Jasa Sena Jaya Mandiri";
    const whatsappTarget = normalizedPhone.startsWith("0")
      ? `62${normalizedPhone.slice(1)}`
      : normalizedPhone;
    const whatsappNotificationSent = await sendWaNotification(
      createGuestBookWhatsAppMessage(
        { ...parsed, date_come: now },
        companyName,
      ),
      whatsappTarget,
    );
    if (!whatsappNotificationSent) {
      console.error(
        "Data buku tamu tersimpan, tetapi notifikasi WhatsApp gagal dikirim.",
      );
    }

    const response = NextResponse.json(
      {
        msg: whatsappNotificationSent
          ? "Data kunjungan berhasil dicatat dan konfirmasi WhatsApp telah dikirim."
          : "Data kunjungan berhasil dicatat, tetapi konfirmasi WhatsApp gagal dikirim.",
        whatsappNotificationSent,
      },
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
