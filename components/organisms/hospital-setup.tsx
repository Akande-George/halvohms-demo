"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, CornerDownRight } from "lucide-react";
import {
  DEFAULT_HOSPITAL,
  demoVisitorSchema,
  getDemoVisitor,
  getHospitalProfile,
  hospitalProfileSchema,
  isDemoSetUp,
  previewFacilityNames,
  saveDemoVisitor,
  setUpDemo,
  suggestHospitalCode,
} from "@/lib/data";
import { CodeChip } from "@/components/atoms/code-chip";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * "Which hospital is this demo for?" The name the visitor types becomes the
 * name of the group, its three facilities, and the prefix of every code.
 */
export function HospitalSetup({ redirectTo }: { redirectTo?: string }) {
  const router = useRouter();
  // When changing an existing setup, start from the current name
  const [current] = useState(() => (isDemoSetUp() ? getHospitalProfile() : null));
  const [name, setName] = useState(current?.name ?? "");
  const [code, setCode] = useState(current?.code ?? "");
  const [codeTouched, setCodeTouched] = useState(Boolean(current));
  // Ask for an email (any provider) once per browser, so the sales team can follow up
  const [knownVisitor] = useState(() => getDemoVisitor());
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<{ name?: string; code?: string; email?: string }>({});

  // Until the visitor edits the code, keep suggesting one from the name
  const shownCode = codeTouched ? code : name.trim() ? suggestHospitalCode(name) : "";
  const preview = previewFacilityNames({ name: name.trim() || DEFAULT_HOSPITAL.name, code: shownCode || DEFAULT_HOSPITAL.code });
  const previewCode = shownCode || DEFAULT_HOSPITAL.code;

  /** Check the email (when we still need one) and save the visitor. False if it is not valid. */
  function saveVisitor(facilityName: string): boolean {
    if (knownVisitor) return true;
    const result = demoVisitorSchema.safeParse({ email, facilityName });
    if (!result.success) {
      setErrors((x) => ({ ...x, email: result.error.flatten().fieldErrors.email?.[0] }));
      return false;
    }
    saveDemoVisitor(result.data);
    return true;
  }

  function finish(profile: { name: string; code: string }) {
    setUpDemo(profile);
    if (redirectTo) router.push(redirectTo);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = hospitalProfileSchema.safeParse({ name, code: shownCode });
    const emailOk = knownVisitor || demoVisitorSchema.shape.email.safeParse(email).success;
    if (!result.success) {
      const issues = result.error.flatten().fieldErrors;
      setErrors({ name: issues.name?.[0], code: issues.code?.[0] });
      if (!emailOk) saveVisitor(name); // also show the email error
      return;
    }
    if (!saveVisitor(result.data.name)) return;
    finish(result.data);
  }

  return (
    <div className="rise">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">{current ? "Change the hospital name" : "Which hospital is this demo for?"}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          We will set up Halvo HMS with your hospital&apos;s name: a main hospital, a branch and a clinic, filled with made-up patients and staff.
        </p>
      </div>

      <Card className="shadow-soft mt-8 gap-0 p-0 ring-border">
        <form onSubmit={submit} noValidate className="space-y-5 p-6">
          <div className="space-y-2">
            <Label htmlFor="hospital-name">Hospital or facility name</Label>
            <Input
              id="hospital-name"
              name="hospitalName"
              autoFocus
              autoComplete="organization"
              placeholder="For example, Lagoon Hospitals"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((x) => ({ ...x, name: undefined }));
              }}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "hospital-name-error" : undefined}
              className="h-11 rounded-xl text-base"
            />
            {errors.name && (
              <p id="hospital-name-error" className="text-sm text-destructive-foreground">
                {errors.name}
              </p>
            )}
          </div>

          {!knownVisitor && (
            <div className="space-y-2">
              <Label htmlFor="visitor-email">Your email</Label>
              <Input
                id="visitor-email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="For example, ade.bello@gmail.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrors((x) => ({ ...x, email: undefined }));
                }}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "visitor-email-error visitor-email-help" : "visitor-email-help"}
                className="h-11 rounded-xl text-base"
              />
              {errors.email && (
                <p id="visitor-email-error" className="text-sm text-destructive-foreground">
                  {errors.email}
                </p>
              )}
              <p id="visitor-email-help" className="text-xs text-muted-foreground">
                Any email works, including Gmail or Yahoo. We only use it to follow up about Halvo HMS and never share it.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="hospital-code">Short code</Label>
            <div className="flex items-center gap-3">
              <Input
                id="hospital-code"
                name="hospitalCode"
                maxLength={4}
                placeholder={DEFAULT_HOSPITAL.code}
                value={shownCode}
                onChange={(e) => {
                  setCodeTouched(true);
                  setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""));
                  setErrors((x) => ({ ...x, code: undefined }));
                }}
                aria-invalid={Boolean(errors.code)}
                aria-describedby="hospital-code-help"
                className="h-11 w-28 rounded-xl font-mono text-base tracking-widest uppercase"
              />
              <p id="hospital-code-help" className="text-xs text-muted-foreground">
                Used in facility codes and patient numbers, like <CodeChip>{previewCode}-ILR</CodeChip> and <CodeChip>{previewCode}-0100003</CodeChip>
              </p>
            </div>
            {errors.code && <p className="text-sm text-destructive-foreground">{errors.code}</p>}
          </div>

          {/* Live preview of the facilities the demo will create */}
          <div className="rounded-xl border border-dashed bg-muted/50 p-4">
            <p className="mb-2 text-xs font-medium text-muted-foreground">Your demo group</p>
            <ul className="space-y-1.5 text-sm">
              <li className="flex items-center gap-2 font-medium text-foreground">
                <Building2 aria-hidden className="size-4 text-primary" /> {preview.main}
                <span className="text-xs font-normal text-muted-foreground">main hospital</span>
              </li>
              <li className="flex items-center gap-2 pl-4 text-foreground">
                <CornerDownRight aria-hidden className="size-4 text-faint-foreground" /> {preview.branch}
                <span className="text-xs text-muted-foreground">branch</span>
              </li>
              <li className="flex items-center gap-2 pl-4 text-foreground">
                <CornerDownRight aria-hidden className="size-4 text-faint-foreground" /> {preview.clinic}
                <span className="text-xs text-muted-foreground">clinic</span>
              </li>
            </ul>
          </div>

          <Button type="submit" size="lg" className="w-full rounded-xl">
            {current ? "Save and rebuild the demo" : "Create my demo"} <ArrowRight aria-hidden />
          </Button>
          {current && <p className="text-center text-xs text-muted-foreground">Saving rebuilds the demo data, so earlier changes are undone.</p>}
        </form>
      </Card>

      {!current && (
        <p className="mt-5 text-center text-sm text-muted-foreground">
          Just looking?{" "}
          <button
            type="button"
            onClick={() => {
              // Still ask for the email; use their typed name if there is one
              if (saveVisitor(name.trim() || "Not given")) finish(DEFAULT_HOSPITAL);
            }} className="font-medium text-primary underline-offset-4 hover:underline">
            Use {DEFAULT_HOSPITAL.name}
          </button>
        </p>
      )}
    </div>
  );
}
