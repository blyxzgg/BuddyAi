import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { AuthPage } from "./pages/AuthPage";
import { LandingPage } from "./pages/LandingPage";
import { MatchmakingPage, type MatchDetails } from "./pages/MatchmakingPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { ProfilePage } from "./pages/ProfilePage";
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
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [view, setView] = useState<View>("landing");
  const [path, setPath] = useState(() => window.location.pathname);
  const [profileReturnPath, setProfileReturnPath] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"signup" | "login">("signup");
  const [authReady, setAuthReady] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [match, setMatch] = useState<MatchDetails | null>(null);

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!authReady || path !== "/profile" || profile) return;
    window.history.replaceState(null, "", "/");
    setPath("/");
  }, [authReady, path, profile]);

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
        setAuthUser(session.user);
        setProfile(profileFromUser(session.user));
        if (event === "SIGNED_IN") setView("onboarding");
      } else if (event === "SIGNED_OUT") {
        setAuthUser(null);
        setProfile(null);
        setView("landing");
      }
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAccountError(error.message);
      if (data.session) {
        setAuthUser(data.session.user);
        setProfile(profileFromUser(data.session.user));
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

  function signIn(user: User) {
    setAccountError("");
    setAuthUser(user);
    setProfile(profileFromUser(user));
    setView("onboarding");
  }

  function openProfile() {
    if (path === "/profile") return;
    setProfileReturnPath(path);
    window.history.pushState(null, "", "/profile");
    setPath("/profile");
  }

  function closeProfile() {
    if (profileReturnPath) {
      setProfileReturnPath(null);
      window.history.back();
      return;
    }
    window.history.replaceState(null, "", "/");
    setPath("/");
  }

  async function startMatching(subject: string) {
    if (!profile) throw new Error("Please sign in again before starting a session.");
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase is not configured. Add its URL and publishable key to .env.local.");
    const { data, error } = await supabase.auth.updateUser({ data: { subject } });
    if (error) throw new Error(error.message);
    if (data.user) setAuthUser(data.user);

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
      setAuthUser(null);
      setView("landing");
      setProfileReturnPath(null);
      window.history.replaceState(null, "", "/");
      setPath("/");
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : "Could not sign out. Please try again.");
    }
  }

  async function updateDisplayName(name: string) {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase is not configured.");
    const { data, error } = await supabase.auth.updateUser({
      data: { ...authUser?.user_metadata, full_name: name },
    });
    if (error) throw new Error(error.message);
    if (!data.user) throw new Error("Supabase did not return the updated profile.");
    setAuthUser(data.user);
    setProfile(profileFromUser(data.user));
  }

  if (!authReady) {
    return <main className="flex min-h-screen items-center justify-center bg-white text-sm text-slate-500">Checking your account…</main>;
  }

  if (path === "/profile" && view !== "session") {
    if (!profile || !authUser) {
      return <main className="flex min-h-screen items-center justify-center bg-white text-sm text-slate-500">Loading your profile…</main>;
    }
    return (
      <ProfilePage
        user={authUser}
        name={profile.name}
        subject={profile.subject}
        accountError={accountError}
        onBack={closeProfile}
        onSaveName={updateDisplayName}
        onSignOut={() => void signOut()}
      />
    );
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
        onSignOut={() => void signOut()}
        onProfile={openProfile}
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
        onProfile={openProfile}
      />
    );
  }

  return (
    <>
      <div hidden={path === "/profile"} aria-hidden={path === "/profile"}>
        <StudySessionPage
          name={profile?.name ?? "Student"}
          subject={subject}
          match={match}
          onLeave={() => setView("onboarding")}
          onProfile={openProfile}
          userId={profile?.id ?? ""}
          accountError={accountError}
        />
      </div>
      {path === "/profile" && profile && authUser && (
        <ProfilePage
          user={authUser}
          name={profile.name}
          subject={profile.subject}
          accountError={accountError}
          onBack={closeProfile}
          onSaveName={updateDisplayName}
          onSignOut={() => void signOut()}
        />
      )}
    </>
  );
}
