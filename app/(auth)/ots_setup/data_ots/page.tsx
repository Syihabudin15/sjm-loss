"use client";

import { IDRFormat } from "@/components/utils/PembiayaanUtil";
import {
  defaultApp,
  IOTSDefault,
  IOTSDetail,
  IPayOffice,
} from "@/libs/IInterfaces";
import {
  CalendarOutlined,
  CalculatorOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CopyOutlined,
  DownOutlined,
  DeleteOutlined,
  DollarCircleOutlined,
  EnvironmentOutlined,
  InfoCircleOutlined,
  PlusCircleOutlined,
  PrinterOutlined,
  SearchOutlined,
  UserOutlined,
  HistoryOutlined,
} from "@ant-design/icons";
import {
  Alert,
  App,
  AutoComplete,
  Avatar,
  Button,
  Card,
  Collapse,
  Empty,
  Input,
  Modal,
  Pagination,
  Popover,
  Progress,
  Select,
  Spin,
  Tabs,
  Tag,
} from "antd";
import { HookAPI } from "antd/lib/modal/useModal";
import moment from "moment";
import { useCallback, useEffect, useRef, useState } from "react";
import { useUser } from "@/components/UserContext";
import { printFormSimulasi } from "@/components/pdfutils/etc/printFormSimulasi";
import { SimulasiAutomation } from "./util";

type LocationField = "province" | "city" | "district" | "ward";
type LocationOptions = Record<LocationField, string[]>;

const emptyLocationOptions: LocationOptions = {
  province: [],
  city: [],
  district: [],
  ward: [],
};

export default function Page() {
  const [loading, setLoading] = useState(false);
  const [datastatus, setDataStatus] = useState<string | null>(null);
  const [data, setData] = useState<IOTSDetail[]>([]);
  const [app, setApp] = useState<IOTSDefault>(defaultApp);
  const [payOffices, setPayOffices] = useState<IPayOffice[]>([]);
  const [searchText, setSearchText] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [openGetData, setOpenGetData] = useState(false);
  const [openSimulasi, setOpenSimulasi] = useState<{
    record: IOTSDetail | undefined;
    open: boolean;
  }>({
    record: undefined,
    open: false,
  });
  const dataRequestRef = useRef(0);
  const { message, modal } = App.useApp();
  const currentUser = useUser();

  const copyCardText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      message.success(`${label} berhasil disalin.`);
    } catch (error) {
      console.error(`Gagal menyalin ${label.toLowerCase()}:`, error);
      message.error(
        `${label} tidak dapat disalin. Silakan salin secara manual.`,
      );
    }
  };

  const getData = useCallback(async () => {
    const requestId = ++dataRequestRef.current;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        ...(datastatus && { status: datastatus }),
      });

      const res = await fetch(`/api/ots_setup/data?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.msg || "Gagal memuat data OTS.");
      if (requestId === dataRequestRef.current) {
        const records = datastatus ? json.datastatus : json.today;
        setData(Array.isArray(records) ? records : []);
      }
    } catch (err) {
      if (requestId === dataRequestRef.current) {
        console.error("Gagal memuat data OTS:", err);
        setData([]);
      }
    } finally {
      if (requestId === dataRequestRef.current) setLoading(false);
    }
  }, [datastatus]);

  useEffect(() => {
    void (async () => {
      await getData();
    })();
  }, [getData]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const res = await fetch(`/api/ots_setup`);
      const json = await res.json();
      setApp(json.data);
      setPayOffices(json.payOffice || []);
      setLoading(false);
    })();
  }, []);

  const handleUpdate = async (id: string, status: string) => {
    setLoading(true);
    const res = await fetch(`/api/ots_setup/data`, {
      method: "DELETE",
      body: JSON.stringify({
        id,
        status,
      }),
    });
    const json = await res.json();
    if (json.status === 200) {
      modal.success({ content: json.msg });
      await getData();
    } else {
      modal.error({ content: json.msg });
    }
    setLoading(false);
  };
  const handleReset = async () => {
    setLoading(true);
    const res = await fetch(`/api/ots_setup/data`, { method: "PATCH" });
    const json = await res.json();
    if (json.status === 200) {
      modal.success({ content: json.msg });
      await getData();
    } else {
      modal.error({ content: json.msg });
    }
    setLoading(false);
  };

  const renderExpandedDetails = (record: IOTSDetail) => {
    const address = [
      record.Debitur.address,
      record.Debitur.ward && `Kelurahan ${record.Debitur.ward}`,
      record.Debitur.district && `Kecamatan ${record.Debitur.district}`,
      record.Debitur.city,
      record.Debitur.province,
    ]
      .filter(Boolean)
      .join(", ");
    const phone = record.Debitur.phone;
    const phoneDigits = phone?.replace(/\D/g, "");
    const whatsappNumber = phoneDigits
      ? phoneDigits.startsWith("0")
        ? `62${phoneDigits.slice(1)}`
        : phoneDigits.startsWith("62")
          ? phoneDigits
          : `62${phoneDigits}`
      : null;

    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Alamat
          </div>
          {address ? (
            <a
              className="block max-w-[320px] whitespace-normal text-blue-700 hover:text-blue-900"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ overflowWrap: "anywhere" }}
            >
              <EnvironmentOutlined className="mr-1" />
              {address}
            </a>
          ) : (
            <span>-</span>
          )}
        </div>
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            No. Telepon
          </div>
          {phone && whatsappNumber ? (
            <a
              className="text-green-700 hover:text-green-900"
              href={`https://wa.me/${whatsappNumber}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {phone}
            </a>
          ) : (
            <span>-</span>
          )}
        </div>
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Asumsi Pembiayaan
          </div>
          <div>{IDRFormat(record.Debitur.plafond)}</div>
        </div>
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Tanggal Lahir
          </div>
          <div className="flex items-center justify-between gap-1">
            <span>{moment(record.Debitur.birthdate).format("DD/MM/YYYY")}</span>
            <Button
              type="text"
              size="small"
              aria-label="Salin tanggal lahir"
              icon={<CopyOutlined />}
              className="shrink-0 text-slate-400 hover:text-blue-600"
              onClick={() =>
                void copyCardText(
                  moment(record.Debitur.birthdate).format("DD/MM/YYYY"),
                  "Tanggal lahir",
                )
              }
            />
          </div>
        </div>
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Kantor Bayar
          </div>
          <div>
            {record.Debitur.PayOffice?.name || "-"}
            {record.Debitur.kc_payoffice
              ? ` (${record.Debitur.kc_payoffice})`
              : ""}
          </div>
        </div>
      </div>
    );
  };

  const isDailyActivity = datastatus === null;
  const pageSize = app?.pagesize ?? 0;
  const pendingCount = data.filter(
    (record) => record.ots_status === "PENDING",
  ).length;
  const processingCount = data.filter(
    (record) => record.ots_status === "PROSES",
  ).length;
  const filteredData = data.filter((record) => {
    const query = searchText.trim().toLocaleLowerCase();
    return (
      !query ||
      record.Debitur.fullname.toLocaleLowerCase().includes(query) ||
      record.debiturNopen.toLocaleLowerCase().includes(query) ||
      (record.Debitur.city || "").toLocaleLowerCase().includes(query) ||
      (record.Debitur.district || "").toLocaleLowerCase().includes(query)
    );
  });
  const cardPageSize = 15;
  const pageData = filteredData.slice(
    (currentPage - 1) * cardPageSize,
    currentPage * cardPageSize,
  );
  const statusColor: Record<string, string> = {
    PENDING: "orange",
    PROSES: "blue",
    AKTIF: "green",
  };
  const statusLabel: Record<string, string> = {
    PENDING: "Menunggu proses",
    PROSES: "Sedang diproses",
    AKTIF: "Aktif",
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-3 sm:p-5">
      <Card className="overflow-hidden rounded-2xl border-0 bg-linear-to-r from-sky-50 via-white to-indigo-50 shadow-sm">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-blue-700">
              <UserOutlined />
              Operasional
            </div>
            <h1 className="m-0 text-2xl font-bold text-slate-800 sm:text-3xl">
              Data OTS
            </h1>
            <p className="mb-0 mt-2 max-w-2xl text-sm text-slate-600">
              Kelola data debitur, tinjau informasi penting, dan lanjutkan
              proses dalam satu tempat.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              type="primary"
              size="middle"
              icon={<PlusCircleOutlined />}
              onClick={() => setOpenGetData(true)}
              className="self-start shadow-sm md:self-auto"
            >
              Tambah OTS
            </Button>
            <Popover
              title="Konfirmasi"
              content={
                <div>
                  <p>Klik OK untuk konfirmasi reset data OTS</p>
                  <div className="mt-2">
                    <Button type="primary" danger onClick={() => handleReset()}>
                      OK
                    </Button>
                  </div>
                </div>
              }
            >
              <Button
                type="primary"
                danger
                size="middle"
                icon={<DeleteOutlined />}
                className="self-start shadow-sm md:self-auto"
              >
                Reset
              </Button>
            </Popover>
          </div>
        </div>
        {isDailyActivity && (
          <div className="mt-6 grid gap-3 border-t border-slate-200 pt-5 sm:grid-cols-3">
            <div className="rounded-xl bg-white/80 p-4">
              <div className="text-sm text-slate-500">Data dalam daftar</div>
              <div className="mt-1 text-2xl font-bold text-slate-800">
                {data.length}
                <span className="ml-1 text-sm font-normal text-slate-500">
                  debitur
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-white/80 p-4">
              <div className="text-sm text-slate-500">Menunggu proses</div>
              <div className="mt-1 text-2xl font-bold text-orange-600">
                {pendingCount}
                <span className="ml-1 text-sm font-normal text-slate-500">
                  debitur
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-white/80 p-4">
              <div className="text-sm text-slate-500">Sedang diproses</div>
              <div className="mt-1 text-2xl font-bold text-blue-700">
                {processingCount}
                <span className="ml-1 text-sm font-normal text-slate-500">
                  debitur
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-white/80 p-4 sm:col-span-3">
              <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                <span className="font-medium text-slate-700">
                  Kapasitas daftar harian
                </span>
                <span className="text-slate-500">
                  {data.length} / {pageSize}
                </span>
              </div>
              <Progress
                percent={
                  pageSize > 0
                    ? Math.min(Math.round((data.length / pageSize) * 100), 100)
                    : 0
                }
                showInfo={false}
                strokeColor={data.length >= pageSize ? "#f59e0b" : "#2563eb"}
              />
            </div>
          </div>
        )}
      </Card>

      <Card
        className="min-w-0 rounded-2xl shadow-sm"
        styles={{ body: { padding: 0 } }}
      >
        <Tabs
          activeKey={datastatus ?? "daily-avtivity"}
          className="px-4"
          items={[
            {
              key: "daily-avtivity",
              label: "Aktivitas",
            },
            {
              key: "PROSES",
              label: "On Proses",
            },
            {
              key: "AKTIF",
              label: "Aktif",
            },
          ]}
          onChange={(e: string) => {
            setDataStatus(e === "daily-avtivity" ? null : e);
            setCurrentPage(1);
          }}
        />
        <div className="min-w-0 space-y-4 px-3 pb-5 sm:px-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="m-0 text-lg font-semibold text-slate-800">
                {isDailyActivity
                  ? "Daftar aktivitas hari ini"
                  : statusLabel[datastatus || ""] || "Daftar debitur"}
              </h2>
              <p className="mb-0 mt-1 text-sm text-slate-500">
                {filteredData.length} data
                {searchText ? " ditemukan" : " tersedia"}
              </p>
            </div>
            <Input
              allowClear
              prefix={<SearchOutlined className="text-slate-400" />}
              placeholder="Cari nama, nomor pensiun, atau kecamatan"
              value={searchText}
              onChange={(event) => {
                setSearchText(event.target.value);
                setCurrentPage(1);
              }}
              className="sm:max-w-sm"
            />
          </div>

          <Spin spinning={loading}>
            {pageData.length ? (
              <div className="grid min-w-0 items-start gap-3 md:grid-cols-2">
                {pageData.map((record, index) => (
                  <Card
                    key={record.id}
                    hoverable
                    className="h-full min-w-0 rounded-xl border border-slate-300 shadow-sm transition-all hover:border-blue-300 hover:shadow-md"
                    styles={{ body: { padding: 12 } }}
                  >
                    <div className="flex min-w-0 items-start justify-between gap-2 sm:gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar
                          size={40}
                          className="shrink-0 bg-blue-100 font-semibold text-blue-700"
                        >
                          {record.Debitur.fullname
                            .trim()
                            .slice(0, 1)
                            .toUpperCase()}
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center">
                            <span className="truncate font-semibold text-slate-800">
                              {record.Debitur.fullname}
                            </span>
                            <Button
                              type="text"
                              size="small"
                              aria-label="Salin nama debitur"
                              icon={<CopyOutlined />}
                              className="shrink-0 text-slate-400 hover:text-blue-600"
                              onClick={() =>
                                void copyCardText(
                                  record.Debitur.fullname,
                                  "Nama",
                                )
                              }
                            />
                          </div>
                          <div className="flex items-center text-xs text-slate-500 sm:text-sm">
                            <span className="break-all">
                              No. Pensiun: {record.debiturNopen}
                            </span>
                            <Button
                              type="text"
                              size="small"
                              aria-label="Salin nomor pensiun"
                              icon={<CopyOutlined />}
                              className="shrink-0 text-slate-400 hover:text-blue-600"
                              onClick={() =>
                                void copyCardText(record.debiturNopen, "Nopen")
                              }
                            />
                          </div>
                        </div>
                      </div>
                      <Tag
                        color={statusColor[record.ots_status] || "default"}
                        className="m-0 max-w-[42%] shrink-0 whitespace-normal rounded-full px-2 py-1 text-center leading-tight sm:max-w-none sm:px-3"
                      >
                        {statusLabel[record.ots_status] || record.ots_status}
                      </Tag>
                    </div>

                    <div className="my-3 grid grid-cols-2 gap-2 sm:my-4 sm:gap-3">
                      <div className="min-w-0 rounded-lg bg-emerald-50 p-2 sm:p-3">
                        <div className="mb-1 text-xs text-emerald-700">
                          <DollarCircleOutlined className="mr-1" />
                          Gaji pensiun
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="break-words font-semibold text-slate-800">
                            {IDRFormat(record.Debitur.salary)}
                          </span>
                          <Button
                            type="text"
                            size="small"
                            aria-label="Salin gaji pensiun"
                            icon={<CopyOutlined />}
                            className="shrink-0 text-slate-400 hover:text-blue-600"
                            onClick={() =>
                              void copyCardText(
                                IDRFormat(record.Debitur.salary),
                                "Gaji",
                              )
                            }
                          />
                        </div>
                      </div>
                      <div className="min-w-0 rounded-lg bg-amber-50 p-2 sm:p-3">
                        <div className="mb-1 text-xs text-amber-700">
                          <CalendarOutlined className="mr-1" />
                          Tanggal Lunas
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-slate-800">
                            {record.Debitur.end_date
                              ? moment(record.Debitur.end_date).format(
                                  "DD/MM/YYYY",
                                )
                              : "-"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500">
                      <span>
                        <ClockCircleOutlined className="mr-1" />
                        Ditarik {moment(record.get_date).format("DD/MM/YYYY")}
                      </span>
                      <span>
                        <ClockCircleOutlined className="mr-1 text-rose-500" />
                        Reset {moment(record.reset_date).format("DD/MM/YYYY")}
                      </span>
                      <span className="ml-auto">#{index + 1}</span>
                    </div>

                    <Collapse
                      ghost
                      size="small"
                      className="mt-2"
                      items={[
                        {
                          key: "details",
                          label: (
                            <span className="font-medium text-blue-700">
                              <InfoCircleOutlined className="mr-2" />
                              Detail debitur
                            </span>
                          ),
                          children: renderExpandedDetails(record),
                        },
                      ]}
                    />

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                      <Button
                        icon={<CalculatorOutlined />}
                        onClick={() => setOpenSimulasi({ record, open: true })}
                      ></Button>
                      {isDailyActivity && (
                        <>
                          {record.ots_status === "PENDING" && (
                            <>
                              <Popover
                                title="Konfirmasi proses data ini?"
                                trigger="click"
                                placement="topRight"
                                content={
                                  <div className="flex justify-end">
                                    <Button
                                      size="small"
                                      type="primary"
                                      onClick={() =>
                                        handleUpdate(record.id, "PROSES")
                                      }
                                    >
                                      Ya, proses
                                    </Button>
                                  </div>
                                }
                              >
                                <Button
                                  type="primary"
                                  icon={<CheckCircleOutlined />}
                                ></Button>
                              </Popover>
                            </>
                          )}
                        </>
                      )}
                      {record.ots_status === "PROSES" && datastatus && (
                        <>
                          <Popover
                            title="Konfirmasi perpanjangan waktu reset?"
                            trigger="click"
                            placement="topRight"
                            content={
                              <div className="flex justify-end">
                                <Button
                                  size="small"
                                  type="primary"
                                  onClick={() =>
                                    handleUpdate(record.id, "PROSES")
                                  }
                                >
                                  Ya, Perpanjang
                                </Button>
                              </div>
                            }
                          >
                            <Button
                              type="primary"
                              icon={<HistoryOutlined />}
                            ></Button>
                          </Popover>
                        </>
                      )}
                      <Button
                        icon={<PrinterOutlined />}
                        onClick={() =>
                          printFormSimulasi(currentUser, {
                            fullname: record.Debitur.fullname,
                            nopen: record.debiturNopen,
                            birthdate: record.Debitur.birthdate,
                            salary: record.Debitur.salary,
                          })
                        }
                      >
                        Form
                      </Button>
                      <Popover
                        title="Konfirmasi hapus data ini?"
                        trigger="click"
                        placement="topRight"
                        content={
                          <div className="flex justify-end">
                            <Button
                              size="small"
                              danger
                              onClick={() => handleUpdate(record.id, "HAPUS")}
                            >
                              Ya, hapus
                            </Button>
                          </div>
                        }
                      >
                        <Button
                          danger
                          icon={<DeleteOutlined />}
                          className="ml-auto"
                          hidden={["AKTIF", "INREVIEW", "LUNAS"].includes(
                            record.ots_status,
                          )}
                        ></Button>
                      </Popover>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <Empty
                className="py-12"
                description={
                  searchText
                    ? "Tidak ada data yang cocok dengan pencarian."
                    : "Belum ada data pada kategori ini."
                }
              />
            )}
          </Spin>
          {filteredData.length > cardPageSize && (
            <div className="flex justify-center pt-2">
              <Pagination
                current={currentPage}
                pageSize={cardPageSize}
                total={filteredData.length}
                onChange={setCurrentPage}
                showSizeChanger={false}
                showTotal={(total, range) =>
                  `${range[0]}-${range[1]} dari ${total} debitur`
                }
              />
            </div>
          )}
        </div>
      </Card>
      <GetNewData
        open={openGetData}
        setOpen={(b: boolean) => setOpenGetData(b)}
        getData={getData}
        hook={modal}
        payOffices={payOffices}
      />
      {openSimulasi.record && (
        <SimulasiAutomation
          open={openSimulasi.open}
          setOpen={(b: any) => setOpenSimulasi(b)}
          record={openSimulasi.record}
          appData={app}
          key={openSimulasi.record.id}
        />
      )}
    </div>
  );
}

const GetNewData = ({
  open,
  setOpen,
  getData,
  hook,
  payOffices,
}: {
  open: boolean;
  setOpen: Function;
  getData: Function;
  hook: HookAPI;
  payOffices: IPayOffice[];
}) => {
  const [data, setdata] = useState({
    province: "",
    city: "",
    district: "",
    ward: "",
    payOfficeId: "",
    ages: "",
    paid: "",
  });
  const [loading, setLoading] = useState(false);
  const [ageError, setAgeError] = useState<string | null>(null);
  const [loadingOptions, setLoadingOptions] = useState<LocationField | null>(
    null,
  );
  const [locationOptions, setLocationOptions] =
    useState<LocationOptions>(emptyLocationOptions);
  const [locationError, setLocationError] = useState<string | null>(null);

  const loadLocationOptions = useCallback(
    async (
      field: LocationField,
      filters: Partial<Record<LocationField, string>>,
    ) => {
      setLoadingOptions(field);
      setLocationError(null);
      try {
        const params = new URLSearchParams({ locations: field });
        Object.entries(filters).forEach(([key, value]) => {
          if (value?.trim()) params.set(key, value.trim());
        });

        const response = await fetch(
          `/api/ots_setup/data?${params.toString()}`,
        );
        const result: { locations?: string[]; msg?: string } =
          await response.json();
        if (!response.ok) {
          throw new Error(result.msg || "Gagal memuat saran wilayah.");
        }

        setLocationOptions((prev) => ({
          ...prev,
          [field]: result.locations || [],
        }));
      } catch (error) {
        setLocationError(
          error instanceof Error
            ? error.message
            : "Gagal memuat saran wilayah.",
        );
      } finally {
        setLoadingOptions(null);
      }
    },
    [],
  );

  const updateLocation = (field: LocationField, value: string) => {
    setdata((prev) => {
      if (field === "province") {
        return { ...prev, province: value, city: "", district: "", ward: "" };
      }
      if (field === "city") {
        return { ...prev, city: value, district: "", ward: "" };
      }
      if (field === "district") {
        return { ...prev, district: value, ward: "" };
      }
      return { ...prev, ward: value };
    });

    setLocationOptions((prev) => {
      if (field === "province") {
        return { ...prev, city: [], district: [], ward: [] };
      }
      if (field === "city") {
        return { ...prev, district: [], ward: [] };
      }
      if (field === "district") {
        return { ...prev, ward: [] };
      }
      return prev;
    });
  };

  const handleOK = async () => {
    const ages = data.ages.trim();
    const ageValues = ages.split("-").map(Number);
    if (
      ages &&
      (!/^\d+(?:-\d+)?$/.test(ages) ||
        (ageValues.length === 2 && ageValues[0] > ageValues[1]))
    ) {
      setAgeError(
        "Isi usia dengan satu angka atau rentang, contoh: 80 atau 70-80.",
      );
      return;
    }

    setAgeError(null);
    setLoading(true);

    const res = await fetch(`/api/ots_setup/data`, {
      method: "POST",
      body: JSON.stringify({
        province: data.province.trim(),
        city: data.city.trim(),
        district: data.district.trim(),
        ward: data.ward.trim(),
        ...(data.payOfficeId && { payOfficeId: data.payOfficeId }),
        ...(ages && { ages }),
        ...(data.paid && { paid: data.paid }),
      }),
    });
    const json = await res.json();
    if (json.status === 200) {
      hook.success({ content: json.msg });
      closeModal();
      await getData();
    } else {
      hook.error({ content: json.msg });
    }
    setLoading(false);
  };

  const closeModal = () => {
    setOpen(false);
    setdata({
      province: "",
      city: "",
      district: "",
      ward: "",
      payOfficeId: "",
      ages: "",
      paid: "",
    });
    setAgeError(null);
    setLocationOptions(emptyLocationOptions);
    setLocationError(null);
  };

  return (
    <Modal
      title={
        <div className="flex items-center gap-3 py-1">
          <div className="flex size-11 items-center justify-center rounded-xl bg-blue-100 text-xl text-blue-700">
            <EnvironmentOutlined />
          </div>
          <div>
            <div className="text-lg font-semibold text-slate-800">
              Tambah Data OTS
            </div>
            <div className="text-xs font-normal text-slate-500">
              Tentukan wilayah untuk mencari debitur
            </div>
          </div>
        </div>
      }
      open={open}
      onCancel={closeModal}
      onOk={handleOK}
      okText="Tambah Data"
      cancelText="Batal"
      okButtonProps={{ icon: <PlusCircleOutlined /> }}
      confirmLoading={loading}
      centered
      width={640}
      destroyOnHidden
    >
      <div className="space-y-4 pt-3">
        <Alert
          showIcon
          type="info"
          message="Pilih saran wilayah atau ketik secara manual"
          description="Saran akan mengikuti wilayah yang dipilih sebelumnya. Kolom boleh dikosongkan untuk pencarian yang lebih luas."
        />
        {locationError && (
          <Alert
            showIcon
            type="warning"
            message="Saran wilayah belum tersedia"
            description={`${locationError} Anda tetap dapat mengisi kolom secara manual.`}
          />
        )}
        {loadingOptions && (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Spin size="small" />
            Memuat saran wilayah...
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="ots-ages"
              className="text-sm font-medium text-slate-700"
            >
              Range Usia (opsional)
            </label>
            <Input
              id="ots-ages"
              value={data.ages}
              onChange={(event) => {
                setdata((prev) => ({ ...prev, ages: event.target.value }));
                setAgeError(null);
              }}
              inputMode="numeric"
              placeholder="Contoh: 80 atau 70-80"
              status={ageError ? "error" : undefined}
            />
            {ageError && <p className="text-xs text-red-600">{ageError}</p>}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="ots-paid"
              className="text-sm font-medium text-slate-700"
            >
              Tahun Lunas (opsional)
            </label>
            <Input
              id="ots-paid"
              value={data.paid}
              onChange={(event) => {
                setdata((prev) => ({ ...prev, paid: event.target.value }));
              }}
              inputMode="numeric"
              placeholder="Contoh: 2026"
              status={undefined}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="ots-pay-office"
              className="text-sm font-medium text-slate-700"
            >
              Kantor Bayar
            </label>
            <Select
              id="ots-pay-office"
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Pilih Kantor Bayar (opsional)"
              value={data.payOfficeId || undefined}
              options={payOffices.map((office) => ({
                value: office.id,
                label: office.code
                  ? `${office.name} (${office.code})`
                  : office.name,
              }))}
              onChange={(payOfficeId) =>
                setdata((prev) => ({
                  ...prev,
                  payOfficeId: payOfficeId || "",
                }))
              }
              className="w-full"
            />
          </div>
          {(
            [
              ["province", "Provinsi", "Pilih atau ketik provinsi"],
              ["city", "Kota/Kabupaten", "Pilih atau ketik kota/kabupaten"],
              ["district", "Kecamatan", "Pilih atau ketik kecamatan"],
              ["ward", "Kelurahan", "Pilih atau ketik kelurahan"],
            ] as const
          ).map(([field, label, placeholder]) => (
            <div key={field} className="space-y-1.5">
              <label
                htmlFor={`ots-location-${field}`}
                className="text-sm font-medium text-slate-700"
              >
                {label}
              </label>
              <AutoComplete
                value={data[field]}
                options={locationOptions[field].map((value) => ({
                  value,
                  label: value,
                }))}
                onChange={(value) => updateLocation(field, value)}
                onFocus={() => {
                  if (
                    field === "province" &&
                    locationOptions.province.length === 0
                  ) {
                    void loadLocationOptions("province", {});
                  }
                }}
                onSelect={(value) => {
                  if (field === "province") {
                    void loadLocationOptions("city", { province: value });
                  } else if (field === "city") {
                    void loadLocationOptions("district", {
                      province: data.province,
                      city: value,
                    });
                  } else if (field === "district") {
                    void loadLocationOptions("ward", {
                      province: data.province,
                      city: data.city,
                      district: value,
                    });
                  }
                }}
                onBlur={() => {
                  if (field === "province" && data.province.trim()) {
                    void loadLocationOptions("city", {
                      province: data.province,
                    });
                  } else if (field === "city" && data.city.trim()) {
                    void loadLocationOptions("district", {
                      province: data.province,
                      city: data.city,
                    });
                  } else if (field === "district" && data.district.trim()) {
                    void loadLocationOptions("ward", {
                      province: data.province,
                      city: data.city,
                      district: data.district,
                    });
                  }
                }}
                filterOption={(inputValue, option) =>
                  String(option?.value || "")
                    .toLocaleLowerCase()
                    .includes(inputValue.toLocaleLowerCase())
                }
                suffixIcon={<DownOutlined className="text-slate-400" />}
                allowClear
                className="w-full"
                id={`ots-location-${field}`}
                placeholder={placeholder}
              />
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
};
