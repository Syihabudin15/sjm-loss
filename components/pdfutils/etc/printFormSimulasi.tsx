"use client";

import { IUser } from "@/libs/IInterfaces";

export interface FormSimulasiApplicant {
  fullname?: string | null;
  nopen?: string | null;
  birthdate?: Date | string | null;
  salary?: number | null;
}

const escapeHtml = (value: string) => {
  const characters: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };

  return value.replace(/[&<>"']/g, (character) => characters[character]);
};

const generateFormSimulasi = (
  user?: Pick<IUser, "fullname" | "phone">,
  applicant?: FormSimulasiApplicant,
) => {
  const birthdate = applicant?.birthdate
    ? new Date(applicant.birthdate).toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "";
  const salary =
    applicant?.salary == null
      ? ""
      : new Intl.NumberFormat("id-ID", {
          style: "currency",
          currency: "IDR",
          maximumFractionDigits: 0,
        }).format(applicant.salary);

  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Form Simulasi Pembiayaan</title>
    <style>
      @page {
        size: A4;
        margin: 10mm;
      }

      :root {
        --red: #d92d20;
        --blue: #155eef;
        --navy: #172b4d;
        --line: #9aa4b2;
        --pale-blue: #eef4ff;
        --pale-red: #fff1f0;
        --text: #1f2937;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        width: 100%;
        min-height: 100%;
        margin: 0;
        color: var(--text);
        font-family: Arial, Helvetica, sans-serif;
        font-size: 11pt;
      }

      .sheet {
        width: 190mm;
        min-height: 277mm;
        margin: 0 auto;
        display: flex;
        flex-direction: column;
        position: relative;
        padding-bottom: 22mm;
      }

      .brand-bar {
        height: 5px;
        margin-bottom: 14px;
        background: linear-gradient(90deg, var(--red) 0 22%, #ffffff 22% 25%, var(--blue) 25% 100%);
        border-radius: 999px;
      }

      .header {
        display: grid;
        grid-template-columns: 34mm 1fr 58mm;
        align-items: center;
        gap: 5mm;
        padding-bottom: 10px;
        border-bottom: 2px solid var(--navy);
      }

      .logo-box {
        height: 24mm;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .logo-box img {
        max-width: 31mm;
        max-height: 23mm;
        object-fit: contain;
      }

      .company {
        text-align: center;
        color: var(--navy);
      }

      .company-name {
        margin: 0 0 4px;
        font-size: 14pt;
        line-height: 1.15;
        font-weight: 800;
        letter-spacing: 0.3px;
      }

      .form-title {
        display: inline-block;
        margin: 0;
        padding: 5px 14px 4px;
        border-radius: 5px;
        background: var(--blue);
        color: #ffffff;
        font-size: 10pt;
        letter-spacing: 1.2px;
      }

      .officer-card {
        padding: 7px 9px;
        border: 1px solid #b8c4d6;
        border-top: 3px solid var(--red);
        border-radius: 7px;
        background: #f8fafc;
        font-size: 8.5pt;
      }

      .officer-row,
      .field-row {
        display: grid;
        align-items: end;
      }

      .officer-row {
        grid-template-columns: 24mm 3mm 1fr;
        min-height: 7mm;
      }

      .fill-line {
        min-height: 5mm;
        border-bottom: 1px dashed var(--line);
      }

      .section {
        margin-top: 6mm;
      }

      .section-title {
        display: flex;
        align-items: center;
        gap: 7px;
        margin: 0 0 3mm;
        color: var(--navy);
        font-size: 11pt;
        font-weight: 800;
      }

      .section-title::before {
        content: "";
        width: 5mm;
        height: 5mm;
        flex: none;
        border-radius: 2px;
        background: var(--blue);
      }

      .section.applicant .section-title::before {
        background: var(--red);
      }

      .applicant-grid,
      .summary-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 2mm 6mm;
      }

      .field-row {
        grid-template-columns: 40mm 3mm 1fr;
        min-height: 9mm;
      }

      .field-label {
        align-self: end;
        padding-bottom: 1mm;
        color: #344054;
        font-weight: 700;
        white-space: nowrap;
      }

      .detail-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        border: 1px solid #b8c4d6;
        border-radius: 8px;
        overflow: hidden;
      }

      .detail-card {
        padding: 4mm;
      }

      .detail-card + .detail-card {
        border-left: 1px solid #b8c4d6;
      }

      .detail-card:first-child {
        background: linear-gradient(135deg, var(--pale-blue), #ffffff);
      }

      .detail-card:last-child {
        background: linear-gradient(135deg, var(--pale-red), #ffffff);
      }

      .detail-card h3 {
        margin: 0 0 3mm;
        color: var(--navy);
        font-size: 10pt;
      }

      .detail-card .field-row {
        grid-template-columns: 38mm 3mm 1fr;
        min-height: 8mm;
      }

      .monthly-note {
        margin: 4mm 0 0;
        padding: 3mm 4mm;
        border-left: 4px solid var(--blue);
        border-radius: 0 6px 6px 0;
        background: #f8fafc;
        color: #475467;
        font-size: 9pt;
        line-height: 1.5;
      }

      .monthly-note-title {
        display: block;
        margin-bottom: 1.5mm;
        color: var(--navy);
      }

      .monthly-note-list {
        margin: 0;
        padding-left: 5mm;
      }

      .monthly-note-list li {
        padding-left: 1mm;
      }

      .monthly-note-list li + li {
        margin-top: 1mm;
      }

      .signature-area {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 20mm;
        margin-top: 10mm;
        text-align: center;
      }

      .signature-box {
        min-height: 28mm;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
      }

      .signature-name {
        min-height: 17mm;
      }

      .signature-line {
        border-bottom: 1px solid #667085;
        padding-bottom: 1mm;
        font-size: 9pt;
      }

      .footer {
        position: absolute;
        right: 0;
        bottom: 0;
        left: 0;
        padding-top: 3mm;
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        grid-template-areas:
          "phone whatsapp email website"
          "address address address address";
        gap: 3mm;
        border-top: 3px solid var(--blue);
        color: #475467;
        font-size: 8pt;
        text-align: center;
      }

      .footer-phone { grid-area: phone; }
      .footer-whatsapp { grid-area: whatsapp; }
      .footer-email { grid-area: email; }
      .footer-website { grid-area: website; }
      .footer-address { grid-area: address; }

      @media print {
        html,
        body {
          width: 210mm;
        }

        .sheet {
          width: 190mm;
          height: 277mm;
          min-height: 277mm;
        }
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <div class="brand-bar"></div>

      <header class="header">
        <div class="logo-box">
          <img src="${process.env.NEXT_PUBLIC_APP_LOGO || ""}" alt="Logo perusahaan" />
        </div>
        <div class="company">
          <p class="company-name">${process.env.NEXT_PUBLIC_APP_COMPANY_NAME || ""}</p>
          <p class="form-title">FORM SIMULASI PEMBIAYAAN</p>
        </div>
        <div class="officer-card">
          <div class="officer-row">
            <span>Nama Petugas</span><span>:</span>
            <span class="fill-line">${escapeHtml(user?.fullname || "")}</span>
          </div>
          <div class="officer-row">
            <span>No. Telepon</span><span>:</span>
            <span class="fill-line">${escapeHtml(user?.phone || "")}</span>
          </div>
          <div class="officer-row">
            <span>Tanggal</span><span>:</span>
            <span class="fill-line"></span>
          </div>
        </div>
      </header>

      <section class="section applicant">
        <h2 class="section-title">Data Pemohon</h2>
        <div class="applicant-grid">
          <div class="field-row">
            <span class="field-label">Nama Pemohon</span><span>:</span><span class="fill-line">${escapeHtml(applicant?.fullname || "")}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Tanggal Lahir</span><span>:</span><span class="fill-line">${escapeHtml(birthdate)}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Nomor Pensiun</span><span>:</span><span class="fill-line">${escapeHtml(applicant?.nopen || "")}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Gaji / Penghasilan</span><span>:</span><span class="fill-line">${escapeHtml(salary)}</span>
          </div>
        </div>
      </section>

      <section class="section">
        <h2 class="section-title">Rincian Simulasi</h2>
        <div class="detail-grid">
          <div class="detail-card">
            <h3>Pinjaman</h3>
            <div class="field-row">
              <span class="field-label">Plafond Pinjaman</span><span>:</span><span class="fill-line"></span>
            </div>
            <div class="field-row">
              <span class="field-label">Jangka Waktu</span><span>:</span><span class="fill-line"></span>
            </div>
            <div class="field-row">
              <span class="field-label">Angsuran / Bulan</span><span>:</span><span class="fill-line"></span>
            </div>
            <div class="field-row">
              <span class="field-label">Produk Pembiayaan</span><span>:</span><span class="fill-line"></span>
            </div>
          </div>
          <div class="detail-card">
            <h3>Biaya</h3>
            <div class="field-row">
              <span class="field-label">Administrasi</span><span>:</span><span class="fill-line"></span>
            </div>
            <div class="field-row">
              <span class="field-label">Asuransi</span><span>:</span><span class="fill-line"></span>
            </div>
            <div class="field-row">
              <span class="field-label">Provisi</span><span>:</span><span class="fill-line"></span>
            </div>
            <div class="field-row">
              <span class="field-label">Tatalaksana</span><span>:</span><span class="fill-line"></span>
            </div>
          </div>
        </div>

        <div class="detail-card">
          <div class="field-row">
            <span class="field-label">Terima Kotor</span><span>:</span><span class="fill-line"></span>
          </div>
          <div class="field-row">
            <span class="field-label">Nominal Takeover</span><span>:</span><span class="fill-line"></span>
          </div>
          <div class="field-row">
            <span class="field-label">Blokir Angsuran</span><span>:</span><span class="fill-line"></span>
          </div>
          <div class="field-row">
            <span class="field-label">Retensi Angsuran</span><span>:</span><span class="fill-line"></span>
          </div>
          <div class="field-row">
            <span class="field-label">Terima Bersih</span><span>:</span><span class="fill-line"></span>
          </div>
        </div>

        
        <div class="monthly-note">
          <strong class="monthly-note-title">Catatan:</strong>
          <ol class="monthly-note-list">
            <li>Simulasi ini merupakan perkiraan. Besaran plafon, biaya, dan angsuran dapat berubah karna perbedaan waktu dan sesuai hasil verifikasi pemberi pembiayaan.</li>
            <li>Blokir Angsuran adalah angsuran yang ditahan pemberi pinjaman diawal masa pinjaman untuk proses takeover dan pemindahan gaji (jika mutasi) pensiun.</li>
          </ol>
        </div>
      </section>


      <footer class="footer">
        <div class="footer-item footer-phone"><strong>Telepon</strong><br />${process.env.NEXT_PUBLIC_APP_COMPANY_PHONE || "-"}</div>
        <div class="footer-item footer-whatsapp"><strong>Whatsapp</strong><br />${process.env.NEXT_PUBLIC_APP_COMPANY_WHATSAPP || "0813-1329-3991"}</div>
        <div class="footer-item footer-email"><strong>Email</strong><br />${process.env.NEXT_PUBLIC_APP_COMPANY_EMAIL || "-"}</div>
        <div class="footer-item footer-website"><strong>Website</strong><br />www.sjm.biz.id</div>
        <div class="footer-item footer-address"><strong>Alamat:</strong> ${process.env.NEXT_PUBLIC_APP_COMPANY_ADDRESS || "-"}</div>
      </footer>
    </main>
  </body>
</html>`;
};

export const printFormSimulasi = (
  user?: Pick<IUser, "fullname" | "phone">,
  applicant?: FormSimulasiApplicant,
) => {
  const htmlContent = generateFormSimulasi(user, applicant);
  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    alert("Popup diblokir. Mohon izinkan popup dari situs ini.");
    return;
  }

  printWindow.document.open();
  printWindow.document.write(htmlContent);
  printWindow.document.close();
  printWindow.onload = () => {
    window.setTimeout(() => printWindow.print(), 200);
  };
};
