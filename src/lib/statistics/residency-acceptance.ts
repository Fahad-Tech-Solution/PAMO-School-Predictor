export type ResidencyAcceptanceGroup = {
  total: number;
  accepted: number;
  /** accepted / total × 100; null when total is 0. */
  acceptancePct: number | null;
};

export type ResidencyAcceptanceStats = {
  inState: ResidencyAcceptanceGroup;
  outOfState: ResidencyAcceptanceGroup;
};

export const emptyResidencyAcceptance: ResidencyAcceptanceStats = {
  inState: { total: 0, accepted: 0, acceptancePct: null },
  outOfState: { total: 0, accepted: 0, acceptancePct: null },
};

function toGroup(total: number, accepted: number): ResidencyAcceptanceGroup {
  return {
    total,
    accepted,
    acceptancePct: total > 0 ? (accepted / total) * 100 : null,
  };
}

/**
 * Acceptance rate within each residency cohort.
 * Denominator = applications in that residency; numerator = status ACCEPTED.
 */
export function computeResidencyAcceptanceStats(
  rows: Array<{
    residency: "IN_STATE" | "OUT_OF_STATE";
    status: "ACCEPTED" | "NOT_ACCEPTED" | "WAITLISTED" | null;
  }>,
): ResidencyAcceptanceStats {
  let inStateTotal = 0;
  let inStateAccepted = 0;
  let outOfStateTotal = 0;
  let outOfStateAccepted = 0;

  for (const row of rows) {
    if (row.residency === "IN_STATE") {
      inStateTotal += 1;
      if (row.status === "ACCEPTED") inStateAccepted += 1;
    } else {
      outOfStateTotal += 1;
      if (row.status === "ACCEPTED") outOfStateAccepted += 1;
    }
  }

  return {
    inState: toGroup(inStateTotal, inStateAccepted),
    outOfState: toGroup(outOfStateTotal, outOfStateAccepted),
  };
}
