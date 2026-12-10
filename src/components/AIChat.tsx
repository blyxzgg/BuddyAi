import { Bot, CircleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PromptBox } from "./PromptBox";
import { getSupabaseClient, type ChatRole } from "../lib/supabase";
import { getTutorReply, type TutorMessage } from "../services/ai";

interface AIChatProps {
  subject: string;
  roomId: string;
  peerId: string;
  userId: string;
  userName: string;
}

interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  sender_id: string | null;
  sender_name: string;
  created_at: string;
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "string"
    && (row.role === "user" || row.role === "assistant")
    && typeof row.content === "string"
    && (typeof row.sender_id === "string" || row.sender_id === null)
    && typeof row.sender_name === "string"
    && typeof row.created_at === "string";
}

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(current.map((message) => [message.id, message]));
  incoming.forEach((message) => byId.set(message.id, message));
  return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

export function AIChat({ subject, roomId, peerId, userId, userName }: AIChatProps) {
  const supabase = getSupabaseClient();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [generationStatus, setGenerationStatus] = useState<"idle" | "generating">("idle");
  const [roomReady, setRoomReady] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const messagesRef = useRef<ChatMessage[]>([]);
  const submittingRef = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);

  function addMessages(incoming: ChatMessage[]) {
    setMessages((current) => {
      const merged = mergeMessages(current, incoming);
      messagesRef.current = merged;
      return merged;
    });
  }

  useEffect(() => {
    messagesRef.current = messages;
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!supabase) {
      setError("Supabase is not configured. Shared AI chat is unavailable.");
      setInitializing(false);
      return;
    }
    const roomClient = supabase;

    let active = true;
    let initialized = false;
    setInitializing(true);
    setRoomReady(false);
    setError("");

    const channel = roomClient
      .channel(`ai-room:${roomId}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "ai_messages",
        filter: `room_id=eq.${roomId}`,
      }, (payload) => {
        if (isChatMessage(payload.new)) addMessages([payload.new]);
      })
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "ai_room_generations",
        filter: `room_id=eq.${roomId}`,
      }, (payload) => {
        const row = payload.new as Record<string, unknown>;
        if (row.status === "idle" || row.status === "generating") setGenerationStatus(row.status);
      })
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "ai_room_members",
        filter: `room_id=eq.${roomId}`,
      }, () => {
        void refreshMembership();
      });

    async function refreshMembership() {
      const { data, error: membershipError } = await roomClient
        .from("ai_room_members")
        .select("user_id, peer_id")
        .eq("room_id", roomId);
      if (!active) return;
      if (membershipError) {
        setError(membershipError.message);
        return;
      }
      setRoomReady((data ?? []).some((member) => member.user_id === peerId && member.peer_id === userId));
    }

    async function initializeRoom() {
      if (initialized) return;
      initialized = true;
      try {
        const { error: joinError } = await roomClient.from("ai_room_members").insert({
          room_id: roomId,
          user_id: userId,
          peer_id: peerId,
        });
        if (joinError && joinError.code !== "23505") throw new Error(joinError.message);

        const [messageResult, generationResult] = await Promise.all([
          roomClient
            .from("ai_messages")
            .select("id, role, content, sender_id, sender_name, created_at")
            .eq("room_id", roomId)
            .order("created_at", { ascending: true })
            .limit(100),
          roomClient
            .from("ai_room_generations")
            .select("status")
            .eq("room_id", roomId)
            .maybeSingle(),
        ]);
        if (!active) return;
        if (messageResult.error) throw new Error(messageResult.error.message);
        if (generationResult.error) throw new Error(generationResult.error.message);
        const history = (messageResult.data ?? []).filter(isChatMessage);
        setMessages((current) => {
          const merged = mergeMessages(current, history);
          messagesRef.current = merged;
          return merged;
        });
        setGenerationStatus(generationResult.data?.status ?? "idle");
        await refreshMembership();
      } catch (requestError) {
        if (active) setError(requestError instanceof Error ? requestError.message : "Could not load the shared AI chat.");
      } finally {
        if (active) setInitializing(false);
      }
    }

    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        void initializeRoom();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        if (active) {
          setError("Could not connect to shared AI chat. Check your Supabase Realtime setup and try again.");
          setInitializing(false);
        }
      }
    });

    return () => {
      active = false;
      void roomClient.removeChannel(channel);
    };
  }, [peerId, roomId, supabase, userId]);

  async function sendMessage(content: string) {
    if (!supabase || submittingRef.current || generationStatus === "generating" || !roomReady) return;
    if (content.length > 3000) {
      setError("Keep prompts under 3,000 characters so AI Buddy can respond.");
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setError("");

    let requestId: string | null = null;
    try {
      const { data: claim, error: claimError } = await supabase.rpc("claim_ai_generation", { p_room_id: roomId });
      if (claimError) throw new Error(claimError.message);
      if (!claim) {
        setGenerationStatus("generating");
        return;
      }
      requestId = claim;
      setGenerationStatus("generating");

      const { data: savedPrompt, error: promptError } = await supabase
        .from("ai_messages")
        .insert({
          room_id: roomId,
          sender_id: userId,
          sender_name: userName,
          role: "user",
          content,
        })
        .select("id, role, content, sender_id, sender_name, created_at")
        .single();
      if (promptError) throw new Error(promptError.message);

      const prompt: ChatMessage = savedPrompt;
      const history = mergeMessages(messagesRef.current, [prompt]);
      messagesRef.current = history;
      setMessages(history);

      const apiHistory: TutorMessage[] = history.slice(-20).map(({ role, content: message }) => ({ role, content: message }));
      const reply = await getTutorReply(subject, apiHistory);
      const { data: assistantId, error: completionError } = await supabase.rpc("complete_ai_generation", {
        p_room_id: roomId,
        p_request_id: requestId,
        p_content: reply,
      });
      if (completionError) throw new Error(completionError.message);

      const assistantMessage: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: reply,
        sender_id: null,
        sender_name: "AI Buddy",
        created_at: new Date().toISOString(),
      };
      addMessages([assistantMessage]);
      setGenerationStatus("idle");
      requestId = null;
    } catch (requestError) {
      let message = requestError instanceof Error ? requestError.message : "AI Buddy could not respond.";
      if (requestId) {
        const { error: releaseError } = await supabase.rpc("release_ai_generation", { p_room_id: roomId, p_request_id: requestId });
        if (releaseError) message += ` The shared typing status could not be cleared: ${releaseError.message}`;
        else setGenerationStatus("idle");
      }
      setError(message);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  const generating = generationStatus === "generating" || submitting;

  return (
    <aside className="flex h-[640px] min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Bot size={16} /></div>
          <div>
            <p className="text-sm font-semibold text-slate-900">AI Buddy Tutor</p>
            <p className="text-[10px] text-slate-500">
              {initializing ? "Connecting to shared chat…" : generating ? "Your room is thinking…" : roomReady ? "Shared with your study partner" : "Waiting for your partner…"}
            </p>
          </div>
        </div>
        <span className={`h-2 w-2 rounded-full ${roomReady ? "bg-emerald-500" : "bg-slate-300"}`} aria-label={roomReady ? "Partner connected" : "Waiting for partner"} />
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-5">
        {messages.length === 0 && !initializing && (
          <div className="mx-auto mt-16 max-w-[260px] text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500"><Bot size={17} /></div>
            <p className="mt-3 text-sm font-medium text-slate-800">What are you learning?</p>
            <p className="mt-1.5 text-xs leading-5 text-slate-500">Ask about {subject} or explain an idea to start a shared discussion.</p>
          </div>
        )}

        <div className="space-y-4">
          {messages.map((message) => (
            <div key={message.id} className={`fade-up flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className="max-w-[90%]">
                {message.role === "user" && (
                  <p className="mb-1.5 px-1 text-right text-[10px] font-medium text-slate-500">{message.sender_name}</p>
                )}
                <div className={`rounded-2xl px-3.5 py-2.5 text-[13px] leading-6 ${
                  message.role === "user"
                    ? "rounded-br-md border border-blue-100 bg-blue-50 text-slate-800"
                    : "rounded-bl-md border border-slate-200 bg-slate-50 text-slate-700"
                }`}>
                  {message.content}
                </div>
              </div>
            </div>
          ))}

          {generating && (
            <div className="fade-up flex justify-start" role="status" aria-live="polite">
              <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-slate-200 bg-slate-50 px-4 py-3">
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
                <span className="ml-1 text-[10px] text-slate-500">AI Buddy is replying</span>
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
          disabled={initializing || !roomReady || generating}
          placeholder={roomReady ? "Ask AI Buddy or discuss an idea…" : "Waiting for your study partner…"}
        />
      </div>
    </aside>
  );
}
