import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import * as Domain from "../../../shared/app-domain";
import {
  assignAgreementDraftInBackend,
  unassignAgreementDraftInBackend,
  useAgreementDraftsQuery,
} from "../../../hooks/use-agreement-drafts-query";
import { buildRaudhahReminderTemplate } from "../../../shared/raudhah-reminder-template.js";
import { agreementDraftQueryKeys, groupQueryKeys } from "../../../shared/query-keys";
import { useModalFocusTrap } from "../../../components/use-modal-focus-trap";
import { reassignGroupAgentInBackend } from "../../../hooks/groups-backend-api";
import { copyTextToClipboard } from "../../../shared/clipboard";
import { selectGroupForFlightCopy } from "../../../shared/group-flight-summary";
import type {
  GroupAgreementHotel,
  GroupData,
  HotelAgreementDraft,
  VisaFlightDetailsInput,
  VisaHotelEditFormState,
  VisaPaymentStatus,
  VisaRaudhahEditFormState,
  VisaStatus,
  VisaTrackingRow,
} from "../../../shared/app-domain";
import {
  doesAgreementMatchAssignedDraft,
  formatVisaMutationError,
  getUncoveredPeriod,
  type Tone,
} from "../visa-detail-helpers";

const {
  formatVisaDateWithYear,
  generateWhatsappCopyText,
  generateMuassasahHijaziWhatsappCopyText,
  getGroupAgreementHotelsByCity,
  resolveAgreementRequiredPax,
  resolveGroupCompleteness,
  resolveTotalBusCount,
  resolveUnder12Pax,
  resolveVisaAgreementDateRange,
  filterAgreementDrafts,
} = Domain;

interface UseVisaTrackingDetailProps {
  row: VisaTrackingRow;
  groups: GroupData[];
  onBack: () => void;
  onDeleteGroup: (groupCode: string) => void;
  onSaveGroup: (group: GroupData, sourceGroupCode?: string) => { ok: true } | { ok: false; message: string };
  onUpdateVisaStatus: (groupCode: string, visaStatus: VisaStatus, issuedDateIso?: string) => void;
  onUpdateVisaType: (groupCode: string, visaType: "Visa Only" | "Visa+") => void;
  onToggleHotelWaiver: (groupCode: string, city: "makkah" | "madinah", waived: boolean) => void;
  onUpdatePaymentStatus: (groupCode: string, paymentStatus: VisaPaymentStatus) => void;
  onUpdateSyarikah: (groupCode: string, syarikah: string) => void;
  onUpdateFlightDetails: (groupCode: string, flight: VisaFlightDetailsInput) => void;
  onUpdateVisaHotel: (
    groupCode: string,
    city: "makkah" | "madinah",
    hotel: VisaHotelEditFormState,
    hotelId?: string,
  ) => void;
  onDeleteVisaHotel: (groupCode: string, city: "makkah" | "madinah", hotelId: string) => void;
  onSyncVisaItinerary: (groupCode: string) => void;
  onUpdateRaudhahAppointment: (groupCode: string, appointment: VisaRaudhahEditFormState) => void;
  onClearRaudhahAppointment: (groupCode: string) => void;
}

export function useVisaTrackingDetail({
  row: initialRow,
  groups,
  onBack,
  onDeleteGroup,
  onSaveGroup,
  onUpdateVisaStatus,
  onUpdateVisaType,
  onToggleHotelWaiver,
  onUpdatePaymentStatus,
  onUpdateSyarikah,
  onUpdateFlightDetails,
  onUpdateVisaHotel,
  onDeleteVisaHotel,
  onSyncVisaItinerary,
  onUpdateRaudhahAppointment,
  onClearRaudhahAppointment,
}: UseVisaTrackingDetailProps) {
  const [activeGroupCode, setActiveGroupCode] = useState(initialRow.groupCode);
  const [unlinkingGroup, setUnlinkingGroup] = useState<GroupData | null>(null);
  const allVisaRows = useMemo(() => Domain.buildVisaTrackingRowsFromGroups(groups), [groups]);
  const activeRow = useMemo(() => {
    return allVisaRows.find((r) => r.groupCode === activeGroupCode) ?? initialRow;
  }, [allVisaRows, activeGroupCode, initialRow]);

  useEffect(() => {
    setActiveGroupCode(initialRow.groupCode);
  }, [initialRow.groupCode]);

  // Find family groups for tabs
  const familyGroups = useMemo(() => {
    const currentGroup = groups.find((item) => item.code === activeRow.groupCode) ?? null;
    if (!currentGroup) return [];
    const parent = currentGroup.parentGroupId
      ? (groups.find((g) => g.id === currentGroup.parentGroupId || g.code === currentGroup.parentGroupId) ?? null)
      : currentGroup;
    if (!parent) return [currentGroup];
    const parentKey = parent.id || parent.code;
    if (!parentKey) return [currentGroup];
    const children = groups.filter(
      (g) => g.parentGroupId && (g.parentGroupId === parent.id || g.parentGroupId === parent.code) && g.code !== parent.code
    );
    return [parent, ...children];
  }, [groups, activeRow.groupCode]);

  const operationalGroup = familyGroups[0] ?? groups.find((item) => item.code === activeRow.groupCode) ?? null;
  const row = activeRow;

  const queryClient = useQueryClient();
  const agreementDraftsQuery = useAgreementDraftsQuery("", "all");
  const [paymentStatus, setPaymentStatus] = useState<VisaPaymentStatus>(row.paymentStatus);

  useEffect(() => {
    setPaymentStatus(activeRow.paymentStatus);
  }, [activeRow.groupCode, activeRow.paymentStatus]);

  const [activeModal, setActiveModal] = useState<
    "visa-status" | "payment-status" | "syarikah" | "agent" | "hotel" | "raudhah" | "visa-type" | "flight" | null
  >(null);
  const [hotelCityDraft, setHotelCityDraft] = useState<"makkah" | "madinah">("makkah");
  const [hotelDraftMode, setHotelDraftMode] = useState<"add" | "edit">("edit");
  const [hotelDraftId, setHotelDraftId] = useState<string | null>(null);
  const [hotelDraftSeed, setHotelDraftSeed] = useState<VisaHotelEditFormState | null>(null);
  const [hotelDraftOwnerGroupCode, setHotelDraftOwnerGroupCode] = useState<string | null>(null);
  const [addingHotelCity, setAddingHotelCity] = useState<"makkah" | "madinah" | null>(null);
  const [coverageStartIso, setCoverageStartIso] = useState<string>("");
  const [coverageEndIso, setCoverageEndIso] = useState<string>("");
  const [isGroupEditModalOpen, setIsGroupEditModalOpen] = useState(false);
  const [isDeleteGroupModalOpen, setIsDeleteGroupModalOpen] = useState(false);
  const [deleteAgreementDraft, setDeleteAgreementDraft] = useState<{
    city: "makkah" | "madinah";
    agreement: GroupAgreementHotel;
    draft?: HotelAgreementDraft;
  } | null>(null);
  const [assigningAgreementDraftId, setAssigningAgreementDraftId] = useState<string | null>(null);
  const [unassigningAgreementDraftId, setUnassigningAgreementDraftId] = useState<string | null>(null);
  const [draftAssignFeedback, setDraftAssignFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);
  const [isRaudhahTemplateCopied, setIsRaudhahTemplateCopied] = useState(false);
  const [isClearRaudhahConfirmOpen, setIsClearRaudhahConfirmOpen] = useState(false);
  const raudhahCopyTimerRef = useRef<any | null>(null);
  const [isWhatsappCopied, setIsWhatsappCopied] = useState(false);
  const whatsappCopyTimerRef = useRef<any | null>(null);
  
  const hasBlockingModal =
    activeModal !== null ||
    isGroupEditModalOpen ||
    isDeleteGroupModalOpen ||
    isClearRaudhahConfirmOpen ||
    unlinkingGroup !== null ||
    deleteAgreementDraft !== null;

  const clearRaudhahDialogRef = useModalFocusTrap<HTMLDivElement>({
    isActive: isClearRaudhahConfirmOpen,
    onClose: () => setIsClearRaudhahConfirmOpen(false),
  });
  const deleteAgreementDialogRef = useModalFocusTrap<HTMLDivElement>({
    isActive: deleteAgreementDraft !== null,
    onClose: () => setDeleteAgreementDraft(null),
  });

  const group = groups.find((item) => item.code === activeGroupCode) ?? groups.find((item) => item.code === row.groupCode) ?? null;
  const groupCompleteness = group ? resolveGroupCompleteness(group) : null;
  const agreementIssues =
    groupCompleteness?.issues.filter(
      (issue) =>
        issue.key === "missing-agreement" ||
        issue.key === "missing-makkah-agreement" ||
        issue.key === "missing-madinah-agreement" ||
        issue.key === "pax-mismatch" ||
        issue.key === "date-mismatch",
    ) ?? [];
  const shouldShowLinkAgreementAction = agreementIssues.some(
    (issue) =>
      issue.key === "missing-agreement" ||
      issue.key === "missing-makkah-agreement" ||
      issue.key === "missing-madinah-agreement",
  );
  const primaryAgreementMessage = agreementIssues[0]?.message ?? "Agreement hotel sudah tersambung.";

  const totalPax = row.pax ?? group?.pax ?? 0;
  const under12Pax = resolveUnder12Pax(Math.max(1, totalPax), group?.under12Pax ?? row.under12Pax);
  const agreementRequiredPax = totalPax > 0 ? resolveAgreementRequiredPax(totalPax, under12Pax) : 0;
  const requiredBusCount = resolveTotalBusCount(totalPax, group?.totalBuses);
  const durationDays = group?.durationDays ?? 8;
  const agreementDateRange = resolveVisaAgreementDateRange(row, durationDays, group ?? undefined);

  const makkahAgreements: GroupAgreementHotel[] = getGroupAgreementHotelsByCity(group ?? undefined, "makkah");
  const madinahAgreements: GroupAgreementHotel[] = getGroupAgreementHotelsByCity(group ?? undefined, "madinah");
  
  const connectedAgreementKeys = useMemo(
    () =>
      new Set([
        ...makkahAgreements.map((agreement) => `makkah:${agreement.agreementNumber.trim().toUpperCase()}`),
        ...madinahAgreements.map((agreement) => `madinah:${agreement.agreementNumber.trim().toUpperCase()}`),
      ]),
    [madinahAgreements, makkahAgreements],
  );
  
  const availableAgreementDraftsByCity = useMemo(() => {
    return filterAgreementDrafts(agreementDraftsQuery.data ?? [], {
      groupArrivalDate: group?.arrivalDate,
      groupReturnDate: group?.returnDate,
      rowDepartureIso: row.departureIso,
      rowReturnIso: row.returnIso,
      totalPax: agreementRequiredPax,
      connectedAgreementKeys,
    });
  }, [
    agreementDraftsQuery.data,
    agreementRequiredPax,
    connectedAgreementKeys,
    group?.arrivalDate,
    group?.returnDate,
    row.departureIso,
    row.returnIso,
  ]);
  
  const assignedDraftByAgreementId = useMemo(() => {
    const drafts = agreementDraftsQuery.data ?? [];
    const draftByAgreementId = new Map<string, HotelAgreementDraft>();

    for (const agreement of makkahAgreements) {
      const assignedDraft = drafts.find((draft) =>
        doesAgreementMatchAssignedDraft({
          draft,
          agreement,
          city: "makkah",
          groupCode: row.groupCode,
        }),
      );
      if (assignedDraft) {
        draftByAgreementId.set(agreement.id, assignedDraft);
      }
    }

    for (const agreement of madinahAgreements) {
      const assignedDraft = drafts.find((draft) =>
        doesAgreementMatchAssignedDraft({
          draft,
          agreement,
          city: "madinah",
          groupCode: row.groupCode,
        }),
      );
      if (assignedDraft) {
        draftByAgreementId.set(agreement.id, assignedDraft);
      }
    }

    return draftByAgreementId;
  }, [agreementDraftsQuery.data, madinahAgreements, makkahAgreements, row.groupCode]);

  const makkahAssigned = Math.min(agreementRequiredPax, row.makkahVerified);
  const madinahAssigned = Math.min(agreementRequiredPax, row.madinahVerified);
  const makkahMissing = Math.max(0, agreementRequiredPax - makkahAssigned);
  const madinahMissing = Math.max(0, agreementRequiredPax - madinahAssigned);

  const visaTone: Tone = row.visaStatus === "Issued" ? "success" : row.visaStatus === "Pending" ? "warning" : "muted";
  const paymentTone: Tone = paymentStatus === "Paid" ? "success" : paymentStatus === "Unpaid" ? "warning" : "muted";
  
  const raudhahAppointments = (group?.visaSetup?.raudhahAppointments ?? [])
    .map((appointment) => ({
      dateIso: appointment.dateIso?.trim() ?? "",
      status: appointment.status,
    }))
    .filter((appointment) => appointment.dateIso.length > 0)
    .sort((left, right) => left.dateIso.localeCompare(right.dateIso))
    .map((appointment) => ({
      ...appointment,
      dateLabel: formatVisaDateWithYear(appointment.dateIso),
    }));
    
  const hasRaudhahDates = raudhahAppointments.length > 0;
  const raudhahTone: Tone = hasRaudhahDates ? "success" : "muted";
  const raudhahStatusText = hasRaudhahDates ? "Set" : "Not Set";
  const raudhahStatusSummary = hasRaudhahDates
    ? Array.from(new Set(raudhahAppointments.map((appointment) => appointment.status))).join(", ")
    : "";
  const raudhahSecondaryText = hasRaudhahDates
    ? `${raudhahAppointments.length} appointment date${raudhahAppointments.length > 1 ? "s" : ""} selected${
        raudhahStatusSummary ? ` (${raudhahStatusSummary})` : ""
      }`
    : "Appointment pending";
  const raudhahSecondaryTextMobile = hasRaudhahDates
    ? `${raudhahAppointments.length} date${raudhahAppointments.length > 1 ? "s" : ""} set`
    : "Pending";
  const rawSyarikahValue = group?.visaSetup?.syarikah?.trim() ?? "";
  const syarikahValue = rawSyarikahValue.toLowerCase() === "not assigned" ? "" : rawSyarikahValue;
  const providerName = syarikahValue || "Provider pending";
  
  const raudhahReminderTemplate = buildRaudhahReminderTemplate({
    groupCode: row.groupCode,
    groupName: row.groupName,
    totalPax,
    packageName: row.packageName,
    departureIso: row.departureIso,
    providerName,
    coordinatorName: group?.musyrif?.name,
    appointments: raudhahAppointments,
  });

  const buildHotelDraft = useCallback((
    city: "makkah" | "madinah",
    mode: "add" | "edit",
    hotelId?: string,
  ): VisaHotelEditFormState => {
    const cityHotels = getGroupAgreementHotelsByCity(group ?? undefined, city);
    const currentHotel = hotelId ? cityHotels.find((entry) => entry.id === hotelId) : cityHotels[0];
    const cityRange = resolveVisaAgreementDateRange(row, durationDays, group ?? undefined);

    if (mode === "add") {
      return {
        sourceDraftId: undefined,
        hotelName: "",
        agreementNumber: "",
        pax: agreementRequiredPax.toString(),
        status: "Waiting for Approval",
        stayStartIso: city === "makkah" ? cityRange.makkahStartIso : cityRange.madinahStartIso,
        stayEndIso: city === "makkah" ? cityRange.makkahEndIso : cityRange.madinahEndIso,
      };
    }

    return {
      sourceDraftId: currentHotel?.sourceDraftId?.trim() || undefined,
      hotelName: currentHotel?.hotelName?.trim() || "",
      agreementNumber: currentHotel?.agreementNumber?.trim() || "",
      pax: currentHotel?.pax?.toString() || agreementRequiredPax.toString(),
      status: currentHotel?.status ?? "Waiting for Approval",
      stayStartIso:
        currentHotel?.stayStartIso?.trim() ||
        (city === "makkah" ? cityRange.makkahStartIso : cityRange.madinahStartIso),
      stayEndIso:
        currentHotel?.stayEndIso?.trim() || (city === "makkah" ? cityRange.makkahEndIso : cityRange.madinahEndIso),
    };
  }, [group, row, durationDays, agreementRequiredPax]);

  const buildHotelDraftFromAgreement = (agreement: GroupAgreementHotel): VisaHotelEditFormState => ({
    sourceDraftId: agreement.sourceDraftId?.trim() || undefined,
    hotelName: agreement.hotelName.trim(),
    agreementNumber: agreement.agreementNumber.trim(),
    pax: agreement.pax.toString(),
    status: agreement.status,
    stayStartIso: agreement.stayStartIso.trim(),
    stayEndIso: agreement.stayEndIso.trim(),
  });

  const buildRaudhahDraft = useCallback((): VisaRaudhahEditFormState => {
    return {
      appointments: (group?.visaSetup?.raudhahAppointments ?? [])
        .map((appointment, index) => ({
          id: appointment.id?.trim() || `${row.groupCode}-raudhah-${Date.now().toString(36)}-${index + 1}`,
          dateIso: appointment.dateIso?.trim() ?? "",
          status: appointment.status,
          tasrehPrinted: Boolean(appointment.tasrehPrinted),
        }))
        .filter((appointment) => appointment.dateIso.length > 0),
    };
  }, [group, row]);

  const openVisaStatusModal = () => {
    setActiveModal("visa-status");
  };

  const openVisaTypeModal = () => {
    setActiveModal("visa-type");
  };

  const openPaymentStatusModal = () => {
    setActiveModal("payment-status");
  };

  const openSyarikahModal = () => {
    setActiveModal("syarikah");
  };

  const openAgentModal = () => {
    setActiveModal("agent");
  };

  const openHotelModal = useCallback((
    city: "makkah" | "madinah",
    mode: "add" | "edit",
    hotelId?: string,
    seed?: VisaHotelEditFormState,
    ownerGroupCode?: string,
  ) => {
    setAddingHotelCity(null);
    setHotelCityDraft(city);
    setHotelDraftMode(mode);
    setHotelDraftId(mode === "edit" ? (hotelId ?? null) : null);
    setHotelDraftSeed(seed ?? null);
    setHotelDraftOwnerGroupCode(ownerGroupCode ?? null);
    setActiveModal("hotel");
  }, []);

  const openAgreementEditor = (
    city: "makkah" | "madinah",
    agreement: GroupAgreementHotel,
    isStoredAgreement: boolean,
  ) => {
    openHotelModal(city, "edit", isStoredAgreement ? agreement.id : undefined, buildHotelDraftFromAgreement(agreement), agreement.ownerGroupCode);
  };

  const openDeleteAgreementConfirm = (
    city: "makkah" | "madinah",
    agreement: GroupAgreementHotel,
    isStoredAgreement: boolean,
    draft?: HotelAgreementDraft,
  ) => {
    if (!isStoredAgreement) {
      return;
    }

    setDeleteAgreementDraft({ city, agreement, draft });
  };

  const openAddHotelInline = (city: "makkah" | "madinah") => {
    setActiveModal(null);
    setHotelDraftSeed(null);
    setAddingHotelCity(city);
    setDraftAssignFeedback(null);

    const groupArrival = group?.arrivalDate || row.departureIso || "";
    const groupReturn = group?.returnDate || row.returnIso || "";
    const existing = [...makkahAgreements, ...madinahAgreements];
    const { start, end } = getUncoveredPeriod(city, groupArrival, groupReturn, existing);
    setCoverageStartIso(start);
    setCoverageEndIso(end);
  };

  const cancelAddHotelInline = () => {
    setAddingHotelCity(null);
  };

  const openRaudhahModal = () => {
    setActiveModal("raudhah");
  };

  const closeModal = useCallback(() => {
    setActiveModal(null);
    setHotelDraftSeed(null);
    setHotelDraftOwnerGroupCode(null);
  }, []);

  const handleOpenUnlinkModal = (g: GroupData) => setUnlinkingGroup(g);
  const handleCloseUnlinkModal = () => setUnlinkingGroup(null);
  const handleConfirmUnlink = () => {
    if (unlinkingGroup) {
      onSaveGroup({ ...unlinkingGroup, parentGroupId: null }, unlinkingGroup.code);
      setUnlinkingGroup(null);
    }
  };

  const openGroupEditModal = () => {
    if (!group) {
      return;
    }
    setIsGroupEditModalOpen(true);
  };

  const closeGroupEditModal = () => {
    setIsGroupEditModalOpen(false);
  };

  const openDeleteGroupModal = () => {
    if (!group) {
      return;
    }
    setIsDeleteGroupModalOpen(true);
  };

  const closeDeleteGroupModal = () => {
    setIsDeleteGroupModalOpen(false);
  };

  const confirmDeleteGroup = () => {
    setIsDeleteGroupModalOpen(false);
    onDeleteGroup(group?.code ?? row.groupCode);
  };

  const saveGroupEdit = ({
    code,
    name,
    pax,
    under12Pax: nextUnder12Pax,
    totalBuses,
    arrivalDate,
    returnDate,
    parentGroupId,
  }: {
    code: string;
    name: string;
    pax: number;
    under12Pax?: number;
    totalBuses: number;
    arrivalDate: string;
    returnDate: string;
    parentGroupId?: string | null;
  }): { ok: true } | { ok: false; message: string } => {
    if (!group) {
      return { ok: false, message: "Group belum tersedia." };
    }

    const normalizedPax = Math.max(1, Math.floor(pax));
    const normalizedUnder12Pax = resolveUnder12Pax(normalizedPax, nextUnder12Pax ?? group.under12Pax ?? 0);
    const normalizedTotalBuses = resolveTotalBusCount(normalizedPax, totalBuses);
    const nextDurationDays = Math.max(
      1,
      Math.floor((Date.parse(returnDate) - Date.parse(arrivalDate)) / 86_400_000) + 1
    );

    const result = onSaveGroup(
      {
        ...group,
        code,
        name,
        pax: normalizedPax,
        under12Pax: normalizedUnder12Pax,
        totalBuses: normalizedTotalBuses,
        arrivalDate,
        returnDate,
        durationDays: nextDurationDays,
        parentGroupId,
      },
      group.code,
    );

    if (result.ok) {
      setIsGroupEditModalOpen(false);
    }

    return result;
  };

  const saveVisaStatus = (nextStatus: VisaStatus, issuedDateIso: string) => {
    onUpdateVisaStatus(row.groupCode, nextStatus, issuedDateIso);
    closeModal();
  };

  const saveVisaType = (nextType: "Visa Only" | "Visa+") => {
    onUpdateVisaType(row.groupCode, nextType);
    closeModal();
  };

  const toggleHotelWaiver = (city: "makkah" | "madinah", waived: boolean) => {
    onToggleHotelWaiver(row.groupCode, city, waived);
  };

  const savePaymentStatus = (nextValue: VisaPaymentStatus) => {
    onUpdatePaymentStatus(row.groupCode, nextValue);
    setPaymentStatus(nextValue);
    closeModal();
  };

  const saveAgentAssignment = async (agentId: string) => {
    const normalizedAgentId = agentId.trim();
    if (!normalizedAgentId) {
      throw new Error("Pilih agent terlebih dahulu.");
    }

    await reassignGroupAgentInBackend(activeGroupCode, normalizedAgentId);
    await queryClient.invalidateQueries({ queryKey: groupQueryKeys.all });
    closeModal();
  };

  const saveSyarikah = (nextValue: string) => {
    onUpdateSyarikah(row.groupCode, nextValue);
    closeModal();
  };

  const openFlightModal = () => setActiveModal("flight");

  // Persisting flight details also regenerates the base trip structure in the
  // same group record (see handleUpdateFlightDetails), so Group Detail's
  // itinerary stays a single source derived from the visa data.
  const saveFlightDetails = (flight: VisaFlightDetailsInput) => {
    onUpdateFlightDetails(activeGroupCode, flight);
    closeModal();
  };

  const saveHotel = (hotel: VisaHotelEditFormState) => {
    const targetGroupCode = hotelDraftOwnerGroupCode ?? activeGroupCode;
    onUpdateVisaHotel(
      targetGroupCode,
      hotelCityDraft,
      hotel,
      hotelDraftMode === "edit" ? (hotelDraftId ?? undefined) : undefined,
    );
    closeModal();
  };

  const saveRaudhah = (appointment: VisaRaudhahEditFormState) => {
    onUpdateRaudhahAppointment(row.groupCode, appointment);
    closeModal();
  };

  const applyOptimisticGroupUpdate = useCallback(
    (targetGroupCode: string, updater: (group: GroupData) => GroupData) => {
      const normalizedCode = targetGroupCode.trim().toUpperCase();
      queryClient.setQueriesData<GroupData[]>({ queryKey: groupQueryKeys.all }, (current) =>
        Array.isArray(current)
          ? current.map((item) => (item.code.trim().toUpperCase() === normalizedCode ? updater(item) : item))
          : current,
      );
    },
    [queryClient],
  );

  const assignAgreementDraft = async (
    draft: HotelAgreementDraft,
    selectedStart?: string,
    selectedEnd?: string,
  ) => {
    const previousGroupQueries = queryClient.getQueriesData<GroupData[]>({ queryKey: groupQueryKeys.all });
    const previousDraftQueries = queryClient.getQueriesData<HotelAgreementDraft[]>({
      queryKey: agreementDraftQueryKeys.all,
    });
    const stayStartIso = (selectedStart || draft.stayStartIso || "").trim();
    const stayEndIso = (selectedEnd || draft.stayEndIso || "").trim();
    const requiredForGroup = resolveAgreementRequiredPax(
      group?.pax ?? totalPax ?? 1,
      group?.under12Pax ?? row.under12Pax,
    );
    const assignedPax = Math.max(1, Math.min(requiredForGroup, draft.remainingPax ?? draft.pax));
    const cityKey = draft.city === "makkah" ? "makkahHotels" : "madinahHotels";
    const optimisticAgreement: GroupAgreementHotel = {
      id: `optimistic-${draft.id}-${activeGroupCode}`,
      sourceDraftId: draft.id,
      hotelName: draft.hotelName,
      agreementNumber: draft.agreementNumber,
      pax: assignedPax,
      status: draft.status,
      stayStartIso,
      stayEndIso,
      ownerGroupCode: activeGroupCode,
    };

    setAssigningAgreementDraftId(draft.id);
    setAddingHotelCity(null);
    setDraftAssignFeedback({
      tone: "success",
      message: `Agreement ${draft.agreementNumber} berhasil di-assign ke group ${activeGroupCode}.`,
    });

    applyOptimisticGroupUpdate(activeGroupCode, (currentGroup) => {
      const currentVisaSetup = currentGroup.visaSetup ?? {
        visaStatus: row.visaStatus,
        issuedDate: row.issuedDateIso,
        syarikah: "Not assigned",
        paymentStatus: row.paymentStatus,
        makkahHotels: [],
        madinahHotels: [],
        raudhahAppointments: [],
      };
      const nextHotels = [...currentVisaSetup[cityKey], optimisticAgreement].sort((a, b) =>
        a.stayStartIso.localeCompare(b.stayStartIso),
      );
      const currentSyarikah = currentVisaSetup.syarikah?.trim() ?? "";
      const nextSyarikah =
        draft.muassasahName && (!currentSyarikah || currentSyarikah.toLowerCase() === "not assigned")
          ? draft.muassasahName
          : currentVisaSetup.syarikah;
      return Domain.normalizeGroupStatus({
        ...currentGroup,
        visaSetup: {
          ...currentVisaSetup,
          syarikah: nextSyarikah,
          [cityKey]: nextHotels,
        },
      });
    });

    queryClient.setQueriesData<HotelAgreementDraft[]>({ queryKey: agreementDraftQueryKeys.all }, (current) =>
      Array.isArray(current)
        ? current.map((item) =>
            item.id === draft.id
              ? {
                  ...item,
                  assignmentStatus: "Assigned",
                  remainingPax: Math.max(0, (item.remainingPax ?? item.pax) - assignedPax),
                  assignedGroups: [
                    ...(item.assignedGroups ?? []),
                    { groupCode: activeGroupCode, pax: assignedPax, stayStartIso, stayEndIso },
                  ],
                }
              : item,
          )
        : current,
    );

    try {
      await assignAgreementDraftInBackend({
        draftId: draft.id,
        groupCode: activeGroupCode,
        stayStartIso: selectedStart,
        stayEndIso: selectedEnd,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: groupQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: agreementDraftQueryKeys.all }),
      ]);
      // Newly-assigned agreement can complete the second city; regenerate the base
      // trips (incl. the Makkah<->Madinah transfer) from the refetched group.
      onSyncVisaItinerary(activeGroupCode);
    } catch (error: unknown) {
      for (const [queryKey, data] of previousGroupQueries) {
        queryClient.setQueryData(queryKey, data);
      }
      for (const [queryKey, data] of previousDraftQueries) {
        queryClient.setQueryData(queryKey, data);
      }
      setAddingHotelCity(draft.city);
      setDraftAssignFeedback({
        tone: "error",
        message: formatVisaMutationError(error, "Agreement belum berhasil di-assign."),
      });
    } finally {
      setAssigningAgreementDraftId(null);
    }
  };

  const clearRaudhah = () => {
    onClearRaudhahAppointment(row.groupCode);
    setIsClearRaudhahConfirmOpen(false);
    closeModal();
  };

  const deleteAgreement = async () => {
    if (!deleteAgreementDraft) {
      return;
    }

    if (!deleteAgreementDraft.draft) {
      const targetGroupCode = deleteAgreementDraft.agreement.ownerGroupCode ?? activeGroupCode;
      onDeleteVisaHotel(targetGroupCode, deleteAgreementDraft.city, deleteAgreementDraft.agreement.id);
      setDeleteAgreementDraft(null);
      return;
    }

    const targetDelete = deleteAgreementDraft;
    const targetDraft = targetDelete.draft!;
    const unassignedGroupCode = targetDelete.agreement.ownerGroupCode ?? activeGroupCode;
    const normalizedUnassignedCode = unassignedGroupCode.trim().toUpperCase();
    const cityKey = targetDelete.city === "makkah" ? "makkahHotels" : "madinahHotels";
    const previousGroupQueries = queryClient.getQueriesData<GroupData[]>({ queryKey: groupQueryKeys.all });
    const previousDraftQueries = queryClient.getQueriesData<HotelAgreementDraft[]>({
      queryKey: agreementDraftQueryKeys.all,
    });

    setUnassigningAgreementDraftId(targetDraft.id);
    setDeleteAgreementDraft(null);
    setDraftAssignFeedback({
      tone: "success",
      message: `Agreement ${targetDelete.agreement.agreementNumber} berhasil dikembalikan ke Unassigned.`,
    });

    applyOptimisticGroupUpdate(unassignedGroupCode, (currentGroup) => {
      if (!currentGroup.visaSetup) {
        return currentGroup;
      }
      return Domain.normalizeGroupStatus({
        ...currentGroup,
        visaSetup: {
          ...currentGroup.visaSetup,
          [cityKey]: currentGroup.visaSetup[cityKey].filter((entry) => entry.id !== targetDelete.agreement.id),
        },
      });
    });

    queryClient.setQueriesData<HotelAgreementDraft[]>({ queryKey: agreementDraftQueryKeys.all }, (current) =>
      Array.isArray(current)
        ? current.map((item) => {
            if (item.id !== targetDraft.id) {
              return item;
            }
            const nextAssignedGroups = (item.assignedGroups ?? []).filter(
              (g) => g.groupCode.trim().toUpperCase() !== normalizedUnassignedCode,
            );
            const occupiedPax = nextAssignedGroups.reduce((sum, g) => sum + g.pax, 0);
            return {
              ...item,
              assignedGroups: nextAssignedGroups,
              remainingPax: Math.max(0, item.pax - occupiedPax),
              assignmentStatus: nextAssignedGroups.length > 0 ? "Assigned" : "Unassigned",
            };
          })
        : current,
    );

    try {
      await unassignAgreementDraftInBackend({
        draftId: targetDraft.id,
        groupCode: unassignedGroupCode,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: groupQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: agreementDraftQueryKeys.all }),
      ]);
      // Removing the agreement can drop a city (and its transfer); resync the
      // base trips from the refetched group.
      onSyncVisaItinerary(unassignedGroupCode);
    } catch (error: unknown) {
      for (const [queryKey, data] of previousGroupQueries) {
        queryClient.setQueryData(queryKey, data);
      }
      for (const [queryKey, data] of previousDraftQueries) {
        queryClient.setQueryData(queryKey, data);
      }
      setDraftAssignFeedback({
        tone: "error",
        message: formatVisaMutationError(error, "Agreement belum berhasil di-unassign dari group."),
      });
    } finally {
      setUnassigningAgreementDraftId(null);
    }
  };

  const handleCopyRaudhahReminder = async () => {
    if (!(await copyTextToClipboard(raudhahReminderTemplate))) {
      return;
    }

    setIsRaudhahTemplateCopied(true);
    if (raudhahCopyTimerRef.current !== null) {
      window.clearTimeout(raudhahCopyTimerRef.current);
    }

    raudhahCopyTimerRef.current = window.setTimeout(() => {
      setIsRaudhahTemplateCopied(false);
      raudhahCopyTimerRef.current = null;
    }, 1600);
  };

  const handleCopyWhatsapp = async (format: "general" | "muassasah-hijazi") => {
    const copyGroup = selectGroupForFlightCopy(group, operationalGroup);
    const text = format === "general"
      ? generateWhatsappCopyText(copyGroup, familyGroups)
      : generateMuassasahHijaziWhatsappCopyText(copyGroup, familyGroups);
    if (!(await copyTextToClipboard(text))) {
      return;
    }

    setIsWhatsappCopied(true);
    if (whatsappCopyTimerRef.current !== null) {
      window.clearTimeout(whatsappCopyTimerRef.current);
    }
    whatsappCopyTimerRef.current = window.setTimeout(() => {
      setIsWhatsappCopied(false);
      whatsappCopyTimerRef.current = null;
    }, 1600);
  };

  useEffect(() => {
    setPaymentStatus(row.paymentStatus);
  }, [row.id, row.paymentStatus]);

  useEffect(() => {
    if (!hasBlockingModal) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [hasBlockingModal]);

  useEffect(() => {
    if (!hasBlockingModal) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeModal();
        setUnlinkingGroup(null);
        setIsGroupEditModalOpen(false);
        setIsDeleteGroupModalOpen(false);
        setIsClearRaudhahConfirmOpen(false);
        setDeleteAgreementDraft(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasBlockingModal, closeModal]);

  useEffect(() => {
    setAddingHotelCity(null);
    setHotelDraftSeed(null);
    setIsGroupEditModalOpen(false);
    setIsDeleteGroupModalOpen(false);
    setUnlinkingGroup(null);
    setDeleteAgreementDraft(null);
    setIsRaudhahTemplateCopied(false);
    setIsWhatsappCopied(false);
    setIsClearRaudhahConfirmOpen(false);
  }, [row.id]);

  useEffect(
    () => () => {
      if (raudhahCopyTimerRef.current !== null) {
        window.clearTimeout(raudhahCopyTimerRef.current);
        raudhahCopyTimerRef.current = null;
      }
      if (whatsappCopyTimerRef.current !== null) {
        window.clearTimeout(whatsappCopyTimerRef.current);
        whatsappCopyTimerRef.current = null;
      }
    },
    [],
  );

  return {
    row,
    group,
    groups,
    familyGroups,
    toggleHotelWaiver,
    activeGroupCode,
    setActiveGroupCode,
    unlinkingGroup,
    setUnlinkingGroup,
    paymentStatus,
    setPaymentStatus,
    activeModal,
    setActiveModal,
    hotelCityDraft,
    setHotelCityDraft,
    hotelDraftMode,
    setHotelDraftMode,
    hotelDraftId,
    setHotelDraftId,
    hotelDraftSeed,
    setHotelDraftSeed,
    hotelDraftOwnerGroupCode,
    setHotelDraftOwnerGroupCode,
    addingHotelCity,
    setAddingHotelCity,
    coverageStartIso,
    setCoverageStartIso,
    coverageEndIso,
    setCoverageEndIso,
    isGroupEditModalOpen,
    setIsGroupEditModalOpen,
    isDeleteGroupModalOpen,
    setIsDeleteGroupModalOpen,
    deleteAgreementDraft,
    setDeleteAgreementDraft,
    assigningAgreementDraftId,
    unassigningAgreementDraftId,
    draftAssignFeedback,
    setDraftAssignFeedback,
    isRaudhahTemplateCopied,
    isClearRaudhahConfirmOpen,
    setIsClearRaudhahConfirmOpen,
    isWhatsappCopied,
    agreementDraftsQueryLoading: agreementDraftsQuery.isLoading,
    agreementDraftsQueryError: agreementDraftsQuery.isError,
    agreementDraftsQueryState: agreementDraftsQuery,
    
    // Computed values
    totalPax,
    under12Pax,
    agreementRequiredPax,
    requiredBusCount,
    durationDays,
    agreementDateRange,
    makkahAgreements,
    madinahAgreements,
    availableAgreementDraftsByCity,
    assignedDraftByAgreementId,
    makkahAssigned,
    madinahAssigned,
    makkahMissing,
    madinahMissing,
    visaTone,
    paymentTone,
    raudhahAppointments,
    hasRaudhahDates,
    raudhahTone,
    raudhahStatusText,
    raudhahStatusSummary,
    raudhahSecondaryText,
    raudhahSecondaryTextMobile,
    providerName,
    raudhahReminderTemplate,
    shouldShowLinkAgreementAction,
    primaryAgreementMessage,
    agreementIssues,
    
    // Refs
    clearRaudhahDialogRef,
    deleteAgreementDialogRef,
    
    // Handlers
    onBack,
    openVisaStatusModal,
    openVisaTypeModal,
    openPaymentStatusModal,
    openSyarikahModal,
    openAgentModal,
    openHotelModal,
    openAgreementEditor,
    openDeleteAgreementConfirm,
    openAddHotelInline,
    cancelAddHotelInline,
    openRaudhahModal,
    closeModal,
    handleOpenUnlinkModal,
    handleCloseUnlinkModal,
    handleConfirmUnlink,
    openGroupEditModal,
    closeGroupEditModal,
    openDeleteGroupModal,
    closeDeleteGroupModal,
    confirmDeleteGroup,
    saveGroupEdit,
    saveVisaStatus,
    saveVisaType,
    savePaymentStatus,
    saveAgentAssignment,
    saveSyarikah,
    openFlightModal,
    saveFlightDetails,
    saveHotel,
    saveRaudhah,
    onUpdatePaymentStatus,
    assignAgreementDraft,
    clearRaudhah,
    deleteAgreement,
    handleCopyRaudhahReminder,
    handleCopyWhatsapp,
    buildHotelDraft,
    buildRaudhahDraft,
  };
}
