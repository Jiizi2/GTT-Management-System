import { BadRequestException } from "@nestjs/common";
import { ChecklistAssignmentStatus } from "@prisma/client";
import type { ChecklistAssignmentSyncResult } from "../groups.service-types";
import {
  toIsoDateOnly,
  parseIsoDateOnly as pureParseIsoDateOnly,
  toUtcMidnightDate,
} from "../../utils/date-helpers";

export { toIsoDateOnly, toUtcMidnightDate };

export function parseIsoDateOnly(value: string): string {
  try {
    return pureParseIsoDateOnly(value);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    throw new BadRequestException(message);
  }
}

export function toShortDateLabel(value: Date): string {
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${value.getUTCDate()} ${monthNames[value.getUTCMonth()]}`;
}

export function validateTravelDateRangeOrThrow(arrivalDateIso: string, returnDateIso: string): void {
  if (returnDateIso < arrivalDateIso) {
    throw new BadRequestException("Return date must be on or after arrival date.");
  }
}

export function validateUnder12PaxOrThrow(pax: number, under12Pax?: number | null): number {
  const normalized = under12Pax ?? 0;
  if (!Number.isInteger(normalized) || normalized < 0 || normalized >= pax) {
    throw new BadRequestException(
      "Jumlah anak di bawah 12 tahun harus 0 atau lebih dan kurang dari total pax.",
    );
  }
  return normalized;
}

export function resolveAgreementRequiredPax(pax: number, under12Pax?: number | null): number {
  const safePax = Math.max(1, Math.floor(pax));
  const safeUnder12 = Math.max(0, Math.min(Math.max(0, safePax - 1), Math.floor(under12Pax ?? 0)));
  return Math.max(1, safePax - safeUnder12);
}

function normalizeChecklistIdentityPart(value: string): string {
  return value.trim().toUpperCase();
}

export function buildChecklistAssignmentIdentity({
  tripDateIso,
  scheduledTime,
  activity,
  tripLabel,
}: {
  tripDateIso: string;
  scheduledTime: string;
  activity: string;
  tripLabel: string;
}): string {
  return [
    normalizeChecklistIdentityPart(tripDateIso),
    normalizeChecklistIdentityPart(scheduledTime),
    normalizeChecklistIdentityPart(activity),
    normalizeChecklistIdentityPart(tripLabel),
  ].join("|");
}

export function toChecklistAssignmentSyncResult(
  groupCode: string,
  assignment: {
    id: string;
    tripDate: string;
    activity: string;
    tripLabel: string;
    requiredBusCount: number;
    scheduledTime: string;
    transferByTrain?: boolean;
    trainDepartureTime?: string;
    stationPickupTime?: string;
    status?: ChecklistAssignmentStatus;
    drivers: Array<{
      slotNumber: number;
      name: string;
      phone: string;
      plateNumber: string;
      isVerified?: boolean;
    }>;
  },
): ChecklistAssignmentSyncResult {
  return {
    id: assignment.id,
    groupCode: groupCode.trim().toUpperCase(),
    tripDate: assignment.tripDate,
    activity: assignment.activity,
    tripLabel: assignment.tripLabel,
    requiredBusCount: assignment.requiredBusCount,
    scheduledTime: assignment.scheduledTime,
    transferByTrain: Boolean(assignment.transferByTrain),
    trainDepartureTime: assignment.trainDepartureTime,
    stationPickupTime: assignment.stationPickupTime,
    status: assignment.status ?? ChecklistAssignmentStatus.NOT_COMPLETE,
    drivers: assignment.drivers.map((driver) => ({
      slotNumber: driver.slotNumber,
      name: driver.name,
      phone: driver.phone,
      plateNumber: driver.plateNumber,
      isVerified: Boolean(driver.isVerified),
    })),
  };
}

export function extractGroupId(group: unknown): string | undefined {
  if (typeof group !== "object" || group === null || !("id" in group)) {
    return undefined;
  }

  const id = (group as { id?: unknown }).id;
  return typeof id === "string" ? id.trim() || undefined : undefined;
}

export function extractGroupCode(group: unknown): string | undefined {
  if (typeof group !== "object" || group === null) {
    return undefined;
  }

  const code =
    "code" in group
      ? (group as { code?: unknown }).code
      : "groupCode" in group
        ? (group as { groupCode?: unknown }).groupCode
        : undefined;
  return typeof code === "string" ? code.trim().toUpperCase() : undefined;
}
