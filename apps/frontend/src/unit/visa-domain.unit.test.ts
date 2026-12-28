import { describe, expect } from "vitest";
import type { GroupAgreementHotel, GroupData, VisaTrackingRow, HotelAgreementDraft } from "../shared/app-domain.js";
import {
  buildVisaAgreementNumber,
  formatVisaDateWithYear,
  formatVisaLongDate,
  formatVisaShortDate,
  generateMuassasahHijaziWhatsappCopyText,
  generateWhatsappCopyText,
  getGroupAgreementHotelsByCity,
  hasMissingHotelAllocation,
  isIsoDateValue,
  isVisaRowActionRequired,
  resolveAgreementRequiredPax,
  resolveUnder12Pax,
  resolveVisaAgreementDateRange,
  resolveVisaAgreementNumber,
  resolveVisaProvider,
  shiftIsoDate,
  filterAgreementDrafts,
  getInclusiveDays,
} from "../shared/visa-domain.js";
import { runCase } from "../test/run-case.js";

const assert = {
  equal: <T>(actual: T, expected: T) => expect(actual).toBe(expected),
  deepEqual: <T>(actual: T, expected: T) => expect(actual).toEqual(expected),
};

function createAgreementHotel(overrides: Partial<GroupAgreementHotel> = {}): GroupAgreementHotel {
  return {
    id: "hotel-1",
    hotelName: "Hotel Unit",
    agreementNumber: "AG-001",
    pax: 40,
    status: "Approved",
    stayStartIso: "2026-04-10",
    stayEndIso: "2026-04-12",
    ...overrides,
  };
}

function createGroupWithVisaHotels(args: {
  makkahHotels: GroupAgreementHotel[];
  madinahHotels: GroupAgreementHotel[];
}): GroupData {
  return {
    code: "UNIT-VISA",
    name: "Unit Visa Group",
    status: "Active",
    tone: "active",
    pax: 40,
    totalBuses: 1,
    packageName: "Unit Package",
    durationDays: 9,
    arrivalDate: "2026-04-10",
    returnDate: "2026-04-18",
    timeline: [
      { date: "10 Apr", title: "Arrival" },
      { date: "18 Apr", title: "Return" },
    ],
    nextActivity: {
      title: "Arrival",
      date: "10 Apr",
      time: "08:00",
      icon: "flight_land",
    },
    itinerary: [],
    notes: [],
    musyrif: {
      name: "Ust. Unit",
      phone: "081234",
      avatar: "https://example.com/avatar.png",
    },
    visaSetup: {
      visaStatus: "Issued",
      issuedDate: "2026-04-09",
      syarikah: "Provider Unit",
      paymentStatus: "Paid",
      makkahHotels: args.makkahHotels,
      madinahHotels: args.madinahHotels,
      raudhahAppointments: [],
    },
    checklistAssignments: [],
  };
}

function createVisaRow(overrides: Partial<VisaTrackingRow> = {}): VisaTrackingRow {
  return {
    id: "row-1",
    groupCode: "9017001001",
    groupName: "Row Unit",
    pax: 40,
    packageName: "Unit Package",
    issuedDateIso: "2026-04-09",
    departureIso: "2026-04-10",
    returnIso: "2026-04-18",
    visaStatus: "Issued",
    paymentStatus: "Paid",
    raudhahLabel: "Not Set",
    raudhahHint: "Appointment pending",
    raudhahTone: "muted",
    makkahVerified: 40,
    madinahVerified: 40,
    makkahHotelWaived: false,
    madinahHotelWaived: false,
    ...overrides,
  };
}

function testShiftAndDateFormatters(): void {
  assert.equal(shiftIsoDate("", 2), "");
  assert.equal(shiftIsoDate("bad-date", 2), "bad-date");
  assert.equal(shiftIsoDate("2026-04-10", 2), "2026-04-12");

  assert.equal(formatVisaShortDate(""), "-");
  assert.equal(formatVisaShortDate("bad-date"), "bad-date");
  assert.equal(formatVisaShortDate("2026-04-10"), "10 Apr");

  assert.equal(formatVisaLongDate(""), "-");
  assert.equal(formatVisaLongDate("bad-date"), "bad-date");
  const longDate = formatVisaLongDate("2026-04-10");
  assert.equal(longDate.includes("2026"), true);
  assert.equal(longDate.toLowerCase().includes("april"), true);

  assert.equal(formatVisaDateWithYear(""), "-");
  assert.equal(formatVisaDateWithYear("bad-date"), "bad-date");
  assert.equal(formatVisaDateWithYear("2026-04-10"), "10 Apr 2026");
}

function testAgreementNumberIsoValidationAndCityHotelSelection(): void {
  const currentYear = new Date().getFullYear().toString();
  assert.equal(buildVisaAgreementNumber("AB-123", "makkah"), `${currentYear}00012365865716`);
  assert.equal(buildVisaAgreementNumber("9017001001", "madinah"), `${currentYear}00100177824519`);

  assert.equal(isIsoDateValue("2026-04-10"), true);
  assert.equal(isIsoDateValue("2026-4-10"), false);
  assert.equal(isIsoDateValue("10-04-2026"), false);

  const makkahHotel = createAgreementHotel({
    id: "mak-1",
    agreementNumber: "  MAK-CUSTOM-001  ",
  });
  const madinahHotel = createAgreementHotel({
    id: "mad-1",
    agreementNumber: "MAD-CUSTOM-001",
  });
  const group = createGroupWithVisaHotels({
    makkahHotels: [makkahHotel],
    madinahHotels: [madinahHotel],
  });

  assert.deepEqual(getGroupAgreementHotelsByCity(undefined, "makkah"), []);
  assert.equal(getGroupAgreementHotelsByCity(group, "makkah")[0].id, "mak-1");
  assert.equal(getGroupAgreementHotelsByCity(group, "madinah")[0].id, "mad-1");

  const row = createVisaRow({
    groupCode: "9017001001",
  });
  assert.equal(resolveVisaAgreementNumber(row, group, "makkah"), "MAK-CUSTOM-001");
  assert.equal(
    resolveVisaAgreementNumber(
      row,
      createGroupWithVisaHotels({
        makkahHotels: [createAgreementHotel({ agreementNumber: "   " })],
        madinahHotels: [],
      }),
      "makkah",
    ),
    "Agreement pending",
  );
  assert.equal(resolveVisaAgreementNumber(row, undefined, "madinah"), "Agreement pending");
}

function testResolveVisaAgreementDateRangeFallbackAndCustomNormalization(): void {
  const collapsedFallback = resolveVisaAgreementDateRange(
    {
      departureIso: "2026-04-10",
      returnIso: "2026-04-10",
    },
    2,
  );
  assert.deepEqual(collapsedFallback, {
    makkahStartIso: "2026-04-10",
    makkahEndIso: "2026-04-10",
    madinahStartIso: "2026-04-10",
    madinahEndIso: "2026-04-10",
  });

  const returnBeforeDepartureFallback = resolveVisaAgreementDateRange(
    {
      departureIso: "2026-04-10",
      returnIso: "2026-04-09",
    },
    1,
  );
  assert.deepEqual(returnBeforeDepartureFallback, {
    makkahStartIso: "2026-04-10",
    makkahEndIso: "2026-04-11",
    madinahStartIso: "2026-04-12",
    madinahEndIso: "2026-04-16",
  });

  const customGroup = createGroupWithVisaHotels({
    makkahHotels: [
      createAgreementHotel({
        id: "mak-custom",
        stayStartIso: "2026-04-12",
        stayEndIso: "2026-04-11",
      }),
      createAgreementHotel({
        id: "mak-invalid",
        stayStartIso: "bad-date",
        stayEndIso: "also-bad",
      }),
    ],
    madinahHotels: [
      createAgreementHotel({
        id: "mad-custom",
        stayStartIso: "2026-04-20",
        stayEndIso: "2026-04-09",
      }),
    ],
  });
  const customRange = resolveVisaAgreementDateRange(
    {
      departureIso: "2026-04-10",
      returnIso: "2026-04-18",
    },
    9,
    customGroup,
  );
  assert.deepEqual(customRange, {
    makkahStartIso: "2026-04-12",
    makkahEndIso: "2026-04-12",
    madinahStartIso: "2026-04-20",
    madinahEndIso: "2026-04-20",
  });

  const madinahFirstGroup = createGroupWithVisaHotels({
    makkahHotels: [
      createAgreementHotel({
        id: "mak-custom-2",
        stayStartIso: "2026-04-14",
        stayEndIso: "2026-04-18",
      }),
    ],
    madinahHotels: [
      createAgreementHotel({
        id: "mad-custom-2",
        stayStartIso: "2026-04-10",
        stayEndIso: "2026-04-14",
      }),
    ],
  });
  const madinahFirstRange = resolveVisaAgreementDateRange(
    {
      departureIso: "2026-04-10",
      returnIso: "2026-04-18",
    },
    9,
    madinahFirstGroup,
  );
  assert.deepEqual(madinahFirstRange, {
    makkahStartIso: "2026-04-14",
    makkahEndIso: "2026-04-18",
    madinahStartIso: "2026-04-10",
    madinahEndIso: "2026-04-14",
  });
}

function testProviderAndActionRequirementHelpers(): void {
  assert.equal(resolveVisaProvider("VIP Platinum"), "Al-Tayyar");
  assert.equal(resolveVisaProvider("Premium Gold"), "Al-Tayyar");
  assert.equal(resolveVisaProvider("Silver Package"), "Rawaf Mina");
  assert.equal(resolveVisaProvider("Regular Package"), "Nusuk Services");

  const healthyRow = createVisaRow();
  assert.equal(hasMissingHotelAllocation(healthyRow), false);
  assert.equal(isVisaRowActionRequired(healthyRow), false);

  const missingHotelRow = createVisaRow({
    makkahVerified: 39,
  });
  assert.equal(hasMissingHotelAllocation(missingHotelRow), true);
  assert.equal(isVisaRowActionRequired(missingHotelRow), false);

  const unpaidRow = createVisaRow({
    paymentStatus: "Partial",
  });
  assert.equal(isVisaRowActionRequired(unpaidRow), false);

  const draftRow = createVisaRow({
    visaStatus: "Draft",
  });
  assert.equal(isVisaRowActionRequired(draftRow), true);
}

function testGenerateWhatsappCopyText(): void {
  const group = createGroupWithVisaHotels({
    makkahHotels: [
      {
        id: "mak-1",
        hotelName: "Swissotel",
        agreementNumber: "18014399405337794",
        pax: 40,
        status: "Approved",
        stayStartIso: "2026-03-28",
        stayEndIso: "2026-03-31",
      },
    ],
    madinahHotels: [
      {
        id: "mad-1",
        hotelName: "Burj Almarjan",
        agreementNumber: "15762599591351269",
        pax: 40,
        status: "Approved",
        stayStartIso: "2026-03-23",
        stayEndIso: "2026-03-28",
      },
    ],
  });

  group.code = "902133273";
  group.pax = 5;
  group.visaSetup!.busStatus = undefined; // default to VISA ONLY
  group.itinerary = [
    {
      date: "22 Mar",
      year: "2026",
      category: "Arrival",
      title: "Landing JED",
      meta: "07:30 | QR1190",
      icon: "flight_land",
      flightNumber: "QR1190",
      isoDate: "2026-03-22",
      time: "07:30",
      from: "DOH",
      to: "JED",
    },
    {
      date: "14 Apr",
      year: "2026",
      category: "Departure",
      title: "Departure JED",
      meta: "12:55 | SV822",
      icon: "flight_takeoff",
      flightNumber: "SV822",
      isoDate: "2026-04-14",
      time: "12:55",
      from: "JED",
      to: "CGK",
    },
  ];

  const copiedText = generateWhatsappCopyText(group);
  
  assert.equal(copiedText.includes("*NEED MOFA VISA ONLY GROUP CODE*"), true);
  assert.equal(copiedText.includes("902133273 *( 05 PAX )*"), true);
  assert.equal(copiedText.includes("JEDDAH / QR1190 / 07.30 / 22 MAR 2026"), true);
  assert.equal(copiedText.includes("JEDDAH / SV822 / 12.55 / 14 APR 2026"), true);
  assert.equal(copiedText.includes("🏨 *BRN MAKKAH*\n*Swissotel*\n📅 28/03/2026 - 31/03/2026\n└─ 902133273: 18014399405337794 (40 PAX)"), true);
  assert.equal(copiedText.includes("🏨 *BRN MADINAH*\n*Burj Almarjan*\n📅 23/03/2026 - 28/03/2026\n└─ 902133273: 15762599591351269 (40 PAX)"), true);

  // Test with familyGroups
  const childGroup: GroupData = {
    ...group,
    code: "902133274",
    pax: 12,
  };
  const familyText = generateWhatsappCopyText(group, [group, childGroup]);
  assert.equal(familyText.includes("*NEED MOFA VISA ONLY GROUP CODE*"), true);
  assert.equal(familyText.includes("├─ 902133273 (5 PAX)"), true);
  assert.equal(familyText.includes("└─ 902133274 (12 PAX)"), true);
  assert.equal(familyText.includes("*TOTAL: 17 PAX*"), true);
  // Multi-group: each group is its own block (code as header), cities ordered by
  // earliest stay (Madinah 23/03 before Makkah 28/03), BRN line without the code.
  assert.equal(
    familyText.includes(
      "*902133273 (5 PAX)*\n🏨 *BRN MADINAH*\n*Burj Almarjan*\n📅 23/03/2026 - 28/03/2026\n└─ 15762599591351269 (40 PAX)\n\n🏨 *BRN MAKKAH*\n*Swissotel*\n📅 28/03/2026 - 31/03/2026\n└─ 18014399405337794 (40 PAX)",
    ),
    true,
  );
  assert.equal(familyText.includes("*902133274 (12 PAX)*\n🏨 *BRN MADINAH*"), true);

  // Test with completely empty data (should yield placeholders)
  const emptyGroup: GroupData = {
    code: "",
    name: "",
    status: "",
    tone: "active",
    pax: 0,
    packageName: "",
    durationDays: 0,
    timeline: [{ date: "", title: "" }, { date: "", title: "" }],
    nextActivity: { title: "", date: "", time: "", icon: "" },
    itinerary: [],
    notes: [],
    musyrif: { name: "", phone: "", avatar: "" },
  };

  const emptyText = generateWhatsappCopyText(emptyGroup);
  assert.equal(emptyText.includes("*NEED MOFA VISA ONLY GROUP CODE*"), true);
  assert.equal(emptyText.includes("[GROUP_CODE] *( 00 PAX )*"), true);
  assert.equal(emptyText.includes("[AIRPORT] / [FLIGHT_NO] / [FLIGHT_TIME] / [FLIGHT_DATE]"), true);
  assert.equal(emptyText.includes("🏨 *BRN MAKKAH*\n*[HOTEL MAKKAH NAME]*\n📅 [START_DATE] - [END_DATE]\n└─ [GROUP_CODE]: [BRN_CODE] ([PAX] PAX)"), true);
  assert.equal(emptyText.includes("🏨 *BRN MADINAH*\n*[HOTEL MADINAH NAME]*\n📅 [START_DATE] - [END_DATE]\n└─ [GROUP_CODE]: [BRN_CODE] ([PAX] PAX)"), true);

  const singleHijazi = generateMuassasahHijaziWhatsappCopyText(group);
  assert.equal(singleHijazi.includes("GROUP NUMBER : 902133273\nNO OF PAX : 5"), true);
  assert.equal(singleHijazi.includes("HOTEL NAME MAKKAH : Swissotel\nCheck in : 28/03/2026\nCheck out: 31/03/2026\nagreements number: 18014399405337794"), true);

  const familyHijazi = generateMuassasahHijaziWhatsappCopyText(group, [group, childGroup]);
  assert.equal(
    familyHijazi.includes(
      "GROUP NUMBER : 902133273\nNO OF PAX : 5\nNATIONALITY : INDONESIA\n\nHOTEL NAME MAKKAH : Swissotel\nCheck in : 28/03/2026\nCheck out: 31/03/2026\nagreements number: 18014399405337794\n\nHOTEL NAME MADEENA : Burj Almarjan\nCheck in : 23/03/2026\nCheck out: 28/03/2026\nagreements number: 15762599591351269\n\nGROUP NUMBER : 902133274\nNO OF PAX : 12\nNATIONALITY : INDONESIA\n\nHOTEL NAME MAKKAH : Swissotel\nCheck in : 28/03/2026\nCheck out: 31/03/2026\nagreements number: 18014399405337794\n\nHOTEL NAME MADEENA : Burj Almarjan\nCheck in : 23/03/2026\nCheck out: 28/03/2026\nagreements number: 15762599591351269\n\nENTRY DATE WITH FLIGHT NO : QR1190",
    ),
    true,
  );

  // Test familyGroups with different flights (and deduplication for groups sharing a flight)
  const differentFlightGroup: GroupData = {
    ...group,
    code: "902133275",
    pax: 8,
    itinerary: [
      {
        date: "23 Mar",
        year: "2026",
        category: "Arrival",
        title: "Landing MED",
        meta: "17:40 | GA-980",
        icon: "flight_land",
        flightNumber: "GA-980",
        isoDate: "2026-03-23",
        time: "17:40",
        from: "CGK",
        to: "MED",
      },
      {
        date: "15 Apr",
        year: "2026",
        category: "Departure",
        title: "Departure JED",
        meta: "19:40 | GA-981",
        icon: "flight_takeoff",
        flightNumber: "GA-981",
        isoDate: "2026-04-15",
        time: "19:40",
        from: "JED",
        to: "CGK",
      },
    ],
  };

  const mixedFlightText = generateWhatsappCopyText(group, [group, childGroup, differentFlightGroup]);
  assert.equal(
    mixedFlightText.includes(
      "*NEED MOFA VISA ONLY GROUP CODE*\n├─ 902133273 (5 PAX)\n└─ 902133274 (12 PAX)\n*TOTAL: 17 PAX*\n\n✈️ *Flight Detail*\nJEDDAH / QR1190 / 07.30 / 22 MAR 2026\nJEDDAH / SV822 / 12.55 / 14 APR 2026\n\n*902133273 (5 PAX)*",
    ),
    true,
  );
  assert.equal(
    mixedFlightText.includes(
      "902133275 *( 08 PAX )*\n\n✈️ *Flight Detail*\nMADINAH / GA-980 / 17.40 / 23 MAR 2026\nJEDDAH / GA-981 / 19.40 / 15 APR 2026\n\n*902133275 (8 PAX)*",
    ),
    true,
  );
  assert.equal(mixedFlightText.split("JEDDAH / QR1190 / 07.30 / 22 MAR 2026").length - 1, 1);

  const mixedHijaziText = generateMuassasahHijaziWhatsappCopyText(group, [group, childGroup, differentFlightGroup]);
  assert.equal(
    mixedHijaziText.includes(
      "GROUP NUMBER : 902133274\nNO OF PAX : 12\nNATIONALITY : INDONESIA\n\nHOTEL NAME MAKKAH : Swissotel\nCheck in : 28/03/2026\nCheck out: 31/03/2026\nagreements number: 18014399405337794\n\nHOTEL NAME MADEENA : Burj Almarjan\nCheck in : 23/03/2026\nCheck out: 28/03/2026\nagreements number: 15762599591351269\n\nENTRY DATE WITH FLIGHT NO : QR1190\nDate: 22/03/2026 (07.30)\n\nEXIT DATE WITH FLIGHT NO : SV822\nDate: 14/04/2026 (12.55)\n\nGROUP NUMBER : 902133275",
    ),
    true,
  );
  assert.equal(
    mixedHijaziText.includes(
      "ENTRY DATE WITH FLIGHT NO : GA-980\nDate: 23/03/2026 (17.40)\n\nEXIT DATE WITH FLIGHT NO : GA-981\nDate: 15/04/2026 (19.40)",
    ),
    true,
  );
}

function testFilterAgreementDrafts(): void {
  const drafts: HotelAgreementDraft[] = [
    {
      id: "d1",
      agentId: "agent-a",
      city: "makkah",
      agentName: "Agent A",
      hotelName: "Swissotel",
      agreementNumber: "AG-1",
      pax: 50,
      remainingPax: 50,
      status: "Approved",
      stayStartIso: "2026-06-24",
      stayEndIso: "2026-07-02",
      notes: "",
      assignmentStatus: "Unassigned",
      createdAtIso: "2026-06-20T00:00:00Z",
      updatedAtIso: "2026-06-20T00:00:00Z",
    },
    {
      id: "d2",
      agentId: "agent-b",
      city: "makkah",
      agentName: "Agent B",
      hotelName: "Hilton",
      agreementNumber: "AG-2",
      pax: 50,
      remainingPax: 30, // capacity too low for 45 pax
      status: "Approved",
      stayStartIso: "2026-06-24",
      stayEndIso: "2026-07-02",
      notes: "",
      assignmentStatus: "Partially Assigned",
      createdAtIso: "2026-06-20T00:00:00Z",
      updatedAtIso: "2026-06-20T00:00:00Z",
    },
    {
      id: "d3",
      agentId: "agent-c",
      city: "makkah",
      agentName: "Agent C",
      hotelName: "Fairmont",
      agreementNumber: "AG-3",
      pax: 50,
      remainingPax: 50,
      status: "Approved",
      stayStartIso: "2026-06-20", // starts too early but overlaps
      stayEndIso: "2026-07-02",
      notes: "",
      assignmentStatus: "Unassigned",
      createdAtIso: "2026-06-20T00:00:00Z",
      updatedAtIso: "2026-06-20T00:00:00Z",
    },
    {
      id: "d4",
      agentId: "agent-d",
      city: "makkah",
      agentName: "Agent D",
      hotelName: "Pullman",
      agreementNumber: "AG-4",
      pax: 50,
      remainingPax: 50,
      status: "Approved",
      stayStartIso: "2026-06-24",
      stayEndIso: "2026-07-05", // ends too late but overlaps
      notes: "",
      assignmentStatus: "Unassigned",
      createdAtIso: "2026-06-20T00:00:00Z",
      updatedAtIso: "2026-06-20T00:00:00Z",
    },
    {
      id: "d5",
      agentId: "agent-e",
      city: "madinah",
      agentName: "Agent E",
      hotelName: "Oberoi",
      agreementNumber: "AG-5",
      pax: 50,
      remainingPax: 50,
      status: "Approved",
      stayStartIso: "2026-06-25", // fits perfectly inside 2026-06-24 to 2026-07-02
      stayEndIso: "2026-07-01",
      notes: "",
      assignmentStatus: "Unassigned",
      createdAtIso: "2026-06-20T00:00:00Z",
      updatedAtIso: "2026-06-20T00:00:00Z",
    },
    {
      id: "d6",
      agentId: "agent-f",
      city: "makkah",
      agentName: "Agent F",
      hotelName: "Makkah Palace",
      agreementNumber: "AG-6",
      pax: 50,
      remainingPax: 0, // overall remaining is 0, but it is free for our group stay dates
      assignedGroups: [
        { groupCode: "OTHER", pax: 50, stayStartIso: "2026-06-20", stayEndIso: "2026-06-24" }
      ],
      status: "Approved",
      stayStartIso: "2026-06-20",
      stayEndIso: "2026-07-02",
      notes: "",
      assignmentStatus: "Partially Assigned",
      createdAtIso: "2026-06-20T00:00:00Z",
      updatedAtIso: "2026-06-20T00:00:00Z",
    },
    {
      id: "d7",
      agentId: "agent-g",
      city: "makkah",
      agentName: "Agent G",
      hotelName: "Rejected Hotel",
      agreementNumber: "AG-7",
      pax: 50,
      remainingPax: 50,
      status: "Rejected",
      stayStartIso: "2026-06-24",
      stayEndIso: "2026-07-02",
      notes: "",
      assignmentStatus: "Unassigned",
      createdAtIso: "2026-06-20T00:00:00Z",
      updatedAtIso: "2026-06-20T00:00:00Z",
    }
  ];

  const result = filterAgreementDrafts(drafts, {
    groupArrivalDate: "2026-06-24",
    groupReturnDate: "2026-07-02",
    totalPax: 45,
    connectedAgreementKeys: new Set(),
  });

  assert.deepEqual(
    result.makkah.map((d) => d.id),
    ["d3", "d6", "d4", "d1"]
  );

  assert.equal(result.madinah.length, 1);
  assert.equal(result.madinah[0].id, "d5");
}

function testGetInclusiveDays(): void {
  // same day
  assert.equal(getInclusiveDays("2026-07-01", "2026-07-01"), 1);
  // normal range
  assert.equal(getInclusiveDays("2026-07-01", "2026-07-05"), 5);
  // reverse range
  assert.equal(getInclusiveDays("2026-07-05", "2026-07-01"), 0);
  // invalid dates
  assert.equal(getInclusiveDays("bad-date", "2026-07-01"), 0);
  assert.equal(getInclusiveDays("", ""), 0);
}

describe("visa-domain", () => {
  runCase("shift and formatter behavior", testShiftAndDateFormatters);
  runCase("agreement number and city helpers", testAgreementNumberIsoValidationAndCityHotelSelection);
  runCase(
    "agreement date range fallback and custom normalization",
    testResolveVisaAgreementDateRangeFallbackAndCustomNormalization,
  );
  runCase("provider and action requirement helpers", testProviderAndActionRequirementHelpers);
  runCase("generate whatsapp copy text template", testGenerateWhatsappCopyText);
  runCase("filter agreement drafts in Add Hotel modal", testFilterAgreementDrafts);
  runCase("assigned agreement drafts remain available while remaining pax is sufficient", () => {
    const assignedDraft: HotelAgreementDraft = {
      id: "shared-draft",
      agentId: "agent-1",
      city: "makkah",
      agentName: "Agent A",
      hotelName: "Shared Hotel",
      agreementNumber: "AG-SHARED",
      pax: 30,
      remainingPax: 7,
      assignedGroups: [{ groupCode: "GROUP-A", pax: 23 }],
      status: "Approved",
      stayStartIso: "2026-06-24",
      stayEndIso: "2026-07-02",
      notes: "",
      assignmentStatus: "Assigned",
      createdAtIso: "2026-06-20T00:00:00Z",
      updatedAtIso: "2026-06-20T00:00:00Z",
    };
    const params = {
      groupArrivalDate: assignedDraft.stayStartIso,
      groupReturnDate: assignedDraft.stayEndIso,
      totalPax: 7,
      connectedAgreementKeys: new Set<string>(),
    };

    for (const city of ["makkah", "madinah"] as const) {
      const draft = { ...assignedDraft, city };
      assert.deepEqual(filterAgreementDrafts([draft], params)[city], [draft]);
      assert.deepEqual(filterAgreementDrafts([draft], { ...params, totalPax: 8 })[city], []);
      assert.deepEqual(filterAgreementDrafts([{ ...draft, remainingPax: 0 }], params)[city], []);
      assert.deepEqual(filterAgreementDrafts([draft], {
        ...params,
        connectedAgreementKeys: new Set([`${city}:${draft.agreementNumber}`]),
      })[city], []);
    }
  });
  runCase("inclusive days counting helper", testGetInclusiveDays);
  runCase("under12Pax agreement calculation, filtering, and WhatsApp notes", () => {
    assert.equal(resolveUnder12Pax(45, undefined), 0);
    assert.equal(resolveUnder12Pax(45, 3), 3);
    assert.equal(resolveUnder12Pax(45, 99), 44);
    assert.equal(resolveUnder12Pax(45, -2), 0);

    assert.equal(resolveAgreementRequiredPax(45, 0), 45);
    assert.equal(resolveAgreementRequiredPax(45, 3), 42);
    assert.equal(resolveAgreementRequiredPax(45, 50), 1);

    const satisfiedRow = createVisaRow({
      pax: 45,
      under12Pax: 3,
      agreementRequiredPax: 42,
      makkahVerified: 42,
      madinahVerified: 42,
    });
    assert.equal(hasMissingHotelAllocation(satisfiedRow), false);

    const shortRow = createVisaRow({
      pax: 45,
      under12Pax: 3,
      agreementRequiredPax: 42,
      makkahVerified: 41,
      madinahVerified: 42,
    });
    assert.equal(hasMissingHotelAllocation(shortRow), true);

    const draft42: HotelAgreementDraft = {
      id: "draft-42",
      agentId: "agent-1",
      city: "makkah",
      agentName: "Agent A",
      hotelName: "Swissotel",
      agreementNumber: "AG-42",
      pax: 42,
      remainingPax: 42,
      status: "Approved",
      stayStartIso: "2026-04-10",
      stayEndIso: "2026-04-14",
      notes: "",
      assignmentStatus: "Unassigned",
      createdAtIso: "2026-04-01T00:00:00Z",
      updatedAtIso: "2026-04-01T00:00:00Z",
    };
    const filteredForAdultOnly = filterAgreementDrafts([draft42], {
      groupArrivalDate: "2026-04-10",
      groupReturnDate: "2026-04-18",
      totalPax: resolveAgreementRequiredPax(45, 3),
      connectedAgreementKeys: new Set(),
    });
    assert.equal(filteredForAdultOnly.makkah.length, 1);

    const singleUnder12Group = createGroupWithVisaHotels({
      makkahHotels: [createAgreementHotel({ pax: 42 })],
      madinahHotels: [createAgreementHotel({ id: "mad-1", pax: 42 })],
    });
    singleUnder12Group.code = "9017009999";
    singleUnder12Group.pax = 45;
    singleUnder12Group.under12Pax = 3;

    const singleWhatsapp = generateWhatsappCopyText(singleUnder12Group);
    assert.equal(singleWhatsapp.includes("9017009999 *( 45 PAX — 42 Adult + 3 Child <12 yrs )*"), true);

    const singleHijazi = generateMuassasahHijaziWhatsappCopyText(singleUnder12Group);
    assert.equal(singleHijazi.includes("NO OF PAX : 45 (42 Adult + 3 Child <12 yrs)"), true);

    const secondGroup: GroupData = {
      ...singleUnder12Group,
      code: "9017008888",
      pax: 30,
      under12Pax: 0,
    };
    const multiWhatsapp = generateWhatsappCopyText(singleUnder12Group, [singleUnder12Group, secondGroup]);
    assert.equal(multiWhatsapp.includes("├─ 9017009999 (45 PAX — 3 Child <12 yrs)"), true);
    assert.equal(multiWhatsapp.includes("└─ 9017008888 (30 PAX)"), true);
    assert.equal(multiWhatsapp.includes("*TOTAL: 75 PAX (72 Adult + 3 Child <12 yrs)*"), true);
    assert.equal(multiWhatsapp.includes("*9017009999 (45 PAX — 42 Adult + 3 Child <12 yrs)*"), true);
    assert.equal(multiWhatsapp.includes("*9017008888 (30 PAX)*"), true);
  });
});

