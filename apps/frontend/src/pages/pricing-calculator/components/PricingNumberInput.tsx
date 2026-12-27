import { memo, useLayoutEffect, useRef, useState } from "react";

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function formatNumberDisplay(
  value: number,
  allowDecimals: boolean,
  maxFractionDigits: number,
): string {
  if (!Number.isFinite(value)) {
    return "0";
  }

  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: allowDecimals ? maxFractionDigits : 0,
  }).format(value);
}

function formatDraftNumber(
  raw: string,
  allowDecimals: boolean,
  maxFractionDigits: number,
  allowNegative: boolean,
): string {
  const negative = allowNegative && raw.trimStart().startsWith("-");

  if (!allowDecimals) {
    const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
    const grouped = groupThousands(digits);
    if (!grouped) {
      return negative ? "-" : "";
    }
    return negative ? `-${grouped}` : grouped;
  }

  const cleaned = raw.replace(/[^\d,]/g, "");
  const commaIndex = cleaned.indexOf(",");
  const intDigits = (commaIndex === -1 ? cleaned : cleaned.slice(0, commaIndex))
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "");
  const decimalDigits =
    commaIndex === -1
      ? ""
      : cleaned
          .slice(commaIndex + 1)
          .replace(/\D/g, "")
          .slice(0, maxFractionDigits);
  const grouped = groupThousands(intDigits || (commaIndex !== -1 ? "0" : ""));
  const body = commaIndex === -1 ? grouped : `${grouped},${decimalDigits}`;

  if (!body) {
    return negative ? "-" : "";
  }

  return negative ? `-${body}` : body;
}

function parseDraftNumber(formatted: string, allowDecimals: boolean): number {
  const trimmed = formatted.trim();
  if (!trimmed || trimmed === "-") {
    return 0;
  }

  const normalized = allowDecimals
    ? trimmed.replace(/\./g, "").replace(",", ".")
    : trimmed.replace(/\./g, "");
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function countSignificantChars(text: string, allowDecimals: boolean): number {
  const pattern = allowDecimals ? /[\d,-]/g : /[\d-]/g;
  const matched = text.match(pattern);
  return matched ? matched.length : 0;
}

function caretForSignificantChars(
  formatted: string,
  significant: number,
  allowDecimals: boolean,
): number {
  if (significant <= 0) {
    return formatted.startsWith("-") ? 1 : 0;
  }

  const charPattern = allowDecimals ? /[\d,-]/ : /[\d-]/;
  let seen = 0;

  for (let index = 0; index < formatted.length; index += 1) {
    if (charPattern.test(formatted[index])) {
      seen += 1;
      if (seen === significant) {
        return index + 1;
      }
    }
  }

  return formatted.length;
}

function clampMax(value: number, max?: number): number {
  return max !== undefined ? Math.min(max, value) : value;
}

function clampRange(value: number, min?: number, max?: number): number {
  let nextValue = value;
  if (min !== undefined) {
    nextValue = Math.max(min, nextValue);
  }
  if (max !== undefined) {
    nextValue = Math.min(max, nextValue);
  }
  return nextValue;
}

/**
 * Live `id-ID` number input modelled on `MoneyInput`: groups integer thousands
 * with `.`, preserves a trailing decimal comma while typing (`3,` -> `3,75`),
 * and maintains caret position across formatting updates.
 */
export const PricingNumberInput = memo(function PricingNumberInput({
  value,
  onChange,
  allowDecimals = false,
  maxFractionDigits = 2,
  min = 0,
  max,
  suffix,
  className = "",
  ariaLabel,
  id,
  disabled = false,
}: {
  value: number;
  onChange: (nextValue: number) => void;
  allowDecimals?: boolean;
  maxFractionDigits?: number;
  min?: number;
  max?: number;
  suffix?: string;
  className?: string;
  ariaLabel?: string;
  id?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const caretRef = useRef<number | null>(null);
  const allowNegative = min !== undefined && min < 0;

  useLayoutEffect(() => {
    if (caretRef.current !== null && inputRef.current) {
      inputRef.current.setSelectionRange(caretRef.current, caretRef.current);
      caretRef.current = null;
    }
  });

  const displayValue =
    draft ?? formatNumberDisplay(value, allowDecimals, maxFractionDigits);

  const inputElement = (
    <input
      ref={inputRef}
      id={id}
      type="text"
      inputMode={allowDecimals ? "decimal" : "numeric"}
      disabled={disabled}
      aria-label={ariaLabel}
      value={displayValue}
      onChange={(event) => {
        const rawValue = event.target.value;
        const selectionStart = event.target.selectionStart ?? rawValue.length;
        const significantBeforeCaret = countSignificantChars(
          rawValue.slice(0, selectionStart),
          allowDecimals,
        );
        const formatted = formatDraftNumber(
          rawValue,
          allowDecimals,
          maxFractionDigits,
          allowNegative,
        );
        caretRef.current = caretForSignificantChars(
          formatted,
          significantBeforeCaret,
          allowDecimals,
        );
        setDraft(formatted);
        const parsed = parseDraftNumber(formatted, allowDecimals);
        const bounded = clampMax(allowNegative ? parsed : Math.max(0, parsed), max);
        onChange(bounded);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setDraft(null);
          caretRef.current = null;
          return;
        }
        if (event.key === "Enter") {
          event.currentTarget.blur();
        }
      }}
      onBlur={() => {
        if (draft !== null) {
          const parsed = parseDraftNumber(draft, allowDecimals);
          const clamped = clampRange(parsed, min, max);
          if (clamped !== value) {
            onChange(clamped);
          }
        }
        setDraft(null);
      }}
      className={`serene-input text-right font-semibold tabular-nums ${
        suffix ? "pr-14" : ""
      } ${className}`.trim()}
    />
  );

  if (!suffix) {
    return inputElement;
  }

  return (
    <span className="relative block">
      {inputElement}
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-extrabold uppercase tracking-[0.06em] text-on-surface-variant">
        {suffix}
      </span>
    </span>
  );
});
