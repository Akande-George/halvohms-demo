"use client";

import { EXTERNAL_HOSPITALS, findExternalHospital } from "@/lib/codes/external-hospitals";
import type { ExternalReferralInput } from "@/lib/data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Input } from "@/components/ui/input";

/** "Other" in the hospital list: type the hospital in by hand. */
export const OTHER_HOSPITAL = "other";

export const EMPTY_EXTERNAL: ExternalReferralInput = { directoryId: "", name: "", city: "", state: "", address: "", phone: "", email: "", method: "print" };

const HOSPITAL_OPTIONS = [...EXTERNAL_HOSPITALS.map((h) => ({ value: h.id, label: `${h.name}, ${h.city}` })), { value: OTHER_HOSPITAL, label: "Another hospital (type it in)" }];

const METHODS = [
  { value: "print", label: "Print it for the patient to carry" },
  { value: "email", label: "Email it to the hospital" },
];

/**
 * Where to send a patient outside the group: pick a known hospital or type
 * one in, add contact details if known, and choose how the letter goes.
 */
export function ExternalHospitalFields({
  value,
  onChange,
  errors,
}: {
  value: ExternalReferralInput;
  onChange: (next: ExternalReferralInput) => void;
  errors: Partial<Record<keyof ExternalReferralInput, string>>;
}) {
  const picked = value.directoryId ?? "";
  const typing = picked === OTHER_HOSPITAL;
  const set = (patch: Partial<ExternalReferralInput>) => onChange({ ...value, ...patch });

  return (
    <div className="space-y-3 rounded-xl border border-dashed p-3">
      <FormField id="ext-hospital" label="Hospital" error={!typing ? errors.name : undefined}>
        <ChoiceSelect
          id="ext-hospital"
          value={picked}
          invalid={!typing && !!errors.name}
          options={HOSPITAL_OPTIONS}
          onChange={(id) => {
            const known = findExternalHospital(id);
            // Picking a known hospital fills its name and place; "Other" clears them to type in
            set(known ? { directoryId: id, name: known.name, city: known.city, state: known.state } : { directoryId: OTHER_HOSPITAL, name: "", city: "", state: "" });
          }}
        />
      </FormField>

      {typing && (
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField id="ext-name" label="Hospital name" error={errors.name} className="sm:col-span-2">
            <Input id="ext-name" value={value.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={!!errors.name || undefined} placeholder="For example, Kwara State General Hospital" />
          </FormField>
          <FormField id="ext-city" label="Town or city" error={errors.city}>
            <Input id="ext-city" value={value.city} onChange={(e) => set({ city: e.target.value })} aria-invalid={!!errors.city || undefined} />
          </FormField>
          <FormField id="ext-state" label="State" optional>
            <Input id="ext-state" value={value.state ?? ""} onChange={(e) => set({ state: e.target.value })} />
          </FormField>
        </div>
      )}

      {picked && (
        <>
          <FormField id="ext-address" label="Department or address" optional hint="For example, the clinic the patient should go to">
            <Input id="ext-address" value={value.address ?? ""} onChange={(e) => set({ address: e.target.value })} />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="ext-phone" label="Phone" optional error={errors.phone}>
              <Input id="ext-phone" inputMode="tel" value={value.phone ?? ""} onChange={(e) => set({ phone: e.target.value })} aria-invalid={!!errors.phone || undefined} />
            </FormField>
            <FormField id="ext-email" label="Email" optional={value.method !== "email"} error={errors.email}>
              <Input id="ext-email" type="email" value={value.email ?? ""} onChange={(e) => set({ email: e.target.value })} aria-invalid={!!errors.email || undefined} />
            </FormField>
          </div>
          <FormField id="ext-method" label="How to send the letter" hint={value.method === "email" ? "Demo: no email actually leaves this browser. The referral records where it was sent." : "You can print the letter as soon as the referral is saved."}>
            <ChoiceSelect id="ext-method" value={value.method} onChange={(v) => set({ method: v as "print" | "email" })} options={METHODS} />
          </FormField>
        </>
      )}
    </div>
  );
}
