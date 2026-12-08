import { Bot, CircleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PromptBox } from "./PromptBox";
import { getTutorReply, type TutorMessage } from "../services/ai";

interface AIChatProps {
  subject: string;
  sessionKey: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

export function AIChat({ subject, sessionKey }: AIChatProps) {
  const storageKey = `ai-buddy-chat:${sessionKey}:${subject}`;
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) as ChatMessage[] : [];
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const historyRef = useRef(messages);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    historyRef.current = messages;
    sessionStorage.setItem(storageKey, JSON.stringify(messages));
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, storageKey]);

  async function sendMessage(content: string) {
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", content };
    const nextMessages = [...historyRef.current, userMessage];
    historyRef.current = nextMessages;
    setMessages(nextMessages);
    setLoading(true);
    setError("");

    const apiHistory: TutorMessage[] = nextMessages.map(({ role, content: message }) => ({ role, content: message }));
    try {
      const reply = await getTutorReply(subject, apiHistory);
      const assistantMessage: ChatMessage = { id: crypto.randomUUID(), role: "assistant", content: reply };
      const updated = [...historyRef.current, assistantMessage];
      historyRef.current = updated;
      setMessages(updated);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "AI Buddy could not respond.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <aside className="flex h-[640px] min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Bot size={16} /></div>
          <div>
            <p className="text-sm font-semibold text-slate-900">AI Buddy Tutor</p>
            <p className="text-[10px] text-emerald-600">Ready to discuss</p>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-5">
        {messages.length === 0 && (
          <div className="mx-auto mt-16 max-w-[260px] text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500"><Bot size={17} /></div>
            <p className="mt-3 text-sm font-medium text-slate-800">What are you learning?</p>
            <p className="mt-1.5 text-xs leading-5 text-slate-500">Ask about {subject} or explain an idea to start a discussion.</p>
          </div>
        )}

        <div className="space-y-4">
          {messages.map((message) => (
            <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-6 ${message.role === "user" ? "rounded-br-md bg-slate-900 text-white" : "rounded-bl-md border border-slate-200 bg-slate-50 text-slate-700"}`}>
                {message.content}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-slate-200 bg-slate-50 px-4 py-3">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" />
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-700">
            <CircleAlert size={14} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-slate-100 p-3">
        <PromptBox
          onSend={(message) => void sendMessage(message)}
          busy={loading}
          onStop={() => setLoading(false)}
          disabled={loading}
          placeholder="Ask AI Buddy or discuss an idea…"
        />
      </div>
    </aside>
  );
}
