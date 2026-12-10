import {
  GetDetailDapem,
  GetFullAge,
  GetMaxPlafond,
  GetMaxTenor,
} from "@/components/utils/PembiayaanUtil";
import type {
  JenisPembiayaan,
  ProdukPembiayaan,
  Sumdan,
} from "@/generated/prisma/client";

type SimulationProduct = Pick<
  ProdukPembiayaan,
  | "id"
  | "name"
  | "min_age"
  | "max_age"
  | "max_tenor"
  | "max_paid"
  | "max_plafond"
  | "c_margin"
  | "c_margin_sumdan"
  | "margin_type"
  | "c_insurance"
  | "c_adm"
  | "c_adm_sumdan"
  | "c_provisi"
  | "c_account"
  | "c_gov"
  | "c_information"
  | "c_inj_ass"
  | "c_fee_ao"
  | "c_fee_kup"
  | "c_fee_coord"
  | "c_fee_fronting"
  | "c_fee_central"
  | "c_fee_app"
  | "c_fee_salary"
  | "c_fee_banpot"
  | "c_fee_coord_plafond"
  | "max_bpp"
  | "multiple_bpp"
  | "min_plafond_fee"
  | "c_ned"
  | "c_ned_ao"
  | "c_ned_kup"
  | "c_ned_coord"
  | "def_mutasi"
>;

type SimulationSumdan = Pick<
  Sumdan,
  | "id"
  | "name"
  | "code"
  | "dsr"
  | "rounded"
  | "c_ned"
  | "c_adm_sumdan"
  | "c_provisi_sumdan"
  | "c_adm"
  | "c_provisi"
  | "c_account_sumdan"
  | "c_gov"
  | "c_information"
  | "c_stamps"
  | "c_flagging"
  | "fee_banpot"
> & {
  ProdukPembiayaans: SimulationProduct[];
};

type SimulationJenis = Pick<
  JenisPembiayaan,
  "id" | "name" | "c_blokir" | "c_mutasi"
>;

export function calculateOtsSimulation({
  birthdate,
  simulationDate,
  salary,
  sumdan,
  jenis,
  configuredProduct,
  takeoverAmount = 0,
  remainingSalary = 0,
  feeBpp = 0,
}: {
  birthdate: Date;
  simulationDate: Date;
  salary: number;
  sumdan: SimulationSumdan | null | undefined;
  jenis: SimulationJenis | null | undefined;
  configuredProduct: SimulationProduct | null;
  takeoverAmount?: number;
  remainingSalary?: number;
  feeBpp?: number;
}) {
  const age = GetFullAge(birthdate, simulationDate);
  const eligibleProducts = (sumdan?.ProdukPembiayaans || []).filter(
    (product) => age.year >= product.min_age && age.year < product.max_age,
  );
  const product =
    configuredProduct &&
    eligibleProducts.some((item) => item.id === configuredProduct.id)
      ? configuredProduct
      : (eligibleProducts[0] ?? null);
  const maxTenor = Math.max(
    0,
    Math.min(
      product?.max_tenor || 0,
      GetMaxTenor(product?.max_paid || 0, age.year, age.month),
    ),
  );
  const minSalary = remainingSalary
    ? ((remainingSalary +
        product.c_ned +
        product.c_ned_ao +
        product.c_ned_kup +
        product.c_ned_coord) /
        salary) *
      100
    : ((100000 +
        product.c_ned +
        product.c_ned_ao +
        product.c_ned_kup +
        product.c_ned_coord) /
        salary) *
      100;
  const dsrFinal =
    sumdan && sumdan.dsr < 100 - minSalary ? sumdan.dsr : 100 - minSalary;
  const maxInstallment = Math.max(0, salary * (dsrFinal / 100));
  const plafond = Math.max(
    0,
    Math.min(
      product?.max_plafond || 0,
      maxTenor > 0
        ? Math.trunc(
            GetMaxPlafond(
              (product?.c_margin || 0) + (product?.c_margin_sumdan || 0),
              maxTenor,
              maxInstallment,
            ),
          )
        : 0,
    ),
  );
  const calculation =
    product?.id && jenis?.id && sumdan && maxTenor >= 1
      ? GetDetailDapem({
          plafond,
          tenor: maxTenor,
          c_margin: product.c_margin,
          c_margin_sumdan: product.c_margin_sumdan,
          margin_type: product.margin_type,
          rounded: sumdan.rounded,
          c_ned: product.c_ned,
          c_adm_sumdan: product.c_adm_sumdan,
          c_provisi_sumdan: product.c_provisi,
          c_insurance: product.c_insurance,
          c_adm: product.c_adm,
          c_provisi: 0,
          c_account_sumdan: product.c_account,
          c_gov: product.c_gov,
          c_infomation: product.c_information,
          c_stamp: 0,
          c_mutasi: product.def_mutasi ? product.def_mutasi : jenis.c_mutasi,
          c_fee_bpp: feeBpp,
          c_flagging: 0,
          fee_banpot: product.c_fee_banpot,
          c_takeover: takeoverAmount,
          c_blokir: jenis.c_blokir,
          c_fee_ao: product.c_fee_ao,
          c_fee_kup: product.c_fee_kup,
          c_fee_coord: product.c_fee_coord,
          c_fee_fronting: product.c_fee_fronting,
          c_fee_central: product.c_fee_central,
          c_fee_app: product.c_fee_app,
          c_fee_salary: product.c_fee_salary,
          c_inj_ass: product.c_inj_ass,
          c_fee_coord_plafond: product.c_fee_coord_plafond,
          c_multiple_bpp: product.multiple_bpp,
          c_ned_ao: product.c_ned_ao,
          c_ned_kup: product.c_ned_kup,
          c_ned_coord: product.c_ned_coord,
          min_plafond_fee: product.min_plafond_fee,
        })
      : null;

  return {
    age,
    eligibleProducts,
    product,
    maxTenor,
    maxInstallment,
    plafond,
    calculation,
  };
}
