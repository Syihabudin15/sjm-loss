import { NextRequest, NextResponse } from "next/server";
import { formatCommandReport, formatSumdanReport } from "./report_formatter";
import {
  findSumdanByGroupId,
  GetSumdanReport,
  loadReportData,
} from "./report_service";
import type { ReportData } from "./report_service";
import { ISumdanDropping } from "@/libs/IInterfaces";

type ReportFormatter = (
  report: ReportData,
  command: string | undefined,
) => string;

async function handleReportRequest(
  req: NextRequest,
  formatter: ReportFormatter,
) {
  const { groupid, internalgroup, command } = Object.fromEntries(
    req.nextUrl.searchParams,
  );

  try {
    const result = await loadReportData(groupid, internalgroup);
    if (!result.ok) {
      return NextResponse.json(
        { msg: result.msg, status: result.status },
        { status: result.status },
      );
    }

    return NextResponse.json(
      { status: 200, msg: formatter(result, command) },
      { status: 200 },
    );
  } catch (error) {
    console.error("[WA AI Command] Gagal membuat laporan:", error);
    return NextResponse.json(
      { msg: "Internal Server Error", status: 500 },
      { status: 500 },
    );
  }
}

export const GET = (req: NextRequest) =>
  handleReportRequest(req, formatCommandReport);

export const POST = async (req: NextRequest) => {
  const { groupid, internalgroup } = Object.fromEntries(
    req.nextUrl.searchParams,
  );

  let sumdanId: string | undefined;

  if (!internalgroup && groupid) {
    const sumdan = await findSumdanByGroupId(groupid);
    if (sumdan.ok) {
      sumdanId = sumdan.id;
    } else {
      return NextResponse.json(
        { msg: "GroupId mitra belum di konfigurasi!", status: 403 },
        { status: 403 },
      );
    }
  }

  const data = await GetSumdanReport(sumdanId || undefined);
  const message = formatSumdanReport(data as unknown as ISumdanDropping[]);
  return NextResponse.json({ status: 200, msg: message }, { status: 200 });
};
