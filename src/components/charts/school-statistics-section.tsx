import { AttemptsBarChart } from "@/components/charts/attempts-bar-chart";
import { DateMonthBarChart } from "@/components/charts/date-month-bar-chart";
import { GpaDistributionChart } from "@/components/charts/gpa-distribution-chart";
import { GreDistributionChart } from "@/components/charts/gre-distribution-chart";
import { OutcomeBarChart } from "@/components/charts/outcome-bar-chart";
import { PceDistributionChart } from "@/components/charts/pce-distribution-chart";
import { ResidencyAcceptanceCard } from "@/components/charts/residency-acceptance-card";
import { ResidencyPieChart } from "@/components/charts/residency-pie-chart";
import { WaitlistJourneyCard } from "@/components/charts/waitlist-journey-card";
import type { SchoolStatistics } from "@/lib/statistics/school-stats";
import { emptyResidencyAcceptance } from "@/lib/statistics/residency-acceptance";
import { emptyWaitlistJourney } from "@/lib/statistics/waitlist-journey";

type Props = {
  stats: SchoolStatistics;
};

export function SchoolStatisticsSection({ stats }: Props) {
  const averages = stats.averages ?? {
    bcpGpa: null,
    overallGpa: null,
    scienceGpa: null,
    pceHours: null,
    greScore: null,
    bcpGpaN: 0,
    overallGpaN: 0,
    scienceGpaN: 0,
    pceHoursN: 0,
    greScoreN: 0,
  };
  const waitlistJourney = stats.waitlistJourney ?? emptyWaitlistJourney;
  const residencyAcceptance =
    stats.residencyAcceptance ?? emptyResidencyAcceptance;
  const interviewDates = stats.interviewDates ?? [];
  const resultsDates = stats.resultsDates ?? [];

  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">Statistics</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Historical applications for this school ({stats.totalApplications}{" "}
          total). Charts include counts, percentages, and averages where
          available — not causal relationships. Applicant names are never
          included.
        </p>
      </div>

      {stats.totalApplications === 0 ? (
        <div className="rounded-lg border border-border bg-white p-8 text-center text-sm text-muted-foreground">
          No applications recorded for this school yet. Statistics will appear
          after applications are added.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <ResidencyPieChart data={stats.residency} />
          <ResidencyAcceptanceCard stats={residencyAcceptance} />
          <OutcomeBarChart data={stats.outcomes} />
          <WaitlistJourneyCard stats={waitlistJourney} />
          <AttemptsBarChart data={stats.attempts} />
          <DateMonthBarChart
            title="Interview dates"
            description="Interview counts by calendar month (Jan–Dec), combined across all years."
            data={interviewDates}
            emptyMessage="No interview dates recorded yet."
            barColor="var(--chart-1)"
          />
          <DateMonthBarChart
            title="Results dates"
            description="Results counts by calendar month (Jan–Dec), combined across all years."
            data={resultsDates}
            emptyMessage="No results dates recorded yet."
            barColor="var(--chart-3)"
          />
          <PceDistributionChart
            data={stats.pceHours}
            averageHours={averages.pceHours}
            sampleSize={averages.pceHoursN}
          />
          {stats.requiresGre ? (
            <GreDistributionChart
              data={stats.greScore}
              averageScore={averages.greScore}
              sampleSize={averages.greScoreN}
            />
          ) : null}
          <GpaDistributionChart
            title="BCP GPA"
            data={stats.bcpGpa}
            average={averages.bcpGpa}
            sampleSize={averages.bcpGpaN}
          />
          <GpaDistributionChart
            title="Overall GPA"
            data={stats.overallGpa}
            average={averages.overallGpa}
            sampleSize={averages.overallGpaN}
          />
          <GpaDistributionChart
            title="Science GPA"
            data={stats.scienceGpa}
            average={averages.scienceGpa}
            sampleSize={averages.scienceGpaN}
          />
        </div>
      )}
    </section>
  );
}
