"use client";

import { useState, type FormEvent } from "react";
import { answerPreAuthQuery, replySchema, type PreAuthRow } from "@/lib/data";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichText } from "@/components/ui/rich-text";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/** The hospital answers the HMO's question; the request goes back to the HMO. */
export function PreAuthReplyDialog({ row, onClose }: { row: PreAuthRow | null; onClose: () => void }) {
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">{row && <ReplyForm row={row} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function ReplyForm({ row, onClose }: { row: PreAuthRow; onClose: () => void }) {
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string>();
  // The HMO's latest message (lines from the hospital start with "Hospital")
  const question = (row.preAuth.responseNote ?? "").split("\n").filter((l) => l && !l.startsWith("Hospital")).at(-1)?.replace(/^HMO:\s*/, "");

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = replySchema.safeParse({ reply });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    try {
      answerPreAuthQuery(row.preAuth.id, parsed.data);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Answer {row.payerName}</DialogTitle>
        <DialogDescription>Your answer goes back to the HMO with the request for {row.patient.name}.</DialogDescription>
      </DialogHeader>
      {question && (
        <blockquote className="rounded-lg bg-info-tint px-3 py-2 text-sm text-info-foreground">
          <span className="block text-xs font-medium">The HMO asked</span>
          <RichText value={question} />
        </blockquote>
      )}
      <FormField id="pa-reply" label="Your answer" error={error}>
        <RichTextEditor id="pa-reply" rows={4} value={reply} onValueChange={(v) => setReply(v)} aria-invalid={!!error || undefined} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Send answer</Button>
      </DialogFooter>
    </form>
  );
}
