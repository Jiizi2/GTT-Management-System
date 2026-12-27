import {
  createDefaultPackagePricingCalculation,
  type PackagePricingWorksheet,
} from "../../../shared/package-pricing";

export const PRICING_FIELD_LIMITS = {
  code: 120,
  title: 180,
  notes: 2000,
  airline: 120,
  hotelCity: 120,
  hotelName: 160,
  costLabel: 160,
} as const;

export function slugifyWorksheetCode(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "kalkulasi";
}

function truncateCodeBase(base: string, suffix: string): string {
  const maxBaseLength = Math.max(1, PRICING_FIELD_LIMITS.code - suffix.length);
  const sliced = base.slice(0, maxBaseLength).replace(/-+$/g, "");
  return `${sliced || "kalkulasi"}${suffix}`;
}

export function buildUniqueWorksheetCode(
  base: string,
  existing: readonly PackagePricingWorksheet[],
  excludeId?: string,
): string {
  const normalizedBase = slugifyWorksheetCode(base);
  const usedCodes = new Set(
    existing
      .filter((item) => item.id !== excludeId)
      .map((item) => item.code.trim().toLowerCase())
      .filter(Boolean),
  );

  const initialCandidate = truncateCodeBase(normalizedBase, "");
  if (!usedCodes.has(initialCandidate.toLowerCase())) {
    return initialCandidate;
  }

  for (let counter = 2; counter <= 999; counter += 1) {
    const candidate = truncateCodeBase(normalizedBase, `-${counter}`);
    if (!usedCodes.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  return truncateCodeBase(normalizedBase, `-${Date.now()}`);
}

function buildUniqueWorksheetTitle(
  baseTitle: string,
  existing: readonly PackagePricingWorksheet[],
  mode: "new" | "copy",
): string {
  const usedTitles = new Set(
    existing.map((item) => item.title.trim().toLowerCase()).filter(Boolean),
  );

  if (mode === "new") {
    const trimmedBase = baseTitle.trim().slice(0, PRICING_FIELD_LIMITS.title) || "Kalkulasi Baru";
    if (!usedTitles.has(trimmedBase.toLowerCase())) {
      return trimmedBase;
    }

    for (let counter = 2; counter <= 999; counter += 1) {
      const suffix = ` ${counter}`;
      const candidate = `${trimmedBase.slice(0, PRICING_FIELD_LIMITS.title - suffix.length).trimEnd()}${suffix}`;
      if (!usedTitles.has(candidate.toLowerCase())) {
        return candidate;
      }
    }

    return `${trimmedBase.slice(0, PRICING_FIELD_LIMITS.title - 8).trimEnd()} ${String(Date.now()).slice(-6)}`;
  }

  const trimmedSource = baseTitle.trim() || "Kalkulasi";
  const firstSuffix = " Copy";
  const firstCandidate = `${trimmedSource.slice(0, PRICING_FIELD_LIMITS.title - firstSuffix.length).trimEnd()}${firstSuffix}`;
  if (!usedTitles.has(firstCandidate.toLowerCase())) {
    return firstCandidate;
  }

  for (let counter = 2; counter <= 999; counter += 1) {
    const suffix = ` Copy ${counter}`;
    const candidate = `${trimmedSource.slice(0, PRICING_FIELD_LIMITS.title - suffix.length).trimEnd()}${suffix}`;
    if (!usedTitles.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  const fallbackSuffix = ` Copy ${String(Date.now()).slice(-4)}`;
  return `${trimmedSource.slice(0, PRICING_FIELD_LIMITS.title - fallbackSuffix.length).trimEnd()}${fallbackSuffix}`;
}

export function createUniqueWorksheetDraftPayload(existing: readonly PackagePricingWorksheet[]) {
  return {
    code: buildUniqueWorksheetCode("kalkulasi-baru", existing),
    title: buildUniqueWorksheetTitle("Kalkulasi Baru", existing, "new"),
    notes: "",
    calculation: createDefaultPackagePricingCalculation(),
  };
}

export function createDuplicateWorksheetPayload(
  source: PackagePricingWorksheet,
  existing: readonly PackagePricingWorksheet[],
) {
  const cleanSource = sanitizeWorksheetPayload(source);
  return {
    code: buildUniqueWorksheetCode(`${cleanSource.code}-copy`, existing),
    title: buildUniqueWorksheetTitle(cleanSource.title, existing, "copy"),
    notes: cleanSource.notes,
    calculation: structuredClone(cleanSource.calculation),
  };
}

export function sanitizeWorksheetPayload(item: PackagePricingWorksheet) {
  return {
    code: item.code.trim(),
    title: item.title.trim(),
    notes: item.notes.trim(),
    calculation: {
      ...item.calculation,
      airline: item.calculation.airline.trim(),
      hotels: item.calculation.hotels.map((hotel) => ({
        ...hotel,
        city: hotel.city.trim(),
        name: hotel.name.trim(),
      })),
      costsSar: item.calculation.costsSar.map((cost) => ({
        ...cost,
        label: cost.label.trim(),
      })),
    },
  };
}

export function buildWorksheetComparableSnapshot(item: PackagePricingWorksheet): string {
  return JSON.stringify(sanitizeWorksheetPayload(item));
}

export function hasDuplicateWorksheetCode(
  item: PackagePricingWorksheet,
  existing: readonly PackagePricingWorksheet[],
): boolean {
  const normalizedCode = item.code.trim().toLowerCase();
  if (!normalizedCode) {
    return false;
  }

  return existing.some(
    (entry) =>
      entry.id !== item.id && entry.code.trim().toLowerCase() === normalizedCode,
  );
}

export function validateWorksheetDraft(
  item: PackagePricingWorksheet,
  existing: readonly PackagePricingWorksheet[] = [],
): string[] {
  const errors: string[] = [];
  const trimmedTitle = item.title.trim();
  const trimmedCode = item.code.trim();

  if (!trimmedTitle) {
    errors.push("Judul kalkulasi wajib diisi.");
  } else if (trimmedTitle.length > PRICING_FIELD_LIMITS.title) {
    errors.push(`Judul kalkulasi maksimal ${PRICING_FIELD_LIMITS.title} karakter.`);
  }

  if (!trimmedCode) {
    errors.push("Kode worksheet wajib diisi.");
  } else if (trimmedCode.length > PRICING_FIELD_LIMITS.code) {
    errors.push(`Kode worksheet maksimal ${PRICING_FIELD_LIMITS.code} karakter.`);
  } else if (hasDuplicateWorksheetCode(item, existing)) {
    errors.push(`Kode worksheet "${trimmedCode}" sudah dipakai worksheet lain.`);
  }

  if (item.notes.trim().length > PRICING_FIELD_LIMITS.notes) {
    errors.push(`Catatan internal maksimal ${PRICING_FIELD_LIMITS.notes} karakter.`);
  }

  if (
    !Number.isFinite(item.calculation.totalPax) ||
    !Number.isInteger(item.calculation.totalPax) ||
    item.calculation.totalPax < 1
  ) {
    errors.push("Total pax minimal 1 orang.");
  }
  if (!Number.isFinite(item.calculation.sarPerUsd) || item.calculation.sarPerUsd <= 0) {
    errors.push("Kurs SAR per 1 USD harus lebih dari 0.");
  }
  if (!Number.isFinite(item.calculation.idrPerUsd) || item.calculation.idrPerUsd <= 0) {
    errors.push("Kurs IDR per 1 USD harus lebih dari 0.");
  }
  if (item.calculation.airline.trim().length > PRICING_FIELD_LIMITS.airline) {
    errors.push(`Nama maskapai maksimal ${PRICING_FIELD_LIMITS.airline} karakter.`);
  }
  if (item.calculation.hotels.length === 0) {
    errors.push("Minimal harus ada 1 hotel.");
  }

  item.calculation.hotels.forEach((hotel, index) => {
    const city = hotel.city.trim();
    const name = hotel.name.trim();
    if (!city) {
      errors.push(`Kota pada hotel #${index + 1} wajib diisi.`);
    } else if (city.length > PRICING_FIELD_LIMITS.hotelCity) {
      errors.push(`Kota pada hotel #${index + 1} maksimal ${PRICING_FIELD_LIMITS.hotelCity} karakter.`);
    }
    if (!name) {
      errors.push(`Nama hotel #${index + 1} wajib diisi.`);
    } else if (name.length > PRICING_FIELD_LIMITS.hotelName) {
      errors.push(`Nama hotel #${index + 1} maksimal ${PRICING_FIELD_LIMITS.hotelName} karakter.`);
    }
  });

  item.calculation.costsSar.forEach((cost, index) => {
    const label = cost.label.trim();
    if (!label) {
      errors.push(`Keterangan biaya SAR #${index + 1} wajib diisi.`);
    } else if (label.length > PRICING_FIELD_LIMITS.costLabel) {
      errors.push(
        `Keterangan biaya SAR #${index + 1} maksimal ${PRICING_FIELD_LIMITS.costLabel} karakter.`,
      );
    }
  });

  return errors;
}

export function formatWorksheetUpdatedAt(iso?: string): string | null {
  if (!iso) {
    return null;
  }

  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}
