import { useMemo, useState } from "react";
import { Badge } from "../../../components/badge";
import { Button, IconButton } from "../../../components/button";
import { Icon } from "../../../components/icon";
import { SereneSelect } from "../../../components/serene-select";
import {
  calculatePackagePricing,
  type PackagePricingWorksheet,
} from "../../../shared/package-pricing";
import { formatWorksheetUpdatedAt } from "../helpers/pricing-worksheet-helpers";
import { formatPricingIdr } from "./PricingCalculatorForm";

type WorksheetSortOption = "updated-desc" | "title-asc" | "quad-asc" | "quad-desc";

function getUpdatedTimestamp(item: PackagePricingWorksheet): number {
  const raw = item.updatedAt ?? item.createdAt;
  if (!raw) {
    return 0;
  }

  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatHotelsSummary(item: PackagePricingWorksheet): string {
  return item.calculation.hotels
    .map((hotel) => hotel.name || hotel.city)
    .filter(Boolean)
    .join(" · ");
}

export function SavedWorksheetsPanel({
  worksheets,
  activeId,
  activeDraft,
  isDirty,
  isMutating,
  exportingKey,
  onSelectWorksheet,
  onDuplicateWorksheet,
  onDeleteWorksheet,
  onExportPdf,
  onExportExcel,
  onExportComparisonPdf,
  onCreateNew,
}: {
  worksheets: PackagePricingWorksheet[];
  activeId: string;
  activeDraft: PackagePricingWorksheet | null;
  isDirty: boolean;
  isMutating: boolean;
  exportingKey: string | null;
  onSelectWorksheet: (worksheetId: string) => void;
  onDuplicateWorksheet: (item: PackagePricingWorksheet) => void;
  onDeleteWorksheet: (item: PackagePricingWorksheet) => void;
  onExportPdf: (item: PackagePricingWorksheet) => void;
  onExportExcel: (item: PackagePricingWorksheet) => void;
  onExportComparisonPdf: (items: PackagePricingWorksheet[]) => void;
  onCreateNew: () => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<WorksheetSortOption>("updated-desc");

  const resolvedRows = useMemo(() => {
    return worksheets.map((saved) => {
      const effectiveItem =
        saved.id === activeId && activeDraft ? activeDraft : saved;
      const pricing = calculatePackagePricing(effectiveItem.calculation);

      return {
        saved,
        effectiveItem,
        isActive: saved.id === activeId,
        quadIdr: Math.round(pricing.rooms.quad.finalPackageIdr),
        tripleIdr: Math.round(pricing.rooms.triple.finalPackageIdr),
        doubleIdr: Math.round(pricing.rooms.double.finalPackageIdr),
        updatedTimestamp: getUpdatedTimestamp(saved),
      };
    });
  }, [activeDraft, activeId, worksheets]);

  const filteredAndSorted = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    const filtered = query
      ? resolvedRows.filter(({ effectiveItem }) => {
          const hotelMatch = effectiveItem.calculation.hotels.some(
            (hotel) =>
              hotel.city.toLocaleLowerCase().includes(query) ||
              hotel.name.toLocaleLowerCase().includes(query),
          );

          return (
            effectiveItem.title.toLocaleLowerCase().includes(query) ||
            effectiveItem.code.toLocaleLowerCase().includes(query) ||
            effectiveItem.notes.toLocaleLowerCase().includes(query) ||
            effectiveItem.calculation.airline.toLocaleLowerCase().includes(query) ||
            hotelMatch
          );
        })
      : resolvedRows;

    return [...filtered].sort((left, right) => {
      if (sortBy === "title-asc") {
        return left.effectiveItem.title.localeCompare(right.effectiveItem.title, "id");
      }
      if (sortBy === "quad-asc") {
        return left.quadIdr - right.quadIdr;
      }
      if (sortBy === "quad-desc") {
        return right.quadIdr - left.quadIdr;
      }

      if (right.updatedTimestamp !== left.updatedTimestamp) {
        return right.updatedTimestamp - left.updatedTimestamp;
      }
      return left.effectiveItem.title.localeCompare(right.effectiveItem.title, "id");
    });
  }, [resolvedRows, searchQuery, sortBy]);

  const comparisonItems = useMemo(
    () => filteredAndSorted.map((entry) => entry.effectiveItem),
    [filteredAndSorted],
  );

  const canDelete = worksheets.length > 1;
  const isComparisonExporting = exportingKey === "comparison-pdf";
  const hasAnyExportRunning = exportingKey !== null;

  return (
    <section className="serene-section overflow-hidden p-0">
      <div className="space-y-3 p-4 sm:p-5">
        <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_13rem] lg:grid-cols-[minmax(0,1fr)_13rem_auto] lg:items-end">
          <label className="serene-field">
            <span className="serene-field-label">Cari</span>
            <span className="relative block">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-on-surface-variant"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Cari judul, kode, maskapai, atau hotel..."
                aria-label="Cari kalkulasi tersimpan"
                className="serene-input pl-10 pr-10"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Bersihkan pencarian"
                  className="serene-focus-ring absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-on-surface-variant transition-colors duration-150 hover:bg-surface-container-high hover:text-on-surface"
                >
                  <Icon name="close" className="text-base" />
                </button>
              ) : null}
            </span>
          </label>

          <label className="serene-field">
            <span className="serene-field-label">Urutkan</span>
            <SereneSelect
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as WorksheetSortOption)}
              aria-label="Urutkan daftar kalkulasi"
              className="serene-select"
            >
              <option value="updated-desc">Terbaru diubah</option>
              <option value="title-asc">Judul A–Z</option>
              <option value="quad-asc">Harga Quad termurah</option>
              <option value="quad-desc">Harga Quad termahal</option>
            </SereneSelect>
          </label>

          <Button
            variant="secondary"
            className="w-full justify-center sm:col-span-2 lg:col-span-1 lg:w-auto"
            onClick={() => onExportComparisonPdf(comparisonItems)}
            disabled={comparisonItems.length < 2 || hasAnyExportRunning}
            title={
              comparisonItems.length < 2
                ? "Minimal 2 kalkulasi diperlukan untuk PDF perbandingan"
                : `Export perbandingan ${comparisonItems.length} kalkulasi ke PDF`
            }
          >
            <Icon name="picture_as_pdf" className="text-base" />
            {isComparisonExporting
              ? "Membuat PDF..."
              : `Export PDF Perbandingan (${comparisonItems.length})`}
          </Button>
        </div>

        <p
          role="status"
          aria-live="polite"
          className="text-xs font-medium tabular-nums text-on-surface-variant"
        >
          Menampilkan <strong className="text-on-surface">{filteredAndSorted.length}</strong>{" "}
          dari <strong className="text-on-surface">{worksheets.length}</strong> kalkulasi
        </p>
      </div>

      {filteredAndSorted.length === 0 ? (
        <div className="border-t border-outline-variant/35 px-4 py-10 text-center">
          <Icon name="search_off" className="text-4xl text-on-surface-variant" />
          <h2 className="mt-3 text-lg font-extrabold text-on-surface">
            Tidak ada kalkulasi yang cocok
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-on-surface-variant">
            Coba kata kunci lain atau reset pencarian.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button variant="secondary" onClick={() => setSearchQuery("")}>
              Reset Pencarian
            </Button>
            <Button variant="primary" onClick={onCreateNew} disabled={isMutating}>
              <Icon name="add" className="text-base" />
              Tambah Worksheet
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto border-t border-outline-variant/35 lg:block">
            <table className="w-full min-w-[48rem] border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/40 bg-surface-container-low/70 text-left">
                  <th className="px-4 py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                    Worksheet
                  </th>
                  <th className="px-3 py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                    Program &amp; Hotel
                  </th>
                  <th className="px-3 py-3 text-right text-[11px] font-extrabold uppercase tracking-[0.12em] text-primary">
                    Quad
                  </th>
                  <th className="px-3 py-3 text-right text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                    Triple
                  </th>
                  <th className="px-3 py-3 text-right text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                    Double
                  </th>
                  <th className="px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {filteredAndSorted.map(
                  ({ effectiveItem, isActive, quadIdr, tripleIdr, doubleIdr }) => {
                    const updatedLabel = formatWorksheetUpdatedAt(
                      effectiveItem.updatedAt ?? effectiveItem.createdAt,
                    );
                    const hotelsSummary = formatHotelsSummary(effectiveItem);
                    const isPdfExporting = exportingKey === `pdf:${effectiveItem.id}`;
                    const isExcelExporting = exportingKey === `excel:${effectiveItem.id}`;

                    return (
                      <tr
                        key={effectiveItem.id}
                        className={`transition-colors duration-150 ${
                          isActive
                            ? "bg-primary-fixed/15"
                            : "hover:bg-surface-container-low/55"
                        }`}
                      >
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-on-surface">
                              {effectiveItem.title}
                            </span>
                            {isActive ? <Badge status="info">Aktif</Badge> : null}
                            {isActive && isDirty ? (
                              <Badge status="warning">Belum disimpan</Badge>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs tabular-nums text-on-surface-variant">
                            {effectiveItem.code}
                            {updatedLabel ? ` · ${updatedLabel}` : ""}
                          </p>
                        </td>
                        <td className="max-w-[18rem] px-3 py-3.5 align-top text-xs text-on-surface-variant">
                          <span className="block font-semibold tabular-nums text-on-surface">
                            {effectiveItem.calculation.totalPax} pax ·{" "}
                            {effectiveItem.calculation.programNights}M/
                            {effectiveItem.calculation.programDays}H ·{" "}
                            {effectiveItem.calculation.airline || "-"}
                          </span>
                          <span className="mt-0.5 line-clamp-1">
                            {hotelsSummary || "-"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 align-top text-right text-sm font-extrabold tabular-nums text-on-surface">
                          {formatPricingIdr(quadIdr)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 align-top text-right text-sm font-semibold tabular-nums text-on-surface-variant">
                          {formatPricingIdr(tripleIdr)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 align-top text-right text-sm font-semibold tabular-nums text-on-surface-variant">
                          {formatPricingIdr(doubleIdr)}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant={isActive ? "primary" : "secondary"}
                              size="sm"
                              onClick={() => onSelectWorksheet(effectiveItem.id)}
                              aria-label={`Buka ${effectiveItem.title}`}
                            >
                              {isActive ? "Edit Aktif" : "Buka"}
                            </Button>
                            <IconButton
                              icon="picture_as_pdf"
                              variant="secondary"
                              size="sm"
                              onClick={() => onExportPdf(effectiveItem)}
                              disabled={hasAnyExportRunning}
                              aria-label={`Export PDF ${effectiveItem.title}`}
                              title={
                                isPdfExporting
                                  ? "Membuat PDF..."
                                  : `Export PDF ${effectiveItem.title}`
                              }
                            />
                            <IconButton
                              icon="download"
                              variant="secondary"
                              size="sm"
                              onClick={() => onExportExcel(effectiveItem)}
                              disabled={hasAnyExportRunning}
                              aria-label={`Export Excel ${effectiveItem.title}`}
                              title={
                                isExcelExporting
                                  ? "Membuat Excel..."
                                  : `Export Excel ${effectiveItem.title}`
                              }
                            />
                            <IconButton
                              icon="content_copy"
                              variant="secondary"
                              size="sm"
                              onClick={() => onDuplicateWorksheet(effectiveItem)}
                              disabled={isMutating}
                              aria-label={`Duplikat ${effectiveItem.title}`}
                              title={`Duplikat ${effectiveItem.title}`}
                            />
                            <IconButton
                              icon="delete"
                              variant="danger"
                              size="sm"
                              onClick={() => onDeleteWorksheet(effectiveItem)}
                              disabled={!canDelete || isMutating}
                              aria-label={`Hapus ${effectiveItem.title}`}
                              title={
                                canDelete
                                  ? `Hapus ${effectiveItem.title}`
                                  : "Minimal 1 worksheet harus tersisa"
                              }
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  },
                )}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-outline-variant/35 border-t border-outline-variant/35 lg:hidden">
            {filteredAndSorted.map(
              ({ effectiveItem, isActive, quadIdr, tripleIdr, doubleIdr }) => {
                const updatedLabel = formatWorksheetUpdatedAt(
                  effectiveItem.updatedAt ?? effectiveItem.createdAt,
                );
                const hotelsSummary = formatHotelsSummary(effectiveItem);
                const isPdfExporting = exportingKey === `pdf:${effectiveItem.id}`;
                const isExcelExporting = exportingKey === `excel:${effectiveItem.id}`;

                return (
                  <article
                    key={effectiveItem.id}
                    className={`space-y-3 px-4 py-4 ${
                      isActive
                        ? "border-l-[3px] border-l-primary bg-primary-fixed/15"
                        : "bg-surface-container-lowest"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-display text-[15px] font-extrabold leading-snug text-on-surface">
                          {effectiveItem.title}
                        </h3>
                        {isActive ? <Badge status="info">Aktif</Badge> : null}
                        {isActive && isDirty ? (
                          <Badge status="warning">Belum disimpan</Badge>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-xs tabular-nums text-on-surface-variant">
                        {effectiveItem.code}
                        {updatedLabel ? ` · ${updatedLabel}` : ""}
                      </p>
                    </div>

                    <div className="space-y-0.5 text-xs text-on-surface-variant">
                      <p className="truncate">
                        <strong className="font-semibold text-on-surface">
                          {effectiveItem.calculation.totalPax} pax
                        </strong>{" "}
                        · {effectiveItem.calculation.programNights}M/
                        {effectiveItem.calculation.programDays}H ·{" "}
                        {effectiveItem.calculation.airline || "-"}
                      </p>
                      {hotelsSummary ? <p className="truncate">{hotelsSummary}</p> : null}
                    </div>

                    <div className="divide-y divide-outline-variant/25 border-y border-outline-variant/30">
                      <div className="flex items-baseline justify-between gap-3 py-1.5">
                        <span className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-primary">
                          Quad
                        </span>
                        <span className="whitespace-nowrap text-sm font-extrabold tabular-nums text-on-surface">
                          {formatPricingIdr(quadIdr)}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 py-1.5">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant">
                          Triple
                        </span>
                        <span className="whitespace-nowrap text-xs font-bold tabular-nums text-on-surface">
                          {formatPricingIdr(tripleIdr)}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 py-1.5">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant">
                          Double
                        </span>
                        <span className="whitespace-nowrap text-xs font-bold tabular-nums text-on-surface">
                          {formatPricingIdr(doubleIdr)}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 pt-0.5 sm:flex sm:items-center sm:justify-between sm:gap-2 sm:space-y-0">
                      <div className="flex items-center gap-2 sm:flex-1">
                        <Button
                          variant={isActive ? "primary" : "secondary"}
                          size="sm"
                          className="flex-1 justify-center sm:flex-none"
                          onClick={() => onSelectWorksheet(effectiveItem.id)}
                          aria-label={`Buka ${effectiveItem.title}`}
                        >
                          <Icon name="edit_square" className="text-base" />
                          {isActive ? "Edit Aktif" : "Buka"}
                        </Button>
                        <IconButton
                          icon="content_copy"
                          variant="secondary"
                          size="sm"
                          onClick={() => onDuplicateWorksheet(effectiveItem)}
                          disabled={isMutating}
                          aria-label={`Duplikat ${effectiveItem.title}`}
                          title={`Duplikat ${effectiveItem.title}`}
                        />
                        <IconButton
                          icon="delete"
                          variant="danger"
                          size="sm"
                          onClick={() => onDeleteWorksheet(effectiveItem)}
                          disabled={!canDelete || isMutating}
                          aria-label={`Hapus ${effectiveItem.title}`}
                          title={
                            canDelete
                              ? `Hapus ${effectiveItem.title}`
                              : "Minimal 1 worksheet harus tersisa"
                          }
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="justify-center"
                          onClick={() => onExportPdf(effectiveItem)}
                          disabled={hasAnyExportRunning}
                          aria-label={`Export PDF ${effectiveItem.title}`}
                        >
                          <Icon name="picture_as_pdf" className="text-base" />
                          {isPdfExporting ? "PDF..." : "PDF"}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="justify-center"
                          onClick={() => onExportExcel(effectiveItem)}
                          disabled={hasAnyExportRunning}
                          aria-label={`Export Excel ${effectiveItem.title}`}
                        >
                          <Icon name="download" className="text-base" />
                          {isExcelExporting ? "Excel..." : "Excel"}
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              },
            )}
          </div>
        </>
      )}
    </section>
  );
}
