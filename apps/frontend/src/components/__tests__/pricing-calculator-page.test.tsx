import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PricingCalculatorScreen } from "../../pages/pricing-calculator-page";
import {
  createDefaultPackagePricingCalculation,
  type PackagePricingWorksheet,
} from "../../shared/package-pricing";
import { ThemeProvider } from "../../theme/theme-provider";

const backendMocks = vi.hoisted(() => ({
  fetchPricingWorksheetsFromBackend: vi.fn(),
  createPricingWorksheetInBackend: vi.fn(),
  updatePricingWorksheetInBackend: vi.fn(),
  deletePricingWorksheetInBackend: vi.fn(),
}));

const exportMocks = vi.hoisted(() => ({
  exportPricingWorksheetPdf: vi.fn(),
  exportPricingWorksheetExcel: vi.fn(),
  exportPricingComparisonPdf: vi.fn(),
}));

vi.mock("../../hooks/use-pricing-calculations-backend", () => backendMocks);
vi.mock("../../pages/pricing-calculator/helpers/pricing-export", () => exportMocks);

function makeWorksheet(
  overrides: Partial<PackagePricingWorksheet> & { id: string; code: string; title: string },
): PackagePricingWorksheet {
  const baseCalc = createDefaultPackagePricingCalculation();

  return {
    notes: "Catatan default",
    calculation: {
      ...baseCalc,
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

function renderPricingPage(initialWorksheets: PackagePricingWorksheet[]) {
  let store = initialWorksheets.map((item) => structuredClone(item));

  backendMocks.fetchPricingWorksheetsFromBackend.mockImplementation(async () =>
    store.map((item) => structuredClone(item)),
  );
  backendMocks.createPricingWorksheetInBackend.mockImplementation(async (payload) => {
    const created: PackagePricingWorksheet = {
      id: `pw-${store.length + 10}`,
      code: payload.code,
      title: payload.title,
      notes: payload.notes ?? "",
      calculation: structuredClone(payload.calculation),
      createdAt: "2026-12-27T10:00:00.000Z",
      updatedAt: "2026-12-27T10:00:00.000Z",
    };
    store = [...store, created];
    return structuredClone(created);
  });
  backendMocks.updatePricingWorksheetInBackend.mockImplementation(async (worksheetId, payload) => {
    const current = store.find((item) => item.id === worksheetId);
    if (!current) {
      throw new Error("Worksheet tidak ditemukan");
    }
    const updated: PackagePricingWorksheet = {
      ...current,
      code: payload.code ?? current.code,
      title: payload.title ?? current.title,
      notes: payload.notes ?? current.notes,
      calculation: payload.calculation ? structuredClone(payload.calculation) : current.calculation,
      updatedAt: "2026-12-27T11:00:00.000Z",
    };
    store = store.map((item) => (item.id === worksheetId ? updated : item));
    return structuredClone(updated);
  });
  backendMocks.deletePricingWorksheetInBackend.mockImplementation(async (worksheetId) => {
    store = store.filter((item) => item.id !== worksheetId);
  });

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <PricingCalculatorScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );

  return { queryClient };
}

describe("PricingCalculatorScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    exportMocks.exportPricingWorksheetPdf.mockResolvedValue(undefined);
    exportMocks.exportPricingWorksheetExcel.mockResolvedValue(undefined);
    exportMocks.exportPricingComparisonPdf.mockResolvedValue(undefined);
  });

  it("manages multiple saved worksheets, searchable switcher by code, and comparison library", async () => {
    const worksheets = [
      makeWorksheet({
        id: "pw-1",
        code: "paket-reguler-1",
        title: "Paket Reguler Muharram",
        updatedAt: "2026-12-27T09:00:00.000Z",
      }),
      makeWorksheet({
        id: "pw-2",
        code: "paket-vip-ramadhan",
        title: "Paket VIP Ramadhan",
        updatedAt: "2026-12-27T10:30:00.000Z",
        calculation: {
          ...makeWorksheet({ id: "tmp", code: "tmp", title: "tmp" }).calculation,
          marginIdr: 5000000,
        },
      }),
    ];

    renderPricingPage(worksheets);

    expect(
      await screen.findByDisplayValue("Paket Reguler Muharram"),
    ).toBeInTheDocument();

    const switcher = screen.getByRole("button", { name: "Pilih worksheet kalkulasi" });
    fireEvent.click(switcher);
    const searchCombo = screen.getByRole("combobox", {
      name: "Cari judul atau kode worksheet...",
    });
    fireEvent.change(searchCombo, { target: { value: "paket-vip-ramadhan" } });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    fireEvent.click(screen.getByRole("option", { name: /Paket VIP Ramadhan/i }));

    expect(await screen.findByDisplayValue("Paket VIP Ramadhan")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Semua Kalkulasi/i }));
    expect(screen.getByText(/Menampilkan/i)).toHaveTextContent("Menampilkan 2 dari 2 kalkulasi");

    const librarySearch = screen.getByLabelText("Cari kalkulasi tersimpan");
    fireEvent.change(librarySearch, { target: { value: "Reguler" } });
    expect(screen.getByText(/Menampilkan/i)).toHaveTextContent("Menampilkan 1 dari 2 kalkulasi");

    fireEvent.click(screen.getByRole("button", { name: "Bersihkan pencarian" }));
    expect(screen.getByText(/Menampilkan/i)).toHaveTextContent("Menampilkan 2 dari 2 kalkulasi");

    const comparisonBtn = screen.getByRole("button", {
      name: /Export PDF Perbandingan \(2\)/i,
    });
    fireEvent.click(comparisonBtn);

    await waitFor(() => {
      expect(exportMocks.exportPricingComparisonPdf).toHaveBeenCalledTimes(1);
    });
    expect(exportMocks.exportPricingComparisonPdf.mock.calls[0]?.[0]).toHaveLength(2);
    expect(
      await screen.findByText(/PDF perbandingan \(2 paket\) berhasil diunduh/i),
    ).toBeInTheDocument();
  });

  it("validates duplicate code inline, saves trimmed PATCH payload, and clears dirty state", async () => {
    const worksheets = [
      makeWorksheet({ id: "pw-1", code: "paket-1", title: "Paket Satu" }),
      makeWorksheet({ id: "pw-2", code: "paket-2", title: "Paket Dua" }),
    ];

    renderPricingPage(worksheets);
    const titleInput = await screen.findByLabelText("Judul Kalkulasi");
    const codeInput = screen.getByLabelText("Kode Worksheet");

    const saveBtn = screen.getByRole("button", { name: "Simpan" });
    expect(saveBtn).toBeDisabled();

    fireEvent.change(codeInput, { target: { value: "PAKET-2" } });
    expect(
      screen.getByText("Kode sudah dipakai worksheet lain. Gunakan kode unik."),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/sudah dipakai worksheet lain/i);
    expect(saveBtn).toBeDisabled();

    fireEvent.change(codeInput, { target: { value: "  paket-1-revisi  " } });
    fireEvent.change(titleInput, { target: { value: "  Paket Satu Final  " } });

    expect(saveBtn).toBeEnabled();
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(backendMocks.updatePricingWorksheetInBackend).toHaveBeenCalledWith(
        "pw-1",
        expect.objectContaining({
          code: "paket-1-revisi",
          title: "Paket Satu Final",
        }),
      );
    });

    expect(
      await screen.findByText('Worksheet "Paket Satu Final" berhasil disimpan.'),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Simpan" })).toBeDisabled();
  });

  it("protects unsaved changes when switching worksheets and adding new worksheets", async () => {
    const worksheets = [
      makeWorksheet({ id: "pw-1", code: "paket-1", title: "Paket Satu" }),
      makeWorksheet({ id: "pw-2", code: "paket-2", title: "Paket Dua" }),
    ];

    renderPricingPage(worksheets);
    const titleInput = await screen.findByLabelText("Judul Kalkulasi");
    fireEvent.change(titleInput, { target: { value: "Paket Satu Diubah" } });

    const switcher = screen.getByRole("button", { name: "Pilih worksheet kalkulasi" });
    fireEvent.click(switcher);
    fireEvent.click(screen.getByRole("option", { name: /Paket Dua/i }));

    const dialog = await screen.findByRole("dialog", { name: "Perubahan belum disimpan" });
    fireEvent.click(within(dialog).getByRole("button", { name: /Simpan & Lanjutkan/i }));

    await waitFor(() => {
      expect(backendMocks.updatePricingWorksheetInBackend).toHaveBeenCalledWith(
        "pw-1",
        expect.objectContaining({ title: "Paket Satu Diubah" }),
      );
    });
    expect(await screen.findByDisplayValue("Paket Dua")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Judul Kalkulasi"), {
      target: { value: "Draft Yang Akan Dibuang" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Tambah Worksheet" }));

    const secondDialog = await screen.findByRole("dialog", {
      name: "Perubahan belum disimpan",
    });
    fireEvent.click(
      within(secondDialog).getByRole("button", { name: /Lanjutkan Tanpa Simpan/i }),
    );

    await waitFor(() => {
      expect(backendMocks.createPricingWorksheetInBackend).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByDisplayValue("Kalkulasi Baru")).toBeInTheDocument();
  });

  it("preserves active dirty draft when deleting another worksheet and disables delete on the last one", async () => {
    const worksheets = [
      makeWorksheet({ id: "pw-1", code: "paket-1", title: "Paket Satu" }),
      makeWorksheet({ id: "pw-2", code: "paket-2", title: "Paket Dua" }),
    ];

    renderPricingPage(worksheets);
    const titleInput = await screen.findByLabelText("Judul Kalkulasi");
    fireEvent.change(titleInput, { target: { value: "Paket Satu Draft Aktif" } });

    fireEvent.click(screen.getByRole("tab", { name: /Semua Kalkulasi/i }));
    const deleteButtons = screen.getAllByRole("button", { name: "Hapus Paket Dua" });
    fireEvent.click(deleteButtons[0]);

    const deleteDialog = await screen.findByRole("dialog", { name: "Hapus worksheet?" });
    fireEvent.click(
      within(deleteDialog).getByRole("button", { name: "Hapus Worksheet" }),
    );

    await waitFor(() => {
      expect(backendMocks.deletePricingWorksheetInBackend).toHaveBeenCalledWith("pw-2");
    });

    fireEvent.click(screen.getByRole("tab", { name: /Editor Aktif/i }));
    expect(await screen.findByDisplayValue("Paket Satu Draft Aktif")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Hapus worksheet Paket Satu Draft Aktif" }),
    ).toBeDisabled();
  });

  it("exports single PDF, per-row PDF, and Excel with unsaved-draft reminder when dirty", async () => {
    const worksheets = [
      makeWorksheet({ id: "pw-1", code: "paket-1", title: "Paket Satu" }),
      makeWorksheet({ id: "pw-2", code: "paket-2", title: "Paket Dua" }),
    ];

    renderPricingPage(worksheets);
    await screen.findByDisplayValue("Paket Satu");

    fireEvent.click(screen.getByRole("button", { name: "Export PDF (.pdf)" }));
    await waitFor(() => {
      expect(exportMocks.exportPricingWorksheetPdf).toHaveBeenCalledWith(
        expect.objectContaining({ id: "pw-1", title: "Paket Satu" }),
      );
    });
    expect(await screen.findByText("PDF berhasil diunduh.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Judul Kalkulasi"), {
      target: { value: "Paket Satu Draft Export" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Export Excel (.xlsx)" }));
    await waitFor(() => {
      expect(exportMocks.exportPricingWorksheetExcel).toHaveBeenCalledWith(
        expect.objectContaining({ id: "pw-1", title: "Paket Satu Draft Export" }),
      );
    });
    expect(
      await screen.findByText(/Excel diunduh \(draft aktif belum disimpan\)/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Semua Kalkulasi/i }));
    const rowPdfButtons = screen.getAllByRole("button", { name: "Export PDF Paket Dua" });
    fireEvent.click(rowPdfButtons[0]);

    await waitFor(() => {
      expect(exportMocks.exportPricingWorksheetPdf).toHaveBeenCalledWith(
        expect.objectContaining({ id: "pw-2", title: "Paket Dua" }),
      );
    });
  });
});
