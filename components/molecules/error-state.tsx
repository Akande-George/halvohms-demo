import { ShieldAlert, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** Friendly version of a data-layer error (permission, not found, rule). */
export function ErrorState({ error }: { error: Error }) {
  // The data layer names its errors, so we can tell "not allowed" from "broken"
  const denied = error.name === "PermissionError" || error.name === "PatientAccessError";
  const Icon = denied ? ShieldAlert : TriangleAlert;
  return (
    <Alert variant="destructive" className="border-destructive/25 bg-destructive-tint">
      <Icon aria-hidden />
      <AlertTitle>{denied ? "You don't have access to this" : "Something went wrong"}</AlertTitle>
      <AlertDescription>{error.message}</AlertDescription>
    </Alert>
  );
}
