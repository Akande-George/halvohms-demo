"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { checkEligibility, preAuthRequestSchema, requestPreAuthorisation, searchIcd10, searchPreAuthServices, type EligibilityResult } from "@/lib/data";
import type { PriceListItem } from "@/lib/types";
import { formatNaira, sumKobo } from "@/lib/utils/money";
import { CodeChip } from "@/components/atoms/code-chip";
import { CodeSearch } from "@/components/molecules/code-search";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { PatientPicker, type PickedPatient } from "../patients/patient-picker";

/** Ask the patient's HMO to approve services before giving them. */
export function PreAuthRequestDialog({ open, facilityId, onClose }: { open: boolean; facilityId: string; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-xl">{open && <RequestForm facilityId={facilityId} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

type Errors = { patientId?: string; priceItemIds?: string; diagnosisCodes?: string; form?: string };

function RequestForm({ facilityId, onClose }: { facilityId: string; onClose: () => void }) {
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [cover, setCover] = useState<EligibilityResult>();
  const [services, setServices] = useState<PriceListItem[]>([]);
  const [codes, setCodes] = useState<{ code: string; display: string }[]>([]);
  const [note, setNote] = useState("");
  const [serviceQuery, setServiceQuery] = useState("");
  const [dxQuery, setDxQuery] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  const serviceMatches = searchPreAuthServices(facilityId, serviceQuery).filter((p) => !services.some((s) => s.id === p.id));
  const dxMatches = searchIcd10(dxQuery, 8).filter((d) => !codes.some((c) => c.code === d.code));

  function pickPatient(p: PickedPatient | null) {
    setPatient(p);
    // Check cover straight away so the user knows before filling in the rest
    setCover(p ? checkEligibility(p.id) : undefined);
    setErrors({});
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const input = { patientId: patient?.id ?? "", priceItemIds: services.map((s) => s.id), diagnosisCodes: codes.map((c) => c.code), note: note || undefined };
    const parsed = preAuthRequestSchema.safeParse(input);
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      return setErrors({ patientId: f.patientId?.[0], priceItemIds: f.priceItemIds?.[0], diagnosisCodes: f.diagnosisCodes?.[0] });
    }
    if (cover && !cover.eligible) return setErrors({ patientId: cover.messages[0] });
    try {
      requestPreAuthorisation(parsed.data, facilityId);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Request pre-authorisation</DialogTitle>
        <DialogDescription>The request goes to the patient&apos;s HMO. When they approve, the PA code is added to the claim automatically.</DialogDescription>
      </DialogHeader>

      <FormField id="patient-search" label="Patient" error={errors.patientId}>
        <PatientPicker value={patient} onChange={pickPatient} invalid={!!errors.patientId} />
      </FormField>
      {cover && (
        <p className={cover.eligible ? "rounded-lg bg-success-tint px-3 py-2 text-sm text-success-foreground" : "rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground"}>
          {cover.eligible ? `${cover.payer?.name}, ${cover.plan?.name}. ${cover.messages[0]}` : cover.messages[0]}
        </p>
      )}

      <FormField id="pa-services" label="Services" error={errors.priceItemIds}>
        <CodeSearch
          id="pa-services"
          label="Search services"
          placeholder="Scan, procedure, test or ward"
          query={serviceQuery}
          onQuery={setServiceQuery}
          options={serviceMatches.map((p) => ({ key: p.id, title: p.name, code: p.code, meta: formatNaira(p.priceKobo) }))}
          onPick={(id) => {
            const item = serviceMatches.find((p) => p.id === id);
            if (item) setServices((list) => [...list, item]);
            setErrors((e) => ({ ...e, priceItemIds: undefined }));
          }}
        />
      </FormField>
      {services.length > 0 && (
        <ul className="divide-y rounded-lg border text-sm" aria-label="Services to approve">
          {services.map((s) => (
            <li key={s.id} className="flex items-center gap-2 px-3 py-1.5">
              <span className="flex-1">{s.name}</span>
              <span className="tabular-nums">{formatNaira(s.priceKobo)}</span>
              <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Remove ${s.name}`} onClick={() => setServices((list) => list.filter((x) => x.id !== s.id))}>
                <X aria-hidden />
              </Button>
            </li>
          ))}
          <li className="flex justify-between px-3 py-1.5 font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{formatNaira(sumKobo(services.map((s) => s.priceKobo)))}</span>
          </li>
        </ul>
      )}

      <FormField id="pa-dx" label="Diagnosis (ICD-10)" error={errors.diagnosisCodes}>
        <CodeSearch
          id="pa-dx"
          label="Search ICD-10"
          placeholder="Condition name or code"
          query={dxQuery}
          onQuery={setDxQuery}
          options={dxMatches.map((d) => ({ key: d.code, title: d.display, code: d.code }))}
          onPick={(code) => {
            const d = dxMatches.find((x) => x.code === code);
            if (d) setCodes((list) => [...list, { code: d.code, display: d.display }]);
            setErrors((e) => ({ ...e, diagnosisCodes: undefined }));
          }}
        />
      </FormField>
      {codes.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Chosen diagnoses">
          {codes.map((c) => (
            <li key={c.code} className="inline-flex items-center gap-1.5 rounded-full border bg-card py-0.5 pr-1 pl-2 text-sm">
              <CodeChip>{c.code}</CodeChip> {c.display}
              <Button type="button" variant="ghost" size="icon" className="size-6" aria-label={`Remove ${c.display}`} onClick={() => setCodes((list) => list.filter((x) => x.code !== c.code))}>
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <FormField id="pa-note" label="Clinical note for the HMO" optional error={errors.form}>
        <RichTextEditor id="pa-note" rows={3} value={note} onValueChange={(v) => setNote(v)} placeholder="Why the service is needed now" />
      </FormField>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Send to HMO</Button>
      </DialogFooter>
    </form>
  );
}
