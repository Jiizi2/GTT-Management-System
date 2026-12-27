import assert from "node:assert/strict";
import { describe } from "vitest";
import {
  calculatePackagePricing,
  createDefaultPackagePricingCalculation,
  type PackagePricingCalculation,
} from "../shared/package-pricing.js";
import { runCase } from "../test/run-case.js";

describe("package-pricing", () => {
  runCase("computes exact package pricing for seeded Ichwan Muharram worksheet", () => {
    const seededInput: PackagePricingCalculation = {
      enabled: true,
      totalPax: 10,
      tourLeaderCount: 1,
      programNights: 8,
      programDays: 10,
      sarPerUsd: 3.75,
      idrPerUsd: 18000,
      ticketUsd: 1000,
      airline: "Saudia",
      hotels: [
        {
          city: "Makkah",
          name: "SOFWAH TOWER",
          starRating: 5,
          nights: 4,
          roomRatesSar: { quint: 0, quad: 1500, triple: 1300, double: 1100 },
        },
        {
          city: "Madinah",
          name: "AL AQEEQ",
          starRating: 5,
          nights: 4,
          roomRatesSar: { quint: 0, quad: 1025, triple: 925, double: 725 },
        },
      ],
      costsSar: [
        { label: "Visa", amountSar: 450, mode: "perPax" },
        { label: "Bis", amountSar: 2500, mode: "groupDividedByPax" },
        { label: "Kereta Cepat HHR", amountSar: 250, mode: "perPax" },
        { label: "Handling Package Saudi", amountSar: 350, mode: "perPax" },
        { label: "Handling IDN", amountSar: 19, mode: "perPax" },
        { label: "Perlengkapan", amountSar: 250, mode: "perPax" },
        { label: "Asuransi Perjalanan", amountSar: 19, mode: "perPax" },
      ],
      feeMarketingIdr: 3000000,
      marginIdr: 2000000,
    };

    const result = calculatePackagePricing(seededInput);

    assert.equal(result.rooms.quint.hotelSar, 0);
    assert.equal(result.rooms.quad.hotelSar, 2525);
    assert.equal(result.rooms.quad.costSar, 1588);
    assert.equal(result.rooms.quad.subtotalSar, 4113);
    assert.equal(result.rooms.quad.subtotalUsd, 1096.8);
    assert.equal(result.rooms.quad.totalWithTicketUsd, 2096.8);
    assert.equal(result.rooms.quad.totalWithTicketIdr, 37742400);
    assert.equal(Math.round(result.rooms.quad.totalWithTourLeaderIdr), 41516640);
    assert.equal(Math.round(result.rooms.quad.finalPackageIdr), 46516640);

    assert.equal(result.rooms.double.hotelSar, 3650);
    assert.equal(result.rooms.double.subtotalSar, 5238);
    assert.equal(Math.round(result.rooms.double.finalPackageIdr), 52456640);

    assert.equal(Math.round(result.rooms.triple.hotelSar * 100) / 100, 2966.67);
  });

  runCase("guards against invalid or zero divisors in default fallback calculation", () => {
    const base = createDefaultPackagePricingCalculation();
    const result = calculatePackagePricing({
      ...base,
      totalPax: 0,
      sarPerUsd: 0,
      idrPerUsd: 0,
    });

    assert.equal(result.assumptions.totalPax, 1);
    assert.equal(result.assumptions.sarPerUsd, 1);
    assert.equal(result.assumptions.idrPerUsd, 1);
    assert.equal(Number.isFinite(result.rooms.quad.finalPackageIdr), true);
  });
});
