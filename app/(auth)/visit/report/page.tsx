"use client";

import { useAccess } from "@/libs/Permission";
import {
  BarChartOutlined,
  ReloadOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import {
  App,
  Button,
  Card,
  DatePicker,
  Empty,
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
  dapemCount: number;
  dapemPlafond: number;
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
    <main className="space-y-4 p-3 sm:p-6">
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
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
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
            locale={{
              emptyText: <Empty description="Tidak ada data pada filter ini." />,
            }}
          />
        </Spin>
      </Card>
    </main>
  );
}
