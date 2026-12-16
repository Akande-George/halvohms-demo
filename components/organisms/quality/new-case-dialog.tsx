"use client";

import { useState, type FormEvent } from "react";
import { getQualityDepartments, openQualityCase, qualityCaseSchema, QUALITY_KIND_LABEL } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import type { QualityCaseKind } from "@/lib/types";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { PatientPicker, type PickedPatient } from "../patients/patient-picker";

const KINDS = (Object.keys(QUALITY_KIND_LABEL) as QualityCaseKind[]).map((k) => ({ value: k, label: QUALITY_KIND_LABEL[k] }));
const SEVERITIES = [
  { value: "low", label: "Low: no harm" },
  { value: "moderate", label: "Moderate: some harm or distress" },
  { value: "severe", label: "Severe: serious harm" },
];
const SOURCES = [
  { value: "patient", label: "Patient" },
  { value: "relative", label: "Relative or carer" },
  { value: "staff", label: "Staff member" },
  { value: "audit", label: "Quality check or audit" },
];

/** Log an incident, complaint, compliment or suggestion at the facility in the switcher. */
export function NewCaseDialog({ open, facilityId, onClose }: { open: boolean; facilityId: string; onClose: () => void }) {
  const { data: departments = [] } = useData(() => (open ? getQualityDepartments(facilityId) : []), [open, facilityId]);
  const [kind, setKind] = useState<QualityCaseKind>("incident");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("");
  const [source, setSource] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const needsSeverity = kind === "incident" || kind === "complaint";

  function close() {
    setKind("incident");
    setTitle("");
    setDescription("");
    setSeverity("");
    setSource("");
    setDepartmentId("");
    setPatient(null);
    setErrors({});
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = qualityCaseSchema.safeParse({
      kind,
      title,
      description,
      severity: needsSeverity && severity ? severity : undefined,
      source: source || undefined,
      patientId: patient?.id,
      departmentId: departmentId || undefined,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      openQualityCase(parsed.data, facilityId);
      close();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Log a case</DialogTitle>
            <DialogDescription>Record what happened so it can be looked into and closed with an outcome. Cases are never deleted.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="qc-kind" label="Kind of case">
              <ChoiceSelect id="qc-kind" value={kind} onChange={(v) => setKind(v as QualityCaseKind)} options={KINDS} />
            </FormField>
            <FormField id="qc-source" label="Raised by" error={errors.source}>
              <ChoiceSelect id="qc-source" value={source} onChange={setSource} invalid={!!errors.source} options={SOURCES} />
            </FormField>
          </div>
          {needsSeverity && (
            <FormField id="qc-severity" label="How serious" error={errors.severity}>
              <ChoiceSelect id="qc-severity" value={severity} onChange={setSeverity} invalid={!!errors.severity} options={SEVERITIES} />
            </FormField>
          )}
          <FormField id="qc-title" label="Title" error={errors.title}>
            <Input id="qc-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="For example: patient fall in the ward bathroom" aria-invalid={!!errors.title || undefined} />
          </FormField>
          <FormField id="qc-description" label="What happened" error={errors.description}>
            <RichTextEditor id="qc-description" rows={4} value={description} onValueChange={(v) => setDescription(v)} aria-invalid={!!errors.description || undefined} />
          </FormField>
          <FormField id="qc-department" label="Where" optional>
            <ChoiceSelect id="qc-department" value={departmentId} onChange={setDepartmentId} placeholder="Choose a department" options={departments.map((d) => ({ value: d.id, label: d.name }))} />
          </FormField>
          <FormField id="patient-search" label="Patient" optional hint="Only the name is shown in the log, never clinical notes.">
            <PatientPicker value={patient} onChange={setPatient} />
          </FormField>
          {errors.form && (
            <Alert variant="destructive">
              <AlertDescription>{errors.form}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Log case</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
