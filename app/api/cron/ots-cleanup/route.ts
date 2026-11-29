import prisma from "@/libs/Prisma";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const cronSecret = process.env.CRON_WORKER_SECRET;
  if (!cronSecret) {
    console.error("[CRON API] CRON_WORKER_SECRET belum dikonfigurasi.");
    return NextResponse.json(
      { status: 503, msg: "Cron endpoint belum dikonfigurasi." },
      { status: 503 },
    );
  }

  if (request.headers.get("x-cron-secret") !== cronSecret) {
    return NextResponse.json(
      { status: 401, msg: "Unauthorized" },
      { status: 401 },
    );
  }

  try {
    const result = await prisma.oTSDetail.deleteMany({
      where: {
        ots_status: { in: ["PENDING", "HAPUS", "PROSES"] },
        reset_date: { lte: new Date() },
      },
    });

    return NextResponse.json(
      {
        status: 200,
        deleted: result.count,
        msg: "Pembersihan data OTS berhasil dijalankan.",
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("[CRON API] Gagal membersihkan data OTS:", error);
    return NextResponse.json(
      { status: 500, msg: "Gagal membersihkan data OTS." },
      { status: 500 },
    );
  }
}
