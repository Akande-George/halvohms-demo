"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { chatColleagues, startDirectChat } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { EmptyState } from "@/components/molecules/empty-state";
import { SearchField } from "@/components/molecules/search-field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Pick a colleague to message. Starting a chat with someone you already talk to just opens it. */
export function NewChatDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const { data: people } = useData(() => (open ? chatColleagues(search) : []), [open, search]);

  function close() {
    setSearch("");
    setError("");
    onClose();
  }

  function pick(id: string) {
    try {
      const chat = startDirectChat(id);
      close();
      router.push(`/messages?chat=${encodeURIComponent(chat.id)}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New chat</DialogTitle>
          <DialogDescription>Message a colleague at your facility.</DialogDescription>
        </DialogHeader>
        <SearchField label="Search colleagues" placeholder="Search by name or role" value={search} onChange={setSearch} />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {!people ? null : people.length === 0 ? (
          <EmptyState title="No colleagues found">Try a different name.</EmptyState>
        ) : (
          <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border">
            {people.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => pick(p.id)} className="flex w-full flex-col px-3 py-2.5 text-left outline-none hover:bg-muted focus-visible:bg-muted">
                  <span className="text-sm font-medium">{p.name}</span>
                  <span className="text-xs text-muted-foreground">{p.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
