import assert from "node:assert/strict";
import { describe } from "vitest";
import {
  buildPricingComparisonPdfDocument,
  buildPricingWorksheetPdfDocument,
  buildWorksheetExcelData,
  buildWorksheetExportTables,
  getPricingComparisonExportFilename,
  getPricingExportFilename,
} from "../pages/pricing-calculator/helpers/pricing-export.js";
import {
  buildWorksheetComparableSnapshot,
  createDuplicateWorksheetPayload,
  createUniqueWorksheetDraftPayload,
  PRICING_FIELD_LIMITS,
  validateWorksheetDraft,
} from "../pages/pricing-calculator/helpers/pricing-worksheet-helpers.js";
import {
  createDefaultPackagePricingCalculation,
  type PackagePricingWorksheet,
} from "../shared/package-pricing.js";
import { runCase } from "../test/run-case.js";

function createSampleWorksheet(
  overrides: Partial<PackagePricingWorksheet> = {},
): PackagePricingWorksheet {
  const baseCalc = createDefaultPackagePricingCalculation();

  return {
    id: "pw-1",
    code: "paket-1-umrah-ichwan",
    title: "Paket 1 Umrah Ichwan Muharram",
    notes: "Catatan worksheet standar untuk pengujian export.",
    calculation: {
      ...baseCalc,
      airline: "Saudia",
      hotels: [
        {
          city: "Makkah",
          name: "SOFWAH TOWER",
          starRating: 5,
          nights: 4,
          roomRatesSar: { quint: 0, quad: 1500, triple: 1300, double: 1100 },
        },
        {
          city: "Madinah",
          name: "AL AQEEQ",
          starRating: 5,
          nights: 4,
          roomRatesSar: { quint: 0, quad: 1025, triple: 925, double: 725 },
        },
      ],
      costsSar: [
        { label: "Visa", amountSar: 450, mode: "perPax" },
        { label: "Bis", amountSar: 2500, mode: "groupDividedByPax" },
      ],
      feeMarketingIdr: 3000000,
      marginIdr: 2000000,
    },
    createdAt: "2026-12-27T08:00:00.000Z",
    updatedAt: "2026-12-27T09:00:00.000Z",
    ...overrides,
  };
}

function assertValidPdfHeader(pdfBytes: ArrayBuffer) {
  const header = new TextDecoder().decode(new Uint8Array(pdfBytes.slice(0, 5)));
  assert.equal(header, "%PDF-");
  assert.ok(pdfBytes.byteLength > 1000);
}

describe("pricing-export and worksheet helpers", () => {
  runCase("builds safe filenames and fallback cost rows when costsSar is empty", () => {
    const emptyCostWorksheet = createSampleWorksheet({
      code: "Paket Khusus Ramadhan / VIP #1",
      calculation: {
        ...createSampleWorksheet().calculation,
        costsSar: [],
      },
    });

    assert.equal(
      getPricingExportFilename(emptyCostWorksheet, "pdf"),
      "paket-khusus-ramadhan-vip-1.pdf",
    );
    assert.equal(
      getPricingExportFilename(emptyCostWorksheet, "xlsx"),
      "paket-khusus-ramadhan-vip-1.xlsx",
    );
    assert.equal(
      getPricingComparisonExportFilename(3),
      "perbandingan-kalkulasi-paket-3-paket.pdf",
    );

    const tables = buildWorksheetExportTables(emptyCostWorksheet);
    const costTable = tables.find((table) =>
      table.title.toLowerCase().includes("biaya layanan"),
    );
    assert.ok(costTable);
    assert.deepEqual(costTable.rows, [["Belum ada biaya layanan SAR", "-", 0, 0]]);

    const excelData = buildWorksheetExcelData(emptyCostWorksheet);
    assert.ok(excelData.rows.length > 10);
    assert.ok(excelData.columns.length >= 7);
  });

  runCase("generates valid multi-page PDF for standard and stress-case worksheets", async () => {
    const standard = createSampleWorksheet();
    const standardDoc = await buildPricingWorksheetPdfDocument(standard, {
      logoDataUrl: null,
      generatedAt: "27 Des 2026 17.00",
    });

    assert.ok(standardDoc.getNumberOfPages() >= 3);
    assertValidPdfHeader(standardDoc.output("arraybuffer"));
    const standardRaw = standardDoc.output();
    assert.ok(standardRaw.includes("Harga Akhir Paket per Pax"));
    assert.ok(standardRaw.includes("Proyeksi Grup"));
    assert.ok(standardRaw.includes("Total Hotel"));
    assert.ok(standardRaw.includes("Total Layanan"));
    assert.ok(standardRaw.includes("DISUSUN OLEH"));
    assert.ok(standardRaw.includes("DISETUJUI PIMPINAN"));
    assert.ok(standardRaw.includes("Internal · Ghaniya Tour & Travel"));

    const emptyNotesWorksheet = createSampleWorksheet({ id: "pw-nonotes", notes: "   " });
    const emptyNotesDoc = await buildPricingWorksheetPdfDocument(emptyNotesWorksheet, {
      logoDataUrl: null,
      generatedAt: "27 Des 2026 17.02",
    });
    assert.equal(emptyNotesDoc.output().includes("(Catatan) Tj"), false);

    const realisticTwelveCosts = createSampleWorksheet({
      id: "pw-12",
      calculation: {
        ...createSampleWorksheet().calculation,
        costsSar: Array.from({ length: 12 }, (_, index) => ({
          label: `Layanan ${index + 1}`,
          amountSar: 100 + index * 25,
          mode: index % 3 === 0 ? ("groupDividedByPax" as const) : ("perPax" as const),
        })),
      },
    });
    const twelveCostDoc = await buildPricingWorksheetPdfDocument(realisticTwelveCosts, {
      logoDataUrl: null,
      generatedAt: "27 Des 2026 18.05",
    });
    assert.equal(twelveCostDoc.getNumberOfPages(), 3);
    assertValidPdfHeader(twelveCostDoc.output("arraybuffer"));

    const expandedFourteenCosts = createSampleWorksheet({
      id: "pw-14",
      calculation: {
        ...realisticTwelveCosts.calculation,
        hotels: [
          ...realisticTwelveCosts.calculation.hotels,
          {
            city: "Jeddah",
            name: "HILAL HOTEL",
            starRating: 4,
            nights: 1,
            roomRatesSar: { quint: 0, quad: 600, triple: 500, double: 400 },
          },
        ],
        costsSar: [
          ...realisticTwelveCosts.calculation.costsSar,
          { label: "Layanan 13", amountSar: 50, mode: "perPax" as const },
          { label: "Layanan 14", amountSar: 75, mode: "perPax" as const },
        ],
      },
    });
    const fourteenCostDoc = await buildPricingWorksheetPdfDocument(expandedFourteenCosts, {
      logoDataUrl: null,
      generatedAt: "27 Des 2026 18.06",
    });
    assert.equal(fourteenCostDoc.getNumberOfPages(), 4);
    assert.ok(fourteenCostDoc.output().includes("Biaya Layanan per Pax"));
    assertValidPdfHeader(fourteenCostDoc.output("arraybuffer"));

    const stress = createSampleWorksheet({
      id: "pw-stress",
      code: "paket-umrah-eksklusif-syawal-ramadhan-panjang-sekali-copy-2-copy-3-copy-4-copy-5-final-revisi",
      title:
        "Paket Umrah VIP Eksklusif Akhir Ramadhan & Awal Syawal Dengan Kereta Cepat Haramain Plus Thaif",
      notes:
        "Catatan panjang untuk memastikan pemecahan baris catatan internal berjalan baik di halaman ringkasan tanpa terpotong di margin bawah halaman PDF landscape.",
      calculation: {
        ...createSampleWorksheet().calculation,
        airline: "Saudi Arabian Airlines Charter Full Service + Domestic Connector",
        idrPerUsd: 24500,
        ticketUsd: 2800,
        feeMarketingIdr: 12000000,
        marginIdr: 18000000,
        costsSar: [],
      },
    });

    const stressDoc = await buildPricingWorksheetPdfDocument(stress, {
      logoDataUrl: null,
      generatedAt: "27 Des 2026 17.05",
    });

    assert.ok(stressDoc.getNumberOfPages() >= 3);
    assertValidPdfHeader(stressDoc.output("arraybuffer"));
  });

  runCase("generates comparison PDF for multiple worksheets and rejects fewer than 2", async () => {
    const one = createSampleWorksheet({ id: "pw-1", code: "paket-a", title: "Paket A" });
    await assert.rejects(
      () =>
        buildPricingComparisonPdfDocument([one], {
          logoDataUrl: null,
          generatedAt: "27 Des 2026 17.10",
        }),
      /Minimal 2 kalkulasi/i,
    );

    const two = createSampleWorksheet({
      id: "pw-2",
      code: "paket-b",
      title: "Paket B Ekonomis",
      calculation: {
        ...one.calculation,
        marginIdr: 1000000,
      },
    });
    const three = createSampleWorksheet({
      id: "pw-3",
      code: "paket-c",
      title: "Paket C VIP",
      calculation: {
        ...one.calculation,
        marginIdr: 7500000,
      },
    });

    const four = createSampleWorksheet({
      id: "pw-4",
      code: "paket-d",
      title: "Paket D Hemat",
      calculation: {
        ...one.calculation,
        marginIdr: 500000,
      },
    });

    const comparisonDoc = await buildPricingComparisonPdfDocument([one, two, three, four], {
      logoDataUrl: null,
      generatedAt: "27 Des 2026 17.10",
    });

    assert.ok(comparisonDoc.getNumberOfPages() >= 1);
    assertValidPdfHeader(comparisonDoc.output("arraybuffer"));
    const comparisonRaw = comparisonDoc.output();
    assert.ok(comparisonRaw.includes("QUAD TERMURAH"));
    assert.ok(comparisonRaw.includes("Rata-rata \\(4 Paket\\)") || comparisonRaw.includes("Rata-rata (4 Paket)"));
  });

  runCase("handles unique titles, clamped duplicate codes, duplicate validation, and trimmed snapshots", () => {
    const existing: PackagePricingWorksheet[] = [
      createSampleWorksheet({ id: "pw-1", code: "kalkulasi-baru", title: "Kalkulasi Baru" }),
      createSampleWorksheet({ id: "pw-2", code: "kalkulasi-baru-2", title: "Kalkulasi Baru 2" }),
    ];

    const createdPayload = createUniqueWorksheetDraftPayload(existing);
    assert.equal(createdPayload.title, "Kalkulasi Baru 3");
    assert.equal(createdPayload.code, "kalkulasi-baru-3");

    const longSource = createSampleWorksheet({
      id: "pw-long",
      code: "a".repeat(PRICING_FIELD_LIMITS.code),
      title: "Paket Panjang ".repeat(15),
    });
    const duplicatedPayload = createDuplicateWorksheetPayload(longSource, [...existing, longSource]);
    assert.ok(duplicatedPayload.code.length <= PRICING_FIELD_LIMITS.code);
    assert.ok(duplicatedPayload.title.length <= PRICING_FIELD_LIMITS.title);
    assert.notEqual(duplicatedPayload.code, longSource.code);

    const collidingDraft = createSampleWorksheet({
      id: "pw-2",
      code: "KALKULASI-BARU",
      title: "Paket Valid",
    });
    const errors = validateWorksheetDraft(collidingDraft, existing);
    assert.ok(errors.some((error) => error.includes("sudah dipakai worksheet lain")));

    const untrimmed = createSampleWorksheet({
      code: "  paket-1-umrah-ichwan  ",
      title: "  Paket 1 Umrah Ichwan Muharram ",
      notes: "  Catatan  ",
      calculation: {
        ...createSampleWorksheet().calculation,
        airline: "  Saudia ",
      },
    });
    const trimmed = createSampleWorksheet({
      code: "paket-1-umrah-ichwan",
      title: "Paket 1 Umrah Ichwan Muharram",
      notes: "Catatan",
      calculation: {
        ...createSampleWorksheet().calculation,
        airline: "Saudia",
      },
    });
    assert.equal(
      buildWorksheetComparableSnapshot(untrimmed),
      buildWorksheetComparableSnapshot(trimmed),
    );
  });
});
