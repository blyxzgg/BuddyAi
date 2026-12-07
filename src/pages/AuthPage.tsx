import { ArrowRight, BookOpen, Check, LockKeyhole } from "lucide-react";
import { useState, type FormEvent } from "react";
import { getSupabaseClient, getSupabaseConfigError } from "../lib/supabase";

interface AuthPageProps {
  initialMode?: "signup" | "login";
  onSuccess: (profile: { id: string; name: string; email: string; subject?: string }) => void;
}

export function AuthPage({ initialMode = "signup", onSuccess }: AuthPageProps) {
  const [mode, setMode] = useState<"signup" | "login">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setNotice("");
    const normalizedEmail = email.trim().toLowerCase();
    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMessage(getSupabaseConfigError() ?? "Supabase is not configured. Restart the app after adding .env.local configuration.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: { data: { full_name: name.trim() } },
        });
        if (error) throw error;
        if (!data.user) throw new Error("Supabase did not return a user. Please try again.");
        if (!data.session) {
          setNotice("Check your email for a confirmation link, then log in to continue.");
          return;
        }
        onSuccess({
          id: data.user.id,
          name: name.trim(),
          email: data.user.email ?? normalizedEmail,
        });
        return;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (error) throw error;
      if (!data.user) throw new Error("Supabase did not return a user. Please try again.");
      const fullName = data.user.user_metadata.full_name;
      const subject = data.user.user_metadata.subject;
      onSuccess({
        id: data.user.id,
        name: typeof fullName === "string" && fullName.trim()
          ? fullName.trim()
          : normalizedEmail.split("@")[0].replace(/[._-]/g, " "),
        email: data.user.email ?? normalizedEmail,
        ...(typeof subject === "string" ? { subject } : {}),
      });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-white text-slate-950">
      <div className="mx-auto grid min-h-screen max-w-6xl lg:grid-cols-[1fr_0.85fr]">
        <section className="flex flex-col px-6 py-7 sm:px-10 lg:px-14">
          <div className="flex w-fit items-center gap-2.5 text-sm font-semibold tracking-tight text-slate-950">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <BookOpen size={16} />
            </span>
            AI Buddy
          </div>

          <div className="mx-auto my-auto w-full max-w-[390px] py-14">
            <div className="mb-7">
              <p className="mb-3 text-xs font-medium text-slate-500">A better way to learn</p>
              <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-950">
                {mode === "signup" ? "Create your account" : "Welcome back"}
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {mode === "signup"
                  ? "Find a study partner and make progress together."
                  : "Sign in to pick up where you left off."}
              </p>
            </div>

            <div className="mb-6 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-1">
              {(["signup", "login"] as const).map((item) => (
                <button
                  type="button"
                  key={item}
                  onClick={() => {
                    setMode(item);
                    setErrorMessage("");
                    setNotice("");
                  }}
                  className={`rounded-md px-3 py-2 text-xs font-medium capitalize transition ${
                    mode === item ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {item === "signup" ? "Sign up" : "Log in"}
                </button>
              ))}
            </div>

            <form onSubmit={(event) => void submit(event)} className="space-y-4">
              {mode === "signup" && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">Full name</span>
                  <input
                    autoComplete="name"
                    required
                    minLength={2}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Alex Morgan"
                    className="form-input"
                  />
                </label>
              )}
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Email</span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="form-input"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Password</span>
                <input
                  type="password"
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 6 characters"
                  className="form-input"
                />
              </label>
              {errorMessage && <p role="alert" className="text-xs leading-5 text-rose-700">{errorMessage}</p>}
              {notice && <p role="status" className="text-xs leading-5 text-emerald-700">{notice}</p>}
              <button disabled={submitting} className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60">
                {submitting ? "Please wait…" : mode === "signup" ? "Create account" : "Log in"}
                <ArrowRight size={15} />
              </button>
            </form>

            <p className="mt-5 text-center text-xs text-slate-500">
              {mode === "signup" ? "Already have an account?" : "New to AI Buddy?"}{" "}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === "signup" ? "login" : "signup");
                  setErrorMessage("");
                  setNotice("");
                }}
                className="font-medium text-slate-900 hover:text-blue-700"
              >
                {mode === "signup" ? "Log in" : "Create an account"}
              </button>
            </p>
            <p className="mt-7 flex items-center justify-center gap-1.5 text-[10px] text-slate-500">
              <LockKeyhole size={11} /> Secure authentication powered by Supabase.
            </p>
          </div>
          <p className="text-xs text-slate-500">© 2026 AI Buddy</p>
        </section>

        <aside className="relative hidden flex-col justify-between overflow-hidden border-l border-slate-200 bg-[#f7f8fa] p-12 lg:flex">
          <div className="absolute right-[-10rem] top-[-8rem] h-[28rem] w-[28rem] rounded-full border border-slate-200/70" />
          <div className="absolute right-[-6rem] top-[-4rem] h-[20rem] w-[20rem] rounded-full border border-slate-200/70" />
          <div className="relative z-10 mt-16 max-w-md">
            <p className="mb-5 text-xs font-medium uppercase tracking-[0.16em] text-slate-500">Study, together</p>
            <h2 className="font-display text-4xl font-medium leading-tight tracking-tight text-slate-950">
              Good questions are better shared.
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-7 text-slate-600">
              Meet students working on the same subjects. When no one’s around, AI Buddy keeps you company.
            </p>
          </div>
          <div className="relative z-10 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Check size={15} /></div>
              <div>
                <p className="text-sm font-medium text-slate-900">Learning works both ways</p>
                <p className="mt-1.5 text-xs leading-5 text-slate-600">Explain an idea, hear another point of view, and make it stick.</p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
