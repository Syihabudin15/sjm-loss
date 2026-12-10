import { calculateOtsSimulation } from "@/libs/OtsSimulation";
import {
  isSimulationTypeAlias,
  selectSimulationType,
} from "@/libs/SimulationTypeMatcher";
import prisma from "@/libs/Prisma";
import { renderSimulationImage } from "./render";

type SimulationResult =
  | { ok: false; status: number; msg: string }
  | { ok: true; image: Buffer };

export async function createSimulationImage(
  birthdate: Date,
  salary: number,
  plafondSalary: number,
  payOfficeQuery = "",
  payoffAmount?: number,
  sumdanCode = "",
  fullName = "",
  feeBpp = 0,
): Promise<SimulationResult> {
  const takeoverAmount = payoffAmount ?? 0;
  const explicitType = Boolean(
    payOfficeQuery && isSimulationTypeAlias(payOfficeQuery),
  );
  let payOffice: {
    id: string;
    name: string;
    code: string | null;
    mitra: boolean;
  } | null = null;

  if (payOfficeQuery && !explicitType) {
    const matches = await prisma.payOffice.findMany({
      where: {
        status: true,
        OR: [
          { name: { contains: payOfficeQuery } },
          { code: { contains: payOfficeQuery } },
        ],
      },
      select: { id: true, name: true, code: true, mitra: true },
    });
    const normalizedQuery = normalizeOfficeQuery(payOfficeQuery);
    const exactMatches = matches.filter(
      (office) =>
        normalizeOfficeQuery(office.name) === normalizedQuery ||
        normalizeOfficeQuery(office.code || "") === normalizedQuery,
    );
    const candidates = exactMatches.length ? exactMatches : matches;

    if (candidates.length === 0) {
      return {
        ok: false,
        status: 404,
        msg: `Kantor bayar "${payOfficeQuery}" tidak ditemukan atau tidak aktif.`,
      };
    }

    if (candidates.length > 1) {
      return {
        ok: false,
        status: 409,
        msg: `Nama/kode kantor bayar "${payOfficeQuery}" cocok dengan beberapa kantor. Gunakan nama atau kode yang lebih spesifik.`,
      };
    }
    payOffice = candidates[0];
  }

  const selectedSumdanCode =
    sumdanCode.trim() || MappingSumdan(salary, birthdate);
  const selectedSumdan = await prisma.sumdan.findFirst({
    where: {
      status: true,
      code: selectedSumdanCode,
      // OR: [
      //   { code: { contains: sumdanCode } },
      //   { code: { contains: sumdanCode.toUpperCase() } },
      //   { code: { contains: sumdanCode.toLowerCase() } },
      // ],
      fronting: false,
    },
    include: {
      ProdukPembiayaans: {
        where: { status: true },
        orderBy: { name: "asc" },
      },
    },
  });

  if (!selectedSumdan) {
    return {
      ok: false,
      status: 404,
      msg: `Sumdan dengan kode "${selectedSumdanCode}" tidak ditemukan atau tidak aktif.`,
    };
  }
  // const configuredProduct = selectedSumdan.ProdukPembiayaans.find(p => p.min_age > );

  // if (sumdanCode) {
  //   const sumdanMatches = await prisma.sumdan.findFirst({
  //     where: {
  //       status: true,
  //       code: sumdanCode
  //       // OR: [
  //       //   { code: { contains: sumdanCode } },
  //       //   { code: { contains: sumdanCode.toUpperCase() } },
  //       //   { code: { contains: sumdanCode.toLowerCase() } },
  //       // ],
  //       fronting: false,
  //     },
  //     include: {
  //       ProdukPembiayaans: {
  //         where: { status: true },
  //         orderBy: { name: "asc" },
  //       },
  //     },
  //   });

  //   if (!sumdanMatches) {
  //     return {
  //       ok: false,
  //       status: 404,
  //       msg: `Sumdan dengan kode "${sumdanCode}" tidak ditemukan atau tidak aktif.`,
  //     };
  //   }

  //   selectedSumdan = sumdanMatches;
  //   configuredProduct = sumdanMatches.ProdukPembiayaans;
  // } else {
  //   const defaults = await prisma.oTSDefault.findFirst({
  //     orderBy: { id: "asc" },
  //     include: {
  //       ProdukPembiayaan: true,
  //       JenisPembiayaan: true,
  //       Sumdan: {
  //         include: {
  //           ProdukPembiayaans: {
  //             where: { status: true },
  //             orderBy: { name: "asc" },
  //           },
  //         },
  //       },
  //     },
  //   });

  //   if (!defaults) {
  //     return {
  //       ok: false,
  //       status: 404,
  //       msg: "Konfigurasi simulasi OTSDefault belum tersedia.",
  //     };
  //   }

  //   selectedSumdan = defaults.Sumdan;
  //   configuredProduct = defaults.ProdukPembiayaan;
  // }

  const types = await prisma.jenisPembiayaan.findMany({
    where: { status: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      c_blokir: true,
      c_mutasi: true,
      status_mutasi: true,
      status_takeover: true,
    },
  });
  const selectedType = selectSimulationType(types, {
    explicitName: explicitType ? payOfficeQuery : undefined,
    isMitraOffice: payOffice?.mitra || false,
    hasPayOffice: Boolean(payOffice),
    hasPayoff: payoffAmount !== undefined,
  });

  if (!selectedType) {
    return {
      ok: false,
      status: 422,
      msg: `Jenis pembiayaan yang sesuai tidak ditemukan. Periksa master jenis pembiayaan aktif.`,
    };
  }

  const simulationDate = new Date();
  const simulation = calculateOtsSimulation({
    birthdate,
    simulationDate,
    salary: salary,
    sumdan: selectedSumdan,
    jenis: selectedType,
    configuredProduct: null,
    takeoverAmount,
    remainingSalary: plafondSalary,
    feeBpp,
  });

  if (!simulation.product) {
    return {
      ok: false,
      status: 422,
      msg: `Produk sesuai usia ${simulation.age.year} tahun tidak tersedia pada Sumdan ${selectedSumdan.name}.`,
    };
  }

  if (!simulation.calculation) {
    return {
      ok: false,
      status: 422,
      msg: "Simulasi belum dapat dihitung. Periksa jenis pembiayaan dan tenor maksimum produk.",
    };
  }

  const image = await renderSimulationImage({
    birthdate,
    simulationDate,
    salary,
    age: simulation.age,
    sumdan: selectedSumdan,
    jenis: selectedType,
    product: simulation.product,
    maxTenor: simulation.maxTenor,
    plafond: simulation.plafond,
    calculation: simulation.calculation,
    payOffice: payOffice?.name || (explicitType ? payOfficeQuery : ""),
    payoffAmount: takeoverAmount,
    fullName,
  });

  return { ok: true, image };
}

function normalizeOfficeQuery(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function MappingSumdan(salary: number, birthdate: Date): string {
  if (salary < 2500000) {
    const year = new Date().getFullYear() - new Date(birthdate).getFullYear();
    const tenor = 85 - year;
    if (tenor > 10) return "BPR BSY";
    if (tenor > 7) return "BPR ABS";
    if (tenor < 7) return "BPR BBTM";
    return "BPR ABS";
  }
  if (salary >= 2500000 && salary < 3500000) return "BPR HM";
  if (salary >= 3500000) return "BPR BSY";

  return "BPR ABS";
}
