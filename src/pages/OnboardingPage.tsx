import { ArrowRight, Atom, BookOpen, BriefcaseBusiness, Check, Code2, FlaskConical, Languages, LogOut, Radical, UserRound, Users } from "lucide-react";
import { useState } from "react";
import { subjects } from "../data";
import { ThemeToggle } from "../components/ThemeToggle";

const icons = [Radical, Atom, FlaskConical, BookOpen, Code2, Languages, BriefcaseBusiness];
const descriptions = [
  "Numbers, patterns & proofs",
  "Forces, motion & energy",
  "Reactions & the elements",
  "Life, cells & ecosystems",
  "Code, logic & computing",
  "Reading, writing & ideas",
  "Markets, strategy & more",
];

interface OnboardingPageProps {
  name: string;
  initialSubject?: string;
  onContinue: (subject: string) => Promise<void>;
  onSignOut: () => void;
  onProfile: () => void;
  accountError?: string;
}

export function OnboardingPage({ name, initialSubject, onContinue, onSignOut, onProfile, accountError }: OnboardingPageProps) {
  const [selected, setSelected] = useState(initialSubject ?? "");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function continueToMatching() {
    setSaving(true);
    setErrorMessage("");
    try {
      await onContinue(selected);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not save your subject. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="page-enter min-h-screen bg-white text-slate-950">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-7">
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700"><BookOpen size={16} /></span>
          AI Buddy
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button onClick={onProfile} aria-label="Open profile" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900">
            <UserRound size={15} />
          </button>
          <button onClick={onSignOut} className="flex items-center gap-2 text-xs text-slate-500 transition hover:text-slate-900">
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </header>

      <section className="mx-auto max-w-3xl px-6 pb-16 pt-12 sm:pt-20">
        <div className="mb-8">
          <p className="mb-3 text-xs font-medium text-slate-500">A little about you</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            What would you like to improve, {name.split(" ")[0]}?
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">Choose a subject. We’ll look for someone learning it too.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {subjects.map((subject, index) => {
            const Icon = icons[index];
            const active = selected === subject;
            return (
              <button
                type="button"
                key={subject}
                onClick={() => setSelected(subject)}
                aria-pressed={active}
                className={`group flex min-h-[84px] items-center gap-4 rounded-xl border px-4 py-4 text-left transition ${
                  active
                    ? "border-blue-300 bg-blue-50/70"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${active ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-500 group-hover:text-slate-900"}`}>
                  <Icon size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900">{subject}</span>
                  <span className="mt-1 block text-xs text-slate-500">{descriptions[index]}</span>
                </span>
                {active && <Check size={16} className="text-blue-700" />}
              </button>
            );
          })}
        </div>

        <div className="mt-7 flex flex-col-reverse items-start justify-between gap-4 border-t border-slate-200 pt-6 sm:flex-row sm:items-center">
          <p className="flex items-center gap-2 text-xs text-slate-500"><Users size={14} /> You can change your subject anytime.</p>
          {(errorMessage || accountError) && (
            <p role="alert" className="text-xs leading-5 text-rose-700">{errorMessage || accountError}</p>
          )}
          <button
            disabled={!selected || saving}
            onClick={() => void continueToMatching()}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
          >
            {saving ? "Saving…" : "Find a study partner"} <ArrowRight size={15} />
          </button>
        </div>
      </section>
    </main>
  );
}
