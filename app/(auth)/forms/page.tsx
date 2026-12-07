"use client";

import {
  BankOutlined,
  CloudDownloadOutlined,
  DownloadOutlined,
  FileTextOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Empty,
  Input,
  Spin,
  Tag,
  Typography,
} from "antd";
import { useCallback, useEffect, useMemo, useState } from "react";
import { printFormSimulasi } from "@/components/pdfutils/etc/printFormSimulasi";

const { Paragraph, Title } = Typography;

interface SumdanForm {
  id: string;
  name: string;
  code: string;
  form: string | null;
  form_example: string | null;
}

type FormDocument = "form" | "form_example";

const documentLabels: Record<FormDocument, string> = {
  form: "Form",
  form_example: "Contoh Form",
};

export default function Page() {
  const [sumdans, setSumdans] = useState<SumdanForm[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingDownload, setLoadingDownload] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const getSumdans = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/sumdan?page=1&limit=1000");
      if (!response.ok) {
        throw new Error("Gagal memuat daftar sumber dana.");
      }

      const result: { data?: SumdanForm[] } = await response.json();
      if (!Array.isArray(result.data)) {
        throw new Error("Data sumber dana tidak valid.");
      }

      setSumdans(result.data);
    } catch (loadError) {
      console.error("Gagal memuat daftar form sumber dana", loadError);
      setError("Daftar sumber dana gagal dimuat. Silakan coba kembali.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void getSumdans();
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [getSumdans]);

  const filteredSumdans = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("id");
    if (!keyword) return sumdans;

    return sumdans.filter(
      (sumdan) =>
        sumdan.name.toLocaleLowerCase("id").includes(keyword) ||
        sumdan.code.toLocaleLowerCase("id").includes(keyword),
    );
  }, [search, sumdans]);

  const availableCount = sumdans.reduce(
    (count, sumdan) =>
      count + (sumdan.form || sumdan.form_example ? 1 : 0),
    0,
  );

  const downloadDocument = async (
    sumdan: SumdanForm,
    documentType: FormDocument,
  ) => {
    const url = sumdan[documentType];
    if (!url) return;

    const downloadKey = `${sumdan.id}-${documentType}`;
    setLoadingDownload(downloadKey);
    setDownloadError(null);

    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error("File tidak dapat diakses.");
      }

      const file = await response.blob();
      const extension =
        new URL(url, window.location.origin).pathname.match(/\.[a-z0-9]+$/i)?.[0] ??
        "";
      const safeName =
        sumdan.name.replace(/[\\/:*?"<>|]+/g, "-").trim() || sumdan.code;
      const safeLabel = documentLabels[documentType]
        .toLocaleLowerCase("id")
        .replace(/\s+/g, "-");
      const objectUrl = URL.createObjectURL(file);
      const link = document.createElement("a");

      link.href = objectUrl;
      link.download = `${safeName}-${safeLabel}${extension}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (downloadFailure) {
      console.error("Gagal mengunduh form sumber dana", downloadFailure);
      setDownloadError(
        `Gagal mengunduh ${documentLabels[documentType]} untuk ${sumdan.name}. Silakan coba lagi.`,
      );
    } finally {
      setLoadingDownload(null);
    }
  };

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-800 via-blue-700 to-blue-600 p-6 text-white shadow-sm sm:p-8">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-red-500 via-white/40 to-red-500" />
        <div className="absolute -right-16 -top-20 h-44 w-44 rounded-full border-[28px] border-white/5" />
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/15 text-2xl shadow-inner">
              <CloudDownloadOutlined />
            </div>
            <div>
              <Title level={3} className="!mb-1 !text-white">
                Download Form Pembiayaan
              </Title>
              <Paragraph className="!mb-0 !max-w-2xl !text-blue-100">
                Temukan dan unduh form pengajuan maupun contoh form sesuai
                sumber dana yang dipilih.
              </Paragraph>
            </div>
          </div>
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-28 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-center">
                <div className="text-2xl font-semibold">{sumdans.length}</div>
                <div className="text-xs text-blue-100">Sumber Dana</div>
              </div>
              <div className="min-w-28 rounded-xl border border-red-300/30 bg-red-500/20 px-4 py-3 text-center">
                <div className="text-2xl font-semibold">{availableCount}</div>
                <div className="text-xs text-red-100">Form Tersedia</div>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Button
                className="!h-11 !border-0 !font-semibold !text-blue-700 shadow-lg"
                icon={<DownloadOutlined />}
                onClick={() => printFormSimulasi()}
                size="large"
              >
                Download Form Simulasi
              </Button>
              <span className="text-center text-xs text-blue-100">
                Simpan sebagai PDF dari jendela cetak
              </span>
            </div>
          </div>
        </div>
      </section>

      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-800">
              Daftar Form per Sumber Dana
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {availableCount} sumber dana memiliki setidaknya satu dokumen
            </p>
          </div>
          <Input
            allowClear
            className="sm:max-w-xs"
            prefix={<SearchOutlined className="text-slate-400" />}
            placeholder="Cari nama atau kode sumber dana"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {downloadError && (
          <Alert
            className="mb-4"
            message={downloadError}
            type="error"
            showIcon
            closable
            onClose={() => setDownloadError(null)}
          />
        )}

        {error ? (
          <Alert
            message={error}
            type="error"
            showIcon
            action={
              <Button size="small" onClick={() => void getSumdans()}>
                Coba Lagi
              </Button>
            }
          />
        ) : loading ? (
          <div className="flex min-h-48 items-center justify-center">
            <Spin tip="Memuat sumber dana..." />
          </div>
        ) : filteredSumdans.length === 0 ? (
          <Empty
            className="py-10"
            description={
              search
                ? "Sumber dana tidak ditemukan"
                : "Belum ada sumber dana yang tersedia"
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {filteredSumdans.map((sumdan) => (
              <Card
                key={sumdan.id}
                className="relative overflow-hidden rounded-xl border-slate-200 shadow-sm transition-shadow hover:shadow-md"
                styles={{ body: { padding: 18 } }}
              >
                <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-blue-600 via-blue-400 to-red-500" />
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-lg text-blue-600">
                      <BankOutlined />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold text-slate-800">
                        {sumdan.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Kode: {sumdan.code}
                      </p>
                    </div>
                  </div>
                  <Tag color={sumdan.form || sumdan.form_example ? "blue" : "default"}>
                    {sumdan.form || sumdan.form_example
                      ? "Dokumen tersedia"
                      : "Belum tersedia"}
                  </Tag>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(["form", "form_example"] as const).map((documentType) => {
                    const url = sumdan[documentType];
                    const downloadKey = `${sumdan.id}-${documentType}`;

                    return (
                      <div
                        key={documentType}
                        className="flex min-h-24 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <FileTextOutlined
                            className={`text-lg ${
                              url ? "text-blue-600" : "text-slate-400"
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-700">
                              {documentLabels[documentType]}
                            </p>
                            <p className="text-xs text-slate-500">
                              {url ? "Siap diunduh" : "Belum diunggah"}
                            </p>
                          </div>
                        </div>
                        <Button
                          aria-label={`Unduh ${documentLabels[documentType]} ${sumdan.name}`}
                          disabled={!url}
                          icon={<CloudDownloadOutlined />}
                          loading={loadingDownload === downloadKey}
                          onClick={() =>
                            void downloadDocument(sumdan, documentType)
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </Card>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
