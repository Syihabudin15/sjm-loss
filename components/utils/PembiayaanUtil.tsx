import moment from "moment";
import { PV } from "@formulajs/formulajs";
import { EMarginType } from "../../generated/prisma/client";
import { IDapem, IOutputDapemDetail } from "@/libs/IInterfaces";

export const IDRFormat = (number: number) => {
  const temp = new Intl.NumberFormat("de-DE", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
    style: "decimal",
    currency: "IDR",
  }).format(number);
  return temp;
};

export const IDRToNumber = (str: string) => {
  return parseInt(str.replace(/\D/g, ""));
};

export function GetFullAge(startDate: Date, endDate: Date) {
  const momentBirthdate = moment(startDate);
  const dateNow = moment(endDate);

  const durasi = moment.duration(dateNow.diff(momentBirthdate));

  const year = durasi.years();
  const month = durasi.months();
  const day = durasi.days();

  return { year, month, day };
}

export function GetMaxTenor(
  max_usia: number,
  usia_tahun: number,
  usia_bulan: number,
) {
  const tmp = max_usia - usia_tahun;
  const max_tenor = usia_tahun <= max_usia ? tmp * 12 - (usia_bulan + 1) : 0;
  return max_tenor;
}

export function GetMaxPlafond(
  mg_bunga: number,
  tenor: number,
  max_angsuran: number,
) {
  const maxPlafond =
    Number(PV(mg_bunga / 100 / 12, tenor, max_angsuran, 0, 0)) * -1;
  return maxPlafond;
}

export const GetAngsuran = (
  plafond: number,
  tenor: number,
  bunga: number,
  type: EMarginType,
  rounded: number,
  ned?: number,
  round?: boolean,
) => {
  if (type === "FLAT") {
    const pokok = plafond / tenor;
    const margin = (plafond * (bunga / 100)) / 12;
    const angs = pokok + margin;
    const angsuran = round
      ? angs
        ? Math.round(angs / rounded) * rounded
        : 0
      : angs
        ? Math.ceil(angs / rounded) * rounded
        : 0;
    return {
      pokok,
      margin,
      ned: ned || 0,
      angsuran: angsuran + (ned || 0),
    };
  } else if (type === "ANUITAS") {
    const r = bunga / 12 / 100;

    const angs =
      (plafond * (r * Math.pow(1 + r, tenor))) / (Math.pow(1 + r, tenor) - 1);
    const pokok = plafond / tenor;
    const margin = angs - pokok;
    const angsuran = round
      ? angs
        ? Math.round(angs / rounded) * rounded
        : 0
      : angs
        ? Math.ceil(angs / rounded) * rounded
        : 0;
    return {
      angsuran: angsuran + (ned || 0),
      pokok,
      ned: ned || 0,
      margin,
    };
  } else {
    return {
      pokok: 0,
      margin: 0,
      ned: ned || 0,
      angsuran: 0,
    };
  }
};

export const GetDapem = (data: IDapem) => {
  const adm = data.plafond * ((data.c_adm_sumdan + data.c_adm) / 100);
  const provisi =
    data.plafond * ((data.c_provisi_sumdan + data.c_fee_bpp) / 100);
  const asuransi = data.plafond * (data.c_insurance / 100);
  const angs = GetAngsuran(
    data.plafond,
    data.tenor,
    data.c_margin + data.c_margin_sumdan,
    data.margin_type || "ANUITAS",
    data.rounded,
    data.c_ned,
  ).angsuran;
  const blok = data.c_blokir * angs;
  const biaya =
    adm +
    asuransi +
    data.c_gov +
    data.c_account_sumdan +
    data.c_stamp +
    data.c_mutasi +
    data.c_flagging +
    data.c_infomation +
    provisi;

  const lastbiaya = biaya + blok + data.c_takeover;
  const tb = data.plafond - lastbiaya;
  return { biaya, blok, lastbiaya, tb };
};

type IDapemCalculationInput = Pick<
  IDapem,
  | "plafond"
  | "tenor"
  | "c_margin_sumdan"
  | "c_margin"
  | "margin_type"
  | "rounded"
  | "c_ned"
  | "c_adm_sumdan"
  | "c_provisi_sumdan"
  | "c_insurance"
  | "c_adm"
  | "c_provisi"
  | "c_account_sumdan"
  | "c_gov"
  | "c_infomation"
  | "c_stamp"
  | "c_mutasi"
  | "c_fee_bpp"
  | "c_flagging"
  | "fee_banpot"
  | "c_takeover"
  | "c_blokir"
  | "c_fee_ao"
  | "c_fee_kup"
  | "c_fee_coord"
  | "c_fee_fronting"
  | "c_fee_central"
  | "c_fee_app"
  | "c_fee_salary"
  | "c_fee_bpp"
  | "c_inj_ass"
  | "c_multiple_bpp"
  | "c_fee_coord_plafond"
  | "c_ned_ao"
  | "c_ned_kup"
  | "c_ned_coord"
  | "min_plafond_fee"
>;

export const GetDetailDapem = (
  dapem: IDapemCalculationInput,
): IOutputDapemDetail => {
  const angsuran = ValidateAngsuran(dapem);
  const angsuran_sumdan = ValidateAngsuran(dapem, true);
  const adm_sumdan = dapem.plafond * (dapem.c_adm_sumdan / 100);
  const adm = dapem.plafond * (dapem.c_adm / 100);
  const provisi_sumdan = dapem.plafond * (dapem.c_provisi_sumdan / 100);
  const asuransi = dapem.plafond * (dapem.c_insurance / 100) + dapem.c_inj_ass;
  const fee_ao = dapem.plafond * (dapem.c_fee_ao / 100);
  const fee_kup = dapem.plafond * (dapem.c_fee_kup / 100);
  const fee_coord = dapem.plafond * (dapem.c_fee_coord / 100);
  const fee_fronting = dapem.plafond * (dapem.c_fee_fronting / 100);
  const fee_central = dapem.plafond * (dapem.c_fee_central / 100);
  const fee_app = dapem.plafond * (dapem.c_fee_app / 100);
  const fee_salary = dapem.plafond * (dapem.c_fee_salary / 100);
  const multiple_bpp = dapem.c_fee_bpp
    ? dapem.c_fee_bpp * (dapem.c_multiple_bpp / 100)
    : 0;

  const plafondFee =
    dapem.plafond >= dapem.min_plafond_fee ? dapem.c_fee_coord_plafond : 0;
  const provisi =
    fee_ao +
    fee_kup +
    fee_coord +
    fee_fronting +
    fee_central +
    fee_app +
    fee_salary +
    dapem.c_fee_bpp +
    multiple_bpp +
    plafondFee;

  const lainlain =
    dapem.c_infomation + dapem.c_stamp + dapem.c_mutasi + provisi;
  const biaya =
    adm +
    +adm_sumdan +
    provisi_sumdan +
    dapem.c_account_sumdan +
    asuransi +
    dapem.c_gov +
    lainlain;
  const biayakop = adm + dapem.c_gov + asuransi + lainlain;
  const angs = dapem.rounded
    ? Math.ceil(angsuran / dapem.rounded) * dapem.rounded
    : Math.round(angsuran);
  const feebanpot = angs * (dapem.fee_banpot / 100);
  const ned =
    dapem.c_ned + dapem.c_ned_ao + dapem.c_ned_kup + dapem.c_ned_coord;
  const angsurantotal = angs + ned + feebanpot;
  const angsurantotalround = dapem.rounded
    ? Math.ceil(angsurantotal / dapem.rounded) * dapem.rounded
    : angsurantotal;
  const angsuransumdanround = dapem.rounded
    ? Math.ceil(angsuran_sumdan / dapem.rounded) * dapem.rounded
    : angsuran_sumdan;

  return {
    detail: {
      adm,
      adm_sumdan,
      asuransi,
      provisi_sumdan,
      provisi,
      angsuran: angs,
      angsuran_sumdan: angsuransumdanround,
      fee_banpot: feebanpot,
      angsuranasli: angsuran,
      angsuranrounded: angsurantotalround,
    },
    angsuran: angsurantotal,
    administrasi: adm + adm_sumdan,
    provisi: provisi_sumdan,
    asuransi,
    by_sumdan: adm_sumdan + provisi_sumdan + dapem.c_account_sumdan,
    lainlain,
    biaya,
    biayakop,
    tk: dapem.plafond - biaya,
    tb:
      dapem.plafond -
      (biaya + dapem.c_takeover + dapem.c_blokir * angsurantotal),
  };
};

const ValidateAngsuran = (dapem: IDapemCalculationInput, sumdan?: boolean) => {
  if (dapem.margin_type === "ANUITAS") return AngsuranAnuitas(dapem, sumdan);
  if (dapem.margin_type === "FLAT") return AngsuranFlat(dapem, sumdan);
  return AngsuranAnuitas(dapem);
};

const AngsuranAnuitas = (dapem: IDapemCalculationInput, sumdan?: boolean) => {
  const rate = sumdan
    ? dapem.c_margin_sumdan
    : dapem.c_margin + dapem.c_margin_sumdan;
  const r = rate / 12 / 100;

  const angs =
    (dapem.plafond * (r * Math.pow(1 + r, dapem.tenor))) /
    (Math.pow(1 + r, dapem.tenor) - 1);
  // const rounded = sumdan ? dapem.rounded_sumdan : dapem.rounded;
  // return Math.ceil(angs / rounded) * rounded;
  return angs;
};

const AngsuranFlat = (dapem: IDapemCalculationInput, sumdan?: boolean) => {
  const pokok = dapem.plafond / dapem.tenor;
  const r = sumdan
    ? dapem.c_margin_sumdan
    : dapem.c_margin + dapem.c_margin_sumdan;
  const margin = (dapem.plafond * (r / 100)) / 12;
  const angs = pokok + margin;
  return angs;
};

export const GetSisaPokokMargin = (data: IDapem) => {
  const periode = data.Angsurans.find((d) =>
    moment(d.date_pay).isSame(moment().toDate(), "month"),
  );
  const prev = data.Angsurans.filter(
    (d) =>
      moment(d.date_pay).isBefore(moment().toDate(), "month") &&
      d.date_paid === null,
  );
  return {
    principal: periode
      ? periode.date_paid
        ? periode.remaining
        : periode.remaining + periode.principal
      : data.plafond,
    count: periode
      ? periode.date_paid
        ? periode.counter
        : periode.counter + 1
      : data.tenor,
    prevcount: periode
      ? periode.date_paid
        ? prev.length
        : prev.length + 1
      : 0,
    prevvalueprincipal: periode
      ? periode.date_paid
        ? prev.reduce((acc, curr) => acc + curr.principal, 0)
        : prev.reduce((acc, curr) => acc + curr.principal, 0) +
          periode.principal
      : 0,
    prevvalueall: periode
      ? periode.date_paid
        ? prev.reduce((acc, curr) => acc + curr.principal + curr.margin, 0)
        : prev.reduce((acc, curr) => acc + curr.principal + curr.margin, 0) +
          periode.margin +
          periode.principal
      : 0,
    install: periode ? periode.principal + periode.margin : 0,
  };
};

export function GetRoman(number: number): string {
  const romawi = [
    "I",
    "II",
    "III",
    "IV",
    "V",
    "VI",
    "VII",
    "VIII",
    "IX",
    "X",
    "XI",
    "XII",
  ];
  return romawi[number - 1] || "";
}

export function serializeForApi<T>(data: T): T {
  return JSON.parse(
    JSON.stringify(data, (_, v) => (typeof v === "bigint" ? v.toString() : v)),
  );
}

export const getInitialDapemDetail = (): IOutputDapemDetail => ({
  detail: {
    adm_sumdan: 0,
    provisi_sumdan: 0,
    asuransi: 0,
    adm: 0,
    provisi: 0,
    angsuran: 0,
    angsuran_sumdan: 0,
    fee_banpot: 0,
    angsuranasli: 0,
    angsuranrounded: 0,
  },
  angsuran: 0,
  provisi: 0,
  administrasi: 0,
  asuransi: 0,
  by_sumdan: 0,
  biaya: 0,
  lainlain: 0,
  biayakop: 0,
  tk: 0,
  tb: 0,
});
