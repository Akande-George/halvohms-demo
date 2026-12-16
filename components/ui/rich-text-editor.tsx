"use client";

import { useEffect, useRef } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { Bold, Italic, List, ListOrdered, Underline } from "lucide-react";
import { cn } from "cn";
import { fromEditorHtml, toEditorHtml } from "@/lib/utils/rich-text";

type RichTextEditorProps = {
  /** Links the editor to its <Label htmlFor>. */
  id?: string;
  /** Plain text or editor HTML. */
  value: string;
  /** Gets plain text when nothing is formatted, otherwise safe HTML. "" when empty. */
  onValueChange: (value: string) => void;
  placeholder?: string;
  /** Rough height in text lines, like a textarea's rows. */
  rows?: number;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "aria-label"?: string;
  /** When set, Enter calls this (for example to send a message) and Shift+Enter starts a new line. */
  onEnter?: () => void;
};

/**
 * A text box with simple formatting: bold, italic, underline, bullet and numbered lists.
 * Use it wherever people type more than one line. Show the saved value with <RichText>.
 */
export function RichTextEditor({
  id,
  value,
  onValueChange,
  placeholder,
  rows = 3,
  disabled,
  className,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  "aria-label": ariaLabel,
  onEnter,
}: RichTextEditorProps) {
  // The last value we sent up, so we only reload the editor when the page changes the value
  const lastValue = useRef(value);
  // Keep the newest callbacks without rebuilding the editor
  const callbacks = useRef({ onValueChange, onEnter });
  useEffect(() => {
    callbacks.current = { onValueChange, onEnter };
  });

  // The matching <Label htmlFor={id}> gets this id (see the effect below) so the editor can point to it
  const labelId = id ? `${id}-label` : undefined;

  // Accessibility: the editing area is a textbox named by its <Label>, and it carries
  // aria-invalid and aria-describedby like the old textarea. These go through useEditor's
  // options because Tiptap re-applies those options on every render.
  const attributes: Record<string, string> = { role: "textbox", "aria-multiline": "true", class: "rich-text-input" };
  if (id) attributes.id = id;
  if (labelId) attributes["aria-labelledby"] = labelId;
  if (ariaLabel) attributes["aria-label"] = ariaLabel;
  if (ariaInvalid) attributes["aria-invalid"] = "true";
  if (ariaDescribedBy) attributes["aria-describedby"] = ariaDescribedBy;
  if (disabled) attributes["aria-disabled"] = "true";

  const editor = useEditor({
    // Next.js renders on the server first; the editor only starts in the browser
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        link: false,
        strike: false,
      }),
      Placeholder.configure({ placeholder: placeholder ?? "" }),
    ],
    content: toEditorHtml(value),
    editorProps: {
      attributes,
      handleKeyDown: (_view, event) => {
        const send = callbacks.current.onEnter;
        if (send && event.key === "Enter" && !event.shiftKey && !event.isComposing) {
          send();
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: e }) => {
      const next = fromEditorHtml(e.getHTML());
      lastValue.current = next;
      callbacks.current.onValueChange(next);
    },
  });

  // The page changed the value itself (cleared after send, a template, dictation): reload it
  useEffect(() => {
    if (!editor || value === lastValue.current) return;
    lastValue.current = value;
    editor.commands.setContent(toEditorHtml(value), { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);

  // Find the <Label htmlFor={id}>, give it an id we can point to, and make clicking it
  // focus the editor (a label only focuses real form fields by itself)
  useEffect(() => {
    if (!editor || !id) return;
    const label = document.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(id)}"]`);
    if (!label) return;
    if (!label.id) label.id = `${id}-label`;
    const focus = () => editor.commands.focus();
    label.addEventListener("click", focus);
    return () => label.removeEventListener("click", focus);
  }, [editor, id]);

  // About 1.5rem a line plus padding, like the old textareas
  const minHeight = `calc(${Math.max(rows, 1) * 1.5}rem + 1rem)`;

  return (
    <div
      data-slot="rich-text-editor"
      data-invalid={ariaInvalid || undefined}
      className={cn(
        "w-full min-w-0 rounded-lg border border-input bg-card text-base transition-colors md:text-sm dark:bg-input/30",
        "focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
        "data-[invalid]:border-destructive data-[invalid]:ring-3 data-[invalid]:ring-destructive/20",
        disabled && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      <Toolbar editor={editor} disabled={disabled} />
      {editor ? (
        <EditorContent editor={editor} className="rich-text-editor px-3 py-2" style={{ ["--rte-min-height" as string]: minHeight }} />
      ) : (
        // Shown for a moment while the editor starts in the browser
        <div className="px-3 py-2 text-muted-foreground" style={{ minHeight }} aria-hidden>
          {placeholder}
        </div>
      )}
    </div>
  );
}

const TOOLS = [
  { name: "bold", label: "Bold", icon: Bold, run: (e: Editor) => e.chain().focus().toggleBold().run() },
  { name: "italic", label: "Italic", icon: Italic, run: (e: Editor) => e.chain().focus().toggleItalic().run() },
  { name: "underline", label: "Underline", icon: Underline, run: (e: Editor) => e.chain().focus().toggleUnderline().run() },
  { name: "bulletList", label: "Bullet list", icon: List, run: (e: Editor) => e.chain().focus().toggleBulletList().run() },
  { name: "orderedList", label: "Numbered list", icon: ListOrdered, run: (e: Editor) => e.chain().focus().toggleOrderedList().run() },
] as const;

/** The small row of formatting buttons above the text. */
function Toolbar({ editor, disabled }: { editor: Editor | null; disabled?: boolean }) {
  // Re-render only when the active formatting changes
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => Object.fromEntries(TOOLS.map((t) => [t.name, e?.isActive(t.name) ?? false])),
  });

  return (
    <div role="toolbar" aria-label="Text formatting" className="flex flex-wrap gap-0.5 border-b border-input px-1.5 py-1">
      {TOOLS.map((tool) => {
        const Icon = tool.icon;
        const on = !!active?.[tool.name];
        return (
          <button
            key={tool.name}
            type="button"
            title={tool.label}
            aria-label={tool.label}
            aria-pressed={on}
            disabled={!editor || disabled}
            // Keep the cursor in the text when a button is pressed
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor && tool.run(editor)}
            className={cn(
              "inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50 md:size-7",
              on && "bg-muted text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
