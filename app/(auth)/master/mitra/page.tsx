"use client";

import { FormInput } from "@/components";
import {
  IDRFormat,
  IDRToNumber,
  serializeForApi,
} from "@/components/utils/PembiayaanUtil";
import { IActionTable, IPageProps, ISumdan } from "@/libs/IInterfaces";
import { useAccess } from "@/libs/Permission";
import {
  BankOutlined,
  CalendarOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
  DollarCircleOutlined,
  EditOutlined,
  EnvironmentOutlined,
  FileProtectOutlined,
  FileTextOutlined,
  PhoneOutlined,
  PlusCircleFilled,
  SaveOutlined,
} from "@ant-design/icons";
import type {
  ProdukPembiayaan,
  Sumdan,
} from "../../../../generated/prisma/client";
import {
  App,
  Button,
  Card,
  Divider,
  Input,
  Modal,
  Table,
  TableProps,
  Tabs,
  Typography,
} from "antd";
import { HookAPI } from "antd/es/modal/useModal";
import moment from "moment";
import { useEffect, useState } from "react";
const { Paragraph } = Typography;

export default function Page() {
  const [upsert, setUpsert] = useState<IActionTable<ISumdan>>({
    upsert: false,
    delete: false,
    proses: false,
    selected: undefined,
  });
  const [pageProps, setPageProps] = useState<IPageProps<ISumdan>>({
    page: 1,
    limit: 25,
    total: 0,
    data: [],
    search: "",
  });
  const [loading, setLoading] = useState(false);
  const { modal } = App.useApp();
  const { hasAccess } = useAccess(
    window ? window.location.pathname : "/master/mitra",
  );

  const getData = async () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: pageProps.page.toString(),
      limit: pageProps.limit.toString(),
      ...(pageProps.search && { search: pageProps.search }),
      includeproduct: "true",
    });
    const res = await fetch(`/api/sumdan?${params.toString()}`);
    const json = await res.json();
    setPageProps((prev) => ({
      ...prev,
      data: serializeForApi(json.data),
      total: json.total,
    }));
    setLoading(false);
  };

  useEffect(() => {
    const timeout = setTimeout(async () => {
      await getData();
    }, 200);
    return () => clearTimeout(timeout);
  }, [pageProps.page, pageProps.limit, pageProps.search]);

  const columns: TableProps<ISumdan>["columns"] = [
    {
      title: "ID",
      dataIndex: "id",
      key: "id",
      render(value, record, index) {
        return (
          <>
            <div>{(pageProps.page - 1) * pageProps.limit + index + 1}</div>
            <div className="opacity-70">{record.id}</div>
          </>
        );
      },
    },
    {
      title: "Nama Mitra",
      dataIndex: "name",
      key: "name",
      sorter: (a, b) => a.name.localeCompare(b.name),
      render(value, record, index) {
        return (
          <div>
            <p>{record.name}</p>
            <p className="">@{record.code}</p>
          </div>
        );
      },
    },
    {
      title: "Kontak",
      dataIndex: "code",
      key: "code",
      width: 200,
      render(value, record, index) {
        return (
          <div>
            <div className=" ">
              <p>
                <EnvironmentOutlined /> {record.address}
              </p>
              <p>
                <PhoneOutlined /> {record.phone}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      title: "Kriteria",
      dataIndex: "rt",
      key: "rt",
      render(value, record, index) {
        return (
          <div>
            <div className=" text-blue-400">
              <p>Rounded : {IDRFormat(record.rounded)}</p>
              <p>DSR : {record.dsr}%</p>
              <p>TBO : {record.tbo} Bulan</p>
              <p>Limit : {IDRFormat(Number(record.limit))}</p>
            </div>
          </div>
        );
      },
    },
    {
      title: "Keterangan",
      dataIndex: "desc",
      key: "desc",
      render(value, record, index) {
        return (
          <Paragraph
            ellipsis={{
              rows: 3,
              expandable: "collapsible",
            }}
            style={{ fontSize: 11, width: 150 }}
          >
            {record.description}
          </Paragraph>
        );
      },
    },
    {
      title: "Kerjasama",
      dataIndex: "kerjasama",
      key: "kerjasama",
      render(value, record, index) {
        return (
          <div>
            <div>
              <FileProtectOutlined /> {record.contract_no}
            </div>
            <div>
              <FileProtectOutlined /> {record.contract_no2}
            </div>
            <div>
              <CalendarOutlined />{" "}
              {moment(record.contract_date).format("DD/MM/YYYY")}
            </div>
          </div>
        );
      },
    },
    {
      title: "Aksi",
      key: "action",
      width: 100,
      render: (_, record) => (
        <div className="flex gap-2">
          {hasAccess("update") && (
            <Button
              icon={<EditOutlined />}
              onClick={() =>
                setUpsert({ ...upsert, upsert: true, selected: record })
              }
              size="small"
              type="primary"
            ></Button>
          )}
          {hasAccess("delete") && (
            <Button
              icon={<DeleteOutlined />}
              onClick={() =>
                setUpsert({ ...upsert, delete: true, selected: record })
              }
              size="small"
              type="primary"
              danger
            ></Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <Card
      title={
        <div className="flex gap-2 font-bold text-xl">
          <BankOutlined /> Mitra Pembiayaan
        </div>
      }
      styles={{ body: { padding: 5 } }}
    >
      <div className="flex justify-between my-1">
        {hasAccess("write") && (
          <Button
            size="small"
            type="primary"
            icon={<PlusCircleFilled />}
            onClick={() =>
              setUpsert({ ...upsert, upsert: true, selected: undefined })
            }
          >
            Add New
          </Button>
        )}
        <Input.Search
          size="small"
          style={{ width: 170 }}
          placeholder="Cari nama..."
          onChange={(e) =>
            setPageProps({ ...pageProps, search: e.target.value })
          }
        />
      </div>

      <Table
        columns={columns}
        dataSource={pageProps.data}
        size="small"
        loading={loading}
        rowKey={"id"}
        bordered
        scroll={{ x: "max-content", y: "55vh" }}
        pagination={{
          current: pageProps.page,
          pageSize: pageProps.limit,
          total: pageProps.total,
          onChange: (page, pageSize) => {
            setPageProps((prev) => ({
              ...prev,
              page,
              limit: pageSize,
            }));
          },
          pageSizeOptions: [25, 50, 100, 500, 1000],
          showSizeChanger: true,
        }}
        expandable={{
          expandedRowRender: (record) => {
            return (
              <div className="ms-15">
                <TableProduk
                  records={record}
                  getData={getData}
                  modal={modal}
                  hasAccess={hasAccess}
                />
              </div>
            );
          },
        }}
      />
      <UpsertSumdan
        open={upsert.upsert}
        record={upsert.selected}
        setOpen={(v: boolean) => setUpsert({ ...upsert, upsert: v })}
        getData={getData}
        modal={modal}
        key={upsert.selected ? "upsert" + upsert.selected.id : "create"}
      />
      <DeleteSumdan
        open={upsert.delete}
        setOpen={(v: boolean) => setUpsert({ ...upsert, delete: v })}
        getData={getData}
        record={upsert.selected}
        key={upsert.selected ? "delete" + upsert.selected.id : "delete"}
        modal={modal}
      />
    </Card>
  );
}

function UpsertSumdan({
  record,
  open,
  setOpen,
  getData,
  modal,
}: {
  record?: ISumdan;
  open: boolean;
  setOpen: Function;
  getData?: Function;
  modal: HookAPI;
}) {
  const [data, setData] = useState(record ? record : defaultSumdan);
  const [loading, setLoading] = useState(false);
  // const [currentStep, setCurrentStep] = useState(0);

  const handleSave = async () => {
    setLoading(true);
    const { ProdukPembiayaans, ...saved } = data;

    await fetch("/api/sumdan", {
      method: record ? "PUT" : "POST",
      body: JSON.stringify(
        serializeForApi({
          ...saved,
          limit: Number(saved.limit),
          // file: JSON.stringify(data.file),
        }),
      ),
    })
      .then((res) => res.json())
      .then(async (res) => {
        console.log(res);
        if (res.status === 201 || res.status === 200) {
          modal.success({
            title: "BERHASIL",
            content: `Data berhasil ${record ? "di Update" : "ditambahkan"}!`,
          });
          setOpen(false);
          getData && (await getData());
        } else {
          modal.error({
            title: "ERROR",
            content: res.msg,
          });
        }
      })
      .catch((err) => {
        console.log(err);
        modal.error({
          title: "ERROR",
          content: "Internal Server Error",
        });
      });
    setLoading(false);
  };

  return (
    <Modal
      title={
        <div className="flex items-center gap-3 py-1">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <BankOutlined className="text-lg" />
          </div>
          <div>
            <div className="text-base font-semibold text-slate-800">
              {record ? "Perbarui Mitra" : "Tambah Mitra"}
              {record && <span className="font-normal"> - {record.name}</span>}
            </div>
            <div className="text-xs font-normal text-slate-500">
              Kelola profil, biaya, dan dokumen mitra pembiayaan
            </div>
          </div>
        </div>
      }
      open={open}
      onCancel={() => setOpen(false)}
      footer={[]}
      loading={loading}
      width={1200}
      style={{ top: 10 }}
      destroyOnHidden
    >
      <Tabs
        defaultActiveKey="data-sumdan"
        items={[
          {
            key: "data-sumdan",
            label: (
              <>
                <FileTextOutlined /> Data Mitra
              </>
            ),
            children: (
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1 flex flex-col gap-1">
                  <div className="hidden">
                    <FormInput
                      data={{
                        label: "ID",
                        mode: "horizontal",
                        type: "text",
                        value: data.id,
                        onChange: (e: string) => setData({ ...data, id: e }),
                      }}
                    />
                  </div>
                  <FormInput
                    data={{
                      label: "Nama Mitra",
                      mode: "horizontal",
                      required: true,
                      type: "text",
                      value: data.name,
                      onChange: (e: string) => setData({ ...data, name: e }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Kode Mitra",
                      mode: "horizontal",
                      required: true,
                      type: "text",
                      value: data.code,
                      onChange: (e: string) => setData({ ...data, code: e }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "No Telepon",
                      mode: "horizontal",
                      required: true,
                      type: "text",
                      value: data.phone,
                      onChange: (e: string) => setData({ ...data, phone: e }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Email",
                      mode: "horizontal",
                      required: true,
                      type: "text",
                      value: data.email,
                      onChange: (e: string) => setData({ ...data, email: e }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Alamat",
                      mode: "horizontal",
                      required: true,
                      type: "textarea",
                      value: data.address,
                      onChange: (e: string) => setData({ ...data, address: e }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Keterangan",
                      mode: "horizontal",
                      required: true,
                      type: "textarea",
                      value: data.description,
                      onChange: (e: string) =>
                        setData({ ...data, description: e }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Logo Mitra",
                      mode: "horizontal",
                      type: "upload",
                      accept: "image/png,image/jpg,image/jpeg",
                      value: data.logo,
                      onChange: (e: string) => setData({ ...data, logo: e }),
                    }}
                  />
                </div>
                <div className="flex-1 flex flex-col gap-1">
                  <FormInput
                    data={{
                      label: "No PKS Mitra",
                      mode: "horizontal",
                      required: true,
                      type: "text",
                      value: data.contract_no,
                      onChange: (e: string) =>
                        setData({ ...data, contract_no: e }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "No PKS Koperasi",
                      mode: "horizontal",
                      required: true,
                      type: "text",
                      value: data.contract_no2,
                      onChange: (e: string) =>
                        setData({ ...data, contract_no2: e }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Tanggal PKS",
                      mode: "horizontal",
                      required: true,
                      type: "date",
                      value: moment(data.contract_date).format("YYYY-MM-DD"),
                      onChange: (e: string) =>
                        setData({ ...data, contract_date: new Date(e) }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "No SK",
                      mode: "horizontal",
                      required: true,
                      type: "text",
                      value: data.sk_no,
                      onChange: (e: string) => setData({ ...data, sk_no: e }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Tanggal SK",
                      mode: "horizontal",
                      required: true,
                      type: "date",
                      value: moment(data.sk_date).format("YYYY-MM-DD"),
                      onChange: (e: string) =>
                        setData({ ...data, sk_date: new Date(e) }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Dokumen SK Akad",
                      mode: "horizontal",
                      type: "upload",
                      accept: ".pdf,.doc,.docx",
                      value: data.sk_akad || undefined,
                      onChange: (e: string | undefined) =>
                        setData({ ...data, sk_akad: e || "" }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "PIC",
                      mode: "horizontal",
                      required: true,
                      type: "text",
                      value: data.pic,
                      onChange: (e: string) => setData({ ...data, pic: e }),
                    }}
                  />
                </div>
              </div>
            ),
          },
          {
            key: "dokumen",
            label: (
              <>
                <CloudUploadOutlined /> Dokumen
              </>
            ),
            children: (
              <div className="space-y-5 py-2">
                <div className="rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 to-indigo-50 p-5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-blue-600 shadow-sm">
                      <FileProtectOutlined className="text-lg" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-800">
                        Dokumen pendukung mitra
                      </h3>
                      <p className="mt-1 text-sm text-slate-600">
                        Unggah form pengajuan dan contoh form yang telah diisi.
                        File akan tersimpan pada profil mitra ini.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Card
                    size="small"
                    className="h-full rounded-xl border-slate-200 shadow-sm"
                  >
                    <div className="mb-4 flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                        <FileTextOutlined className="text-lg" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-800">
                          Form Pengajuan
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          Form kosong untuk digunakan saat pengajuan
                        </p>
                      </div>
                    </div>
                    <FormInput
                      data={{
                        label: "File form",
                        mode: "vertical",
                        type: "upload",
                        accept: ".pdf,.doc,.docx,.xls,.xlsx",
                        value: data.form || undefined,
                        onChange: (e: string | undefined) =>
                          setData({ ...data, form: e || null }),
                      }}
                    />
                    {data.form ? (
                      <a
                        className="mt-3 inline-flex text-sm font-medium text-blue-600 hover:text-blue-700"
                        href={data.form}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Lihat file form
                      </a>
                    ) : (
                      <p className="mt-3 text-xs text-slate-400">
                        Belum ada file form yang diunggah
                      </p>
                    )}
                  </Card>

                  <Card
                    size="small"
                    className="h-full rounded-xl border-slate-200 shadow-sm"
                  >
                    <div className="mb-4 flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                        <FileTextOutlined className="text-lg" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-800">
                          Contoh Form
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          Contoh form yang sudah terisi sebagai panduan
                        </p>
                      </div>
                    </div>
                    <FormInput
                      data={{
                        label: "File contoh form",
                        mode: "vertical",
                        type: "upload",
                        accept: ".pdf,.doc,.docx,.xls,.xlsx",
                        value: data.form_example || undefined,
                        onChange: (e: string | undefined) =>
                          setData({ ...data, form_example: e || null }),
                      }}
                    />
                    {data.form_example ? (
                      <a
                        className="mt-3 inline-flex text-sm font-medium text-blue-600 hover:text-blue-700"
                        href={data.form_example}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Lihat contoh form
                      </a>
                    ) : (
                      <p className="mt-3 text-xs text-slate-400">
                        Belum ada contoh form yang diunggah
                      </p>
                    )}
                  </Card>
                </div>
                <p className="text-xs text-slate-500">
                  Format yang didukung: PDF, Word, dan Excel.
                </p>
              </div>
            ),
          },
          {
            key: "biaya",
            label: (
              <>
                <DollarCircleOutlined /> Biaya Biaya
              </>
            ),
            children: (
              <div className="flex flex-wrap gap-4">
                <div className="flex-1 flex flex-col gap-1">
                  <Divider style={{ margin: 5 }}>Pembiayaan Mitra</Divider>
                  <FormInput
                    data={{
                      label: "Admin %",
                      mode: "horizontal",
                      type: "number",
                      value: data.c_adm_sumdan,
                      onChange: (e: string) =>
                        setData({ ...data, c_adm_sumdan: parseFloat(e) }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Buka Rekening",
                      mode: "horizontal",
                      type: "text",
                      value: IDRFormat(data.c_account_sumdan || 0),
                      onChange: (e: string) =>
                        setData({ ...data, c_account_sumdan: IDRToNumber(e) }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Provisi %",
                      mode: "horizontal",
                      type: "number",
                      value: data.c_provisi_sumdan,
                      onChange: (e: string) =>
                        setData({
                          ...data,
                          c_provisi_sumdan: parseFloat(e || "0"),
                        }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "DSR/DBR %",
                      mode: "horizontal",
                      type: "number",
                      value: data.dsr,
                      onChange: (e: string) =>
                        setData({ ...data, dsr: parseFloat(e) }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Limit Pembiayaan",
                      mode: "horizontal",
                      type: "text",
                      value: IDRFormat(Number(data.limit) || 0),
                      onChange: (e: string) =>
                        setData({
                          ...data,
                          limit: BigInt(IDRToNumber(e || "0")),
                        }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Suku Bunga %",
                      mode: "horizontal",
                      type: "number",
                      value: data.c_margin,
                      onChange: (e: string) =>
                        setData({ ...data, c_margin: parseFloat(e) }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "TBO Berkas",
                      mode: "horizontal",
                      type: "number",
                      value: data.tbo,
                      onChange: (e: string) =>
                        setData({ ...data, tbo: parseInt(e) }),
                    }}
                  />
                </div>
                <div className="flex-1 flex flex-col gap-1">
                  <Divider style={{ margin: 5 }}>Pembiayaan Koperasi</Divider>
                  <FormInput
                    data={{
                      label: "Admin Koperasi %",
                      mode: "horizontal",
                      type: "number",
                      value: data.c_adm,
                      onChange: (e: string) =>
                        setData({ ...data, c_adm: parseFloat(e) }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Provisi",
                      mode: "horizontal",
                      type: "number",
                      value: IDRFormat(data.c_provisi),
                      onChange: (e: string) =>
                        setData({ ...data, c_provisi: IDRToNumber(e) }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Tatalaksana",
                      mode: "horizontal",
                      type: "text",
                      value: IDRFormat(data.c_gov),
                      onChange: (e: string) =>
                        setData({ ...data, c_gov: IDRToNumber(e) }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Tambahan Asuransi",
                      mode: "horizontal",
                      type: "text",
                      value: IDRFormat(data.c_flagging),
                      onChange: (e: string) =>
                        setData({ ...data, c_flagging: IDRToNumber(e) }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Sistem Informasi",
                      mode: "horizontal",
                      type: "text",
                      value: IDRFormat(data.c_information),
                      onChange: (e: string) =>
                        setData({ ...data, c_information: IDRToNumber(e) }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Materai",
                      mode: "horizontal",
                      type: "text",
                      value: IDRFormat(data.c_stamps),
                      onChange: (e: any) =>
                        setData({ ...data, c_stamps: IDRToNumber(e) }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Maks Tatalaksana",
                      mode: "horizontal",
                      type: "text",
                      value: IDRFormat(data.max_bpp),
                      onChange: (e: string) =>
                        setData({ ...data, max_bpp: IDRToNumber(e || "0") }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Fee Banpot %",
                      mode: "horizontal",
                      type: "number",
                      value: data.fee_banpot,
                      onChange: (e: any) =>
                        setData({ ...data, fee_banpot: parseFloat(e) }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "NED",
                      mode: "horizontal",
                      type: "text",
                      value: IDRFormat(data.c_ned),
                      onChange: (e: string) =>
                        setData({ ...data, c_ned: IDRToNumber(e || "0") }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Pembulatan",
                      mode: "horizontal",
                      type: "text",
                      value: IDRFormat(data.rounded || 0),
                      onChange: (e: string) =>
                        setData({ ...data, rounded: IDRToNumber(e || "0") }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Izinkan SJM Notify",
                      mode: "horizontal",
                      type: "select",
                      value: data.allow_bot,
                      options: [
                        { label: "Ya, Izinkan SJM Notify", value: true },
                        { label: "Tidak, Izinkan SJM Notify", value: false },
                      ],
                      onChange: (e: boolean) =>
                        setData({ ...data, allow_bot: e }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "ID Grup Notifikasi",
                      mode: "horizontal",
                      hidden: !data.allow_bot,
                      type: "text",
                      value: data.group_id,
                      onChange: (e: string | null) =>
                        setData({ ...data, group_id: e || null }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Mitra Fronting",
                      mode: "horizontal",
                      type: "select",
                      value: data.fronting,
                      options: [
                        { label: "Ya", value: true },
                        { label: "Tidak", value: false },
                      ],
                      onChange: (e: boolean) =>
                        setData({ ...data, fronting: e }),
                    }}
                  />
                  <FormInput
                    data={{
                      label: "Status",
                      mode: "horizontal",
                      type: "select",
                      value: data.status,
                      options: [
                        { label: "Aktif", value: true },
                        { label: "Nonaktif", value: false },
                      ],
                      onChange: (e: boolean) => setData({ ...data, status: e }),
                    }}
                  />
                </div>
              </div>
            ),
          },
          // {
          //   key: "berkas",
          //   label: (
          //     <>
          //       <FolderOutlined /> Berkas berkas
          //     </>
          //   ),
          //   children: (
          //     <div className="flex flex-col gap-2">
          //       {/* {ParseStrToFiles(data.file) &&
          //         ParseStrToFiles(data.file)?.map((f, i) => (
          //           <div key={f.url}>
          //             <UpsertFiles
          //               record={f}
          //               setRecord={(val: IFiles) => {
          //                 const curr = ParseStrToFiles(data.file) || [];
          //                 setData((prev) => ({
          //                   ...prev,
          //                   file: JSON.stringify(
          //                     curr.map((c, ind) => ({
          //                       // ...c,
          //                       ...(i === ind ? { ...val } : { ...c }),
          //                     })),
          //                   ),
          //                 }));
          //               }}
          //             />
          //           </div>
          //         ))} */}
          //       {/* <div className="mt-2 flex justify-end">
          //         <Button
          //           icon={<PlusCircleOutlined />}
          //           type="primary"
          //           size="small"
          //           onClick={() =>
          //             setData((prev) => {
          //               const curr = ParseStrToFiles(prev.file) || [];
          //               curr?.push({ name: "", url: "" });
          //               return { ...prev, file: JSON.stringify(curr) };
          //             })
          //           }
          //         >
          //           Tambah berkas
          //         </Button>
          //       </div> */}
          //     </div>
          //   ),
          // },
        ]}
      />
      <div className="flex justify-end gap-4 mt-4">
        <Button onClick={() => setOpen(false)}>Batal</Button>
        <Button
          icon={<SaveOutlined />}
          type="primary"
          onClick={() => handleSave()}
        >
          Simpan Mitra
        </Button>
      </div>
    </Modal>
  );
}

export function DeleteSumdan({
  record,
  open,
  setOpen,
  getData,
  modal,
}: {
  record?: ISumdan;
  open: boolean;
  setOpen: Function;
  getData?: Function;
  modal: HookAPI;
}) {
  const [loading, setLoading] = useState(false);
  const handleDelete = async () => {
    setLoading(true);
    await fetch(`/api/sumdan?id=${record?.id}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
    })
      .then(async (res) => {
        const data = await res.json();
        if (res.ok) {
          modal.success({
            title: "SUCCESS",
            content: data.msg,
          });
          setOpen(false);
          getData && getData();
        } else {
          modal.error({
            title: "ERROR",
            content: data.msg,
          });
        }
      })
      .catch((err) => {
        console.log(err);
        modal.error({
          title: "ERROR",
          content: "Internal Server Error",
        });
      });
    setLoading(false);
  };
  return (
    <Modal
      loading={loading}
      footer={[]}
      open={open}
      onCancel={() => setOpen(false)}
      width={400}
      style={{ top: 20 }}
      title={"Delete Sumber Dana " + record?.name}
      destroyOnHidden
    >
      <p>Are you sure you want to delete this sumber dana?</p>
      <div className="flex justify-end gap-4">
        <Button onClick={() => setOpen(false)}>Cancel</Button>
        <Button danger onClick={handleDelete} loading={loading}>
          Delete
        </Button>
      </div>
    </Modal>
  );
}

function TableProduk({
  records,
  getData,
  modal,
  hasAccess,
}: {
  records: ISumdan;
  getData: Function;
  modal: HookAPI;
  hasAccess: Function;
}) {
  const [upsert, setUpsert] = useState<IActionTable<ProdukPembiayaan>>({
    upsert: false,
    delete: false,
    proses: false,
    selected: undefined,
  });

  const columns: TableProps<ProdukPembiayaan>["columns"] = [
    {
      title: "Produk",
      dataIndex: "name",
      key: "name",
      sorter: (a, b) => a.name.localeCompare(b.name),
      render(value, record, index) {
        return (
          <div>
            <div>{record.name}</div>
            <div className="opacity-70">{record.id}</div>
          </div>
        );
      },
    },
    {
      title: "Kriteria",
      dataIndex: "kriteria",
      key: "kriteria",
      render(value, record, index) {
        return (
          <div className="">
            <p>
              Usia : {record.min_age} - {record.max_age}
            </p>
            <p>Lunas : {record.max_paid}</p>
          </div>
        );
      },
    },
    {
      title: "Pembiayaan",
      dataIndex: "kriteria",
      key: "kriteria",
      render(value, record, index) {
        return (
          <div className="text-blue-400">
            <p>Tenor : {record.max_tenor} Bulan</p>
            <p>Plafond : {IDRFormat(record.max_plafond)}</p>
          </div>
        );
      },
    },
    {
      title: "Biaya - Biaya",
      dataIndex: "biaya",
      key: "biaya",
      render(value, record, index) {
        return (
          <div className="text-blue-400">
            <div>Janis Margin : {record.margin_type}</div>
            <div>
              Margin : {record.c_margin}%+{record.c_margin_sumdan} (
              {record.c_margin + record.c_margin_sumdan}
              %)
            </div>
            <div>Asuransi : {record.c_insurance}%</div>
          </div>
        );
      },
    },
    {
      title: "Updated",
      dataIndex: "updated_at",
      key: "updated_at",
      render: (date) => (
        <div className="text-xs">{moment(date).format("DD-MM-YYYY")}</div>
      ),
    },
    {
      title: "Aksi",
      key: "action",
      width: 100,
      render: (_, record) => (
        <div className="flex gap-2">
          {hasAccess("update") && (
            <Button
              icon={<EditOutlined />}
              onClick={() =>
                setUpsert({ ...upsert, upsert: true, selected: record })
              }
              size="small"
              type="primary"
            ></Button>
          )}
          {hasAccess("delete") && (
            <Button
              icon={<DeleteOutlined />}
              onClick={() =>
                setUpsert({ ...upsert, delete: true, selected: record })
              }
              size="small"
              type="primary"
              danger
            ></Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      {hasAccess("write") && (
        <Button
          icon={<PlusCircleFilled />}
          size="small"
          type="primary"
          onClick={() =>
            setUpsert({ ...upsert, upsert: true, selected: undefined })
          }
        >
          Add Produk
        </Button>
      )}
      <Table
        columns={columns}
        dataSource={records.ProdukPembiayaans}
        rowKey={"id"}
        pagination={false}
        size="small"
        bordered
      />
      <UpsertProduk
        open={upsert.upsert}
        record={upsert.selected}
        setOpen={(v: boolean) => setUpsert({ ...upsert, upsert: v })}
        getData={getData}
        modal={modal}
        sumdan={records}
        key={upsert.selected ? "upsert" + upsert.selected.id : "createproduk"}
      />
      <DeleteProduk
        open={upsert.delete}
        setOpen={(v: boolean) => setUpsert({ ...upsert, delete: v })}
        getData={getData}
        modal={modal}
        record={upsert.selected}
        key={upsert.selected ? "delete" + upsert.selected.id : "deleteproduk"}
      />
    </div>
  );
}

function UpsertProduk({
  record,
  open,
  setOpen,
  getData,
  modal,
  sumdan,
}: {
  record?: ProdukPembiayaan;
  open: boolean;
  setOpen: Function;
  getData?: Function;
  modal: HookAPI;
  sumdan: Sumdan;
}) {
  const [data, setData] = useState(record ? record : defaultProduk);
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    setLoading(true);
    await fetch("/api/produk", {
      method: record ? "PUT" : "POST",
      body: JSON.stringify({ ...data, sumdanId: sumdan.id }),
    })
      .then((res) => res.json())
      .then(async (res) => {
        console.log(res);
        if (res.status === 201 || res.status === 200) {
          modal.success({
            title: "BERHASIL",
            content: `Data berhasil ${record ? "di Update" : "ditambahkan"}!`,
          });
          setOpen(false);
          getData && getData();
        } else {
          modal.error({
            title: "ERROR",
            content: res.msg,
          });
        }
      })
      .catch((err) => {
        console.log(err);
        modal.error({
          title: "ERROR",
          content: "Internal Server Error",
        });
      });
    setLoading(false);
  };

  return (
    <Modal
      title={`${sumdan.code} | ${
        record ? "Update Produk " + record.name : "Add New Produk"
      }`}
      open={open}
      onCancel={() => setOpen(false)}
      footer={[]}
      loading={loading}
      width={1200}
      style={{ top: 20 }}
      destroyOnHidden
    >
      <Tabs
        defaultActiveKey="produk"
        items={[
          {
            key: "produk",
            label: "Data Produk",
            children: (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                <div className="hidden">
                  <FormInput
                    data={{
                      label: "ID",
                      mode: "horizontal",
                      type: "text",
                      value: data.id,
                      onChange: (e: string) => setData({ ...data, id: e }),
                    }}
                  />
                </div>
                <FormInput
                  data={{
                    label: "Produk Pembiayaan",
                    mode: "horizontal",
                    required: true,
                    type: "text",
                    value: data.name,
                    onChange: (e: string) => setData({ ...data, name: e }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Min Usia",
                    mode: "horizontal",
                    required: true,
                    type: "number",
                    value: data.min_age,
                    onChange: (e: any) =>
                      setData({ ...data, min_age: parseInt(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Maks Usia",
                    mode: "horizontal",
                    required: true,
                    type: "number",
                    value: data.max_age,
                    onChange: (e: any) =>
                      setData({ ...data, max_age: parseInt(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Usia Lunas",
                    mode: "horizontal",
                    required: true,
                    type: "number",
                    value: data.max_paid,
                    onChange: (e: any) =>
                      setData({ ...data, max_paid: parseInt(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Max Tenor",
                    mode: "horizontal",
                    required: true,
                    type: "number",
                    value: data.max_tenor,
                    onChange: (e: any) =>
                      setData({ ...data, max_tenor: parseInt(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Max Plafond",
                    mode: "horizontal",
                    required: true,
                    type: "text",
                    value: IDRFormat(data.max_plafond),
                    onChange: (e: any) =>
                      setData({ ...data, max_plafond: IDRToNumber(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Status",
                    mode: "horizontal",
                    type: "select",
                    value: data.status,
                    options: [
                      { label: "Aktif", value: true },
                      { label: "Nonaktif", value: false },
                    ],
                    onChange: (e: boolean) => setData({ ...data, status: e }),
                  }}
                />
              </div>
            ),
          },
          {
            key: "biaya",
            label: "Margin & Biaya",
            children: (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                <FormInput
                  data={{
                    label: "Margin Mitra",
                    mode: "horizontal",
                    type: "number",
                    required: true,
                    value: data.c_margin_sumdan,
                    onChange: (e: any) =>
                      setData({
                        ...data,
                        c_margin_sumdan: parseFloat(e || "0"),
                      }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Margin",
                    mode: "horizontal",
                    type: "number",
                    required: true,
                    value: data.c_margin,
                    suffix: `${data.c_margin_sumdan + data.c_margin}%`,
                    onChange: (e: any) =>
                      setData({ ...data, c_margin: parseFloat(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Adm Mitra",
                    mode: "horizontal",
                    type: "number",
                    required: true,
                    value: data.c_adm_sumdan,
                    onChange: (e: any) =>
                      setData({ ...data, c_adm_sumdan: parseFloat(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Adm Koperasi",
                    mode: "horizontal",
                    type: "number",
                    required: true,
                    value: data.c_adm,
                    onChange: (e: any) =>
                      setData({ ...data, c_adm: parseFloat(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Provisi Mitra",
                    mode: "horizontal",
                    type: "number",
                    required: true,
                    value: data.c_provisi,
                    suffix: `${data.c_adm_sumdan + data.c_adm + data.c_provisi}%`,
                    onChange: (e: any) =>
                      setData({ ...data, c_provisi: parseFloat(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Asuransi",
                    mode: "horizontal",
                    type: "number",
                    required: true,
                    value: data.c_insurance,
                    onChange: (e: any) =>
                      setData({ ...data, c_insurance: parseFloat(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Buka Rekening",
                    mode: "horizontal",
                    type: "text",
                    value: IDRFormat(data.c_account),
                    onChange: (e: string) =>
                      setData({ ...data, c_account: IDRToNumber(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Tatalaksana",
                    mode: "horizontal",
                    type: "text",
                    value: IDRFormat(data.c_gov),
                    onChange: (e: string) =>
                      setData({ ...data, c_gov: IDRToNumber(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Data Informasi",
                    mode: "horizontal",
                    type: "text",
                    value: IDRFormat(data.c_information),
                    onChange: (e: string) =>
                      setData({
                        ...data,
                        c_information: IDRToNumber(e || "0"),
                      }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Inject Asuransi",
                    mode: "horizontal",
                    type: "text",
                    value: IDRFormat(data.c_inj_ass),
                    onChange: (e: string) =>
                      setData({ ...data, c_inj_ass: IDRToNumber(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Jenis Margin",
                    mode: "horizontal",
                    type: "select",
                    required: true,
                    options: [
                      { label: "FLAT", value: "FLAT" },
                      { label: "ANUITAS", value: "ANUITAS" },
                    ],
                    value: data.margin_type,
                    onChange: (e: typeof data.margin_type) =>
                      setData({ ...data, margin_type: e }),
                  }}
                />
              </div>
            ),
          },
          {
            key: "fee",
            label: "Fee & NED",
            children: (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                <FormInput
                  data={{
                    label: "Fee AO %",
                    mode: "horizontal",
                    type: "number",
                    value: data.c_fee_ao,
                    onChange: (e: string) =>
                      setData({ ...data, c_fee_ao: parseFloat(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Fee KUP %",
                    mode: "horizontal",
                    type: "number",
                    value: data.c_fee_kup,
                    onChange: (e: string) =>
                      setData({ ...data, c_fee_kup: parseFloat(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Fee Koordinator %",
                    mode: "horizontal",
                    type: "number",
                    value: data.c_fee_coord,
                    onChange: (e: string) =>
                      setData({ ...data, c_fee_coord: parseFloat(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Fee Pusat %",
                    mode: "horizontal",
                    type: "number",
                    value: data.c_fee_central,
                    onChange: (e: string) =>
                      setData({ ...data, c_fee_central: parseFloat(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Fee Aplikasi %",
                    mode: "horizontal",
                    type: "number",
                    value: data.c_fee_app,
                    onChange: (e: string) =>
                      setData({ ...data, c_fee_app: parseFloat(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Fee Gaji %",
                    mode: "horizontal",
                    type: "number",
                    value: data.c_fee_salary,
                    onChange: (e: string) =>
                      setData({ ...data, c_fee_salary: parseFloat(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Fee Fronting %",
                    mode: "horizontal",
                    type: "number",
                    value: data.c_fee_fronting,
                    onChange: (e: string) =>
                      setData({
                        ...data,
                        c_fee_fronting: parseFloat(e || "0"),
                      }),
                  }}
                />
                <FormInput
                  data={{
                    label: "NED",
                    mode: "horizontal",
                    type: "text",
                    value: IDRFormat(data.c_ned),
                    onChange: (e: string) =>
                      setData({ ...data, c_ned: IDRToNumber(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "NED AO",
                    mode: "horizontal",
                    type: "text",
                    value: IDRFormat(data.c_ned_ao),
                    onChange: (e: string) =>
                      setData({ ...data, c_ned_ao: IDRToNumber(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "NED KUP",
                    mode: "horizontal",
                    type: "text",
                    value: IDRFormat(data.c_ned_kup),
                    onChange: (e: string) =>
                      setData({ ...data, c_ned_kup: IDRToNumber(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "NED Koordinator",
                    mode: "horizontal",
                    type: "text",
                    value: IDRFormat(data.c_ned_coord),
                    onChange: (e: string) =>
                      setData({ ...data, c_ned_coord: IDRToNumber(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Maks Bpp",
                    mode: "horizontal",
                    type: "text",
                    value: IDRFormat(data.max_bpp),
                    onChange: (e: string) =>
                      setData({ ...data, max_bpp: IDRToNumber(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Kelipatan Bpp",
                    mode: "horizontal",
                    type: "number",
                    value: data.multiple_bpp,
                    onChange: (e: string) =>
                      setData({ ...data, multiple_bpp: parseInt(e || "0") }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Minimal Plafond Fee",
                    mode: "horizontal",
                    type: "text",
                    value: IDRFormat(data.min_plafond_fee),
                    onChange: (e: string) =>
                      setData({
                        ...data,
                        min_plafond_fee: IDRToNumber(e || "0"),
                      }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Fee Koordinator Plafond",
                    mode: "horizontal",
                    type: "text",
                    value: IDRFormat(data.c_fee_coord_plafond),
                    onChange: (e: string) =>
                      setData({
                        ...data,
                        c_fee_coord_plafond: IDRToNumber(e || "0"),
                      }),
                  }}
                />
                <FormInput
                  data={{
                    label: "Fee Banpot %",
                    mode: "horizontal",
                    type: "number",
                    value: data.c_fee_banpot,
                    onChange: (e: string) =>
                      setData({ ...data, c_fee_banpot: parseFloat(e || "0") }),
                  }}
                />
              </div>
            ),
          },
        ]}
      />
      <div className="flex justify-end gap-4 mt-2">
        <Button onClick={() => setOpen(false)}>Cancel</Button>
        <Button
          icon={<SaveOutlined />}
          type="primary"
          onClick={() => handleSave()}
        >
          Save
        </Button>
      </div>
    </Modal>
  );
}

export function DeleteProduk({
  record,
  open,
  setOpen,
  getData,
  modal,
}: {
  record?: ProdukPembiayaan;
  open: boolean;
  setOpen: Function;
  getData?: Function;
  modal: HookAPI;
}) {
  const [loading, setLoading] = useState(false);
  const handleDelete = async () => {
    setLoading(true);
    await fetch(`/api/produk?id=${record?.id}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
    })
      .then(async (res) => {
        const data = await res.json();
        if (res.ok) {
          modal.success({
            title: "SUCCESS",
            content: data.msg,
          });
          setOpen(false);
          getData && (await getData());
        } else {
          modal.error({
            title: "ERROR",
            content: data.msg,
          });
        }
      })
      .catch((err) => {
        console.log(err);
        modal.error({
          title: "ERROR",
          content: "Internal Server Error",
        });
      });
    setLoading(false);
  };
  return (
    <Modal
      loading={loading}
      footer={[]}
      open={open}
      onCancel={() => setOpen(false)}
      width={400}
      style={{ top: 20 }}
      title={"Delete Produk " + record?.name}
      destroyOnHidden
    >
      <p>Are you sure you want to delete this produk?</p>
      <div className="flex justify-end gap-4">
        <Button onClick={() => setOpen(false)}>Cancel</Button>
        <Button danger onClick={handleDelete} loading={loading}>
          Delete
        </Button>
      </div>
    </Modal>
  );
}

const defaultProduk: ProdukPembiayaan = {
  id: "",
  name: "",
  c_margin: 0,
  c_margin_sumdan: 0,
  c_adm: 0,
  c_adm_sumdan: 0,
  c_provisi: 0,
  c_insurance: 0,
  c_inj_ass: 0,
  c_account: 0,
  c_gov: 0,
  c_information: 0,
  min_age: 0,
  max_age: 0,
  max_paid: 0,
  max_tenor: 0,
  max_plafond: 0,
  margin_type: "ANUITAS",
  c_fee_ao: 0,
  c_fee_kup: 0,
  c_fee_coord: 0,
  c_fee_central: 0,
  c_fee_app: 0,
  c_fee_salary: 0,
  c_fee_fronting: 0,
  c_ned: 0,
  c_ned_ao: 0,
  c_ned_kup: 0,
  c_ned_coord: 0,
  c_fee_coord_plafond: 0,
  min_plafond_fee: 0,
  max_bpp: 0,
  multiple_bpp: 0,
  c_fee_banpot: 0,
  def_mutasi: 0,

  status: true,
  created_at: new Date(),
  updated_at: new Date(),
  sumdanId: "",
};

const defaultSumdan: ISumdan = {
  id: "",
  name: "",
  code: "",
  address: null,
  phone: null,
  email: null,
  description: null,
  logo: null,
  tbo: 3,
  c_adm_sumdan: 0,
  c_provisi_sumdan: 0,
  c_account_sumdan: 0,
  rounded: 1000,
  c_adm: 0,
  c_margin: 0,
  c_gov: 0,
  c_stamps: 0,
  c_provisi: 0,
  c_information: 0,
  c_flagging: 0,
  c_ned: 0,
  fee_banpot: 0,
  max_bpp: 0,
  dsr: 0,
  ProdukPembiayaans: [],
  pic: null,
  file: "",
  contract_no: "",
  contract_no2: "",
  contract_date: new Date(),
  sk_no: "",
  sk_date: new Date(),
  sk_akad: "",
  limit: BigInt(0),
  form: null,
  form_example: null,

  fronting: false,
  allow_bot: false,
  group_id: null,
  status: true,
  created_at: new Date(),
  updated_at: new Date(),
};
