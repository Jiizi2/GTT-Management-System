import type { PricingCalculation } from "./pricing-calculations.types";

export type PricingWorksheetSeed = {
  code: string;
  title: string;
  notes: string;
  calculation: PricingCalculation;
};

export function createDefaultPricingCalculation(): PricingCalculation {
  return {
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
        name: "Hotel Makkah",
        starRating: 5,
        nights: 4,
        roomRatesSar: {
          quint: 0,
          quad: 0,
          triple: 0,
          double: 0,
        },
      },
      {
        city: "Madinah",
        name: "Hotel Madinah",
        starRating: 5,
        nights: 4,
        roomRatesSar: {
          quint: 0,
          quad: 0,
          triple: 0,
          double: 0,
        },
      },
    ],
    costsSar: [
      { label: "Visa", amountSar: 0, mode: "perPax" },
      { label: "Bis", amountSar: 0, mode: "groupDividedByPax" },
    ],
    feeMarketingIdr: 0,
    marginIdr: 0,
  };
}

export const DEFAULT_PRICING_WORKSHEETS: PricingWorksheetSeed[] = [
  {
    code: "paket-1-umrah-ichwan-muharram",
    title: "Paket 1 Umrah Ichwan Muharram",
    notes: "Worksheet internal dari file Excel. Biaya group seperti Bis dibagi total pax.",
    calculation: {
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
          roomRatesSar: {
            quint: 0,
            quad: 1500,
            triple: 1300,
            double: 1100,
          },
        },
        {
          city: "Madinah",
          name: "AL AQEEQ",
          starRating: 5,
          nights: 4,
          roomRatesSar: {
            quint: 0,
            quad: 1025,
            triple: 925,
            double: 725,
          },
        },
      ],
      costsSar: [
        {
          label: "Makkah Fullboard / Cattering",
          amountSar: 0,
          mode: "perPax",
        },
        {
          label: "Madinah Fullboard / Cattering",
          amountSar: 0,
          mode: "perPax",
        },
        {
          label: "Visa",
          amountSar: 450,
          mode: "perPax",
        },
        {
          label: "Bis",
          amountSar: 2500,
          mode: "groupDividedByPax",
        },
        {
          label: "Kereta Cepat HHR",
          amountSar: 250,
          mode: "perPax",
        },
        {
          label: "Handling Package Saudi",
          amountSar: 350,
          mode: "perPax",
        },
        {
          label: "Handling IDN",
          amountSar: 19,
          mode: "perPax",
        },
        {
          label: "Perlengkapan",
          amountSar: 250,
          mode: "perPax",
        },
        {
          label: "Asuransi Perjalanan",
          amountSar: 19,
          mode: "perPax",
        },
        {
          label: "Uang saku tour leader",
          amountSar: 0,
          mode: "groupDividedByPax",
        },
        {
          label: "Trip Thaif",
          amountSar: 0,
          mode: "groupDividedByPax",
        },
        {
          label: "Trip Al Ula",
          amountSar: 0,
          mode: "groupDividedByPax",
        },
      ],
      feeMarketingIdr: 3000000,
      marginIdr: 2000000,
    },
  },
];
