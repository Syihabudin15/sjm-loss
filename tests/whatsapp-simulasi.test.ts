import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { renderSimulationImage } from "../app/api/whatsapp/simulasi/render";
import { calculateOtsSimulation } from "../libs/OtsSimulation";

test("uses the age-eligible product and renders a PNG simulation", async () => {
  const birthdate = new Date("1955-01-01T00:00:00.000Z");
  const simulationDate = new Date("2026-01-01T00:00:00.000Z");
  const sumdan = {
    id: "sumdan-1",
    name: "Sumdan Example",
    code: "SE",
    dsr: 95,
    rounded: 1000,
    c_ned: 10000,
    c_adm_sumdan: 1,
    c_provisi_sumdan: 0.5,
    c_adm: 1,
    c_provisi: 1,
    c_account_sumdan: 100000,
    c_gov: 1000,
    c_information: 2000,
    c_stamps: 3000,
    c_flagging: 0,
    fee_banpot: 1,
    ProdukPembiayaans: [
      {
        id: "eligible",
        name: "Produk Eligible",
        min_age: 40,
        max_age: 75,
        max_tenor: 180,
        max_paid: 75,
        max_plafond: 200000000,
        c_margin: 10,
        c_margin_sumdan: 0,
        margin_type: "ANUITAS" as const,
        c_insurance: 1,
        c_adm: 0,
        c_adm_sumdan: 0,
        c_provisi: 0,
        c_account: 0,
        c_gov: 0,
        c_information: 0,
        c_fee_ao: 0,
        c_fee_kup: 0,
        c_fee_coord: 0,
        c_fee_fronting: 0,
        c_fee_central: 0,
        c_fee_app: 0,
        c_fee_salary: 0,
        c_fee_banpot: 0,
        c_fee_coord_plafond: 0,
        c_inj_ass: 0,
        max_bpp: 0,
        multiple_bpp: 0,
        min_plafond_fee: 0,
        c_ned: 0,
        c_ned_ao: 0,
        c_ned_kup: 0,
        c_ned_coord: 0,
        def_mutasi: 0,
      },
    ],
  };
  const jenis = {
    id: "jenis-1",
    name: "Jenis Example",
    c_blokir: 0,
    c_mutasi: 1000,
  };
  const simulation = calculateOtsSimulation({
    birthdate,
    simulationDate,
    salary: 2500000,
    sumdan,
    jenis,
    configuredProduct: null,
  });
  const withPayoff = calculateOtsSimulation({
    birthdate,
    simulationDate,
    salary: 2500000,
    sumdan,
    jenis,
    configuredProduct: null,
    takeoverAmount: 5000000,
  });
  const withZeroPayoff = calculateOtsSimulation({
    birthdate,
    simulationDate,
    salary: 2500000,
    sumdan,
    jenis,
    configuredProduct: null,
    takeoverAmount: 0,
  });
  const withBpp = calculateOtsSimulation({
    birthdate,
    simulationDate,
    salary: 2500000,
    sumdan,
    jenis,
    configuredProduct: null,
    feeBpp: 125000,
  });
  const withRequestedLimits = calculateOtsSimulation({
    birthdate,
    simulationDate,
    salary: 2500000,
    sumdan,
    jenis,
    configuredProduct: null,
    requestedTenor: 24,
    requestedPlafond: 10000000,
  });
  const aboveMaximumLimits = calculateOtsSimulation({
    birthdate,
    simulationDate,
    salary: 2500000,
    sumdan,
    jenis,
    configuredProduct: null,
    requestedTenor: 999,
    requestedPlafond: 999999999,
  });

  assert.equal(simulation.age.year, 71);
  assert.equal(simulation.product?.id, "eligible");
  assert.equal(simulation.maxTenor, 47);
  assert.equal(simulation.tenor, 47);
  assert.equal(withRequestedLimits.tenor, 24);
  assert.equal(withRequestedLimits.plafond, 10000000);
  assert.equal(aboveMaximumLimits.tenor, simulation.maxTenor);
  assert.equal(aboveMaximumLimits.plafond, simulation.plafond);
  assert.ok(simulation.calculation);
  assert.ok(withPayoff.calculation);
  assert.ok(withZeroPayoff.calculation);
  assert.ok(withBpp.calculation);
  assert.equal(
    simulation.calculation.tb - withPayoff.calculation.tb,
    5000000,
  );
  assert.equal(simulation.calculation.tb, withZeroPayoff.calculation.tb);
  assert.equal(withBpp.calculation.biaya - simulation.calculation.biaya, 125000);
  assert.equal(simulation.calculation.tb - withBpp.calculation.tb, 125000);

  const image = await renderSimulationImage({
    birthdate,
    simulationDate,
    salary: 2500000,
    age: simulation.age,
    sumdan,
    jenis,
    product: simulation.product,
    tenor: simulation.tenor,
    plafond: simulation.plafond,
    calculation: simulation.calculation,
    payOffice: "Kantor Contoh",
    payoffAmount: 5000000,
    fullName: "Nama Contoh",
  });
  const metadata = await sharp(image).metadata();

  assert.equal(metadata.format, "png");
  assert.equal(metadata.width, 1200);
  assert.equal(metadata.height, 1320);
});

test("renders the compact simulation layout as a PNG", async () => {
  const image = await renderSimulationImage({
    birthdate: new Date("1955-01-01T00:00:00.000Z"),
    simulationDate: new Date("2026-01-01T00:00:00.000Z"),
    salary: 2500000,
    age: { year: 71, month: 0, day: 0 },
    sumdan: {
      code: "SE",
      name: "Sumdan Example",
      c_account_sumdan: 100000,
      c_gov: 1000,
      c_information: 2000,
      c_ned: 10000,
      dsr: 95,
    },
    jenis: { name: "Jenis Example", c_mutasi: 1000, c_blokir: 0 },
    product: {
      name: "Produk Example",
      c_account: 0,
      c_gov: 0,
      c_information: 0,
      def_mutasi: 0,
      c_ned: 0,
      c_ned_ao: 0,
      c_ned_kup: 0,
      c_ned_coord: 0,
    },
    tenor: 47,
    plafond: 100000000,
    calculation: {
      detail: {
        adm_sumdan: 0,
        provisi_sumdan: 0,
        asuransi: 0,
        adm: 0,
        provisi: 0,
        angsuran: 0,
        fee_banpot: 0,
        angsuran_sumdan: 0,
        angsuranasli: 0,
        angsuranrounded: 300000,
      },
      angsuran: 300000,
      provisi: 0,
      administrasi: 0,
      asuransi: 0,
      by_sumdan: 0,
      biaya: 0,
      lainlain: 0,
      tk: 100000000,
      tb: 100000000,
      biayakop: 0,
    },
    payOffice: "Kantor Contoh",
    payoffAmount: 0,
    fullName: "Nama Contoh",
  });
  const metadata = await sharp(image).metadata();

  assert.equal(metadata.format, "png");
  assert.equal(metadata.width, 1200);
  assert.equal(metadata.height, 1320);
});
