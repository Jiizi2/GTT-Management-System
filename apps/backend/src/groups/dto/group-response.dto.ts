import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  AgreementApprovalStatus,
  AgreementCity,
  ChecklistAssignmentStatus,
  FlightDirection,
  GroupRaudhahStatus,
  GroupLifecycleStatus,
  GroupTone,
  VisaBusStatus,
  VisaPaymentStatus,
  VisaStatus,
} from "@prisma/client";

export class GroupFlightLegResponseDto {
  @ApiProperty({ example: "flight-leg-id" })
  id!: string;

  @ApiProperty({ enum: FlightDirection, example: FlightDirection.ONWARD })
  direction!: FlightDirection;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiPropertyOptional({ example: "CGK", nullable: true })
  departureAirportCode?: string | null;

  @ApiPropertyOptional({ example: "DOH", nullable: true })
  arrivalAirportCode?: string | null;

  @ApiPropertyOptional({ example: "2026-09-21", nullable: true })
  departureDate?: Date | string | null;

  @ApiPropertyOptional({ example: "07:40", nullable: true })
  departureTime?: string | null;

  @ApiPropertyOptional({ example: "2026-09-21", nullable: true })
  arrivalDate?: Date | string | null;

  @ApiPropertyOptional({ example: "12:10", nullable: true })
  arrivalTime?: string | null;

  @ApiPropertyOptional({ example: "QR", nullable: true })
  carrierCode?: string | null;

  @ApiPropertyOptional({ example: "QR-955", nullable: true })
  flightNumber?: string | null;

  @ApiPropertyOptional({ example: "Transit in Doha", nullable: true })
  remarks?: string | null;
}

export class GroupMusyrifResponseDto {
  @ApiProperty({ example: "Ust. Ahmad Hidayat" })
  name!: string;

  @ApiProperty({ example: "+62 812-3456-7890" })
  phone!: string;

  @ApiProperty({ example: "https://example.com/avatar.jpg" })
  avatar!: string;
}

export class GroupNextActivityResponseDto {
  @ApiProperty({ example: "Arrival and transfer to Makkah hotel" })
  title!: string;

  @ApiProperty({ example: "12 Apr" })
  dateLabel!: string;

  @ApiProperty({ example: "09:30" })
  timeLabel!: string;

  @ApiProperty({ example: "flight_land" })
  icon!: string;
}

export class GroupTimelineItemResponseDto {
  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiProperty({ example: "12 Apr" })
  dateLabel!: string;

  @ApiProperty({ example: "Jeddah Arrival" })
  title!: string;

  @ApiProperty({ example: true })
  isCurrent!: boolean;

  @ApiPropertyOptional({ example: "Arrival and transfer to hotel" })
  nextActivity?: string;
}

export class GroupItineraryItemResponseDto {
  @ApiProperty({ example: "clitineraryitemid123" })
  id!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiProperty({ example: "12 Apr" })
  dateLabel!: string;

  @ApiProperty({ example: "2026" })
  yearLabel!: string;

  @ApiProperty({ example: "Arrival" })
  category!: string;

  @ApiPropertyOptional({ example: "arrival" })
  categoryKey?: string;

  @ApiProperty({ example: "Arrival and transfer to Makkah hotel" })
  title!: string;

  @ApiProperty({ example: "09:30 | SV-827 | JED Airport" })
  meta!: string;

  @ApiProperty({ example: "flight_land" })
  icon!: string;

  @ApiProperty({ example: true })
  highlighted!: boolean;

  @ApiPropertyOptional({ example: "2026-04-12" })
  isoDate?: string;

  @ApiPropertyOptional({ example: "09:30" })
  time?: string;

  @ApiPropertyOptional({ example: "flight", enum: ["flight", "bus", "train"] })
  transportMode?: string;

  @ApiPropertyOptional({ example: "SV-827" })
  flightNumber?: string;

  @ApiPropertyOptional({ example: "Swissotel Al Maqam" })
  hotelName?: string;

  @ApiPropertyOptional({ example: "Hotel Transit Makkah" })
  fromHotelName?: string;

  @ApiPropertyOptional({ example: "JED Airport" })
  fromLocation?: string;

  @ApiPropertyOptional({ example: "Makkah Hotel" })
  toLocation?: string;

  @ApiPropertyOptional({ example: "Madinah" })
  cityTourCity?: string;

  @ApiProperty({ example: true })
  requiresBus!: boolean;

  @ApiProperty({ example: 2, minimum: 0 })
  busCount!: number;

  @ApiPropertyOptional({ example: "Driver standby di gate 4." })
  notes?: string;

  @ApiProperty({ example: false })
  transferByTrain!: boolean;

  @ApiPropertyOptional({ example: "10:20" })
  trainDepartureTime?: string;

  @ApiPropertyOptional({ example: "12:05" })
  destinationPickupTime?: string;

  @ApiPropertyOptional({ example: "18:30" })
  hotelPickupRequestTime?: string;
}

export class GroupNoteResponseDto {
  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiProperty({ example: "Bus status: Visa+." })
  text!: string;

  @ApiProperty({ example: true })
  pinned!: boolean;
}

export class GroupVisaHotelAgreementResponseDto {
  @ApiProperty({ example: "clhotelagreementid123" })
  id!: string;

  @ApiPropertyOptional({ example: "cldraftagreementid123" })
  sourceDraftId?: string | null;

  @ApiProperty({ enum: AgreementCity, example: AgreementCity.MAKKAH })
  city!: AgreementCity;

  @ApiProperty({ example: "Swissotel Al Maqam" })
  hotelName!: string;

  @ApiProperty({ example: "20269017001001" })
  agreementNumber!: string;

  @ApiProperty({ example: 45 })
  pax!: number;

  @ApiProperty({
    enum: AgreementApprovalStatus,
    example: AgreementApprovalStatus.APPROVED,
  })
  status!: AgreementApprovalStatus;

  @ApiProperty({ example: "2026-04-12" })
  stayStart!: string;

  @ApiProperty({ example: "2026-04-15" })
  stayEnd!: string;
}

export class GroupRaudhahAppointmentResponseDto {
  @ApiProperty({ example: "clraudhahid123" })
  id!: string;

  @ApiProperty({ example: "2026-04-16" })
  date!: string;

  @ApiProperty({
    enum: GroupRaudhahStatus,
    example: GroupRaudhahStatus.AFTER,
  })
  status!: GroupRaudhahStatus;

  @ApiProperty({ example: false })
  tasrehPrinted!: boolean;
}

export class GroupVisaSetupResponseDto {
  @ApiProperty({ enum: VisaStatus, example: VisaStatus.PENDING })
  visaStatus!: VisaStatus;

  @ApiPropertyOptional({ example: "2026-04-10" })
  issuedDate?: string;

  @ApiProperty({ example: "Nusuk Premium" })
  syarikah!: string;

  @ApiPropertyOptional({
    enum: VisaBusStatus,
    example: VisaBusStatus.VISA_ONLY,
    nullable: true,
  })
  busStatus?: VisaBusStatus | null;

  @ApiProperty({
    enum: VisaPaymentStatus,
    example: VisaPaymentStatus.PARTIAL,
  })
  paymentStatus!: VisaPaymentStatus;

  @ApiPropertyOptional({ description: "Grup tidak butuh hotel Makkah.", example: false })
  makkahHotelWaived?: boolean;

  @ApiPropertyOptional({ description: "Grup tidak butuh hotel Madinah.", example: false })
  madinahHotelWaived?: boolean;

  @ApiPropertyOptional({ description: "Arrival flight number for MOFA visa.", example: "JT-104", nullable: true })
  arrivalFlightNumber?: string | null;

  @ApiPropertyOptional({ description: "Arrival flight date.", example: "2026-09-21", nullable: true })
  arrivalFlightDate?: Date | string | null;

  @ApiPropertyOptional({ description: "Arrival flight local time (HH:mm).", example: "19:30", nullable: true })
  arrivalTime?: string | null;

  @ApiPropertyOptional({ description: "Departure flight number for MOFA visa.", example: "JT-105", nullable: true })
  departureFlightNumber?: string | null;

  @ApiPropertyOptional({ description: "Departure flight date.", example: "2026-09-30", nullable: true })
  departureFlightDate?: Date | string | null;

  @ApiPropertyOptional({ description: "Departure flight local time (HH:mm).", example: "21:00", nullable: true })
  departureTime?: string | null;

  @ApiProperty({ type: () => GroupFlightLegResponseDto, isArray: true })
  flightLegs!: GroupFlightLegResponseDto[];

  @ApiProperty({ type: () => GroupVisaHotelAgreementResponseDto, isArray: true })
  hotelAgreements!: GroupVisaHotelAgreementResponseDto[];

  @ApiProperty({ type: () => GroupRaudhahAppointmentResponseDto, isArray: true })
  raudhahAppointments!: GroupRaudhahAppointmentResponseDto[];
}

export class GroupChecklistDriverResponseDto {
  @ApiProperty({ example: 1 })
  slotNumber!: number;

  @ApiProperty({ example: "Driver Yusuf" })
  name!: string;

  @ApiProperty({ example: "+966 50 111 2222" })
  phone!: string;

  @ApiProperty({ example: "B 1234 ABC" })
  plateNumber!: string;

  @ApiProperty({ example: true })
  isVerified!: boolean;
}

export class GroupChecklistAssignmentResponseDto {
  @ApiProperty({ example: "clchecklistassignmentid123" })
  id!: string;

  @ApiPropertyOptional({ example: "clitineraryitemid123", nullable: true })
  itineraryItemId?: string | null;

  @ApiProperty({ example: "2026-04-12" })
  tripDate!: string;

  @ApiProperty({ example: "Arrival" })
  activity!: string;

  @ApiProperty({ example: "Arrival and transfer to hotel" })
  tripLabel!: string;

  @ApiProperty({ example: 2 })
  requiredBusCount!: number;

  @ApiProperty({ example: "09:30" })
  scheduledTime!: string;

  @ApiProperty({ example: false })
  transferByTrain!: boolean;

  @ApiPropertyOptional({ example: "10:20" })
  trainDepartureTime?: string;

  @ApiPropertyOptional({ example: "12:05" })
  stationPickupTime?: string;

  @ApiProperty({
    enum: ChecklistAssignmentStatus,
    example: ChecklistAssignmentStatus.ASSIGNED,
  })
  status!: ChecklistAssignmentStatus;

  @ApiProperty({ type: () => GroupChecklistDriverResponseDto, isArray: true })
  drivers!: GroupChecklistDriverResponseDto[];
}

export class GroupSummaryResponseDto {
  @ApiProperty({ example: "clgroupid123" })
  id!: string;

  @ApiProperty({ example: "9017001001" })
  code!: string;

  @ApiProperty({ example: "Sample Umrah Group" })
  name!: string;

  @ApiProperty({ example: "Active" })
  status!: string;

  @ApiProperty({ enum: GroupLifecycleStatus, example: GroupLifecycleStatus.ACTIVE })
  lifecycleStatus!: GroupLifecycleStatus;

  @ApiProperty({ enum: GroupTone, example: GroupTone.ACTIVE })
  tone!: GroupTone;

  @ApiProperty({ example: "2026-04-12" })
  arrivalDate!: string;

  @ApiProperty({ example: "2026-04-20" })
  returnDate!: string;

  @ApiProperty({ example: 45 })
  pax!: number;

  @ApiProperty({ example: 0 })
  under12Pax!: number;

  @ApiPropertyOptional({ example: 2, nullable: true })
  totalBuses?: number | null;

  @ApiProperty({ example: "Umrah Plus" })
  packageName!: string;

  @ApiProperty({ example: 9 })
  durationDays!: number;

  @ApiPropertyOptional({ type: () => GroupNextActivityResponseDto, nullable: true })
  nextActivity?: GroupNextActivityResponseDto | null;

  @ApiProperty({ type: () => GroupItineraryItemResponseDto, isArray: true })
  itinerary!: GroupItineraryItemResponseDto[];

  @ApiProperty({ type: () => GroupNoteResponseDto, isArray: true })
  notes!: GroupNoteResponseDto[];

  @ApiPropertyOptional({ example: "2026-04-12T13:30:00.000Z" })
  createdAt?: string;

  @ApiPropertyOptional({ example: "2026-04-12T13:40:00.000Z" })
  updatedAt?: string;
}

export class GroupDetailResponseDto extends GroupSummaryResponseDto {
  @ApiPropertyOptional({ type: () => GroupMusyrifResponseDto, nullable: true })
  musyrif?: GroupMusyrifResponseDto | null;

  @ApiProperty({ type: () => GroupTimelineItemResponseDto, isArray: true })
  timeline!: GroupTimelineItemResponseDto[];

  @ApiPropertyOptional({ type: () => GroupVisaSetupResponseDto, nullable: true })
  visaSetup?: GroupVisaSetupResponseDto | null;

  @ApiProperty({ type: () => GroupChecklistAssignmentResponseDto, isArray: true })
  checklistAssignments!: GroupChecklistAssignmentResponseDto[];
}

export class PaginatedGroupSummaryResponseDto {
  @ApiProperty({ type: () => GroupSummaryResponseDto, isArray: true })
  items!: GroupSummaryResponseDto[];

  @ApiProperty({ example: 24 })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  pageSize!: number;
}

export class PaginatedGroupDetailResponseDto {
  @ApiProperty({ type: () => GroupDetailResponseDto, isArray: true })
  items!: GroupDetailResponseDto[];

  @ApiProperty({ example: 24 })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  pageSize!: number;
}

export class ChecklistAssignmentSyncResponseDto {
  @ApiProperty({ example: "clchecklistassignmentid123" })
  id!: string;

  @ApiProperty({ example: "9017001001" })
  groupCode!: string;

  @ApiProperty({ example: "2026-04-12" })
  tripDate!: string;

  @ApiProperty({ example: "Arrival" })
  activity!: string;

  @ApiProperty({ example: "Arrival and transfer to hotel" })
  tripLabel!: string;

  @ApiProperty({ example: 2 })
  requiredBusCount!: number;

  @ApiProperty({ example: "09:30" })
  scheduledTime!: string;

  @ApiProperty({ example: false })
  transferByTrain!: boolean;

  @ApiPropertyOptional({ example: "10:20" })
  trainDepartureTime?: string;

  @ApiPropertyOptional({ example: "12:05" })
  stationPickupTime?: string;

  @ApiProperty({
    enum: ChecklistAssignmentStatus,
    example: ChecklistAssignmentStatus.ASSIGNED,
  })
  status!: ChecklistAssignmentStatus;

  @ApiProperty({ type: () => GroupChecklistDriverResponseDto, isArray: true })
  drivers!: GroupChecklistDriverResponseDto[];
}

export class GroupAuditLogResponseDto {
  @ApiProperty({ example: "clauditlogid123" })
  id!: string;

  @ApiProperty({ example: "group.updated" })
  action!: string;

  @ApiProperty({ example: "group" })
  entity!: string;

  @ApiPropertyOptional({ example: "9017001001" })
  groupCode?: string;

  @ApiProperty({
    type: "object",
    additionalProperties: true,
    example: {
      after: {
        status: "Active",
      },
    },
  })
  payload!: Record<string, unknown>;

  @ApiProperty({ example: "2026-04-12T13:30:00.000Z" })
  createdAt!: string;
}
