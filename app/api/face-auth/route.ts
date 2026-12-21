import { NextRequest, NextResponse } from "next/server";
import { getSession, markFaceVerified } from "@/libs/Auth";
import { faceVectorsMatch, isFaceVector } from "@/libs/AbsenceUtils";
import {
  hasFaceAuthAccess,
  isFaceAuthVerified,
  readFaceVector,
  recordFaceAuthDetail,
} from "@/libs/FaceAuthUtils";
import prisma from "@/libs/Prisma";

// Query langsung ke database (tanpa cache Redis) agar gate verifikasi wajah
// tidak ikut menggantung saat server cache bermasalah.
const findSessionUser = async (userId: string) =>
  prisma.user.findFirst({
    where: { id: userId },
    select: { id: true, fullname: true, roleId: true },
  });

// Pencatatan FACEAUTH bersifat audit: kegagalan menyimpan absensi tidak boleh
// menghalangi proses verifikasi wajah.
const safeRecordFaceAuthDetail = async (userId: string, description: string) => {
  try {
    await recordFaceAuthDetail(userId, description);
  } catch (error) {
    console.error("Failed to record face auth absence detail", error);
  }
};

export const GET = async () => {
  const session = await getSession();
  if (!session)
    return NextResponse.json({ msg: "Sesi berakhir" }, { status: 401 });
  const user = await findSessionUser(session.user.id);
  if (!user)
    return NextResponse.json({ msg: "Sesi berakhir" }, { status: 401 });

  try {
    const [faceAuth, faceVector] = await Promise.all([
      hasFaceAuthAccess(user.roleId),
      readFaceVector(user.id),
    ]);
    const sessionVerified = session.face_verified === true;
    // Verifikasi wajah mungkin sudah dilakukan di perangkat lain.
    const verified =
      sessionVerified || (faceAuth && (await isFaceAuthVerified(user.id)));
    if (verified && !sessionVerified) await markFaceVerified();

    return NextResponse.json(
      {
        data: {
          fullname: user.fullname,
          face_auth: faceAuth,
          has_face: !!faceVector,
          verified,
        },
        status: 200,
        msg: "OK",
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Failed to load face auth status", error);
    return NextResponse.json(
      { msg: "Gagal memuat status verifikasi wajah" },
      { status: 500 },
    );
  }
};

export const POST = async (request: NextRequest) => {
  const session = await getSession();
  if (!session)
    return NextResponse.json({ msg: "Sesi berakhir" }, { status: 401 });
  const user = await findSessionUser(session.user.id);
  if (!user)
    return NextResponse.json({ msg: "Sesi berakhir" }, { status: 401 });

  let data: { action?: unknown; descriptor?: unknown };
  try {
    data = await request.json();
  } catch {
    return NextResponse.json(
      { msg: "Request verifikasi wajah tidak valid" },
      { status: 400 },
    );
  }

  try {
    if (!(await hasFaceAuthAccess(user.roleId)))
      return NextResponse.json(
        { msg: "Verifikasi wajah tidak diperlukan" },
        { status: 403 },
      );

    if (!isFaceVector(data.descriptor))
      return NextResponse.json(
        { msg: "Data scan wajah tidak valid" },
        { status: 400 },
      );
    const descriptor = data.descriptor;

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
        data: { vector: descriptor },
      });
      await safeRecordFaceAuthDetail(
        user.id,
        "Registrasi wajah login berhasil",
      );
      await markFaceVerified();
      return NextResponse.json(
        { msg: "Wajah berhasil didaftarkan", status: 201 },
        { status: 201 },
      );
    }

    if (data.action !== "verify" || !faceVector) {
      return NextResponse.json(
        {
          msg: faceVector
            ? "Aksi tidak valid"
            : "Daftarkan wajah terlebih dahulu",
        },
        { status: faceVector ? 400 : 409 },
      );
    }

    if (!faceVectorsMatch(faceVector, descriptor)) {
      return NextResponse.json(
        {
          code: "FACE_MISMATCH",
          msg: "Wajah tidak cocok. Arahkan kamera ke wajah yang terdaftar.",
        },
        { status: 403 },
      );
    }

    await safeRecordFaceAuthDetail(
      user.id,
      "Verifikasi wajah login berhasil",
    );
    await markFaceVerified();
    return NextResponse.json(
      { msg: "Verifikasi wajah berhasil", status: 200 },
      { status: 200 },
    );
  } catch (error) {
    console.log(error);
    return NextResponse.json(
      { msg: "Verifikasi wajah gagal diproses. Silakan coba lagi." },
      { status: 500 },
    );
  }
};
