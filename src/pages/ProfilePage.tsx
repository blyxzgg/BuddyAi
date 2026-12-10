import { ArrowLeft, BookOpen, CalendarDays, Check, LogOut, Mail, MessageSquare, Pencil, Save, X } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { useEffect, useState, type FormEvent } from "react";
import { ThemeToggle } from "../components/ThemeToggle";
import { getSupabaseClient } from "../lib/supabase";

interface ProfilePageProps {
  user: User;
  name: string;
  subject?: string;
  accountError?: string;
  onBack: () => void;
  onSaveName: (name: string) => Promise<void>;
  onSignOut: () => void;
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "S";
}

export function ProfilePage({ user, name, subject, accountError, onBack, onSaveName, onSignOut }: ProfilePageProps) {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(name);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState("");
  const [messageCount, setMessageCount] = useState<number | null>(null);
  const [statsError, setStatsError] = useState("");

  useEffect(() => {
    let active = true;
    const supabase = getSupabaseClient();
    if (!supabase) {
      setStatsError("Supabase is not configured, so study stats are unavailable.");
      return () => { active = false; };
    }

    void Promise.all([
      supabase.from("study_messages").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("role", "user"),
      supabase.from("ai_messages").select("id", { count: "exact", head: true }).eq("sender_id", user.id).eq("role", "user"),
    ]).then(([peerMessages, aiMessages]) => {
      if (!active) return;
      const error = peerMessages.error ?? aiMessages.error;
      if (error) {
        setStatsError(error.message);
        return;
      }
      setMessageCount((peerMessages.count ?? 0) + (aiMessages.count ?? 0));
    }).catch((error: unknown) => {
      if (active) setStatsError(error instanceof Error ? error.message : "Could not load study stats.");
    });

    return () => { active = false; };
  }, [user.id]);

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = draftName.trim();
    if (nextName.length < 2) {
      setNameError("Please enter a name with at least two characters.");
      return;
    }
    setSaving(true);
    setNameError("");
    try {
      await onSaveName(nextName);
      setEditing(false);
    } catch (error) {
      setNameError(error instanceof Error ? error.message : "Could not update your display name.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="page-enter min-h-screen bg-white text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-2.5 text-sm font-semibold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700"><BookOpen size={16} /></span>
            AI Buddy
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button onClick={onSignOut} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-slate-600 transition hover:bg-slate-50 hover:text-slate-900">
              <LogOut size={14} /> <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-3xl px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
        <button onClick={onBack} className="mb-8 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-500 transition hover:bg-slate-50 hover:text-slate-900">
          <ArrowLeft size={14} /> Back to study
        </button>
        {accountError && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{accountError}</p>}

        <div className="fade-up rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-lg font-semibold text-blue-700">
              {initials(name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-500">Your profile</p>
              {editing ? (
                <form onSubmit={(event) => void saveName(event)} className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    autoFocus
                    aria-label="Display name"
                    value={draftName}
                    onChange={(event) => setDraftName(event.target.value)}
                    maxLength={80}
                    className="form-input max-w-xs"
                  />
                  <button disabled={saving} className="flex h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white transition hover:bg-blue-700 disabled:opacity-50">
                    <Save size={13} /> {saving ? "Saving…" : "Save"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(name);
                      setNameError("");
                      setEditing(false);
                    }}
                    className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100"
                    aria-label="Cancel editing"
                  >
                    <X size={15} />
                  </button>
                </form>
              ) : (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-950">{name}</h1>
                  <button
                    onClick={() => {
                      setDraftName(name);
                      setEditing(true);
                    }}
                    className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Edit display name"
                  >
                    <Pencil size={14} />
                  </button>
                </div>
              )}
              {nameError && <p role="alert" className="mt-2 text-xs text-rose-700">{nameError}</p>}
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500"><Mail size={14} />{user.email ?? "No email address"}</p>
            </div>
          </div>

          <div className="mt-7 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2">
            <div className="rounded-lg bg-slate-50 p-4">
              <p className="flex items-center gap-2 text-[11px] font-medium text-slate-500"><CalendarDays size={14} /> Account created</p>
              <p className="mt-2 text-sm font-medium text-slate-800">
                {new Date(user.created_at).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-4">
              <p className="flex items-center gap-2 text-[11px] font-medium text-slate-500"><BookOpen size={14} /> Preferred subject</p>
              <p className="mt-2 text-sm font-medium text-slate-800">{subject || "Not selected yet"}</p>
            </div>
          </div>
        </div>

        <section className="fade-up mt-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="study-stats">
          <div className="flex items-center gap-2">
            <MessageSquare size={15} className="text-blue-600" />
            <h2 id="study-stats" className="text-sm font-semibold text-slate-900">Study activity</h2>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Messages sent</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{messageCount ?? "—"}</p>
              {statsError ? <p role="status" className="mt-1 text-[11px] leading-5 text-rose-700">{statsError}</p> : null}
            </div>
            <div className="rounded-lg border border-slate-200 p-4">
              <p className="flex items-center gap-1.5 text-xs text-slate-500"><Check size={13} /> Study sessions</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">—</p>
              <p className="mt-1 text-[11px] text-slate-400">Session tracking isn’t enabled yet.</p>
            </div>
          </div>
        </section>
      </section>
    </main>
  );
}
