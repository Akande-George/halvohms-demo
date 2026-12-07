import { Activity, CalendarClock, ShieldCheck, Stethoscope } from "lucide-react";
import type { PatientChart } from "@/lib/data";
import { VITAL_SIGNS, unitLabel } from "@/lib/codes/loinc";
import type { Observation } from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/utils/time";
import { formatNairaWhole } from "@/lib/utils/money";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { InfoList } from "@/components/molecules/info-list";
import { PanelCard } from "@/components/molecules/panel-card";
import { VitalTile } from "@/components/molecules/vital-tile";

const SHOWN_VITALS = ["temperature", "heartRate", "respiratoryRate", "spo2", "weight", "bmi"] as const;
const VITAL_LABELS: Record<string, string> = { temperature: "Temperature", heartRate: "Pulse", respiratoryRate: "Breathing rate", spo2: "Oxygen (SpO₂)", weight: "Weight", bmi: "BMI" };

/** The newest reading of each vital sign. */
function latestByCode(vitals: Observation[]): Map<string, Observation> {
  const latest = new Map<string, Observation>();
  for (const o of vitals) if (!latest.has(o.code.code)) latest.set(o.code.code, o); // vitals come newest first
  return latest;
}

export function SummaryTab({ chart }: { chart: PatientChart }) {
  const { patient } = chart;
  const latest = latestByCode(chart.vitals);
  const systolic = latest.get(VITAL_SIGNS.systolic.code);
  const diastolic = latest.get(VITAL_SIGNS.diastolic.code);
  const worstBp = [systolic?.interpretation, diastolic?.interpretation].find((f) => f && f !== "N");
  const active = chart.conditions.filter((c) => c.clinicalStatus === "active");
  const now = new Date().toISOString();
  const upcoming = chart.appointments.filter((a) => a.start > now && a.appointmentStatus === "booked").reverse();

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {!chart.limitedView && (
          <PanelCard title="Latest vital signs" description={systolic ? `Last taken ${formatDateTime(systolic.effectiveAt)}` : undefined}>
            {latest.size === 0 ? (
              <EmptyState icon={Activity} title="No vital signs recorded yet" />
            ) : (
              <div className="grid grid-cols-2 gap-2.5 px-5 pb-5 sm:grid-cols-3 xl:grid-cols-4">
                {systolic && diastolic && (
                  <VitalTile label="Blood pressure" value={`${systolic.valueQuantity?.value}/${diastolic.valueQuantity?.value}`} unit="mmHg" flag={worstBp} when={formatDate(systolic.effectiveAt)} />
                )}
                {SHOWN_VITALS.map((key) => {
                  const o = latest.get(VITAL_SIGNS[key].code);
                  if (!o?.valueQuantity) return null;
                  return <VitalTile key={key} label={VITAL_LABELS[key]} value={String(o.valueQuantity.value)} unit={unitLabel(o.valueQuantity.unit)} flag={o.interpretation} when={formatDate(o.effectiveAt)} />;
                })}
              </div>
            )}
          </PanelCard>
        )}

        {!chart.limitedView && (
          <PanelCard title="Diagnoses" description="ICD-10 coded">
            {chart.conditions.length === 0 ? (
              <EmptyState icon={Stethoscope} title="No diagnoses recorded" />
            ) : (
              <ul className="divide-y border-t">
                {[...active, ...chart.conditions.filter((c) => c.clinicalStatus !== "active")].slice(0, 10).map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <CodeChip>{c.code.code}</CodeChip>
                    <span className="min-w-0 flex-1 text-sm text-foreground">{c.code.display}</span>
                    <span className="text-xs text-muted-foreground">{c.onsetDate ? `Since ${formatDate(c.onsetDate)}` : ""}</span>
                    <StatusBadge tone={c.clinicalStatus === "active" ? (c.verificationStatus === "provisional" ? "warn" : "brand") : "neutral"}>
                      {c.clinicalStatus === "active" ? (c.verificationStatus === "provisional" ? "Provisional" : "Active") : c.clinicalStatus === "resolved" ? "Resolved" : "Inactive"}
                    </StatusBadge>
                  </li>
                ))}
              </ul>
            )}
          </PanelCard>
        )}

        <PanelCard title="Personal details">
          <div className="px-5 pb-5">
            <InfoList
              items={[
                { label: "Date of birth", value: formatDate(patient.birthDate) },
                { label: "NIN", value: patient.nin },
                { label: "Email", value: patient.email },
                { label: "Occupation", value: patient.occupation },
                { label: "Address", value: [patient.address.line, patient.address.city, patient.address.state].filter(Boolean).join(", ") },
                { label: "Marital status", value: patient.maritalStatus === "unknown" ? "" : patient.maritalStatus[0].toUpperCase() + patient.maritalStatus.slice(1) },
                { label: "Next of kin", value: patient.nextOfKin && `${patient.nextOfKin.name} (${patient.nextOfKin.relationship}), ${patient.nextOfKin.phone.replace(/^\+234/, "0")}` },
                { label: "First registered", value: `${formatDate(patient.createdAt)} at ${chart.names[patient.facilityId ?? ""] ?? "this group"}` },
              ]}
            />
          </div>
        </PanelCard>
      </div>

      <div className="space-y-4">
        <PanelCard title="Insurance" description="NHIA and HMO cover">
          {chart.coverages.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="Self-paying">
              No insurance on record.
            </EmptyState>
          ) : (
            <ul className="space-y-3 px-5 pb-5">
              {chart.coverages.map(({ coverage, payer, plan }) => {
                const used = Math.min(100, Math.round((coverage.usedKobo / plan.annualLimitKobo) * 100));
                return (
                  <li key={coverage.id} className="rounded-xl border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-foreground">{payer.name}</p>
                        <p className="text-xs text-muted-foreground">{plan.name}</p>
                      </div>
                      <StatusBadge tone={coverage.coverageStatus === "active" ? "ok" : "neutral"}>{coverage.coverageStatus === "active" ? "Active" : coverage.coverageStatus}</StatusBadge>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Enrollee <CodeChip>{coverage.enrolleeId}</CodeChip>
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">Valid to {formatDate(coverage.periodEnd)}</p>
                    {/* How much of this year's benefit is used */}
                    <div className="mt-3">
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={used} aria-valuemin={0} aria-valuemax={100} aria-label="Benefit used this year">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${used}%` }} />
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {formatNairaWhole(coverage.usedKobo)} of {formatNairaWhole(plan.annualLimitKobo)} used this year
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </PanelCard>

        {!chart.limitedView && (
          <PanelCard title="Upcoming appointments">
            {upcoming.length === 0 ? (
              <EmptyState icon={CalendarClock} title="Nothing booked" />
            ) : (
              <ul className="divide-y border-t">
                {upcoming.slice(0, 4).map((a) => (
                  <li key={a.id} className="px-5 py-3">
                    <p className="text-sm font-medium text-foreground">{formatDateTime(a.start)}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.reason} · {(a.practitionerId ? chart.names[a.practitionerId] : "Doctor to be assigned")} · {chart.names[a.facilityId]}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </PanelCard>
        )}
      </div>
    </div>
  );
}
