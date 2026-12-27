export const roomTypes = ["quint", "quad", "triple", "double"] as const;

export type RoomType = (typeof roomTypes)[number];

export type PackagePricingCostMode = "perPax" | "groupDividedByPax";

export type PackagePricingRoomRates = Record<RoomType, number>;

export type PackagePricingHotel = {
  city: string;
  name: string;
  starRating: number;
  nights: number;
  roomRatesSar: PackagePricingRoomRates;
};

export type PackagePricingCost = {
  label: string;
  amountSar: number;
  mode: PackagePricingCostMode;
};

export type PackagePricingCalculation = {
  enabled: boolean;
  totalPax: number;
  tourLeaderCount: number;
  programNights: number;
  programDays: number;
  sarPerUsd: number;
  idrPerUsd: number;
  ticketUsd: number;
  airline: string;
  hotels: PackagePricingHotel[];
  costsSar: PackagePricingCost[];
  feeMarketingIdr: number;
  marginIdr: number;
};

export type PackagePricingWorksheet = {
  id: string;
  code: string;
  title: string;
  notes: string;
  calculation: PackagePricingCalculation;
  createdAt?: string;
  updatedAt?: string;
};

export const roomTypeLabels: Record<RoomType, string> = {
  quint: "Quint",
  quad: "Quad",
  triple: "Triple",
  double: "Double",
};

export const roomOccupancy: Record<RoomType, number> = {
  quint: 5,
  quad: 4,
  triple: 3,
  double: 2,
};

export type HotelPricingBreakdown = {
  city: string;
  name: string;
  nights: number;
  roomRateSar: number;
  occupancy: number;
  perPaxSar: number;
};

export type CostPricingBreakdown = {
  label: string;
  amountSar: number;
  mode: PackagePricingCostMode;
  divisor: number;
  perPaxSar: number;
};

export type RoomPricingResult = {
  roomType: RoomType;
  hotelSar: number;
  costSar: number;
  subtotalSar: number;
  subtotalUsd: number;
  totalWithTicketUsd: number;
  totalWithTicketIdr: number;
  totalWithTourLeaderIdr: number;
  finalPackageIdr: number;
  hotelBreakdown: HotelPricingBreakdown[];
  costBreakdown: CostPricingBreakdown[];
};

export type PackagePricingResult = {
  assumptions: {
    totalPax: number;
    tourLeaderCount: number;
    sarPerUsd: number;
    idrPerUsd: number;
    ticketUsd: number;
  };
  rooms: Record<RoomType, RoomPricingResult>;
};

export function createDefaultPackagePricingCalculation(): PackagePricingCalculation {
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

function positiveOrFallback(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function calculatePackagePricing(input: PackagePricingCalculation): PackagePricingResult {
  const totalPax = positiveOrFallback(input.totalPax, 1);
  const tourLeaderCount = Math.max(0, Math.trunc(nonNegative(input.tourLeaderCount)));
  const sarPerUsd = positiveOrFallback(input.sarPerUsd, 1);
  const idrPerUsd = positiveOrFallback(input.idrPerUsd, 1);
  const ticketUsd = nonNegative(input.ticketUsd);
  const feeMarketingIdr = nonNegative(input.feeMarketingIdr);
  const marginIdr = nonNegative(input.marginIdr);

  const rooms = roomTypes.reduce(
    (accumulator, roomType) => {
      const occupancy = roomOccupancy[roomType];
      const hotelBreakdown = input.hotels.map((hotel) => {
        const roomRateSar = nonNegative(hotel.roomRatesSar[roomType]);
        const nights = nonNegative(hotel.nights);

        return {
          city: hotel.city,
          name: hotel.name,
          nights,
          roomRateSar,
          occupancy,
          perPaxSar: (roomRateSar / occupancy) * nights,
        };
      });

      const costBreakdown = input.costsSar.map((cost) => {
        const divisor = cost.mode === "groupDividedByPax" ? totalPax : 1;
        const amountSar = nonNegative(cost.amountSar);

        return {
          label: cost.label,
          amountSar,
          mode: cost.mode,
          divisor,
          perPaxSar: amountSar / divisor,
        };
      });

      const hotelSar = hotelBreakdown.reduce((total, item) => total + item.perPaxSar, 0);
      const costSar = costBreakdown.reduce((total, item) => total + item.perPaxSar, 0);
      const subtotalSar = hotelSar + costSar;
      const subtotalUsd = subtotalSar / sarPerUsd;
      const totalWithTicketUsd = subtotalUsd + ticketUsd;
      const totalWithTicketIdr = totalWithTicketUsd * idrPerUsd;
      const totalWithTourLeaderIdr =
        totalWithTicketIdr * ((totalPax + tourLeaderCount) / totalPax);
      const finalPackageIdr = totalWithTourLeaderIdr + feeMarketingIdr + marginIdr;

      accumulator[roomType] = {
        roomType,
        hotelSar,
        costSar,
        subtotalSar,
        subtotalUsd,
        totalWithTicketUsd,
        totalWithTicketIdr,
        totalWithTourLeaderIdr,
        finalPackageIdr,
        hotelBreakdown,
        costBreakdown,
      };

      return accumulator;
    },
    {} as Record<RoomType, RoomPricingResult>,
  );

  return {
    assumptions: {
      totalPax,
      tourLeaderCount,
      sarPerUsd,
      idrPerUsd,
      ticketUsd,
    },
    rooms,
  };
}
