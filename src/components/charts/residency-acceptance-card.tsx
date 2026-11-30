"use client";

import { ChartCard } from "@/components/charts/chart-card";
import type { ResidencyAcceptanceStats } from "@/lib/statistics/residency-acceptance";

type Props = {
  stats: ResidencyAcceptanceStats;
};

function formatPct(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${Math.round(value)}%`;
}

function CohortBlock({
  title,
  total,
  accepted,
  acceptancePct,
}: {
  title: string;
  total: number;
  accepted: number;
  acceptancePct: number | null;
}) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{title}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums text-primary">
        {formatPct(acceptancePct)}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {total === 0
          ? "No applications in this group"
          : `${accepted} accepted of ${total} ${title.toLowerCase()}`}
      </p>
    </div>
  );
}

export function ResidencyAcceptanceCard({ stats }: Props) {
  const empty = stats.inState.total === 0 && stats.outOfState.total === 0;

  return (
    <ChartCard
      title="Acceptance by residency"
      description="Share of in-state applications that were accepted, and share of out-of-state applications that were accepted."
      empty={empty}
      emptyMessage="No residency acceptance data yet."
    >
      <div className="flex h-full flex-col justify-center gap-6 px-1">
        <CohortBlock
          title="In-state"
          total={stats.inState.total}
          accepted={stats.inState.accepted}
          acceptancePct={stats.inState.acceptancePct}
        />
        <CohortBlock
          title="Out-of-state"
          total={stats.outOfState.total}
          accepted={stats.outOfState.accepted}
          acceptancePct={stats.outOfState.acceptancePct}
        />
      </div>
    </ChartCard>
  );
}
