import { ArrowDown, ArrowRight, AudioLines, BookOpen, Check, Mic, UsersRound } from "lucide-react";
import { ThemeToggle } from "../components/ThemeToggle";

interface LandingPageProps {
  onSignUp: () => void;
  onLogIn: () => void;
}

const steps = [
  { number: "01", title: "Pick a subject", detail: "Choose what you want to get better at." },
  { number: "02", title: "Meet your study group", detail: "Join other learners, or start with AI Buddy." },
  { number: "03", title: "Talk it through", detail: "Explain ideas aloud and learn by listening." },
];

export function LandingPage({ onSignUp, onLogIn }: LandingPageProps) {
  return (
    <main className="page-enter min-h-screen bg-white text-slate-950">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6 sm:px-10">
        <div className="flex items-center gap-2.5 text-sm font-semibold tracking-tight">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <BookOpen size={16} />
          </span>
          AI Buddy
        </div>
        <nav className="flex items-center gap-4 sm:gap-6">
          <a href="#how-it-works" className="hidden text-sm text-slate-600 transition hover:text-slate-950 sm:block">
            How it works
          </a>
          <button onClick={onLogIn} className="text-sm font-medium text-slate-600 transition hover:text-slate-950">
            Log in
          </button>
          <ThemeToggle />
          <button onClick={onSignUp} className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800">
            Get started
          </button>
        </nav>
      </header>

      <section className="mx-auto max-w-5xl px-6 pb-16 pt-16 text-center sm:px-10 sm:pt-24">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600">
          <AudioLines size={14} className="text-blue-600" />
          Study by talking it through
        </div>
        <h1 className="mx-auto mt-7 max-w-4xl font-display text-5xl font-semibold leading-[1.05] tracking-[-0.06em] text-slate-950 sm:text-7xl">
          Understand more
          <br />
          <span className="text-blue-700">by saying it out loud.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
          Find people learning the same subject. Explain what you know, hear a new perspective, and keep moving forward with AI Buddy.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button onClick={onSignUp} className="flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800">
            Start learning <ArrowRight size={15} />
          </button>
          <a href="#how-it-works" className="flex items-center gap-2 rounded-lg border border-slate-200 px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
            See how it works <ArrowDown size={14} />
          </a>
        </div>
      </section>

      <section aria-label="Voice session preview" className="mx-auto max-w-4xl px-5 pb-20 sm:px-10">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_16px_50px_rgba(15,23,42,0.07)]">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-7">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><BookOpen size={16} /></span>
              <div className="text-left">
                <p className="text-sm font-semibold text-slate-900">Your study room</p>
                <p className="mt-0.5 text-xs text-slate-500">Physics · Newton’s First Law</p>
              </div>
            </div>
            <span className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Ready
            </span>
          </div>

          <div className="grid gap-8 p-5 sm:grid-cols-[1fr_190px] sm:p-7">
            <div className="text-left">
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><AudioLines size={15} /></span>
                <div>
                  <p className="text-xs font-medium text-slate-900">AI Buddy <span className="ml-1 font-normal text-slate-500">is speaking</span></p>
                  <p className="mt-2 text-sm leading-6 text-slate-700">
                    “An object keeps moving at the same speed unless a force changes it. What’s an everyday example?”
                  </p>
                  <div className="mt-4 flex h-6 items-center gap-1" aria-hidden="true">
                    {[9, 15, 11, 20, 13, 17, 8, 14, 10, 18, 8, 12].map((height, index) => (
                      <span key={index} className="w-1 rounded-full bg-blue-500/70" style={{ height }} />
                    ))}
                  </div>
                </div>
              </div>

              <div className="ml-11 mt-5 flex items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                <Mic size={13} className="text-blue-700" />
                Your turn to answer by voice
              </div>
            </div>

            <aside className="rounded-xl border border-slate-200 bg-[#f8f9fb] p-4 text-left">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Learning together</p>
              <div className="mt-4 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 ring-1 ring-slate-200">
                  <UsersRound size={15} />
                </span>
                <span className="text-xs font-medium text-slate-800">Peers when available</span>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-blue-700 ring-1 ring-slate-200">
                  <Check size={15} />
                </span>
                <span className="text-xs font-medium text-slate-800">AI practice anytime</span>
              </div>
            </aside>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="border-t border-slate-200 bg-[#fafbfc]">
        <div className="mx-auto max-w-6xl px-6 py-12 sm:px-10 sm:py-14">
          <p className="mb-7 text-xs font-medium uppercase tracking-[0.12em] text-slate-500">A simple way to learn</p>
          <div className="grid gap-8 sm:grid-cols-3 sm:gap-6">
            {steps.map(({ number, title, detail }) => (
              <div key={number} className="flex gap-3">
                <span className="pt-0.5 text-xs font-medium text-blue-700">{number}</span>
                <div>
                  <p className="text-sm font-medium text-slate-900">{title}</p>
                  <p className="mt-1.5 text-xs leading-5 text-slate-600">{detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
