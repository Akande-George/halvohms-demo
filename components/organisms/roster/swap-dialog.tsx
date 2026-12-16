"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { TriangleAlert } from "lucide-react";
import { requestSwap, SHIFT_HOURS, swapChatId, swapColleagues, swapRequestSchema, type MyShift } from "@/lib/data";
import { formatDate } from "@/lib/utils/time";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/** Ask a colleague (same role, same facility) to take one of your shifts. */
export function SwapDialog({ mine, onClose }: { mine: MyShift | null; onClose: () => void }) {
  return (
    <Dialog open={!!mine} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">{mine && <SwapForm mine={mine} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function SwapForm({ mine, onClose }: { mine: MyShift; onClose: () => void }) {
  const shift = mine.shift;
  // People on leave or without a valid licence that day cannot take it
  const all = useMemo(() => swapColleagues(shift.id), [shift.id]);
  const available = all.filter((c) => !c.conflicts.some((x) => x.severity === "block"));
  const [toPractitionerId, setTo] = useState("");
  const [reason, setReason] = useState("");
  // Set once the request is sent: the dialog then offers a link to the chat
  const [sent, setSent] = useState<{ chatId?: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const warnings = available.find((c) => c.id === toPractitionerId)?.conflicts ?? [];

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = swapRequestSchema.safeParse({ shiftId: shift.id, toPractitionerId, reason });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      const swap = requestSwap(parsed.data);
      setSent({ chatId: swapChatId(swap.id) });
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  if (sent) {
    return (
      <div className="space-y-4">
        <DialogHeader>
          <DialogTitle>Request sent</DialogTitle>
          <DialogDescription>Your colleague can accept or decline it. The roster manager approves after that.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          {sent.chatId && (
            <Button asChild variant="outline">
              <Link href={`/messages?chat=${encodeURIComponent(sent.chatId)}`}>Open chat</Link>
            </Button>
          )}
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Ask for a swap</DialogTitle>
        <DialogDescription>
          {SHIFT_HOURS[shift.shiftType].label} shift, {formatDate(shift.date)}, {mine.departmentName}. Your colleague accepts first, then the roster manager approves.
        </DialogDescription>
      </DialogHeader>
      <FormField
        id="sw-to"
        label="Colleague"
        error={errors.toPractitionerId}
        hint={all.length > available.length ? `${all.length - available.length} colleague${all.length - available.length === 1 ? " is" : "s are"} on leave or not available that day.` : undefined}
      >
        <ChoiceSelect id="sw-to" value={toPractitionerId} onChange={setTo} placeholder={available.length ? "Choose a colleague" : "Nobody is available"} options={available.map((c) => ({ value: c.id, label: c.name }))} />
      </FormField>
      {warnings.length > 0 && (
        <div className="space-y-1 rounded-lg bg-warning-tint p-3 text-sm text-warning-foreground">
          {warnings.map((c, i) => (
            <p key={i} className="flex items-start gap-2">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> {c.message}
            </p>
          ))}
          <p className="text-xs">You can still ask; the roster manager will see this.</p>
        </div>
      )}
      <FormField id="sw-reason" label="Reason" error={errors.reason}>
        <RichTextEditor id="sw-reason" rows={2} value={reason} onValueChange={(v) => setReason(v)} placeholder="For example: my son's graduation in Ilorin" aria-invalid={!!errors.reason || undefined} />
      </FormField>
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={available.length === 0}>
          Send request
        </Button>
      </DialogFooter>
    </form>
  );
}
