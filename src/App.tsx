import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { AuthPage } from "./pages/AuthPage";
import { LandingPage } from "./pages/LandingPage";
import { MatchmakingPage, type MatchDetails } from "./pages/MatchmakingPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { StudySessionPage } from "./pages/StudySessionPage";
import { getSupabaseClient } from "./lib/supabase";

interface Profile {
  id: string;
  name: string;
  email: string;
  subject?: string;
}

type View = "landing" | "auth" | "onboarding" | "matching" | "session";

function profileFromUser(user: User): Profile {
  const fullName = user.user_metadata.full_name;
  const subject = user.user_metadata.subject;
  return {
    id: user.id,
    name: typeof fullName === "string" && fullName.trim()
      ? fullName.trim()
      : user.email?.split("@")[0] ?? "Student",
    email: user.email ?? "",
    ...(typeof subject === "string" ? { subject } : {}),
  };
}

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [view, setView] = useState<View>("landing");
  const [authMode, setAuthMode] = useState<"signup" | "login">("signup");
  const [authReady, setAuthReady] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [match, setMatch] = useState<MatchDetails | null>(null);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session) {
        setProfile(profileFromUser(session.user));
        if (event === "SIGNED_IN") setView("onboarding");
      } else if (event === "SIGNED_OUT") {
        setProfile(null);
        setView("landing");
      }
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAccountError(error.message);
      if (data.session) {
        const nextProfile = profileFromUser(data.session.user);
        setProfile(nextProfile);
        setView("onboarding");
      }
      setAuthReady(true);
    }).catch((error: unknown) => {
      if (!active) return;
      setAccountError(error instanceof Error ? error.message : "Could not restore your Supabase session.");
      setAuthReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  function signIn(nextProfile: Profile) {
    setAccountError("");
    setProfile(nextProfile);
    setView("onboarding");
  }

  async function startMatching(subject: string) {
    if (!profile) throw new Error("Please sign in again before starting a session.");
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase is not configured. Add its URL and publishable key to .env.local.");
    const { error } = await supabase.auth.updateUser({ data: { subject } });
    if (error) throw new Error(error.message);

    const nextProfile = { ...profile, subject };
    setProfile(nextProfile);
    setView("matching");
  }

  async function signOut() {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setAccountError("Supabase is not configured, so the session could not be signed out.");
      return;
    }
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setAccountError(error.message);
        return;
      }
      setAccountError("");
      setProfile(null);
      setView("landing");
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : "Could not sign out. Please try again.");
    }
  }

  if (!authReady) {
    return <main className="flex min-h-screen items-center justify-center bg-white text-sm text-slate-500">Checking your account…</main>;
  }

  if (view === "landing") {
    return (
      <LandingPage
        onSignUp={() => {
          setAuthMode("signup");
          setView("auth");
        }}
        onLogIn={() => {
          setAuthMode("login");
          setView("auth");
        }}
      />
    );
  }

  if (view === "auth") {
    return <AuthPage initialMode={authMode} onSuccess={signIn} />;
  }

  if (view === "onboarding") {
    return (
      <OnboardingPage
        name={profile?.name ?? "Student"}
        initialSubject={profile?.subject}
        onContinue={startMatching}
        onSignOut={signOut}
        accountError={accountError}
      />
    );
  }

  const subject = profile?.subject ?? "Mathematics";

  if (view === "matching") {
    return (
      <MatchmakingPage
        subject={subject}
        profileId={profile?.id ?? ""}
        profileName={profile?.name ?? "Student"}
        onComplete={(nextMatch) => {
          setMatch(nextMatch);
          setView("session");
        }}
        onBack={() => setView("onboarding")}
      />
    );
  }

  return (
    <StudySessionPage
      name={profile?.name ?? "Student"}
      subject={subject}
      match={match}
      onLeave={() => setView("onboarding")}
      onSignOut={signOut}
      userId={profile?.id ?? ""}
      accountError={accountError}
    />
  );
}
