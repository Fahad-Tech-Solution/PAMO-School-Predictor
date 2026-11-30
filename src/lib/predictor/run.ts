import "server-only";

import { deriveResidency } from "@/lib/applications/residency";
import { getStateLabel } from "@/lib/geo/us-states";
import {
  buildEvidence,
  compareSchoolEvidence,
  type SchoolEvidence,
} from "@/lib/predictor/evidence";
import { MAX_SUGGEST_RESULTS } from "@/lib/predictor/config";
import {
  loadActiveSchools,
  loadHistoricalApplicationsForSchools,
  loadSchoolsByIds,
} from "@/lib/predictor/queries";
import {
  selectNeighbors,
  type CandidateFeatures,
  type HistoricalFeatures,
} from "@/lib/predictor/similarity";

export type PredictorInput = {
  homeState: string;
  bcpGpa: number | null;
  overallGpa: number | null;
  scienceGpa: number | null;
  pceHours: number | null;
  greScore: number | null;
  /** Empty = suggest/rank across all active schools. */
  schoolIds: string[];
};

export type PredictorSchoolResult = {
  schoolId: string;
  schoolName: string;
  schoolState: string;
  schoolStateLabel: string;
  isActive: boolean;
  candidateResidency: "IN_STATE" | "OUT_OF_STATE";
  historicalPoolSize: number;
  rank: number;
} & SchoolEvidence;

export type PredictorRunResult = {
  results: PredictorSchoolResult[];
  mode: "suggest" | "compare";
  scoredSchoolCount: number;
};

export async function runPredictor(
  input: PredictorInput,
): Promise<PredictorRunResult> {
  const suggestMode = input.schoolIds.length === 0;
  const schoolMetas = suggestMode
    ? await loadActiveSchools()
    : await loadSchoolsByIds(input.schoolIds);
  const historical = await loadHistoricalApplicationsForSchools(
    schoolMetas.map((s) => s.id),
  );

  const bySchool = new Map<string, typeof historical>();
  for (const row of historical) {
    const list = bySchool.get(row.schoolId) ?? [];
    list.push(row);
    bySchool.set(row.schoolId, list);
  }

  const results: Omit<PredictorSchoolResult, "rank">[] = schoolMetas.map(
    (school) => {
      const candidateResidency = deriveResidency(
        input.homeState,
        school.state,
      );

      const candidate: CandidateFeatures = {
        bcpGpa: input.bcpGpa,
        overallGpa: input.overallGpa,
        scienceGpa: input.scienceGpa,
        pceHours: input.pceHours,
        greScore: input.greScore,
        residency: candidateResidency,
      };

      const pool = bySchool.get(school.id) ?? [];
      const historicalFeatures: HistoricalFeatures[] = pool.map((row) => ({
        id: row.id,
        bcpGpa: row.bcpGpa,
        overallGpa: row.overallGpa,
        scienceGpa: row.scienceGpa,
        pceHours: row.pceHours,
        greScore: row.greScore,
        residency: deriveResidency(row.homeState, school.state),
        status: row.status,
      }));

      const neighbors = selectNeighbors(candidate, historicalFeatures);
      const evidence = buildEvidence(neighbors);

      return {
        schoolId: school.id,
        schoolName: school.name,
        schoolState: school.state,
        schoolStateLabel: getStateLabel(school.state),
        isActive: school.isActive,
        candidateResidency,
        historicalPoolSize: pool.length,
        ...evidence,
      };
    },
  );

  results.sort(compareSchoolEvidence);

  const ranked = results.map((row, index) => ({
    ...row,
    rank: index + 1,
  }));

  const trimmed =
    suggestMode && ranked.length > MAX_SUGGEST_RESULTS
      ? ranked.slice(0, MAX_SUGGEST_RESULTS)
      : ranked;

  return {
    results: trimmed,
    mode: suggestMode ? "suggest" : "compare",
    scoredSchoolCount: ranked.length,
  };
}
