import { CheckAccount } from "@/libs/wallets/bri";
// import { callApi } from "@/libs/wallets/TXBRI";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { account_no } = body;
    // const externalId = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    // const relativePath = "/intrabank/snap/v2.0/account-inquiry-internal";

    if (!account_no)
      return NextResponse.json(
        { status: 400, msg: "Mohon isi no rekening penerima" },
        { status: 400 },
      );

    // const result = await callApi("POST", relativePath, {
    //   beneficiaryBankCode: "002",
    //   beneficiaryAccountNo: account_no,
    // });
    const result = await CheckAccount({
      beneficiaryBankCode: "002",
      account_no: account_no,
      external_id: "12345678901234567890",
    });

    return NextResponse.json(
      {
        response: result,
      },
      { status: result.status },
    );
  } catch (error: unknown) {
    return NextResponse.json(
      {
        status: 500,
        msg:
          error instanceof Error ? error.message : "Terjadi kesalahan server",
      },
      { status: 500 },
    );
  }
}
