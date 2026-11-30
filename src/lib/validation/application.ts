import { z } from "zod";

import { coerceDateOnly, usDateInputError } from "@/lib/applications/dates";
import { US_STATE_CODES } from "@/lib/geo/us-states";
import { applicantNameFieldsSchema } from "@/lib/validation/applicant";

function optionalGpa(value: unknown, ctx: z.RefinementCtx) {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    ctx.addIssue({ code: "custom", message: "Enter a valid GPA." });
    return z.NEVER;
  }
  if (num < 2.7 || num > 4) {
    ctx.addIssue({
      code: "custom",
      message: "GPA must be between 2.70 and 4.00.",
    });
    return z.NEVER;
  }
  return num.toFixed(2);
}

function optionalPce(value: unknown, ctx: z.RefinementCtx) {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 0) {
    ctx.addIssue({
      code: "custom",
      message: "PCE hours must be a whole number ≥ 0.",
    });
    return z.NEVER;
  }
  return num;
}

/** Combined Verbal+Quant GRE total (270–330). */
export const GRE_SCORE_MIN = 270;
export const GRE_SCORE_MAX = 330;

function optionalGre(value: unknown, ctx: z.RefinementCtx) {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const num = Number(raw);
  if (!Number.isInteger(num)) {
    ctx.addIssue({
      code: "custom",
      message: "GRE score must be a whole number.",
    });
    return z.NEVER;
  }
  if (num < GRE_SCORE_MIN || num > GRE_SCORE_MAX) {
    ctx.addIssue({
      code: "custom",
      message: `GRE score must be between ${GRE_SCORE_MIN} and ${GRE_SCORE_MAX}.`,
    });
    return z.NEVER;
  }
  return num;
}

function optionalDateOnly(value: unknown, ctx: z.RefinementCtx) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && !value.trim()) return null;

  const message = usDateInputError(value);
  if (message) {
    ctx.addIssue({
      code: "custom",
      message,
    });
    return z.NEVER;
  }

  const parsed = coerceDateOnly(value);
  if (!parsed) {
    ctx.addIssue({
      code: "custom",
      message: "Enter a valid date as mm/dd/yyyy.",
    });
    return z.NEVER;
  }
  return parsed;
}

export const applicationStatusValues = [
  "UNKNOWN",
  "ACCEPTED",
  "NOT_ACCEPTED",
  "WAITLISTED",
] as const;

const academicFields = {
  bcpGpa: z.any().transform(optionalGpa),
  overallGpa: z.any().transform(optionalGpa),
  scienceGpa: z.any().transform(optionalGpa),
  pceHours: z.any().transform(optionalPce),
  greScore: z.any().transform(optionalGre),
};

/** Shared interview/results dates (create + edit). */
const interviewResultsFields = {
  interviewAt: z.any().optional().transform(optionalDateOnly),
  resultsAt: z.any().optional().transform(optionalDateOnly),
};

/** Editable status timeline stamps (create + edit; auto-filled when blank on status change). */
const statusDateFields = {
  waitlistedAt: z.any().optional().transform(optionalDateOnly),
  acceptedAt: z.any().optional().transform(optionalDateOnly),
};

const attemptAndStatusFields = {
  applicationAttempt: z.coerce
    .number()
    .int("Attempt must be a whole number.")
    .min(1, "Attempt must be at least 1."),
  status: z.enum(applicationStatusValues),
};

function refineTimelineOrder(
  data: {
    interviewAt: Date | null;
    resultsAt: Date | null;
    waitlistedAt?: Date | null;
    acceptedAt?: Date | null;
  },
  ctx: z.RefinementCtx,
) {
  if (data.interviewAt && data.resultsAt && data.interviewAt > data.resultsAt) {
    ctx.addIssue({
      code: "custom",
      path: ["resultsAt"],
      message: "Results date should be on or after the interview date.",
    });
  }
  if (
    data.waitlistedAt &&
    data.acceptedAt &&
    data.waitlistedAt > data.acceptedAt
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["acceptedAt"],
      message: "Accepted date should be on or after the waitlisted date.",
    });
  }
}

export const schoolOutcomeSchema = z.object({
  schoolId: z.string().uuid(),
  ...attemptAndStatusFields,
});

/** Single-school fields (edit). */
export const applicationFieldsSchema = z
  .object({
    schoolId: z.string().uuid("Select a school."),
    ...academicFields,
    ...interviewResultsFields,
    ...statusDateFields,
    ...attemptAndStatusFields,
  })
  .superRefine(refineTimelineOrder);

/** Create flows: one or more schools → one application per school, with per-school status/attempt. */
export const multiSchoolApplicationFieldsSchema = z
  .object({
    schoolIds: z
      .array(z.string().uuid())
      .min(1, "Select at least one school."),
    schoolOutcomes: z.array(schoolOutcomeSchema),
    ...academicFields,
    ...interviewResultsFields,
    ...statusDateFields,
  })
  .superRefine((data, ctx) => {
    refineTimelineOrder(data, ctx);

    const selected = [...new Set(data.schoolIds)];
    const outcomeIds = data.schoolOutcomes.map((row) => row.schoolId);
    const outcomeSet = new Set(outcomeIds);

    if (outcomeIds.length !== selected.length || outcomeSet.size !== selected.length) {
      ctx.addIssue({
        code: "custom",
        path: ["schoolOutcomes"],
        message: "Set status and attempt for each selected school.",
      });
      return;
    }

    for (const id of selected) {
      if (!outcomeSet.has(id)) {
        ctx.addIssue({
          code: "custom",
          path: ["schoolOutcomes"],
          message: "Set status and attempt for each selected school.",
        });
        return;
      }
    }
  });

export const createApplicationWithApplicantSchema =
  multiSchoolApplicationFieldsSchema.and(
    z
      .object({
        homeState: z
          .string()
          .refine(
            (value): value is (typeof US_STATE_CODES)[number] =>
              (US_STATE_CODES as readonly string[]).includes(value),
            "Select a valid US state or territory.",
          ),
      })
      .and(applicantNameFieldsSchema),
  );

export const createApplicationForApplicantSchema =
  multiSchoolApplicationFieldsSchema;

/** Edit one application and its applicant identity/home state in a single save. */
export const updateApplicationSchema = z
  .object({
    schoolId: z.string().uuid("Select a school."),
    ...academicFields,
    ...interviewResultsFields,
    ...statusDateFields,
    ...attemptAndStatusFields,
    homeState: z.enum(US_STATE_CODES, {
      message: "Select a valid US state or territory.",
    }),
    ...applicantNameFieldsSchema.shape,
  })
  .superRefine(refineTimelineOrder);

export type ApplicationFieldsValues = z.input<typeof applicationFieldsSchema>;
export type UpdateApplicationValues = z.input<typeof updateApplicationSchema>;
export type MultiSchoolApplicationFieldsValues = z.input<
  typeof multiSchoolApplicationFieldsSchema
>;
export type CreateApplicationWithApplicantValues = z.input<
  typeof createApplicationWithApplicantSchema
>;
export type SchoolOutcomeValues = z.input<typeof schoolOutcomeSchema>;
