"use client";

import { Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  useFormContext,
  useWatch,
  type Control,
  type FieldValues,
  type Path,
} from "react-hook-form";

import { getSchoolsByIdsAction } from "@/actions/schools";
import {
  formatDateInput,
  maskUsDateInput,
  usDateInputError,
} from "@/lib/applications/dates";
import {
  GRE_SCORE_MAX,
  GRE_SCORE_MIN,
} from "@/lib/validation/application";
import {
  SchoolSelector,
  useSchoolsRequireGre,
} from "@/components/schools/school-selector";
import { StateCombobox } from "@/components/schools/state-combobox";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type ApplicationFieldsProps<T extends FieldValues> = {
  control: Control<T>;
  includeHomeState?: boolean;
  /** Multi-select schools (create flows). Default false = single schoolId. */
  multiSchool?: boolean;
  schoolDefaultLabel?: string | null;
  /** Include inactive schools in search (edit / historical). Create stays active-only. */
  includeInactiveSchools?: boolean;
  /** Predictor-style multi-card layout. */
  layout?: "stack" | "cards";
};

type SchoolOutcomeDraft = {
  schoolId: string;
  applicationAttempt: number;
  status: "UNKNOWN" | "ACCEPTED" | "NOT_ACCEPTED" | "WAITLISTED";
};

function syncSchoolOutcomes(
  schoolIds: string[],
  current: SchoolOutcomeDraft[] | undefined,
): SchoolOutcomeDraft[] {
  const byId = new Map((current ?? []).map((row) => [row.schoolId, row]));
  return schoolIds.map(
    (id) =>
      byId.get(id) ?? {
        schoolId: id,
        applicationAttempt: 1,
        status: "UNKNOWN",
      },
  );
}

function SectionCard({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("overflow-visible bg-white", className)}>
      <CardHeader className="border-b">
        <CardTitle className="text-base font-semibold text-primary">
          {title}
        </CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-4 overflow-visible pt-4">
        {children}
      </CardContent>
    </Card>
  );
}

function ApplicantIdentityFields<T extends FieldValues>({
  control,
}: {
  control: Control<T>;
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          control={control}
          name={"lastName" as Path<T>}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Last name</FormLabel>
              <FormControl>
                <Input
                  autoComplete="family-name"
                  placeholder="Optional — for your search later"
                  value={
                    field.value === null || field.value === undefined
                      ? ""
                      : String(field.value)
                  }
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  name={field.name}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name={"firstName" as Path<T>}
          render={({ field }) => (
            <FormItem>
              <FormLabel>First name</FormLabel>
              <FormControl>
                <Input
                  autoComplete="given-name"
                  placeholder="Optional"
                  value={
                    field.value === null || field.value === undefined
                      ? ""
                      : String(field.value)
                  }
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  name={field.name}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <FormField
        control={control}
        name={"homeState" as Path<T>}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Applicant home state</FormLabel>
            <StateCombobox
              name="homeState"
              value={field.value as string}
              onChange={field.onChange}
              placeholder="Select one state…"
            />
            <FormDescription>
              Used for in-state / out-of-state. Names are for admin lookup only —
              not used in statistics or the predictor.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}

function MultiSchoolField<T extends FieldValues>({
  control,
  includeInactiveSchools,
}: {
  control: Control<T>;
  includeInactiveSchools: boolean;
}) {
  const { getValues, setValue } = useFormContext<T>();

  return (
    <FormField
      control={control}
      name={"schoolIds" as Path<T>}
      render={({ field }) => (
        <FormItem>
          <SchoolSelector
            multiple
            name="schoolIds"
            label=""
            value={(field.value as string[]) ?? []}
            onChange={(ids) => {
              field.onChange(ids);
              // Sync outcomes in the same turn so submit cannot race useEffect.
              const current = getValues("schoolOutcomes" as Path<T>) as
                | SchoolOutcomeDraft[]
                | undefined;
              setValue(
                "schoolOutcomes" as Path<T>,
                syncSchoolOutcomes(ids, current) as never,
                { shouldDirty: true, shouldValidate: false },
              );
            }}
            includeInactive={includeInactiveSchools}
          />
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function SchoolField<T extends FieldValues>({
  control,
  multiSchool,
  schoolDefaultLabel,
  includeInactiveSchools,
}: {
  control: Control<T>;
  multiSchool: boolean;
  schoolDefaultLabel: string | null;
  includeInactiveSchools: boolean;
}) {
  if (multiSchool) {
    return (
      <MultiSchoolField
        control={control}
        includeInactiveSchools={includeInactiveSchools}
      />
    );
  }

  return (
    <FormField
      control={control}
      name={"schoolId" as Path<T>}
      render={({ field }) => (
        <FormItem>
          <SchoolSelector
            name="schoolId"
            label=""
            value={(field.value as string) || null}
            defaultLabel={schoolDefaultLabel}
            onChange={(id) => field.onChange(id ?? "")}
            includeInactive={includeInactiveSchools}
          />
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function GpaAndPceFields<T extends FieldValues>({
  control,
  showGre,
}: {
  control: Control<T>;
  showGre: boolean;
}) {
  const { setValue } = useFormContext<T>();

  // Clear GRE when no selected school requires it.
  useEffect(() => {
    if (!showGre) {
      setValue("greScore" as Path<T>, "" as never, {
        shouldDirty: true,
        shouldValidate: false,
      });
    }
  }, [showGre, setValue]);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField
          control={control}
          name={"bcpGpa" as Path<T>}
          render={({ field }) => (
            <FormItem>
              <FormLabel>BCP GPA</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  step="0.01"
                  min={2.7}
                  max={4}
                  placeholder="Optional"
                  value={
                    field.value === null || field.value === undefined
                      ? ""
                      : String(field.value)
                  }
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  name={field.name}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name={"overallGpa" as Path<T>}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Overall GPA</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  step="0.01"
                  min={2.7}
                  max={4}
                  placeholder="Optional"
                  value={
                    field.value === null || field.value === undefined
                      ? ""
                      : String(field.value)
                  }
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  name={field.name}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name={"scienceGpa" as Path<T>}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Science GPA</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  step="0.01"
                  min={2.7}
                  max={4}
                  placeholder="Optional"
                  value={
                    field.value === null || field.value === undefined
                      ? ""
                      : String(field.value)
                  }
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  name={field.name}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <div className={cn("grid gap-4", showGre ? "sm:grid-cols-2" : "sm:grid-cols-1")}>
        <FormField
          control={control}
          name={"pceHours" as Path<T>}
          render={({ field }) => (
            <FormItem>
              <FormLabel>PCE hours</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  min={0}
                  step={1}
                  placeholder="Optional"
                  value={
                    field.value === null || field.value === undefined
                      ? ""
                      : String(field.value)
                  }
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  name={field.name}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {showGre ? (
          <FormField
            control={control}
            name={"greScore" as Path<T>}
            render={({ field }) => (
              <FormItem>
                <FormLabel>GRE score (combined)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min={GRE_SCORE_MIN}
                    max={GRE_SCORE_MAX}
                    step={1}
                    placeholder={`${GRE_SCORE_MIN}–${GRE_SCORE_MAX}`}
                    value={
                      field.value === null || field.value === undefined
                        ? ""
                        : String(field.value)
                    }
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    name={field.name}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ) : null}
      </div>
    </>
  );
}

function useSelectedSchoolIdsRequiresGre<T extends FieldValues>({
  control,
  multiSchool,
  includeInactiveSchools,
}: {
  control: Control<T>;
  multiSchool: boolean;
  includeInactiveSchools: boolean;
}): boolean {
  const watchedMulti = useWatch({
    control,
    name: "schoolIds" as Path<T>,
  }) as string[] | undefined;
  const watchedSingle = useWatch({
    control,
    name: "schoolId" as Path<T>,
  }) as string | undefined;

  const schoolIds = useMemo(() => {
    if (multiSchool) {
      return (watchedMulti ?? []).filter(Boolean);
    }
    return watchedSingle ? [watchedSingle] : [];
  }, [multiSchool, watchedMulti, watchedSingle]);

  return useSchoolsRequireGre(schoolIds, includeInactiveSchools);
}

function AttemptField<T extends FieldValues>({
  control,
  name = "applicationAttempt" as Path<T>,
}: {
  control: Control<T>;
  name?: Path<T>;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>Application attempt</FormLabel>
          <FormControl>
            <Input
              type="number"
              min={1}
              step={1}
              value={
                field.value === null || field.value === undefined
                  ? "1"
                  : String(field.value)
              }
              onChange={field.onChange}
              onBlur={field.onBlur}
              name={field.name}
            />
          </FormControl>
          <FormDescription>1st, 2nd, 3rd… no maximum.</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function StatusField<T extends FieldValues>({
  control,
  name = "status" as Path<T>,
}: {
  control: Control<T>;
  name?: Path<T>;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => {
        const selected = String(field.value ?? "UNKNOWN");
        const options = [
          { value: "UNKNOWN", label: "Unknown" },
          { value: "ACCEPTED", label: "Accepted" },
          { value: "NOT_ACCEPTED", label: "Not accepted" },
          { value: "WAITLISTED", label: "Waitlisted" },
        ] as const;

        return (
          <FormItem>
            <FormLabel>Status</FormLabel>
            <input type="hidden" name={field.name} value={selected} />
            <div
              role="radiogroup"
              aria-label="Application status"
              className="grid grid-cols-2 gap-2 sm:grid-cols-4"
            >
              {options.map((option) => {
                const isSelected = selected === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => field.onChange(option.value)}
                    onBlur={field.onBlur}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-3 text-center text-sm font-medium transition-colors",
                      isSelected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-input bg-white text-foreground hover:bg-muted/50",
                    )}
                  >
                    {isSelected ? (
                      <HugeiconsIcon
                        icon={Tick02Icon}
                        size={16}
                        strokeWidth={2.2}
                      />
                    ) : null}
                    {option.label}
                  </button>
                );
              })}
            </div>
            <FormDescription>
              Unknown is stored as empty status — not the same as Not accepted.
              Select one option only.
            </FormDescription>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

function DateField<T extends FieldValues>({
  control,
  name,
  label,
  description,
}: {
  control: Control<T>;
  name: Path<T>;
  label: string;
  description?: string;
}) {
  const { setError, clearErrors } = useFormContext<T>();

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => {
        const raw = field.value as unknown;
        const displayValue =
          raw === null || raw === undefined
            ? ""
            : raw instanceof Date
              ? formatDateInput(raw)
              : String(raw);

        return (
          <FormItem>
            <FormLabel>{label}</FormLabel>
            <FormControl>
              <Input
                type="text"
                inputMode="numeric"
                placeholder="mm/dd/yyyy"
                autoComplete="off"
                value={displayValue}
                onChange={(event) => {
                  clearErrors(name);
                  field.onChange(maskUsDateInput(event.target.value));
                }}
                onBlur={() => {
                  field.onBlur();
                  const message = usDateInputError(field.value);
                  if (message) {
                    setError(name, { type: "validate", message });
                  } else {
                    clearErrors(name);
                  }
                }}
                name={field.name}
              />
            </FormControl>
            {description ? (
              <FormDescription>{description}</FormDescription>
            ) : null}
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

function TimelineFields<T extends FieldValues>({
  control,
}: {
  control: Control<T>;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <DateField
        control={control}
        name={"interviewAt" as Path<T>}
        label="Interview date"
        description="Optional. Type digits only — slashes fill in as mm/dd/yyyy."
      />
      <DateField
        control={control}
        name={"resultsAt" as Path<T>}
        label="Results date"
        description="Optional. Type digits only — slashes fill in as mm/dd/yyyy. Separate from waitlist/accepted stamps."
      />
      <DateField
        control={control}
        name={"waitlistedAt" as Path<T>}
        label="Waitlisted date"
        description="Optional. Type digits only — slashes fill in as mm/dd/yyyy. Auto-fills when status becomes Waitlisted if left blank."
      />
      <DateField
        control={control}
        name={"acceptedAt" as Path<T>}
        label="Accepted date"
        description="Optional. Type digits only — slashes fill in as mm/dd/yyyy. Auto-fills when status becomes Accepted if left blank."
      />
    </div>
  );
}

const EMPTY_SCHOOL_IDS: string[] = [];
const EMPTY_LABELS: Record<string, string> = {};

function PerSchoolStatusAttemptFields<T extends FieldValues>({
  control,
}: {
  control: Control<T>;
}) {
  const { setValue, getValues } = useFormContext<T>();
  const watchedSchoolIds = useWatch({
    control,
    name: "schoolIds" as Path<T>,
  }) as string[] | undefined;
  // Stabilize dependency: avoid a fresh `[]` every render when watch is undefined.
  const schoolIdsKey = watchedSchoolIds?.join("\0") ?? "";
  const schoolIds = useMemo(
    () => (schoolIdsKey.length > 0 ? schoolIdsKey.split("\0") : EMPTY_SCHOOL_IDS),
    [schoolIdsKey],
  );
  const [fetchedLabels, setFetchedLabels] = useState<Record<string, string>>(
    EMPTY_LABELS,
  );
  // Derive empty labels during render — no setState-in-effect to clear.
  const labels = schoolIds.length === 0 ? EMPTY_LABELS : fetchedLabels;

  // Safety net if schoolIds change outside MultiSchoolField onChange.
  useEffect(() => {
    const current =
      (getValues("schoolOutcomes" as Path<T>) as
        | SchoolOutcomeDraft[]
        | undefined) ?? [];
    const next = syncSchoolOutcomes(schoolIds, current);
    const sameOrder =
      next.length === current.length &&
      next.every((row, index) => row.schoolId === current[index]?.schoolId);
    if (!sameOrder) {
      setValue("schoolOutcomes" as Path<T>, next as never, {
        shouldDirty: true,
        shouldValidate: false,
      });
    }
  }, [schoolIds, getValues, setValue]);

  useEffect(() => {
    if (schoolIds.length === 0) return;

    let cancelled = false;
    void getSchoolsByIdsAction(schoolIds).then((rows) => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      for (const row of rows) {
        next[row.id] = `${row.name} (${row.state})`;
      }
      setFetchedLabels(next);
    });

    return () => {
      cancelled = true;
    };
  }, [schoolIds]);

  if (schoolIds.length === 0) {
    return (
      <FormField
        control={control}
        name={"schoolOutcomes" as Path<T>}
        render={() => (
          <FormItem>
            <p className="text-sm text-muted-foreground">
              Select one or more schools above to set status and attempt for
              each.
            </p>
            <FormMessage />
          </FormItem>
        )}
      />
    );
  }

  return (
    <div className="space-y-4">
      <FormField
        control={control}
        name={"schoolOutcomes" as Path<T>}
        render={() => (
          <FormItem className="space-y-0">
            <FormMessage />
          </FormItem>
        )}
      />
      {schoolIds.map((schoolId, index) => (
        <div
          key={schoolId}
          className="space-y-3 rounded-lg border border-border bg-muted/20 p-3"
        >
          <p className="text-sm font-semibold text-foreground">
            {labels[schoolId] ?? "Selected school"}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <AttemptField
              control={control}
              name={`schoolOutcomes.${index}.applicationAttempt` as Path<T>}
            />
            <div className="sm:col-span-2">
              <StatusField
                control={control}
                name={`schoolOutcomes.${index}.status` as Path<T>}
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ApplicationFields<T extends FieldValues>({
  control,
  includeHomeState = false,
  multiSchool = false,
  schoolDefaultLabel = null,
  includeInactiveSchools = false,
  layout = "stack",
}: ApplicationFieldsProps<T>) {
  const showGre = useSelectedSchoolIdsRequiresGre({
    control,
    multiSchool,
    includeInactiveSchools,
  });

  const schoolField = (
    <SchoolField
      control={control}
      multiSchool={multiSchool}
      schoolDefaultLabel={schoolDefaultLabel}
      includeInactiveSchools={includeInactiveSchools}
    />
  );

  const statusAttemptFields = multiSchool ? (
    <PerSchoolStatusAttemptFields control={control} />
  ) : (
    <div className="grid gap-4 sm:grid-cols-2">
      <AttemptField control={control} />
      <div className="sm:col-span-2">
        <StatusField control={control} />
      </div>
    </div>
  );

  const academicsTitle = showGre ? "GPAs, PCE & GRE" : "GPAs & PCE";
  const academicsDescription = showGre
    ? "Optional academics. GRE appears because a selected school requires it."
    : "Optional academic inputs shared across the selected schools.";

  if (layout === "cards") {
    const schoolTitle = multiSchool ? "Schools" : "School";
    const schoolDescription = multiSchool
      ? "Select one or more schools. One application is created per school, each with its own status and attempt."
      : includeInactiveSchools
        ? "Active and inactive schools can be selected for historical edits."
        : "Select the PA program for this application.";

    return (
      <div className="space-y-4">
        <SectionCard title={schoolTitle} description={schoolDescription}>
          {schoolField}
        </SectionCard>

        <div className="grid gap-4 md:grid-cols-2">
          {includeHomeState ? (
            <SectionCard
              title="Applicant"
              description="Optional name for your search later. Home state drives residency."
            >
              <ApplicantIdentityFields control={control} />
            </SectionCard>
          ) : null}

          <SectionCard
            title={academicsTitle}
            description={academicsDescription}
            className={includeHomeState ? undefined : "md:col-span-2"}
          >
            <GpaAndPceFields control={control} showGre={showGre} />
          </SectionCard>
        </div>

        <SectionCard
          title={multiSchool ? "Status & attempt by school" : "Status & attempt"}
          description={
            multiSchool
              ? "Set outcome and attempt number separately for each selected school."
              : "Outcome and how many times this applicant applied to this school."
          }
        >
          {statusAttemptFields}
        </SectionCard>

        <SectionCard
          title="Interview & timeline"
          description="Optional historical dates. Results date is separate from waitlisted/accepted stamps."
        >
          <TimelineFields control={control} />
        </SectionCard>
      </div>
    );
  }

  return (
    <>
      {includeHomeState ? <ApplicantIdentityFields control={control} /> : null}
      {schoolField}
      <GpaAndPceFields control={control} showGre={showGre} />
      {multiSchool ? (
        statusAttemptFields
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <AttemptField control={control} />
          </div>
          <StatusField control={control} />
        </>
      )}
      <TimelineFields control={control} />
    </>
  );
}
