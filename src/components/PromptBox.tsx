import { ArrowUp, ImagePlus, Square, X } from "lucide-react";
import { useLayoutEffect, useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent } from "react";

export interface PromptAttachment {
  id: string;
  name: string;
  url: string;
  file: File;
}

interface PromptBoxProps {
  onSend: (message: string, attachments?: PromptAttachment[]) => void;
  disabled?: boolean;
  busy?: boolean;
  onStop?: () => void;
  placeholder?: string;
}

export function PromptBox({ onSend, disabled = false, busy = false, onStop, placeholder = "Ask AI Buddy or discuss an idea…" }: PromptBoxProps) {
  const [value, setValue] = useState("");
  const [attachments, setAttachments] = useState<PromptAttachment[]>([]);
  const [dragging, setDragging] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "0px";
    const lineHeight = Number.parseFloat(getComputedStyle(textarea).lineHeight) || 24;
    const padding = Number.parseFloat(getComputedStyle(textarea).paddingTop) + Number.parseFloat(getComputedStyle(textarea).paddingBottom);
    textarea.style.height = `${Math.min(Math.max(textarea.scrollHeight, lineHeight * 2 + padding), lineHeight * 8 + padding)}px`;
  }, [value]);

  function submit() {
    const message = value.trim();
    if ((!message && attachments.length === 0) || disabled) return;
    onSend(message, attachments);
    setValue("");
    setAttachments([]);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  function addFiles(files: FileList | File[]) {
    const room = 6 - attachments.length;
    const images = Array.from(files).filter((file) => file.type.startsWith("image/")).slice(0, room);
    setAttachments((current) => [
      ...current,
      ...images.map((file) => ({
        id: crypto.randomUUID(),
        name: file.name,
        url: URL.createObjectURL(file),
        file,
      })),
    ]);
  }

  function handleDrop(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length) addFiles(event.dataTransfer.files);
  }

  const canSend = !disabled && (value.trim().length > 0 || attachments.length > 0);

  return (
    <form
      onSubmit={handleSubmit}
      onDragEnter={(event) => {
        if (event.dataTransfer.types.includes("Files")) setDragging(true);
      }}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={handleDrop}
      className="relative rounded-[28px] bg-slate-100/95 p-2 transition-colors"
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-[20px] border border-dashed border-slate-400 bg-white/95 text-xs font-medium text-slate-600">
          <span className="flex items-center gap-2"><ImagePlus size={15} /> Drop images to attach</span>
        </div>
      )}

      {attachments.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1.5 px-1 pt-0.5">
          {attachments.map((attachment) => (
            <div key={attachment.id} className="flex h-8 items-center gap-2 rounded-full bg-white px-1.5 text-xs text-slate-700 shadow-sm ring-1 ring-slate-200">
              <img src={attachment.url} alt="" className="size-6 rounded-full object-cover" />
              <span className="max-w-24 truncate">{attachment.name}</span>
              <button
                type="button"
                aria-label={`Remove ${attachment.name}`}
                onClick={() => {
                  URL.revokeObjectURL(attachment.url);
                  setAttachments((current) => current.filter((item) => item.id !== attachment.id));
                  textareaRef.current?.focus();
                }}
                className="grid size-6 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-[20px] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05),0_8px_24px_-12px_rgba(15,23,42,0.18)]">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={(event) => {
            if (event.clipboardData.files.length) addFiles(event.clipboardData.files);
          }}
          disabled={disabled}
          rows={2}
          placeholder={placeholder}
          aria-label={placeholder}
          className="block w-full resize-none bg-transparent px-4 pb-2 pt-3 text-[15px] leading-6 text-slate-900 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
        />

        <div className="flex items-center justify-between gap-2 px-2 pb-2">
          <button
            type="button"
            disabled={disabled || attachments.length >= 6}
            onClick={() => pickerRef.current?.click()}
            aria-label="Attach images"
            title="Attach images"
            className="grid size-9 place-items-center rounded-[14px] text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-40"
          >
            <ImagePlus size={18} />
          </button>

          <button
            type="button"
            aria-label={busy ? "Stop" : "Send"}
            disabled={busy ? false : !canSend}
            onClick={busy ? onStop : submit}
            className={`grid size-9 shrink-0 place-items-center rounded-[14px] transition-all active:scale-95 ${busy || canSend ? "bg-slate-900 text-white hover:bg-slate-800" : "cursor-not-allowed bg-slate-100 text-slate-300"}`}
          >
            {busy ? <Square size={13} fill="currentColor" /> : <ArrowUp size={17} />}
          </button>
        </div>
      </div>

      <input
        ref={pickerRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => {
          if (event.target.files) addFiles(event.target.files);
          event.target.value = "";
          textareaRef.current?.focus();
        }}
      />
    </form>
  );
}
