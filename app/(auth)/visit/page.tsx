"use client";

import { useAccess } from "@/libs/Permission";
import type { Absence, AbsenceDetail } from "@/generated/prisma/client";
import dynamic from "next/dynamic";
import {
  Alert,
  App,
  Button,
  Card,
  DatePicker,
  Empty,
  Image,
  Input,
  Modal,
  Pagination,
  Select,
  Spin,
  Table,
  Tag,
} from "antd";
import {
  CameraOutlined,
  DeleteOutlined,
  DownOutlined,
  EnvironmentOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import dayjs, { Dayjs } from "dayjs";
import { useCallback, useEffect, useRef, useState } from "react";

const VisitMap = dynamic(() => import("./VisitMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[360px] items-center justify-center text-sm text-slate-500 sm:h-[480px]">
      Memuat peta...
    </div>
  ),
});

const MAX_VISIT_PHOTOS = 10;

interface VisitAbsenceDetail extends AbsenceDetail {
  OTSDetail: {
    Debitur: {
      fullname: string;
      nopen: string;
    };
  } | null;
}

interface VisitAbsence extends Absence {
  User: {
    id: string;
    fullname: string;
    username: string;
    Cabang: {
      name: string;
      Area: { name: string };
    };
  };
  AbsenceDetails: VisitAbsenceDetail[];
}

interface VisitPhoto {
  id: string;
  blob: Blob;
  preview: string;
}

interface VisitOtsDetailOption {
  id: string;
  Debitur: {
    nopen: string;
    fullname: string;
  };
  OTSData: {
    get_date: Date | string;
  };
}

const getPhotoUrls = (value: unknown): string[] => {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (item): item is string => typeof item === "string" && item.trim() !== "",
  );
};

const getVisitPosition = () =>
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
              ? "Izin lokasi ditolak. Aktifkan izin lokasi untuk menyimpan visit."
              : "Lokasi tidak dapat diperoleh. Periksa GPS lalu coba lagi.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });

export default function VisitPage() {
  const { hasAccess } = useAccess("/visit");
  const canWrite = hasAccess("write");
  const { message } = App.useApp();
  const [records, setRecords] = useState<VisitAbsence[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>(() => {
    const today = dayjs();
    return [today, today];
  });
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapRecords, setMapRecords] = useState<VisitAbsence[]>([]);
  const [mapLoading, setMapLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [otsDetails, setOtsDetails] = useState<VisitOtsDetailOption[]>([]);
  const [otsDetailsLoading, setOtsDetailsLoading] = useState(false);
  const [otsDetailsError, setOtsDetailsError] = useState("");
  const [selectedOtsDetailId, setSelectedOtsDetailId] = useState("");
  const [photos, setPhotos] = useState<VisitPhoto[]>([]);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [cameraFacingMode, setCameraFacingMode] = useState<
    "user" | "environment"
  >("environment");
  const [saving, setSaving] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewUrlsRef = useRef(new Set<string>());
  const requestIdRef = useRef(0);
  const mapRequestIdRef = useRef(0);

  const getData = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        from: dateRange[0].format("YYYY-MM-DD"),
        to: dateRange[1].format("YYYY-MM-DD"),
        page: String(page),
        limit: "20",
        ...(search && { search }),
      });
      const response = await fetch(`/api/visit?${params.toString()}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.msg || "Gagal memuat data visit.");
      }
      if (requestId === requestIdRef.current) {
        setRecords(Array.isArray(result.data) ? result.data : []);
        setTotal(Number(result.total) || 0);
      }
    } catch (error) {
      if (requestId === requestIdRef.current) {
        setRecords([]);
        setTotal(0);
        message.error(
          error instanceof Error ? error.message : "Gagal memuat data visit.",
        );
      }
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [dateRange, message, page, search]);

  const getMapData = useCallback(async () => {
    const requestId = ++mapRequestIdRef.current;
    setMapLoading(true);
    try {
      const params = new URLSearchParams({
        from: dateRange[0].format("YYYY-MM-DD"),
        to: dateRange[1].format("YYYY-MM-DD"),
        page: "1",
        limit: "100",
        all: "true",
        ...(search && { search }),
      });
      const response = await fetch(`/api/visit?${params.toString()}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.msg || "Gagal memuat lokasi visit.");
      }
      if (requestId === mapRequestIdRef.current) {
        setMapRecords(Array.isArray(result.data) ? result.data : []);
      }
    } catch (error) {
      if (requestId === mapRequestIdRef.current) {
        setMapRecords([]);
        message.error(
          error instanceof Error ? error.message : "Gagal memuat lokasi visit.",
        );
      }
    } finally {
      if (requestId === mapRequestIdRef.current) setMapLoading(false);
    }
  }, [dateRange, message, search]);

  useEffect(() => {
    if (!mapOpen) return;
    const timeout = window.setTimeout(() => void getMapData(), 0);
    return () => window.clearTimeout(timeout);
  }, [getMapData, mapOpen]);

  useEffect(() => {
    if (!formOpen) return;
    let active = true;
    const loadOtsDetails = async () => {
      setOtsDetailsLoading(true);
      setOtsDetailsError("");
      try {
        const response = await fetch("/api/visit/ots-details", {
          cache: "no-store",
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(
            result.msg || "Gagal memuat pilihan debitur untuk visit.",
          );
        }
        if (active) {
          setOtsDetails(
            Array.isArray(result.data) ? result.data : [],
          );
        }
      } catch (error) {
        if (active) {
          setOtsDetails([]);
          setOtsDetailsError(
            error instanceof Error
              ? error.message
              : "Gagal memuat pilihan debitur untuk visit.",
          );
        }
      } finally {
        if (active) setOtsDetailsLoading(false);
      }
    };
    void loadOtsDetails();
    return () => {
      active = false;
    };
  }, [formOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => void getData(), 0);
    return () => window.clearTimeout(timer);
  }, [getData]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      previewUrlsRef.current.clear();
    },
    [],
  );

  useEffect(() => {
    if (!formOpen) return;
    let cancelled = false;
    let stream: MediaStream | null = null;

    const openCamera = async () => {
      setCameraReady(false);
      setCameraError("");
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Browser tidak mendukung kamera. Gunakan browser terbaru melalui HTTPS.",
        );
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: cameraFacingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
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
      if (!cancelled) setCameraReady(true);
    };

    void openCamera().catch((error: unknown) => {
      if (!cancelled) {
        setCameraError(
          error instanceof DOMException && error.name === "NotAllowedError"
            ? "Izin kamera ditolak. Aktifkan akses kamera untuk mengambil foto."
            : error instanceof Error
              ? error.message
              : "Kamera tidak dapat dibuka.",
        );
      }
    });

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
      if (streamRef.current === stream) streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [cameraFacingMode, formOpen]);

  const releasePhotos = () => {
    previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrlsRef.current.clear();
    setPhotos([]);
  };

  const resetVisitForm = () => {
    releasePhotos();
    setDescription("");
    setSelectedOtsDetailId("");
    setCameraError("");
    setFormOpen(false);
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (
      !video ||
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      !video.videoWidth ||
      !video.videoHeight
    ) {
      message.error("Kamera belum siap mengambil foto.");
      return;
    }
    if (photos.length >= MAX_VISIT_PHOTOS) {
      message.warning(`Maksimal ${MAX_VISIT_PHOTOS} foto untuk satu visit.`);
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      message.error("Foto kamera tidak dapat diproses.");
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          message.error("Gagal mengambil foto dari kamera.");
          return;
        }
        const preview = URL.createObjectURL(blob);
        setPhotos((current) => {
          if (current.length >= MAX_VISIT_PHOTOS) {
            URL.revokeObjectURL(preview);
            return current;
          }
          previewUrlsRef.current.add(preview);
          return [
            ...current,
            { id: crypto.randomUUID(), blob, preview },
          ];
        });
      },
      "image/jpeg",
      0.88,
    );
  };

  const removePhoto = (photo: VisitPhoto) => {
    URL.revokeObjectURL(photo.preview);
    previewUrlsRef.current.delete(photo.preview);
    setPhotos((current) => current.filter((item) => item.id !== photo.id));
  };

  const submitVisit = async () => {
    if (!description.trim()) {
      message.error("Keterangan kunjungan wajib diisi.");
      return;
    }
    if (!photos.length) {
      message.error("Ambil minimal satu foto dengan kamera.");
      return;
    }

    setSaving(true);
    try {
      const position = await getVisitPosition();
      const formData = new FormData();
      formData.set("desc", description.trim());
      if (selectedOtsDetailId) {
        formData.set("otsDetailId", selectedOtsDetailId);
      }
      formData.set("latitude", String(position.coords.latitude));
      formData.set("longitude", String(position.coords.longitude));
      photos.forEach((photo, index) => {
        formData.append("photos", photo.blob, `visit-${index + 1}.jpg`);
      });
      const response = await fetch("/api/visit", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.msg || "Gagal menyimpan data visit.");
      }
      message.success(result.msg || "Data visit berhasil disimpan.");
      resetVisitForm();
      await getData();
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : "Gagal menyimpan data visit.",
      );
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      title: "Tanggal",
      dataIndex: "date",
      key: "date",
      width: 130,
      render: (date: Date) => dayjs(date).format("DD/MM/YYYY"),
    },
    {
      title: "Nama user",
      key: "user",
      render: (_: unknown, record: VisitAbsence) => (
        <div>
          <div className="font-semibold text-slate-800">
            {record.User.fullname}
          </div>
          <div className="text-xs text-slate-500">{record.User.username}</div>
        </div>
      ),
    },
    {
      title: "Area / Cabang",
      key: "location",
      render: (_: unknown, record: VisitAbsence) =>
        `${record.User.Cabang.Area.name} / ${record.User.Cabang.name}`,
    },
    {
      title: "Kunjungan",
      key: "visits",
      width: 130,
      render: (_: unknown, record: VisitAbsence) => (
        <Tag color="blue">
          {record.AbsenceDetails.filter((detail) => detail.type === "VISIT")
            .length}{" "}
          visit
        </Tag>
      ),
    },
  ];

  const renderRecordDetails = (record: VisitAbsence) => (
    <div className="grid gap-3 p-1 sm:grid-cols-2">
      {[...record.AbsenceDetails]
        .sort(
          (left, right) =>
            new Date(left.time).getTime() - new Date(right.time).getTime(),
        )
        .map((detail) => {
          const photoUrls = getPhotoUrls(detail.files);
          const title =
            detail.type === "IN"
              ? "Absen masuk"
              : detail.type === "LEAVE"
                ? "Absen keluar"
                : "Visit";
          const location =
            detail.address_name || detail.geo_in || detail.geo_out;
          return (
            <Card
              key={detail.id}
              size="small"
              title={
                <div className="flex items-center justify-between gap-2">
                  <span>{title}</span>
                  <Tag color={detail.type === "VISIT" ? "blue" : "green"}>
                    {dayjs(detail.time).format("HH:mm")}
                  </Tag>
                </div>
              }
            >
              {detail.desc && (
                <p className="mb-2 whitespace-pre-wrap text-sm text-slate-700">
                  {detail.desc}
                </p>
              )}
              {detail.type === "VISIT" && detail.OTSDetail && (
                <p className="mb-2 text-sm text-slate-700">
                  Debitur: {detail.OTSDetail.Debitur.fullname} (
                  {detail.OTSDetail.Debitur.nopen})
                </p>
              )}
              {location && (
                <p className="mb-2 flex gap-2 text-xs text-slate-500">
                  <EnvironmentOutlined className="mt-0.5 shrink-0" />
                  <span className="break-words">{location}</span>
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {detail.file && (
                  <Image
                    src={detail.file}
                    alt={`${title} ${record.User.fullname}`}
                    width={108}
                    height={108}
                    className="rounded-lg object-cover"
                  />
                )}
                {photoUrls.map((url, index) => (
                  <Image
                    key={`${detail.id}-${index}`}
                    src={url}
                    alt={`Foto ${title.toLowerCase()} ${index + 1}`}
                    width={108}
                    height={108}
                    className="rounded-lg object-cover"
                  />
                ))}
              </div>
              {!detail.file && !photoUrls.length && (
                <p className="text-xs text-slate-400">Tidak ada foto.</p>
              )}
            </Card>
          );
        })}
    </div>
  );

  return (
    <main className="space-y-4 p-3 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Data Visit</h1>
          <p className="mt-1 text-sm text-slate-500">
            Riwayat kunjungan nasabah per user dan tanggal.
          </p>
        </div>
        {canWrite && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            className="w-full sm:w-auto"
            onClick={() => {
              setDescription("");
              setSelectedOtsDetailId("");
              setCameraError("");
              setFormOpen(true);
            }}
          >
            Tambah Visit
          </Button>
        )}
      </div>

      <Card className="rounded-2xl shadow-sm" styles={{ body: { padding: 12 } }}>
        <div className="mb-4 grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center">
          <DatePicker.RangePicker
            value={dateRange}
            allowClear={false}
            format="DD/MM/YYYY"
            className="w-full sm:w-auto"
            onChange={(dates) => {
              if (dates?.[0] && dates[1]) {
                setDateRange([dates[0], dates[1]]);
                setPage(1);
              }
            }}
          />
          <Input
            allowClear
            value={searchInput}
            prefix={<SearchOutlined />}
            placeholder="Cari nama user..."
            className="w-full sm:max-w-xs"
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <Button
            icon={<ReloadOutlined />}
            className="w-full sm:w-auto"
            onClick={() => void getData()}
            loading={loading}
          >
            Muat ulang
          </Button>
          <Button
            icon={<EnvironmentOutlined />}
            className="w-full sm:w-auto"
            type={mapOpen ? "default" : "primary"}
            onClick={() => setMapOpen((open) => !open)}
          >
            {mapOpen ? "Tutup Peta" : "Lihat Peta Visit"}
          </Button>
        </div>

        {mapOpen && (
          <div className="mb-4 overflow-hidden rounded-xl border border-slate-200">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
              <h2 className="font-semibold text-slate-800">Peta Lokasi Visit</h2>
              <p className="mt-1 text-xs text-slate-500">
                Menampilkan semua visit pada rentang tanggal dan pencarian yang
                dipilih. Pilih marker untuk melihat detail.
              </p>
            </div>
            <Spin spinning={mapLoading}>
              <VisitMap records={mapRecords} />
            </Spin>
          </div>
        )}

        <Spin spinning={loading}>
          <div className="space-y-3 lg:hidden">
            {records.length ? (
              records.map((record) => {
                const visitCount = record.AbsenceDetails.filter(
                  (detail) => detail.type === "VISIT",
                ).length;
                return (
                  <details
                    key={record.id}
                    className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                  >
                    <summary className="list-none cursor-pointer p-4 [&::-webkit-details-marker]:hidden">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">
                            {record.User.fullname}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {record.User.username}
                          </p>
                        </div>
                        <Tag color="blue" className="mr-0 shrink-0">
                          {visitCount} visit
                        </Tag>
                      </div>
                      <p className="mt-3 text-sm font-medium text-slate-700">
                        {dayjs(record.date).format("DD/MM/YYYY")}
                      </p>
                      <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-500">
                        <EnvironmentOutlined className="mt-0.5 shrink-0" />
                        <span className="break-words">
                          {record.User.Cabang.Area.name} /{" "}
                          {record.User.Cabang.name}
                        </span>
                      </p>
                      <span className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-medium text-blue-600">
                        Lihat rincian
                        <DownOutlined className="transition-transform group-open:rotate-180" />
                      </span>
                    </summary>
                    <div className="border-t border-slate-100 bg-slate-50 p-3">
                      {renderRecordDetails(record)}
                    </div>
                  </details>
                );
              })
            ) : (
              <Empty description="Belum ada data visit." />
            )}
          </div>
          <div className="hidden lg:block">
            <Table<VisitAbsence>
              rowKey="id"
              columns={columns}
              dataSource={records}
              pagination={false}
              scroll={{ x: 700 }}
              locale={{
                emptyText: <Empty description="Belum ada data visit." />,
              }}
              expandable={{
                expandedRowRender: (record) => renderRecordDetails(record),
              }}
            />
          </div>
        </Spin>

        {total > 20 && (
          <div className="flex justify-end pt-4">
            <Pagination
              current={page}
              pageSize={20}
              total={total}
              showTotal={(count) => `${count} hari`}
              onChange={(nextPage) => setPage(nextPage)}
            />
          </div>
        )}
      </Card>

      <Modal
        title="Tambah Data Visit"
        open={formOpen}
        onCancel={resetVisitForm}
        width={680}
        destroyOnHidden
        footer={[
          <Button key="cancel" disabled={saving} onClick={resetVisitForm}>
            Batal
          </Button>,
          <Button
            key="submit"
            type="primary"
            icon={<EnvironmentOutlined />}
            loading={saving}
            disabled={!cameraReady || photos.length === 0 || !description.trim()}
            onClick={() => void submitVisit()}
          >
            Simpan Visit
          </Button>,
        ]}
      >
        <div className="space-y-4">
          <Alert
            showIcon
            type="info"
            message="Foto harus diambil langsung dari kamera. Watermark lokasi dan identitas ditambahkan saat disimpan."
          />
          <div>
            <label
              htmlFor="visit-debitur"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Debitur OTS berstatus PROSES (opsional)
            </label>
            <Select
              id="visit-debitur"
              allowClear
              showSearch
              optionFilterProp="label"
              loading={otsDetailsLoading}
              value={selectedOtsDetailId || undefined}
              placeholder="Pilih debitur"
              className="w-full"
              notFoundContent={
                otsDetailsLoading
                  ? "Memuat..."
                  : "Tidak ada debitur berstatus PROSES."
              }
              options={otsDetails.map((detail) => ({
                value: detail.id,
                label: `${detail.Debitur.fullname} · ${detail.Debitur.nopen} · ${dayjs(detail.OTSData.get_date).format("DD/MM/YYYY")}`,
              }))}
              onChange={(value: string | undefined) =>
                setSelectedOtsDetailId(value || "")
              }
            />
            {otsDetailsError && (
              <Alert
                className="mt-2"
                type="error"
                showIcon
                message={otsDetailsError}
              />
            )}
          </div>
          <div className="overflow-hidden rounded-2xl bg-slate-950">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="aspect-[3/2] w-full object-cover"
            />
          </div>
          {cameraError && <Alert type="error" showIcon message={cameraError} />}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-slate-600">
              {photos.length}/{MAX_VISIT_PHOTOS} foto
            </span>
            <div className="flex flex-wrap gap-2">
              <Button
                icon={<SyncOutlined />}
                disabled={saving}
                onClick={() => {
                  setCameraReady(false);
                  setCameraFacingMode((current) =>
                    current === "environment" ? "user" : "environment",
                  );
                }}
              >
                Ganti ke kamera{" "}
                {cameraFacingMode === "environment" ? "depan" : "belakang"}
              </Button>
              <Button
                type="primary"
                icon={<CameraOutlined />}
                disabled={!cameraReady || photos.length >= MAX_VISIT_PHOTOS}
                onClick={capturePhoto}
              >
                Ambil foto
              </Button>
            </div>
          </div>
          {!!photos.length && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((photo, index) => (
                <div
                  key={photo.id}
                  className="relative overflow-hidden rounded-xl border border-slate-200"
                >
                  <Image
                    src={photo.preview}
                    alt={`Foto visit ${index + 1}`}
                    width="100%"
                    height={160}
                    className="object-cover"
                  />
                  <Button
                    danger
                    size="small"
                    shape="circle"
                    aria-label={`Hapus foto ${index + 1}`}
                    icon={<DeleteOutlined />}
                    className="absolute right-2 top-2"
                    onClick={() => removePhoto(photo)}
                  />
                  <div className="px-2 py-1 text-xs text-slate-600">
                    Foto {index + 1}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div>
            <label
              htmlFor="visit-description"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Keterangan kunjungan
            </label>
            <Input.TextArea
              id="visit-description"
              value={description}
              maxLength={4000}
              showCount
              rows={4}
              placeholder="Tuliskan tujuan atau hasil kunjungan..."
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
        </div>
      </Modal>
    </main>
  );
}
