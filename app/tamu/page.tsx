"use client";

import {
  CheckCircleOutlined,
  DeleteOutlined,
  EnvironmentOutlined,
  SendOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import { Alert, App, Button, Card, Input, Spin } from "antd";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";

interface ParticipantForm {
  name: string;
  phone: string;
  desc: string;
}

interface GuestForm {
  name: string;
  phone: string;
  email: string;
  address: string;
  desc: string;
  participants: ParticipantForm[];
}

const emptyForm: GuestForm = {
  name: "",
  phone: "",
  email: "",
  address: "",
  desc: "",
  participants: [],
};

const MAX_PARTICIPANTS = 20;

export default function GuestSelfRegistrationPage() {
  const { message } = App.useApp();
  const [form, setForm] = useState<GuestForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [checkingSubmission, setCheckingSubmission] = useState(true);
  const [successMessage, setSuccessMessage] = useState(
    "Data kunjungan berhasil dicatat. Silakan lanjutkan ke petugas koperasi.",
  );
  const [whatsappSent, setWhatsappSent] = useState(true);
  const [blockedMessage, setBlockedMessage] = useState(
    "Buku tamu sudah diisi dari perangkat ini hari ini.",
  );
  const [statusError, setStatusError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const checkSubmissionStatus = async () => {
      try {
        const response = await fetch("/api/guest_book/public", {
          cache: "no-store",
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.msg || "Gagal memeriksa status buku tamu.");
        }
        if (cancelled) return;
        if (result.alreadySubmitted) {
          setBlockedMessage(
            "Buku tamu sudah diisi dari perangkat ini hari ini. Silakan isi kembali besok.",
          );
          setAlreadySubmitted(true);
        }
      } catch (error) {
        if (!cancelled) {
          setStatusError(
            error instanceof Error
              ? error.message
              : "Status buku tamu tidak dapat diperiksa.",
          );
        }
      } finally {
        if (!cancelled) setCheckingSubmission(false);
      }
    };

    void checkSubmissionStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateParticipant = (
    index: number,
    field: keyof ParticipantForm,
    value: string,
  ) => {
    setForm((current) => ({
      ...current,
      participants: current.participants.map((participant, participantIndex) =>
        participantIndex === index
          ? { ...participant, [field]: value }
          : participant,
      ),
    }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);

    try {
      const response = await fetch("/api/guest_book/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          address: form.address.trim(),
          date_come: new Date().toISOString(),
          status_come: true,
          desc: form.desc.trim(),
          GbookParticipants: form.participants.map((participant) => ({
            name: participant.name.trim(),
            phone: participant.phone.trim(),
            desc: participant.desc.trim(),
          })),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) {
          setBlockedMessage(
            result.msg ||
              "Buku tamu sudah diisi hari ini. Silakan isi kembali besok.",
          );
          setAlreadySubmitted(true);
          return;
        }
        throw new Error(result.msg || "Gagal mengirim data buku tamu.");
      }

      setForm(emptyForm);
      setSuccessMessage(
        result.msg ||
          "Data kunjungan berhasil dicatat. Konfirmasi WhatsApp telah dikirim.",
      );
      setWhatsappSent(result.whatsappNotificationSent === true);
      setSubmitted(true);
    } catch (error) {
      message.error(
        error instanceof Error
          ? error.message
          : "Gagal mengirim data buku tamu.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-3 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-5 text-center">
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-600/20">
            <EnvironmentOutlined className="text-2xl" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Buku Tamu {process.env.NEXT_PUBLIC_APP_FULLNAME}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Silakan isi data kunjungan Anda.
          </p>
        </div>

        <Card
          className="rounded-2xl shadow-sm"
          styles={{ body: { padding: 20 } }}
        >
          {checkingSubmission ? (
            <div className="flex items-center justify-center gap-3 py-12 text-sm text-slate-500">
              <Spin />
              Memeriksa status pengisian buku tamu...
            </div>
          ) : submitted || alreadySubmitted ? (
            <div className="py-8 text-center">
              <CheckCircleOutlined className="text-5xl text-emerald-500" />
              <h2 className="mt-4 text-xl font-semibold text-slate-900">
                {submitted
                  ? "Terima kasih!"
                  : "Pengisian hari ini sudah tercatat"}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
                {submitted ? successMessage : blockedMessage}
              </p>
              {submitted && !whatsappSent && (
                <Alert
                  className="mx-auto mt-4 max-w-md text-left"
                  showIcon
                  type="warning"
                  message="Data tersimpan, tetapi konfirmasi WhatsApp belum berhasil dikirim."
                  description="Silakan hubungi petugas koperasi untuk memastikan konfirmasi."
                />
              )}
              <p className="mt-3 text-xs text-slate-500">
                Formulir dapat diisi kembali pada hari berikutnya.
              </p>
            </div>
          ) : (
            <form
              className="space-y-5"
              onSubmit={(event) => void submit(event)}
            >
              {statusError && (
                <Alert
                  showIcon
                  type="warning"
                  message={statusError}
                  description="Pengiriman tetap akan diperiksa kembali oleh server."
                />
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="guest-name"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Nama lengkap/Instansi{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id="guest-name"
                    size="large"
                    autoComplete="name"
                    maxLength={150}
                    placeholder="Masukkan nama lengkap pribadi / instansi"
                    value={form.name}
                    onChange={(event) =>
                      setForm({ ...form, name: event.target.value })
                    }
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="guest-phone"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Nomor telepon <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id="guest-phone"
                    size="large"
                    type="tel"
                    autoComplete="tel"
                    maxLength={30}
                    placeholder="08xxxxxxxxxx"
                    value={form.phone}
                    onChange={(event) =>
                      setForm({ ...form, phone: event.target.value })
                    }
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="guest-email"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Email
                  </label>
                  <Input
                    id="guest-email"
                    size="large"
                    type="email"
                    autoComplete="email"
                    maxLength={150}
                    placeholder="nama@email.com"
                    value={form.email}
                    onChange={(event) =>
                      setForm({ ...form, email: event.target.value })
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="guest-address"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Alamat
                  </label>
                  <Input.TextArea
                    id="guest-address"
                    rows={2}
                    maxLength={500}
                    placeholder="Masukkan alamat"
                    value={form.address}
                    onChange={(event) =>
                      setForm({ ...form, address: event.target.value })
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="guest-purpose"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Keperluan kunjungan <span className="text-red-500">*</span>
                  </label>
                  <Input.TextArea
                    id="guest-purpose"
                    rows={3}
                    maxLength={2000}
                    placeholder="Jelaskan keperluan kunjungan Anda"
                    value={form.desc}
                    onChange={(event) =>
                      setForm({ ...form, desc: event.target.value })
                    }
                    required
                  />
                </div>
              </div>

              <section className="rounded-xl border border-slate-200 p-3 sm:p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-slate-800">Peserta</h2>
                    <p className="text-xs text-slate-500">Opsional</p>
                  </div>
                  <Button
                    icon={<UserAddOutlined />}
                    disabled={form.participants.length >= MAX_PARTICIPANTS}
                    onClick={() =>
                      setForm({
                        ...form,
                        participants: [
                          ...form.participants,
                          { name: "", phone: "", desc: "" },
                        ],
                      })
                    }
                  >
                    Tambah peserta
                  </Button>
                </div>
                <div className="space-y-3">
                  {form.participants.map((participant, index) => (
                    <div
                      key={index}
                      className="grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-2"
                    >
                      <Input
                        aria-label={`Nama peserta ${index + 1}`}
                        placeholder="Nama peserta"
                        maxLength={150}
                        value={participant.name}
                        onChange={(event) =>
                          updateParticipant(index, "name", event.target.value)
                        }
                        required
                      />
                      <Input
                        aria-label={`Nomor telepon peserta ${index + 1}`}
                        placeholder="Nomor telepon"
                        maxLength={30}
                        value={participant.phone}
                        onChange={(event) =>
                          updateParticipant(index, "phone", event.target.value)
                        }
                      />
                      <Input
                        aria-label={`Keterangan peserta ${index + 1}`}
                        className="sm:col-span-2"
                        placeholder="Keterangan/Jabatan (opsional)"
                        maxLength={500}
                        value={participant.desc}
                        onChange={(event) =>
                          updateParticipant(index, "desc", event.target.value)
                        }
                      />
                      <Button
                        className="sm:col-span-2 sm:justify-self-end"
                        danger
                        icon={<DeleteOutlined />}
                        onClick={() =>
                          setForm({
                            ...form,
                            participants: form.participants.filter(
                              (_, participantIndex) =>
                                participantIndex !== index,
                            ),
                          })
                        }
                      >
                        Hapus peserta
                      </Button>
                    </div>
                  ))}
                </div>
              </section>

              <p className="text-xs leading-5 text-slate-500">
                Data kunjungan dicatat untuk keperluan administrasi kantor
                koperasi. Setiap nomor telepon hanya dapat digunakan satu kali
                dalam sehari. Konfirmasi pengisian akan dikirim ke nomor
                WhatsApp yang Anda masukkan.
              </p>
              <Button
                block
                size="large"
                type="primary"
                htmlType="submit"
                icon={<SendOutlined />}
                loading={saving}
              >
                Kirim Data Kunjungan
              </Button>
            </form>
          )}
        </Card>

        <p className="mt-4 text-center text-xs text-slate-400">
          Formulir kunjungan kantor koperasi
        </p>
      </div>
    </main>
  );
}
