import { PredictorForm } from "@/components/predictor/predictor-form";
import { requireAuth } from "@/lib/auth/session";

export const instant = false;

export default async function PredictorPage() {
  await requireAuth();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-primary">School Predictor</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter a candidate profile to get suggested schools ranked by similar
          historical outcomes — or optionally focus on a short school list to
          compare.
        </p>
      </div>

      <PredictorForm />
    </div>
  );
}
