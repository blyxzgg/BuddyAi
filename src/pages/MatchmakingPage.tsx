import { ArrowLeft, BookOpen, Check, LoaderCircle, RefreshCw, UserRound, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";
import { getSupabaseClient } from "../lib/supabase";
import { ThemeToggle } from "../components/ThemeToggle";

export interface MatchDetails {
  roomId: string;
  peerId: string;
  peerName: string;
}

interface MatchmakingPageProps {
  subject: string;
  profileId: string;
  profileName: string;
  onComplete: (match: MatchDetails) => void;
  onBack: () => void;
  onProfile: () => void;
}

interface PresenceState {
  user_id: string;
  name: string;
  subject: string;
  latitude?: number;
  longitude?: number;
}

function distance(a: PresenceState, b: PresenceState): number {
  if (![a.latitude, a.longitude, b.latitude, b.longitude].every((value) => typeof value === "number")) return Number.MAX_SAFE_INTEGER;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const lat1 = toRadians(a.latitude as number);
  const lat2 = toRadians(b.latitude as number);
  const deltaLat = lat2 - lat1;
  const deltaLng = toRadians((b.longitude as number) - (a.longitude as number));
  const h = Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function MatchmakingPage({ subject, profileId, profileName, onComplete, onBack, onProfile }: MatchmakingPageProps) {
  const [found, setFound] = useState(false);
  const [peer, setPeer] = useState<PresenceState | null>(null);
  const [waiting, setWaiting] = useState(true);
  const [matchError, setMatchError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setWaiting(false);
      setMatchError("Supabase is not configured, so live matchmaking cannot start.");
      return;
    }

    let active = true;
    let location: { latitude?: number; longitude?: number } = {};
    let channel: ReturnType<typeof supabase.channel> | null = null;

    navigator.geolocation?.getCurrentPosition(
      (position) => {
        location = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        void channel?.track({ user_id: profileId, name: profileName, subject, ...location });
      },
      () => undefined,
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 300000 },
    );

    const channelName = `match:${subject.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    channel = supabase.channel(channelName, { config: { presence: { key: profileId } } });

    const findMatch = () => {
      if (!active || !channel) return;
      const states = channel.presenceState<PresenceState>();
      const people = Object.values(states)
        .flat()
        .filter((person) => person.user_id && person.user_id !== profileId && person.subject === subject)
        .filter((person, index, array) => array.findIndex((item) => item.user_id === person.user_id) === index);

      if (people.length === 0) return;

      const me: PresenceState = { user_id: profileId, name: profileName, subject, ...location };
      people.sort((a, b) => distance(me, a) - distance(me, b));
      const candidates = [me, ...people].sort((a, b) => a.user_id.localeCompare(b.user_id));
      const myIndex = candidates.findIndex((person) => person.user_id === profileId);
      const partnerIndex = myIndex % 2 === 0 ? myIndex + 1 : myIndex - 1;
      const partner = candidates[partnerIndex];

      if (!partner) return;
      const roomId = [profileId, partner.user_id].sort().join("-");
      setWaiting(false);
      setFound(true);
      setPeer(partner);

      window.setTimeout(() => {
        if (active) onComplete({ roomId, peerId: partner.user_id, peerName: partner.name });
      }, 2200);
    };

    channel
      .on("presence", { event: "sync" }, findMatch)
      .on("presence", { event: "join" }, findMatch)
      .on("presence", { event: "leave" }, findMatch)
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel?.track({ user_id: profileId, name: profileName, subject, ...location });
        }
      });

    const timeout = window.setTimeout(() => {
      if (!active) return;
      setWaiting(false);
      setMatchError("No study partner was found nearby. Check your connection and try again.");
    }, 12000);

    return () => {
      active = false;
      window.clearTimeout(timeout);
      void channel?.unsubscribe();
      void supabase.removeChannel(channel);
    };
  }, [attempt, onComplete, profileId, profileName, subject]);

  function retryMatchmaking() {
    setFound(false);
    setPeer(null);
    setWaiting(true);
    setMatchError("");
    setAttempt((current) => current + 1);
  }

  return (
    <main className="page-enter flex min-h-screen flex-col bg-white text-slate-950">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-7">
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700"><BookOpen size={16} /></span>
          AI Buddy
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button onClick={onProfile} title={`Signed in as ${profileName}`} aria-label="Open profile" className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-xs font-medium text-slate-700 transition hover:bg-slate-200">
            {profileName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
          </button>
          <button onClick={onBack} className="flex items-center gap-2 text-xs text-slate-500 transition hover:text-slate-900">
            <ArrowLeft size={14} /> Change subject
          </button>
        </div>
      </header>

      <section className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 pb-20 text-center">
        {!found ? (
          <div className="fade-up w-full">
            <div className="relative mx-auto mb-8 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-700">
              {waiting ? <UsersRound size={24} /> : <UserRound size={24} />}
              <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-[3px] border-white bg-blue-600 animate-pulse" />
            </div>
            <p className="mb-2 text-xs font-medium text-slate-500">Finding a match for</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-950">{subject}</h1>
            <p className="mt-3 text-sm text-slate-600">{matchError || "Looking for the nearest available study partner…"}</p>
            {waiting && !matchError && (
              <>
                <div className="mx-auto mt-8 h-1 w-52 overflow-hidden rounded-full bg-slate-200"><div className="search-progress h-full rounded-full bg-blue-600" /></div>
                <div className="mt-4 flex items-center justify-center gap-2 text-[10px] text-slate-400"><LoaderCircle size={12} className="animate-spin" /> Connected to live matchmaking</div>
              </>
            )}
            {matchError && !waiting && (
              <button
                onClick={retryMatchmaking}
                className="mx-auto mt-6 flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                <RefreshCw size={14} /> Retry matchmaking
              </button>
            )}
          </div>
        ) : peer ? (
          <div className="fade-up w-full">
            <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><Check size={22} /></div>
            <p className="mb-2 text-xs font-medium text-emerald-700">Study partner found</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-950">You can learn together.</h1>
            <div className="match-found w-full">
              <div className="mx-auto mt-7 max-w-sm rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-sm font-semibold text-blue-700">
                    {peer.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
                  </div>
                  <div className="flex-1"><p className="text-sm font-medium text-slate-900">{peer.name}</p><p className="mt-1 text-xs text-slate-500">{subject}</p></div>
                  <span className="flex items-center gap-1.5 text-[10px] text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Online</span>
                </div>
              </div>
            </div>
            <p className="mt-5 text-xs text-slate-500">Opening your study room…</p>
          </div>
        ) : null}
      </section>
    </main>
  );
}
