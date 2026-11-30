/** Date-only helpers for interview/results/waitlist/accepted form fields. */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_PREFIX = /^(\d{4}-\d{2}-\d{2})(?:T|$)/;
/** American form entry: M/D/YYYY or MM/DD/YYYY. */
const US_DATE = /^(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\/(\d{4})$/;

/** Earliest allowed year for timeline date inputs. */
export const DATE_YEAR_MIN = 2000;

/** Format a stored timestamp for American form inputs (mm/dd/yyyy). */
export function formatDateInput(value: Date | string | null | undefined): string {
  if (value == null) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const ymd = date.toISOString().slice(0, 10);
  const [year, month, day] = ymd.split("-");
  if (!year || !month || !day) return "";
  return `${month}/${day}/${year}`;
}

/** Display a date-only value in en-US (no time). */
export function formatDateOnly(value: Date | string | null | undefined): string {
  if (value == null) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Parse YYYY-MM-DD to a UTC noon Date (avoids timezone day-shift for date-only fields).
 * Returns null for blank input.
 */
export function parseDateOnlyInput(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!DATE_ONLY.test(trimmed)) return null;
  const date = new Date(`${trimmed}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

/**
 * Parse American mm/dd/yyyy (or m/d/yyyy) to a UTC noon Date.
 * Rejects impossible calendar days (e.g. 02/31/2026).
 */
export function parseUsDateInput(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const match = US_DATE.exec(trimmed);
  if (!match) return null;

  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const date = parseDateOnlyInput(iso);
  if (!date) return null;

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  if (year < DATE_YEAR_MIN) return null;
  return date;
}

function withYearFloor(date: Date | null): Date | null {
  if (!date) return null;
  if (date.getUTCFullYear() < DATE_YEAR_MIN) return null;
  return date;
}

/**
 * Coerce form strings (mm/dd/yyyy or YYYY-MM-DD), ISO timestamps, or Date
 * instances into a UTC-noon date-only Date. Years before {@link DATE_YEAR_MIN}
 * are rejected.
 */
export function coerceDateOnly(value: unknown): Date | null {
  if (value == null) return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return withYearFloor(parseDateOnlyInput(value.toISOString().slice(0, 10)));
  }

  if (typeof value !== "string" && typeof value !== "number") return null;

  const raw = String(value).trim();
  if (!raw) return null;

  const fromUs = parseUsDateInput(raw);
  if (fromUs) return fromUs;

  const fromDateOnly = withYearFloor(parseDateOnlyInput(raw));
  if (fromDateOnly) return fromDateOnly;

  const isoMatch = ISO_DATE_PREFIX.exec(raw);
  if (isoMatch?.[1]) {
    return withYearFloor(parseDateOnlyInput(isoMatch[1]));
  }

  return null;
}

/**
 * Blur/submit validation message for American date inputs.
 * Blank is allowed (optional fields). Returns null when valid.
 */
export function usDateInputError(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "Enter a valid date.";
    if (value.getUTCFullYear() < DATE_YEAR_MIN) {
      return `Year must be ${DATE_YEAR_MIN} or later.`;
    }
    return null;
  }

  const text = String(value).trim();
  if (!text) return null;

  const digits = text.replace(/\D/g, "");
  if (digits.length === 0) return null;
  if (digits.length < 8) {
    return "Enter a complete date as mm/dd/yyyy.";
  }

  const month = Number(digits.slice(0, 2));
  const day = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4, 8));

  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return "Month must be between 01 and 12.";
  }
  if (!Number.isInteger(year) || year < DATE_YEAR_MIN) {
    return `Year must be ${DATE_YEAR_MIN} or later.`;
  }
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    return "Day must be between 01 and 31.";
  }

  const masked = `${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}/${year}`;
  if (!parseUsDateInput(masked)) {
    return "Enter a valid day for that month.";
  }
  return null;
}

export function isValidDateOnlyInput(raw: string): boolean {
  return coerceDateOnly(raw) != null;
}

/**
 * Mask free-form input into mm/dd/yyyy using digits only.
 * Typing or pasting numbers inserts slashes automatically (max 8 digits).
 */
export function maskUsDateInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}
