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
  tenor,
  plafond: plafondOverride,
  insurancePercent,
  remainingSalary,
}: {
  birthdate: Date;
  simulationDate: Date;
  salary: number;
  sumdan: SimulationSumdan | null | undefined;
  jenis: SimulationJenis | null | undefined;
  configuredProduct: SimulationProduct | null;
  takeoverAmount?: number;
  tenor?: number;
  plafond?: number;
  insurancePercent?: number;
  remainingSalary?: number;
}) {
  const age = GetFullAge(birthdate, simulationDate);
  const eligibleProducts = (sumdan?.ProdukPembiayaans || []).filter(
    (product) => age.year >= product.min_age && age.year < product.max_age,
  );
  const selectedProduct =
    configuredProduct &&
    eligibleProducts.some((item) => item.id === configuredProduct.id)
      ? configuredProduct
      : (eligibleProducts[0] ?? null);
  const product =
    selectedProduct && insurancePercent !== undefined
      ? { ...selectedProduct, c_insurance: insurancePercent }
      : selectedProduct;
  const calculatedMaxTenor = Math.max(
    0,
    Math.min(
      product?.max_tenor || 0,
      GetMaxTenor(product?.max_paid || 0, age.year, age.month),
    ),
  );
  const dsrMaxInstallment = Math.max(
    0,
    ((salary - 150000) * (sumdan?.dsr || 0)) / 100,
  );
  const maxInstallment =
    remainingSalary !== undefined
      ? Math.max(
          0,
          Math.min(dsrMaxInstallment, salary - Math.max(0, remainingSalary)),
        )
      : dsrMaxInstallment;
  const maxTenor =
    tenor !== undefined
      ? Math.max(0, Math.min(calculatedMaxTenor, Math.trunc(tenor)))
      : calculatedMaxTenor;
  const calculatedPlafond = Math.max(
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
  const plafond =
    plafondOverride !== undefined
      ? Math.max(
          0,
          Math.min(product?.max_plafond || 0, Math.trunc(plafondOverride)),
        )
      : calculatedPlafond;
  const calculation =
    product?.id && jenis?.id && sumdan && maxTenor >= 1
      ? GetDetailDapem({
          plafond,
          tenor: maxTenor,
          c_margin: product.c_margin,
          c_margin_sumdan: product.c_margin_sumdan,
          margin_type: product.margin_type,
          rounded: sumdan.rounded,
          c_ned: sumdan.c_ned,
          c_adm_sumdan: sumdan.c_adm_sumdan,
          c_provisi_sumdan: sumdan.c_provisi_sumdan,
          c_insurance: product.c_insurance,
          c_adm: sumdan.c_adm,
          c_provisi: sumdan.c_provisi,
          c_account_sumdan: sumdan.c_account_sumdan,
          c_gov: sumdan.c_gov,
          c_infomation: sumdan.c_information,
          c_stamp: sumdan.c_stamps,
          c_mutasi: jenis.c_mutasi,
          c_fee_bpp: 0,
          c_flagging: sumdan.c_flagging,
          fee_banpot: sumdan.fee_banpot,
          c_takeover: takeoverAmount,
          c_blokir: jenis.c_blokir,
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
