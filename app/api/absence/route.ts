import { randomUUID } from "node:crypto";
import { getSession } from "@/libs/Auth";
import { getContainerClient } from "@/libs/Azure";
import { createWatermarkedAbsencePhoto } from "@/libs/AbsencePhoto";
import { NextRequest, NextResponse } from "next/server";
import { GetUserSession } from "../utils/wheres";
import prisma from "@/libs/Prisma";
import moment from "moment";
import { IAbsenceDetail } from "@/libs/IInterfaces";
import {
  faceVectorsMatch,
  getJakartaDay,
  isFaceVector,
} from "@/libs/AbsenceUtils";

const readFaceVector = async (userId: string): Promise<number[] | null> => {
  const rows = await prisma.$queryRaw<{ vector: string | null }[]>`
    SELECT CAST(\`vector\` AS CHAR) AS vector
    FROM \`user\`
    WHERE \`id\` = ${userId}
    LIMIT 1
  `;
  const raw = rows[0]?.vector;
  if (!raw) return null;

  try {
    const vector: unknown = JSON.parse(raw);
    return isFaceVector(vector) ? vector : null;
  } catch (error) {
    console.error("User face vector contains invalid JSON", { userId, error });
    return null;
  }
};

const hasAbsenceAccess = async (roleId: string) => {
  const role = await prisma.role.findUnique({
    where: { id: roleId },
    select: { absence: true },
  });
  return role?.absence === true;
};

let nominatimQueue = Promise.resolve();
let lastNominatimRequest = 0;

const reverseGeocode = (latitude: number, longitude: number) => {
  const lookup = nominatimQueue.then(async () => {
    const wait = Math.max(0, 1100 - (Date.now() - lastNominatimRequest));
    if (wait) await new Promise<void>((resolve) => setTimeout(resolve, wait));
    lastNominatimRequest = Date.now();

    const params = new URLSearchParams({
      format: "jsonv2",
      lat: String(latitude),
      lon: String(longitude),
      zoom: "18",
      addressdetails: "1",
    });
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      {
        headers: {
          "User-Agent":
            process.env.NOMINATIM_USER_AGENT || "SJM-Loss/1.0 (attendance)",
          "Accept-Language": "id",
        },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      },
    );
    if (!response.ok) {
      throw new Error(`Reverse geocoding failed (${response.status})`);
    }

    const result: unknown = await response.json();
    if (
      !result ||
      typeof result !== "object" ||
      !("display_name" in result) ||
      typeof result.display_name !== "string"
    ) {
      throw new Error("Reverse geocoding returned no address");
    }
    return result.display_name;
  });
  nominatimQueue = lookup.then(
    () => undefined,
    () => undefined,
  );
  return lookup;
};

const uploadAttendancePhoto = async (
  file: File,
  details: {
    fullname: string;
    type: "IN" | "LEAVE";
    time: Date;
    address: string;
    coordinates: string;
  },
) => {
  if (file.type !== "image/jpeg" || file.size > 5 * 1024 * 1024) {
    throw new Error("Foto harus berupa JPEG dengan ukuran maksimal 5 MB.");
  }
  const image = await createWatermarkedAbsencePhoto(
    Buffer.from(await file.arrayBuffer()),
    {
      fullname: details.fullname,
      type: details.type,
      time: new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        dateStyle: "medium",
        timeStyle: "medium",
      }).format(details.time),
      address: details.address,
      coordinates: details.coordinates,
    },
  );
  const folderName = process.env.NEXT_PUBLIC_APP_FOLDER;
  const nestedFolderName = process.env.NEXT_PUBLIC_APP_NESTED_FOLDER;
  if (!folderName || !nestedFolderName) {
    throw new Error("Konfigurasi folder Azure untuk absensi belum tersedia.");
  }

  const blobClient = getContainerClient().getBlockBlobClient(
    `${folderName}/${nestedFolderName}/absence/${randomUUID()}.jpg`,
  );
  await blobClient.uploadData(image, {
    blobHTTPHeaders: {
      blobContentType: "image/jpeg",
      blobContentDisposition: "inline",
    },
  });
  return {
    url: blobClient.url,
    remove: () => blobClient.deleteIfExists(),
  };
};

export const GET = async (request: NextRequest) => {
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const { page = "1", limit = "50", search, month } = params;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const session = await getSession();
  if (!session)
    return NextResponse.json({ msg: "Sesi berakhir" }, { status: 401 });
  const user = await GetUserSession(session);
  if (!user || !(await hasAbsenceAccess(user.roleId)))
    return NextResponse.json({ msg: "Akses ditolak" }, { status: 403 });

  const find = await prisma.absence.findMany({
    where: {
      date: {
        gte: moment(month ? month : undefined)
          .startOf("month")
          .toDate(),
        lte: moment(month ? month : undefined)
          .endOf("month")
          .toDate(),
      },
      ...(search && { User: { fullname: { contains: search } } }),
      ...(user.Role.data_status === "USER" && { userId: user.id }),
      ...(user.Role.data_status === "CABANG" && {
        User: {
          cabangId: user.cabangId,
        },
      }),
      ...(user.Role.data_status === "AREA" && {
        User: {
          Cabang: {
            areaId: user.Cabang.areaId,
          },
        },
      }),
    },
    include: {
      User: { omit: { vector: true, password: true } },
      AbsenceDetails: true,
    },
    take: parseInt(limit),
    skip: skip,
  });
  return NextResponse.json({ data: find, status: 200 }, { status: 200 });
};

export const POST = async (request: NextRequest) => {
  let data: {
    action?: unknown;
    type?: unknown;
    descriptor?: unknown;
    latitude?: unknown;
    longitude?: unknown;
  };
  let photo: File | null = null;
  try {
    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      const formData = await request.formData();
      const descriptor = formData.get("descriptor");
      if (typeof descriptor !== "string") {
        return NextResponse.json(
          { msg: "Data scan wajah tidak valid" },
          { status: 400 },
        );
      }
      const photoValue = formData.get("photo");
      photo = photoValue && typeof photoValue !== "string" ? photoValue : null;
      const numberValue = (key: string) => {
        const value = formData.get(key);
        return typeof value === "string" ? Number(value) : Number.NaN;
      };
      data = {
        action: formData.get("action"),
        type: formData.get("type"),
        descriptor: JSON.parse(descriptor),
        latitude: numberValue("latitude"),
        longitude: numberValue("longitude"),
      };
    } else {
      data = await request.json();
    }
  } catch {
    return NextResponse.json(
      { msg: "Request absensi tidak valid" },
      { status: 400 },
    );
  }

  const session = await getSession();
  if (!session)
    return NextResponse.json({ msg: "Sesi berakhir" }, { status: 401 });
  const user = await GetUserSession(session);
  if (!user || !(await hasAbsenceAccess(user.roleId)))
    return NextResponse.json({ msg: "Akses ditolak" }, { status: 403 });

  let removeUploadedPhoto: (() => Promise<unknown>) | null = null;
  try {
    if (!isFaceVector(data.descriptor)) {
      return NextResponse.json(
        { msg: "Data scan wajah tidak valid" },
        { status: 400 },
      );
    }

    const faceVector = await readFaceVector(user.id);
    if (data.action === "register") {
      if (faceVector) {
        return NextResponse.json(
          { msg: "Wajah sudah terdaftar" },
          { status: 409 },
        );
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { vector: data.descriptor },
      });
      return NextResponse.json(
        { msg: "Wajah berhasil didaftarkan" },
        { status: 201 },
      );
    }

    if (data.action !== "attendance" || !faceVector) {
      return NextResponse.json(
        {
          msg: faceVector
            ? "Aksi tidak valid"
            : "Daftarkan wajah terlebih dahulu",
        },
        { status: faceVector ? 400 : 409 },
      );
    }
    if (data.type !== "IN" && data.type !== "LEAVE") {
      return NextResponse.json(
        { msg: "Jenis absensi tidak valid" },
        { status: 400 },
      );
    }
    const attendanceType = data.type;
    if (!photo || photo.type !== "image/jpeg" || photo.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { msg: "Foto dari kamera wajib berupa JPEG maksimal 5 MB." },
        { status: 400 },
      );
    }
    if (
      typeof data.latitude !== "number" ||
      typeof data.longitude !== "number" ||
      !Number.isFinite(data.latitude) ||
      !Number.isFinite(data.longitude) ||
      data.latitude < -90 ||
      data.latitude > 90 ||
      data.longitude < -180 ||
      data.longitude > 180
    ) {
      return NextResponse.json(
        { msg: "Lokasi tidak valid" },
        { status: 400 },
      );
    }

    const submittedVector = data.descriptor;
    if (!faceVectorsMatch(faceVector, submittedVector)) {
      return NextResponse.json(
        {
          code: "FACE_MISMATCH",
          msg: "Wajah tidak cocok. Arahkan kamera ke wajah yang terdaftar.",
        },
        { status: 403 },
      );
    }

    const now = new Date();
    const day = getJakartaDay(now);
    if (attendanceType === "IN" && !day.beforeNoon) {
      return NextResponse.json(
        { msg: "Batas waktu absen masuk adalah pukul 12.00 WIB." },
        { status: 409 },
      );
    }
    if (attendanceType === "LEAVE" && day.beforeNoon) {
      return NextResponse.json(
        { msg: "Absen keluar tersedia setelah pukul 12.00 WIB." },
        { status: 409 },
      );
    }

    const alreadyRecorded = await prisma.absenceDetail.findFirst({
      where: {
        type: attendanceType,
        Absence: {
          userId: user.id,
          date: { gte: day.start, lt: day.end },
        },
      },
      select: { id: true },
    });
    if (alreadyRecorded) {
      return NextResponse.json(
        { msg: "Absensi ini sudah tercatat hari ini." },
        { status: 409 },
      );
    }

    let address: string;
    try {
      address = await reverseGeocode(data.latitude, data.longitude);
    } catch (error) {
      console.error("Reverse geocoding failed", error);
      return NextResponse.json(
        { msg: "Gagal mendapatkan alamat lokasi. Coba beberapa saat lagi." },
        { status: 502 },
      );
    }
    const location = `${data.latitude},${data.longitude}`;
    let uploadedPhoto: Awaited<ReturnType<typeof uploadAttendancePhoto>>;
    try {
      uploadedPhoto = await uploadAttendancePhoto(photo, {
        fullname: user.fullname,
        type: attendanceType,
        time: now,
        address,
        coordinates: `${data.latitude.toFixed(6)}, ${data.longitude.toFixed(6)}`,
      });
    } catch (error) {
      console.error("Failed to process or upload attendance photo", error);
      return NextResponse.json(
        { msg: "Foto absensi gagal diproses atau disimpan." },
        { status: 502 },
      );
    }
    removeUploadedPhoto = uploadedPhoto.remove;

    await prisma.$transaction(async (transaction) => {
      let absence = await transaction.absence.findFirst({
        where: {
          userId: user.id,
          date: { gte: day.start, lt: day.end },
        },
        include: { AbsenceDetails: true },
      });
      if (
        absence?.AbsenceDetails.some(
          (detail) => detail.type === attendanceType,
        )
      ) {
        throw new Error(`ABSENCE_${attendanceType}_ALREADY_RECORDED`);
      }
      if (!absence) {
        absence = await transaction.absence.create({
          data: { userId: user.id, date: day.start },
          include: { AbsenceDetails: true },
        });
      }
      await transaction.absenceDetail.create({
        data: {
          absenceId: absence.id,
          type: attendanceType,
          time: now,
          geo_in: attendanceType === "IN" ? location : "",
          geo_out: attendanceType === "LEAVE" ? location : "",
          address_name: address,
          file: uploadedPhoto.url,
          desc: "Verifikasi wajah berhasil",
        },
      });
    });
    removeUploadedPhoto = null;

    return NextResponse.json(
      {
        msg:
          attendanceType === "IN"
            ? "Absen masuk berhasil"
            : "Absen keluar berhasil",
      },
      { status: 200 },
    );
  } catch (error) {
    if (removeUploadedPhoto) {
      try {
        await removeUploadedPhoto();
      } catch (cleanupError) {
        console.error("Failed to remove unattached attendance photo", cleanupError);
      }
    }
    if (
      error instanceof Error &&
      error.message.startsWith("ABSENCE_") &&
      error.message.endsWith("_ALREADY_RECORDED")
    ) {
      return NextResponse.json(
        { msg: "Absensi ini sudah tercatat hari ini." },
        { status: 409 },
      );
    }
    console.log(error);
    return NextResponse.json(
      { msg: "Gagal menyimpan absensi. Silakan coba lagi." },
      { status: 500 },
    );
  }
};

export const PUT = async (request: NextRequest) => {
  const session = await getSession();
  if (!session)
    return NextResponse.json({ msg: "Sesi berakhir" }, { status: 401 });
  const user = await GetUserSession(session);
  if (!user || !(await hasAbsenceAccess(user.roleId)))
    return NextResponse.json({ msg: "Akses ditolak" }, { status: 403 });

  let data: IAbsenceDetail;
  try {
    data = await request.json();
  } catch {
    return NextResponse.json({ msg: "Request tidak valid" }, { status: 400 });
  }

  const find = await prisma.absenceDetail.findFirst({
    where: {
      id: data.id,
    },
    include: {
      Absence: {
        select: {
          userId: true,
          User: {
            select: { cabangId: true, Cabang: { select: { areaId: true } } },
          },
        },
      },
    },
  });
  if (!find)
    return NextResponse.json(
      { data: null, status: 404, msg: "Data tidak ditemukan" },
      { status: 404 },
    );
  const inScope =
    user.Role.data_status === "SEMUA" ||
    (user.Role.data_status === "USER" && find.Absence.userId === user.id) ||
    (user.Role.data_status === "CABANG" &&
      find.Absence.User.cabangId === user.cabangId) ||
    (user.Role.data_status === "AREA" &&
      find.Absence.User.Cabang.areaId === user.Cabang.areaId);
  if (!inScope)
    return NextResponse.json({ msg: "Akses ditolak" }, { status: 403 });

  try {
    await prisma.absenceDetail.update({
      where: {
        id: data.id,
      },
      data: {
        type: data.type,
        time: data.time,
        geo_in: data.geo_in,
        geo_out: data.geo_out,
        address_name: data.address_name,
        desc: data.desc,
        file: data.file,
        files: JSON.stringify(data.files),
      },
    });
    return NextResponse.json(
      { data: null, status: 200, msg: "Data berhasil diubah" },
      { status: 200 },
    );
  } catch (error) {
    console.log(error);
    return NextResponse.json({ data: [], status: 500 }, { status: 500 });
  }
};

export const PATCH = async () => {
  const session = await getSession();
  if (!session)
    return NextResponse.json({ msg: "Sesi berakhir" }, { status: 401 });
  const user = await GetUserSession(session);
  if (!user || !(await hasAbsenceAccess(user.roleId)))
    return NextResponse.json({ msg: "Akses ditolak" }, { status: 403 });

  try {
    const now = new Date();
    const day = getJakartaDay(now);
    const [faceVector, find] = await Promise.all([
      readFaceVector(user.id),
      prisma.absence.findFirst({
        where: {
          userId: user.id,
          date: { gte: day.start, lt: day.end },
        },
        include: { AbsenceDetails: true },
      }),
    ]);

    const findIn = find?.AbsenceDetails.some((item) => item.type === "IN") ?? false;
    const findLeave =
      find?.AbsenceDetails.some((item) => item.type === "LEAVE") ?? false;
    const hasFace = !!faceVector;

    return NextResponse.json(
      {
        data: find,
        has_face: hasFace,
        need_register_face: !hasFace,
        need_in: hasFace && day.beforeNoon && !findIn,
        need_leave: hasFace && !day.beforeNoon && !findLeave,
        before_noon: day.beforeNoon,
        now: day.nowLabel,
        status: 200,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Failed to load attendance status", error);
    return NextResponse.json(
      { msg: "Gagal memuat status absensi" },
      { status: 500 },
    );
  }
};
