import { NextRequest, NextResponse } from "next/server";
import { GetUserSession } from "../../utils/wheres";
import { getSession } from "@/libs/Auth";
import prisma from "@/libs/Prisma";
import { EOTSStatus, Prisma } from "@/generated/prisma/client";
import moment from "moment";
import { defaultApp } from "@/libs/IInterfaces";

const isEOTSStatus = (value: string): value is EOTSStatus =>
  Object.values(EOTSStatus).some((status) => status === value);

const readJsonObject = async (
  req: NextRequest,
): Promise<Record<string, unknown> | null> => {
  try {
    const body: unknown = await req.json();
    return typeof body === "object" && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

const getTodayData = async (id: string) => {
  const data = await prisma.oTSDetail.findMany({
    where: {
      OTSData: { userId: id },
      ots_status: { in: ["PENDING", "PROSES"] },
    },
    include: {
      Debitur: { include: { PayOffice: { select: { name: true } } } },
      OTSData: true,
    },
    orderBy: [{ OTSData: { get_date: "desc" } }],
  });
  return data;
};

export const GET = async (req: NextRequest) => {
  const params = Object.fromEntries(req.nextUrl.searchParams);
  const { status, locations, province, city, district } = params;

  const session = await getSession();
  if (!session)
    return NextResponse.json({ data: [], status: 200 }, { status: 200 });
  const user = await GetUserSession(session);
  if (!user)
    return NextResponse.json({ data: [], status: 200 }, { status: 200 });

  if (status && !isEOTSStatus(status)) {
    return NextResponse.json(
      { msg: "Status OTS tidak valid." },
      { status: 400 },
    );
  }

  if (locations) {
    let values: string[];
    if (locations === "province") {
      const rows = await prisma.debitur.groupBy({
        by: ["province"],
        where: { province: { not: null } },
        orderBy: { province: "asc" },
      });
      values = rows.flatMap((row) => (row.province ? [row.province] : []));
    } else if (locations === "city") {
      const rows = await prisma.debitur.groupBy({
        by: ["city"],
        where: {
          city: { not: null },
          ...(province && { province }),
        },
        orderBy: { city: "asc" },
      });
      values = rows.flatMap((row) => (row.city ? [row.city] : []));
    } else if (locations === "district") {
      const rows = await prisma.debitur.groupBy({
        by: ["district"],
        where: {
          district: { not: null },
          ...(province && { province }),
          ...(city && { city }),
        },
        orderBy: { district: "asc" },
      });
      values = rows.flatMap((row) => (row.district ? [row.district] : []));
    } else if (locations === "ward") {
      const rows = await prisma.debitur.groupBy({
        by: ["ward"],
        where: {
          ward: { not: null },
          ...(province && { province }),
          ...(city && { city }),
          ...(district && { district }),
        },
        orderBy: { ward: "asc" },
      });
      values = rows.flatMap((row) => (row.ward ? [row.ward] : []));
    } else {
      return NextResponse.json(
        { msg: "Tingkat wilayah tidak valid." },
        { status: 400 },
      );
    }

    return NextResponse.json({ status: 200, locations: values });
  }

  const findToday = await getTodayData(user.id);
  const datastatus = status
    ? await prisma.oTSDetail.findMany({
        where: {
          ots_status: status as EOTSStatus,
          OTSData: { userId: user.id },
        },
        include: {
          Debitur: { include: { PayOffice: { select: { name: true } } } },
          OTSData: true,
        },
        orderBy: [{ ots_status: "asc" }, { OTSData: { get_date: "desc" } }],
      })
    : [];

  return NextResponse.json(
    { status: 200, today: findToday, datastatus },
    { status: 200 },
  );
};

export const POST = async (req: NextRequest) => {
  const session = await getSession();
  if (!session)
    return NextResponse.json(
      { data: [], status: 401, msg: "Sesi login tidak valid." },
      { status: 401 },
    );
  const user = await GetUserSession(session);
  if (!user)
    return NextResponse.json(
      { data: [], status: 401, msg: "Pengguna tidak ditemukan." },
      { status: 401 },
    );

  const body = await readJsonObject(req);
  if (!body) {
    return NextResponse.json(
      { msg: "Body request harus berupa JSON object yang valid." },
      { status: 400 },
    );
  }

  const { province, city, district, ward, payOfficeId, ages, paid } = body;
  if (
    (province !== undefined && typeof province !== "string") ||
    (city !== undefined && typeof city !== "string") ||
    (district !== undefined && typeof district !== "string") ||
    (ward !== undefined && typeof ward !== "string") ||
    (payOfficeId !== undefined && typeof payOfficeId !== "string") ||
    (ages !== undefined && typeof ages !== "string") ||
    (paid !== undefined && typeof paid !== "string")
  ) {
    return NextResponse.json(
      { msg: "Filter wilayah, kantor bayar, usia, tahun lunas tidak valid." },
      { status: 400 },
    );
  }

  const normalizedAges = typeof ages === "string" ? ages.trim() : "";
  if (normalizedAges && !/^\d+(?:-\d+)?$/.test(normalizedAges)) {
    return NextResponse.json(
      {
        msg: "Format usia tidak valid. Gunakan satu angka atau rentang, contoh: 80 atau 70-80.",
      },
      { status: 400 },
    );
  }
  const ageParse = normalizedAges
    ? normalizedAges.split("-").map(Number)
    : null;
  if (ageParse?.length === 2 && ageParse[0] > ageParse[1]) {
    return NextResponse.json(
      {
        msg: "Rentang usia tidak valid. Usia awal harus lebih kecil atau sama dengan usia akhir.",
      },
      { status: 400 },
    );
  }

  const findApp = await prisma.oTSDefault.findFirst();
  const app = findApp || defaultApp;

  let result:
    | { kind: "capacity" | "daily-limit" | "no-data" }
    | {
        kind: "success";
        count: number;
      };
  try {
    result = await prisma.$transaction(
      async (tx) => {
        const findOtsBefore = await tx.oTSDetail.findMany({
          where: { OTSData: { userId: user.id } },
          select: { debiturNopen: true },
        });
        const debId = findOtsBefore.map((detail) => detail.debiturNopen);
        const activeCount = await tx.oTSDetail.count({
          where: {
            OTSData: { userId: user.id },
            ots_status: { in: [EOTSStatus.PENDING, EOTSStatus.PROSES] },
          },
        });
        const availableTake = app.pagesize - activeCount;
        if (availableTake <= 0) return { kind: "capacity" as const };

        const maxgetCount = await tx.oTSData.count({
          where: {
            userId: user.id,
            get_date: {
              gte: moment().startOf("day").toDate(),
              lte: moment().endOf("day").toDate(),
            },
          },
        });
        if (maxgetCount >= app.max_daily_get) {
          return { kind: "daily-limit" as const };
        }

        const find = await tx.debitur.findMany({
          where: {
            Dapems: {
              none: {
                dropping_status: {
                  in: ["DISETUJUI", "DITOLAK", "DRAFT", "PENDING", "PROSES"],
                },
              },
            },
            Otsdetails: {
              none: { ots_status: { in: ["AKTIF", "INREVIEW", "PROSES"] } },
            },
            nopen: { notIn: debId },
            ...(province && { province }),
            ...(city && { city }),
            ...(district && { district }),
            ...(ward && { ward }),
            ...(payOfficeId && { payOfficeId }),
            ...(ageParse
              ? ageParse.length === 2
                ? {
                    birthdate: {
                      gte: moment()
                        .subtract(ageParse[1], "years")
                        .startOf("year")
                        .toDate(),
                      lte: moment()
                        .subtract(ageParse[0], "years")
                        .endOf("year")
                        .toDate(),
                    },
                  }
                : {
                    birthdate: {
                      gte: moment()
                        .subtract(ageParse[0], "years")
                        .startOf("year")
                        .toDate(),
                      lte: moment()
                        .subtract(ageParse[0], "years")
                        .endOf("year")
                        .toDate(),
                    },
                  }
              : {}),
            ...(paid && {
              end_date: {
                lte: moment()
                  .set("year", parseInt(paid))
                  .endOf("year")
                  .toDate(),
              },
            }),
          },
          take: availableTake,
          orderBy: [{ end_date: "asc" }, { birthdate: "asc" }],
        });
        if (find.length === 0) return { kind: "no-data" as const };

        const dataots = await tx.oTSData.create({
          data: {
            get_date: new Date(),
            ...(province && { province }),
            ...(city && { city }),
            ...(district && { district }),
            ...(ward && { ward }),
            userId: user.id,
          },
        });
        const savedData = find.map((debitur) => ({
          ots_status: EOTSStatus.PENDING,
          reset_count: 0,
          get_date: new Date(),
          reset_date: moment().endOf("day").toDate(),
          oTSDataId: dataots.id,
          debiturNopen: debitur.nopen,
        }));
        await tx.oTSDetail.createMany({ data: savedData });
        return { kind: "success" as const, count: find.length };
      },
      {
        timeout: 10000,
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        {
          data: [],
          status: 409,
          msg: "Data berubah bersamaan. Silakan coba lagi.",
        },
        { status: 409 },
      );
    }
    throw error;
  }

  if (result.kind !== "success") {
    const messages = {
      capacity: `Data kamu lebih atau sama dengan ${app.pagesize}. mohon hapus sebagian lalu coba lagi!`,
      "daily-limit": `Maksimal Get data sudah tercapai (${app.max_daily_get}x). Coba lagi besok!`,
      "no-data":
        "Tidak ada lagi data di area yg dipilih. mohon pilih area lain!",
    };
    return NextResponse.json(
      { data: [], status: 403, msg: messages[result.kind] },
      { status: 403 },
    );
  }

  return NextResponse.json(
    { status: 200, msg: `Total ${result.count} berhasil di dapatkan` },
    { status: 200 },
  );
};

export const DELETE = async (req: NextRequest) => {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { status: 401, msg: "Sesi login tidak valid." },
      { status: 401 },
    );
  }
  const user = await GetUserSession(session);
  if (!user) {
    return NextResponse.json(
      { status: 401, msg: "Pengguna tidak ditemukan." },
      { status: 401 },
    );
  }

  const body = await readJsonObject(req);
  if (!body || typeof body.id !== "string" || !body.id.trim()) {
    return NextResponse.json(
      { status: 400, msg: "ID data tidak valid." },
      { status: 400 },
    );
  }
  const requestedStatus = body.status;
  if (
    typeof requestedStatus !== "string" ||
    !isEOTSStatus(requestedStatus) ||
    (requestedStatus !== EOTSStatus.PROSES &&
      requestedStatus !== EOTSStatus.HAPUS)
  ) {
    return NextResponse.json(
      { status: 400, msg: "Status perubahan tidak valid." },
      { status: 400 },
    );
  }
  const id = body.id.trim();
  const status = requestedStatus;

  const find = await prisma.oTSDetail.findFirst({
    where: { id, OTSData: { userId: user.id } },
  });
  if (!find) {
    return NextResponse.json(
      { status: 404, msg: "Data tidak ditemukan" },
      { status: 404 },
    );
  }
  const findApp = await prisma.oTSDefault.findFirst();
  const app = findApp || defaultApp;

  await prisma.oTSDetail.update({
    where: { id },
    data: {
      ots_status: status,
      reset_date: moment().add(app.reset_day, "day").endOf("day").toDate(),
    },
  });

  return NextResponse.json(
    {
      status: 200,
      msg: `Data ${find.debiturNopen} berhasil ${status === "HAPUS" ? "dihapus" : "diupdate"}`,
    },
    { status: 200 },
  );
};

export const PATCH = async () => {
  try {
    const session = await getSession();
    if (!session)
      return NextResponse.json(
        { data: [], status: 401, msg: "Sesi login tidak valid." },
        { status: 401 },
      );
    const user = await GetUserSession(session);
    if (!user)
      return NextResponse.json(
        { data: [], status: 401, msg: "Pengguna tidak ditemukan." },
        { status: 401 },
      );
    await prisma.oTSDetail.deleteMany({
      where: {
        OTSData: { userId: user.id },
        ots_status: "PENDING",
      },
    });
    return NextResponse.json(
      {
        status: 200,
        msg: `Data berhasil di reset`,
      },
      { status: 200 },
    );
  } catch (err) {
    console.log(err);
    return NextResponse.json(
      {
        status: 500,
        msg: `Internal Server Error`,
      },
      { status: 500 },
    );
  }
};
