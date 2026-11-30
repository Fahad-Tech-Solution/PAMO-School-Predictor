"use server";

import { requireAuth } from "@/lib/auth/session";
import { runPredictor, type PredictorSchoolResult } from "@/lib/predictor/run";
import {
  predictorFormSchema,
  type PredictorFormInput,
} from "@/lib/validation/predictor";

export type PredictorActionState = {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string[]>;
  results?: PredictorSchoolResult[];
  mode?: "suggest" | "compare";
};

export async function runPredictorAction(
  values: PredictorFormInput,
): Promise<PredictorActionState> {
  await requireAuth();

  const parsed = predictorFormSchema.safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please correct the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const uniqueSchoolIds = [...new Set(parsed.data.schoolIds)];
  const suggestMode = uniqueSchoolIds.length === 0;

  try {
    const { results, mode, scoredSchoolCount } = await runPredictor({
      homeState: parsed.data.homeState,
      bcpGpa: parsed.data.bcpGpa,
      overallGpa: parsed.data.overallGpa,
      scienceGpa: parsed.data.scienceGpa,
      pceHours: parsed.data.pceHours,
      greScore: parsed.data.greScore,
      schoolIds: uniqueSchoolIds,
    });

    if (results.length === 0) {
      return {
        ok: false,
        message: suggestMode
          ? "No active schools are available to suggest."
          : "None of the selected schools could be found.",
      };
    }

    const message =
      mode === "suggest"
        ? scoredSchoolCount > results.length
          ? `Suggested top ${results.length} of ${scoredSchoolCount} active schools from your profile.`
          : `Suggested ${results.length} active school${results.length === 1 ? "" : "s"} from your profile.`
        : `Compared historical applications across ${results.length} school${results.length === 1 ? "" : "s"}.`;

    return {
      ok: true,
      message,
      results,
      mode,
    };
  } catch (error) {
    console.error("[predictor]", error);
    return {
      ok: false,
      message: "Unable to run the predictor right now. Try again.",
    };
  }
}
