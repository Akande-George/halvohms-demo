import { HeartPulse, Phone, ShieldCheck, Siren, TriangleAlert } from "lucide-react";
import { formatAge, type CoverageDetail } from "@/lib/data";
import type { Patient } from "@/lib/types";
import { ageInYears } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { PatientIdentity } from "@/components/molecules/patient-identity";
import { Card } from "@/components/ui/card";

/** Format "+2348031234567" as "0803 123 4567" for reading aloud at the desk. */
function localPhone(phone: string): string {
  const local = phone.replace(/^\+234/, "0");
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

/**
 * The strip across the top of every chart: who the patient is, their numbers,
 * allergies (always visible, for safety), insurance and admission status.
 */
export function PatientBanner({
  patient,
  coverages,
  mrns,
  admittedTo,
  emergencyAccess,
}: {
  patient: Patient;
  coverages: CoverageDetail[];
  mrns: { code: string; mrn: string }[];
  admittedTo?: string;
  emergencyAccess: boolean;
}) {
  const name = [patient.name.given, patient.name.middle, patient.name.family].filter(Boolean).join(" ");
  return (
    <Card className="shadow-soft gap-4 p-5 ring-border md:p-6">
      {emergencyAccess && (
        <div role="status" className="-mx-5 -mt-5 flex items-center gap-2 rounded-t-xl bg-destructive px-5 py-2 text-sm font-medium text-white md:-mx-6 md:-mt-6 md:px-6">
          <Siren aria-hidden className="size-4" /> Emergency access in use. Everything you open is logged and reviewed.
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PatientIdentity given={patient.name.given} family={patient.name.family} name={name} age={ageInYears(patient.birthDate)} ageLabel={formatAge(patient.birthDate)} gender={patient.gender} mpiId={patient.mpiId} size="lg" />
        <div className="flex flex-wrap gap-1.5">
          {admittedTo && <StatusBadge tone="info">Admitted · {admittedTo}</StatusBadge>}
          {patient.recordStatus !== "active" && <StatusBadge tone="neutral">Record {patient.recordStatus}</StatusBadge>}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <span className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
          MRN {mrns.map((m) => <CodeChip key={m.mrn}>{m.mrn}</CodeChip>)}
        </span>
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <Phone aria-hidden className="size-3.5" /> {localPhone(patient.phone)}
        </span>
        {(patient.bloodGroup || patient.genotype) && (
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <HeartPulse aria-hidden className="size-3.5" /> {[patient.bloodGroup && `Blood group ${patient.bloodGroup}`, patient.genotype && `Genotype ${patient.genotype}`].filter(Boolean).join(" · ")}
          </span>
        )}
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <ShieldCheck aria-hidden className="size-3.5" />
          {coverages.length > 0 ? coverages.map((c) => `${c.payer.name} (${c.plan.name})`).join(", ") : "Self-paying"}
        </span>
      </div>

      {/* Allergies stay on screen on every tab */}
      <div className={patient.allergies.length > 0 ? "rounded-lg border border-destructive/25 bg-destructive-tint px-3 py-2" : "rounded-lg border bg-muted/50 px-3 py-2"}>
        {patient.allergies.length > 0 ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-destructive-foreground">
            <span className="flex items-center gap-1.5 font-semibold">
              <TriangleAlert aria-hidden className="size-4" /> Allergies
            </span>
            {patient.allergies.map((a) => (
              <span key={a.id}>
                <strong className="font-semibold">{a.substance}</strong> ({a.reaction}, {a.severity})
              </span>
            ))}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">No known allergies</p>
        )}
      </div>
    </Card>
  );
}
