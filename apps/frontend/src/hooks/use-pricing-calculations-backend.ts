import { fetchBackendParsed } from "../shared/api-client";
import { extractBackendErrorMessage } from "../shared/api-error";
import {
  createDefaultPackagePricingCalculation,
  type PackagePricingCalculation,
  type PackagePricingCostMode,
  type PackagePricingHotel,
  type PackagePricingWorksheet,
} from "../shared/package-pricing";

export type CreatePricingWorksheetPayload = {
  code: string;
  title: string;
  notes?: string;
  calculation: PackagePricingCalculation;
};

export type UpdatePricingWorksheetPayload = {
  code?: string;
  title?: string;
  notes?: string;
  calculation?: PackagePricingCalculation;
};

function readString(value: unknown, fallback = ""): string {
  if (typeof value !== "string") {
    return fallback;
  }

  const trimmed = value.trim();
  return trimmed || fallback;
}

function readNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return fallback;
}

function readNonNegativeNumber(value: unknown, fallback = 0): number {
  const parsed = readNumber(value, fallback);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function readPositiveNumber(value: unknown, fallback: number): number {
  const parsed = readNumber(value, fallback);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function mapCalculation(raw: unknown): PackagePricingCalculation {
  const defaults = createDefaultPackagePricingCalculation();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return defaults;
  }

  const record = raw as Record<string, unknown>;
  const rawHotels = Array.isArray(record.hotels) ? record.hotels : [];
  const hotels: PackagePricingHotel[] =
    rawHotels.length > 0
      ? rawHotels.map((entry) => {
          const item = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
          const rates =
            item.roomRatesSar && typeof item.roomRatesSar === "object"
              ? (item.roomRatesSar as Record<string, unknown>)
              : {};

          return {
            city: readString(item.city, "Makkah"),
            name: readString(item.name, "Hotel"),
            starRating: Math.min(5, readNonNegativeNumber(item.starRating, 5)),
            nights: readNonNegativeNumber(item.nights, 0),
            roomRatesSar: {
              quint: readNonNegativeNumber(rates.quint, 0),
              quad: readNonNegativeNumber(rates.quad, 0),
              triple: readNonNegativeNumber(rates.triple, 0),
              double: readNonNegativeNumber(rates.double, 0),
            },
          };
        })
      : defaults.hotels;

  const rawCosts = Array.isArray(record.costsSar) ? record.costsSar : [];
  const costsSar = rawCosts.map((entry) => {
    const item = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
    const mode: PackagePricingCostMode =
      item.mode === "groupDividedByPax" ? "groupDividedByPax" : "perPax";

    return {
      label: readString(item.label, "Biaya"),
      amountSar: readNonNegativeNumber(item.amountSar, 0),
      mode,
    };
  });

  return {
    enabled: typeof record.enabled === "boolean" ? record.enabled : true,
    totalPax: Math.max(1, Math.trunc(readPositiveNumber(record.totalPax, defaults.totalPax))),
    tourLeaderCount: Math.max(
      0,
      Math.trunc(readNonNegativeNumber(record.tourLeaderCount, defaults.tourLeaderCount)),
    ),
    programNights: Math.max(
      0,
      Math.trunc(readNonNegativeNumber(record.programNights, defaults.programNights)),
    ),
    programDays: Math.max(
      0,
      Math.trunc(readNonNegativeNumber(record.programDays, defaults.programDays)),
    ),
    sarPerUsd: readPositiveNumber(record.sarPerUsd, defaults.sarPerUsd),
    idrPerUsd: readPositiveNumber(record.idrPerUsd, defaults.idrPerUsd),
    ticketUsd: readNonNegativeNumber(record.ticketUsd, defaults.ticketUsd),
    airline: typeof record.airline === "string" ? record.airline.trim() : "",
    hotels,
    costsSar,
    feeMarketingIdr: readNonNegativeNumber(record.feeMarketingIdr, 0),
    marginIdr: readNonNegativeNumber(record.marginIdr, 0),
  };
}

function mapWorksheet(value: unknown): PackagePricingWorksheet | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const id = readString(record.id);
  const code = readString(record.code, id);
  const title = readString(record.title);

  if (!id || !title) {
    return null;
  }

  return {
    id,
    code: code || id,
    title,
    notes: typeof record.notes === "string" ? record.notes : "",
    calculation: mapCalculation(record.calculation),
    createdAt: readString(record.createdAt) || undefined,
    updatedAt: readString(record.updatedAt) || undefined,
  };
}

export async function fetchPricingWorksheetsFromBackend({
  signal,
}: {
  signal?: AbortSignal;
} = {}): Promise<PackagePricingWorksheet[]> {
  const { response, payload, responseText } = await fetchBackendParsed("/pricing-calculations", {
    method: "GET",
    signal,
  });

  if (!response.ok) {
    throw new Error(
      extractBackendErrorMessage(response.status, payload, responseText, "Data kalkulasi gagal dimuat"),
    );
  }

  if (!Array.isArray(payload)) {
    throw new Error("Response daftar kalkulasi harga tidak valid.");
  }

  return payload
    .map((entry) => mapWorksheet(entry))
    .filter((entry): entry is PackagePricingWorksheet => entry !== null);
}

export async function createPricingWorksheetInBackend(
  payload: CreatePricingWorksheetPayload,
): Promise<PackagePricingWorksheet> {
  const {
    response,
    payload: responsePayload,
    responseText,
  } = await fetchBackendParsed("/pricing-calculations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(
      extractBackendErrorMessage(response.status, responsePayload, responseText, "Worksheet gagal dibuat"),
    );
  }

  const mapped = mapWorksheet(responsePayload);
  if (!mapped) {
    throw new Error("Response pembuatan worksheet kalkulasi tidak valid.");
  }

  return mapped;
}

export async function updatePricingWorksheetInBackend(
  worksheetId: string,
  payload: UpdatePricingWorksheetPayload,
): Promise<PackagePricingWorksheet> {
  const normalizedId = worksheetId.trim();
  if (!normalizedId) {
    throw new Error("ID worksheet wajib diisi.");
  }

  const {
    response,
    payload: responsePayload,
    responseText,
  } = await fetchBackendParsed(`/pricing-calculations/${encodeURIComponent(normalizedId)}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(
      extractBackendErrorMessage(response.status, responsePayload, responseText, "Worksheet gagal disimpan"),
    );
  }

  const mapped = mapWorksheet(responsePayload);
  if (!mapped) {
    throw new Error("Response update worksheet kalkulasi tidak valid.");
  }

  return mapped;
}

export async function deletePricingWorksheetInBackend(worksheetId: string): Promise<void> {
  const normalizedId = worksheetId.trim();
  if (!normalizedId) {
    throw new Error("ID worksheet wajib diisi.");
  }

  const { response, payload, responseText } = await fetchBackendParsed(
    `/pricing-calculations/${encodeURIComponent(normalizedId)}`,
    { method: "DELETE" },
  );

  if (!response.ok) {
    throw new Error(
      extractBackendErrorMessage(response.status, payload, responseText, "Worksheet gagal dihapus"),
    );
  }
}
