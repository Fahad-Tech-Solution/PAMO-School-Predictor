"use server";

import { eq, inArray } from "drizzle-orm";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createDb } from "@/db";
import { applicants, applications, schools } from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import { formValueToStatus } from "@/lib/applications/status";
import { requireAdmin } from "@/lib/auth/session";
import {
  invalidateApplicationListCountsCache,
  invalidateDashboardCountsCache,
  invalidateSchoolStatsCache,
} from "@/lib/redis/cache";
import {
  createApplicationForApplicantSchema,
  createApplicationWithApplicantSchema,
  updateApplicationSchema,
} from "@/lib/validation/application";
import { applicantFormSchema } from "@/lib/validation/applicant";

export type ApplicationActionState = {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string[]>;
};

const fail = (
  message: string,
  fieldErrors?: Record<string, string[]>,
): ApplicationActionState => ({
  ok: false,
  message,
  fieldErrors,
});

/**
 * Resolve waitlisted/accepted stamps from form values, with auto-now only when
 * transitioning into that status and the form date is blank.
 * Preserves a prior waitlist stamp when accepting after waitlist if still blank.
 */
function resolveStatusDates(options: {
  nextStatus: ReturnType<typeof formValueToStatus>;
  previousStatus: (typeof applications.$inferSelect)["status"];
  previousWaitlistedAt: Date | null;
  previousAcceptedAt: Date | null;
  providedWaitlistedAt: Date | null;
  providedAcceptedAt: Date | null;
}) {
  const now = new Date();
  let waitlistedAt = options.providedWaitlistedAt;
  let acceptedAt = options.providedAcceptedAt;

  if (
    options.nextStatus === "WAITLISTED" &&
    options.previousStatus !== "WAITLISTED" &&
    !waitlistedAt
  ) {
    waitlistedAt = options.previousWaitlistedAt ?? now;
  }

  if (
    options.nextStatus === "ACCEPTED" &&
    options.previousStatus !== "ACCEPTED" &&
    !acceptedAt
  ) {
    acceptedAt = options.previousAcceptedAt ?? now;
  }

  if (
    options.nextStatus === "ACCEPTED" &&
    !waitlistedAt &&
    options.previousWaitlistedAt
  ) {
    waitlistedAt = options.previousWaitlistedAt;
  }

  return { waitlistedAt, acceptedAt };
}

async function loadSchoolsForIds(schoolIds: string[]) {
  const unique = [...new Set(schoolIds)];
  const db = createDb();
  const rows = await db
    .select({ id: schools.id, requiresGre: schools.requiresGre })
    .from(schools)
    .where(inArray(schools.id, unique));
  return rows;
}

export async function createApplicationWithApplicant(
  values: unknown,
): Promise<ApplicationActionState> {
  const admin = await requireAdmin();
  const parsed = createApplicationWithApplicantSchema.safeParse(values);

  if (!parsed.success) {
    return fail(
      "Please correct the highlighted fields.",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const schoolIds = [...new Set(parsed.data.schoolIds)];
  const schoolRows = await loadSchoolsForIds(schoolIds);
  if (schoolRows.length !== schoolIds.length) {
    return fail("One or more selected schools were not found.", {
      schoolIds: ["One or more selected schools were not found."],
    });
  }
  const greRequiredBySchool = new Map(
    schoolRows.map((row) => [row.id, row.requiresGre]),
  );

  const outcomesBySchool = new Map(
    parsed.data.schoolOutcomes.map((row) => [row.schoolId, row]),
  );

  const db = createDb();
  const [applicant] = await db
    .insert(applicants)
    .values({
      homeState: parsed.data.homeState,
      lastName: parsed.data.lastName,
      firstName: parsed.data.firstName,
    })
    .returning();

  const createdApps = await db
    .insert(applications)
    .values(
      schoolIds.map((schoolId) => {
        const outcome = outcomesBySchool.get(schoolId)!;
        const status = formValueToStatus(outcome.status);
        const { waitlistedAt, acceptedAt } = resolveStatusDates({
          nextStatus: status,
          previousStatus: null,
          previousWaitlistedAt: null,
          previousAcceptedAt: null,
          providedWaitlistedAt: parsed.data.waitlistedAt,
          providedAcceptedAt: parsed.data.acceptedAt,
        });
        const storeGre = greRequiredBySchool.get(schoolId) === true;
        return {
          applicantId: applicant.id,
          schoolId,
          bcpGpa: parsed.data.bcpGpa,
          overallGpa: parsed.data.overallGpa,
          scienceGpa: parsed.data.scienceGpa,
          pceHours: parsed.data.pceHours,
          greScore: storeGre ? parsed.data.greScore : null,
          interviewAt: parsed.data.interviewAt,
          resultsAt: parsed.data.resultsAt,
          applicationAttempt: outcome.applicationAttempt,
          status,
          waitlistedAt,
          acceptedAt,
        };
      }),
    )
    .returning();

  after(async () => {
    await writeAuditLog({
      userId: admin.id,
      action: "CREATE APPLICANT",
      entityType: "applicant",
      entityId: applicant.id,
      newValues: applicant,
    });
    for (const application of createdApps) {
      await writeAuditLog({
        userId: admin.id,
        action: "CREATE APPLICATION",
        entityType: "application",
        entityId: application.id,
        newValues: application,
      });
    }
    await invalidateSchoolStatsCache(...schoolIds);
    await invalidateDashboardCountsCache();
    await invalidateApplicationListCountsCache();
    revalidatePath("/applications");
    revalidatePath("/applications/new");
    revalidatePath("/dashboard");
    revalidatePath(`/applicants/${applicant.id}`);
    for (const schoolId of schoolIds) {
      revalidatePath(`/schools/${schoolId}`);
    }
  });

  // Unique query forces a remount so the form clears after soft-nav to the same path.
  redirect(`/applications/new?saved=${Date.now()}`);
}

export async function createApplicationForApplicant(
  applicantId: string,
  values: unknown,
): Promise<ApplicationActionState> {
  const admin = await requireAdmin();
  const parsed = createApplicationForApplicantSchema.safeParse(values);

  if (!parsed.success) {
    return fail(
      "Please correct the highlighted fields.",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const db = createDb();
  const [applicant] = await db
    .select()
    .from(applicants)
    .where(eq(applicants.id, applicantId))
    .limit(1);

  if (!applicant) {
    return fail("Applicant not found.");
  }

  const schoolIds = [...new Set(parsed.data.schoolIds)];
  const schoolRows = await loadSchoolsForIds(schoolIds);
  if (schoolRows.length !== schoolIds.length) {
    return fail("One or more selected schools were not found.", {
      schoolIds: ["One or more selected schools were not found."],
    });
  }
  const greRequiredBySchool = new Map(
    schoolRows.map((row) => [row.id, row.requiresGre]),
  );

  const outcomesBySchool = new Map(
    parsed.data.schoolOutcomes.map((row) => [row.schoolId, row]),
  );

  const createdApps = await db
    .insert(applications)
    .values(
      schoolIds.map((schoolId) => {
        const outcome = outcomesBySchool.get(schoolId)!;
        const status = formValueToStatus(outcome.status);
        const { waitlistedAt, acceptedAt } = resolveStatusDates({
          nextStatus: status,
          previousStatus: null,
          previousWaitlistedAt: null,
          previousAcceptedAt: null,
          providedWaitlistedAt: parsed.data.waitlistedAt,
          providedAcceptedAt: parsed.data.acceptedAt,
        });
        const storeGre = greRequiredBySchool.get(schoolId) === true;
        return {
          applicantId,
          schoolId,
          bcpGpa: parsed.data.bcpGpa,
          overallGpa: parsed.data.overallGpa,
          scienceGpa: parsed.data.scienceGpa,
          pceHours: parsed.data.pceHours,
          greScore: storeGre ? parsed.data.greScore : null,
          interviewAt: parsed.data.interviewAt,
          resultsAt: parsed.data.resultsAt,
          applicationAttempt: outcome.applicationAttempt,
          status,
          waitlistedAt,
          acceptedAt,
        };
      }),
    )
    .returning();

  after(async () => {
    for (const application of createdApps) {
      await writeAuditLog({
        userId: admin.id,
        action: "CREATE APPLICATION",
        entityType: "application",
        entityId: application.id,
        newValues: application,
      });
    }
    await invalidateSchoolStatsCache(...schoolIds);
    await invalidateDashboardCountsCache();
    await invalidateApplicationListCountsCache();
    revalidatePath("/applications");
    revalidatePath("/applications/new");
    revalidatePath("/dashboard");
    revalidatePath(`/applicants/${applicantId}`);
    for (const schoolId of schoolIds) {
      revalidatePath(`/schools/${schoolId}`);
    }
  });

  // Unique query forces a remount so the form clears after soft-nav to the same path.
  redirect(`/applications/new?saved=${Date.now()}`);
}

export async function updateApplication(
  applicationId: string,
  values: unknown,
): Promise<ApplicationActionState> {
  const admin = await requireAdmin();
  const parsed = updateApplicationSchema.safeParse(values);

  if (!parsed.success) {
    return fail(
      "Please correct the highlighted fields.",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const db = createDb();
  const [existing] = await db
    .select()
    .from(applications)
    .where(eq(applications.id, applicationId))
    .limit(1);

  if (!existing) {
    return fail("Application not found.");
  }

  const [existingApplicant] = await db
    .select()
    .from(applicants)
    .where(eq(applicants.id, existing.applicantId))
    .limit(1);

  if (!existingApplicant) {
    return fail("Applicant not found.");
  }

  const schoolRows = await loadSchoolsForIds([parsed.data.schoolId]);
  if (schoolRows.length !== 1) {
    return fail("Selected school was not found.", {
      schoolId: ["Selected school was not found."],
    });
  }
  const storeGre = schoolRows[0]!.requiresGre;

  const status = formValueToStatus(parsed.data.status);
  const { waitlistedAt, acceptedAt } = resolveStatusDates({
    nextStatus: status,
    previousStatus: existing.status,
    previousWaitlistedAt: existing.waitlistedAt,
    previousAcceptedAt: existing.acceptedAt,
    providedWaitlistedAt: parsed.data.waitlistedAt,
    providedAcceptedAt: parsed.data.acceptedAt,
  });

  const now = new Date();

  const [updatedApplicant] = await db
    .update(applicants)
    .set({
      homeState: parsed.data.homeState,
      lastName: parsed.data.lastName,
      firstName: parsed.data.firstName,
      updatedAt: now,
    })
    .where(eq(applicants.id, existing.applicantId))
    .returning();

  const [updated] = await db
    .update(applications)
    .set({
      schoolId: parsed.data.schoolId,
      bcpGpa: parsed.data.bcpGpa,
      overallGpa: parsed.data.overallGpa,
      scienceGpa: parsed.data.scienceGpa,
      pceHours: parsed.data.pceHours,
      greScore: storeGre ? parsed.data.greScore : null,
      interviewAt: parsed.data.interviewAt,
      resultsAt: parsed.data.resultsAt,
      applicationAttempt: parsed.data.applicationAttempt,
      status,
      waitlistedAt,
      acceptedAt,
      updatedAt: now,
    })
    .where(eq(applications.id, applicationId))
    .returning();

  const linkedApps = await db
    .select({
      id: applications.id,
      schoolId: applications.schoolId,
    })
    .from(applications)
    .where(eq(applications.applicantId, existing.applicantId));
  const schoolIds = [
    ...new Set([
      existing.schoolId,
      parsed.data.schoolId,
      ...linkedApps.map((row) => row.schoolId),
    ]),
  ];

  after(async () => {
    await writeAuditLog({
      userId: admin.id,
      action: "UPDATE APPLICANT",
      entityType: "applicant",
      entityId: existing.applicantId,
      oldValues: existingApplicant,
      newValues: updatedApplicant,
    });
    await writeAuditLog({
      userId: admin.id,
      action: "UPDATE APPLICATION",
      entityType: "application",
      entityId: applicationId,
      oldValues: existing,
      newValues: updated,
    });
    await invalidateSchoolStatsCache(...schoolIds);
    await invalidateDashboardCountsCache();
    await invalidateApplicationListCountsCache();
    revalidatePath("/applications");
    revalidatePath("/dashboard");
    revalidatePath(`/applications/${applicationId}`);
    revalidatePath(`/applicants/${existing.applicantId}`);
    for (const app of linkedApps) {
      revalidatePath(`/applications/${app.id}`);
    }
    for (const schoolId of schoolIds) {
      revalidatePath(`/schools/${schoolId}`);
    }
  });

  return { ok: true, message: "Application updated." };
}

export async function updateApplicantHomeState(
  applicantId: string,
  values: unknown,
): Promise<ApplicationActionState> {
  const admin = await requireAdmin();
  const parsed = applicantFormSchema.safeParse(values);

  if (!parsed.success) {
    return fail(
      "Please correct the highlighted fields.",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const db = createDb();
  const [existing] = await db
    .select()
    .from(applicants)
    .where(eq(applicants.id, applicantId))
    .limit(1);

  if (!existing) {
    return fail("Applicant not found.");
  }

  const linkedApps = await db
    .select({
      id: applications.id,
      schoolId: applications.schoolId,
    })
    .from(applications)
    .where(eq(applications.applicantId, applicantId));

  const [updated] = await db
    .update(applicants)
    .set({
      homeState: parsed.data.homeState,
      lastName: parsed.data.lastName,
      firstName: parsed.data.firstName,
      updatedAt: new Date(),
    })
    .where(eq(applicants.id, applicantId))
    .returning();

  const schoolIds = [...new Set(linkedApps.map((row) => row.schoolId))];

  after(async () => {
    await writeAuditLog({
      userId: admin.id,
      action: "UPDATE APPLICANT",
      entityType: "applicant",
      entityId: applicantId,
      oldValues: existing,
      newValues: updated,
    });
    await invalidateSchoolStatsCache(...schoolIds);
    await invalidateDashboardCountsCache();
    await invalidateApplicationListCountsCache();
    revalidatePath("/applications");
    revalidatePath("/dashboard");
    revalidatePath(`/applicants/${applicantId}`);
    for (const app of linkedApps) {
      revalidatePath(`/applications/${app.id}`);
    }
    for (const schoolId of schoolIds) {
      revalidatePath(`/schools/${schoolId}`);
    }
  });

  return { ok: true, message: "Applicant updated." };
}

/**
 * Permanently delete one school application.
 * Leaves the applicant record in place (they may still have other applications).
 */
export async function deleteApplication(
  applicationId: string,
): Promise<ApplicationActionState> {
  const admin = await requireAdmin();
  const db = createDb();

  const [existing] = await db
    .select()
    .from(applications)
    .where(eq(applications.id, applicationId))
    .limit(1);

  if (!existing) {
    return fail("Application not found.");
  }

  await db.delete(applications).where(eq(applications.id, applicationId));

  const applicantId = existing.applicantId;
  const schoolId = existing.schoolId;

  after(async () => {
    await writeAuditLog({
      userId: admin.id,
      action: "DELETE APPLICATION",
      entityType: "application",
      entityId: applicationId,
      oldValues: existing,
      newValues: null,
    });
    await invalidateSchoolStatsCache(schoolId);
    await invalidateDashboardCountsCache();
    await invalidateApplicationListCountsCache();
    revalidatePath("/applications");
    revalidatePath("/dashboard");
    revalidatePath(`/applications/${applicationId}`);
    revalidatePath(`/applicants/${applicantId}`);
    revalidatePath(`/schools/${schoolId}`);
  });

  redirect("/applications");
}
