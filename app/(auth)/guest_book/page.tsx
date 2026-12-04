"use client";

import { FormInput } from "@/components";
import { GuestBook, GBookParticipant } from "../../../generated/prisma/client";
import { useAccess } from "@/libs/Permission";
import {
  CalendarOutlined,
  CopyOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EnvironmentOutlined,
  EditOutlined,
  FileTextOutlined,
  LinkOutlined,
  MailOutlined,
  PhoneOutlined,
  PlusOutlined,
  QrcodeOutlined,
  SaveOutlined,
  TeamOutlined,
  UserAddOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  App,
  Button,
  Card,
  Empty,
  Input,
  Modal,
  Pagination,
  Popconfirm,
  QRCode,
  Select,
  Spin,
  Switch,
  Tag,
} from "antd";
import moment from "moment";
import { useCallback, useEffect, useRef, useState } from "react";

type GuestBookRecord = GuestBook & {
  GbookParticipants: GBookParticipant[];
};

type ParticipantForm = {
  name: string;
  phone: string;
  desc: string;
};

type GuestBookForm = {
  id?: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  date_come: string;
  status_come: boolean;
  desc: string;
  result_desc: string;
  file: string | null;
  GbookParticipants: ParticipantForm[];
};

const emptyForm: GuestBookForm = {
  name: "",
  phone: "",
  email: "",
  address: "",
  date_come: moment().format("YYYY-MM-DD"),
  status_come: true,
  desc: "",
  result_desc: "",
  file: null,
  GbookParticipants: [],
};

function toForm(record?: GuestBookRecord): GuestBookForm {
  if (!record) return { ...emptyForm, GbookParticipants: [] };
  return {
    id: record.id,
    name: record.name,
    phone: record.phone || "",
    email: record.email || "",
    address: record.address || "",
    date_come: moment(record.date_come).format("YYYY-MM-DD"),
    status_come: record.status_come,
    desc: record.desc || "",
    result_desc: record.result_desc || "",
    file: record.file,
    GbookParticipants: record.GbookParticipants.map((participant) => ({
      name: participant.name,
      phone: participant.phone || "",
      desc: participant.desc || "",
    })),
  };
}

export default function Page() {
  const { hasAccess } = useAccess("/guest_book");
  const { message } = App.useApp();
  const [data, setData] = useState<GuestBookRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [statusCome, setStatusCome] = useState("all");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState<GuestBookRecord>();
  const [form, setForm] = useState<GuestBookForm>({ ...emptyForm });
  const [qrOpen, setQrOpen] = useState(false);
  const [guestPageUrl, setGuestPageUrl] = useState("");
  const qrRef = useRef<HTMLDivElement>(null);

  const getData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        ...(search.trim() && { search: search.trim() }),
        ...(statusCome !== "all" && { statusCome }),
      });
      const response = await fetch(`/api/guest_book?${params}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.msg || "Gagal mengambil data.");
      setData(result.data);
      setTotal(result.total);
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : "Gagal mengambil data buku tamu.",
      );
    } finally {
      setLoading(false);
    }
  }, [limit, message, page, search, statusCome]);

  useEffect(() => {
    const timeout = setTimeout(() => void getData(), 250);
    return () => clearTimeout(timeout);
  }, [getData]);

  const openForm = (record?: GuestBookRecord) => {
    setSelected(record);
    setForm(toForm(record));
    setFormOpen(true);
  };

  const openGuestQr = () => {
    setGuestPageUrl(`${window.location.origin}/tamu`);
    setQrOpen(true);
  };

  const copyGuestPageUrl = async () => {
    try {
      await navigator.clipboard.writeText(guestPageUrl);
      message.success("Link halaman tamu berhasil disalin.");
    } catch (error) {
      console.error("Gagal menyalin link halaman tamu:", error);
      message.error("Link tidak dapat disalin. Silakan salin link secara manual.");
    }
  };

  const downloadGuestQr = () => {
    const svg = qrRef.current?.querySelector("svg");
    if (!svg) {
      message.error("QR belum siap diunduh.");
      return;
    }
    const source = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([source], {
      type: "image/svg+xml;charset=utf-8",
    });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "qr-buku-tamu.svg";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  };

  const save = async () => {
    if (!form.name.trim() || !form.date_come) {
      message.warning("Nama dan tanggal kunjungan wajib diisi.");
      return;
    }
    if (form.GbookParticipants.some((participant) => !participant.name.trim())) {
      message.warning("Nama setiap peserta wajib diisi atau hapus baris peserta.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/guest_book", {
        method: selected ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          date_come: new Date(`${form.date_come}T00:00:00`).toISOString(),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.msg || "Gagal menyimpan data.");
      message.success(result.msg);
      setFormOpen(false);
      await getData();
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : "Gagal menyimpan data buku tamu.",
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = async (record: GuestBookRecord) => {
    try {
      const response = await fetch(
        `/api/guest_book?id=${encodeURIComponent(record.id)}`,
        { method: "DELETE" },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.msg || "Gagal mengarsipkan data.");
      message.success(result.msg);
      if (data.length === 1 && page > 1) setPage(page - 1);
      else await getData();
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : "Gagal mengarsipkan data buku tamu.",
      );
    }
  };

  return (
    <main className="space-y-5">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-900 px-5 py-6 text-white shadow-lg sm:px-7 sm:py-7">
        <div className="pointer-events-none absolute -right-12 -top-20 size-64 rounded-full bg-blue-400/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-100">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              Administrasi kunjungan
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Buku Tamu
            </h1>
            <p className="mt-1 max-w-xl text-sm text-blue-100/80">
              Kelola informasi dan tindak lanjut setiap kunjungan.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            {hasAccess("create") && (
              <Button
                size="large"
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => openForm()}
              >
                Tambah Tamu
              </Button>
            )}
            <Button
              size="large"
              ghost
              icon={<QrcodeOutlined />}
              onClick={openGuestQr}
            >
              QR Buku Tamu
            </Button>
          </div>
        </div>
      </section>

      <Card className="rounded-2xl shadow-sm" styles={{ body: { padding: 16 } }}>
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-semibold text-slate-800">Daftar Kunjungan</h2>
            <p className="mt-1 text-xs text-slate-500">
              {total.toLocaleString("id-ID")} data kunjungan
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(240px,1fr)_180px] lg:w-[520px]">
            <Input.Search
              allowClear
              size="large"
              placeholder="Cari nama, kontak, alamat..."
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
            />
            <Select
              size="large"
              value={statusCome}
              className="w-full"
              onChange={(value) => {
                setPage(1);
                setStatusCome(value);
              }}
              options={[
                { label: "Semua status", value: "all" },
                { label: "Sudah datang", value: "true" },
                { label: "Belum datang", value: "false" },
              ]}
            />
          </div>
        </div>

        <Spin spinning={loading}>
          {data.length ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {data.map((record) => (
                <article
                  key={record.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-base text-blue-700">
                        <UserOutlined />
                      </div>
                      <div className="min-w-0">
                        <h3 className="break-words font-semibold text-slate-900">
                          {record.name}
                        </h3>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                          <CalendarOutlined />
                          {moment(record.date_come).format("DD/MM/YYYY")}
                        </p>
                      </div>
                    </div>
                    <Tag
                      color={record.status_come ? "success" : "default"}
                      className="mr-0 shrink-0"
                    >
                      {record.status_come ? "Sudah datang" : "Belum datang"}
                    </Tag>
                  </div>

                  <div className="mt-3 grid gap-1.5 rounded-lg bg-slate-50 p-2.5 text-xs sm:grid-cols-2">
                    <p className="flex min-w-0 items-start gap-2 text-slate-600">
                      <PhoneOutlined className="mt-0.5 text-slate-400" />
                      <span className="break-all">{record.phone || "—"}</span>
                    </p>
                    <p className="flex min-w-0 items-start gap-2 text-slate-600">
                      <MailOutlined className="mt-0.5 text-slate-400" />
                      <span className="break-all">{record.email || "—"}</span>
                    </p>
                    <p className="flex min-w-0 items-start gap-2 text-slate-600 sm:col-span-2">
                      <EnvironmentOutlined className="mt-0.5 text-slate-400" />
                      <span className="break-words">
                        {record.address || "Alamat tidak dicantumkan"}
                      </span>
                    </p>
                  </div>

                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <section className="rounded-lg border border-slate-100 p-2.5">
                      <h4 className="mb-1 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        <FileTextOutlined />
                        Keperluan
                      </h4>
                      <p className="whitespace-pre-wrap break-words text-xs leading-4 text-slate-700">
                        {record.desc || "Belum dicantumkan"}
                      </p>
                    </section>
                    <section className="rounded-lg border border-slate-100 p-2.5">
                      <h4 className="mb-1 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        <FileTextOutlined />
                        Hasil / Tindak Lanjut
                      </h4>
                      <p className="whitespace-pre-wrap break-words text-xs leading-4 text-slate-700">
                        {record.result_desc || "Belum ada tindak lanjut"}
                      </p>
                    </section>
                  </div>

                  {!!record.GbookParticipants.length && (
                    <section className="mt-2 rounded-lg border border-slate-100 p-2.5">
                      <h4 className="mb-1.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        <TeamOutlined />
                        Peserta
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">
                          {record.GbookParticipants.length}
                        </span>
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {record.GbookParticipants.map((participant) => (
                          <div
                            key={participant.id}
                            className="max-w-full rounded-lg bg-slate-50 px-2.5 py-1.5"
                          >
                            <p className="break-words text-xs font-medium text-slate-700">
                              {participant.name}
                            </p>
                            {participant.phone && (
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {participant.phone}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                    {record.file ? (
                      <a
                        href={record.file}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-800"
                      >
                        <LinkOutlined />
                        Lihat lampiran
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400">
                        Tidak ada lampiran
                      </span>
                    )}
                    <div className="ml-auto flex items-center gap-2">
                      {hasAccess("update") && (
                        <Button
                          aria-label={`Ubah data ${record.name}`}
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => openForm(record)}
                        >
                          Edit
                        </Button>
                      )}
                      {hasAccess("delete") && (
                        <Popconfirm
                          title="Arsipkan data buku tamu ini?"
                          onConfirm={() => void remove(record)}
                          okText="Arsipkan"
                          cancelText="Batal"
                        >
                          <Button
                            aria-label={`Arsipkan data ${record.name}`}
                            danger
                            icon={<DeleteOutlined />}
                            size="small"
                          >
                            Arsipkan
                          </Button>
                        </Popconfirm>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty
              className="py-12"
              description={
                search || statusCome !== "all"
                  ? "Tidak ada data yang cocok dengan filter."
                  : "Belum ada data kunjungan."
              }
            />
          )}
        </Spin>

        {total > 0 && (
          <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Menampilkan {data.length} dari {total.toLocaleString("id-ID")} data
            </p>
            <Pagination
              current={page}
              pageSize={limit}
              total={total}
              showSizeChanger
              pageSizeOptions={[10, 25, 50, 100]}
              showTotal={(count) => `${count.toLocaleString("id-ID")} tamu`}
              onChange={(nextPage, nextLimit) => {
                setPage(nextPage);
                setLimit(nextLimit);
              }}
            />
          </div>
        )}
      </Card>

      <Modal
        title={selected ? `Ubah Data Tamu - ${selected.name}` : "Tambah Tamu"}
        open={formOpen}
        onCancel={() => setFormOpen(false)}
        footer={null}
        width={850}
        style={{ top: 20 }}
        destroyOnHidden
      >
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 md:grid-cols-2">
            <FormInput
              data={{
                label: "Nama Tamu",
                mode: "vertical",
                type: "text",
                required: true,
                value: form.name,
                onChange: (value: string) => setForm({ ...form, name: value }),
              }}
            />
            <FormInput
              data={{
                label: "Tanggal Kunjungan",
                mode: "vertical",
                type: "date",
                required: true,
                value: form.date_come,
                onChange: (value: string) => setForm({ ...form, date_come: value }),
              }}
            />
            <FormInput
              data={{
                label: "No. Telepon",
                mode: "vertical",
                type: "text",
                value: form.phone,
                onChange: (value: string) => setForm({ ...form, phone: value }),
              }}
            />
            <FormInput
              data={{
                label: "Email",
                mode: "vertical",
                type: "text",
                value: form.email,
                onChange: (value: string) => setForm({ ...form, email: value }),
              }}
            />
          </div>
          <FormInput
            data={{
              label: "Alamat / Instansi",
              mode: "vertical",
              type: "textarea",
              value: form.address,
              onChange: (value: string) => setForm({ ...form, address: value }),
            }}
          />
          <FormInput
            data={{
              label: "Keperluan",
              mode: "vertical",
              type: "textarea",
              value: form.desc,
              onChange: (value: string) => setForm({ ...form, desc: value }),
            }}
          />
          <FormInput
            data={{
              label: "Hasil / Tindak Lanjut",
              mode: "vertical",
              type: "textarea",
              value: form.result_desc,
              onChange: (value: string) => setForm({ ...form, result_desc: value }),
            }}
          />
          <div className="flex flex-wrap items-center gap-3">
            <span>Status kunjungan</span>
            <Switch
              checked={form.status_come}
              checkedChildren="Sudah datang"
              unCheckedChildren="Belum datang"
              onChange={(checked) => setForm({ ...form, status_come: checked })}
            />
          </div>
          <FormInput
            data={{
              label: "Lampiran",
              mode: "vertical",
              type: "upload",
              accept: ".pdf,image/*",
              value: form.file || undefined,
              onChange: (value: string | undefined) =>
                setForm({ ...form, file: value || null }),
            }}
          />

          <div className="rounded border p-3">
            <div className="mb-2 flex items-center justify-between">
              <strong>Peserta Kunjungan</strong>
              <Button
                size="small"
                icon={<UserAddOutlined />}
                onClick={() =>
                  setForm({
                    ...form,
                    GbookParticipants: [
                      ...form.GbookParticipants,
                      { name: "", phone: "", desc: "" },
                    ],
                  })
                }
              >
                Tambah Peserta
              </Button>
            </div>
            {form.GbookParticipants.map((participant, index) => (
              <div
                className="mb-2 grid items-start gap-2 md:grid-cols-[1fr_1fr_1fr_auto]"
                key={index}
              >
                <Input
                  aria-label={`Nama peserta ${index + 1}`}
                  placeholder="Nama peserta"
                  value={participant.name}
                  onChange={(event) => {
                    const participants = [...form.GbookParticipants];
                    participants[index] = {
                      ...participant,
                      name: event.target.value,
                    };
                    setForm({ ...form, GbookParticipants: participants });
                  }}
                />
                <Input
                  aria-label={`Telepon peserta ${index + 1}`}
                  placeholder="No. telepon"
                  value={participant.phone}
                  onChange={(event) => {
                    const participants = [...form.GbookParticipants];
                    participants[index] = {
                      ...participant,
                      phone: event.target.value,
                    };
                    setForm({ ...form, GbookParticipants: participants });
                  }}
                />
                <Input
                  aria-label={`Keterangan peserta ${index + 1}`}
                  placeholder="Keterangan"
                  value={participant.desc}
                  onChange={(event) => {
                    const participants = [...form.GbookParticipants];
                    participants[index] = {
                      ...participant,
                      desc: event.target.value,
                    };
                    setForm({ ...form, GbookParticipants: participants });
                  }}
                />
                <Button
                  aria-label={`Hapus peserta ${index + 1}`}
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() =>
                    setForm({
                      ...form,
                      GbookParticipants: form.GbookParticipants.filter(
                        (_, participantIndex) => participantIndex !== index,
                      ),
                    })
                  }
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <Button onClick={() => setFormOpen(false)}>Batal</Button>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              loading={saving}
              onClick={() => void save()}
            >
              Simpan
            </Button>
          </div>
        </div>
      </Modal>
      <Modal
        title="QR Halaman Buku Tamu"
        open={qrOpen}
        onCancel={() => setQrOpen(false)}
        footer={[
          <Button key="close" onClick={() => setQrOpen(false)}>
            Tutup
          </Button>,
          <Button
            key="copy"
            icon={<CopyOutlined />}
            onClick={() => void copyGuestPageUrl()}
          >
            Salin Link
          </Button>,
          <Button
            key="download"
            type="primary"
            icon={<DownloadOutlined />}
            onClick={downloadGuestQr}
          >
            Unduh QR
          </Button>,
        ]}
        centered
      >
        <div className="flex flex-col items-center gap-3 py-3 text-center">
          <p className="text-sm text-slate-600">
            Tamu dapat memindai QR ini untuk mengisi buku tamu.
          </p>
          <div ref={qrRef} className="rounded-xl border border-slate-200 p-3">
            <QRCode type="svg" value={guestPageUrl} size={240} />
          </div>
          <p className="break-all text-xs text-slate-500">{guestPageUrl}</p>
        </div>
      </Modal>
    </main>
  );
}