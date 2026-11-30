import { describe, expect, it } from "vitest";

import { computeResidencyAcceptanceStats } from "@/lib/statistics/residency-acceptance";

describe("computeResidencyAcceptanceStats", () => {
  it("computes acceptance % within each residency cohort", () => {
    const stats = computeResidencyAcceptanceStats([
      { residency: "IN_STATE", status: "ACCEPTED" },
      { residency: "IN_STATE", status: "ACCEPTED" },
      { residency: "IN_STATE", status: "NOT_ACCEPTED" },
      { residency: "IN_STATE", status: "WAITLISTED" },
      { residency: "OUT_OF_STATE", status: "ACCEPTED" },
      { residency: "OUT_OF_STATE", status: "NOT_ACCEPTED" },
      { residency: "OUT_OF_STATE", status: null },
    ]);

    expect(stats.inState.total).toBe(4);
    expect(stats.inState.accepted).toBe(2);
    expect(stats.inState.acceptancePct).toBe(50);
    expect(stats.outOfState.total).toBe(3);
    expect(stats.outOfState.accepted).toBe(1);
    expect(stats.outOfState.acceptancePct).toBeCloseTo(100 / 3);
  });

  it("returns null percentages when a residency cohort is empty", () => {
    expect(
      computeResidencyAcceptanceStats([
        { residency: "IN_STATE", status: "ACCEPTED" },
      ]),
    ).toEqual({
      inState: { total: 1, accepted: 1, acceptancePct: 100 },
      outOfState: { total: 0, accepted: 0, acceptancePct: null },
    });
  });
});
