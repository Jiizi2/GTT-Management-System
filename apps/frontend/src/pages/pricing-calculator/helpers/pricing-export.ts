import type { jsPDF } from "jspdf";
import type { CellHookData, RowInput } from "jspdf-autotable";
import type { Cell, CellObject, Row, SheetData } from "write-excel-file/browser";
import {
  calculatePackagePricing,
  roomTypeLabels,
  roomTypes,
  type PackagePricingWorksheet,
} from "../../../shared/package-pricing";

type ExportColumnFormat = "text" | "number" | "sar" | "usd" | "idr";

type ExportColumn = {
  label: string;
  format?: ExportColumnFormat;
  width?: number;
};

type ExportCell = string | number;

type ExportTable = {
  title: string;
  columns: ExportColumn[];
  rows: ExportCell[][];
};

type AutoTableRenderer = typeof import("jspdf-autotable").default;
type PdfDocumentWithTable = jsPDF & {
  lastAutoTable?: {
    finalY: number;
  };
};

type PdfBuildOptions = {
  logoDataUrl?: string | null;
  generatedAt?: string;
};

type Rgb = [number, number, number];

const pdfColors = {
  ink: [20, 25, 22] as Rgb,
  secondaryInk: [74, 86, 78] as Rgb,
  subtleInk: [118, 129, 121] as Rgb,
  forestDeep: [22, 74, 39] as Rgb,
  forestTint: [242, 247, 243] as Rgb,
  champagneTint: [250, 245, 232] as Rgb,
  goldMuted: [168, 130, 58] as Rgb,
  paperAlt: [248, 250, 248] as Rgb,
  hairline: [216, 223, 218] as Rgb,
  white: [255, 255, 255] as Rgb,
};

const margin = 38;
const headerBottom = 64;
const contentTop = 84;
const footerTopOffset = 34;

function normalizeText(value: string): string {
  return value.replace(/\u00a0/g, " ");
}

function truncateWithEllipsis(value: string, maxLength: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }

  return `${trimmed.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

function formatDecimal(value: number, maximumFractionDigits = 2): string {
  return normalizeText(
    new Intl.NumberFormat("id-ID", {
      maximumFractionDigits,
    }).format(value),
  );
}

function formatIdr(value: number): string {
  return normalizeText(
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(value),
  );
}

function formatSar(value: number): string {
  return `${formatDecimal(value)} SAR`;
}

function formatUsd(value: number): string {
  return `USD ${formatDecimal(value, 2)}`;
}

function roundExportNumber(value: number, fractionDigits = 2): number {
  return Number(value.toFixed(fractionDigits));
}

function fileSafeName(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "kalkulasi"
  );
}

export function getPricingExportFilename(
  item: PackagePricingWorksheet,
  extension: string,
): string {
  return `${fileSafeName(item.code || item.title)}.${extension}`;
}

export function getPricingComparisonExportFilename(count: number): string {
  const safeCount = Math.max(2, Math.trunc(count));
  return `perbandingan-kalkulasi-paket-${safeCount}-paket.pdf`;
}

export function buildWorksheetExportTables(item: PackagePricingWorksheet): ExportTable[] {
  const calculation = item.calculation;
  const result = calculatePackagePricing(calculation);

  const assumptionsRows: ExportCell[][] = [
    ["Total jamaah", result.assumptions.totalPax],
    ["Tour leader yang dibebankan", result.assumptions.tourLeaderCount],
    ["Durasi program", `${calculation.programNights} malam / ${calculation.programDays} hari`],
    ["Nilai 1 USD dalam SAR", `${formatDecimal(result.assumptions.sarPerUsd)} SAR`],
    ["Nilai 1 USD dalam IDR", formatIdr(result.assumptions.idrPerUsd)],
    ["Tiket pesawat per pax", formatUsd(result.assumptions.ticketUsd)],
    ["Maskapai", calculation.airline || "-"],
  ];

  const hotelRows = calculation.hotels.map((hotel, index) => [
    hotel.city,
    hotel.name,
    hotel.starRating,
    hotel.nights,
    ...roomTypes.map((roomType) =>
      roundExportNumber(result.rooms[roomType].hotelBreakdown[index]?.perPaxSar ?? 0),
    ),
  ]);

  const rawCostRows: ExportCell[][] = result.rooms.quad.costBreakdown.map((cost) => [
    cost.label,
    cost.mode === "groupDividedByPax"
      ? `Group (÷ ${formatDecimal(cost.divisor, 0)} pax)`
      : "Per pax",
    roundExportNumber(cost.amountSar),
    roundExportNumber(cost.perPaxSar),
  ]);

  const costRows: ExportCell[][] =
    rawCostRows.length > 0
      ? rawCostRows
      : [["Belum ada biaya layanan SAR", "-", 0, 0]];

  const conversionRows = roomTypes.map((roomType): ExportCell[] => {
    const room = result.rooms[roomType];

    return [
      roomTypeLabels[roomType],
      roundExportNumber(room.hotelSar),
      roundExportNumber(room.costSar),
      roundExportNumber(room.subtotalSar),
      roundExportNumber(room.subtotalUsd),
      roundExportNumber(result.assumptions.ticketUsd),
      roundExportNumber(room.totalWithTicketUsd),
    ];
  });

  const finalPriceRows = roomTypes.map((roomType): ExportCell[] => {
    const room = result.rooms[roomType];

    return [
      roomTypeLabels[roomType],
      roundExportNumber(room.totalWithTicketUsd),
      Math.round(room.totalWithTicketIdr),
      Math.round(room.totalWithTourLeaderIdr),
      Math.round(calculation.feeMarketingIdr),
      Math.round(calculation.marginIdr),
      Math.round(room.finalPackageIdr),
    ];
  });

  return [
    {
      title: "Asumsi Paket & Kurs",
      columns: [
        { label: "Keterangan", width: 30 },
        { label: "Nilai", width: 34 },
      ],
      rows: assumptionsRows,
    },
    {
      title: "Akomodasi Hotel per Pax",
      columns: [
        { label: "Kota", width: 16 },
        { label: "Hotel", width: 28 },
        { label: "Bintang", format: "number", width: 10 },
        { label: "Malam", format: "number", width: 10 },
        ...roomTypes.map((roomType) => ({
          label: `${roomTypeLabels[roomType]} (SAR)`,
          format: "sar" as const,
          width: 22,
        })),
      ],
      rows: hotelRows,
    },
    {
      title: "Biaya Layanan per Pax (SAR)",
      columns: [
        { label: "Keterangan", width: 34 },
        { label: "Dasar", width: 24 },
        { label: "Input (SAR)", format: "sar", width: 18 },
        { label: "Per Pax (SAR)", format: "sar", width: 24 },
      ],
      rows: costRows,
    },
    {
      title: "Konversi SAR ke USD",
      columns: [
        { label: "Kamar", width: 16 },
        { label: "Hotel (SAR)", format: "sar", width: 22 },
        { label: "Layanan (SAR)", format: "sar", width: 26 },
        { label: "Darat (SAR)", format: "sar", width: 26 },
        { label: "Darat (USD)", format: "usd", width: 26 },
        { label: "Tiket (USD)", format: "usd", width: 24 },
        { label: "Total (USD)", format: "usd", width: 26 },
      ],
      rows: conversionRows,
    },
    {
      title: "Konversi USD ke IDR & Harga Akhir",
      columns: [
        { label: "Kamar", width: 16 },
        { label: "Total (USD)", format: "usd", width: 24 },
        { label: "Konversi (IDR)", format: "idr", width: 28 },
        { label: "+ Tour Leader", format: "idr", width: 28 },
        { label: "Fee Mktg", format: "idr", width: 22 },
        { label: "Margin", format: "idr", width: 22 },
        { label: "Harga Akhir", format: "idr", width: 28 },
      ],
      rows: finalPriceRows,
    },
  ];
}

function excelNumberFormat(format: ExportColumnFormat | undefined): string | undefined {
  if (format === "idr") {
    return '"Rp" #,##0';
  }
  if (format === "sar") {
    return '#,##0.## "SAR"';
  }
  if (format === "usd") {
    return '"USD" #,##0.00';
  }
  if (format === "number") {
    return "#,##0.##";
  }
  return undefined;
}

function buildExcelCell(value: ExportCell, format?: ExportColumnFormat): Cell {
  if (typeof value === "number") {
    return {
      value,
      type: Number,
      format: excelNumberFormat(format),
      align: "right",
      borderColor: "#cfd6d0",
      borderStyle: "thin",
    };
  }

  return {
    value: value || "-",
    type: String,
    borderColor: "#cfd6d0",
    borderStyle: "thin",
    wrap: true,
  };
}

function buildExcelRows(item: PackagePricingWorksheet, tables: ExportTable[]): SheetData {
  const columnCount = Math.max(2, ...tables.map((table) => table.columns.length));
  const emptyRow = () => Array.from<Cell>({ length: columnCount }).fill(null);
  const spanningRow = (
    value: string,
    cell: Omit<Partial<Extract<CellObject, { value?: string }>>, "value" | "type"> = {},
  ): Row => [
    {
      value,
      type: String,
      columnSpan: columnCount,
      ...cell,
    },
    ...Array.from<Cell>({ length: columnCount - 1 }).fill(null),
  ];

  const rows: SheetData = [
    spanningRow(item.title, { fontWeight: "bold", fontSize: 16 }),
    [
      { value: "Kode", type: String, fontWeight: "bold" },
      { value: item.code, type: String },
    ],
    [
      { value: "Catatan", type: String, fontWeight: "bold" },
      { value: item.notes || "-", type: String, wrap: true, columnSpan: columnCount - 1 },
      ...Array.from<Cell>({ length: Math.max(0, columnCount - 2) }).fill(null),
    ],
  ];

  tables.forEach((table) => {
    rows.push(emptyRow());
    rows.push(
      spanningRow(table.title, {
        backgroundColor: "#eef2ee",
        fontWeight: "bold",
      }),
    );
    rows.push(
      table.columns.map((column) => ({
        value: column.label,
        type: String,
        backgroundColor: "#eef2ee",
        borderColor: "#cfd6d0",
        borderStyle: "thin",
        fontWeight: "bold",
        wrap: true,
      })),
    );
    table.rows.forEach((row) => {
      rows.push(row.map((cell, index) => buildExcelCell(cell, table.columns[index]?.format)));
    });
  });

  return rows;
}

function buildExcelColumns(tables: ExportTable[]) {
  const columnCount = Math.max(2, ...tables.map((table) => table.columns.length));

  return Array.from({ length: columnCount }, (_, index) => ({
    width: Math.max(12, ...tables.map((table) => table.columns[index]?.width ?? 0)),
  }));
}

export function buildWorksheetExcelData(item: PackagePricingWorksheet) {
  const tables = buildWorksheetExportTables(item);
  return {
    rows: buildExcelRows(item, tables),
    columns: buildExcelColumns(tables),
  };
}

export async function exportPricingWorksheetExcel(
  item: PackagePricingWorksheet,
): Promise<void> {
  const writeExcelFileModule = await import("write-excel-file/browser");
  const writeExcelFile = writeExcelFileModule.default;
  const { rows, columns } = buildWorksheetExcelData(item);

  await writeExcelFile(rows, {
    columns,
    orientation: "landscape",
    sheet: "Kalkulasi",
    showGridLines: false,
  }).toFile(getPricingExportFilename(item, "xlsx"));
}

function formatPdfCell(value: string | number, format: ExportColumnFormat = "text"): string {
  if (typeof value === "string") {
    return value || "-";
  }
  if (format === "sar") {
    return formatSar(value);
  }
  if (format === "usd") {
    return formatUsd(value);
  }
  if (format === "idr") {
    return formatIdr(value);
  }
  return formatDecimal(value);
}

async function loadLogoDataUrl(): Promise<string | null> {
  if (typeof fetch !== "function" || typeof FileReader === "undefined") {
    return null;
  }

  try {
    const response = await fetch("/logo-ghaniya-travel-polos.png");
    if (!response.ok) {
      return null;
    }

    const blob = await response.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function formatGeneratedTimestamp(generatedAt?: string): string {
  if (generatedAt) {
    return normalizeText(generatedAt);
  }

  return normalizeText(
    new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date()),
  );
}

function drawSectionTitle(document: jsPDF, title: string, y: number): void {
  document.setFillColor(...pdfColors.forestDeep);
  document.rect(margin, y - 8, 2.5, 12, "F");
  document.setTextColor(...pdfColors.ink);
  document.setFont("helvetica", "bold");
  document.setFontSize(10.5);
  document.text(title, margin + 9, y + 1.5);
}

function drawPageTitleBlock(
  document: jsPDF,
  title: string,
  contentWidth: number,
  rightTag?: string,
): number {
  document.setTextColor(...pdfColors.ink);
  document.setFont("helvetica", "bold");
  document.setFontSize(14);
  document.text(title, margin, contentTop + 4);

  if (rightTag) {
    document.setTextColor(...pdfColors.subtleInk);
    document.setFont("helvetica", "bold");
    document.setFontSize(7.5);
    document.text(rightTag, margin + contentWidth, contentTop + 4, { align: "right" });
  }

  document.setDrawColor(...pdfColors.hairline);
  document.setLineWidth(0.5);
  document.line(margin, contentTop + 14, margin + contentWidth, contentTop + 14);

  return contentTop + 34;
}

function fitSingleLineFontSize(
  document: jsPDF,
  text: string,
  maxWidth: number,
  candidates: number[],
): number {
  for (const fontSize of candidates) {
    document.setFontSize(fontSize);
    if (document.getTextWidth(text) <= maxWidth) {
      return fontSize;
    }
  }

  return candidates[candidates.length - 1] ?? 9;
}

function fitTextToMaxWidth(document: jsPDF, text: string, maxWidth: number): string {
  const clean = text.trim() || "-";
  if (document.getTextWidth(clean) <= maxWidth) {
    return clean;
  }

  let candidate = clean;
  while (candidate.length > 1 && document.getTextWidth(`${candidate}…`) > maxWidth) {
    candidate = candidate.slice(0, -1).trimEnd();
  }

  return `${candidate}…`;
}

function drawPricingLedgerStrip(
  document: jsPDF,
  item: PackagePricingWorksheet,
  startY: number,
  contentWidth: number,
): number {
  const result = calculatePackagePricing(item.calculation);
  const colWidth = contentWidth / roomTypes.length;
  const stripHeight = 84;
  const maxTextWidth = colWidth - 22;

  const roomHeadings: Record<(typeof roomTypes)[number], string> = {
    quint: "QUINT (5)",
    quad: "QUAD (4) · UTAMA",
    triple: "TRIPLE (3)",
    double: "DOUBLE (2)",
  };

  roomTypes.forEach((roomType, index) => {
    const x = margin + index * colWidth;
    const room = result.rooms[roomType];
    const isQuad = roomType === "quad";
    const priceText = formatIdr(Math.round(room.finalPackageIdr));

    if (isQuad) {
      document.setFillColor(...pdfColors.forestTint);
      document.rect(x, startY, colWidth, stripHeight, "F");
    }

    if (index > 0) {
      document.setDrawColor(...pdfColors.hairline);
      document.setLineWidth(0.45);
      document.line(x, startY + 8, x, startY + stripHeight - 8);
    }

    document.setTextColor(...(isQuad ? pdfColors.forestDeep : pdfColors.secondaryInk));
    document.setFont("helvetica", "bold");
    document.setFontSize(7.5);
    document.text(roomHeadings[roomType], x + 11, startY + 20);

    document.setTextColor(...(isQuad ? pdfColors.forestDeep : pdfColors.ink));
    document.setFont("helvetica", "bold");
    const priceFontSize = fitSingleLineFontSize(
      document,
      priceText,
      maxTextWidth,
      [14, 12.5, 11, 9.5],
    );
    document.setFontSize(priceFontSize);
    document.text(priceText, x + 11, startY + 43, { maxWidth: maxTextWidth });

    document.setTextColor(...pdfColors.secondaryInk);
    document.setFont("helvetica", "normal");
    document.setFontSize(7.2);
    const usdSummary = fitTextToMaxWidth(
      document,
      `Darat ${formatUsd(room.subtotalUsd)} · +Tiket ${formatUsd(room.totalWithTicketUsd)}`,
      maxTextWidth,
    );
    document.text(usdSummary, x + 11, startY + 60);

    document.setTextColor(...pdfColors.subtleInk);
    document.setFontSize(7);
    const hotelCaption =
      room.hotelSar === 0
        ? "Hotel: 0 SAR"
        : `Hotel: ${formatSar(room.hotelSar)} / pax`;
    document.text(fitTextToMaxWidth(document, hotelCaption, maxTextWidth), x + 11, startY + 73);
  });

  document.setDrawColor(...pdfColors.forestDeep);
  document.setLineWidth(1.2);
  document.line(margin, startY, margin + contentWidth, startY);

  document.setDrawColor(...pdfColors.hairline);
  document.setLineWidth(0.6);
  document.line(margin, startY + stripHeight, margin + contentWidth, startY + stripHeight);

  return startY + stripHeight;
}

function drawKeyValueColumn(
  document: jsPDF,
  x: number,
  y: number,
  width: number,
  heading: string,
  rows: Array<{ label: string; value: string; emphasize?: "primary" | "strong" }>,
): number {
  document.setTextColor(...pdfColors.ink);
  document.setFont("helvetica", "bold");
  document.setFontSize(9.5);
  document.text(heading, x, y);

  document.setDrawColor(...pdfColors.forestDeep);
  document.setLineWidth(0.9);
  document.line(x, y + 5, x + width, y + 5);

  const rowHeight = 23;
  let cursorY = y + 21;

  rows.forEach((row, index) => {
    document.setFont("helvetica", "normal");
    document.setFontSize(8);
    document.setTextColor(...pdfColors.secondaryInk);
    document.text(row.label, x, cursorY);

    const maxValueWidth = width * 0.56;
    document.setFont("helvetica", row.emphasize ? "bold" : "normal");
    document.setFontSize(8);
    document.setTextColor(
      ...(row.emphasize === "primary" ? pdfColors.forestDeep : pdfColors.ink),
    );
    const displayValue = fitTextToMaxWidth(document, row.value, maxValueWidth);
    document.text(displayValue, x + width, cursorY, { align: "right" });

    if (index < rows.length - 1) {
      document.setDrawColor(...pdfColors.hairline);
      document.setLineWidth(0.35);
      document.line(x, cursorY + 7, x + width, cursorY + 7);
    }

    cursorY += rowHeight;
  });

  return cursorY - 14;
}

function drawExecutiveKeyValueLedgers(
  document: jsPDF,
  item: PackagePricingWorksheet,
  startY: number,
  contentWidth: number,
): number {
  const calculation = item.calculation;
  const result = calculatePackagePricing(calculation);
  const totalPax = result.assumptions.totalPax;
  const tourLeaderCount = result.assumptions.tourLeaderCount;
  const totalHotelNights = calculation.hotels.reduce(
    (sum, hotel) => sum + (Number.isFinite(hotel.nights) ? hotel.nights : 0),
    0,
  );
  const tlRatio = (totalPax + tourLeaderCount) / totalPax;

  const leftRows: Array<{ label: string; value: string; emphasize?: "primary" | "strong" }> = [
    { label: "Jamaah", value: `${formatDecimal(totalPax, 0)} pax` },
    {
      label: "Tour Leader",
      value: `${formatDecimal(tourLeaderCount, 0)} org (${formatDecimal(tlRatio, 2)}×)`,
    },
    {
      label: "Durasi",
      value: `${calculation.programNights}M / ${calculation.programDays}H`,
    },
    { label: "Maskapai", value: calculation.airline || "-" },
    { label: "Kurs SAR", value: `1 USD = ${formatDecimal(result.assumptions.sarPerUsd)} SAR` },
    { label: "Kurs IDR", value: `1 USD = ${formatIdr(result.assumptions.idrPerUsd)}` },
    { label: "Tiket / pax", value: formatUsd(result.assumptions.ticketUsd) },
  ];

  const rightRows: Array<{ label: string; value: string; emphasize?: "primary" | "strong" }> = [
    { label: "Fee / pax", value: formatIdr(Math.round(calculation.feeMarketingIdr)) },
    { label: "Margin / pax", value: formatIdr(Math.round(calculation.marginIdr)) },
    {
      label: "Total Fee Grup",
      value: formatIdr(Math.round(calculation.feeMarketingIdr * totalPax)),
    },
    {
      label: "Total Margin Grup",
      value: formatIdr(Math.round(calculation.marginIdr * totalPax)),
      emphasize: "primary",
    },
    {
      label: "Omzet Grup (Quad)",
      value: formatIdr(Math.round(result.rooms.quad.finalPackageIdr * totalPax)),
      emphasize: "strong",
    },
    {
      label: "Hotel & Layanan",
      value: `${calculation.hotels.length} hotel (${formatDecimal(totalHotelNights, 0)}M) · ${calculation.costsSar.length} item`,
    },
    {
      label: "Layanan / pax",
      value: formatSar(result.rooms.quad.costSar),
    },
  ];

  const gutter = 26;
  const colWidth = (contentWidth - gutter) / 2;

  const leftBottom = drawKeyValueColumn(
    document,
    margin,
    startY,
    colWidth,
    "Asumsi & Kurs",
    leftRows,
  );
  const rightBottom = drawKeyValueColumn(
    document,
    margin + colWidth + gutter,
    startY,
    colWidth,
    `Proyeksi Grup (${formatDecimal(totalPax, 0)} Pax)`,
    rightRows,
  );

  return Math.max(leftBottom, rightBottom);
}

function drawSummaryPage(
  document: PdfDocumentWithTable,
  autoTable: AutoTableRenderer,
  item: PackagePricingWorksheet,
): void {
  const pageWidth = document.internal.pageSize.getWidth();
  const pageHeight = document.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;
  const calculation = item.calculation;

  document.setTextColor(...pdfColors.ink);
  document.setFont("helvetica", "bold");
  document.setFontSize(17);
  const titleLines = document.splitTextToSize(item.title, contentWidth) as string[];
  document.text(titleLines, margin, contentTop + 6);

  const titleBottomY = contentTop + 6 + (titleLines.length - 1) * 20;
  const metaLine = `${formatDecimal(calculation.totalPax, 0)} Pax · ${formatDecimal(calculation.tourLeaderCount, 0)} TL · ${calculation.programNights}M/${calculation.programDays}H · ${calculation.airline || "-"} · 1 USD = ${formatDecimal(calculation.sarPerUsd)} SAR / ${formatIdr(calculation.idrPerUsd)}`;

  document.setTextColor(...pdfColors.secondaryInk);
  document.setFont("helvetica", "normal");
  document.setFontSize(8.5);
  const metaLines = document.splitTextToSize(metaLine, contentWidth) as string[];
  document.text(metaLines, margin, titleBottomY + 16);

  const metaBottomY = titleBottomY + 16 + (metaLines.length - 1) * 11;
  document.setDrawColor(...pdfColors.hairline);
  document.setLineWidth(0.5);
  document.line(margin, metaBottomY + 8, margin + contentWidth, metaBottomY + 8);

  let startY = metaBottomY + 22;
  drawSectionTitle(document, "Harga Akhir Paket per Pax", startY);
  startY = drawPricingLedgerStrip(document, item, startY + 11, contentWidth) + 22;

  startY = drawExecutiveKeyValueLedgers(document, item, startY, contentWidth) + 22;

  const trimmedNotes = item.notes.trim();
  if (!trimmedNotes) {
    return;
  }

  if (startY > pageHeight - footerTopOffset - 72) {
    document.addPage();
    startY = contentTop;
  }

  drawSectionTitle(document, "Catatan", startY);

  autoTable(document, {
    startY: startY + 11,
    body: [[trimmedNotes]],
    margin: {
      top: contentTop,
      left: margin,
      right: margin,
      bottom: footerTopOffset,
    },
    tableWidth: contentWidth,
    theme: "plain",
    styles: {
      cellPadding: { top: 8, right: 10, bottom: 8, left: 12 },
      fillColor: pdfColors.paperAlt,
      font: "helvetica",
      fontSize: 8.5,
      lineColor: pdfColors.hairline,
      lineWidth: { top: 0.4, bottom: 0.4, left: 0, right: 0 },
      overflow: "linebreak",
      textColor: pdfColors.ink,
      valign: "middle",
    },
    didDrawCell: (data: CellHookData) => {
      if (data.section !== "body") {
        return;
      }

      document.setFillColor(...pdfColors.forestDeep);
      document.rect(data.cell.x, data.cell.y, 2.2, data.cell.height, "F");
    },
  });
}

function buildProportionalColumnStyles(table: ExportTable, contentWidth: number) {
  const weights = table.columns.map((column) => Math.max(10, column.width ?? 16));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  let allocated = 0;

  return Object.fromEntries(
    table.columns.map((column, index) => {
      const halign = column.format && column.format !== "text" ? "right" : "left";
      const isLast = index === table.columns.length - 1;
      const cellWidth = isLast
        ? Math.max(36, Number((contentWidth - allocated).toFixed(2)))
        : Number(((weights[index] / totalWeight) * contentWidth).toFixed(2));
      allocated += cellWidth;

      return [
        index,
        {
          cellWidth,
          halign: halign as "left" | "right",
        },
      ];
    }),
  );
}

function buildPdfTableFooter(
  table: ExportTable,
  item: PackagePricingWorksheet,
): RowInput[] | undefined {
  const result = calculatePackagePricing(item.calculation);
  const titleLower = table.title.toLowerCase();

  if (titleLower.includes("akomodasi hotel")) {
    const totalHotelNights = item.calculation.hotels.reduce(
      (sum, hotel) => sum + (Number.isFinite(hotel.nights) ? hotel.nights : 0),
      0,
    );

    return [
      [
        {
          content: `Total Hotel (${item.calculation.hotels.length} hotel)`,
          colSpan: 3,
        },
        formatDecimal(totalHotelNights, 0),
        formatSar(result.rooms.quint.hotelSar),
        formatSar(result.rooms.quad.hotelSar),
        formatSar(result.rooms.triple.hotelSar),
        formatSar(result.rooms.double.hotelSar),
      ],
    ];
  }

  if (titleLower.includes("biaya layanan")) {
    return [
      [
        {
          content: `Total Layanan (${item.calculation.costsSar.length} item)`,
          colSpan: 2,
        },
        "",
        formatSar(result.rooms.quad.costSar),
      ],
    ];
  }

  return undefined;
}

function estimatePdfTableHeight(
  table: ExportTable,
  hasFooter: boolean,
  compact: boolean,
): number {
  const titleAndGap = 14;
  const headerHeight = 24;
  const rowHeight = compact ? 18 : 21;
  const footerHeight = hasFooter ? 24 : 0;
  const buffer = 8;

  return titleAndGap + headerHeight + table.rows.length * rowHeight + footerHeight + buffer;
}

function drawApprovalBlock(
  document: jsPDF,
  startY: number,
  contentWidth: number,
): void {
  const pageHeight = document.internal.pageSize.getHeight();
  const pinnedY = pageHeight - footerTopOffset - 68;
  let y: number;

  if (startY + 16 > pinnedY) {
    document.addPage();
    y = contentTop + 12;
  } else {
    y = Math.max(startY + 20, pinnedY);
  }

  document.setDrawColor(...pdfColors.hairline);
  document.setLineWidth(0.45);
  document.line(margin, y - 10, margin + contentWidth, y - 10);

  const signers = ["DISUSUN OLEH", "DIPERIKSA FINANCE", "DISETUJUI PIMPINAN"];
  const gutter = 24;
  const colWidth = (contentWidth - gutter * (signers.length - 1)) / signers.length;

  signers.forEach((role, index) => {
    const x = margin + index * (colWidth + gutter);

    document.setTextColor(...pdfColors.subtleInk);
    document.setFont("helvetica", "bold");
    document.setFontSize(7);
    document.text(role, x, y + 6);

    document.setDrawColor(...pdfColors.hairline);
    document.setLineWidth(0.5);
    document.line(x, y + 38, x + colWidth, y + 38);

    document.setTextColor(...pdfColors.secondaryInk);
    document.setFont("helvetica", "normal");
    document.setFontSize(7);
    document.text("Nama & Tanggal", x, y + 48);
  });
}

function renderTableGroup(
  document: PdfDocumentWithTable,
  autoTable: AutoTableRenderer,
  item: PackagePricingWorksheet,
  title: string,
  rightTag: string,
  tables: ExportTable[],
  includeApproval = false,
): void {
  if (tables.length === 0) {
    return;
  }

  const pageWidth = document.internal.pageSize.getWidth();
  const pageHeight = document.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;
  const usableBottom = pageHeight - footerTopOffset - 8;
  const usablePageHeight = usableBottom - contentTop;

  document.addPage();
  let startY = drawPageTitleBlock(document, title, contentWidth, rightTag);

  tables.forEach((table) => {
    const footerRows = buildPdfTableFooter(table, item);
    const compact = table.rows.length > 8;
    const estimatedHeight = estimatePdfTableHeight(
      table,
      Boolean(footerRows && footerRows.length > 0),
      compact,
    );
    const isFirstOnPage = startY <= contentTop + 40;

    if (
      !isFirstOnPage &&
      ((estimatedHeight <= usablePageHeight && startY + estimatedHeight > usableBottom) ||
        startY > usableBottom - 110)
    ) {
      document.addPage();
      startY = contentTop + 6;
    }

    drawSectionTitle(document, table.title, startY);
    const isFinalPriceTable = table.title.toLowerCase().includes("harga akhir");
    const finalColumnIndex = table.columns.length - 1;
    const verticalPadding = compact ? 4.2 : 5.5;

    autoTable(document, {
      startY: startY + 12,
      head: [table.columns.map((column) => column.label)],
      body: table.rows.map((row) =>
        row.map((cell, index) => formatPdfCell(cell, table.columns[index]?.format)),
      ),
      foot: footerRows,
      columnStyles: buildProportionalColumnStyles(table, contentWidth),
      margin: {
        top: contentTop,
        left: margin,
        right: margin,
        bottom: footerTopOffset,
      },
      tableWidth: contentWidth,
      theme: "plain",
      showHead: "everyPage",
      showFoot: "lastPage",
      rowPageBreak: "avoid",
      styles: {
        cellPadding: { top: verticalPadding, right: 6, bottom: verticalPadding, left: 6 },
        font: "helvetica",
        fontSize: table.columns.length > 6 ? 7.3 : 8,
        lineColor: pdfColors.hairline,
        lineWidth: { bottom: 0.35, top: 0, left: 0, right: 0 },
        overflow: "linebreak",
        textColor: pdfColors.ink,
        valign: "middle",
      },
      headStyles: {
        cellPadding: { top: 6.5, right: 6, bottom: 6.5, left: 6 },
        fillColor: pdfColors.forestDeep,
        fontStyle: "bold",
        textColor: pdfColors.white,
        lineWidth: 0,
      },
      footStyles: {
        cellPadding: { top: 6, right: 6, bottom: 6, left: 6 },
        fillColor: pdfColors.forestTint,
        fontStyle: "bold",
        textColor: pdfColors.forestDeep,
        lineColor: pdfColors.forestDeep,
        lineWidth: { top: 0.8, bottom: 0.8, left: 0, right: 0 },
      },
      alternateRowStyles: {
        fillColor: pdfColors.paperAlt,
      },
      didParseCell: (data: CellHookData) => {
        const column = table.columns[data.column.index];
        const isNumericCol = Boolean(column?.format && column.format !== "text");
        if ((data.section === "head" || data.section === "foot") && isNumericCol) {
          data.cell.styles.halign = "right";
        }

        if (!isFinalPriceTable || data.column.index !== finalColumnIndex) {
          return;
        }

        if (data.section === "body") {
          data.cell.styles.fillColor = pdfColors.champagneTint;
          data.cell.styles.fontStyle = "bold";
          data.cell.styles.textColor = pdfColors.forestDeep;
        }
      },
      didDrawCell: (data: CellHookData) => {
        if (
          !isFinalPriceTable ||
          data.section !== "head" ||
          data.column.index !== finalColumnIndex
        ) {
          return;
        }

        document.setDrawColor(...pdfColors.goldMuted);
        document.setLineWidth(1.2);
        document.line(
          data.cell.x,
          data.cell.y + data.cell.height,
          data.cell.x + data.cell.width,
          data.cell.y + data.cell.height,
        );
      },
    });

    startY = (document.lastAutoTable?.finalY ?? startY) + 24;
  });

  if (includeApproval) {
    drawApprovalBlock(document, startY + 4, contentWidth);
  }
}

function drawPageChrome(
  document: jsPDF,
  chromeMeta: {
    subtitle: string;
    rightLabel: string;
    rightValue: string;
  },
  logoDataUrl: string | null,
  generatedAt: string,
): void {
  const pageCount = document.getNumberOfPages();
  const pageWidth = document.internal.pageSize.getWidth();
  const pageHeight = document.internal.pageSize.getHeight();
  const displayRightValue = truncateWithEllipsis(chromeMeta.rightValue || "-", 44);

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    document.setPage(pageNumber);
    const textX = logoDataUrl ? margin + 40 : margin;

    if (logoDataUrl) {
      // Source PNG is 818 x 1024 (aspect ratio 0.799 -> 30pt x 37.5pt).
      document.addImage(logoDataUrl, "PNG", margin, 14, 30, 37.5);
    }

    document.setTextColor(...pdfColors.forestDeep);
    document.setFont("helvetica", "bold");
    document.setFontSize(10);
    document.text("GHANIYA TOUR & TRAVEL", textX, 28);
    document.setTextColor(...pdfColors.secondaryInk);
    document.setFont("helvetica", "normal");
    document.setFontSize(7.5);
    document.text(chromeMeta.subtitle, textX, 40);

    document.setTextColor(...pdfColors.subtleInk);
    document.setFont("helvetica", "bold");
    document.setFontSize(6.8);
    document.text(chromeMeta.rightLabel, pageWidth - margin, 21, { align: "right" });
    document.setTextColor(...pdfColors.ink);
    document.setFont("helvetica", "bold");
    document.setFontSize(8.5);
    document.text(displayRightValue, pageWidth - margin, 34, {
      align: "right",
      maxWidth: 260,
    });
    document.setTextColor(...pdfColors.subtleInk);
    document.setFont("helvetica", "normal");
    document.setFontSize(7);
    document.text(`Dicetak ${generatedAt}`, pageWidth - margin, 45, { align: "right" });

    document.setDrawColor(...pdfColors.forestDeep);
    document.setLineWidth(1.2);
    document.line(margin, headerBottom, pageWidth - margin, headerBottom);

    document.setDrawColor(...pdfColors.goldMuted);
    document.setLineWidth(0.45);
    document.line(margin, headerBottom + 2.5, pageWidth - margin, headerBottom + 2.5);

    document.setDrawColor(...pdfColors.hairline);
    document.setLineWidth(0.45);
    document.line(
      margin,
      pageHeight - footerTopOffset + 4,
      pageWidth - margin,
      pageHeight - footerTopOffset + 4,
    );
    document.setTextColor(...pdfColors.subtleInk);
    document.setFont("helvetica", "normal");
    document.setFontSize(7);
    document.text(
      "Internal · Ghaniya Tour & Travel",
      margin,
      pageHeight - 16,
    );
    document.text(
      `Halaman ${pageNumber} dari ${pageCount}`,
      pageWidth - margin,
      pageHeight - 16,
      { align: "right" },
    );
  }
}

export async function buildPricingWorksheetPdfDocument(
  item: PackagePricingWorksheet,
  options: PdfBuildOptions = {},
): Promise<jsPDF> {
  const [{ jsPDF }, autoTableModule, resolvedLogo] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    options.logoDataUrl !== undefined ? Promise.resolve(options.logoDataUrl) : loadLogoDataUrl(),
  ]);
  const autoTable = autoTableModule.default;
  const document = new jsPDF({
    orientation: "landscape",
    unit: "pt",
    format: "a4",
  }) as PdfDocumentWithTable;
  const generatedAt = formatGeneratedTimestamp(options.generatedAt);

  document.setProperties({
    title: item.title,
    subject: "Kalkulasi Harga Paket Umrah",
    author: "Ghaniya Tour & Travel",
    creator: "GTT Ops",
  });

  drawSummaryPage(document, autoTable, item);

  const tables = buildWorksheetExportTables(item);
  const detailTables = tables.filter(
    (table) =>
      !table.title.toLowerCase().includes("asumsi") &&
      !table.title.toLowerCase().includes("konversi"),
  );
  const conversionTables = tables.filter((table) =>
    table.title.toLowerCase().includes("konversi"),
  );

  renderTableGroup(
    document,
    autoTable,
    item,
    "Rincian Biaya per Pax",
    "KOMPONEN BIAYA",
    detailTables,
  );
  renderTableGroup(
    document,
    autoTable,
    item,
    "Konversi & Harga Akhir",
    "KONVERSI & PERSETUJUAN",
    conversionTables,
    true,
  );

  drawPageChrome(
    document,
    {
      subtitle: "Costing Sheet · Paket Umrah",
      rightLabel: "KODE",
      rightValue: item.code || "-",
    },
    resolvedLogo,
    generatedAt,
  );

  return document;
}

export async function exportPricingWorksheetPdf(
  item: PackagePricingWorksheet,
): Promise<void> {
  const document = await buildPricingWorksheetPdfDocument(item);
  document.save(getPricingExportFilename(item, "pdf"));
}

function drawComparisonLedgerStrip(
  document: jsPDF,
  entries: Array<{ item: PackagePricingWorksheet; quadPrice: number }>,
  startY: number,
  contentWidth: number,
): number {
  const sortedByQuad = [...entries].sort((a, b) => a.quadPrice - b.quadPrice);
  const lowest = sortedByQuad[0];
  const highest = sortedByQuad[sortedByQuad.length - 1];
  const averageQuad = Math.round(
    entries.reduce((sum, entry) => sum + entry.quadPrice, 0) / entries.length,
  );

  const cells = [
    {
      label: "TOTAL PAKET",
      value: `${entries.length} paket`,
      caption: "Tersimpan",
      highlight: false,
    },
    {
      label: "QUAD TERMURAH",
      value: formatIdr(lowest.quadPrice),
      caption: lowest.item.title,
      highlight: true,
    },
    {
      label: "QUAD TERTINGGI",
      value: formatIdr(highest.quadPrice),
      caption: highest.item.title,
      highlight: false,
    },
    {
      label: "RATA-RATA QUAD",
      value: formatIdr(averageQuad),
      caption: "Per pax",
      highlight: false,
    },
  ];

  const colWidth = contentWidth / cells.length;
  const stripHeight = 64;
  const maxTextWidth = colWidth - 22;

  cells.forEach((cell, index) => {
    const x = margin + index * colWidth;

    if (cell.highlight) {
      document.setFillColor(...pdfColors.forestTint);
      document.rect(x, startY, colWidth, stripHeight, "F");
    }

    if (index > 0) {
      document.setDrawColor(...pdfColors.hairline);
      document.setLineWidth(0.45);
      document.line(x, startY + 8, x, startY + stripHeight - 8);
    }

    document.setTextColor(...(cell.highlight ? pdfColors.forestDeep : pdfColors.secondaryInk));
    document.setFont("helvetica", "bold");
    document.setFontSize(7.5);
    document.text(cell.label, x + 11, startY + 18);

    document.setTextColor(...(cell.highlight ? pdfColors.forestDeep : pdfColors.ink));
    document.setFont("helvetica", "bold");
    const fontSize = fitSingleLineFontSize(
      document,
      cell.value,
      maxTextWidth,
      [12.5, 11, 9.5],
    );
    document.setFontSize(fontSize);
    document.text(cell.value, x + 11, startY + 37, { maxWidth: maxTextWidth });

    document.setTextColor(...pdfColors.subtleInk);
    document.setFont("helvetica", "normal");
    document.setFontSize(7);
    document.text(fitTextToMaxWidth(document, cell.caption, maxTextWidth), x + 11, startY + 52);
  });

  document.setDrawColor(...pdfColors.forestDeep);
  document.setLineWidth(1.2);
  document.line(margin, startY, margin + contentWidth, startY);

  document.setDrawColor(...pdfColors.hairline);
  document.setLineWidth(0.6);
  document.line(margin, startY + stripHeight, margin + contentWidth, startY + stripHeight);

  return startY + stripHeight;
}

export async function buildPricingComparisonPdfDocument(
  items: PackagePricingWorksheet[],
  options: PdfBuildOptions = {},
): Promise<jsPDF> {
  if (items.length < 2) {
    throw new Error("Minimal 2 kalkulasi diperlukan untuk export perbandingan.");
  }

  const [{ jsPDF }, autoTableModule, resolvedLogo] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    options.logoDataUrl !== undefined ? Promise.resolve(options.logoDataUrl) : loadLogoDataUrl(),
  ]);
  const autoTable = autoTableModule.default;
  const document = new jsPDF({
    orientation: "landscape",
    unit: "pt",
    format: "a4",
  }) as PdfDocumentWithTable;
  const generatedAt = formatGeneratedTimestamp(options.generatedAt);
  const pageWidth = document.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin * 2;

  document.setProperties({
    title: "Perbandingan Kalkulasi Harga Paket",
    subject: "Perbandingan Beberapa Kalkulasi Harga Paket Umrah",
    author: "Ghaniya Tour & Travel",
    creator: "GTT Ops",
  });

  const computedEntries = items.map((item) => {
    const result = calculatePackagePricing(item.calculation);
    return {
      item,
      result,
      quadPrice: Math.round(result.rooms.quad.finalPackageIdr),
    };
  });

  const summaryStartY = drawPageTitleBlock(
    document,
    "Perbandingan Kalkulasi Harga Paket",
    contentWidth,
    "PERBANDINGAN PAKET",
  );

  const summaryBottom = drawComparisonLedgerStrip(
    document,
    computedEntries,
    summaryStartY - 8,
    contentWidth,
  );

  const comparisonStartY = summaryBottom + 22;
  drawSectionTitle(
    document,
    `Matriks Perbandingan (${items.length} Paket)`,
    comparisonStartY,
  );

  const comparisonTable: ExportTable = {
    title: "Matriks Perbandingan",
    columns: [
      { label: "Paket", width: 26 },
      { label: "Pax / Durasi", width: 14 },
      { label: "Maskapai & Hotel", width: 24 },
      { label: "Kurs IDR", format: "idr", width: 14 },
      { label: "Quint", format: "idr", width: 17 },
      { label: "Quad", format: "idr", width: 17 },
      { label: "Triple", format: "idr", width: 17 },
      { label: "Double", format: "idr", width: 17 },
      { label: "Margin", format: "idr", width: 16 },
    ],
    rows: [],
  };

  const bodyRows = computedEntries.map(({ item, result }) => {
    const visibleHotels = item.calculation.hotels
      .slice(0, 2)
      .map((hotel) => `${hotel.city}: ${hotel.name}`)
      .join(" · ");
    const extraHotelsCount = Math.max(0, item.calculation.hotels.length - 2);
    const hotelsText =
      extraHotelsCount > 0
        ? `${truncateWithEllipsis(visibleHotels, 40)} (+${extraHotelsCount} hotel)`
        : truncateWithEllipsis(visibleHotels || "-", 48);

    return [
      `${truncateWithEllipsis(item.title, 42)}\n(${truncateWithEllipsis(item.code, 38)})`,
      `${formatDecimal(item.calculation.totalPax, 0)} pax\n${item.calculation.programNights}M / ${item.calculation.programDays}H`,
      `${truncateWithEllipsis(item.calculation.airline || "-", 32)}\n${hotelsText}`,
      formatIdr(item.calculation.idrPerUsd),
      formatIdr(Math.round(result.rooms.quint.finalPackageIdr)),
      formatIdr(Math.round(result.rooms.quad.finalPackageIdr)),
      formatIdr(Math.round(result.rooms.triple.finalPackageIdr)),
      formatIdr(Math.round(result.rooms.double.finalPackageIdr)),
      formatIdr(Math.round(item.calculation.marginIdr)),
    ];
  });

  const average = (selector: (entry: (typeof computedEntries)[number]) => number) =>
    Math.round(
      computedEntries.reduce((sum, entry) => sum + selector(entry), 0) / computedEntries.length,
    );

  const footerRow = [
    `Rata-rata (${items.length} Paket)`,
    `${formatDecimal(average((entry) => entry.item.calculation.totalPax), 0)} pax`,
    "—",
    formatIdr(average((entry) => entry.item.calculation.idrPerUsd)),
    formatIdr(average((entry) => entry.result.rooms.quint.finalPackageIdr)),
    formatIdr(average((entry) => entry.result.rooms.quad.finalPackageIdr)),
    formatIdr(average((entry) => entry.result.rooms.triple.finalPackageIdr)),
    formatIdr(average((entry) => entry.result.rooms.double.finalPackageIdr)),
    formatIdr(average((entry) => entry.item.calculation.marginIdr)),
  ];

  const quadColumnIndex = 5;

  autoTable(document, {
    startY: comparisonStartY + 12,
    head: [comparisonTable.columns.map((column) => column.label)],
    body: bodyRows,
    foot: [footerRow],
    columnStyles: buildProportionalColumnStyles(comparisonTable, contentWidth),
    margin: {
      top: contentTop,
      left: margin,
      right: margin,
      bottom: footerTopOffset,
    },
    tableWidth: contentWidth,
    theme: "plain",
    showHead: "everyPage",
    showFoot: "lastPage",
    rowPageBreak: "avoid",
    styles: {
      cellPadding: { top: 5.5, right: 5.5, bottom: 5.5, left: 5.5 },
      font: "helvetica",
      fontSize: 7.3,
      lineColor: pdfColors.hairline,
      lineWidth: { bottom: 0.35, top: 0, left: 0, right: 0 },
      overflow: "linebreak",
      textColor: pdfColors.ink,
      valign: "middle",
    },
    headStyles: {
      cellPadding: { top: 6.5, right: 5.5, bottom: 6.5, left: 5.5 },
      fillColor: pdfColors.forestDeep,
      fontStyle: "bold",
      textColor: pdfColors.white,
      lineWidth: 0,
    },
    footStyles: {
      cellPadding: { top: 6, right: 5.5, bottom: 6, left: 5.5 },
      fillColor: pdfColors.forestTint,
      fontStyle: "bold",
      textColor: pdfColors.forestDeep,
      lineColor: pdfColors.forestDeep,
      lineWidth: { top: 0.8, bottom: 0.8, left: 0, right: 0 },
    },
    alternateRowStyles: {
      fillColor: pdfColors.paperAlt,
    },
    didParseCell: (data: CellHookData) => {
      const column = comparisonTable.columns[data.column.index];
      const isNumericCol = Boolean(column?.format && column.format !== "text");
      if ((data.section === "head" || data.section === "foot") && isNumericCol) {
        data.cell.styles.halign = "right";
      }

      if (data.column.index !== quadColumnIndex) {
        return;
      }

      if (data.section === "body") {
        data.cell.styles.fillColor = pdfColors.champagneTint;
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.textColor = pdfColors.forestDeep;
      }
    },
    didDrawCell: (data: CellHookData) => {
      if (data.section !== "head" || data.column.index !== quadColumnIndex) {
        return;
      }

      document.setDrawColor(...pdfColors.goldMuted);
      document.setLineWidth(1.2);
      document.line(
        data.cell.x,
        data.cell.y + data.cell.height,
        data.cell.x + data.cell.width,
        data.cell.y + data.cell.height,
      );
    },
  });

  drawPageChrome(
    document,
    {
      subtitle: "Perbandingan Paket Umrah",
      rightLabel: "PAKET",
      rightValue: `${items.length} worksheet`,
    },
    resolvedLogo,
    generatedAt,
  );

  return document;
}

export async function exportPricingComparisonPdf(
  items: PackagePricingWorksheet[],
): Promise<void> {
  const document = await buildPricingComparisonPdfDocument(items);
  document.save(getPricingComparisonExportFilename(items.length));
}
