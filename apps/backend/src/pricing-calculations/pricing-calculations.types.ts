export type PricingRoomType = "quint" | "quad" | "triple" | "double";

export type PricingCostMode = "perPax" | "groupDividedByPax";

export type PricingRoomRates = {
  quint: number;
  quad: number;
  triple: number;
  double: number;
};

export type PricingHotel = {
  city: string;
  name: string;
  starRating: number;
  nights: number;
  roomRatesSar: PricingRoomRates;
};

export type PricingCost = {
  label: string;
  amountSar: number;
  mode: PricingCostMode;
};

export type PricingCalculation = {
  enabled: boolean;
  totalPax: number;
  tourLeaderCount: number;
  programNights: number;
  programDays: number;
  sarPerUsd: number;
  idrPerUsd: number;
  ticketUsd: number;
  airline: string;
  hotels: PricingHotel[];
  costsSar: PricingCost[];
  feeMarketingIdr: number;
  marginIdr: number;
};

export type PricingWorksheetItem = {
  id: string;
  code: string;
  title: string;
  notes: string;
  calculation: PricingCalculation;
  createdAt: string;
  updatedAt: string;
};
