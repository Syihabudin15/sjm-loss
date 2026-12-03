"use client";

import { IUser } from "@/libs/IInterfaces";
import { faceVectorsMatch } from "@/libs/AbsenceUtils";
import {
  AlertCircle,
  Camera,
  Check,
  Clock3,
  Loader2,
  MapPin,
  ScanFace,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import { Drawer, Image } from "antd";
import { useCallback, useEffect, useRef, useState } from "react";

type AttendanceType = "IN" | "LEAVE";
type ScanAction = "register" | AttendanceType;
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

interface AttendanceDetail {
  id: string;
  type: AttendanceType | "VISIT";
  time: string;
  address_name: string | null;
  file: string | null;
}

interface AttendanceStatus {
  data: { AbsenceDetails: AttendanceDetail[] } | null;
  has_face: boolean;
  need_register_face: boolean;
  need_in: boolean;
  need_leave: boolean;
  before_noon: boolean;
  now: string;
}

const formatTime = (time: string) =>
  new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(time));

export default function AbsenceLayout({ user }: { user: IUser }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<AttendanceStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [scanAction, setScanAction] = useState<ScanAction | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [faceFound, setFaceFound] = useState(false);
  const [faceStable, setFaceStable] = useState(false);
  const [faceMismatch, setFaceMismatch] = useState(false);
  const [scanError, setScanError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const faceApiRef =
    useRef<typeof import("@vladmandic/face-api") | null>(null);
  const autoSubmitRef = useRef(false);
  const mismatchDescriptorRef = useRef<number[] | null>(null);
  const submitScanRef = useRef<
    ((descriptor: number[]) => Promise<void>) | null
  >(null);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const response = await fetch("/api/absence", {
        method: "PATCH",
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.msg || "Gagal memuat status absensi");
      }
      setStatus(result);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Gagal memuat status absensi",
      );
      setMessageError(true);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const openDrawer = () => {
    setStatus(null);
    setOpen(true);
    void loadStatus();
  };

  useEffect(() => {
    if (!open) return;
    const interval = window.setInterval(() => void loadStatus(), 60_000);
    return () => window.clearInterval(interval);
  }, [open, loadStatus]);

  useEffect(() => {
    if (!open || !scanAction) return;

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

              if (
                stableFaceDetections >= STABLE_FACE_DETECTIONS_REQUIRED
              ) {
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
  }, [open, scanAction]);

  const startScan = (action: ScanAction) => {
    setMessage("");
    setScanError("");
    setFaceMismatch(false);
    mismatchDescriptorRef.current = null;
    autoSubmitRef.current = false;
    setScanAction(action);
  };

  const closeScan = () => {
    setScanAction(null);
    setScanError("");
    setFaceStable(false);
    setFaceMismatch(false);
    mismatchDescriptorRef.current = null;
    autoSubmitRef.current = false;
  };

  const getPosition = () =>
    new Promise<GeolocationPosition>((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Browser tidak mendukung layanan lokasi."));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        resolve,
        (error) =>
          reject(
            new Error(
              error.code === error.PERMISSION_DENIED
                ? "Izin lokasi ditolak. Aktifkan izin lokasi untuk melanjutkan."
                : "Lokasi tidak dapat diperoleh. Periksa GPS dan coba lagi.",
            ),
          ),
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        },
      );
    });

  const captureCameraFrame = () =>
    new Promise<Blob>((resolve, reject) => {
      const video = videoRef.current;
      if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        reject(new Error("Kamera belum siap mengambil foto."));
        return;
      }

      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Foto kamera tidak dapat diproses."));
        return;
      }
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (photo) =>
          photo
            ? resolve(photo)
            : reject(new Error("Gagal mengambil foto dari kamera.")),
        "image/jpeg",
        0.88,
      );
    });

  const submitScan = async (detectedDescriptor: number[]) => {
    if (!scanAction) return;
    if (submitting) return;
    autoSubmitRef.current = true;
    setSubmitting(true);
    setScanError("");
    try {
      let response: Response;
      if (scanAction === "register") {
        response = await fetch("/api/absence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "register",
            descriptor: detectedDescriptor,
          }),
        });
      } else {
        const position = await getPosition();
        const photo = await captureCameraFrame();
        const formData = new FormData();
        formData.set("action", "attendance");
        formData.set("type", scanAction);
        formData.set("descriptor", JSON.stringify(detectedDescriptor));
        formData.set("latitude", String(position.coords.latitude));
        formData.set("longitude", String(position.coords.longitude));
        formData.set("photo", photo, `absence-${scanAction.toLowerCase()}.jpg`);
        response = await fetch("/api/absence", {
          method: "POST",
          body: formData,
        });
      }

      const result: { code?: string; msg?: string } = await response.json();
      if (result.code === "FACE_MISMATCH") {
        mismatchDescriptorRef.current = detectedDescriptor;
        autoSubmitRef.current = false;
        setFaceMismatch(true);
        setScanError("");
        return;
      }
      if (!response.ok) throw new Error(result.msg || "Absensi gagal diproses");

      setMessage(result.msg ?? "Absensi berhasil diproses.");
      setMessageError(false);
      setScanAction(null);
      await loadStatus();
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : "Absensi gagal diproses.";
      setScanError(reason);
    } finally {
      setSubmitting(false);
    }
  };
  useEffect(() => {
    submitScanRef.current = submitScan;
  }, [submitScan]);

  const closeDrawer = () => {
    setOpen(false);
    setScanAction(null);
    setMessage("");
    setScanError("");
  };

  const checkIn = status?.data?.AbsenceDetails.find(
    (detail) => detail.type === "IN",
  );
  const checkOut = status?.data?.AbsenceDetails.find(
    (detail) => detail.type === "LEAVE",
  );

  return (
    <>
      <button
        type="button"
        aria-label="Buka absensi"
        onClick={openDrawer}
        className="fixed bottom-5 right-5 z-[1000] flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xl shadow-emerald-900/20 transition hover:bg-emerald-700 active:scale-95"
      >
        <ScanFace size={25} />
      </button>

      <Drawer
        title={null}
        placement="bottom"
        open={open}
        onClose={closeDrawer}
        height="92vh"
        styles={{
          body: { padding: 0, overflowY: "auto" },
          content: { borderRadius: "24px 24px 0 0", overflow: "hidden" },
        }}
        closeIcon={false}
      >
        <div className="mx-auto min-h-full max-w-lg bg-slate-50 pb-8">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                <ScanFace size={22} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Absensi</h2>
                <p className="text-xs text-slate-500">Verifikasi wajah & lokasi</p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Tutup absensi"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600"
            >
              <X size={19} />
            </button>
          </div>

          <div className="space-y-4 p-4">
            <div className="rounded-3xl bg-gradient-to-br from-emerald-700 to-teal-600 p-5 text-white shadow-lg shadow-emerald-900/10">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-emerald-100">
                    Selamat datang
                  </p>
                  <h3 className="mt-1 truncate text-lg font-bold">
                    {user.fullname}
                  </h3>
                  <p className="mt-1 text-xs text-emerald-100">
                    {user.cabang} · {user.area}
                  </p>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
                  <UserRound size={22} />
                </div>
              </div>
              <div className="mt-5 flex items-center gap-2 border-t border-white/15 pt-3 text-xs text-emerald-50">
                <Clock3 size={15} />
                <span>
                  {status?.now ?? "Waktu Indonesia Barat (WIB)"}
                </span>
              </div>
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

            {loadingStatus && !status ? (
              <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-sm text-slate-500">
                <Loader2 className="animate-spin text-emerald-600" size={28} />
                Memuat status absensi...
              </div>
            ) : scanAction ? (
              <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900">
                      {scanAction === "register"
                        ? "Registrasi wajah"
                        : scanAction === "IN"
                          ? "Scan absen masuk"
                          : "Scan absen keluar"}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Arahkan wajah ke dalam bingkai
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeScan}
                    className="rounded-full bg-slate-100 p-2 text-slate-500"
                    aria-label="Batal scan"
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
                    <span>{scanError}</span>
                  </div>
                )}

                <div className="mt-4 flex items-start gap-2 rounded-2xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                  <ShieldCheck
                    size={17}
                    className="mt-0.5 shrink-0 text-emerald-700"
                  />
                  <span>
                    {scanAction === "register"
                      ? "Registrasi wajah diproses langsung dari kamera. Foto tidak diambil atau disimpan."
                      : "Foto bukti diambil langsung dari kamera, diberi watermark alamat dan koordinat, lalu disimpan. Tidak perlu upload foto manual."}{" "}
                    Pencocokan ini belum mencakup deteksi liveness/anti-spoof.
                  </span>
                </div>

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
                      {scanAction === "register"
                        ? "Mendaftarkan wajah otomatis..."
                        : "Memverifikasi wajah dan menyimpan absensi..."}
                    </>
                  ) : faceMismatch ? (
                    <>
                      <AlertCircle
                        size={18}
                        className="shrink-0 text-amber-600"
                      />
                      Tunjukkan wajah terdaftar. Pemindaian berlanjut otomatis.
                    </>
                  ) : faceStable ? (
                    <>
                      <Check size={18} className="shrink-0 text-emerald-700" />
                      Wajah terdeteksi. Proses otomatis dimulai...
                    </>
                  ) : (
                    <>
                      <ScanFace
                        size={18}
                        className="shrink-0 text-emerald-700"
                      />
                      Pemindaian otomatis aktif. Posisikan wajah di dalam
                      bingkai.
                    </>
                  )}
                </div>
              </section>
            ) : !status ? (
              <section className="rounded-3xl border border-rose-200 bg-white p-5 text-center shadow-sm">
                <AlertCircle className="mx-auto text-rose-600" size={28} />
                <h3 className="mt-3 font-bold text-slate-900">
                  Status absensi belum tersedia
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Periksa koneksi lalu coba muat kembali.
                </p>
                <button
                  type="button"
                  onClick={() => void loadStatus()}
                  className="mt-4 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  Coba lagi
                </button>
              </section>
            ) : status.need_register_face ? (
              <section className="rounded-3xl border border-amber-200 bg-white p-5 shadow-sm">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-50 text-amber-600">
                  <ScanFace size={32} />
                </div>
                <h3 className="mt-4 text-center text-lg font-bold text-slate-900">
                  Daftarkan wajah terlebih dahulu
                </h3>
                <p className="mt-2 text-center text-sm leading-relaxed text-slate-600">
                  Registrasi hanya perlu dilakukan sekali. Setelah wajah
                  terdaftar, tombol absen masuk dan keluar akan tersedia sesuai
                  jadwal.
                </p>
                <button
                  type="button"
                  onClick={() => startScan("register")}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3.5 text-sm font-bold text-white hover:bg-emerald-800"
                >
                  <Camera size={18} />
                  Registrasi wajah
                </button>
              </section>
            ) : (
              <>
                <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-slate-900">
                        Kehadiran hari ini
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Absen masuk maksimal pukul 12.00 WIB
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                      Wajah terdaftar
                    </span>
                  </div>

                  <div className="space-y-3">
                    <AttendanceRow
                      label="Absen masuk"
                      detail={checkIn}
                      required={status?.need_in ?? false}
                    />
                    <AttendanceRow
                      label="Absen keluar"
                      detail={checkOut}
                      required={status?.need_leave ?? false}
                    />
                  </div>

                  {status?.need_in && (
                    <button
                      type="button"
                      onClick={() => startScan("IN")}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3.5 text-sm font-bold text-white hover:bg-emerald-800"
                    >
                      <Camera size={18} />
                      Scan absen masuk
                    </button>
                  )}
                  {status?.need_leave && (
                    <button
                      type="button"
                      onClick={() => startScan("LEAVE")}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-700 px-4 py-3.5 text-sm font-bold text-white hover:bg-indigo-800"
                    >
                      <Camera size={18} />
                      Scan absen keluar
                    </button>
                  )}
                  {!status?.need_in && !status?.need_leave && (
                    <div className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-center text-xs text-slate-500">
                      {status?.before_noon
                        ? "Absen masuk hari ini sudah tercatat."
                        : "Absensi hari ini sudah lengkap."}
                    </div>
                  )}
                </section>

                <div className="flex items-start gap-2 rounded-2xl border border-blue-100 bg-blue-50 p-3 text-xs leading-relaxed text-blue-800">
                  <MapPin size={16} className="mt-0.5 shrink-0" />
                  Koordinat perangkat dikirim ke OpenStreetMap untuk mencari
                  alamat dan dicatat saat absensi. Aktifkan GPS serta izin
                  lokasi.
                </div>
              </>
            )}
          </div>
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
      </Drawer>
    </>
  );
}

function AttendanceRow({
  label,
  detail,
  required,
}: {
  label: string;
  detail?: AttendanceDetail;
  required: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          detail
            ? "bg-emerald-100 text-emerald-700"
            : "bg-white text-slate-400"
        }`}
      >
        {detail ? <Check size={20} /> : <Clock3 size={20} />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-800">{label}</p>
        <p className="mt-0.5 whitespace-normal break-words text-xs leading-relaxed text-slate-500">
          {detail
            ? `${formatTime(detail.time)} WIB${detail.address_name ? ` · ${detail.address_name}` : ""}`
            : required
              ? "Belum tercatat"
              : "Belum waktunya"}
        </p>
        {detail?.file && (
          <div className="mt-2">
            <Image
              src={detail.file}
              alt={`Foto bukti ${label.toLowerCase()}`}
              width={112}
              height={112}
              className="rounded-xl object-cover"
            />
          </div>
        )}
      </div>
      {detail && (
        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-bold text-emerald-700">
          TERCATAT
        </span>
      )}
    </div>
  );
}
