import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma } from "@prisma/client";
import {
  resolveConfiguredDataSource,
  resolveConfiguredNodeEnv,
} from "../config/app-config";
import { createStructuredLogger } from "../logging/create-structured-logger";
import { PrismaService } from "../prisma/prisma.service";
import {
  createDefaultPricingCalculation,
  DEFAULT_PRICING_WORKSHEETS,
} from "./pricing-calculations.defaults";
import type {
  CreatePricingWorksheetDto,
  PricingCalculationDto,
  UpdatePricingWorksheetDto,
} from "./dto/pricing-worksheet.dto";
import type {
  PricingCalculation,
  PricingCostMode,
  PricingHotel,
  PricingWorksheetItem,
} from "./pricing-calculations.types";

type MemoryPricingWorksheet = {
  id: string;
  code: string;
  title: string;
  notes: string;
  calculation: PricingCalculation;
  createdAtIso: string;
  updatedAtIso: string;
};

type PrismaPricingWorksheetRecord = {
  id: string;
  code: string;
  title: string;
  notes: string;
  calculation: Prisma.JsonValue;
  createdAt: Date;
  updatedAt: Date;
};

function normalizeRequiredText(value: string, fieldLabel: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new BadRequestException(`${fieldLabel} wajib diisi.`);
  }
  return trimmed;
}

function normalizeCode(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new BadRequestException("Kode worksheet wajib diisi.");
  }
  return trimmed;
}

function normalizeFiniteNonNegative(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function normalizeFinitePositive(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

function normalizeCalculation(raw: unknown): PricingCalculation {
  const defaults = createDefaultPricingCalculation();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return defaults;
  }

  const record = raw as Partial<PricingCalculationDto>;
  const hotelsSource = Array.isArray(record.hotels) ? record.hotels : [];
  const hotels: PricingHotel[] =
    hotelsSource.length > 0
      ? hotelsSource.map((hotel) => {
          const hotelRecord = (hotel ?? {}) as Partial<PricingHotel>;
          const rates = hotelRecord.roomRatesSar ?? { quint: 0, quad: 0, triple: 0, double: 0 };
          return {
            city: typeof hotelRecord.city === "string" && hotelRecord.city.trim() ? hotelRecord.city.trim() : "Makkah",
            name: typeof hotelRecord.name === "string" && hotelRecord.name.trim() ? hotelRecord.name.trim() : "Hotel",
            starRating: Math.min(5, normalizeFiniteNonNegative(hotelRecord.starRating, 5)),
            nights: normalizeFiniteNonNegative(hotelRecord.nights, 0),
            roomRatesSar: {
              quint: normalizeFiniteNonNegative(rates.quint, 0),
              quad: normalizeFiniteNonNegative(rates.quad, 0),
              triple: normalizeFiniteNonNegative(rates.triple, 0),
              double: normalizeFiniteNonNegative(rates.double, 0),
            },
          };
        })
      : defaults.hotels;

  const costsSource = Array.isArray(record.costsSar) ? record.costsSar : [];
  const costsSar = costsSource.map((cost) => {
    const costRecord = (cost ?? {}) as Partial<{ label: string; amountSar: number; mode: PricingCostMode }>;
    const mode: PricingCostMode = costRecord.mode === "groupDividedByPax" ? "groupDividedByPax" : "perPax";
    return {
      label: typeof costRecord.label === "string" && costRecord.label.trim() ? costRecord.label.trim() : "Biaya",
      amountSar: normalizeFiniteNonNegative(costRecord.amountSar, 0),
      mode,
    };
  });

  return {
    enabled: typeof record.enabled === "boolean" ? record.enabled : true,
    totalPax: Math.max(1, Math.trunc(normalizeFinitePositive(record.totalPax, defaults.totalPax))),
    tourLeaderCount: Math.max(0, Math.trunc(normalizeFiniteNonNegative(record.tourLeaderCount, defaults.tourLeaderCount))),
    programNights: Math.max(0, Math.trunc(normalizeFiniteNonNegative(record.programNights, defaults.programNights))),
    programDays: Math.max(0, Math.trunc(normalizeFiniteNonNegative(record.programDays, defaults.programDays))),
    sarPerUsd: normalizeFinitePositive(record.sarPerUsd, defaults.sarPerUsd),
    idrPerUsd: normalizeFinitePositive(record.idrPerUsd, defaults.idrPerUsd),
    ticketUsd: normalizeFiniteNonNegative(record.ticketUsd, defaults.ticketUsd),
    airline: typeof record.airline === "string" ? record.airline.trim() : "",
    hotels,
    costsSar,
    feeMarketingIdr: normalizeFiniteNonNegative(record.feeMarketingIdr, 0),
    marginIdr: normalizeFiniteNonNegative(record.marginIdr, 0),
  };
}

function isPricingTableMissingError(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }

  if (error.code !== "P2021") {
    return false;
  }

  const tableName = (error.meta as { table?: unknown } | undefined)?.table;
  return typeof tableName === "string" && tableName.includes("PricingWorksheet");
}

function isPricingModelMissingError(error: unknown): boolean {
  if (!(error instanceof BadRequestException)) {
    return false;
  }

  const response = error.getResponse();
  const message =
    typeof response === "string"
      ? response
      : typeof response === "object" && response && "message" in response
        ? String((response as { message?: unknown }).message ?? "")
        : "";

  return message.includes("Prisma client belum memuat model PricingWorksheet");
}

function createInitialMemoryWorksheets(): MemoryPricingWorksheet[] {
  const nowIso = new Date().toISOString();
  return DEFAULT_PRICING_WORKSHEETS.map((seed, index) => ({
    id: `pw-${String(index + 1).padStart(4, "0")}`,
    code: seed.code,
    title: seed.title,
    notes: seed.notes,
    calculation: structuredClone(seed.calculation),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  }));
}

@Injectable()
export class PricingCalculationsService {
  private readonly dataSource: "memory" | "prisma";
  private readonly nodeEnv: string;
  private readonly logger = createStructuredLogger(PricingCalculationsService.name);
  private readonly memoryWorksheets: MemoryPricingWorksheet[] = createInitialMemoryWorksheets();
  private prismaSeedPromise: Promise<void> | null = null;
  private prismaReadFallbackReason: "missing-table" | "missing-client" | null = null;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    private readonly configService?: ConfigService,
  ) {
    this.dataSource = resolveConfiguredDataSource(this.configService);
    this.nodeEnv = resolveConfiguredNodeEnv(this.configService);
  }

  async listWorksheets(): Promise<PricingWorksheetItem[]> {
    if (this.dataSource === "prisma") {
      await this.ensurePrismaDefaultsSeeded();
      if (this.canUsePrismaStorage()) {
        const model = this.getPrismaModelOrThrow();
        const records = await model.findMany({
          orderBy: [{ createdAt: "asc" }],
        });
        return records.map((record) => this.mapPrismaWorksheet(record));
      }
    }

    return this.memoryWorksheets.map((item) => this.mapMemoryWorksheet(item));
  }

  async createWorksheet(payload: CreatePricingWorksheetDto): Promise<PricingWorksheetItem> {
    const code = normalizeCode(payload.code);
    const title = normalizeRequiredText(payload.title, "Judul kalkulasi");
    const notes = payload.notes?.trim() ?? "";
    const calculation = normalizeCalculation(payload.calculation);

    if (this.dataSource === "prisma") {
      await this.ensurePrismaDefaultsSeeded();
      this.assertPrismaStorageWritable();
      const model = this.getPrismaModelOrThrow();

      const existing = await model.findUnique({
        where: { code },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException(`Kode worksheet '${code}' sudah digunakan.`);
      }

      try {
        const created = await model.create({
          data: {
            code,
            title,
            notes,
            calculation: calculation as unknown as Prisma.InputJsonValue,
          },
        });
        this.logMutation("pricing-calculations.created", { id: created.id, code });
        return this.mapPrismaWorksheet(created);
      } catch (error: unknown) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new ConflictException(`Kode worksheet '${code}' sudah digunakan.`);
        }
        throw error;
      }
    }

    const duplicate = this.memoryWorksheets.find(
      (item) => item.code.trim().toLowerCase() === code.toLowerCase(),
    );
    if (duplicate) {
      throw new ConflictException(`Kode worksheet '${code}' sudah digunakan.`);
    }

    const nowIso = new Date().toISOString();
    const created: MemoryPricingWorksheet = {
      id: randomUUID(),
      code,
      title,
      notes,
      calculation,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    this.memoryWorksheets.push(created);
    this.logMutation("pricing-calculations.created", { id: created.id, code });
    return this.mapMemoryWorksheet(created);
  }

  async updateWorksheet(
    worksheetId: string,
    payload: UpdatePricingWorksheetDto,
  ): Promise<PricingWorksheetItem> {
    const normalizedId = worksheetId.trim();
    if (!normalizedId) {
      throw new BadRequestException("ID worksheet wajib diisi.");
    }

    if (this.dataSource === "prisma") {
      await this.ensurePrismaDefaultsSeeded();
      this.assertPrismaStorageWritable();
      const model = this.getPrismaModelOrThrow();

      const current = await model.findUnique({
        where: { id: normalizedId },
      });
      if (!current) {
        throw new NotFoundException(`Worksheet kalkulasi '${worksheetId}' tidak ditemukan.`);
      }

      const nextCode = payload.code !== undefined ? normalizeCode(payload.code) : current.code;
      const nextTitle =
        payload.title !== undefined
          ? normalizeRequiredText(payload.title, "Judul kalkulasi")
          : current.title;
      const nextNotes = payload.notes !== undefined ? payload.notes.trim() : current.notes;
      const nextCalculation =
        payload.calculation !== undefined
          ? normalizeCalculation(payload.calculation)
          : normalizeCalculation(current.calculation);

      if (nextCode !== current.code) {
        const duplicate = await model.findUnique({
          where: { code: nextCode },
          select: { id: true },
        });
        if (duplicate && duplicate.id !== current.id) {
          throw new ConflictException(`Kode worksheet '${nextCode}' sudah digunakan.`);
        }
      }

      try {
        const updated = await model.update({
          where: { id: normalizedId },
          data: {
            code: nextCode,
            title: nextTitle,
            notes: nextNotes,
            calculation: nextCalculation as unknown as Prisma.InputJsonValue,
          },
        });
        this.logMutation("pricing-calculations.updated", { id: updated.id, code: updated.code });
        return this.mapPrismaWorksheet(updated);
      } catch (error: unknown) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new ConflictException(`Kode worksheet '${nextCode}' sudah digunakan.`);
        }
        throw error;
      }
    }

    const index = this.memoryWorksheets.findIndex((item) => item.id === normalizedId);
    if (index < 0) {
      throw new NotFoundException(`Worksheet kalkulasi '${worksheetId}' tidak ditemukan.`);
    }

    const current = this.memoryWorksheets[index];
    const nextCode = payload.code !== undefined ? normalizeCode(payload.code) : current.code;
    const nextTitle =
      payload.title !== undefined
        ? normalizeRequiredText(payload.title, "Judul kalkulasi")
        : current.title;
    const nextNotes = payload.notes !== undefined ? payload.notes.trim() : current.notes;
    const nextCalculation =
      payload.calculation !== undefined
        ? normalizeCalculation(payload.calculation)
        : current.calculation;

    const duplicate = this.memoryWorksheets.find(
      (item) =>
        item.id !== current.id && item.code.trim().toLowerCase() === nextCode.toLowerCase(),
    );
    if (duplicate) {
      throw new ConflictException(`Kode worksheet '${nextCode}' sudah digunakan.`);
    }

    const updated: MemoryPricingWorksheet = {
      ...current,
      code: nextCode,
      title: nextTitle,
      notes: nextNotes,
      calculation: nextCalculation,
      updatedAtIso: new Date().toISOString(),
    };
    this.memoryWorksheets[index] = updated;
    this.logMutation("pricing-calculations.updated", { id: updated.id, code: updated.code });
    return this.mapMemoryWorksheet(updated);
  }

  async deleteWorksheet(worksheetId: string): Promise<{ deleted: true; id: string }> {
    const normalizedId = worksheetId.trim();
    if (!normalizedId) {
      throw new BadRequestException("ID worksheet wajib diisi.");
    }

    if (this.dataSource === "prisma") {
      await this.ensurePrismaDefaultsSeeded();
      this.assertPrismaStorageWritable();
      const model = this.getPrismaModelOrThrow();

      const current = await model.findUnique({
        where: { id: normalizedId },
      });
      if (!current) {
        throw new NotFoundException(`Worksheet kalkulasi '${worksheetId}' tidak ditemukan.`);
      }

      await model.delete({ where: { id: normalizedId } });
      this.logMutation("pricing-calculations.deleted", { id: current.id, code: current.code });
      return { deleted: true, id: current.id };
    }

    const index = this.memoryWorksheets.findIndex((item) => item.id === normalizedId);
    if (index < 0) {
      throw new NotFoundException(`Worksheet kalkulasi '${worksheetId}' tidak ditemukan.`);
    }

    const [deleted] = this.memoryWorksheets.splice(index, 1);
    this.logMutation("pricing-calculations.deleted", { id: deleted.id, code: deleted.code });
    return { deleted: true, id: deleted.id };
  }

  private mapMemoryWorksheet(item: MemoryPricingWorksheet): PricingWorksheetItem {
    return {
      id: item.id,
      code: item.code,
      title: item.title,
      notes: item.notes,
      calculation: item.calculation,
      createdAt: item.createdAtIso,
      updatedAt: item.updatedAtIso,
    };
  }

  private mapPrismaWorksheet(record: PrismaPricingWorksheetRecord): PricingWorksheetItem {
    return {
      id: record.id,
      code: record.code,
      title: record.title,
      notes: record.notes,
      calculation: normalizeCalculation(record.calculation),
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }

  private canUsePrismaStorage(): boolean {
    return this.dataSource === "prisma" && this.prismaReadFallbackReason === null;
  }

  private shouldAllowPrismaReadFallback(): boolean {
    return this.nodeEnv !== "production";
  }

  private assertPrismaStorageWritable(): void {
    if (this.prismaReadFallbackReason === null) {
      return;
    }

    if (this.prismaReadFallbackReason === "missing-client") {
      throw new BadRequestException(
        "Prisma client belum memuat model PricingWorksheet. Jalankan `npm run db:generate --workspace backend`, lalu restart backend.",
      );
    }

    throw new BadRequestException(
      "Tabel PricingWorksheet belum ada di database. Jalankan `npm run db:migrate:backend`, lalu restart backend.",
    );
  }

  private createPrismaReadUnavailableError(
    reason: "missing-table" | "missing-client",
  ): InternalServerErrorException {
    if (reason === "missing-client") {
      return new InternalServerErrorException(
        "Prisma client belum memuat model PricingWorksheet. Jalankan `npm run db:generate --workspace backend`, lalu restart backend.",
      );
    }

    return new InternalServerErrorException(
      "Tabel PricingWorksheet belum ada di database. Jalankan `npm run db:migrate:backend`, lalu restart backend.",
    );
  }

  private getPrismaModelOrThrow(): {
    count: () => Promise<number>;
    findMany: (args?: unknown) => Promise<PrismaPricingWorksheetRecord[]>;
    findUnique: (args: unknown) => Promise<PrismaPricingWorksheetRecord | null>;
    create: (args: unknown) => Promise<PrismaPricingWorksheetRecord>;
    update: (args: unknown) => Promise<PrismaPricingWorksheetRecord>;
    delete: (args: unknown) => Promise<PrismaPricingWorksheetRecord>;
  } {
    const prismaRecord = this.prisma as unknown as Record<string, unknown>;
    const model = prismaRecord.pricingWorksheet;

    if (!model || typeof model !== "object") {
      throw new BadRequestException(
        "Prisma client belum memuat model PricingWorksheet. Jalankan `npm run db:generate --workspace backend`, lalu restart backend.",
      );
    }

    return model as {
      count: () => Promise<number>;
      findMany: (args?: unknown) => Promise<PrismaPricingWorksheetRecord[]>;
      findUnique: (args: unknown) => Promise<PrismaPricingWorksheetRecord | null>;
      create: (args: unknown) => Promise<PrismaPricingWorksheetRecord>;
      update: (args: unknown) => Promise<PrismaPricingWorksheetRecord>;
      delete: (args: unknown) => Promise<PrismaPricingWorksheetRecord>;
    };
  }

  private async ensurePrismaDefaultsSeeded(): Promise<void> {
    if (this.dataSource !== "prisma" || this.prismaReadFallbackReason !== null) {
      return;
    }

    if (!this.prismaSeedPromise) {
      this.prismaSeedPromise = this.seedPrismaDefaults();
    }

    try {
      await this.prismaSeedPromise;
    } catch (error: unknown) {
      this.prismaSeedPromise = null;

      if (isPricingTableMissingError(error)) {
        if (!this.shouldAllowPrismaReadFallback()) {
          throw this.createPrismaReadUnavailableError("missing-table");
        }

        this.prismaReadFallbackReason = "missing-table";
        this.logger.warn(
          { reason: "missing-table" },
          "Pricing calculations storage fell back to in-memory reads because the Prisma table is missing.",
        );
        return;
      }

      if (isPricingModelMissingError(error)) {
        if (!this.shouldAllowPrismaReadFallback()) {
          throw this.createPrismaReadUnavailableError("missing-client");
        }

        this.prismaReadFallbackReason = "missing-client";
        this.logger.warn(
          { reason: "missing-client" },
          "Pricing calculations storage fell back to in-memory reads because the Prisma client is outdated.",
        );
        return;
      }

      throw error;
    }
  }

  private async seedPrismaDefaults(): Promise<void> {
    const model = this.getPrismaModelOrThrow();
    const existingCount = await model.count();
    if (existingCount > 0) {
      return;
    }

    for (const seed of DEFAULT_PRICING_WORKSHEETS) {
      const existing = await model.findUnique({
        where: { code: seed.code },
        select: { id: true },
      });
      if (!existing) {
        await model.create({
          data: {
            code: seed.code,
            title: seed.title,
            notes: seed.notes,
            calculation: seed.calculation as unknown as Prisma.InputJsonValue,
          },
        });
      }
    }
  }

  private logMutation(action: string, details: Record<string, unknown>): void {
    this.logger.info(
      {
        action,
        dataSource: this.dataSource,
        ...details,
      },
      "Pricing calculation worksheet mutation completed.",
    );
  }
}
