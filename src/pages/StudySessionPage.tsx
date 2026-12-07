import { ArrowLeft, AudioLines, BookOpen, Check, CircleHelp, LogOut, Mic, MicOff, RotateCcw, Sparkles, Target, UsersRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getTutorReply, type TutorMessage } from "../services/ai";
import { loadChatHistory, saveChatMessage } from "../services/chatHistory";
import type { BuddySpeechRecognition } from "../types/speech";

interface StudySessionPageProps {
  userId: string;
  name: string;
  subject: string;
  onLeave: () => void;
  onSignOut: () => void;
  accountError?: string;
}

interface TranscriptLine {
  id: number;
  speaker: string;
  role: "ai" | "you";
  text: string;
}

interface TopicGuide {
  title: string;
  explanation: string;
  question: string;
  example: string;
}

const topicGuides: Record<string, TopicGuide> = {
  Physics: {
    title: "Newton’s First Law",
    explanation: "An object stays at rest or keeps moving in a straight line at the same speed unless an unbalanced force acts on it.",
    question: "Can you explain that idea in your own words? What might be an example from everyday life?",
    example: "When a bus brakes suddenly, your body keeps moving forward until the seat or your seatbelt applies a force.",
  },
  Mathematics: {
    title: "Linear equations",
    explanation: "A linear equation says two expressions are equal. Whatever operation we do to one side, we do to the other to keep the balance.",
    question: "How would you explain the balance idea to a friend? What should we do first to solve 2x + 3 = 11?",
    example: "Think of both sides like two sides of a scale: subtract 3 from each side, then divide both sides by 2.",
  },
  Chemistry: {
    title: "Atoms and reactions",
    explanation: "In a chemical reaction, atoms rearrange into new combinations. The atoms themselves are conserved.",
    question: "What do you think happens to the atoms when a new substance forms?",
    example: "In a simple model, you can think of atoms like building blocks that get rearranged, not created or removed.",
  },
  Biology: {
    title: "Cells and life",
    explanation: "Cells are the basic units of living things. Different parts of a cell carry out jobs that help it stay alive.",
    question: "Which cell part do you remember, and what job do you think it does?",
    example: "The cell membrane works a little like a gate, controlling what enters and leaves the cell.",
  },
  "Computer Science": {
    title: "Algorithms",
    explanation: "An algorithm is a clear sequence of steps for solving a problem or completing a task.",
    question: "Can you describe a familiar task as a sequence of steps?",
    example: "A recipe is a simple algorithm: follow ordered instructions to turn ingredients into a finished dish.",
  },
  English: {
    title: "Reading for meaning",
    explanation: "Close reading means noticing the choices an author makes and using details from the text to support an interpretation.",
    question: "What detail in a text has changed how you understood a character or idea?",
    example: "A repeated image or phrase can quietly connect different moments and give a story a deeper theme.",
  },
  "Business Studies": {
    title: "Supply and demand",
    explanation: "Supply is how much sellers offer; demand is how much buyers want. Their relationship can affect a product’s price.",
    question: "What might happen to the price of a popular item that becomes hard to find?",
    example: "If concert tickets are limited but many people want them, demand is high compared with supply.",
  },
};

function getTopic(subject: string): TopicGuide {
  return topicGuides[subject] ?? {
    title: `A key idea in ${subject}`,
    explanation: `Let’s choose one idea in ${subject} and make sense of it together. Explaining what you already know is a good place to start.`,
    question: `What is one idea in ${subject} you can explain in your own words?`,
    example: `Try linking the idea to something you have seen or done outside of ${subject}.`,
  };
}

export function StudySessionPage({ userId, name, subject, onLeave, onSignOut, accountError }: StudySessionPageProps) {
  const topic = getTopic(subject);
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [started, setStarted] = useState(false);
  const [voiceState, setVoiceState] = useState<"ready" | "speaking" | "listening" | "thinking">("ready");
  const [interimText, setInterimText] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const transcriptRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<BuddySpeechRecognition | null>(null);
  const historyRef = useRef<TutorMessage[]>([]);

  useEffect(() => {
    let active = true;
    void loadChatHistory(userId, subject)
      .then((savedMessages) => {
        if (!active) return;
        const restoredLines = savedMessages.map((message, index) => ({
          id: index + 1,
          speaker: message.role === "assistant" ? "AI Buddy" : name,
          role: message.role === "assistant" ? "ai" as const : "you" as const,
          text: message.content,
        }));
        setLines(restoredLines);
        historyRef.current = savedMessages.map(({ role, content }) => ({ role, content }));
        setStarted(restoredLines.length > 0);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setVoiceError(error instanceof Error
          ? `Could not load saved conversation: ${error.message}`
          : "Could not load saved conversation.");
      });
    return () => {
      active = false;
    };
  }, [name, subject, userId]);

  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: "smooth" });
  }, [lines, interimText]);

  useEffect(() => () => {
    recognitionRef.current?.abort();
    window.speechSynthesis?.cancel();
  }, []);

  function addLine(speaker: string, role: TranscriptLine["role"], text: string) {
    setLines((current) => [...current, { id: Date.now() + Math.random(), speaker, role, text }]);
  }

  async function saveLine(role: "user" | "assistant", text: string) {
    try {
      await saveChatMessage(userId, name, subject, role, text);
    } catch (error) {
      setVoiceError(error instanceof Error
        ? `Conversation is active, but its history could not be saved: ${error.message}`
        : "Conversation is active, but its history could not be saved.");
    }
  }

  function speak(text: string) {
    if (!("speechSynthesis" in window)) {
      setVoiceError("Speech playback is not available in this browser.");
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.96;
    utterance.onend = () => setVoiceState("ready");
    utterance.onerror = () => {
      setVoiceState("ready");
      setVoiceError("Could not play the voice response. Check your device audio.");
    };
    setVoiceState("speaking");
    window.speechSynthesis.speak(utterance);
  }

  async function startSession() {
    if (started) return;
    setStarted(true);
    setVoiceError("");
    setVoiceState("thinking");
    const openingPrompt = `Start a voice study session about ${topic.title} in ${subject}. Briefly explain the key idea in simple language, then ask ${name.split(" ")[0]} one question that invites them to explain or give an example. Use this context: ${topic.explanation}`;
    try {
      const history: TutorMessage[] = [{ role: "user", content: openingPrompt }];
      const reply = await getTutorReply(subject, history);
      historyRef.current = [...history, { role: "assistant", content: reply }];
      addLine("AI Buddy", "ai", reply);
      await saveLine("assistant", reply);
      speak(reply);
    } catch (error) {
      setStarted(false);
      setVoiceState("ready");
      setVoiceError(error instanceof Error ? error.message : "AI Buddy could not start the session.");
    }
  }

  async function respondToSpeech(text: string) {
    addLine(name, "you", text);
    await saveLine("user", text);
    setVoiceState("thinking");
    setVoiceError("");
    const history: TutorMessage[] = [...historyRef.current, { role: "user", content: text }];
    try {
      const reply = await getTutorReply(subject, history);
      historyRef.current = [...history, { role: "assistant", content: reply }];
      addLine("AI Buddy", "ai", reply);
      await saveLine("assistant", reply);
      speak(reply);
    } catch (error) {
      historyRef.current = history;
      setVoiceState("ready");
      setVoiceError(error instanceof Error ? error.message : "AI Buddy could not respond. Please try again.");
    }
  }

  function toggleListening() {
    if (voiceState === "listening") {
      recognitionRef.current?.stop();
      return;
    }
    const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceError("Voice input is not supported in this browser. Try the latest Chrome or Edge and allow microphone access.");
      return;
    }

    window.speechSynthesis?.cancel();
    setVoiceError("");
    setInterimText("");
    let finalText = "";
    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const transcript = event.results[index][0].transcript;
        if (event.results[index].isFinal) finalText += `${transcript} `;
        else interim += transcript;
      }
      setInterimText(interim);
    };
    recognition.onerror = (event) => {
      setVoiceState("ready");
      setVoiceError(event.error === "not-allowed"
        ? "Microphone access is blocked. Allow microphone access in your browser settings."
        : `Voice input stopped (${event.error}). Please try again.`);
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setVoiceState("ready");
      setInterimText("");
      if (finalText.trim()) respondToSpeech(finalText.trim());
    };
    recognitionRef.current = recognition;
    setVoiceState("listening");
    recognition.start();
  }

  const voiceSupported = Boolean(window.SpeechRecognition ?? window.webkitSpeechRecognition);

  return (
    <main className="min-h-screen bg-white text-slate-950">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700"><BookOpen size={16} /></div>
            <div>
              <p className="text-sm font-semibold text-slate-950">AI Buddy</p>
              <p className="hidden text-[10px] text-slate-500 sm:block">{subject} · Voice session</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[10px] text-emerald-700 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Voice room ready
            </span>
            <button onClick={onSignOut} title={`Signed in as ${name}`} aria-label="Sign out" className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-xs font-medium text-slate-700 hover:bg-slate-200">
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

        <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)_250px]">
          <aside className="space-y-4">
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-4 text-[11px] font-medium uppercase tracking-wide text-slate-500">In this room</h2>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <AudioLines size={17} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-slate-900">AI Buddy</p>
                  <p className="mt-1 flex items-center gap-1.5 text-[10px] text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Available
                  </p>
                </div>
              </div>
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="text-[10px] text-slate-500">Voice practice partner</p>
                <p className="mt-2 text-[10px] leading-5 text-slate-600">Practice out loud with AI Buddy. No text chat required.</p>
              </div>
            </section>

            <section className="hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:block">
              <h2 className="mb-3 text-[11px] font-medium uppercase tracking-wide text-slate-500">When peers join</h2>
              <div className="space-y-3">
                <div className="flex items-start gap-2.5 text-xs leading-5 text-slate-600"><UsersRound size={14} className="mt-0.5 shrink-0 text-blue-600" /> Take turns explaining a topic to one another.</div>
                <div className="flex items-start gap-2.5 text-xs leading-5 text-slate-600"><CircleHelp size={14} className="mt-0.5 shrink-0 text-blue-600" /> AI Buddy asks each student about what their peer explained.</div>
              </div>
            </section>
          </aside>

          <section className="flex min-h-[65vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-2.5">
                <AudioLines size={15} className="text-blue-600" />
                <h2 className="text-xs font-semibold text-slate-900">Voice conversation</h2>
              </div>
              <span className="text-[10px] text-slate-500">AI practice</span>
            </header>

            <div ref={transcriptRef} className="scrollbar-thin flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
              {!started && (
                <div className="mx-auto mt-8 max-w-sm text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
                    <AudioLines size={23} />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-slate-900">Start a voice practice</h3>
                  <p className="mt-2 text-xs leading-5 text-slate-500">AI Buddy will explain {topic.title}, then ask you questions. Your spoken answers stay in this session.</p>
                  {voiceError && <p role="alert" className="mt-3 text-xs leading-5 text-rose-700">{voiceError}</p>}
                  <button onClick={startSession} className="mt-5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800">
                    {voiceError ? "Try again" : "Start speaking"}
                  </button>
                </div>
              )}
              {lines.map((line) => (
                <div key={line.id} className={`flex gap-3 ${line.role === "you" ? "flex-row-reverse" : ""}`}>
                  <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-semibold ${line.role === "you" ? "bg-slate-100 text-slate-700" : "bg-blue-50 text-blue-700"}`}>
                    {line.role === "you" ? name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase() : <AudioLines size={14} />}
                  </div>
                  <div className={`max-w-[85%] ${line.role === "you" ? "text-right" : ""}`}>
                    <p className="mb-1.5 text-[10px] text-slate-500">{line.speaker}</p>
                    <div className={`rounded-2xl px-3.5 py-3 text-[13px] leading-6 ${line.role === "you" ? "rounded-tr-md bg-blue-50 text-slate-800" : "rounded-tl-md border border-slate-200 bg-slate-50 text-slate-700"}`}>
                      {line.text}
                    </div>
                  </div>
                </div>
              ))}
              {interimText && (
                <div className="ml-auto max-w-[85%] rounded-2xl bg-blue-50/60 px-3.5 py-3 text-[13px] italic text-slate-500">
                  {interimText}
                </div>
              )}
              {voiceState === "thinking" && (
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><AudioLines size={14} /></div>
                  <div className="flex gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
                  </div>
                </div>
              )}
            </div>

            {started && (
              <div className="border-t border-slate-200 px-4 py-4 sm:px-6">
                {voiceError && <p role="alert" className="mb-3 text-center text-xs text-rose-700">{voiceError}</p>}
                <div className="flex flex-col items-center">
                  <button
                    onClick={toggleListening}
                    disabled={!voiceSupported || voiceState === "thinking"}
                    aria-label={voiceState === "listening" ? "Stop recording" : "Start speaking"}
                    className={`flex h-14 w-14 items-center justify-center rounded-full text-white transition ${
                      voiceState === "listening" ? "bg-rose-600 hover:bg-rose-700" : "bg-blue-600 hover:bg-blue-700"
                    } disabled:cursor-not-allowed disabled:bg-slate-300`}
                  >
                    {voiceState === "listening" ? <MicOff size={20} /> : <Mic size={20} />}
                  </button>
                  <p className="mt-2 text-xs font-medium text-slate-700">
                    {voiceState === "listening" ? "Listening — tap to finish" : voiceState === "speaking" ? "AI Buddy is speaking…" : voiceState === "thinking" ? "Thinking…" : "Tap the microphone to answer"}
                  </p>
                  {voiceState === "speaking" && (
                    <button onClick={() => speak(lines[lines.length - 1]?.text ?? "")} className="mt-2 flex items-center gap-1 text-[10px] text-slate-500 hover:text-blue-700">
                      <RotateCcw size={11} /> Repeat voice response
                    </button>
                  )}
                  {!voiceSupported && <p className="mt-2 text-center text-[10px] text-slate-500">Use Chrome or Edge and allow microphone access for voice input.</p>}
                </div>
              </div>
            )}
          </section>

          <aside className="space-y-4">
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <Target size={14} className="text-slate-500" />
                <h2 className="text-[11px] font-medium uppercase tracking-wide text-slate-600">Today’s topic</h2>
              </div>
              <p className="text-sm font-medium text-slate-900">{topic.title}</p>
              <p className="mt-2 text-xs leading-5 text-slate-600">{topic.explanation}</p>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <CircleHelp size={14} className="text-slate-500" />
                <h2 className="text-[11px] font-medium uppercase tracking-wide text-slate-600">Questions to explore</h2>
              </div>
              <ul className="space-y-3 text-xs leading-5 text-slate-600">
                <li className="border-l border-blue-200 pl-3">{topic.question}</li>
                <li className="border-l border-slate-200 pl-3">Can you teach this idea back in your own words?</li>
              </ul>
            </section>

            <section className="rounded-xl border border-slate-200 bg-[#f7f8fa] p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-800"><Check size={14} className="text-blue-600" /> How peer rounds work</div>
              <p className="mt-2 text-xs leading-5 text-slate-600">When students are available, each person teaches a short idea. AI Buddy then checks what the others understood.</p>
            </section>
          </aside>
        </div>

        <footer className="mt-4 flex items-center justify-between px-1 text-[10px] text-slate-500">
          <span className="flex items-center gap-1.5"><Sparkles size={11} /> Talk it through. Learn it together.</span>
          <button onClick={onLeave} className="hidden items-center gap-1 hover:text-slate-700 sm:flex"><ArrowLeft size={11} /> Change subject</button>
        </footer>
      </div>
    </main>
  );
}
