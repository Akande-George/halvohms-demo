"use client";

import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { Upload } from "lucide-react";
import { DOCUMENT_KIND_LABEL, MAX_UPLOAD_BYTES, UPLOAD_TYPES, uploadDocument, type PatientChart } from "@/lib/data";
import type { DocumentAttachment, DocumentKind } from "@/lib/types";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const KINDS: DocumentKind[] = ["scan", "external-result", "referral-letter", "consent-form", "other"];

function readFile(file: File): Promise<DocumentAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ fileName: file.name, contentType: file.type, sizeBytes: file.size, dataUrl: String(reader.result) });
    reader.onerror = () => reject(new Error("The file could not be read. Try again."));
    reader.readAsDataURL(file);
  });
}

/** Attach a scan, photo or PDF to the patient's record. */
export function UploadDocumentDialog({ chart, open, onClose, clinical }: { chart: PatientChart; open: boolean; onClose: () => void; clinical: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<DocumentKind>("scan");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  // Front desk files paperwork only; clinical letters and results are for clinicians
  const kinds = clinical ? KINDS : KINDS.filter((k) => k === "scan" || k === "consent-form" || k === "other");

  async function reset() {
    setFile(null);
    setTitle("");
    setKind("scan");
    setNote("");
    setError(undefined);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return setError("Choose a file to upload.");
    setBusy(true);
    const ok = await confirm({
        title: "File this document?",
        description: "It is saved to the patient’s record. It cannot be deleted later, only marked as filed in error.",
        confirmLabel: "File document",
        kind: "permanent",
        details: <SummaryList rows={[["File", file.name], ["Title", title], ["Kind", kind]]} />,
      });
    if (!ok) return;
    try {
      uploadDocument(chart.patient.id, { title, kind, note, file: await readFile(file) });
      reset();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          reset();
          onClose();
        }
      }}
    >
      <DialogContent className="rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Upload a document</DialogTitle>
          <DialogDescription>
            PDF or image, up to {Math.round(MAX_UPLOAD_BYTES / 1024)} KB. The demo keeps it in this browser only.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FormField id="doc-file" label="File" error={!file && error ? error : undefined}>
            <Input
              id="doc-file"
              type="file"
              accept={Object.keys(UPLOAD_TYPES).join(",")}
              className="h-auto py-2"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                setError(undefined);
                if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
              }}
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="doc-title" label="Title">
              <Input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ultrasound report from Lifeline" />
            </FormField>
            <FormField id="doc-kind" label="Type">
              <ChoiceSelect id="doc-kind" value={kind} onChange={(v) => setKind(v as DocumentKind)} options={kinds.map((k) => ({ value: k, label: DOCUMENT_KIND_LABEL[k] }))} />
            </FormField>
          </div>
          <FormField id="doc-note" label="Note" optional>
            <RichTextEditor id="doc-note" rows={2} value={note} onValueChange={(v) => setNote(v)} placeholder="Where it came from, or what it shows" />
          </FormField>
          {error && file && (
            <p role="alert" className="text-sm text-destructive-foreground">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              <Upload aria-hidden /> Upload
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
