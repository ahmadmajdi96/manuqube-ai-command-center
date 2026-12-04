import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Captions,
  MessageSquareText,
  Pause,
  PhoneOff,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { BrandLockup } from "@/components/mq/brand";
import { ModuleChip } from "@/components/mq/module-chip";
import { ThemeToggle } from "@/components/mq/theme-toggle";
import { VoiceBars, VoiceOrb, type VoiceState } from "@/components/mq/voice-orb";
import { Button } from "@/components/ui/button";
import type { ModuleCode } from "@/lib/mq/modules";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/voice")({
  head: () => ({
    meta: [
      { title: "Voice mode — ManuQube Copilot" },
      {
        name: "description",
        content:
          "Talk to ManuQube Copilot hands-free on the shop floor, with live captions and spoken confirmations.",
      },
      { property: "og:title", content: "Voice mode — ManuQube Copilot" },
      {
        property: "og:description",
        content: "Talk to ManuQube Copilot hands-free on the shop floor, with live captions.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VoiceMode,
});

type Turn = { who: "you" | "copilot"; text: string; modules?: ModuleCode[] };

// A scripted sample conversation; Copilot's replies use the browser's speech voice.
const SCRIPT: Turn[] = [
  { who: "copilot", text: "I'm listening. What do you need on the floor?" },
  { who: "you", text: "Line three just flagged a bad lot. Put LT-2084 on hold." },
  {
    who: "copilot",
    text: "Holding LT-2084 will block 480 kilos and pause work order 4417. Shall I go ahead?",
    modules: ["QMS", "WMS", "MES"],
  },
  { who: "you", text: "Yes, go ahead, and tell planning." },
  {
    who: "copilot",
    text: "Done. The lot is on hold and the planner has a new schedule proposal to review.",
    modules: ["QMS", "APS"],
  },
  { who: "you", text: "Which orders are affected?" },
  {
    who: "copilot",
    text: "Two: Hartmann, due Tuesday, and Bluefield Pumps, due Wednesday. I've flagged both.",
    modules: ["OMS"],
  },
];

const TRY_SAYING = [
  "“Put lot LT-2084 on hold”",
  "“What's running on Line 2?”",
  "“Read me today's shortages”",
  "“Who can approve a release?”",
];

const LABEL: Record<VoiceState, string> = {
  idle: "Tap to start talking",
  listening: "Listening…",
  thinking: "Working on it…",
  speaking: "Copilot is speaking",
};

function VoiceMode() {
  const [turn, setTurn] = useState(-1);
  const [thinking, setThinking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const started = turn >= 0;
  const finished = turn >= SCRIPT.length;
  const current = started && !finished ? SCRIPT[turn] : undefined;

  // Copilot's turns wait for speech to finish; pausing or muting restarts the current spoken line cleanly.
  useEffect(() => {
    if (!current || paused) return;

    if (current.who === "you") {
      const timer = window.setTimeout(
        () => {
          if (thinking) {
            setThinking(false);
            setTurn((value) => value + 1);
          } else {
            setThinking(true);
          }
        },
        thinking ? 1300 : 2600,
      );
      return () => window.clearTimeout(timer);
    }

    let advanceTimer: number | undefined;
    const speechSupported = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

    if (muted || !speechSupported) {
      if (!muted)
        setVoiceNote(
          "This browser cannot play speech, so the conversation will continue as captions.",
        );
      const readingTime = Math.min(10000, Math.max(3200, current.text.split(/\s+/).length * 430));
      advanceTimer = window.setTimeout(() => setTurn((value) => value + 1), readingTime);
      return () => window.clearTimeout(advanceTimer);
    }

    let active = true;
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(current.text);
    const voice = synth.getVoices().find((item) => item.lang.toLowerCase().startsWith("en"));
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? "en-US";
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.volume = 1;

    utterance.onstart = () => {
      if (active) setVoiceNote(null);
    };
    utterance.onend = () => {
      if (active) advanceTimer = window.setTimeout(() => setTurn((value) => value + 1), 550);
    };
    utterance.onerror = (event) => {
      if (!active || event.error === "canceled" || event.error === "interrupted") return;
      setVoiceNote("Your browser blocked voice playback. Pause, then Resume to try again.");
      const readingTime = Math.min(10000, Math.max(3200, current.text.split(/\s+/).length * 430));
      advanceTimer = window.setTimeout(() => setTurn((value) => value + 1), readingTime);
    };

    utteranceRef.current = utterance;
    synth.cancel();
    synth.speak(utterance);

    return () => {
      active = false;
      if (advanceTimer !== undefined) window.clearTimeout(advanceTimer);
      if (utteranceRef.current === utterance) {
        utteranceRef.current = null;
        synth.cancel();
      }
    };
  }, [current, paused, muted, thinking]);

  // Never leave a spoken line playing after leaving voice mode.
  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const start = () => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();
    }
    setVoiceNote(null);
    setThinking(false);
    setTurn(0);
    setPaused(false);
  };

  const state: VoiceState =
    paused || !started || finished
      ? "idle"
      : current?.who === "you"
        ? thinking
          ? "thinking"
          : "listening"
        : "speaking";
  const said = started ? SCRIPT.slice(0, Math.min(turn + 1, SCRIPT.length)) : [];
  const latest = said.at(-1);
  const status = finished ? "Conversation finished" : paused ? "Paused" : LABEL[state];

  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-blueprint [mask-image:radial-gradient(ellipse_at_50%_40%,black,transparent_70%)]" />

      <header className="relative flex h-14 items-center gap-2 px-3 sm:px-6">
        <Button asChild variant="ghost" size="sm">
          <Link to="/app">
            <ArrowLeft /> <span className="hidden sm:inline">Back to chat</span>
          </Link>
        </Button>
        <BrandLockup className="mx-auto" />
        <ThemeToggle />
      </header>

      <div className="relative mx-auto grid w-full max-w-6xl flex-1 gap-8 px-4 pb-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="flex flex-col items-center justify-center text-center">
          <button
            type="button"
            onClick={started && !finished ? () => setPaused((p) => !p) : start}
            aria-label={
              started && !finished
                ? paused
                  ? "Resume conversation"
                  : "Pause conversation"
                : "Start conversation"
            }
            className="rounded-full outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
          >
            <VoiceOrb state={state} className="w-64 sm:w-80" />
          </button>

          <p role="status" className="label-mono mt-2 text-brand-ink">
            {status}
          </p>
          <div className="mt-3">
            <VoiceBars active={!muted && (state === "listening" || state === "speaking")} />
          </div>
          {voiceNote && <p className="mt-1 max-w-md text-xs text-muted-foreground">{voiceNote}</p>}

          <div className="mt-4 flex min-h-28 max-w-xl flex-col items-center justify-start">
            {!started ? (
              <>
                <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                  Talk to the factory.
                </h1>
                <p className="mt-2 text-muted-foreground">
                  Hands-free for the shop floor. Start a sample conversation to see how it feels.
                </p>
              </>
            ) : captions && latest ? (
              <div key={turn} className="animate-rise">
                <p className="label-mono text-muted-foreground">
                  {latest.who === "you" ? "You" : "Copilot"}
                </p>
                <p
                  className={cn(
                    "mt-1.5 text-xl leading-snug font-medium text-balance sm:text-2xl",
                    latest.who === "you" && "text-muted-foreground",
                  )}
                >
                  {latest.text}
                </p>
                {latest.modules && (
                  <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                    {latest.modules.map((c) => (
                      <ModuleChip key={c} code={c} />
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-12 rounded-full bg-card"
              aria-label={muted ? "Unmute Copilot voice" : "Mute Copilot voice"}
              aria-pressed={muted}
              onClick={() => {
                setVoiceNote(null);
                setMuted((value) => !value);
              }}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </Button>
            {!started || finished ? (
              <Button
                type="button"
                className="h-12 rounded-full px-6 text-[15px] shadow-brand"
                onClick={start}
              >
                <Play /> {finished ? "Play it again" : "Start sample conversation"}
              </Button>
            ) : (
              <Button
                type="button"
                className="h-12 rounded-full px-6 text-[15px] shadow-brand"
                onClick={() => setPaused((p) => !p)}
              >
                {paused ? <Play /> : <Pause />} {paused ? "Resume" : "Pause"}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-12 rounded-full bg-card"
              aria-label={captions ? "Hide captions" : "Show captions"}
              aria-pressed={captions}
              onClick={() => setCaptions((c) => !c)}
            >
              <Captions />
            </Button>
            <Button
              asChild
              variant="destructive"
              size="icon"
              className="size-12 rounded-full"
              aria-label="End voice mode"
            >
              <Link to="/app">
                <PhoneOff />
              </Link>
            </Button>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Preview: scripted replies spoken by your browser. Your microphone is not used.
          </p>
        </section>

        <aside className="flex flex-col gap-4 lg:py-6">
          <div className="rounded-2xl border bg-card/80 p-4 backdrop-blur-sm">
            <p className="label-mono text-muted-foreground">Try saying</p>
            <ul className="mt-3 space-y-2">
              {TRY_SAYING.map((line) => (
                <li key={line} className="rounded-lg bg-surface-inset px-3 py-2 text-sm">
                  {line}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex min-h-40 flex-1 flex-col rounded-2xl border bg-card/80 p-4 backdrop-blur-sm">
            <p className="label-mono flex items-center gap-2 text-muted-foreground">
              <MessageSquareText className="size-3.5" /> Transcript
            </p>
            {said.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                What you and Copilot say appears here, ready to continue in chat.
              </p>
            ) : (
              <ol className="mt-3 space-y-3 overflow-y-auto text-sm">
                {said.map((t, i) => (
                  <li key={i} className="animate-rise">
                    <span
                      className={cn(
                        "label-mono",
                        t.who === "you" ? "text-muted-foreground" : "text-brand-ink",
                      )}
                    >
                      {t.who === "you" ? "You" : "Copilot"}
                    </span>
                    <p className="mt-0.5">{t.text}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
