import { ArrowLeft, LogOut, Mic, MicOff, PhoneOff, Sparkles, UserRound, Video, VideoOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getSupabaseClient } from "../lib/supabase";
import type { MatchDetails } from "./MatchmakingPage";
import { AIChat } from "../components/AIChat";
import { ThemeToggle } from "../components/ThemeToggle";

interface StudySessionPageProps {
  userId: string;
  name: string;
  subject: string;
  match?: MatchDetails | null;
  onLeave: () => void;
  onProfile: () => void;
  accountError?: string;
}

export function StudySessionPage({ userId, name, subject, match, onLeave, onProfile, accountError }: StudySessionPageProps) {
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [microphoneEnabled, setMicrophoneEnabled] = useState(true);
  const [remoteConnected, setRemoteConnected] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);

  useEffect(() => {
    const matchedRoom = match;
    if (!matchedRoom) return;

    const roomId = matchedRoom.roomId;
    const peerId = matchedRoom.peerId;
    const realtime = getSupabaseClient();
    if (!realtime) {
      setMediaError("Live video requires Supabase configuration.");
      return;
    }
    const realtimeClient = realtime;

    let active = true;
    let channel: ReturnType<typeof realtime.channel> | null = null;
    let connection: RTCPeerConnection | null = null;
    let localStream: MediaStream | null = null;
    let offerInProgress = false;
    let offerTimer: number | null = null;
    const pendingCandidates: RTCIceCandidateInit[] = [];

    async function flushPendingCandidates() {
      if (!connection || !connection.remoteDescription) return;
      while (pendingCandidates.length) {
        const candidate = pendingCandidates.shift();
        if (candidate) {
          try {
            await connection.addIceCandidate(candidate);
          } catch {
            // The peer may have rotated or left; the next offer will retry.
          }
        }
      }
    }

    async function createAndSendOffer() {
      if (!active || !connection || offerInProgress || connection.connectionState === "connected") return;
      const states = channel?.presenceState<{ user_id: string }>() ?? {};
      const participantIds = Object.values(states).flat().map((person) => person.user_id);
      if (!participantIds.includes(peerId)) return;

      offerInProgress = true;
      try {
        const offer = await connection.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
        await connection.setLocalDescription(offer);
        await channel?.send({
          type: "broadcast",
          event: "offer",
          payload: { sender: userId, description: connection.localDescription },
        });
      } finally {
        offerInProgress = false;
      }
    }

    async function setupMedia() {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (!active) {
          localStream.getTracks().forEach((track) => track.stop());
          return;
        }

        localStreamRef.current = localStream;
        if (localVideoRef.current) localVideoRef.current.srcObject = localStream;

        connection = new RTCPeerConnection({
          iceServers: [
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:stun1.l.google.com:19302" },
          ],
        });
        peerConnectionRef.current = connection;
        localStream.getTracks().forEach((track) => connection?.addTrack(track, localStream as MediaStream));

        connection.ontrack = (event) => {
          if (!active) return;
          if (remoteVideoRef.current) remoteVideoRef.current.srcObject = event.streams[0] ?? null;
        };

        connection.onicecandidate = (event) => {
          if (event.candidate) {
            void channel?.send({
              type: "broadcast",
              event: "ice",
              payload: { sender: userId, candidate: event.candidate },
            });
          }
        };

        connection.onconnectionstatechange = () => {
          if (!connection) return;
          if (connection.connectionState === "connected") {
            setRemoteConnected(true);
            setMediaError("");
          } else if (["disconnected", "failed", "closed"].includes(connection.connectionState)) {
            setRemoteConnected(false);
          }
        };

        channel = realtimeClient.channel(`call:${roomId}`, { config: { presence: { key: userId } } });
        channel
          .on("presence", { event: "sync" }, () => {
            if (userId < peerId) void createAndSendOffer();
          })
          .on("broadcast", { event: "offer" }, async ({ payload }) => {
            if (!connection || payload.sender !== peerId) return;
            if (connection.signalingState === "have-local-offer") {
              await connection.setRemoteDescription(payload.description);
            } else {
              await connection.setRemoteDescription(payload.description);
              const answer = await connection.createAnswer();
              await connection.setLocalDescription(answer);
              await channel?.send({
                type: "broadcast",
                event: "answer",
                payload: { sender: userId, description: connection.localDescription },
              });
              await flushPendingCandidates();
            }
          })
          .on("broadcast", { event: "answer" }, async ({ payload }) => {
            if (!connection || payload.sender !== peerId) return;
            if (connection.signalingState === "have-local-offer") {
              await connection.setRemoteDescription(payload.description);
              await flushPendingCandidates();
            }
          })
          .on("broadcast", { event: "ice" }, async ({ payload }) => {
            if (!connection || payload.sender !== peerId || !payload.candidate) return;
            if (connection.remoteDescription) {
              try {
                await connection.addIceCandidate(payload.candidate);
              } catch {
                pendingCandidates.push(payload.candidate);
              }
            } else {
              pendingCandidates.push(payload.candidate);
            }
          })
          .subscribe(async (status) => {
            if (status !== "SUBSCRIBED") return;
            await channel?.track({ user_id: userId, peer_id: peerId });

            if (userId < peerId) {
              if (offerTimer) window.clearInterval(offerTimer);
              offerTimer = window.setInterval(() => {
                if (!active || connection?.connectionState === "connected") {
                  if (offerTimer) window.clearInterval(offerTimer);
                  return;
                }
                void createAndSendOffer();
              }, 1500);
            }
          });
      } catch (error) {
        if (active) {
          setMediaError(error instanceof Error
            ? `Camera or microphone unavailable: ${error.message}`
            : "Camera or microphone unavailable.");
        }
      }
    }

    void setupMedia();

    return () => {
      active = false;
      if (offerTimer) window.clearInterval(offerTimer);
      connection?.close();
      connection = null;
      localStream?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      peerConnectionRef.current = null;
      if (channel) {
        void realtimeClient.removeChannel(channel);
        channel = null;
      }
    };
  }, [match, userId]);

  function toggleCamera() {
    const stream = localStreamRef.current;
    if (!stream) {
      setCameraEnabled(false);
      setMediaError("Camera unavailable. Allow camera access in your browser.");
      return;
    }
    const nextEnabled = !cameraEnabled;
    stream.getVideoTracks().forEach((track) => { track.enabled = nextEnabled; });
    setCameraEnabled(nextEnabled);
  }

  function toggleMicrophone() {
    const stream = localStreamRef.current;
    if (!stream) {
      setMicrophoneEnabled(false);
      setMediaError("Microphone unavailable. Allow microphone access in your browser.");
      return;
    }
    const nextEnabled = !microphoneEnabled;
    stream.getAudioTracks().forEach((track) => { track.enabled = nextEnabled; });
    setMicrophoneEnabled(nextEnabled);
  }

  return (
    <main className="page-enter min-h-screen bg-white text-slate-950">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700"><Sparkles size={16} /></div>
            <div>
              <p className="text-sm font-semibold text-slate-950">AI Study Buddy</p>
              <p className="hidden text-[10px] text-slate-500 sm:block">{subject} · Live video room</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[10px] text-emerald-700 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Voice room ready
            </span>
            <button onClick={onProfile} title={`Signed in as ${name}`} aria-label="Open profile" className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-xs font-medium text-slate-700 hover:bg-slate-200">
              {name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
            </button>
            <button onClick={onLeave} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600 transition hover:bg-slate-50 hover:text-slate-900">
              <LogOut size={13} /><span className="hidden sm:inline">Leave</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:py-7">
        {accountError && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{accountError}</p>}
        <div className="mb-5">
          <p className="mb-1.5 text-[11px] text-slate-500">Study room <span className="px-1 text-slate-300">/</span> {subject}</p>
          <h1 className="font-display text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">Let’s work it out together.</h1>
        </div>

        <div className="grid items-start gap-4 lg:grid-cols-[65%_35%]">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-[#08111f] shadow-sm">
            <div className="grid min-h-[520px] grid-cols-1 gap-2 p-3 md:grid-cols-2">
              <div className="relative min-h-[240px] overflow-hidden rounded-lg bg-slate-900">
                <video ref={localVideoRef} autoPlay muted playsInline className={`h-full w-full object-cover ${cameraEnabled ? "" : "hidden"}`} />
                {!cameraEnabled && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-800">
                    <div className="flex h-20 w-20 items-center justify-center rounded-full bg-slate-700 text-xl font-semibold text-white">
                      {name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
                    </div>
                  </div>
                )}
                <div className="absolute bottom-3 left-3 rounded-md bg-black/55 px-2 py-1 text-xs text-white">You</div>
                {!microphoneEnabled && <div className="absolute bottom-3 right-3 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white"><MicOff size={13} /></div>}
              </div>

              <div className="relative min-h-[240px] overflow-hidden rounded-lg bg-slate-900">
                <video ref={remoteVideoRef} autoPlay playsInline className="h-full w-full object-cover" />
                {!remoteConnected && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-800">
                    <div className="text-center">
                      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-slate-700 text-xl font-semibold text-white">
                        {(match?.peerName ?? "Study Partner").split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
                      </div>
                      <p className="mt-3 text-xs text-slate-300">{match ? "Connecting…" : "AI practice partner"}</p>
                    </div>
                  </div>
                )}
                <div className="absolute bottom-3 left-3 rounded-md bg-black/55 px-2 py-1 text-xs text-white">{match?.peerName ?? "AI Buddy"}</div>
              </div>
            </div>

            {mediaError && <p role="alert" className="px-4 pb-3 text-center text-xs text-rose-300">{mediaError}</p>}

            <div className="flex h-[76px] items-center justify-center gap-3 border-t border-slate-800 bg-[#0a1220] px-4">
              <button onClick={toggleMicrophone} aria-label={microphoneEnabled ? "Mute microphone" : "Unmute microphone"} className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-700 text-white hover:bg-slate-600">
                {microphoneEnabled ? <Mic size={18} /> : <MicOff size={18} />}
              </button>
              <button onClick={toggleCamera} aria-label={cameraEnabled ? "Turn camera off" : "Turn camera on"} className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-700 text-white hover:bg-slate-600">
                {cameraEnabled ? <Video size={18} /> : <VideoOff size={18} />}
              </button>
              <button onClick={onLeave} aria-label="Leave call" className="flex h-11 w-14 items-center justify-center rounded-full bg-rose-600 text-white hover:bg-rose-700">
                <PhoneOff size={18} />
              </button>
            </div>
          </div>
          {match ? (
            <AIChat subject={subject} roomId={match.roomId} peerId={match.peerId} userId={userId} userName={name} />
          ) : (
            <aside className="flex h-[640px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 text-center">
              <UserRound size={20} className="text-slate-400" />
              <p className="mt-3 text-sm font-medium text-slate-800">Shared AI chat needs a study partner</p>
              <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">Join a matched study room to ask questions together.</p>
            </aside>
          )}
        </div>

        <footer className="mt-4 flex items-center justify-between px-1 text-[10px] text-slate-500">
          <span className="flex items-center gap-1.5"><Sparkles size={11} /> Talk it through. Learn it together.</span>
          <button onClick={onLeave} className="hidden items-center gap-1 hover:text-slate-700 sm:flex"><ArrowLeft size={11} /> Change subject</button>
        </footer>
      </div>
    </main>
  );
}
