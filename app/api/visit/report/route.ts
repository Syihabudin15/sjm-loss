import { getSession } from "@/libs/Auth";
import { hasAccessForPath, IAccessPermission } from "@/libs/AccessUtils";
import prisma from "@/libs/Prisma";
import { EOTSStatus, Prisma } from "@/generated/prisma/client";
import { GetUserSession } from "../../utils/wheres";
import { NextRequest, NextResponse } from "next/server";

const hasReportAccess = (permission: string | null | undefined) => {
  try {
    return hasAccessForPath(
      JSON.parse(permission || "[]") as IAccessPermission[],
      "/visit/report",
      "read",
    );
  } catch {
    return false;
  }
};

const parseDateStart = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const checkDate = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(checkDate.getTime()) ||
    checkDate.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }
  return new Date(`${value}T00:00:00.000+07:00`);
};

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ msg: "Sesi berakhir." }, { status: 401 });
  }
  const user = await GetUserSession(session);
  if (!user || !hasReportAccess(user.Role?.permission)) {
    return NextResponse.json({ msg: "Akses ditolak." }, { status: 403 });
  }

  const params = request.nextUrl.searchParams;
  const from = parseDateStart(params.get("from") || "");
  const toStart = parseDateStart(params.get("to") || "");
  if (!from || !toStart) {
    return NextResponse.json(
      { msg: "Rentang tanggal tidak valid." },
      { status: 400 },
    );
  }
  if (from > toStart) {
    return NextResponse.json(
      { msg: "Tanggal awal tidak boleh melewati tanggal akhir." },
      { status: 400 },
    );
  }

  const to = new Date(toStart.getTime() + 24 * 60 * 60 * 1000);
  const areaId = params.get("areaId") || "";
  const cabangId = params.get("cabangId") || "";
  const userId = params.get("userId") || "";

  const userScope: Prisma.UserWhereInput =
    user.Role.data_status === "USER"
      ? { id: user.id }
      : user.Role.data_status === "CABANG"
        ? { cabangId: user.cabangId }
        : user.Role.data_status === "AREA"
          ? { Cabang: { areaId: user.Cabang.areaId } }
          : {};
  const userWhere: Prisma.UserWhereInput = {
    AND: [
      userScope,
      ...(areaId ? [{ Cabang: { areaId } }] : []),
      ...(cabangId ? [{ cabangId }] : []),
      ...(userId ? [{ id: userId }] : []),
    ],
  };

  try {
    const users = await prisma.user.findMany({
      where: userWhere,
      select: {
        id: true,
        fullname: true,
        Cabang: {
          select: {
            id: true,
            name: true,
            Area: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { fullname: "asc" },
    });
    const userIds = users.map((item) => item.id);
    const range = { gte: from, lt: to };

    const [otsPulls, otsDetails, visitDetails, dapemTotals] =
      userIds.length > 0
        ? await Promise.all([
            prisma.oTSData.groupBy({
              by: ["userId"],
              where: { userId: { in: userIds }, get_date: range },
              _count: { _all: true },
            }),
            prisma.oTSDetail.groupBy({
              by: ["oTSDataId", "ots_status"],
              where: {
                OTSData: { userId: { in: userIds }, get_date: range },
              },
              _count: { _all: true },
            }),
            prisma.absenceDetail.findMany({
              where: {
                type: "VISIT",
                time: range,
                Absence: { userId: { in: userIds } },
              },
              select: {
                id: true,
                time: true,
                geo_in: true,
                address_name: true,
                desc: true,
                file: true,
                files: true,
                Absence: { select: { userId: true } },
                OTSDetail: {
                  select: {
                    Debitur: { select: { fullname: true, nopen: true } },
                  },
                },
              },
            }),
            prisma.dapem.groupBy({
              by: ["userId"],
              where: { userId: { in: userIds }, created_at: range },
              _count: { _all: true },
              _sum: { plafond: true },
            }),
          ])
        : [[], [], [], []];

    const pullCounts = new Map(
      otsPulls.map((item) => [item.userId, item._count._all]),
    );
    const detailCounts = new Map<string, number>();
    const processedCounts = new Map<string, number>();
    if (otsDetails.length > 0) {
      const otsDataIds = [...new Set(otsDetails.map((item) => item.oTSDataId))];
      const otsDataOwners = await prisma.oTSData.findMany({
        where: { id: { in: otsDataIds } },
        select: { id: true, userId: true },
      });
      const ownerByOtsDataId = new Map(
        otsDataOwners.map((item) => [item.id, item.userId]),
      );
      for (const item of otsDetails) {
        const ownerId = ownerByOtsDataId.get(item.oTSDataId);
        if (!ownerId) continue;
        const count = item._count._all;
        detailCounts.set(ownerId, (detailCounts.get(ownerId) || 0) + count);
        if (item.ots_status === EOTSStatus.PROSES) {
          processedCounts.set(
            ownerId,
            (processedCounts.get(ownerId) || 0) + count,
          );
        }
      }
    }

    const visitDetailsByUser = new Map<
      string,
      (typeof visitDetails)[number][]
    >();
    for (const item of visitDetails) {
      const ownerId = item.Absence.userId;
      const currentDetails = visitDetailsByUser.get(ownerId) || [];
      currentDetails.push(item);
      visitDetailsByUser.set(ownerId, currentDetails);
    }
    const dapemByUser = new Map(
      dapemTotals.map((item) => [
        item.userId,
        {
          count: item._count._all,
          plafond: item._sum.plafond || 0,
        },
      ]),
    );

    const data = users.map((item) => {
      const otsFetched = detailCounts.get(item.id) || 0;
      const otsProcessed = processedCounts.get(item.id) || 0;
      const dapem = dapemByUser.get(item.id);
      return {
        id: item.id,
        fullname: item.fullname,
        cabang: item.Cabang.name,
        cabangId: item.Cabang.id,
        area: item.Cabang.Area.name,
        areaId: item.Cabang.Area.id,
        otsPulls: pullCounts.get(item.id) || 0,
        otsFetched,
        otsProcessed,
        processRatio: otsFetched ? (otsProcessed / otsFetched) * 100 : 0,
        visits: visitDetailsByUser.get(item.id)?.length || 0,
        visitDetails: visitDetailsByUser.get(item.id) || [],
        dapemCount: dapem?.count || 0,
        dapemPlafond: dapem?.plafond || 0,
      };
    });

    const optionsUsers = await prisma.user.findMany({
      where: {
        ...(user.Role.data_status === "USER" && { id: user.id }),
        ...(user.Role.data_status === "CABANG" && {
          cabangId: user.cabangId,
        }),
        ...(user.Role.data_status === "AREA" && {
          Cabang: { areaId: user.Cabang.areaId },
        }),
      },
      select: {
        id: true,
        fullname: true,
        Cabang: {
          select: {
            id: true,
            name: true,
            Area: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { fullname: "asc" },
    });
    const areas = [
      ...new Map(
        optionsUsers.map((item) => [
          item.Cabang.Area.id,
          { id: item.Cabang.Area.id, name: item.Cabang.Area.name },
        ]),
      ).values(),
    ].sort((a, b) => a.name.localeCompare(b.name));
    const branches = [
      ...new Map(
        optionsUsers.map((item) => [
          item.Cabang.id,
          {
            id: item.Cabang.id,
            name: item.Cabang.name,
            areaId: item.Cabang.Area.id,
          },
        ]),
      ).values(),
    ].sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json({
      data,
      options: {
        areas,
        branches,
        users: optionsUsers.map((item) => ({
          id: item.id,
          fullname: item.fullname,
          cabangId: item.Cabang.id,
          areaId: item.Cabang.Area.id,
        })),
      },
    });
  } catch (error) {
    console.error("Gagal mengambil laporan visit:", error);
    return NextResponse.json(
      { msg: "Gagal mengambil laporan visit." },
      { status: 500 },
    );
  }
}
