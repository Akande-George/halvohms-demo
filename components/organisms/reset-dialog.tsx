"use client";

import { resetDemoData } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** "Reset demo data?" confirmation, opened from the account menu or the command palette. */
export function ResetDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reset demo data?</DialogTitle>
          <DialogDescription>Every change you made is undone and the demo starts again with fresh patients and queues. Your hospital name stays.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button
            onClick={() => {
              resetDemoData();
              onOpenChange(false);
            }}
          >
            Reset demo data
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
