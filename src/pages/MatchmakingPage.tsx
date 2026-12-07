import { ArrowLeft, BookOpen, Check, UserRound, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";
import type { StudyPartner } from "../data";

interface MatchmakingPageProps {
  subject: string;
  partner: StudyPartner | null;
  onComplete: () => void;
  onBack: () => void;
}

export function MatchmakingPage({ subject, partner, onComplete, onBack }: MatchmakingPageProps) {
  const [found, setFound] = useState(false);

  useEffect(() => {
    const revealTimer = window.setTimeout(() => setFound(true), 1900);
    const completeTimer = window.setTimeout(onComplete, 3800);
    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(completeTimer);
    };
  }, [onComplete]);

  return (
    <main className="flex min-h-screen flex-col bg-white text-slate-950">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-7">
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700"><BookOpen size={16} /></span>
          AI Buddy
        </div>
        <button onClick={onBack} className="flex items-center gap-2 text-xs text-slate-500 transition hover:text-slate-900">
          <ArrowLeft size={14} /> Change subject
        </button>
      </header>

      <section className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 pb-20 text-center">
        {!found ? (
          <div className="fade-up w-full">
            <div className="relative mx-auto mb-8 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-700">
              <UsersRound size={24} />
              <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-[3px] border-white bg-blue-600 animate-pulse" />
            </div>
            <p className="mb-2 text-xs font-medium text-slate-500">Finding a match for</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-950">{subject}</h1>
            <p className="mt-3 text-sm text-slate-600">Looking for a study partner…</p>
            <div className="mx-auto mt-8 h-1 w-52 overflow-hidden rounded-full bg-slate-200">
              <div className="search-progress h-full rounded-full bg-blue-600" />
            </div>
          </div>
        ) : partner ? (
          <div className="fade-up w-full">
            <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Check size={22} />
            </div>
            <p className="mb-2 text-xs font-medium text-emerald-700">Study partner found</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-950">You can learn together.</h1>
            <div className="mx-auto mt-7 max-w-sm rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm">
              <div className="flex items-center gap-3">
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${partner.color} text-sm font-semibold`}>
                  {partner.initials}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-900">{partner.name}</p>
                  <p className="mt-1 text-xs text-slate-500">{partner.year} · {subject}</p>
                </div>
                <span className="flex items-center gap-1.5 text-[10px] text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Online
                </span>
              </div>
            </div>
            <p className="mt-5 text-xs text-slate-500">Opening your study room…</p>
          </div>
        ) : (
          <div className="fade-up w-full">
            <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
              <UserRound size={21} />
            </div>
            <p className="mb-2 text-xs font-medium text-slate-500">{subject}</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-950">No study partners just now.</h1>
            <div className="mx-auto mt-6 max-w-sm rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm">
              <p className="text-sm leading-6 text-slate-600">
                No study partners are currently available. AI Buddy will practice with you until a partner becomes available.
              </p>
              <div className="mt-4 flex items-center gap-3 border-t border-slate-200 pt-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <span className="font-display text-xs font-semibold">AI</span>
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-900">AI Buddy</p>
                  <p className="mt-1 flex items-center gap-1.5 text-[10px] text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Available to practice
                  </p>
                </div>
              </div>
            </div>
            <p className="mt-5 text-xs text-slate-500">Opening your study room…</p>
          </div>
        )}
      </section>
    </main>
  );
}
