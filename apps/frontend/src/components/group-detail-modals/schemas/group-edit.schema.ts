import * as z from "zod/v4";
import { getMinimumBusCountForPax } from "../../../shared/app-domain";

export function createGroupEditModalSchema() {
  return z
    .object({
      code: z.string().trim().min(1, "Group number tidak boleh kosong."),
      name: z.string().trim().min(1, "Group name tidak boleh kosong."),
      parentGroupId: z.string().optional(),
      pax: z
        .string()
        .trim()
        .min(1, "Total pax wajib diisi.")
        .refine((value) => {
          const parsed = Number.parseInt(value, 10);
          return Number.isFinite(parsed) && parsed > 0;
        }, "Total pax harus lebih dari 0."),
      under12Pax: z
        .string()
        .trim()
        .optional()
        .refine((value) => {
          if (value === undefined) {
            return true;
          }
          return /^\d+$/.test(value);
        }, "Jumlah anak <12 tahun harus berupa bilangan bulat 0 atau lebih."),
      totalBuses: z
        .string()
        .trim()
        .min(1, "Required bus wajib diisi.")
        .refine((value) => {
          const parsed = Number.parseInt(value, 10);
          return Number.isFinite(parsed) && parsed > 0;
        }, "Required bus harus lebih dari 0."),
      arrivalDate: z.string().trim().min(1, "Start Date wajib diisi."),
      returnDate: z.string().trim().min(1, "End Date wajib diisi."),
    })
    .superRefine((values, context) => {
      const parsedPax = Number.parseInt(values.pax, 10);
      const parsedTotalBuses = Number.parseInt(values.totalBuses, 10);
      if (
        Number.isFinite(parsedPax) &&
        parsedPax > 0 &&
        values.under12Pax !== undefined &&
        /^\d+$/.test(values.under12Pax.trim()) &&
        Number.parseInt(values.under12Pax.trim(), 10) >= parsedPax
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["under12Pax"],
          message: "Jumlah anak <12 tahun harus lebih kecil dari total pax.",
        });
      }

      if (
        !Number.isFinite(parsedPax) ||
        parsedPax <= 0 ||
        !Number.isFinite(parsedTotalBuses) ||
        parsedTotalBuses <= 0
      ) {
        return;
      }

      const minimumRequiredBusCount = getMinimumBusCountForPax(parsedPax);
      if (parsedTotalBuses < minimumRequiredBusCount) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["totalBuses"],
          message: `Minimal ${minimumRequiredBusCount} bus diperlukan untuk ${parsedPax} pax.`,
        });
      }

      if (values.returnDate < values.arrivalDate) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["returnDate"],
          message: "End Date tidak boleh sebelum Start Date.",
        });
      }
    });
}
