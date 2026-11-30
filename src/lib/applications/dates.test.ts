import { describe, expect, it } from "vitest";

import {
  coerceDateOnly,
  formatDateInput,
  formatDateOnly,
  maskUsDateInput,
  parseDateOnlyInput,
  parseUsDateInput,
  usDateInputError,
} from "@/lib/applications/dates";

describe("parseDateOnlyInput", () => {
  it("parses YYYY-MM-DD to UTC noon", () => {
    const date = parseDateOnlyInput("2025-10-19");
    expect(date?.toISOString()).toBe("2025-10-19T12:00:00.000Z");
  });

  it("returns null for blank or invalid", () => {
    expect(parseDateOnlyInput("")).toBeNull();
    expect(parseDateOnlyInput("  ")).toBeNull();
    expect(parseDateOnlyInput("10/19/2025")).toBeNull();
    expect(parseDateOnlyInput("not-a-date")).toBeNull();
  });
});

describe("parseUsDateInput", () => {
  it("parses American mm/dd/yyyy to UTC noon", () => {
    expect(parseUsDateInput("10/19/2025")?.toISOString()).toBe(
      "2025-10-19T12:00:00.000Z",
    );
    expect(parseUsDateInput("6/30/2026")?.toISOString()).toBe(
      "2026-06-30T12:00:00.000Z",
    );
  });

  it("rejects impossible or non-American dates", () => {
    expect(parseUsDateInput("02/31/2026")).toBeNull();
    expect(parseUsDateInput("2026-06-30")).toBeNull();
    expect(parseUsDateInput("")).toBeNull();
  });
});

describe("coerceDateOnly", () => {
  it("accepts American, ISO, YYYY-MM-DD, and Date instances", () => {
    expect(coerceDateOnly("06/30/2026")?.toISOString()).toBe(
      "2026-06-30T12:00:00.000Z",
    );
    expect(coerceDateOnly("2026-06-30")?.toISOString()).toBe(
      "2026-06-30T12:00:00.000Z",
    );
    expect(coerceDateOnly("2026-08-28T12:00:00.000Z")?.toISOString()).toBe(
      "2026-08-28T12:00:00.000Z",
    );
    expect(
      coerceDateOnly(new Date("2026-11-23T12:00:00.000Z"))?.toISOString(),
    ).toBe("2026-11-23T12:00:00.000Z");
  });

  it("returns null for blank or invalid", () => {
    expect(coerceDateOnly("")).toBeNull();
    expect(coerceDateOnly(null)).toBeNull();
    expect(coerceDateOnly("not-a-date")).toBeNull();
    expect(coerceDateOnly(new Date("invalid"))).toBeNull();
  });
});

describe("formatDateInput", () => {
  it("formats dates as mm/dd/yyyy for American form inputs", () => {
    expect(formatDateInput(new Date("2025-10-19T12:00:00.000Z"))).toBe(
      "10/19/2025",
    );
    expect(formatDateInput(null)).toBe("");
  });
});

describe("formatDateOnly", () => {
  it("renders a readable date or dash", () => {
    expect(formatDateOnly(new Date("2025-10-19T12:00:00.000Z"))).toContain(
      "2025",
    );
    expect(formatDateOnly(null)).toBe("—");
  });
});

describe("maskUsDateInput", () => {
  it("inserts slashes as digits are typed", () => {
    expect(maskUsDateInput("0")).toBe("0");
    expect(maskUsDateInput("06")).toBe("06");
    expect(maskUsDateInput("062")).toBe("06/2");
    expect(maskUsDateInput("0628")).toBe("06/28");
    expect(maskUsDateInput("06282026")).toBe("06/28/2026");
  });

  it("strips non-digits and caps at 8 digits", () => {
    expect(maskUsDateInput("06/28/2026")).toBe("06/28/2026");
    expect(maskUsDateInput("06-28-2026abc")).toBe("06/28/2026");
    expect(maskUsDateInput("0628202699")).toBe("06/28/2026");
  });
});

describe("usDateInputError", () => {
  it("allows blank optional dates", () => {
    expect(usDateInputError("")).toBeNull();
    expect(usDateInputError(null)).toBeNull();
  });

  it("validates month, day, year on complete input", () => {
    expect(usDateInputError("06/28/2026")).toBeNull();
    expect(usDateInputError("13/01/2026")).toBe(
      "Month must be between 01 and 12.",
    );
    expect(usDateInputError("02/31/2026")).toBe(
      "Enter a valid day for that month.",
    );
    expect(usDateInputError("06/28/1999")).toBe(
      "Year must be 2000 or later.",
    );
    expect(usDateInputError("06/28")).toBe(
      "Enter a complete date as mm/dd/yyyy.",
    );
  });
});
