import { getSession } from "@/libs/Auth";
import {
  createMidtransOrderId,
  createSnapTransaction,
  getMidtransConfig,
} from "@/libs/Midtrans";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await getSession();
  } catch {
    return NextResponse.json({ msg: "Sesi tidak valid." }, { status: 401 });
  }
  if (!session?.user?.id) {
    return NextResponse.json({ msg: "Silakan login terlebih dahulu." }, { status: 401 });
  }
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

  const amount =
    body && typeof body === "object" && "amount" in body
      ? body.amount
      : undefined;
  if (
    typeof amount !== "number" ||
    !Number.isSafeInteger(amount) ||
    amount <= 0
  ) {
    return NextResponse.json(
      { msg: "Nominal pembayaran harus berupa bilangan bulat lebih dari 0." },
      { status: 400 },
    );
  }

  const orderId = createMidtransOrderId();
  try {
    const transaction = await createSnapTransaction(amount, orderId);
    return NextResponse.json(
      { orderId, ...transaction },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[Midtrans] Gagal membuat transaksi Snap:", error);
    return NextResponse.json(
      { msg: "Gagal membuat transaksi pembayaran." },
      { status: 502 },
    );
  }
}
