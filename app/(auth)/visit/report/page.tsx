"use client";

import { useAccess } from "@/libs/Permission";
import {
  BarChartOutlined,
  PrinterOutlined,
  ReloadOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import {
  App,
  Button,
  Card,
  DatePicker,
  Empty,
  Image,
  Select,
  Spin,
  Statistic,
  Table,
  Tag,
} from "antd";
import type { TableProps } from "antd";
import dayjs, { Dayjs } from "dayjs";
import { useCallback, useEffect, useMemo, useState } from "react";

interface VisitReportRow {
  id: string;
  fullname: string;
  cabang: string;
  cabangId: string;
  area: string;
  areaId: string;
  otsPulls: number;
  otsFetched: number;
  otsProcessed: number;
  processRatio: number;
  visits: number;
  visitDetails: VisitReportVisit[];
  dapemCount: number;
  dapemPlafond: number;
}

interface VisitReportVisit {
  id: string;
  time: string;
  geo_in: string;
  address_name: string | null;
  desc: string | null;
  file: string | null;
  files: unknown;
  OTSDetail: {
    Debitur: {
      fullname: string;
      nopen: string;
    };
  } | null;
}

interface VisitReportOptions {
  areas: Array<{ id: string; name: string }>;
  branches: Array<{ id: string; name: string; areaId: string }>;
  users: Array<{
    id: string;
    fullname: string;
    cabangId: string;
    areaId: string;
  }>;
}

const formatNumber = (value: number) =>
  new Intl.NumberFormat("id-ID").format(value);

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const getPhotoUrls = (value: unknown): string[] => {
  let parsed = value;
  if (typeof parsed === "string") {
    const text = parsed;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      return text.trim() ? [text] : [];
    }
  }
  if (typeof parsed === "string") return parsed.trim() ? [parsed] : [];
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (item): item is string => typeof item === "string" && item.trim() !== "",
  );
};

const getVisitPhotoUrls = (visit: VisitReportVisit) =>
  [...new Set([...getPhotoUrls(visit.files), ...getPhotoUrls(visit.file)])];

export default function VisitReportPage() {
  const { hasAccess } = useAccess("/visit/report");
  const { message } = App.useApp();
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>(() => {
    const today = dayjs();
    return [today, today];
  });
  const [areaId, setAreaId] = useState<string>();
  const [cabangId, setCabangId] = useState<string>();
  const [userId, setUserId] = useState<string>();
  const [data, setData] = useState<VisitReportRow[]>([]);
  const [options, setOptions] = useState<VisitReportOptions>({
    areas: [],
    branches: [],
    users: [],
  });
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);

  const getData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        from: dateRange[0].format("YYYY-MM-DD"),
        to: dateRange[1].format("YYYY-MM-DD"),
        ...(areaId && { areaId }),
        ...(cabangId && { cabangId }),
        ...(userId && { userId }),
      });
      const response = await fetch(`/api/visit/report?${params.toString()}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.msg || "Gagal memuat laporan visit.");
      }
      setData(Array.isArray(result.data) ? result.data : []);
      if (result.options) setOptions(result.options);
    } catch (error) {
      setData([]);
      message.error(
        error instanceof Error ? error.message : "Gagal memuat laporan visit.",
      );
    } finally {
      setLoading(false);
    }
  }, [areaId, cabangId, dateRange, message, userId]);

  useEffect(() => {
    const timeout = setTimeout(() => void getData(), 200);
    return () => clearTimeout(timeout);
  }, [getData]);

  const totals = useMemo(
    () =>
      data.reduce(
        (sum, row) => ({
          otsPulls: sum.otsPulls + row.otsPulls,
          otsFetched: sum.otsFetched + row.otsFetched,
          otsProcessed: sum.otsProcessed + row.otsProcessed,
          visits: sum.visits + row.visits,
          dapemCount: sum.dapemCount + row.dapemCount,
          dapemPlafond: sum.dapemPlafond + row.dapemPlafond,
        }),
        {
          otsPulls: 0,
          otsFetched: 0,
          otsProcessed: 0,
          visits: 0,
          dapemCount: 0,
          dapemPlafond: 0,
        },
      ),
    [data],
  );
  const overallRatio = totals.otsFetched
    ? (totals.otsProcessed / totals.otsFetched) * 100
    : 0;

  const filteredBranches = options.branches.filter(
    (branch) => !areaId || branch.areaId === areaId,
  );
  const filteredUsers = options.users.filter(
    (user) =>
      (!areaId || user.areaId === areaId) &&
      (!cabangId || user.cabangId === cabangId),
  );

  const visitColumns: TableProps<VisitReportVisit>["columns"] = [
    {
      title: "Waktu",
      dataIndex: "time",
      key: "time",
      width: 150,
      render: (time: string) => dayjs(time).format("DD/MM/YYYY HH:mm"),
    },
    {
      title: "Debitur",
      key: "debitur",
      width: 200,
      render: (_, visit) =>
        visit.OTSDetail
          ? `${visit.OTSDetail.Debitur.fullname} (${visit.OTSDetail.Debitur.nopen})`
          : "-",
    },
    {
      title: "Keterangan",
      dataIndex: "desc",
      key: "desc",
      width: 280,
      render: (desc: string | null) => (
        <div className="whitespace-pre-wrap">{desc || "-"}</div>
      ),
    },
    {
      title: "Lokasi",
      key: "location",
      width: 240,
      render: (_, visit) => (
        <div>
          <div>{visit.address_name || visit.geo_in || "-"}</div>
          {visit.geo_in && (
            <a
              href={`https://maps.google.com/?q=${encodeURIComponent(visit.geo_in)}`}
              target="_blank"
              rel="noreferrer"
            >
              Buka peta
            </a>
          )}
        </div>
      ),
    },
    {
      title: "Foto",
      key: "photos",
      width: 180,
      render: (_, visit) => {
        const photos = getVisitPhotoUrls(visit);
        return photos.length ? (
          <Image.PreviewGroup items={photos}>
            <div className="flex flex-wrap gap-2">
              {photos.map((src, index) => (
                <Image
                  key={`${visit.id}-${src}`}
                  src={src}
                  alt={`Foto visit ${index + 1}`}
                  width={56}
                  height={56}
                  className="rounded object-cover"
                />
              ))}
            </div>
          </Image.PreviewGroup>
        ) : (
          "-"
        );
      },
    },
  ];

  const columns: TableProps<VisitReportRow>["columns"] = [
    {
      title: "User",
      dataIndex: "fullname",
      key: "fullname",
      fixed: "left",
      width: 200,
      render: (fullname: string) => (
        <span className="font-medium text-slate-800">{fullname}</span>
      ),
    },
    { title: "Area", dataIndex: "area", key: "area", width: 140 },
    { title: "Cabang", dataIndex: "cabang", key: "cabang", width: 160 },
    {
      title: "Tarik OTS",
      dataIndex: "otsPulls",
      key: "otsPulls",
      align: "right",
      width: 110,
      render: (value: number) => formatNumber(value),
    },
    {
      title: "Data Ditarik",
      dataIndex: "otsFetched",
      key: "otsFetched",
      align: "right",
      width: 125,
      render: (value: number) => formatNumber(value),
    },
    {
      title: "Diproses",
      dataIndex: "otsProcessed",
      key: "otsProcessed",
      align: "right",
      width: 110,
      render: (value: number) => formatNumber(value),
    },
    {
      title: "Rasio Proses",
      dataIndex: "processRatio",
      key: "processRatio",
      align: "right",
      width: 130,
      render: (value: number) => (
        <Tag color={value >= 70 ? "green" : value > 0 ? "gold" : "default"}>
          {value.toFixed(1)}%
        </Tag>
      ),
    },
    {
      title: "Kunjungan",
      dataIndex: "visits",
      key: "visits",
      align: "right",
      width: 110,
      render: (value: number) => formatNumber(value),
    },
    {
      title: "Jumlah Dapem",
      dataIndex: "dapemCount",
      key: "dapemCount",
      align: "right",
      width: 130,
      render: (value: number) => formatNumber(value),
    },
    {
      title: "Total Plafond",
      dataIndex: "dapemPlafond",
      key: "dapemPlafond",
      align: "right",
      width: 170,
      render: (value: number) => formatCurrency(value),
    },
  ];

  const canRead = hasAccess("read");
  if (!canRead) return null;

  return (
    <>
      <main className="visit-report-screen space-y-4 p-3 sm:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
          <BarChartOutlined />
          Visit Report
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Rekap aktivitas OTS, kunjungan, dan Dapem per user pada rentang
          tanggal terpilih.
        </p>
      </div>

      <Card className="rounded-2xl shadow-sm" styles={{ body: { padding: 12 } }}>
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <DatePicker.RangePicker
            value={dateRange}
            allowClear={false}
            format="DD/MM/YYYY"
            className="w-full"
            onChange={(dates) => {
              if (dates?.[0] && dates[1]) {
                setDateRange([dates[0], dates[1]]);
                setPage(1);
              }
            }}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            value={areaId}
            placeholder="Semua area"
            options={options.areas.map((area) => ({
              value: area.id,
              label: area.name,
            }))}
            onChange={(value) => {
              setAreaId(value);
              setCabangId(undefined);
              setUserId(undefined);
              setPage(1);
            }}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            value={cabangId}
            placeholder="Semua cabang"
            options={filteredBranches.map((branch) => ({
              value: branch.id,
              label: branch.name,
            }))}
            onChange={(value) => {
              setCabangId(value);
              setUserId(undefined);
              setPage(1);
            }}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            value={userId}
            placeholder="Semua user"
            options={filteredUsers.map((item) => ({
              value: item.id,
              label: item.fullname,
            }))}
            onChange={(value) => {
              setUserId(value);
              setPage(1);
            }}
          />
          <Button
            icon={<ReloadOutlined />}
            onClick={() => void getData()}
            loading={loading}
          >
            Muat ulang
          </Button>
          <Button
            type="primary"
            icon={<PrinterOutlined />}
            onClick={() => window.print()}
            disabled={loading || data.length === 0}
          >
            Cetak PDF
          </Button>
        </div>

        <Spin spinning={loading}>
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Card size="small" className="rounded-xl border-blue-100">
              <Statistic
                title="Kali Tarik Data OTS"
                value={totals.otsPulls}
                formatter={(value) => formatNumber(Number(value))}
              />
            </Card>
            <Card size="small" className="rounded-xl border-cyan-100">
              <Statistic
                title="Data OTS Ditarik"
                value={totals.otsFetched}
                formatter={(value) => formatNumber(Number(value))}
              />
            </Card>
            <Card size="small" className="rounded-xl border-green-100">
              <Statistic
                title="Data OTS Diproses"
                value={totals.otsProcessed}
                suffix={
                  <span className="text-sm text-slate-500">
                    ({overallRatio.toFixed(1)}%)
                  </span>
                }
                formatter={(value) => formatNumber(Number(value))}
              />
            </Card>
            <Card size="small" className="rounded-xl border-orange-100">
              <Statistic
                title="Kunjungan"
                value={totals.visits}
                formatter={(value) => formatNumber(Number(value))}
              />
            </Card>
            <Card size="small" className="rounded-xl border-purple-100">
              <Statistic
                title="Jumlah Dapem"
                value={totals.dapemCount}
                formatter={(value) => formatNumber(Number(value))}
              />
            </Card>
            <Card size="small" className="rounded-xl border-emerald-100">
              <Statistic
                title="Total Plafond Dapem"
                value={totals.dapemPlafond}
                formatter={(value) => formatCurrency(Number(value))}
              />
            </Card>
          </div>

          <div className="mb-3 flex items-center gap-2 text-xs text-slate-500">
            <TeamOutlined />
            Rasio proses = data OTS berstatus PROSES dibagi seluruh data OTS
            yang ditarik. Total Dapem dan plafon dihitung dari Dapem yang dibuat
            oleh user pada rentang tanggal ini.
          </div>
          <Table<VisitReportRow>
            rowKey="id"
            columns={columns}
            dataSource={data}
            pagination={{
              current: page,
              pageSize: 20,
              showSizeChanger: false,
              showTotal: (total) => `${formatNumber(total)} user`,
              onChange: (nextPage) => setPage(nextPage),
            }}
            scroll={{ x: 1400 }}
            expandable={{
              expandedRowRender: (record) =>
                record.visitDetails.length ? (
                  <Table<VisitReportVisit>
                    rowKey="id"
                    columns={visitColumns}
                    dataSource={record.visitDetails}
                    pagination={false}
                    scroll={{ x: 1050 }}
                    size="small"
                  />
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Tidak ada detail kunjungan pada rentang tanggal ini."
                  />
                ),
            }}
            locale={{
              emptyText: <Empty description="Tidak ada data pada filter ini." />,
            }}
          />
        </Spin>
      </Card>
      </main>

      <section className="visit-report-print hidden">
        <h1>Visit Report</h1>
        <p>
          Periode: {dateRange[0].format("DD/MM/YYYY")} -{" "}
          {dateRange[1].format("DD/MM/YYYY")}
        </p>
        <p>
          Area: {options.areas.find((item) => item.id === areaId)?.name || "Semua"}
          {" | "}
          Cabang:{" "}
          {options.branches.find((item) => item.id === cabangId)?.name ||
            "Semua"}
          {" | "}
          User:{" "}
          {options.users.find((item) => item.id === userId)?.fullname || "Semua"}
        </p>
        <div className="print-summary">
          <span>Tarik OTS: {formatNumber(totals.otsPulls)}</span>
          <span>Data ditarik: {formatNumber(totals.otsFetched)}</span>
          <span>
            Diproses: {formatNumber(totals.otsProcessed)} (
            {overallRatio.toFixed(1)}%)
          </span>
          <span>Kunjungan: {formatNumber(totals.visits)}</span>
          <span>Jumlah Dapem: {formatNumber(totals.dapemCount)}</span>
          <span>Total plafond: {formatCurrency(totals.dapemPlafond)}</span>
        </div>
        <table className="print-summary-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Area</th>
              <th>Cabang</th>
              <th>Tarik OTS</th>
              <th>Data ditarik</th>
              <th>Diproses</th>
              <th>Rasio</th>
              <th>Kunjungan</th>
              <th>Jumlah Dapem</th>
              <th>Total plafond</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.id}>
                <td>{row.fullname}</td>
                <td>{row.area}</td>
                <td>{row.cabang}</td>
                <td>{formatNumber(row.otsPulls)}</td>
                <td>{formatNumber(row.otsFetched)}</td>
                <td>{formatNumber(row.otsProcessed)}</td>
                <td>{row.processRatio.toFixed(1)}%</td>
                <td>{formatNumber(row.visits)}</td>
                <td>{formatNumber(row.dapemCount)}</td>
                <td>{formatCurrency(row.dapemPlafond)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2>Detail Kunjungan</h2>
        {data.map((row) => (
          <section className="print-user" key={`print-${row.id}`}>
            <h3>
              {row.fullname} — {row.area} / {row.cabang}
            </h3>
            {row.visitDetails.length ? (
              <table className="print-visit-table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Debitur</th>
                    <th>Keterangan</th>
                    <th>Lokasi</th>
                    <th>Foto</th>
                  </tr>
                </thead>
                <tbody>
                  {row.visitDetails.map((visit) => {
                    const photos = getVisitPhotoUrls(visit);
                    return (
                      <tr key={visit.id}>
                        <td>{dayjs(visit.time).format("DD/MM/YYYY HH:mm")}</td>
                        <td>
                          {visit.OTSDetail
                            ? `${visit.OTSDetail.Debitur.fullname} (${visit.OTSDetail.Debitur.nopen})`
                            : "-"}
                        </td>
                        <td>{visit.desc || "-"}</td>
                        <td>
                          {visit.address_name || visit.geo_in || "-"}
                          {visit.geo_in && (
                            <>
                              <br />
                              {visit.geo_in}
                            </>
                          )}
                        </td>
                        <td>
                          {photos.length
                            ? photos.map((photo, index) => (
                                <span key={photo}>
                                  {index > 0 ? ", " : ""}
                                  <a href={photo}>Foto {index + 1}</a>
                                </span>
                              ))
                            : "-"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p>Tidak ada kunjungan.</p>
            )}
          </section>
        ))}
      </section>

      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 10mm; }
          html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
          .ant-layout, .ant-layout-content { height: auto !important; overflow: visible !important; }
          body * { visibility: hidden !important; }
          .visit-report-screen { display: none !important; }
          .visit-report-print, .visit-report-print * { visibility: visible !important; }
          .visit-report-print {
            display: block !important;
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            color: #172033;
            font-size: 8pt;
          }
          .visit-report-print h1 { margin: 0 0 4px; font-size: 18pt; }
          .visit-report-print h2 { margin: 16px 0 8px; font-size: 13pt; }
          .visit-report-print h3 { margin: 10px 0 5px; font-size: 10pt; }
          .print-summary { display: flex; flex-wrap: wrap; gap: 5px 16px; margin: 10px 0; font-weight: 600; }
          .visit-report-print table { width: 100%; border-collapse: collapse; }
          .visit-report-print th, .visit-report-print td { border: 1px solid #9aa4b2; padding: 4px; text-align: left; vertical-align: top; }
          .visit-report-print th { background: #e8eef6 !important; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
          .visit-report-print thead { display: table-header-group; }
          .visit-report-print tr { break-inside: avoid; }
          .print-user { margin-top: 8px; }
          .print-visit-table { table-layout: fixed; }
          .print-visit-table th:nth-child(1) { width: 14%; }
          .print-visit-table th:nth-child(2) { width: 20%; }
          .print-visit-table th:nth-child(3) { width: 28%; }
          .print-visit-table th:nth-child(4) { width: 25%; }
          .print-visit-table th:nth-child(5) { width: 13%; }
          .print-visit-table td { overflow-wrap: anywhere; white-space: pre-wrap; }
        }
      `}</style>
    </>
  );
}
