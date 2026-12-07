"use client";

import { IUser } from "@/libs/IInterfaces";

const generateFormSimulasi = (user?: IUser) => `<!doctype html>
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
        grid-template-columns: 29mm 3mm 1fr;
        min-height: 9mm;
      }

      .field-label {
        align-self: end;
        padding-bottom: 1mm;
        color: #344054;
        font-weight: 700;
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
        grid-template-columns: 32mm 3mm 1fr;
        min-height: 8mm;
      }

      .monthly-note {
        margin: 4mm 0 0;
        padding: 3mm 4mm;
        border-left: 4px solid var(--blue);
        background: #f8fafc;
        color: #475467;
        font-size: 9pt;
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
        margin-top: auto;
        padding-top: 3mm;
        display: grid;
        grid-template-columns: 1.1fr 1.1fr 1.4fr;
        gap: 3mm;
        border-top: 3px solid var(--blue);
        color: #475467;
        font-size: 8pt;
      }

      .footer-item:last-child {
        grid-column: 1 / -1;
        text-align: center;
      }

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
            <span class="fill-line">${user?.fullname || ""}</span>
          </div>
          <div class="officer-row">
            <span>No. Telepon</span><span>:</span>
            <span class="fill-line">${user?.phone || ""}</span>
          </div>
          <div class="officer-row">
            <span>Tanggal</span><span>:</span>
            <span class="fill-line">${new Date().toLocaleDateString("id-ID", {
              day: "2-digit",
              month: "long",
              year: "numeric",
            })}</span>
          </div>
        </div>
      </header>

      <section class="section applicant">
        <h2 class="section-title">Data Pemohon</h2>
        <div class="applicant-grid">
          <div class="field-row">
            <span class="field-label">Nama Pemohon</span><span>:</span><span class="fill-line"></span>
          </div>
          <div class="field-row">
            <span class="field-label">Tanggal Lahir</span><span>:</span><span class="fill-line"></span>
          </div>
          <div class="field-row">
            <span class="field-label">Nomor Pensiun</span><span>:</span><span class="fill-line"></span>
          </div>
          <div class="field-row">
            <span class="field-label">Gaji / Penghasilan</span><span>:</span><span class="fill-line"></span>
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
              <span class="field-label">Tanggal Cair</span><span>:</span><span class="fill-line"></span>
            </div>
          </div>
          <div class="detail-card">
            <h3>Biaya</h3>
            <div class="field-row">
              <span class="field-label">Administrasi</span><span>:</span><span class="fill-line"></span>
            </div>
            <div class="field-row">
              <span class="field-label">Provisi</span><span>:</span><span class="fill-line"></span>
            </div>
            <div class="field-row">
              <span class="field-label">Asuransi</span><span>:</span><span class="fill-line"></span>
            </div>
            <div class="field-row">
              <span class="field-label">Potongan Lainnya</span><span>:</span><span class="fill-line"></span>
            </div>
          </div>
        </div>

        <div class="summary-grid" style="margin-top: 4mm;">
          <div class="field-row">
            <span class="field-label">Dana Diterima</span><span>:</span><span class="fill-line"></span>
          </div>
          <div class="field-row">
            <span class="field-label">Sisa Pembiayaan</span><span>:</span><span class="fill-line"></span>
          </div>
        </div>
        <p class="monthly-note">
          Catatan: Simulasi ini merupakan perkiraan. Besaran plafon, biaya, dan angsuran dapat berubah sesuai hasil verifikasi serta ketentuan pemberi pembiayaan.
        </p>
      </section>

      <section class="signature-area">
        <div class="signature-box">
          <div>Petugas</div>
          <div class="signature-name"></div>
          <div class="signature-line">Nama &amp; tanda tangan</div>
        </div>
        <div class="signature-box">
          <div>Pemohon</div>
          <div class="signature-name"></div>
          <div class="signature-line">Nama &amp; tanda tangan</div>
        </div>
      </section>

      <footer class="footer">
        <div class="footer-item"><strong>Telepon</strong><br />${process.env.NEXT_PUBLIC_APP_COMPANY_PHONE || "-"}</div>
        <div class="footer-item"><strong>Email</strong><br />${process.env.NEXT_PUBLIC_APP_COMPANY_EMAIL || "-"}</div>
        <div class="footer-item"><strong>Website</strong><br />www.sjm.biz.id</div>
        <div class="footer-item"><strong>Alamat:</strong> ${process.env.NEXT_PUBLIC_APP_COMPANY_ADDRESS || "-"}</div>
      </footer>
    </main>
  </body>
</html>`;

export const printFormSimulasi = (user?: IUser) => {
  const htmlContent = generateFormSimulasi(user);
  const printWindow = window.open("", "_blank", "noopener,noreferrer");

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
