import { useState, type ReactNode } from "react";
import { Badge } from "../../../components/badge";
import { Button, IconButton } from "../../../components/button";
import { DialogShell } from "../../../components/dialog-shell";
import { Icon } from "../../../components/icon";
import { SectionHeader } from "../../../components/section-header";
import { SereneSelect } from "../../../components/serene-select";
import {
  calculatePackagePricing,
  createDefaultPackagePricingCalculation,
  roomOccupancy,
  roomTypeLabels,
  roomTypes,
  type PackagePricingCalculation,
  type PackagePricingCostMode,
  type PackagePricingResult,
  type RoomType,
} from "../../../shared/package-pricing";
import { PRICING_FIELD_LIMITS } from "../helpers/pricing-worksheet-helpers";
import { PricingNumberInput } from "./PricingNumberInput";

export function formatPricingDecimal(value: number, maximumFractionDigits = 2): string {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatPricingSar(value: number): string {
  return `${formatPricingDecimal(value)} SAR`;
}

export function formatPricingUsd(value: number): string {
  return `USD ${formatPricingDecimal(value, 2)}`;
}

export function formatPricingIdr(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

function NumberField({
  label,
  value,
  onChange,
  suffix,
  allowDecimals = false,
  maxFractionDigits = 2,
  min = 0,
  max,
  errorText,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
  allowDecimals?: boolean;
  maxFractionDigits?: number;
  min?: number;
  max?: number;
  errorText?: string;
}) {
  return (
    <label className="serene-field">
      <span className="serene-field-label truncate">{label}</span>
      <PricingNumberInput
        value={Number.isFinite(value) ? value : 0}
        onChange={onChange}
        allowDecimals={allowDecimals}
        maxFractionDigits={maxFractionDigits}
        min={min}
        max={max}
        suffix={suffix}
      />
      {errorText ? (
        <span className="text-xs font-semibold text-error">{errorText}</span>
      ) : null}
    </label>
  );
}

function ResultLine({
  label,
  value,
  emphasize = false,
}: {
  label: string;
  value: ReactNode;
  emphasize?: boolean;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 border-b border-outline-variant/30 py-2.5 last:border-b-0">
      <span
        className={`min-w-0 text-xs leading-5 ${
          emphasize ? "font-semibold text-on-surface" : "font-medium text-on-surface-variant"
        }`}
      >
        {label}
      </span>
      <span className="whitespace-nowrap text-right text-sm font-bold tabular-nums text-on-surface">
        {value}
      </span>
    </div>
  );
}

function RoomResultBreakdown({
  result,
  feeMarketingIdr,
  marginIdr,
}: {
  result: PackagePricingResult;
  feeMarketingIdr: number;
  marginIdr: number;
}) {
  const [mobileRoom, setMobileRoom] = useState<RoomType>("quad");
  const { totalPax, tourLeaderCount, sarPerUsd, idrPerUsd, ticketUsd } = result.assumptions;
  const feePlusMarginIdr = feeMarketingIdr + marginIdr;

  const breakdownRows: Array<{
    key: string;
    label: string;
    emphasize?: boolean;
    getValue: (room: PackagePricingResult["rooms"][RoomType]) => string;
  }> = [
    {
      key: "hotelSar",
      label: "Hotel / pax",
      getValue: (room) => formatPricingSar(room.hotelSar),
    },
    {
      key: "costSar",
      label: "Biaya layanan",
      getValue: (room) => formatPricingSar(room.costSar),
    },
    {
      key: "subtotalSar",
      label: "Total darat (SAR)",
      emphasize: true,
      getValue: (room) => formatPricingSar(room.subtotalSar),
    },
    {
      key: "subtotalUsd",
      label: `Konversi USD (÷ ${formatPricingDecimal(sarPerUsd)})`,
      getValue: (room) => formatPricingUsd(room.subtotalUsd),
    },
    {
      key: "totalWithTicketUsd",
      label: `+ Tiket (${formatPricingUsd(ticketUsd)})`,
      getValue: (room) => formatPricingUsd(room.totalWithTicketUsd),
    },
    {
      key: "totalWithTicketIdr",
      label: `Konversi IDR (× ${formatPricingDecimal(idrPerUsd, 0)})`,
      getValue: (room) => formatPricingIdr(room.totalWithTicketIdr),
    },
    {
      key: "totalWithTourLeaderIdr",
      label: `+ Tour leader (${formatPricingDecimal(totalPax + tourLeaderCount, 0)}/${formatPricingDecimal(totalPax, 0)})`,
      getValue: (room) => formatPricingIdr(room.totalWithTourLeaderIdr),
    },
    {
      key: "feeMargin",
      label: "+ Fee & margin",
      getValue: () => formatPricingIdr(feePlusMarginIdr),
    },
  ];

  const activeMobileRoom = result.rooms[mobileRoom];
  const mobileFinalPrice = Math.round(activeMobileRoom.finalPackageIdr);
  const mobileZeroHotel = activeMobileRoom.hotelSar === 0;

  return (
    <>
      <div className="space-y-4 border-t border-outline-variant/35 p-4 md:hidden">
        <div
          role="tablist"
          aria-label="Pilih tipe kamar"
          className="grid grid-cols-4 rounded-xl bg-surface-container-high/80 p-1"
        >
          {roomTypes.map((roomType) => {
            const isSelected = mobileRoom === roomType;
            return (
              <button
                key={roomType}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setMobileRoom(roomType)}
                className={`serene-focus-ring min-h-9 rounded-lg px-2 text-xs font-extrabold transition-colors duration-150 ${
                  isSelected
                    ? "bg-surface-container-lowest text-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {roomTypeLabels[roomType]}
              </button>
            );
          })}
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-primary">
              {roomTypeLabels[mobileRoom]}
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-on-surface">
              {formatPricingIdr(mobileFinalPrice)}
            </p>
          </div>
          <Badge status={mobileZeroHotel ? "neutral" : "success"}>
            {mobileZeroHotel ? "Hotel 0 SAR" : "/ pax"}
          </Badge>
        </div>

        <div className="border-t border-outline-variant/30 pt-1">
          {breakdownRows.map((row) => (
            <ResultLine
              key={row.key}
              label={row.label}
              value={row.getValue(activeMobileRoom)}
              emphasize={row.emphasize}
            />
          ))}
        </div>
      </div>

      <div className="hidden overflow-x-auto border-t border-outline-variant/35 md:block">
        <table className="w-full min-w-[40rem] border-collapse">
          <thead>
            <tr className="border-b border-outline-variant/40 bg-surface-container-low/70">
              <th className="px-4 py-3 text-left text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                Komponen
              </th>
              {roomTypes.map((roomType) => {
                const isQuad = roomType === "quad";
                const isZeroHotel = result.rooms[roomType].hotelSar === 0;

                return (
                  <th
                    key={roomType}
                    className={`px-4 py-3 text-right align-bottom ${
                      isQuad ? "bg-primary-fixed/15" : ""
                    }`}
                  >
                    <span
                      className={`block text-[11px] font-extrabold uppercase tracking-[0.12em] ${
                        isQuad ? "text-primary" : "text-on-surface-variant"
                      }`}
                    >
                      {roomTypeLabels[roomType]}
                    </span>
                    {isZeroHotel ? (
                      <span className="mt-0.5 block text-[10px] font-semibold normal-case tracking-normal text-on-surface-variant/80">
                        Hotel 0 SAR
                      </span>
                    ) : null}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/25">
            {breakdownRows.map((row) => (
              <tr
                key={row.key}
                className={row.emphasize ? "bg-surface-container-low/55" : ""}
              >
                <td
                  className={`whitespace-nowrap px-4 py-2.5 text-xs ${
                    row.emphasize
                      ? "font-semibold text-on-surface"
                      : "font-medium text-on-surface-variant"
                  }`}
                >
                  {row.label}
                </td>
                {roomTypes.map((roomType) => {
                  const isQuad = roomType === "quad";
                  return (
                    <td
                      key={roomType}
                      className={`whitespace-nowrap px-4 py-2.5 text-right text-sm tabular-nums ${
                        row.emphasize
                          ? "font-bold text-on-surface"
                          : "font-semibold text-on-surface"
                      } ${isQuad ? "bg-primary-fixed/10" : ""}`.trim()}
                    >
                      {row.getValue(result.rooms[roomType])}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-outline-variant/45 bg-surface-container-low/80">
              <td className="whitespace-nowrap px-4 py-3 text-xs font-extrabold uppercase tracking-[0.1em] text-on-surface">
                Harga Akhir / pax
              </td>
              {roomTypes.map((roomType) => {
                const isQuad = roomType === "quad";
                const finalPrice = Math.round(result.rooms[roomType].finalPackageIdr);
                return (
                  <td
                    key={roomType}
                    className={`whitespace-nowrap px-4 py-3 text-right font-display text-base font-extrabold tabular-nums ${
                      isQuad ? "bg-primary-fixed/15 text-primary" : "text-on-surface"
                    }`}
                  >
                    {formatPricingIdr(finalPrice)}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}

function HotelEditorCard({
  canDelete,
  hotel,
  index,
  onDelete,
  onUpdate,
  onUpdateRate,
}: {
  canDelete: boolean;
  hotel: PackagePricingCalculation["hotels"][number];
  index: number;
  onDelete: (index: number) => void;
  onUpdate: (index: number, patch: Partial<PackagePricingCalculation["hotels"][number]>) => void;
  onUpdateRate: (index: number, roomType: RoomType, amount: number) => void;
}) {
  return (
    <div className="space-y-4 py-4 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-primary">
            Hotel {index + 1}
          </p>
          <p className="mt-1 truncate text-sm font-bold text-on-surface">
            {hotel.name || "Hotel tanpa nama"}
          </p>
        </div>
        <IconButton
          icon="delete"
          variant="danger"
          size="sm"
          onClick={() => onDelete(index)}
          disabled={!canDelete}
          aria-label={`Hapus hotel ${hotel.name || index + 1}`}
        />
      </div>

      <div className="grid gap-3">
        <label className="serene-field">
          <span className="serene-field-label">Kota</span>
          <input
            value={hotel.city}
            maxLength={PRICING_FIELD_LIMITS.hotelCity}
            onChange={(event) => onUpdate(index, { city: event.target.value })}
            placeholder="Makkah / Madinah"
            className="serene-input"
          />
        </label>

        <label className="serene-field">
          <span className="serene-field-label">Nama Hotel</span>
          <input
            value={hotel.name}
            maxLength={PRICING_FIELD_LIMITS.hotelName}
            onChange={(event) => onUpdate(index, { name: event.target.value })}
            placeholder="Nama hotel"
            className="serene-input"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <NumberField
            label="Bintang"
            value={hotel.starRating}
            onChange={(starRating) => onUpdate(index, { starRating })}
            min={0}
            max={5}
          />
          <NumberField
            label="Malam"
            value={hotel.nights}
            onChange={(nights) => onUpdate(index, { nights })}
            min={0}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          {roomTypes.map((roomType) => (
            <NumberField
              key={roomType}
              label={`${roomTypeLabels[roomType]} (SAR)`}
              value={hotel.roomRatesSar[roomType]}
              onChange={(amount) => onUpdateRate(index, roomType, amount)}
              allowDecimals
              min={0}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function PricingCalculatorForm({
  value,
  onChange,
  validationErrors,
  headerSlot,
}: {
  value: PackagePricingCalculation;
  onChange: (nextValue: PackagePricingCalculation) => void;
  validationErrors: string[];
  headerSlot?: ReactNode;
}) {
  const result = calculatePackagePricing(value);
  const [isResetOpen, setIsResetOpen] = useState(false);
  const totalHotelNights = value.hotels.reduce(
    (sum, hotel) => sum + (Number.isFinite(hotel.nights) ? hotel.nights : 0),
    0,
  );
  const hasNightsMismatch = totalHotelNights !== value.programNights;

  function updatePricing(patch: Partial<PackagePricingCalculation>) {
    onChange({
      ...value,
      ...patch,
    });
  }

  function updateHotel(
    index: number,
    patch: Partial<PackagePricingCalculation["hotels"][number]>,
  ) {
    updatePricing({
      hotels: value.hotels.map((hotel, hotelIndex) =>
        hotelIndex === index ? { ...hotel, ...patch } : hotel,
      ),
    });
  }

  function updateHotelRate(index: number, roomType: RoomType, amount: number) {
    const hotel = value.hotels[index];
    if (!hotel) {
      return;
    }

    updateHotel(index, {
      roomRatesSar: {
        ...hotel.roomRatesSar,
        [roomType]: amount,
      },
    });
  }

  function addHotel() {
    updatePricing({
      hotels: [
        ...value.hotels,
        {
          city: "Makkah",
          name: "Hotel Baru",
          starRating: 5,
          nights: 1,
          roomRatesSar: {
            quint: 0,
            quad: 0,
            triple: 0,
            double: 0,
          },
        },
      ],
    });
  }

  function deleteHotel(index: number) {
    if (value.hotels.length <= 1) {
      return;
    }

    updatePricing({
      hotels: value.hotels.filter((_, hotelIndex) => hotelIndex !== index),
    });
  }

  function updateCost(
    index: number,
    patch: Partial<PackagePricingCalculation["costsSar"][number]>,
  ) {
    updatePricing({
      costsSar: value.costsSar.map((cost, costIndex) =>
        costIndex === index ? { ...cost, ...patch } : cost,
      ),
    });
  }

  function addCost(mode: PackagePricingCostMode) {
    updatePricing({
      costsSar: [
        ...value.costsSar,
        {
          label: mode === "groupDividedByPax" ? "Biaya Group" : "Biaya Per Pax",
          amountSar: 0,
          mode,
        },
      ],
    });
  }

  function deleteCost(index: number) {
    updatePricing({
      costsSar: value.costsSar.filter((_, costIndex) => costIndex !== index),
    });
  }

  function confirmReset() {
    onChange(createDefaultPackagePricingCalculation());
    setIsResetOpen(false);
  }

  return (
    <div className="space-y-6">
      {validationErrors.length > 0 ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-error/25 bg-error-container px-4 py-3 text-on-error-container"
        >
          <Icon name="warning" className="mt-0.5 text-xl" />
          <div className="min-w-0 text-sm">
            <p className="font-bold">Periksa isian sebelum menyimpan:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-relaxed">
              {validationErrors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <section className="serene-section space-y-6">
        {headerSlot ? <div className="space-y-4">{headerSlot}</div> : null}

        <div className={headerSlot ? "space-y-5 border-t border-outline-variant/35 pt-6" : "space-y-5"}>
          <SectionHeader
            icon="calculate"
            title="Asumsi Paket & Kurs"
            actions={
              <Button variant="secondary" size="sm" onClick={() => setIsResetOpen(true)}>
                <Icon name="restart_alt" className="text-base" />
                Reset Default
              </Button>
            }
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <NumberField
              label="Total pax"
              value={value.totalPax}
              onChange={(totalPax) => updatePricing({ totalPax })}
              min={1}
              errorText={value.totalPax < 1 ? "Minimal 1 pax." : undefined}
            />
            <NumberField
              label="Tour leader"
              value={value.tourLeaderCount}
              onChange={(tourLeaderCount) => updatePricing({ tourLeaderCount })}
              min={0}
            />
            <NumberField
              label="Malam"
              value={value.programNights}
              onChange={(programNights) => updatePricing({ programNights })}
              min={0}
            />
            <NumberField
              label="Hari"
              value={value.programDays}
              onChange={(programDays) => updatePricing({ programDays })}
              min={0}
            />
            <NumberField
              label="1 USD = ... SAR"
              value={value.sarPerUsd}
              onChange={(sarPerUsd) => updatePricing({ sarPerUsd })}
              suffix="SAR"
              allowDecimals
              maxFractionDigits={2}
              min={0.01}
              errorText={value.sarPerUsd <= 0 ? "Kurs SAR harus lebih dari 0." : undefined}
            />
            <NumberField
              label="1 USD = ... IDR"
              value={value.idrPerUsd}
              onChange={(idrPerUsd) => updatePricing({ idrPerUsd })}
              suffix="IDR"
              min={1}
              errorText={value.idrPerUsd <= 0 ? "Kurs IDR harus lebih dari 0." : undefined}
            />
            <NumberField
              label="Tiket pesawat"
              value={value.ticketUsd}
              onChange={(ticketUsd) => updatePricing({ ticketUsd })}
              suffix="USD"
              allowDecimals
              maxFractionDigits={2}
              min={0}
            />
            <label className="serene-field">
              <span className="serene-field-label">Maskapai</span>
              <input
                value={value.airline}
                maxLength={PRICING_FIELD_LIMITS.airline}
                onChange={(event) => updatePricing({ airline: event.target.value })}
                placeholder="Contoh: Saudia"
                className="serene-input"
              />
            </label>
          </div>
        </div>

        <div className="space-y-4 border-t border-outline-variant/35 pt-6">
          <SectionHeader
            icon="hotel"
            title="Akomodasi Hotel"
            description="Rate SAR dibagi kapasitas (5/4/3/2) × malam."
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Badge status={hasNightsMismatch ? "info" : "neutral"}>
                  {hasNightsMismatch
                    ? `${formatPricingDecimal(totalHotelNights, 0)} / ${formatPricingDecimal(value.programNights, 0)} malam`
                    : `${formatPricingDecimal(totalHotelNights, 0)} malam`}
                </Badge>
                <Button variant="secondary" size="sm" onClick={addHotel}>
                  <Icon name="add" className="text-base" />
                  Tambah Hotel
                </Button>
              </div>
            }
          />

          <div className="divide-y divide-outline-variant/35 md:hidden">
            {value.hotels.map((hotel, index) => (
              <HotelEditorCard
                key={`hotel-mobile-${index}`}
                canDelete={value.hotels.length > 1}
                hotel={hotel}
                index={index}
                onDelete={deleteHotel}
                onUpdate={updateHotel}
                onUpdateRate={updateHotelRate}
              />
            ))}
          </div>

          <div className="hidden overflow-x-auto border-y border-outline-variant/35 md:block">
            <table className="w-full min-w-[52rem] border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/40 bg-surface-container-low/70 text-left">
                <th className="w-28 px-3 py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                  Kota
                </th>
                <th className="min-w-[10rem] px-3 py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                  Hotel
                </th>
                <th className="w-16 px-2 py-3 text-right text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                  Bintang
                </th>
                <th className="w-16 px-2 py-3 text-right text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                  Malam
                </th>
                {roomTypes.map((roomType) => (
                  <th
                    key={roomType}
                    className="w-28 px-2 py-3 text-right text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant"
                  >
                    {roomTypeLabels[roomType]} SAR
                  </th>
                ))}
                <th className="w-12 px-2 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/30">
              {value.hotels.map((hotel, index) => (
                <tr key={`hotel-row-${index}`} className="bg-surface-container-lowest">
                  <td className="px-2 py-2.5 align-top">
                    <input
                      value={hotel.city}
                      maxLength={PRICING_FIELD_LIMITS.hotelCity}
                      onChange={(event) => updateHotel(index, { city: event.target.value })}
                      aria-label={`Kota hotel ${index + 1}`}
                      className="serene-input serene-input-sm"
                    />
                  </td>
                  <td className="px-2 py-2.5 align-top">
                    <input
                      value={hotel.name}
                      maxLength={PRICING_FIELD_LIMITS.hotelName}
                      onChange={(event) => updateHotel(index, { name: event.target.value })}
                      aria-label={`Nama hotel ${index + 1}`}
                      className="serene-input serene-input-sm"
                    />
                  </td>
                  <td className="px-2 py-2.5 align-top">
                    <PricingNumberInput
                      min={0}
                      max={5}
                      value={hotel.starRating}
                      onChange={(starRating) => updateHotel(index, { starRating })}
                      ariaLabel={`Bintang hotel ${index + 1}`}
                      className="serene-input-sm"
                    />
                  </td>
                  <td className="px-2 py-2.5 align-top">
                    <PricingNumberInput
                      min={0}
                      value={hotel.nights}
                      onChange={(nights) => updateHotel(index, { nights })}
                      ariaLabel={`Malam hotel ${index + 1}`}
                      className="serene-input-sm"
                    />
                  </td>
                  {roomTypes.map((roomType) => (
                    <td key={roomType} className="px-2 py-2.5 align-top">
                      <PricingNumberInput
                        min={0}
                        allowDecimals
                        value={hotel.roomRatesSar[roomType]}
                        onChange={(amount) => updateHotelRate(index, roomType, amount)}
                        ariaLabel={`${roomTypeLabels[roomType]} SAR hotel ${index + 1}`}
                        className="serene-input-sm"
                      />
                    </td>
                  ))}
                  <td className="px-2 py-2.5 align-top text-right">
                    <IconButton
                      icon="delete"
                      variant="danger"
                      size="sm"
                      onClick={() => deleteHotel(index)}
                      disabled={value.hotels.length <= 1}
                      aria-label={`Hapus hotel ${hotel.name || index + 1}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

          <div className="grid gap-4 pt-1 sm:grid-cols-2 xl:grid-cols-4">
            {roomTypes.map((roomType) => (
              <div key={roomType} className="min-w-0 space-y-1.5">
                <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary">
                  {roomTypeLabels[roomType]}
                </p>
                <div className="grid gap-1">
                  {result.rooms[roomType].hotelBreakdown.map((hotel, hotelIndex) => (
                    <p
                      key={`${roomType}-${hotelIndex}-${hotel.name}`}
                      className="break-words text-xs leading-5 text-on-surface-variant"
                    >
                      {hotel.name || `Hotel ${hotelIndex + 1}`}:{" "}
                      {formatPricingDecimal(hotel.roomRateSar)} / {roomOccupancy[roomType]} ×{" "}
                      {formatPricingDecimal(hotel.nights)} ={" "}
                      <strong className="font-bold text-on-surface">
                        {formatPricingSar(hotel.perPaxSar)}
                      </strong>
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 border-t border-outline-variant/35 pt-6">
          <SectionHeader
            icon="receipt_long"
            title="Biaya Layanan (SAR)"
            actions={
              <>
                <Button variant="secondary" size="sm" onClick={() => addCost("perPax")}>
                  <Icon name="add" className="text-base" />
                  Per pax
                </Button>
                <Button variant="secondary" size="sm" onClick={() => addCost("groupDividedByPax")}>
                  <Icon name="add" className="text-base" />
                  Group
                </Button>
              </>
            }
          />

          <div className="divide-y divide-outline-variant/35 md:hidden">
            {value.costsSar.map((cost, index) => {
              const perPaxSar =
                cost.mode === "groupDividedByPax"
                  ? cost.amountSar / result.assumptions.totalPax
                  : cost.amountSar;

              return (
                <div key={`cost-mobile-${index}`} className="space-y-3 py-4 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <label className="serene-field">
                        <span className="serene-field-label">Keterangan</span>
                        <input
                          value={cost.label}
                          maxLength={PRICING_FIELD_LIMITS.costLabel}
                          onChange={(event) => updateCost(index, { label: event.target.value })}
                          className="serene-input serene-input-sm"
                        />
                      </label>
                    </div>
                    <IconButton
                      icon="delete"
                      variant="danger"
                      size="sm"
                      onClick={() => deleteCost(index)}
                      aria-label={`Hapus biaya ${cost.label || index + 1}`}
                      className="mt-5"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <NumberField
                      label="Nilai SAR"
                      value={cost.amountSar}
                      onChange={(amountSar) => updateCost(index, { amountSar })}
                      allowDecimals
                      min={0}
                    />
                    <label className="serene-field">
                      <span className="serene-field-label">Dasar biaya</span>
                      <SereneSelect
                        value={cost.mode}
                        onChange={(event) =>
                          updateCost(index, {
                            mode: event.target.value as PackagePricingCostMode,
                          })
                        }
                        className="serene-select"
                      >
                        <option value="perPax">Per pax</option>
                        <option value="groupDividedByPax">Group / total pax</option>
                      </SereneSelect>
                    </label>
                  </div>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="text-on-surface-variant">
                      {cost.mode === "groupDividedByPax"
                        ? `÷ ${result.assumptions.totalPax} pax`
                        : "Per pax"}
                    </span>
                    <strong className="font-bold tabular-nums text-on-surface">
                      {formatPricingSar(perPaxSar)}
                    </strong>
                  </div>
                </div>
              );
            })}

            <div className="flex items-center justify-between border-t border-outline-variant/40 pt-3 text-sm">
              <span className="font-bold text-on-surface-variant">Total biaya layanan / pax</span>
              <strong className="font-extrabold tabular-nums text-primary">
                {formatPricingSar(result.rooms.quad.costSar)}
              </strong>
            </div>
          </div>

          <div className="hidden overflow-x-auto border-y border-outline-variant/35 md:block">
            <table className="w-full min-w-[46rem] border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/40 bg-surface-container-low/70 text-left">
                <th className="px-3 py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                  Keterangan
                </th>
                <th className="w-40 px-3 py-3 text-right text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                  Nilai SAR
                </th>
                <th className="w-56 px-3 py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                  Dasar biaya
                </th>
                <th className="w-36 px-3 py-3 text-right text-[11px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant">
                  Per pax
                </th>
                <th className="w-14 px-3 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/30">
              {value.costsSar.map((cost, index) => {
                const perPaxSar =
                  cost.mode === "groupDividedByPax"
                    ? cost.amountSar / result.assumptions.totalPax
                    : cost.amountSar;

                return (
                  <tr key={`cost-row-${index}`} className="bg-surface-container-lowest">
                    <td className="px-2 py-2.5 align-top">
                      <input
                        value={cost.label}
                        maxLength={PRICING_FIELD_LIMITS.costLabel}
                        onChange={(event) => updateCost(index, { label: event.target.value })}
                        aria-label={`Keterangan biaya ${index + 1}`}
                        className="serene-input serene-input-sm"
                      />
                    </td>
                    <td className="px-2 py-2.5 align-top">
                      <PricingNumberInput
                        min={0}
                        allowDecimals
                        value={cost.amountSar}
                        onChange={(amountSar) => updateCost(index, { amountSar })}
                        ariaLabel={`Nilai SAR ${cost.label || index + 1}`}
                        className="serene-input-sm"
                      />
                    </td>
                    <td className="px-2 py-2.5 align-top">
                      <SereneSelect
                        value={cost.mode}
                        onChange={(event) =>
                          updateCost(index, {
                            mode: event.target.value as PackagePricingCostMode,
                          })
                        }
                        aria-label={`Dasar biaya ${cost.label || index + 1}`}
                        className="serene-select flex h-8 items-center py-1 text-xs"
                      >
                        <option value="perPax">Per pax</option>
                        <option value="groupDividedByPax">Group / total pax</option>
                      </SereneSelect>
                      {cost.mode === "groupDividedByPax" ? (
                        <p className="mt-1 text-[11px] font-medium text-on-surface-variant">
                          ÷ {result.assumptions.totalPax} pax
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 align-top text-right text-sm font-bold tabular-nums text-on-surface">
                      {formatPricingSar(perPaxSar)}
                    </td>
                    <td className="px-2 py-2.5 align-top text-right">
                      <IconButton
                        icon="delete"
                        variant="danger"
                        size="sm"
                        onClick={() => deleteCost(index)}
                        aria-label={`Hapus biaya ${cost.label || index + 1}`}
                      />
                    </td>
                  </tr>
                );
              })}

              {value.costsSar.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center text-sm text-on-surface-variant"
                  >
                    Belum ada komponen biaya SAR. Tambahkan item Per pax atau Group di atas.
                  </td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr className="border-t border-outline-variant/40 bg-surface-container-low/80">
                <td
                  colSpan={3}
                  className="px-3 py-2.5 text-xs font-extrabold uppercase tracking-[0.1em] text-on-surface-variant"
                >
                  Total biaya layanan per pax
                </td>
                <td className="px-3 py-2.5 text-right text-sm font-extrabold tabular-nums text-primary">
                  {formatPricingSar(result.rooms.quad.costSar)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        </div>

        <div className="space-y-4 border-t border-outline-variant/35 pt-6">
          <SectionHeader icon="payments" title="Tambahan Akhir (IDR)" />
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField
              label="Fee marketing / pax"
              value={value.feeMarketingIdr}
              onChange={(feeMarketingIdr) => updatePricing({ feeMarketingIdr })}
              suffix="IDR"
              min={0}
            />
            <NumberField
              label="Margin / pax"
              value={value.marginIdr}
              onChange={(marginIdr) => updatePricing({ marginIdr })}
              suffix="IDR"
              min={0}
            />
          </div>
        </div>
      </section>

      <section className="serene-section overflow-hidden p-0">
        <div className="p-5 pb-4">
          <SectionHeader icon="monitoring" title="Rincian Hasil per Pax" />
        </div>
        <RoomResultBreakdown
          result={result}
          feeMarketingIdr={value.feeMarketingIdr}
          marginIdr={value.marginIdr}
        />
      </section>

      <DialogShell
        isOpen={isResetOpen}
        onClose={() => setIsResetOpen(false)}
        title="Reset worksheet?"
        size="sm"
      >
        <div className="space-y-5 p-5">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-tertiary-fixed text-on-tertiary-fixed-variant">
              <Icon name="warning" />
            </span>
            <p className="text-sm leading-relaxed text-on-surface-variant">
              Kembalikan semua asumsi, hotel, biaya SAR, fee, dan margin ke nilai awal?
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setIsResetOpen(false)}>
              Batal
            </Button>
            <Button variant="danger" onClick={confirmReset}>
              <Icon name="restart_alt" className="text-base" />
              Reset Worksheet
            </Button>
          </div>
        </div>
      </DialogShell>
    </div>
  );
}
