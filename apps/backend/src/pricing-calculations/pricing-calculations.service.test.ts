import { describe, expect } from "vitest";
import { Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import { runCase } from "../test/run-case";
import { withEnv } from "../test/with-env";
import { createDefaultPricingCalculation } from "./pricing-calculations.defaults";
import { PricingCalculationsService } from "./pricing-calculations.service";

describe("PricingCalculationsService", () => {
  runCase("lists default seeded worksheet in memory mode", async () => {
    await withEnv({ DATA_SOURCE: "memory" }, async () => {
      const service = new PricingCalculationsService({} as PrismaService);
      const worksheets = await service.listWorksheets();

      expect(worksheets.length).toBe(1);
      expect(worksheets[0]?.code).toBe("paket-1-umrah-ichwan-muharram");
      expect(worksheets[0]?.title).toBe("Paket 1 Umrah Ichwan Muharram");
      expect(worksheets[0]?.calculation.hotels.length).toBe(2);
    });
  });

  runCase("creates, updates, and deletes worksheets in memory mode", async () => {
    await withEnv({ DATA_SOURCE: "memory" }, async () => {
      const service = new PricingCalculationsService({} as PrismaService);
      const created = await service.createWorksheet({
        code: "paket-ramadhan-2026",
        title: "Paket Ramadhan 2026",
        notes: "Simulasi awal",
        calculation: createDefaultPricingCalculation(),
      });

      expect(created.code).toBe("paket-ramadhan-2026");
      expect(created.title).toBe("Paket Ramadhan 2026");

      await expect(
        service.createWorksheet({
          code: "paket-ramadhan-2026",
          title: "Duplicate",
          notes: "",
          calculation: createDefaultPricingCalculation(),
        }),
      ).rejects.toThrow(/sudah digunakan/i);

      const updated = await service.updateWorksheet(created.id, {
        title: "Paket Ramadhan Final",
        calculation: {
          ...createDefaultPricingCalculation(),
          marginIdr: 2500000,
        },
      });
      expect(updated.title).toBe("Paket Ramadhan Final");
      expect(updated.calculation.marginIdr).toBe(2500000);

      const deleted = await service.deleteWorksheet(created.id);
      expect(deleted).toEqual({ deleted: true, id: created.id });

      await expect(service.deleteWorksheet(created.id)).rejects.toThrow(/tidak ditemukan/i);
    });
  });

  runCase("falls back to memory outside production when Prisma model is missing", async () => {
    await withEnv({ DATA_SOURCE: "prisma", NODE_ENV: "test" }, async () => {
      const service = new PricingCalculationsService({} as PrismaService);
      const worksheets = await service.listWorksheets();

      expect(worksheets.length).toBe(1);
      expect(worksheets[0]?.code).toBe("paket-1-umrah-ichwan-muharram");
    });
  });

  runCase("fails fast in production when PricingWorksheet table is missing", async () => {
    await withEnv({ DATA_SOURCE: "prisma", NODE_ENV: "production" }, async () => {
      const prisma = {
        pricingWorksheet: {
          count: async () => {
            throw new Prisma.PrismaClientKnownRequestError("missing table", {
              code: "P2021",
              clientVersion: "unit-test",
              meta: { table: "public.PricingWorksheet" },
            });
          },
        },
      } as unknown as PrismaService;

      const service = new PricingCalculationsService(prisma);
      await expect(service.listWorksheets()).rejects.toThrow(/PricingWorksheet/i);
    });
  });
});
