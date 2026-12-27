import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "../components/badge";
import { Button, IconButton } from "../components/button";
import { DataBoundary } from "../components/data-boundary";
import { DialogShell } from "../components/dialog-shell";
import { Icon } from "../components/icon";
import { PageHeader } from "../components/page-header";
import { PageLayout } from "../components/page-layout";
import { SectionHeader } from "../components/section-header";
import { SereneSelect } from "../components/serene-select";
import { Skeleton, SkeletonRegion } from "../components/skeleton";
import { ThemeToggleButton } from "../components/theme-toggle-button";
import {
  useCreatePricingWorksheetMutation,
  useDeletePricingWorksheetMutation,
  usePricingWorksheetsQuery,
  useUpdatePricingWorksheetMutation,
} from "../hooks/use-pricing-calculations-query";
import {
  calculatePackagePricing,
  createDefaultPackagePricingCalculation,
  roomTypeLabels,
  roomTypes,
  type PackagePricingWorksheet,
} from "../shared/package-pricing";
import {
  formatPricingDecimal,
  formatPricingIdr,
  formatPricingSar,
  formatPricingUsd,
  PricingCalculatorForm,
} from "./pricing-calculator/components/PricingCalculatorForm";
import { SavedWorksheetsPanel } from "./pricing-calculator/components/SavedWorksheetsPanel";
import {
  exportPricingComparisonPdf,
  exportPricingWorksheetExcel,
  exportPricingWorksheetPdf,
} from "./pricing-calculator/helpers/pricing-export";
import {
  buildWorksheetComparableSnapshot,
  createDuplicateWorksheetPayload,
  createUniqueWorksheetDraftPayload,
  formatWorksheetUpdatedAt,
  hasDuplicateWorksheetCode,
  PRICING_FIELD_LIMITS,
  sanitizeWorksheetPayload,
  validateWorksheetDraft,
} from "./pricing-calculator/helpers/pricing-worksheet-helpers";

type FeedbackState = {
  tone: "success" | "error" | "info";
  message: string;
};

type ActiveTab = "editor" | "list";

type PendingNavigation =
  | { type: "select"; nextId: string; openEditor?: boolean }
  | { type: "create" }
  | null;

function PricingWorkspaceSkeleton() {
  return (
    <SkeletonRegion label="Memuat kalkulasi harga paket…">
      <div className="space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Skeleton className="h-11 w-64 rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl lg:w-96" />
        </div>
        <div className="serene-section overflow-hidden p-0">
          <div className="grid divide-y divide-outline-variant/30 sm:grid-cols-2 sm:divide-y-0 sm:divide-x xl:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="space-y-2 p-4">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-7 w-32" />
                <Skeleton className="h-3 w-40" />
              </div>
            ))}
          </div>
        </div>
        <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_21.5rem]">
          <div className="serene-section space-y-6">
            <div className="grid gap-4 lg:grid-cols-2">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
            <Skeleton className="h-16 w-full" />
            <div className="border-t border-outline-variant/35 pt-6">
              <Skeleton className="mb-4 h-6 w-48" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[0, 1, 2, 3].map((index) => (
                  <Skeleton key={index} className="h-11 w-full" />
                ))}
              </div>
            </div>
          </div>
          <div className="serene-section divide-y divide-outline-variant/35 p-0">
            <div className="space-y-3 p-5">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-24 w-full" />
            </div>
            <div className="space-y-3 p-5">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function PricingCalculatorScreen() {
  const worksheetsQuery = usePricingWorksheetsQuery();
  const createMutation = useCreatePricingWorksheetMutation();
  const updateMutation = useUpdatePricingWorksheetMutation();
  const deleteMutation = useDeletePricingWorksheetMutation();

  const worksheets = useMemo(() => worksheetsQuery.data ?? [], [worksheetsQuery.data]);
  const [activeTab, setActiveTab] = useState<ActiveTab>("editor");
  const [selectedId, setSelectedId] = useState<string>("");
  const [draft, setDraft] = useState<PackagePricingWorksheet | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PackagePricingWorksheet | null>(null);
  const [pendingNavigation, setPendingNavigation] = useState<PendingNavigation>(null);

  const activeSavedWorksheet = useMemo(() => {
    if (worksheets.length === 0) {
      return null;
    }

    return worksheets.find((item) => item.id === selectedId) ?? worksheets[0];
  }, [selectedId, worksheets]);

  useEffect(() => {
    if (!activeSavedWorksheet) {
      setDraft(null);
      return;
    }

    setSelectedId((current) =>
      worksheets.some((item) => item.id === current) ? current : activeSavedWorksheet.id,
    );

    setDraft((currentDraft) => {
      if (!currentDraft || currentDraft.id !== activeSavedWorksheet.id) {
        return structuredClone(activeSavedWorksheet);
      }

      return currentDraft;
    });
  }, [activeSavedWorksheet, worksheets]);

  const activeItem = draft ?? activeSavedWorksheet;

  const isDirty = useMemo(() => {
    if (!activeItem || !activeSavedWorksheet) {
      return false;
    }

    return (
      buildWorksheetComparableSnapshot(activeItem) !==
      buildWorksheetComparableSnapshot(activeSavedWorksheet)
    );
  }, [activeItem, activeSavedWorksheet]);

  const isDuplicateCode = useMemo(
    () => (activeItem ? hasDuplicateWorksheetCode(activeItem, worksheets) : false),
    [activeItem, worksheets],
  );

  const validationErrors = useMemo(
    () => (activeItem ? validateWorksheetDraft(activeItem, worksheets) : []),
    [activeItem, worksheets],
  );

  const result = useMemo(
    () =>
      activeItem
        ? calculatePackagePricing(activeItem.calculation)
        : calculatePackagePricing(createDefaultPackagePricingCalculation()),
    [activeItem],
  );

  const isMutating =
    createMutation.isPending || updateMutation.isPending || deleteMutation.isPending;

  const effectiveWorksheetsForComparison = useMemo(
    () =>
      worksheets.map((item) =>
        activeItem && item.id === activeItem.id ? activeItem : item,
      ),
    [activeItem, worksheets],
  );

  const updateDraft = useCallback(
    (patch: Partial<PackagePricingWorksheet>) => {
      setDraft((current) => {
        const base = current ?? activeSavedWorksheet;
        if (!base) {
          return null;
        }

        return {
          ...base,
          ...patch,
        };
      });
    },
    [activeSavedWorksheet],
  );

  const executeCreateNew = useCallback(async () => {
    setFeedback(null);
    try {
      const created = await createMutation.mutateAsync(
        createUniqueWorksheetDraftPayload(worksheets),
      );
      setSelectedId(created.id);
      setDraft(structuredClone(created));
      setActiveTab("editor");
      setFeedback({
        tone: "success",
        message: `Worksheet baru "${created.title}" berhasil dibuat.`,
      });
      return true;
    } catch (error) {
      setFeedback({
        tone: "error",
        message: error instanceof Error ? error.message : "Worksheet baru gagal dibuat.",
      });
      return false;
    }
  }, [createMutation, worksheets]);

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (!activeItem) {
      return false;
    }

    if (validationErrors.length > 0) {
      setFeedback({
        tone: "error",
        message: validationErrors[0] ?? "Periksa isian yang belum lengkap.",
      });
      return false;
    }

    setFeedback(null);
    try {
      const saved = await updateMutation.mutateAsync({
        worksheetId: activeItem.id,
        payload: sanitizeWorksheetPayload(activeItem),
      });
      setSelectedId(saved.id);
      setDraft(structuredClone(saved));
      setFeedback({
        tone: "success",
        message: `Worksheet "${saved.title}" berhasil disimpan.`,
      });
      return true;
    } catch (error) {
      setFeedback({
        tone: "error",
        message: error instanceof Error ? error.message : "Worksheet gagal disimpan.",
      });
      return false;
    }
  }, [activeItem, updateMutation, validationErrors]);

  useEffect(() => {
    if (!isDirty) {
      return undefined;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (activeItem && isDirty && !isMutating) {
          void handleSave();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeItem, handleSave, isDirty, isMutating]);

  function applySelectWorksheet(nextId: string, openEditor = false) {
    const nextSaved = worksheets.find((item) => item.id === nextId);
    setSelectedId(nextId);
    setDraft(nextSaved ? structuredClone(nextSaved) : null);
    if (openEditor) {
      setActiveTab("editor");
    }
    setFeedback(null);
  }

  function handleSelectWorksheet(nextId: string, openEditor = false) {
    if (!nextId) {
      return;
    }

    if (nextId === activeItem?.id) {
      if (openEditor) {
        setActiveTab("editor");
      }
      return;
    }

    if (isDirty) {
      setPendingNavigation({ type: "select", nextId, openEditor });
      return;
    }

    applySelectWorksheet(nextId, openEditor);
  }

  async function handleRequestCreateNew() {
    if (isDirty) {
      setPendingNavigation({ type: "create" });
      return;
    }

    await executeCreateNew();
  }

  async function confirmDiscardAndContinue() {
    const pending = pendingNavigation;
    setPendingNavigation(null);
    if (!pending) {
      return;
    }

    if (pending.type === "create") {
      await executeCreateNew();
      return;
    }

    applySelectWorksheet(pending.nextId, Boolean(pending.openEditor));
  }

  async function confirmSaveAndContinue() {
    const pending = pendingNavigation;
    if (!pending) {
      return;
    }

    const saved = await handleSave();
    if (!saved) {
      setPendingNavigation(null);
      return;
    }

    setPendingNavigation(null);
    if (pending.type === "create") {
      await executeCreateNew();
      return;
    }

    applySelectWorksheet(pending.nextId, Boolean(pending.openEditor));
  }

  async function handleDuplicate(source: PackagePricingWorksheet) {
    setFeedback(null);
    try {
      const created = await createMutation.mutateAsync(
        createDuplicateWorksheetPayload(source, worksheets),
      );
      setSelectedId(created.id);
      setDraft(structuredClone(created));
      setActiveTab("editor");
      setFeedback({
        tone: "success",
        message: `Worksheet diduplikasi menjadi "${created.title}".`,
      });
    } catch (error) {
      setFeedback({
        tone: "error",
        message: error instanceof Error ? error.message : "Duplikasi worksheet gagal.",
      });
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || worksheets.length <= 1) {
      setDeleteTarget(null);
      return;
    }

    const deletingTitle = deleteTarget.title;
    const deletingId = deleteTarget.id;
    const isDeletingActive = deletingId === activeItem?.id;
    setFeedback(null);

    try {
      await deleteMutation.mutateAsync(deletingId);
      if (isDeletingActive) {
        const remaining = worksheets.filter((item) => item.id !== deletingId);
        const next = remaining[0] ?? null;
        setSelectedId(next?.id ?? "");
        setDraft(next ? structuredClone(next) : null);
      }
      setDeleteTarget(null);
      setFeedback({
        tone: "info",
        message: `Worksheet "${deletingTitle}" berhasil dihapus.`,
      });
    } catch (error) {
      setDeleteTarget(null);
      setFeedback({
        tone: "error",
        message: error instanceof Error ? error.message : "Worksheet gagal dihapus.",
      });
    }
  }

  async function handleExportExcel(target: PackagePricingWorksheet) {
    setExportingKey(`excel:${target.id}`);
    setFeedback(null);
    try {
      await exportPricingWorksheetExcel(target);
      const isExportingDirtyActive = isDirty && target.id === activeItem?.id;
      setFeedback({
        tone: "success",
        message: isExportingDirtyActive
          ? "Excel diunduh (draft aktif belum disimpan)."
          : "Excel berhasil diunduh.",
      });
    } catch (error) {
      setFeedback({
        tone: "error",
        message:
          error instanceof Error ? error.message : "Export Excel gagal. Coba ulangi lagi.",
      });
    } finally {
      setExportingKey(null);
    }
  }

  async function handleExportPdf(target: PackagePricingWorksheet) {
    setExportingKey(`pdf:${target.id}`);
    setFeedback(null);
    try {
      await exportPricingWorksheetPdf(target);
      const isExportingDirtyActive = isDirty && target.id === activeItem?.id;
      setFeedback({
        tone: "success",
        message: isExportingDirtyActive
          ? "PDF diunduh (draft aktif belum disimpan)."
          : "PDF berhasil diunduh.",
      });
    } catch (error) {
      setFeedback({
        tone: "error",
        message: error instanceof Error ? error.message : "Export PDF gagal. Coba ulangi lagi.",
      });
    } finally {
      setExportingKey(null);
    }
  }

  async function handleExportComparisonPdf(items: PackagePricingWorksheet[]) {
    setExportingKey("comparison-pdf");
    setFeedback(null);
    try {
      await exportPricingComparisonPdf(items);
      const includesDirtyActive = Boolean(
        isDirty && activeItem && items.some((entry) => entry.id === activeItem.id),
      );
      setFeedback({
        tone: "success",
        message: includesDirtyActive
          ? `PDF perbandingan (${items.length} paket) diunduh (menyertakan draft aktif).`
          : `PDF perbandingan (${items.length} paket) berhasil diunduh.`,
      });
    } catch (error) {
      setFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "Export PDF perbandingan gagal. Coba ulangi lagi.",
      });
    } finally {
      setExportingKey(null);
    }
  }

  const totalGroupMarginIdr = activeItem
    ? Math.round(activeItem.calculation.marginIdr * result.assumptions.totalPax)
    : 0;
  const totalGroupFeeIdr = activeItem
    ? Math.round(activeItem.calculation.feeMarketingIdr * result.assumptions.totalPax)
    : 0;
  const activeUpdatedLabel = activeItem
    ? formatWorksheetUpdatedAt(activeItem.updatedAt ?? activeItem.createdAt)
    : null;
  const isActivePdfExporting = Boolean(activeItem && exportingKey === `pdf:${activeItem.id}`);
  const isActiveExcelExporting = Boolean(activeItem && exportingKey === `excel:${activeItem.id}`);
  const isComparisonPdfExporting = exportingKey === "comparison-pdf";

  return (
    <PageLayout width="workspace" className="serene-data-reveal">
      <div className="serene-page-toolbar justify-end">
        <ThemeToggleButton />
      </div>

      <PageHeader
        eyebrow="Internal Pricing Studio"
        title="Kalkulasi Harga Paket"
        description="Simulasi biaya hotel, layanan SAR, kurs, dan margin paket."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => void handleRequestCreateNew()}
              disabled={isMutating || worksheetsQuery.isPending}
            >
              <Icon name="add" className="text-base" />
              Tambah Worksheet
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleSave()}
              disabled={!activeItem || isMutating || validationErrors.length > 0 || !isDirty}
              title={!isDirty ? "Semua perubahan sudah tersimpan" : "Simpan perubahan (Ctrl+S)"}
            >
              <Icon name="save" className="text-base" />
              {updateMutation.isPending ? "Menyimpan..." : "Simpan"}
            </Button>
          </>
        }
      />

      {feedback ? (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
            feedback.tone === "error"
              ? "border-error/25 bg-error-container text-on-error-container"
              : feedback.tone === "success"
                ? "border-primary/20 bg-primary-fixed text-on-primary-fixed-variant"
                : "border-outline-variant/45 bg-surface-container-lowest text-on-surface"
          }`}
        >
          <span className="flex items-start gap-2.5">
            <Icon
              name={
                feedback.tone === "error"
                  ? "error"
                  : feedback.tone === "success"
                    ? "check_circle"
                    : "info"
              }
              className="mt-0.5 text-lg"
            />
            <span>{feedback.message}</span>
          </span>
          <IconButton
            icon="close"
            size="sm"
            variant="tertiary"
            aria-label="Tutup pesan"
            onClick={() => setFeedback(null)}
          />
        </div>
      ) : null}

      <DataBoundary
        query={worksheetsQuery}
        skeleton={<PricingWorkspaceSkeleton />}
        errorTitle="Data kalkulasi harga belum dapat dimuat"
      >
        {!activeItem ? (
          <section className="serene-empty-state">
            <Icon name="calculate" className="text-4xl text-primary" />
            <h2 className="mt-3 text-xl font-extrabold text-on-surface">
              Belum ada worksheet kalkulasi
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-on-surface-variant">
              Buat worksheet pertama untuk mulai menghitung simulasi harga paket Umrah.
            </p>
            <div className="mt-5 flex justify-center">
              <Button
                variant="primary"
                onClick={() => void executeCreateNew()}
                disabled={isMutating}
              >
                <Icon name="add" className="text-base" />
                Buat Worksheet Pertama
              </Button>
            </div>
          </section>
        ) : (
          <div className="space-y-5">
            <section
              aria-label="Kontrol worksheet kalkulasi"
              className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
            >
              <div
                role="tablist"
                aria-label="Tampilan kalkulator paket"
                className="inline-grid w-full grid-cols-2 rounded-xl bg-surface-container-high/80 p-1 lg:w-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "editor"}
                  onClick={() => setActiveTab("editor")}
                  className={`serene-focus-ring inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-extrabold transition-colors duration-150 sm:gap-2 sm:px-3.5 ${
                    activeTab === "editor"
                      ? "bg-surface-container-lowest text-primary shadow-sm"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <Icon name="edit_square" className="text-base" />
                  <span>Editor Aktif</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "list"}
                  onClick={() => setActiveTab("list")}
                  className={`serene-focus-ring inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-extrabold transition-colors duration-150 sm:gap-2 sm:px-3.5 ${
                    activeTab === "list"
                      ? "bg-surface-container-lowest text-primary shadow-sm"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <Icon name="list_alt" className="text-base" />
                  <span>Semua Kalkulasi</span>
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-surface-container-highest px-1.5 text-[11px] font-bold tabular-nums text-on-surface-variant">
                    {worksheets.length}
                  </span>
                </button>
              </div>

              {activeTab === "editor" ? (
                <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
                  <div className="min-w-0 sm:min-w-[20rem] sm:flex-1 lg:w-[24rem] lg:flex-none">
                    <SereneSelect
                      value={activeItem.id}
                      onChange={(event) => handleSelectWorksheet(event.target.value)}
                      searchable
                      searchPlaceholder="Cari judul atau kode worksheet..."
                      aria-label="Pilih worksheet kalkulasi"
                      className="serene-select"
                    >
                      {worksheets.map((item) => {
                        const effectiveItem = item.id === activeItem.id ? activeItem : item;
                        const itemResult = calculatePackagePricing(effectiveItem.calculation);
                        const quadPrice = Math.round(itemResult.rooms.quad.finalPackageIdr);

                        return (
                          <option key={item.id} value={item.id}>
                            {effectiveItem.title} ({effectiveItem.code}) — Quad{" "}
                            {formatPricingIdr(quadPrice)}
                          </option>
                        );
                      })}
                    </SereneSelect>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge status={isDirty ? "warning" : "success"}>
                      {isDirty ? "Belum disimpan" : "Tersimpan"}
                    </Badge>
                    {activeUpdatedLabel ? (
                      <span className="text-xs font-medium text-on-surface-variant">
                        Diperbarui {activeUpdatedLabel}
                      </span>
                    ) : null}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleDuplicate(activeItem)}
                      disabled={isMutating}
                    >
                      <Icon name="content_copy" className="text-base" />
                      Duplikat
                    </Button>
                    <IconButton
                      icon="delete"
                      variant="danger"
                      size="sm"
                      onClick={() => setDeleteTarget(activeItem)}
                      disabled={worksheets.length <= 1 || isMutating}
                      aria-label={`Hapus worksheet ${activeItem.title}`}
                      title={
                        worksheets.length <= 1
                          ? "Minimal 1 worksheet harus tersisa"
                          : `Hapus worksheet ${activeItem.title}`
                      }
                    />
                  </div>
                </div>
              ) : null}
            </section>

            {activeTab === "list" ? (
              <SavedWorksheetsPanel
                worksheets={worksheets}
                activeId={activeItem.id}
                activeDraft={activeItem}
                isDirty={isDirty}
                isMutating={isMutating}
                exportingKey={exportingKey}
                onSelectWorksheet={(nextId) => handleSelectWorksheet(nextId, true)}
                onDuplicateWorksheet={(item) => void handleDuplicate(item)}
                onDeleteWorksheet={(item) => setDeleteTarget(item)}
                onExportPdf={(item) => void handleExportPdf(item)}
                onExportExcel={(item) => void handleExportExcel(item)}
                onExportComparisonPdf={(items) => void handleExportComparisonPdf(items)}
                onCreateNew={() => void handleRequestCreateNew()}
              />
            ) : (
              <>
                <section
                  aria-label="Ringkasan harga akhir live"
                  className="serene-section overflow-hidden p-0"
                >
                  <div className="grid sm:grid-cols-2 xl:grid-cols-4">
                    {roomTypes.map((roomType, index) => {
                      const room = result.rooms[roomType];
                      const isZeroHotel = room.hotelSar === 0;
                      const isQuad = roomType === "quad";
                      const cellBorderClass =
                        index === 1
                          ? "border-t border-outline-variant/30 sm:border-t-0 sm:border-l"
                          : index === 2
                            ? "border-t border-outline-variant/30 xl:border-t-0 xl:border-l"
                            : index === 3
                              ? "border-t border-outline-variant/30 sm:border-l xl:border-t-0"
                              : "";

                      return (
                        <article
                          key={roomType}
                          className={`p-4 ${isQuad ? "bg-primary-fixed/15" : ""} ${cellBorderClass}`.trim()}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold uppercase tracking-[0.14em] text-primary">
                              {roomTypeLabels[roomType]}
                            </span>
                            <Badge status={isZeroHotel ? "neutral" : "success"}>
                              {isZeroHotel ? "Hotel 0 SAR" : formatPricingSar(room.hotelSar)}
                            </Badge>
                          </div>
                          <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-on-surface">
                            {formatPricingIdr(Math.round(room.finalPackageIdr))}
                          </p>
                          <p className="mt-1 text-xs tabular-nums text-on-surface-variant">
                            Darat: {formatPricingUsd(room.subtotalUsd)} · +Tiket:{" "}
                            {formatPricingUsd(room.totalWithTicketUsd)}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                </section>

                <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_21.5rem]">
                  <div className="min-w-0">
                    <PricingCalculatorForm
                      key={activeItem.id}
                      value={activeItem.calculation}
                      onChange={(calculation) => updateDraft({ calculation })}
                      validationErrors={validationErrors}
                      headerSlot={
                        <>
                          <SectionHeader icon="description" title="Identitas Worksheet" />
                          <div className="grid gap-4 lg:grid-cols-2">
                            <label className="serene-field">
                              <span className="serene-field-label">Judul Kalkulasi</span>
                              <input
                                value={activeItem.title}
                                maxLength={PRICING_FIELD_LIMITS.title}
                                onChange={(event) => updateDraft({ title: event.target.value })}
                                placeholder="Paket 1 Umrah Muharram"
                                className="serene-input"
                              />
                            </label>

                            <label className="serene-field">
                              <span className="serene-field-label">Kode Worksheet</span>
                              <input
                                value={activeItem.code}
                                maxLength={PRICING_FIELD_LIMITS.code}
                                onChange={(event) => updateDraft({ code: event.target.value })}
                                placeholder="paket-1-umrah"
                                aria-invalid={isDuplicateCode ? "true" : undefined}
                                className="serene-input"
                              />
                              {isDuplicateCode ? (
                                <span className="text-xs font-semibold text-error">
                                  Kode sudah dipakai worksheet lain. Gunakan kode unik.
                                </span>
                              ) : null}
                            </label>

                            <label className="serene-field lg:col-span-2">
                              <span className="serene-field-label">Catatan Internal</span>
                              <textarea
                                value={activeItem.notes}
                                maxLength={PRICING_FIELD_LIMITS.notes}
                                onChange={(event) => updateDraft({ notes: event.target.value })}
                                rows={2}
                                placeholder="Catatan opsional..."
                                className="serene-textarea"
                              />
                            </label>
                          </div>
                        </>
                      }
                    />
                  </div>

                  <aside className="xl:sticky xl:top-6 xl:self-start">
                    <section className="serene-section divide-y divide-outline-variant/35 p-0">
                      <div className="space-y-3 p-5">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-sm font-extrabold uppercase tracking-[0.12em] text-on-surface">
                            Ringkasan Live
                          </h2>
                          <Badge status={isDirty ? "warning" : "success"}>
                            {isDirty ? "Draft diubah" : "Tersimpan"}
                          </Badge>
                        </div>

                        <div className="divide-y divide-outline-variant/25">
                          {roomTypes.map((roomType) => (
                            <div
                              key={roomType}
                              className="flex items-center justify-between gap-2 py-2 text-xs first:pt-1 last:pb-1"
                            >
                              <span className="font-bold uppercase tracking-[0.08em] text-on-surface-variant">
                                {roomTypeLabels[roomType]}
                              </span>
                              <span
                                className={`font-extrabold tabular-nums ${
                                  roomType === "quad" ? "text-primary" : "text-on-surface"
                                }`}
                              >
                                {formatPricingIdr(
                                  Math.round(result.rooms[roomType].finalPackageIdr),
                                )}
                              </span>
                            </div>
                          ))}
                        </div>

                        {isDirty ? (
                          <Button
                            variant="primary"
                            className="w-full justify-center"
                            onClick={() => void handleSave()}
                            disabled={isMutating || validationErrors.length > 0}
                          >
                            <Icon name="save" className="text-base" />
                            {updateMutation.isPending ? "Menyimpan..." : "Simpan Perubahan"}
                          </Button>
                        ) : null}
                      </div>

                      <div className="space-y-3 p-5">
                        <h2 className="text-sm font-extrabold uppercase tracking-[0.12em] text-on-surface">
                          Export Dokumen
                        </h2>
                        {isDirty ? (
                          <p className="text-[11px] font-medium leading-relaxed text-primary">
                            Export memakai draft aktif (belum disimpan).
                          </p>
                        ) : null}
                        <div className="grid gap-2">
                          <Button
                            variant="secondary"
                            className="w-full justify-start"
                            onClick={() => void handleExportPdf(activeItem)}
                            disabled={exportingKey !== null}
                          >
                            <Icon name="picture_as_pdf" className="text-base" />
                            {isActivePdfExporting ? "Membuat PDF..." : "Export PDF (.pdf)"}
                          </Button>
                          <Button
                            variant="secondary"
                            className="w-full justify-start"
                            onClick={() => void handleExportExcel(activeItem)}
                            disabled={exportingKey !== null}
                          >
                            <Icon name="download" className="text-base" />
                            {isActiveExcelExporting ? "Membuat Excel..." : "Export Excel (.xlsx)"}
                          </Button>
                          {worksheets.length >= 2 ? (
                            <Button
                              variant="secondary"
                              className="w-full justify-start"
                              onClick={() =>
                                void handleExportComparisonPdf(effectiveWorksheetsForComparison)
                              }
                              disabled={exportingKey !== null}
                            >
                              <Icon name="description" className="text-base" />
                              {isComparisonPdfExporting
                                ? "Membuat PDF Perbandingan..."
                                : `Export PDF Perbandingan (${worksheets.length})`}
                            </Button>
                          ) : null}
                        </div>
                      </div>

                      <div className="space-y-3 p-5">
                        <h2 className="text-sm font-extrabold uppercase tracking-[0.12em] text-on-surface">
                          Proyeksi Grup ({formatPricingDecimal(result.assumptions.totalPax, 0)} Pax)
                        </h2>
                        <div className="divide-y divide-outline-variant/25">
                          <div className="flex items-baseline justify-between gap-3 py-2 first:pt-0">
                            <span className="text-xs font-medium text-on-surface-variant">
                              Total Margin Grup
                            </span>
                            <span className="text-right text-sm font-extrabold tabular-nums text-primary">
                              {formatPricingIdr(totalGroupMarginIdr)}
                            </span>
                          </div>
                          <div className="flex items-baseline justify-between gap-3 py-2 last:pb-0">
                            <span className="text-xs font-medium text-on-surface-variant">
                              Total Fee Marketing
                            </span>
                            <span className="text-right text-sm font-extrabold tabular-nums text-on-surface">
                              {formatPricingIdr(totalGroupFeeIdr)}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5 border-t border-outline-variant/30 pt-3 text-xs">
                          {[
                            [
                              "Total pax",
                              `${formatPricingDecimal(result.assumptions.totalPax, 0)} pax`,
                            ],
                            [
                              "Tour leader",
                              `${formatPricingDecimal(result.assumptions.tourLeaderCount, 0)} orang`,
                            ],
                            [
                              "Kurs SAR",
                              `1 USD = ${formatPricingDecimal(result.assumptions.sarPerUsd)} SAR`,
                            ],
                            [
                              "Kurs IDR",
                              `1 USD = ${formatPricingIdr(result.assumptions.idrPerUsd)}`,
                            ],
                            ["Tiket pesawat", formatPricingUsd(result.assumptions.ticketUsd)],
                          ].map(([label, value]) => (
                            <div key={label} className="flex items-center justify-between gap-2 py-0.5">
                              <span className="text-on-surface-variant">{label}</span>
                              <span className="font-bold tabular-nums text-on-surface">{value}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </section>
                  </aside>
                </div>
              </>
            )}
          </div>
        )}
      </DataBoundary>

      <DialogShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus worksheet?"
        size="sm"
      >
        <div className="space-y-5 p-5">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-error-container text-on-error-container">
              <Icon name="warning" />
            </span>
            <p className="text-sm leading-relaxed text-on-surface-variant">
              Hapus permanen <strong className="text-on-surface">{deleteTarget?.title}</strong>?
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Batal
            </Button>
            <Button
              variant="danger"
              onClick={() => void handleConfirmDelete()}
              disabled={deleteMutation.isPending}
            >
              <Icon name="delete" className="text-base" />
              {deleteMutation.isPending ? "Menghapus..." : "Hapus Worksheet"}
            </Button>
          </div>
        </div>
      </DialogShell>

      <DialogShell
        isOpen={pendingNavigation !== null}
        onClose={() => setPendingNavigation(null)}
        title="Perubahan belum disimpan"
        size="sm"
      >
        <div className="space-y-5 p-5">
          <p className="text-sm leading-relaxed text-on-surface-variant">
            Simpan perubahan di <strong className="text-on-surface">{activeItem?.title}</strong>{" "}
            sebelum lanjut?
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
            <Button variant="secondary" onClick={() => setPendingNavigation(null)}>
              Batal
            </Button>
            <Button
              variant="danger"
              onClick={() => void confirmDiscardAndContinue()}
              disabled={isMutating}
            >
              Lanjutkan Tanpa Simpan
            </Button>
            <Button
              variant="primary"
              onClick={() => void confirmSaveAndContinue()}
              disabled={validationErrors.length > 0 || isMutating}
            >
              <Icon name="save" className="text-base" />
              {updateMutation.isPending ? "Menyimpan..." : "Simpan & Lanjutkan"}
            </Button>
          </div>
        </div>
      </DialogShell>
    </PageLayout>
  );
}
