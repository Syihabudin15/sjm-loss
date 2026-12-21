"use client";

import { IUser } from "@/libs/IInterfaces";
import { faceVectorsMatch } from "@/libs/AbsenceUtils";
import {
  AlertCircle,
  Camera,
  Check,
  Clock3,
  Loader2,
  LogOut,
  ScanFace,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

type FaceAuthAction = "register" | "verify";
const STABLE_FACE_DETECTIONS_REQUIRED = 3;

type FaceApiTensorflowRuntime = typeof import("@vladmandic/face-api").tf & {
  setBackend: (backend: "webgl" | "cpu") => Promise<boolean>;
  ready: () => Promise<void>;
};

const hasTensorflowBackendApi = (
  tf: typeof import("@vladmandic/face-api").tf,
): tf is FaceApiTensorflowRuntime =>
  typeof Reflect.get(tf, "setBackend") === "function" &&
  typeof Reflect.get(tf, "ready") === "function";

interface FaceAuthStatus {
  fullname: string;
  face_auth: boolean;
  has_face: boolean;
  verified: boolean;
}

// Pengaman agar tidak terjadi reload berulang saat status sudah terverifikasi
// tetapi halaman tujuan belum ikut tersinkron.
const VERIFIED_REDIRECT_KEY = "faceauth:redirect-at";

const allowAutoRedirect = () => {
  try {
    const last = Number(
      window.sessionStorage.getItem(VERIFIED_REDIRECT_KEY) ?? 0,
    );
    if (Date.now() - last < 20_000) return false;
    window.sessionStorage.setItem(VERIFIED_REDIRECT_KEY, String(Date.now()));
    return true;
  } catch {
    return true;
  }
};

export default function FaceAuthLayout({ user }: { user?: IUser }) {
  const [status, setStatus] = useState<FaceAuthStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [scanAction, setScanAction] = useState<FaceAuthAction | null>(null);
  const [scanKey, setScanKey] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [faceFound, setFaceFound] = useState(false);
  const [faceStable, setFaceStable] = useState(false);
  const [faceMismatch, setFaceMismatch] = useState(false);
  const [scanError, setScanError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [verified, setVerified] = useState(false);
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const faceApiRef = useRef<typeof import("@vladmandic/face-api") | null>(null);
  const autoSubmitRef = useRef(false);
  const mismatchDescriptorRef = useRef<number[] | null>(null);
  const submitScanRef = useRef<
    ((descriptor: number[]) => Promise<void>) | null
  >(null);

  const loadStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/face-auth", { cache: "no-store" });
      if (response.status === 401) {
        window.location.replace("/");
        return;
      }
      const result: { data?: FaceAuthStatus; msg?: string } =
        await response.json();
      if (!response.ok || !result.data) {
        throw new Error(result.msg || "Gagal memuat status verifikasi wajah");
      }
      if (!result.data.face_auth) {
        window.location.replace("/dash");
        return;
      }
      if (result.data.verified) {
        // Sudah terverifikasi (mis. dari perangkat lain): buka dashboard.
        // Jika baru saja dialihkan, tampilkan tombol agar tidak reload berulang.
        if (allowAutoRedirect()) {
          window.location.replace("/dash");
          return;
        }
        setStatus(result.data);
        setVerified(true);
        return;
      }
      setStatus(result.data);
      setScanAction(result.data.has_face ? "verify" : null);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Gagal memuat status verifikasi wajah",
      );
      setMessageError(true);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const retryLoadStatus = () => {
    setLoadingStatus(true);
    setMessage("");
    setMessageError(false);
    void loadStatus();
  };

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!scanAction) return;

    let cancelled = false;
    let detectionTimer: number | undefined;
    let detecting = false;
    let stableFaceDetections = 0;
    let candidateFaceDescriptor: number[] | null = null;

    const startCamera = async () => {
      setCameraReady(false);
      setFaceFound(false);
      setFaceStable(false);
      setFaceMismatch(false);
      setScanError("");
      autoSubmitRef.current = false;
      mismatchDescriptorRef.current = null;

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Browser tidak mendukung kamera. Gunakan browser terbaru melalui HTTPS.",
        );
      }

      let faceApi = faceApiRef.current;
      if (!faceApi) {
        faceApi = await import("@vladmandic/face-api");
        const tf = faceApi.tf;
        if (!hasTensorflowBackendApi(tf)) {
          throw new Error("Face recognition engine failed to initialize.");
        }
        try {
          const webglReady = await tf.setBackend("webgl");
          if (!webglReady) await tf.setBackend("cpu");
        } catch {
          await tf.setBackend("cpu");
        }
        await tf.ready();
        await Promise.all([
          faceApi.nets.tinyFaceDetector.loadFromUri("/models/face-api"),
          faceApi.nets.faceLandmark68TinyNet.loadFromUri("/models/face-api"),
          faceApi.nets.faceRecognitionNet.loadFromUri("/models/face-api"),
        ]);
        faceApiRef.current = faceApi;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 800 },
        },
      });
      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("Tampilan kamera tidak ditemukan.");
      video.srcObject = stream;
      await video.play();
      if (cancelled) return;
      setCameraReady(true);

      detectionTimer = window.setInterval(async () => {
        if (detecting || !videoRef.current || !faceApiRef.current) return;
        detecting = true;
        try {
          const result = await faceApiRef.current
            .detectSingleFace(
              videoRef.current,
              new faceApiRef.current.TinyFaceDetectorOptions({
                inputSize: 320,
                scoreThreshold: 0.5,
              }),
            )
            .withFaceLandmarks(true)
            .withFaceDescriptor();
          if (!cancelled) {
            if (result) {
              const descriptor = Array.from(result.descriptor);
              const isSameDetectedFace =
                candidateFaceDescriptor !== null &&
                faceVectorsMatch(candidateFaceDescriptor, descriptor);
              stableFaceDetections = isSameDetectedFace
                ? stableFaceDetections + 1
                : 1;
              candidateFaceDescriptor = descriptor;
              setFaceFound(true);

              if (stableFaceDetections >= STABLE_FACE_DETECTIONS_REQUIRED) {
                setFaceStable(true);
                const rejectedFace = mismatchDescriptorRef.current;
                const isNewFace =
                  rejectedFace === null ||
                  !faceVectorsMatch(rejectedFace, descriptor);
                if (!autoSubmitRef.current && isNewFace) {
                  setFaceMismatch(false);
                  setScanError("");
                  autoSubmitRef.current = true;
                  void submitScanRef.current?.(descriptor);
                }
              }
            } else {
              stableFaceDetections = 0;
              candidateFaceDescriptor = null;
              setFaceFound(false);
              setFaceStable(false);
            }
          }
        } catch (error) {
          if (!cancelled) {
            if (detectionTimer !== undefined) {
              window.clearInterval(detectionTimer);
            }
            setScanError(
              error instanceof Error
                ? `Gagal memindai wajah: ${error.message}`
                : "Gagal memindai wajah.",
            );
          }
        } finally {
          detecting = false;
        }
      }, 350);
    };

    void startCamera().catch((error: unknown) => {
      if (!cancelled) {
        setScanError(
          error instanceof DOMException && error.name === "NotAllowedError"
            ? "Izin kamera ditolak. Aktifkan akses kamera untuk melanjutkan."
            : error instanceof Error
              ? error.message
              : "Kamera tidak dapat dibuka.",
        );
      }
    });

    return () => {
      cancelled = true;
      if (detectionTimer !== undefined) window.clearInterval(detectionTimer);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setCameraReady(false);
      setFaceFound(false);
      setFaceStable(false);
    };
  }, [scanAction, scanKey]);

  const submitScan = async (detectedDescriptor: number[]) => {
    if (!scanAction || submitting) return;
    autoSubmitRef.current = true;
    setSubmitting(true);
    setScanError("");
    try {
      const response = await fetch("/api/face-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: scanAction,
          descriptor: detectedDescriptor,
        }),
      });
      const result: { code?: string; msg?: string } = await response.json();
      if (response.status === 401) {
        window.location.replace("/");
        return;
      }
      if (result.code === "FACE_MISMATCH") {
        mismatchDescriptorRef.current = detectedDescriptor;
        autoSubmitRef.current = false;
        setFaceMismatch(true);
        setScanError("");
        return;
      }
      if (!response.ok)
        throw new Error(result.msg || "Verifikasi wajah gagal diproses");

      setMessage(result.msg ?? "Verifikasi wajah berhasil.");
      setMessageError(false);
      setVerified(true);
      setScanAction(null);
      window.setTimeout(() => window.location.replace("/dash"), 1200);
    } catch (error) {
      mismatchDescriptorRef.current = detectedDescriptor;
      autoSubmitRef.current = true;
      setScanError(
        error instanceof Error
          ? error.message
          : "Verifikasi wajah gagal diproses.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    submitScanRef.current = submitScan;
  });

  const restartScan = (action: FaceAuthAction) => {
    setMessage("");
    setMessageError(false);
    setScanError("");
    setFaceMismatch(false);
    mismatchDescriptorRef.current = null;
    autoSubmitRef.current = false;
    setScanAction(action);
    setScanKey((value) => value + 1);
  };

  const handleLogout = async () => {
    await fetch("/api/auth", { method: "DELETE" }).catch(() => null);
    window.location.replace("/");
  };

  const displayName = status?.fullname ?? user?.fullname ?? "";

  return (
    <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 p-4 sm:p-6">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.18),transparent_55%)]" />
      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-white/10 bg-white shadow-[0_25px_60px_rgba(2,6,23,0.55)]">
        <div className="bg-linear-to-r from-emerald-700 to-teal-600 px-6 py-5 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
                <ShieldCheck size={22} />
              </div>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight">
                  Verifikasi Wajah
                </h1>
                <p className="text-xs text-emerald-100">
                  Satu langkah lagi untuk membuka dashboard
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Keluar"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
            >
              <LogOut size={17} />
            </button>
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-2xl bg-black/15 px-3 py-2 text-xs">
            <UserRound size={15} className="shrink-0" />
            <span className="truncate font-semibold">{displayName}</span>
            <span className="ml-auto flex shrink-0 items-center gap-1 text-emerald-100">
              <Clock3 size={13} /> Sesi 2 jam
            </span>
          </div>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-start gap-2 rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3 text-xs leading-relaxed text-emerald-900">
            <ShieldCheck size={16} className="mt-0.5 shrink-0" />
            <span>
              Verifikasi cukup sekali. Status berlaku 2 jam dan otomatis
              digunakan di semua perangkat Anda selama sesi face auth masih
              aktif. Logout akan mereset status ini.
            </span>
          </div>

          {message && (
            <div
              role="status"
              className={`flex items-start gap-2 rounded-2xl border px-4 py-3 text-sm ${
                messageError
                  ? "border-rose-200 bg-rose-50 text-rose-700"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              {messageError ? (
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
              ) : (
                <Check size={18} className="mt-0.5 shrink-0" />
              )}
              <span>{message}</span>
            </div>
          )}

          {verified ? (
            <section className="rounded-3xl border border-emerald-200 bg-emerald-50 p-6 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-600 text-white">
                <Check size={32} />
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900">
                Verifikasi berhasil
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Mengalihkan ke dashboard...
              </p>
              <Loader2 className="mx-auto mt-4 animate-spin text-emerald-700" />
              <button
                type="button"
                onClick={() => window.location.replace("/dash")}
                className="mt-4 w-full rounded-2xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800"
              >
                Buka dashboard
              </button>
            </section>
          ) : loadingStatus && !status ? (
            <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-sm text-slate-500">
              <Loader2 className="animate-spin text-emerald-600" size={28} />
              Memuat status verifikasi wajah...
            </div>
          ) : scanAction ? (
            <ScanPanel
              action={scanAction}
              cameraReady={cameraReady}
              faceFound={faceFound}
              faceStable={faceStable}
              faceMismatch={faceMismatch}
              scanError={scanError}
              submitting={submitting}
              videoRef={videoRef}
              onRestart={() => restartScan(scanAction)}
            />
          ) : !status ? (
            <section className="rounded-3xl border border-rose-200 bg-white p-5 text-center shadow-sm">
              <AlertCircle className="mx-auto text-rose-600" size={28} />
              <h2 className="mt-3 font-bold text-slate-900">
                Status verifikasi belum tersedia
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Periksa koneksi lalu coba muat kembali.
              </p>
              <button
                type="button"
                onClick={retryLoadStatus}
                className="mt-4 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
              >
                Coba lagi
              </button>
            </section>
          ) : (
            <section className="rounded-3xl border border-amber-200 bg-white p-5 shadow-sm">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-50 text-amber-600">
                <ScanFace size={32} />
              </div>
              <h2 className="mt-4 text-center text-lg font-bold text-slate-900">
                Daftarkan wajah terlebih dahulu
              </h2>
              <p className="mt-2 text-center text-sm leading-relaxed text-slate-600">
                Registrasi hanya perlu dilakukan sekali. Setelah wajah
                terdaftar, setiap login akan diverifikasi melalui pemindaian
                wajah sebelum dashboard terbuka.
              </p>
              <button
                type="button"
                onClick={() => restartScan("register")}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3.5 text-sm font-bold text-white hover:bg-emerald-800"
              >
                <Camera size={18} />
                Registrasi wajah
              </button>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function ScanPanel({
  action,
  cameraReady,
  faceFound,
  faceStable,
  faceMismatch,
  scanError,
  submitting,
  videoRef,
  onRestart,
}: {
  action: FaceAuthAction;
  cameraReady: boolean;
  faceFound: boolean;
  faceStable: boolean;
  faceMismatch: boolean;
  scanError: string;
  submitting: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  onRestart: () => void;
}) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="font-bold text-slate-900">
            {action === "register" ? "Registrasi wajah" : "Scan verifikasi wajah"}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Arahkan wajah ke dalam bingkai
          </p>
        </div>
        <button
          type="button"
          onClick={onRestart}
          aria-label="Mulai ulang scan"
          className="rounded-full bg-slate-100 p-2 text-slate-500"
        >
          <X size={17} />
        </button>
      </div>

      <div className="relative mx-auto aspect-[4/4.5] max-h-[360px] overflow-hidden rounded-[2rem] bg-slate-950">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
        />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={`relative h-[72%] w-[66%] rounded-[50%] border-[3px] transition-colors ${
              faceFound
                ? "border-emerald-400 shadow-[0_0_30px_rgba(52,211,153,0.35)]"
                : "border-white/75"
            }`}
          >
            {cameraReady && (
              <div className="face-scan-line absolute left-[-2px] right-[-2px] h-0.5 bg-emerald-300 shadow-[0_0_16px_4px_rgba(110,231,183,0.6)]" />
            )}
          </div>
        </div>
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white backdrop-blur">
          {!cameraReady
            ? "Menyiapkan kamera..."
            : faceMismatch
              ? "Gunakan wajah yang terdaftar"
              : faceStable
                ? "Wajah stabil terdeteksi"
                : faceFound
                  ? "Menahan posisi wajah..."
                  : "Posisikan wajah di dalam bingkai"}
        </div>
      </div>

      {scanError && (
        <div className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <div className="flex-1">
            <span>{scanError}</span>
            <button
              type="button"
              onClick={onRestart}
              className="mt-2 block rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700"
            >
              Coba lagi
            </button>
          </div>
        </div>
      )}

      <div
        aria-live="polite"
        className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-center text-sm font-semibold text-slate-700"
      >
        {submitting ? (
          <>
            <Loader2
              size={18}
              className="shrink-0 animate-spin text-emerald-700"
            />
            {action === "register"
              ? "Mendaftarkan wajah otomatis..."
              : "Memverifikasi wajah..."}
          </>
        ) : faceMismatch ? (
          <>
            <AlertCircle size={18} className="shrink-0 text-amber-600" />
            Tunjukkan wajah terdaftar. Pemindaian berlanjut otomatis.
          </>
        ) : faceStable ? (
          <>
            <Check size={18} className="shrink-0 text-emerald-700" />
            Wajah terdeteksi. Proses otomatis dimulai...
          </>
        ) : (
          <>
            <ScanFace size={18} className="shrink-0 text-emerald-700" />
            Pemindaian otomatis aktif. Posisikan wajah di dalam bingkai.
          </>
        )}
      </div>

      <style jsx>{`
        .face-scan-line {
          animation: face-scan 2.4s ease-in-out infinite alternate;
        }
        @keyframes face-scan {
          from {
            top: 8%;
          }
          to {
            top: 92%;
          }
        }
      `}</style>
    </section>
  );
}



