-- CreateTable
CREATE TABLE "PricingWorksheet" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "calculation" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricingWorksheet_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PricingWorksheet_code_key" ON "PricingWorksheet"("code");

-- CreateIndex
CREATE INDEX "PricingWorksheet_updatedAt_idx" ON "PricingWorksheet"("updatedAt" DESC);
