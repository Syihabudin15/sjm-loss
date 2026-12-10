import assert from "node:assert/strict";
import test from "node:test";
import { GetDetailDapem } from "../components/utils/PembiayaanUtil";

const calculationInput: Parameters<typeof GetDetailDapem>[0] = {
  plafond: 100000000,
  tenor: 24,
  c_margin_sumdan: 0,
  c_margin: 10,
  margin_type: "ANUITAS",
  rounded: 1,
  c_ned: 0,
  c_adm_sumdan: 0,
  c_provisi_sumdan: 0,
  c_insurance: 0,
  c_adm: 0,
  c_provisi: 0,
  c_account_sumdan: 0,
  c_gov: 0,
  c_infomation: 0,
  c_stamp: 0,
  c_mutasi: 0,
  c_fee_bpp: 0,
  c_flagging: 0,
  fee_banpot: 0,
  c_takeover: 0,
  c_blokir: 0,
  c_fee_ao: 0,
  c_fee_kup: 0,
  c_fee_coord: 0,
  c_fee_fronting: 0,
  c_fee_central: 0,
  c_fee_app: 0,
  c_fee_salary: 0,
  c_inj_ass: 0,
  c_multiple_bpp: 0,
  c_fee_coord_plafond: 0,
  c_ned_ao: 0,
  c_ned_kup: 0,
  c_ned_coord: 0,
  min_plafond_fee: 0,
};

test("includes coordinator plafond fee in provision and total costs", () => {
  const withoutFee = GetDetailDapem(calculationInput);
  const fee = 300000;
  const withFee = GetDetailDapem({
    ...calculationInput,
    c_fee_coord_plafond: fee,
  });

  assert.equal(withFee.lainlain - withoutFee.lainlain, fee);
  assert.equal(withFee.biaya - withoutFee.biaya, fee);
  assert.equal(withFee.tk - withoutFee.tk, -fee);
  assert.equal(withFee.tb - withoutFee.tb, -fee);
});
