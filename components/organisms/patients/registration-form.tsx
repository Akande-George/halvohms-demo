"use client";

import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useDeferredValue, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { findDuplicatePatients, registerPatient, registerPatientSchema, registrationFacilities, type RegisterPatientInput } from "@/lib/data";
import { NIGERIAN_STATES } from "@/lib/codes/nigeria";
import { useData, useSession } from "@/lib/hooks/use-data";
import { richTextLength, richTextToPlain } from "@/lib/utils/rich-text";
import { CheckRow } from "@/components/molecules/check-row";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { FormSection } from "@/components/molecules/form-section";
import { PageHeader } from "@/components/molecules/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { DuplicateWarning } from "./duplicate-warning";

// Everything the form holds, as the user typed it
const EMPTY = {
  given: "", middle: "", family: "", gender: "", birthDate: "", phone: "", email: "", nin: "",
  addressLine: "", city: "", lga: "", state: "", maritalStatus: "", occupation: "", bloodGroup: "", genotype: "",
  nextOfKinName: "", nextOfKinRelationship: "", nextOfKinPhone: "",
  consentTreatment: false, consentShareWithHmo: false, consentShareAcrossFacilities: true, consentSmsReminders: true,
  consentMethod: "written" as "written" | "verbal" | "digital",
};
type FormState = typeof EMPTY;
type Errors = Partial<Record<keyof FormState | "duplicate" | "facility" | "form", string>>;

const list = (values: readonly string[]) => values.map((v) => ({ value: v, label: v }));
const SEXES = [{ value: "female", label: "Female" }, { value: "male", label: "Male" }, { value: "other", label: "Other" }, { value: "unknown", label: "Not recorded" }];
const MARITAL = [{ value: "single", label: "Single" }, { value: "married", label: "Married" }, { value: "divorced", label: "Divorced" }, { value: "widowed", label: "Widowed" }];

/** Empty optional fields become "not given" so the zod rules treat them as missing. */
function toInput(f: FormState): RegisterPatientInput {
  const opt = (v: string) => (v.trim() === "" ? undefined : v);
  return {
    ...f,
    gender: (f.gender || "unknown") as RegisterPatientInput["gender"],
    middle: opt(f.middle),
    lga: opt(f.lga),
    occupation: opt(f.occupation),
    maritalStatus: (opt(f.maritalStatus) as RegisterPatientInput["maritalStatus"]) ?? "unknown",
    bloodGroup: opt(f.bloodGroup) as RegisterPatientInput["bloodGroup"],
    genotype: opt(f.genotype) as RegisterPatientInput["genotype"],
    nextOfKinName: opt(f.nextOfKinName),
    nextOfKinRelationship: opt(f.nextOfKinRelationship),
    consentTreatment: f.consentTreatment as true,
  };
}

/** New patient registration with the live master patient index duplicate check. */
export function RegistrationForm() {
  const router = useRouter();
  const { session } = useSession();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const confirm = useConfirm();
  const [reason, setReason] = useState("");
  const scope = session?.activeFacility ?? "all";
  const [chosenFacility, setChosenFacility] = useState("");
  const facilityId = scope !== "all" ? scope : chosenFacility || null;
  const { data: facilities = [] } = useData(() => registrationFacilities(), []);

  // The duplicate check runs as the user types name, date of birth and phone
  const who = useDeferredValue({ given: form.given.trim(), family: form.family.trim(), birthDate: form.birthDate, phone: form.phone });
  const { data: duplicates = [] } = useData(
    () => (who.given.length >= 2 && who.family.length >= 2 ? findDuplicatePatients({ ...who, birthDate: who.birthDate || undefined, phone: who.phone || undefined }) : []),
    [who.given, who.family, who.birthDate, who.phone],
  );

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined, form: undefined }));
  }

  // Props shared by every text field: value, change handler, error wiring
  function text(key: keyof FormState) {
    return {
      id: key,
      name: key,
      value: form[key] as string,
      onChange: (e: { target: { value: string } }) => set(key, e.target.value as never),
      "aria-invalid": Boolean(errors[key]) || undefined,
      "aria-describedby": errors[key] ? `${key}-error` : undefined,
    };
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const input = { ...toInput(form), duplicateOverrideReason: duplicates.length > 0 ? reason.trim() || undefined : undefined };
    const result = registerPatientSchema.safeParse(input);
    const next: Errors = {};
    if (!result.success) {
      for (const [key, messages] of Object.entries(result.error.flatten().fieldErrors)) next[key as keyof FormState] = (messages as string[])[0];
    }
    if (!facilityId) next.facility = "Choose the facility the patient is registering at";
    // The reason box is a rich text editor: count only the words people can see
    if (duplicates.length > 0 && richTextLength(reason) < 10) next.duplicate = "Give a reason (at least 10 characters), or open the existing record instead";
    setErrors(next);
    if (Object.keys(next).length > 0) {
      // Take the user to the first problem, in the order the fields appear
      const order = ["facility", ...Object.keys(EMPTY), "duplicate"];
      const first = order.find((key) => key in next);
      const target = first === "duplicate" ? "duplicate-reason" : first;
      if (target) document.getElementById(target)?.focus();
      return;
    }
    const ok = await confirm({
      title: "Register this patient?",
      description: "A group ID and an MRN are created. Check the name, date of birth and phone: records are never deleted, only merged.",
      confirmLabel: "Register",
      kind: "permanent",
      details: <SummaryList rows={[["Name", [form.given, form.middle, form.family].filter(Boolean).join(" ")], ["Sex", form.gender], ["Date of birth", form.birthDate], ["Phone", form.phone], ["Possible duplicate", duplicates.length ? `Yes: ${richTextToPlain(reason)}` : ""]]} />,
    });
    if (!ok) return;
    try {
      const patient = registerPatient(input, facilityId!);
      router.push(`/patients/${patient.id}`);
    } catch (error) {
      setErrors({ form: (error as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Register a new patient" description="Gives the patient a group MPI id and a medical record number (MRN) here, records their consent, and adds the registration fee to an invoice." />

      {scope === "all" && (
        <FormSection title="Where are they registering?">
          <FormField id="facility" label="Facility" error={errors.facility}>
            <ChoiceSelect id="facility" value={chosenFacility} onChange={setChosenFacility} options={facilities.map((f) => ({ value: f.id, label: f.name }))} invalid={Boolean(errors.facility)} />
          </FormField>
        </FormSection>
      )}

      <FormSection title="Personal details" description="As written on their ID card or NIN slip.">
        <FormField id="given" label="First name" error={errors.given}>
          <Input {...text("given")} autoComplete="off" />
        </FormField>
        <FormField id="family" label="Surname" error={errors.family}>
          <Input {...text("family")} autoComplete="off" />
        </FormField>
        <FormField id="middle" label="Middle name" optional error={errors.middle}>
          <Input {...text("middle")} autoComplete="off" />
        </FormField>
        <FormField id="birthDate" label="Date of birth" error={errors.birthDate}>
          <Input {...text("birthDate")} type="date" max={new Date().toISOString().slice(0, 10)} />
        </FormField>
        <FormField id="gender" label="Sex" error={errors.gender}>
          <ChoiceSelect id="gender" value={form.gender} onChange={(v) => set("gender", v)} options={SEXES} />
        </FormField>
        <FormField id="maritalStatus" label="Marital status" optional>
          <ChoiceSelect id="maritalStatus" value={form.maritalStatus} onChange={(v) => set("maritalStatus", v)} options={MARITAL} />
        </FormField>
        <FormField id="nin" label="NIN" optional error={errors.nin} hint="National Identification Number, 11 digits">
          <Input {...text("nin")} inputMode="numeric" maxLength={11} />
        </FormField>
        <FormField id="occupation" label="Occupation" optional>
          <Input {...text("occupation")} />
        </FormField>
      </FormSection>

      <DuplicateWarning matches={duplicates} facilityId={facilityId} reason={reason} onReasonChange={setReason} reasonError={errors.duplicate} />

      <FormSection title="Contact and address">
        <FormField id="phone" label="Mobile number" error={errors.phone} hint="For example 0803 123 4567">
          <Input {...text("phone")} type="tel" inputMode="tel" autoComplete="off" />
        </FormField>
        <FormField id="email" label="Email" optional error={errors.email}>
          <Input {...text("email")} type="email" autoComplete="off" />
        </FormField>
        <FormField id="addressLine" label="Street address" error={errors.addressLine} className="sm:col-span-2">
          <Input {...text("addressLine")} placeholder="House number and street" />
        </FormField>
        <FormField id="city" label="Town or city" error={errors.city}>
          <Input {...text("city")} />
        </FormField>
        <FormField id="lga" label="Local government area" optional>
          <Input {...text("lga")} />
        </FormField>
        <FormField id="state" label="State" error={errors.state}>
          <ChoiceSelect id="state" value={form.state} onChange={(v) => set("state", v)} options={list(NIGERIAN_STATES)} invalid={Boolean(errors.state)} />
        </FormField>
      </FormSection>

      <FormSection title="Next of kin" description="Who to call in an emergency.">
        <FormField id="nextOfKinName" label="Full name" optional>
          <Input {...text("nextOfKinName")} />
        </FormField>
        <FormField id="nextOfKinRelationship" label="Relationship" optional>
          <Input {...text("nextOfKinRelationship")} placeholder="For example Husband, Mother" />
        </FormField>
        <FormField id="nextOfKinPhone" label="Phone" optional error={errors.nextOfKinPhone}>
          <Input {...text("nextOfKinPhone")} type="tel" inputMode="tel" />
        </FormField>
      </FormSection>

      <FormSection title="Health details" description="Can be filled in later by a nurse.">
        <FormField id="bloodGroup" label="Blood group" optional>
          <ChoiceSelect id="bloodGroup" value={form.bloodGroup} onChange={(v) => set("bloodGroup", v)} options={list(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"])} />
        </FormField>
        <FormField id="genotype" label="Genotype" optional>
          <ChoiceSelect id="genotype" value={form.genotype} onChange={(v) => set("genotype", v)} options={list(["AA", "AS", "AC", "SS", "SC"])} />
        </FormField>
      </FormSection>

      <FormSection title="Consent" description="Nigeria Data Protection Act 2023: record what the patient agrees to. They can change this later.">
        <div className="space-y-2 sm:col-span-2">
          <CheckRow id="consentTreatment" checked={form.consentTreatment} onChange={(v) => set("consentTreatment", v)} label="Treatment and care (required)" description="We may record and use their health information to treat them." />
          {errors.consentTreatment && <p className="text-xs font-medium text-destructive-foreground">{errors.consentTreatment}</p>}
          <CheckRow id="consentShareAcrossFacilities" checked={form.consentShareAcrossFacilities} onChange={(v) => set("consentShareAcrossFacilities", v)} label="Share records between our facilities" description="So doctors at our other branches can see their history." />
          <CheckRow id="consentShareWithHmo" checked={form.consentShareWithHmo} onChange={(v) => set("consentShareWithHmo", v)} label="Share bills and diagnoses with their HMO or NHIA" description="Needed for insurance claims." />
          <CheckRow id="consentSmsReminders" checked={form.consentSmsReminders} onChange={(v) => set("consentSmsReminders", v)} label="Appointment and medicine reminders by SMS" />
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-sm font-medium">How was consent given?</legend>
          <RadioGroup value={form.consentMethod} onValueChange={(v) => set("consentMethod", v as FormState["consentMethod"])} className="flex flex-wrap gap-4">
            {(["written", "verbal", "digital"] as const).map((m) => (
              <div key={m} className="flex items-center gap-2">
                <RadioGroupItem id={`method-${m}`} value={m} />
                <Label htmlFor={`method-${m}`} className="font-normal">
                  {m === "digital" ? "Signed on a tablet" : m === "written" ? "Signed form" : "Verbal, witnessed"}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </fieldset>
      </FormSection>

      {errors.form && (
        <Alert variant="destructive" className="border-destructive/25 bg-destructive-tint">
          <AlertDescription>{errors.form}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pb-6">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck aria-hidden className="size-3.5 text-success-foreground" /> This registration is recorded in the audit log.
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => router.push("/patients")}>
            Cancel
          </Button>
          <Button type="submit" size="lg">
            Register patient
          </Button>
        </div>
      </div>
    </form>
  );
}
