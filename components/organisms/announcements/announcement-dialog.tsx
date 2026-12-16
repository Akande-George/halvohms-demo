"use client";

import { useState, type FormEvent } from "react";
import { announceTargetsForMe, announcementSchema, postAnnouncement } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/** Write a new notice. The "who should see this" list only has the audiences you may write to. */
export function AnnouncementDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: targets = [] } = useData(() => (open ? announceTargetsForMe() : []), [open]);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [target, setTarget] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // The first audience (your own facility) is pre-selected, so most notices need one click less
  const chosen = target || (targets.length > 0 ? "0" : "");

  function close() {
    setTitle("");
    setText("");
    setTarget("");
    setUrgent(false);
    setErrors({});
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const audience = targets[Number(chosen)]?.audience;
    if (!audience) return setErrors({ audience: "Choose who should see this" });
    const parsed = announcementSchema.safeParse({ title, text, audience, urgent });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      postAnnouncement(parsed.data);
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
            <DialogTitle>New announcement</DialogTitle>
            <DialogDescription>Send a notice to the group, a facility or a department.</DialogDescription>
          </DialogHeader>
          <FormField id="an-title" label="Title" error={errors.title}>
            <Input id="an-title" value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!errors.title || undefined} />
          </FormField>
          <FormField id="an-text" label="Message" error={errors.text}>
            <RichTextEditor id="an-text" rows={4} value={text} onValueChange={(v) => setText(v)} aria-invalid={!!errors.text || undefined} />
          </FormField>
          <FormField id="an-audience" label="Who should see this" error={errors.audience}>
            <ChoiceSelect id="an-audience" value={chosen} onChange={setTarget} invalid={!!errors.audience} options={targets.map((t, i) => ({ value: String(i), label: t.label }))} />
          </FormField>
          <div className="flex items-start gap-3">
            <Switch id="an-urgent" checked={urgent} onCheckedChange={setUrgent} />
            <div className="space-y-0.5">
              <label htmlFor="an-urgent" className="text-sm font-medium">
                Mark as urgent
              </label>
              <p className="text-xs text-muted-foreground">Urgent notices show a red bar on every page, also for cleaners and porters, until each person taps Got it.</p>
            </div>
          </div>
          {errors.form && (
            <Alert variant="destructive">
              <AlertDescription>{errors.form}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Post</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
