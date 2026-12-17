import { NextRequest, NextResponse } from "next/server";
import { createSimulationImage } from "./service";

export const runtime = "nodejs";

function isValidDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    value <= new Date().toISOString().slice(0, 10)
  );
}

export async function GET(req: NextRequest) {
  const workerSecret = process.env.WA_WORKER_SECRET;
  if (!workerSecret || req.headers.get("x-api-key") !== workerSecret) {
    return NextResponse.json({ msg: "Unauthorized" }, { status: 401 });
  }

  const birthdateInput = req.nextUrl.searchParams.get("birthdate") || "";
  const salaryInput = req.nextUrl.searchParams.get("salary") || "";
  const plafondSalaryInput = req.nextUrl.searchParams.get("plafondSalary");
  const tenorInput = req.nextUrl.searchParams.get("tenor");
  const plafondInput = req.nextUrl.searchParams.get("plafond");
  const payOffice = req.nextUrl.searchParams.get("payoffice")?.trim() || "";
  const sumdanCode = req.nextUrl.searchParams.get("sumdan")?.trim() || "";
  const fullName = req.nextUrl.searchParams.get("name")?.trim() || "";
  const payoffInput = req.nextUrl.searchParams.get("payoff");
  const feeBppInput = req.nextUrl.searchParams.get("bpp");
  const salary = Number(salaryInput);
  const plafondSalary =
    plafondSalaryInput === null ? undefined : Number(plafondSalaryInput);
  const tenor = tenorInput === null ? undefined : Number(tenorInput);
  const plafond = plafondInput === null ? undefined : Number(plafondInput);
  const payoffAmount = payoffInput === null ? undefined : Number(payoffInput);
  const feeBpp = feeBppInput === null ? undefined : Number(feeBppInput);

  if (
    !isValidDateOnly(birthdateInput) ||
    !Number.isSafeInteger(salary) ||
    salary <= 0 ||
    (plafondSalary !== undefined &&
      (!Number.isSafeInteger(plafondSalary) || plafondSalary <= 0)) ||
    (tenor !== undefined && (!Number.isSafeInteger(tenor) || tenor <= 0)) ||
    (plafond !== undefined && (!Number.isSafeInteger(plafond) || plafond <= 0)) ||
    (payoffAmount !== undefined &&
      (!Number.isSafeInteger(payoffAmount) || payoffAmount < 0)) ||
    (feeBpp !== undefined &&
      (!Number.isSafeInteger(feeBpp) || feeBpp < 0))
  ) {
    return NextResponse.json(
      {
        msg: "Tanggal lahir, gaji, tenor, plafond, atau nominal opsional tidak valid. Kirim tanggal format YYYY-MM-DD dan nilai numerik positif.",
      },
      { status: 400 },
    );
  }

  try {
    const result = await createSimulationImage(
      new Date(`${birthdateInput}T00:00:00.000Z`),
      salary,
      plafondSalary || 0,
      payOffice,
      payoffAmount,
      sumdanCode,
      fullName,
      feeBpp,
      tenor,
      plafond,
    );
    if (!result.ok) {
      return NextResponse.json({ msg: result.msg }, { status: result.status });
    }

    return new NextResponse(new Uint8Array(result.image), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[WA Simulasi] Gagal membuat gambar simulasi:", error);
    return NextResponse.json(
      { msg: "Gagal membuat gambar simulasi pembiayaan." },
      { status: 500 },
    );
  }
}
