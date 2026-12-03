import sharp from "sharp";

interface AbsenceWatermark {
  width: number;
  height: number;
  fullname: string;
  type: "IN" | "LEAVE" | "VISIT";
  time: string;
  address: string;
  coordinates: string;
}

const escapeXml = (value: string) =>
  value.replace(/[<>&"']/g, (character) => {
    const entities: Record<string, string> = {
      "<": "&lt;",
      ">": "&gt;",
      "&": "&amp;",
      '"': "&quot;",
      "'": "&apos;",
    };
    return entities[character];
  });

const wrapText = (value: string, maxCharacters: number) => {
  const words = value.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    if (word.length > maxCharacters) {
      if (line) {
        lines.push(line);
        line = "";
      }
      for (let index = 0; index < word.length; index += maxCharacters) {
        lines.push(word.slice(index, index + maxCharacters));
      }
      continue;
    }

    const next = line ? `${line} ${word}` : word;
    if (next.length > maxCharacters) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
};

export const buildAbsenceWatermarkSvg = ({
  width,
  height,
  fullname,
  type,
  time,
  address,
  coordinates,
}: AbsenceWatermark) => {
  const fontSize = Math.max(13, Math.min(20, Math.round(width / 34)));
  const padding = Math.round(fontSize * 0.9);
  const maxCharacters = Math.max(
    16,
    Math.floor((width - padding * 2) / (fontSize * 0.56)),
  );
  const watermarkTitle =
    type === "VISIT"
      ? "SJM • KUNJUNGAN"
      : `SJM • ABSEN ${type === "IN" ? "MASUK" : "KELUAR"}`;
  const lines = [
    ...wrapText(watermarkTitle, maxCharacters),
    ...wrapText(`Nama: ${fullname}`, maxCharacters),
    ...wrapText(`Waktu: ${time} WIB`, maxCharacters),
    ...wrapText(`Alamat: ${address}`, maxCharacters),
    ...wrapText(`Geolocation: ${coordinates}`, maxCharacters),
  ];
  const lineHeight = Math.ceil(fontSize * 1.4);
  const overlayHeight = padding * 2 + lines.length * lineHeight;
  const extraHeight = Math.max(0, overlayHeight - Math.floor(height * 0.4));
  const top = height + extraHeight - overlayHeight;
  const text = lines
    .map(
      (line, index) =>
        `<text x="${padding}" y="${padding + fontSize + index * lineHeight}" fill="${index === 0 ? "#a7f3d0" : "#ffffff"}" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="${index === 0 ? 700 : 500}">${escapeXml(line)}</text>`,
    )
    .join("");

  return {
    top,
    extraHeight,
    svg: `<svg width="${width}" height="${overlayHeight}" viewBox="0 0 ${width} ${overlayHeight}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#061a16" fill-opacity="0.76"/>${text}</svg>`,
  };
};

export const createWatermarkedAbsencePhoto = async (
  photo: Buffer,
  details: Omit<AbsenceWatermark, "width" | "height">,
) => {
  const input = sharp(photo, { limitInputPixels: 16_000_000 }).rotate();
  const metadata = await input.metadata();
  if (metadata.format !== "jpeg" || !metadata.width || !metadata.height) {
    throw new Error("Foto absensi harus berupa JPEG yang valid.");
  }

  const watermark = buildAbsenceWatermarkSvg({
    ...details,
    width: metadata.width,
    height: metadata.height,
  });
  const image = watermark.extraHeight
    ? input.extend({
        bottom: watermark.extraHeight,
        background: "#061a16",
      })
    : input;
  return image
    .composite([
      {
        input: Buffer.from(watermark.svg),
        left: 0,
        top: watermark.top,
      },
    ])
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer();
};
