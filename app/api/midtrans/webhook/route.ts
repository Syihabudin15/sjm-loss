import {
  getMidtransConfig,
  verifyMidtransNotification,
} from "@/libs/Midtrans";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!getMidtransConfig()) {
    return NextResponse.json(
      { msg: "Konfigurasi pembayaran belum tersedia." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ msg: "Request JSON tidak valid." }, { status: 400 });
  }

  const notification = verifyMidtransNotification(body);
  if (!notification) {
    return NextResponse.json(
      { msg: "Signature notifikasi tidak valid." },
      { status: 401 },
    );
  }

  return NextResponse.json({ received: true });
}
