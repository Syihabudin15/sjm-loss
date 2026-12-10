import { getSession } from "@/libs/Auth";
import { hasAccessForPath, IAccessPermission } from "@/libs/AccessUtils";
import prisma from "@/libs/Prisma";
import { EOTSStatus } from "@/generated/prisma/client";
import { GetUserSession } from "../../utils/wheres";
import { NextResponse } from "next/server";

const hasVisitWriteAccess = (permission: string | null | undefined) => {
  try {
    return hasAccessForPath(
      JSON.parse(permission || "[]") as IAccessPermission[],
      "/visit",
      "write",
    );
  } catch {
    return false;
  }
};

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ msg: "Sesi berakhir." }, { status: 401 });
  }
  const user = await GetUserSession(session);
  if (!user || !hasVisitWriteAccess(user.Role?.permission)) {
    return NextResponse.json({ msg: "Akses ditolak." }, { status: 403 });
  }

  try {
    const data = await prisma.oTSDetail.findMany({
      where: {
        ots_status: EOTSStatus.PROSES,
        OTSData: { userId: user.id },
      },
      select: {
        id: true,
        Debitur: { select: { nopen: true, fullname: true } },
        OTSData: { select: { get_date: true } },
      },
      orderBy: { get_date: "desc" },
    });
    return NextResponse.json({ data, status: 200 });
  } catch (error) {
    console.error("Gagal mengambil pilihan debitur untuk visit:", error);
    return NextResponse.json(
      { msg: "Gagal memuat pilihan debitur untuk visit." },
      { status: 500 },
    );
  }
}
