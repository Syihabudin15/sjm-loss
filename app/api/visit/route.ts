import { randomUUID } from "node:crypto";
import { getSession } from "@/libs/Auth";
import { getContainerClient } from "@/libs/Azure";
import { createWatermarkedAbsencePhoto } from "@/libs/AbsencePhoto";
import { getJakartaDay } from "@/libs/AbsenceUtils";
import { hasAccessForPath, IAccessPermission } from "@/libs/AccessUtils";
import { reverseGeocode } from "@/libs/ReverseGeocode";
import prisma from "@/libs/Prisma";
import { GetUserSession } from "../utils/wheres";
import { EAbsenceTime, EOTSStatus, Prisma } from "@/generated/prisma/client";
import { NextRequest, NextResponse } from "next/server";

const MAX_PHOTOS = 10;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_PHOTO_BYTES = 25 * 1024 * 1024;
const MAX_REQUEST_BYTES = 30 * 1024 * 1024;

class OtsDetailNotAvailableError extends Error {}

const hasVisitAccess = (
  permission: string | null | undefined,
  action: "read" | "write",
) => {
  try {
    const permissions = JSON.parse(permission || "[]") as IAccessPermission[];
    return hasAccessForPath(permissions, "/visit", action);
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

export const GET = async (request: NextRequest) => {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ msg: "Sesi berakhir." }, { status: 401 });
  }
  const user = await GetUserSession(session);
  if (!user || !hasVisitAccess(user.Role?.permission, "read")) {
    return NextResponse.json({ msg: "Akses ditolak." }, { status: 403 });
  }

  const params = request.nextUrl.searchParams;
  const dateFromValue = params.get("from") || "";
  const dateToValue = params.get("to") || "";
  const hasDateFilter = params.has("from") || params.has("to");
  const today = getJakartaDay().start;
  const dateFrom = hasDateFilter ? parseDateStart(dateFromValue) : today;
  const dateToStart = hasDateFilter ? parseDateStart(dateToValue) : today;
  if (!dateFrom || !dateToStart) {
    return NextResponse.json(
      { msg: "Rentang tanggal tidak valid." },
      { status: 400 },
    );
  }
  if (dateFrom > dateToStart) {
    return NextResponse.json(
      { msg: "Tanggal awal tidak boleh melewati tanggal akhir." },
      { status: 400 },
    );
  }

  const page = Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(params.get("limit") || "20", 10) || 20),
  );
  const allRecords = params.get("all") === "true";
  const search = params.get("search")?.trim().slice(0, 100);
  const userWhere: Prisma.UserWhereInput = {
    ...(search && { fullname: { contains: search } }),
    ...(user.Role.data_status === "USER" && { id: user.id }),
    ...(user.Role.data_status === "CABANG" && { cabangId: user.cabangId }),
    ...(user.Role.data_status === "AREA" && {
      Cabang: { areaId: user.Cabang.areaId },
    }),
  };
  const where: Prisma.AbsenceWhereInput = {
    date: {
      gte: dateFrom,
      lt: new Date(dateToStart.getTime() + 24 * 60 * 60 * 1000),
    },
    User: userWhere,
    AbsenceDetails: {
      some: allRecords ? { type: EAbsenceTime.VISIT } : {},
    },
  };

  try {
    const dataQuery = allRecords
      ? prisma.absence.findMany({
          where,
          orderBy: [{ date: "desc" }, { User: { fullname: "asc" } }],
          select: {
            id: true,
            date: true,
            userId: true,
            User: {
              select: {
                id: true,
                fullname: true,
                username: true,
                Cabang: {
                  select: {
                    name: true,
                    Area: { select: { name: true } },
                  },
                },
              },
            },
            AbsenceDetails: {
              where: { type: EAbsenceTime.VISIT },
              select: {
                id: true,
                type: true,
                time: true,
                geo_in: true,
                address_name: true,
                desc: true,
                file: true,
                files: true,
                OTSDetail: {
                  select: {
                    Debitur: { select: { fullname: true, nopen: true } },
                  },
                },
              },
            },
          },
        })
      : prisma.absence.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: [{ date: "desc" }, { User: { fullname: "asc" } }],
          select: {
            id: true,
            date: true,
            userId: true,
            User: {
              select: {
                id: true,
                fullname: true,
                username: true,
                Cabang: {
                  select: {
                    name: true,
                    Area: { select: { name: true } },
                  },
                },
              },
            },
            AbsenceDetails: {
              include: {
                OTSDetail: {
                  select: {
                    Debitur: { select: { fullname: true, nopen: true } },
                  },
                },
              },
            },
          },
        });
    const [data, total] = await Promise.all([
      dataQuery,
      prisma.absence.count({ where }),
    ]);

    return NextResponse.json({ data, total, page, limit, status: 200 });
  } catch (error) {
    console.error("Gagal mengambil rekap visit:", error);
    return NextResponse.json(
      { msg: "Gagal mengambil data visit." },
      { status: 500 },
    );
  }
};

export const POST = async (request: NextRequest) => {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ msg: "Sesi berakhir." }, { status: 401 });
  }
  const user = await GetUserSession(session);
  if (!user || !hasVisitAccess(user.Role?.permission, "write")) {
    return NextResponse.json({ msg: "Akses ditolak." }, { status: 403 });
  }

  const requestLength = Number(request.headers.get("content-length") || 0);
  if (requestLength > MAX_REQUEST_BYTES) {
    return NextResponse.json(
      { msg: "Ukuran seluruh foto visit melebihi batas." },
      { status: 413 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { msg: "Data visit tidak valid." },
      { status: 400 },
    );
  }

  const descriptionValue = formData.get("desc");
  const latitudeValue = formData.get("latitude");
  const longitudeValue = formData.get("longitude");
  const otsDetailValue = formData.get("otsDetailId");
  const photoValues = formData.getAll("photos");
  if (otsDetailValue !== null && typeof otsDetailValue !== "string") {
    return NextResponse.json(
      { msg: "Pilihan debitur tidak valid." },
      { status: 400 },
    );
  }
  const otsDetailId =
    typeof otsDetailValue === "string" ? otsDetailValue.trim() : "";
  if (
    typeof descriptionValue !== "string" ||
    !descriptionValue.trim() ||
    descriptionValue.trim().length > 4000 ||
    typeof latitudeValue !== "string" ||
    typeof longitudeValue !== "string" ||
    photoValues.length === 0 ||
    photoValues.length > MAX_PHOTOS ||
    !photoValues.every((photo) => photo instanceof File)
  ) {
    return NextResponse.json(
      {
        msg: `Keterangan dan 1-${MAX_PHOTOS} foto kamera wajib diisi.`,
      },
      { status: 400 },
    );
  }

  const photos = photoValues as File[];
  const totalPhotoBytes = photos.reduce(
    (total, photo) => total + photo.size,
    0,
  );
  if (
    photos.some(
      (photo) =>
        photo.type !== "image/jpeg" ||
        photo.size === 0 ||
        photo.size > MAX_PHOTO_BYTES,
    ) ||
    totalPhotoBytes > MAX_TOTAL_PHOTO_BYTES
  ) {
    return NextResponse.json(
      {
        msg: `Setiap foto harus JPEG maksimal 10 MB dan total foto maksimal 25 MB.`,
      },
      { status: 400 },
    );
  }

  const latitude = Number(latitudeValue);
  const longitude = Number(longitudeValue);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return NextResponse.json(
      { msg: "Lokasi visit tidak valid." },
      { status: 400 },
    );
  }

  let address: string;
  try {
    address = await reverseGeocode(latitude, longitude);
  } catch (error) {
    console.error("Reverse geocoding visit gagal:", error);
    return NextResponse.json(
      { msg: "Gagal mendapatkan alamat lokasi visit." },
      { status: 502 },
    );
  }

  const now = new Date();
  const day = getJakartaDay(now);
  const location = `${latitude},${longitude}`;
  const coordinates = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
  const time = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(now);
  const folderName = process.env.NEXT_PUBLIC_APP_FOLDER;
  const nestedFolderName = process.env.NEXT_PUBLIC_APP_NESTED_FOLDER;
  if (!folderName || !nestedFolderName) {
    return NextResponse.json(
      { msg: "Konfigurasi folder Azure untuk visit belum tersedia." },
      { status: 500 },
    );
  }

  const uploadedBlobClients: Array<{
    deleteIfExists: () => Promise<unknown>;
  }> = [];
  const photoUrls: string[] = [];
  try {
    for (const photo of photos) {
      const watermarkedImage = await createWatermarkedAbsencePhoto(
        Buffer.from(await photo.arrayBuffer()),
        {
          fullname: user.fullname,
          type: "VISIT",
          time,
          address,
          coordinates,
        },
      );
      const blobClient = getContainerClient().getBlockBlobClient(
        `${folderName}/${nestedFolderName}/visit/${randomUUID()}.jpg`,
      );
      uploadedBlobClients.push(blobClient);
      await blobClient.uploadData(watermarkedImage, {
        blobHTTPHeaders: {
          blobContentType: "image/jpeg",
          blobContentDisposition: "inline",
        },
      });
      photoUrls.push(blobClient.url);
    }

    await prisma.$transaction(
      async (transaction) => {
        if (otsDetailId) {
          const eligibleDetail = await transaction.oTSDetail.findFirst({
            where: {
              id: otsDetailId,
              ots_status: EOTSStatus.PROSES,
              OTSData: { userId: user.id },
            },
            select: { id: true },
          });
          if (!eligibleDetail) throw new OtsDetailNotAvailableError();
        }
        let absence = await transaction.absence.findFirst({
          where: {
            userId: user.id,
            date: { gte: day.start, lt: day.end },
          },
          select: { id: true },
        });
        if (!absence) {
          absence = await transaction.absence.create({
            data: { userId: user.id, date: day.start },
            select: { id: true },
          });
        }
        await transaction.absenceDetail.create({
          data: {
            absenceId: absence.id,
            type: EAbsenceTime.VISIT,
            time: now,
            geo_in: location,
            geo_out: "",
            address_name: address,
            desc: descriptionValue.trim(),
            file: "",
            files: photoUrls,
            oTSDetailId: otsDetailId || null,
          },
        });
      },
      {
        timeout: 10000,
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );

    return NextResponse.json(
      { msg: "Data visit berhasil disimpan." },
      { status: 201 },
    );
  } catch (error) {
    const cleanupResults = await Promise.allSettled(
      uploadedBlobClients.map((blobClient) => blobClient.deleteIfExists()),
    );
    cleanupResults.forEach((result) => {
      if (result.status === "rejected") {
        console.error(
          "Gagal membersihkan foto visit yang tidak tersimpan:",
          result.reason,
        );
      }
    });
    if (error instanceof OtsDetailNotAvailableError) {
      return NextResponse.json(
        { msg: "Debitur tidak tersedia untuk user ini atau tidak berstatus PROSES." },
        { status: 409 },
      );
    }
    console.error("Gagal menyimpan data visit:", error);
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        { msg: "Data berubah bersamaan. Silakan kirim visit kembali." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { msg: "Gagal menyimpan data visit." },
      { status: 500 },
    );
  }
};
