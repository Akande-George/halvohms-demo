"use client";

import { useState, type FormEvent } from "react";
import { holdPrescription, pharmacyQuerySchema, resumePrescription, type PharmacyQueueItem } from "@/lib/data";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichText } from "@/components/ui/rich-text";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/**
 * "hold": the pharmacist puts the prescription on hold with a question for the prescriber.
 * "resume": the question is answered, so it goes back on the queue.
 */
export function QueryDialog({ item, mode, onClose }: { item: PharmacyQueueItem | null; mode: "hold" | "resume"; onClose: () => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();

  function close() {
    setText("");
    setError(undefined);
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!item) return;
    const parsed = pharmacyQuerySchema.safeParse({ text });
    if (!parsed.success) {
      setError(parsed.error.flatten().fieldErrors.text?.[0]);
      return;
    }
    try {
      if (mode === "hold") holdPrescription(item.request.id, parsed.data.text);
      else resumePrescription(item.request.id, parsed.data.text);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const drug = item ? `${item.request.genericName} ${item.request.strength}` : "";
  return (
    <Dialog open={item !== null} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{mode === "hold" ? "Query the prescriber" : "Query answered"}</DialogTitle>
            <DialogDescription>
              {mode === "hold"
                ? `${drug} for ${item?.patient.name} waits on hold until ${item?.prescriber} answers. The prescriber sees your question on their screen.`
                : `Write what ${item?.prescriber} said. ${drug} goes back on the queue.`}
            </DialogDescription>
          </DialogHeader>
          {mode === "resume" && item?.request.hold && (
            <div className="rounded-lg bg-muted px-3 py-2 text-sm">
              Your question: <RichText value={item.request.hold.reason} />
            </div>
          )}
          <FormField id="query-text" label={mode === "hold" ? "Your question" : "The answer"} error={error}>
            <RichTextEditor
              id="query-text"
              rows={3}
              value={text}
              onValueChange={(v) => setText(v)}
              placeholder={mode === "hold" ? "For example: dose looks high for a 6-year-old; please confirm" : "For example: confirmed by phone, dose is correct"}
              aria-invalid={!!error || undefined}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">{mode === "hold" ? "Put on hold" : "Back on the queue"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
