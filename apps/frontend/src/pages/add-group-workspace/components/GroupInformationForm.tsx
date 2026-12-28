import { Controller, useFormContext } from "react-hook-form";
import { DatePickerInput } from "../../../components/date-time-pickers";
import { SereneSelect } from "../../../components/serene-select";
import type { IdentityFormValues } from "../hooks/use-add-group-workspace-form";
import { useAgentsQuery } from "../../../hooks/use-agents-backend";

interface GroupInformationFormProps {
  isScheduleOnlyMode: boolean;
  paxCount: string;
  under12PaxCount?: string;
  handlePaxCountChange: (value: string) => void;
  minimumBusCount: number;
  safePaxForBusRule: number;
  hasInvalidDateRange: boolean;
  isTotalBusBelowMinimum: boolean;
}

export function GroupInformationForm({
  isScheduleOnlyMode,
  paxCount,
  under12PaxCount = "0",
  handlePaxCountChange,
  minimumBusCount,
  safePaxForBusRule,
  hasInvalidDateRange,
  isTotalBusBelowMinimum,
}: GroupInformationFormProps) {
  const agentsQuery = useAgentsQuery();
  const {
    register,
    control,
    formState: { errors: identityErrors },
  } = useFormContext<IdentityFormValues>();

  if (isScheduleOnlyMode) {
    return null;
  }

  const parsedUnder12 = /^\d+$/.test(under12PaxCount.trim()) ? Number.parseInt(under12PaxCount.trim(), 10) : 0;
  const hasValidPositivePax = /^\d+$/.test(paxCount.trim()) && Number.parseInt(paxCount.trim(), 10) > 0;
  const showAgreementPaxPreview =
    hasValidPositivePax && parsedUnder12 > 0 && parsedUnder12 < safePaxForBusRule;

  const fieldClassName = "serene-field";
  const wideFieldClassName = `${fieldClassName} md:col-span-2`;
  const gridClassName = "grid gap-3 md:grid-cols-2";
  const inputClassName = "serene-input";
  const selectClassName = "serene-select";
  const routeHintClassName = "md:col-span-2 text-xs font-medium leading-relaxed text-on-surface-variant";
  const warningClassName =
    "md:col-span-2 flex items-start gap-2 rounded-md bg-tertiary-fixed p-3 text-sm text-on-tertiary-fixed-variant";

  return (
    <>
      <section className="serene-section">
        <div className="mb-4 flex items-center gap-2">
          <h2 className="text-xl font-semibold text-on-surface">Group Information</h2>
        </div>

        <div className={gridClassName}>
          <label className={wideFieldClassName}>
            <span>Agent</span>
            <Controller
              name="agentId"
              control={control}
              render={({ field }) => (
                <SereneSelect searchable searchPlaceholder="Cari nama agent..." className={selectClassName} value={field.value ?? ""} onChange={field.onChange}>
                  <option value="" disabled>{agentsQuery.isLoading ? "Loading agents..." : "Select Agent"}</option>
                  {(agentsQuery.data ?? []).filter((agent) => agent.status === "ACTIVE").map((agent) => (
                    <option key={agent.id} value={agent.id}>{agent.name} ({agent.code})</option>
                  ))}
                </SereneSelect>
              )}
            />
            {identityErrors.agentId ? <p className="text-xs font-semibold text-error">{identityErrors.agentId.message}</p> : null}
            {agentsQuery.isError ? <p className="text-xs font-semibold text-error">Agent list gagal dimuat.</p> : null}
          </label>

          <label className={wideFieldClassName}>
            <span>Group Number</span>
            <input
              type="text"
              {...register("groupNumber")}
              placeholder="e.g. GR-7721-UMA"
              className={`${inputClassName} text-lg font-semibold tracking-tight`}
            />
            {identityErrors.groupNumber ? (
              <p className="text-xs font-semibold text-error">{identityErrors.groupNumber.message}</p>
            ) : null}
          </label>

          <label className={fieldClassName}>
            <span>Group Name</span>
            <input
              className={inputClassName}
              type="text"
              {...register("groupName")}
              placeholder="e.g. Jakarta Umrah March Batch"
            />
            {identityErrors.groupName ? (
              <p className="text-xs font-semibold text-error">{identityErrors.groupName.message}</p>
            ) : null}
          </label>

          <label className={fieldClassName}>
            <span>Package Type</span>
            <input
              className={inputClassName}
              type="text"
              {...register("packageType")}
              placeholder="e.g. Custom VIP Package"
            />
            {identityErrors.packageType ? (
              <p className="text-xs font-semibold text-error">{identityErrors.packageType.message}</p>
            ) : null}
          </label>

          <label className={fieldClassName}>
            <span>Visa Type</span>
            <Controller
              name="busStatus"
              control={control}
              render={({ field }) => (
                <SereneSelect
                  className={selectClassName}
                  value={field.value ?? ""}
                  onChange={field.onChange}
                >
                  <option value="" disabled>
                    Select Visa Type
                  </option>
                  <option value="Visa Only">Visa Only</option>
                  <option value="Visa+">Visa+</option>
                </SereneSelect>
              )}
            />
            {identityErrors.busStatus ? (
              <p className="text-xs font-semibold text-error">{identityErrors.busStatus.message}</p>
            ) : null}
          </label>

          <label className={fieldClassName}>
            <span>Number of Pax</span>
            <input
              className={inputClassName}
              type="number"
              min={1}
              value={paxCount}
              onChange={(event) => handlePaxCountChange(event.target.value)}
              placeholder="45"
            />
            {identityErrors.paxCount ? (
              <p className="text-xs font-semibold text-error">{identityErrors.paxCount.message}</p>
            ) : null}
          </label>

          <label className={fieldClassName}>
            <span>Anak &lt; 12 Tahun</span>
            <input
              className={inputClassName}
              type="number"
              min={0}
              max={Math.max(0, safePaxForBusRule - 1)}
              {...register("under12PaxCount")}
              placeholder="0"
            />
            {identityErrors.under12PaxCount ? (
              <p className="text-xs font-semibold text-error">{identityErrors.under12PaxCount.message}</p>
            ) : null}
          </label>

          <label className={fieldClassName}>
            <span>Total Bus Grup</span>
            <input
              className={inputClassName}
              type="number"
              min={1}
              {...register("totalBusRequired")}
              placeholder={String(minimumBusCount)}
            />
            {identityErrors.totalBusRequired ? (
              <p className="text-xs font-semibold text-error">{identityErrors.totalBusRequired.message}</p>
            ) : null}
          </label>

          <p className={routeHintClassName}>
            <span className="sm:hidden">
              Min {minimumBusCount} bus for {safePaxForBusRule} pax.
            </span>
            <span className="hidden sm:inline">
              Minimum {minimumBusCount} bus for {safePaxForBusRule} pax (maximum 50 pax per bus). Trip bus needs are
              configured separately.
            </span>
            {showAgreementPaxPreview ? (
              <span className="mt-1 block font-semibold text-brand-primary">
                Kebutuhan agreement hotel: {safePaxForBusRule - parsedUnder12} pax ({safePaxForBusRule} total −{" "}
                {parsedUnder12} anak &lt;12 th).
              </span>
            ) : null}
          </p>

          <label className={fieldClassName}>
            <span>Start Date</span>
            <Controller
              name="startDate"
              control={control}
              render={({ field }) => (
                <DatePickerInput inputClassName={inputClassName} value={field.value} onChange={field.onChange} />
              )}
            />
            {identityErrors.startDate ? (
              <p className="text-xs font-semibold text-error">{identityErrors.startDate.message}</p>
            ) : null}
          </label>

          <label className={fieldClassName}>
            <span>End Date</span>
            <Controller
              name="endDate"
              control={control}
              render={({ field }) => (
                <DatePickerInput inputClassName={inputClassName} value={field.value} onChange={field.onChange} />
              )}
            />
            {identityErrors.endDate ? (
              <p className="text-xs font-semibold text-error">{identityErrors.endDate.message}</p>
            ) : null}
          </label>
        </div>

        {hasInvalidDateRange ? (
          <div className={warningClassName}>
            <span className="material-symbols-outlined" aria-hidden="true">
              warning
            </span>
            <p>
              <span className="sm:hidden">End Date must be same/later than Start Date.</span>
              <span className="hidden sm:inline">End Date must be the same day or later than Start Date.</span>
            </p>
          </div>
        ) : null}

        {isTotalBusBelowMinimum ? (
          <div className={warningClassName}>
            <span className="material-symbols-outlined" aria-hidden="true">
              warning
            </span>
            <p>
              <span className="sm:hidden">Bus kurang. Minimal {minimumBusCount} bus.</span>
              <span className="hidden sm:inline">
                Total buses are insufficient. For {safePaxForBusRule} pax, a minimum of {minimumBusCount} buses is
                required.
              </span>
            </p>
          </div>
        ) : null}
      </section>

      <section className="serene-section">
        <div className="mb-4 flex items-center gap-2">
          <h2 className="text-xl font-semibold text-on-surface">Musyrif Information</h2>
        </div>

        <div className={gridClassName}>
          <label className={fieldClassName}>
            <span>Musyrif Name</span>
            <input
              className={inputClassName}
              type="text"
              {...register("musyrifName")}
              placeholder="Ustadz Abdul Hakim"
            />
            {identityErrors.musyrifName ? (
              <p className="text-xs font-semibold text-error">{identityErrors.musyrifName.message}</p>
            ) : null}
          </label>

          <label className={fieldClassName}>
            <span>Phone Number</span>
            <input
              className={inputClassName}
              type="tel"
              {...register("musyrifPhone")}
              placeholder="+62 812-3456-7890"
            />
            {identityErrors.musyrifPhone ? (
              <p className="text-xs font-semibold text-error">{identityErrors.musyrifPhone.message}</p>
            ) : null}
          </label>
        </div>
      </section>
    </>
  );
}
