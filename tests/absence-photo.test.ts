import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import {
  buildAbsenceWatermarkSvg,
  createWatermarkedAbsencePhoto,
} from "../libs/AbsencePhoto";

test("watermarked absence photo preserves the full address on the image", async () => {
  const address = `${"Jalan Melati Kecamatan Sukamaju Kota Contoh ".repeat(12)}AlamatTerakhir`;
  const details = {
    fullname: "Nama Pengguna",
    type: "IN" as const,
    time: "3 Desember 2026 08.00.00",
    address,
    coordinates: "-6.200000, 106.816666",
  };
  const watermark = buildAbsenceWatermarkSvg({
    ...details,
    width: 640,
    height: 480,
  });
  const source = await sharp({
    create: {
      width: 640,
      height: 480,
      channels: 3,
      background: { r: 24, g: 90, b: 70 },
    },
  })
    .jpeg()
    .toBuffer();

  const output = await createWatermarkedAbsencePhoto(source, details);
  const metadata = await sharp(output).metadata();

  assert.ok(watermark.svg.includes("Jalan Melati"));
  assert.ok(watermark.svg.includes("AlamatTerakhir"));
  assert.equal(metadata.format, "jpeg");
  assert.equal(metadata.width, 640);
  assert.ok((metadata.height ?? 0) > 480);
});

test("visit watermark is labeled as a visit", () => {
  const watermark = buildAbsenceWatermarkSvg({
    width: 640,
    height: 480,
    fullname: "Nama Pengguna",
    type: "VISIT",
    time: "3 Desember 2026 08.00.00",
    address: "Alamat Kunjungan",
    coordinates: "-6.200000, 106.816666",
  });

  assert.ok(watermark.svg.includes("SJM • KUNJUNGAN"));
});
