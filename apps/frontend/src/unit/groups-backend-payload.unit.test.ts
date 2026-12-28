import assert from "node:assert/strict";
import { describe } from "vitest";
import {
  mapVisaHotelEditFormToBackendPayload,
  mapGroupIdentityDraftToBackendPayload,
  mapGroupToBackendPayload,
  mapGroupUpdateToBackendPayload,
} from "../hooks/groups-backend-payload.js";
import type { GroupData } from "../shared/app-domain-types.js";
import { runCase } from "../test/run-case.js";

function testVisaHotelPayloadPreservesSourceDraftId(): void {
  const payload = mapVisaHotelEditFormToBackendPayload("makkah", {
    sourceDraftId: " draft-source-1 ",
    hotelName: " Swissotel ",
    agreementNumber: " AG-001 ",
    pax: "40",
    status: "Approved",
    stayStartIso: "2026-04-01",
    stayEndIso: "2026-04-05",
  });

  assert.equal(payload.city, "MAKKAH");
  assert.equal(payload.sourceDraftId, "draft-source-1");
  assert.equal(payload.hotelName, "Swissotel");
  assert.equal(payload.agreementNumber, "AG-001");
  assert.equal(payload.pax, 40);
  assert.equal(payload.status, "APPROVED");
}

function testGroupIdentityDraftPayloadMapsBusStatus(): void {
  const payload1 = mapGroupIdentityDraftToBackendPayload({
    groupCode: "TEST-01",
    groupName: "Test Group",
    packageName: "Test Package",
    pax: 10,
    totalBuses: 1,
    arrivalDate: "2026-04-01",
    returnDate: "2026-04-10",
    durationDays: 10,
    busStatus: "Visa+",
  });
  assert.equal(payload1.busStatus, "VISA_PLUS");
  assert.equal(payload1.under12Pax, 0);

  const payload2 = mapGroupIdentityDraftToBackendPayload({
    groupCode: "TEST-02",
    pax: 10,
    under12Pax: 2,
    busStatus: "Visa Only",
  });
  assert.equal(payload2.busStatus, "VISA_ONLY");
  assert.equal(payload2.under12Pax, 2);

  const payload3 = mapGroupIdentityDraftToBackendPayload({
    groupCode: "TEST-03",
    pax: 10,
    busStatus: undefined,
  });
  assert.equal(payload3.busStatus, undefined);
}

function testGroupUnder12PaxPayloadMapping(): void {
  const baseGroup: GroupData = {
    code: "G-U12",
    name: "Group Under 12",
    status: "Active",
    tone: "active",
    pax: 45,
    under12Pax: 3,
    totalBuses: 1,
    packageName: "Umrah Plus",
    durationDays: 9,
    arrivalDate: "2026-04-01",
    returnDate: "2026-04-09",
    timeline: [
      { date: "01 Apr", title: "Arrival" },
      { date: "09 Apr", title: "Return" },
    ],
    nextActivity: { title: "Arrival", date: "01 Apr", time: "08:00", icon: "flight_land" },
    itinerary: [],
    notes: [],
    musyrif: { name: "Ustadz", phone: "0812", avatar: "https://example.com/a.png" },
  };

  const createPayload = mapGroupToBackendPayload(baseGroup);
  const updatePayload = mapGroupUpdateToBackendPayload(baseGroup);
  assert.equal(createPayload.under12Pax, 3);
  assert.equal(updatePayload.under12Pax, 3);

  const defaultPayload = mapGroupToBackendPayload({ ...baseGroup, under12Pax: undefined });
  assert.equal(defaultPayload.under12Pax, 0);
}

describe("groups-backend-payload", () => {
  runCase("visa hotel payload preserves source draft id", testVisaHotelPayloadPreservesSourceDraftId);
  runCase("group identity draft payload maps busStatus", testGroupIdentityDraftPayloadMapsBusStatus);
  runCase("group create and update payloads preserve under12Pax", testGroupUnder12PaxPayloadMapping);
});
