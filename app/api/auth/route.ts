import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcrypt";
import prisma from "@/libs/Prisma";
import {
  getSession,
  isFaceAuthSession,
  renewSession,
  signIn,
  signOut,
} from "@/libs/Auth";
import {
  clearFaceAuthVerified,
  isFaceAuthVerified,
  setFaceAuthVerified,
} from "@/libs/FaceAuthUtils";
import { IPermission } from "@/libs/IInterfaces";

export const POST = async (req: NextRequest) => {
  const { username, password } = await req.json();
  if (!username || !password) {
    return NextResponse.json(
      { msg: "Mohon lengkapi username & password!", status: 404 },
      { status: 404 },
    );
  }

  try {
    const find = await prisma.user.findFirst({
      where: { username: username, status: true },
      omit: { vector: true },
      include: {
        Role: true,
        Sumdan: true,
        Cabang: { include: { Area: true } },
      },
    });
    if (!find) {
      return NextResponse.json(
        { msg: "Username atau password salah!", status: 401 },
        { status: 401 },
      );
    }
    const comparePass = await bcrypt.compare(password, find.password);
    if (!comparePass) {
      return NextResponse.json(
        { msg: "Username atau password salah!", status: 401 },
        { status: 401 },
      );
    }

    const { Sumdan, Cabang, Role, password: userPass, ...payload } = find;
    const faceAuth = Role.face_auth === true;
    // Status verifikasi wajah bersifat per user sehingga berlaku lintas
    // perangkat sampai window face auth habis.
    const faceVerified = faceAuth && (await isFaceAuthVerified(find.id));
    await signIn(
      {
        ...payload,
        sumdan: Sumdan ? Sumdan.name : null,
        cabang: Cabang.name || "",
        area: Cabang.Area.name || "",
        password: userPass,
        Role: { ...Role, permission: "[]" },
      },
      faceVerified,
    );
    if (faceVerified) await setFaceAuthVerified(find.id);

    const access = JSON.parse(Role.permission) as IPermission[];
    const body = {
      msg: "OK",
      face_auth: faceAuth,
      face_verified: faceVerified,
      redirect: faceAuth && !faceVerified ? "/face-auth" : "/dash",
    };
    if (access.some((a) => a.path === "/dashboard")) {
      return NextResponse.json({ ...body, status: 200 }, { status: 200 });
    }
    return NextResponse.json({ ...body, status: 201 }, { status: 201 });
  } catch (err) {
    console.log(err);
    return NextResponse.json(
      { msg: "Internal Server Error", status: 500 },
      { status: 500 },
    );
  }
};

export const GET = async () => {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { msg: "Unauthorize", status: 401 },
      { status: 401 },
    );
  }
  try {
    const user = await prisma.user.findFirst({
      where: { id: session.user.id },
      omit: { vector: true },
      include: {
        Role: {
          select: {
            id: true,
            name: true,
            permission: true,
            absence: true,
            tracking: true,
            face_auth: true,
          },
        },
        Cabang: { select: { name: true, Area: { select: { name: true } } } },
        Sumdan: { select: { name: true, id: true } },
      },
    });
    if (!user) {
      await signOut();
      return NextResponse.json(
        { msg: "Unauthorize", status: 401 },
        { status: 401 },
      );
    }
    const { Cabang, Sumdan, ...datauser } = user;
    const faceAuth = user.Role.face_auth === true;
    // Sesi bisa saja dibuat sebelum verifikasi wajah di perangkat lain.
    const faceVerified =
      session.face_verified === true ||
      (faceAuth && (await isFaceAuthVerified(user.id)));
    return NextResponse.json(
      {
        data: {
          ...datauser,
          cabang: Cabang.name,
          area: Cabang.Area.name,
          sumdan: Sumdan?.name,
        },
        face_auth: faceAuth,
        face_verified: faceVerified,
        status: 200,
        msg: "OK",
      },
      { status: 200 },
    );
  } catch (err) {
    console.log(err);
    return NextResponse.json(
      { msg: "Internal Server Error", status: 500 },
      { status: 500 },
    );
  }
};

/**
 * Heartbeat sesi: dipanggil client saat ada interaksi user.
 * Hanya role face_auth yang sesinya diperpanjang (sliding 2 jam).
 */
export const PATCH = async () => {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { msg: "Unauthorize", status: 401 },
      { status: 401 },
    );
  }
  try {
    const renewed = await renewSession();
    return NextResponse.json(
      {
        msg: "OK",
        face_auth: session.user?.Role?.face_auth === true,
        face_verified:
          renewed?.face_verified === true || session.face_verified === true,
        renewed: renewed !== null,
        status: 200,
      },
      { status: 200 },
    );
  } catch (err) {
    console.log(err);
    return NextResponse.json(
      { msg: "Internal Server Error", status: 500 },
      { status: 500 },
    );
  }
};

export const DELETE = async (req: NextRequest) => {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { msg: "Unauthorize", status: 401 },
        { status: 401 },
      );
    }
    const user = await prisma.user.findFirst({
      where: { id: session.user.id },
      omit: { vector: true },
      include: {
        Role: true,
      },
    });
    // Logout juga mengakhiri status verifikasi wajah lintas perangkat
    if (isFaceAuthSession(session) || user?.Role.face_auth === true) {
      await clearFaceAuthVerified(session.user.id);
    }
    await signOut();
    return NextResponse.json({ msg: "OK", status: 200 }, { status: 200 });
  } catch (err) {
    console.log(err);
    return NextResponse.json(
      { msg: "Internal Server Error", status: 500 },
      { status: 500 },
    );
  }
};
