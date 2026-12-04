import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUp, Captions, MessageSquareText, Mic, PhoneOff, Square, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import greeting from "@/assets/copilot-listening.mp3.asset.json";
import { BrandLockup } from "@/components/mq/brand";
import { ApprovalCard } from "@/components/mq/message-parts";
import { ThemeToggle } from "@/components/mq/theme-toggle";
import { VoiceBars, VoiceOrb, type VoiceState } from "@/components/mq/voice-orb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authedFetch, streamChat } from "@/lib/mq/chat-client";
import type { Part } from "@/lib/mq/types";
import { recordingToWav } from "@/lib/mq/voice-audio";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/voice")({
  head: () => ({
    meta: [
      { title: "Voice mode — ManuQube Copilot" },
      { name: "description", content: "Talk to ManuQube Copilot hands-free on the shop floor, with live captions and spoken confirmations." },
      { property: "og:title", content: "Voice mode — ManuQube Copilot" },
      { property: "og:description", content: "Talk to ManuQube Copilot hands-free on the shop floor, with live captions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VoiceMode,
});

type Turn = { who: "you" | "copilot"; text: string };
type Approval = Extract<Part, { kind: "approval" }>;

const GREETING = "I'm listening. What do you need on the floor?";
const TRY_SAYING = ["“Put lot LT-2084 on hold”", "“What's running on Line 2?”", "“Read me today's shortages”", "“Which orders are at risk?”"];
const LABEL: Record<VoiceState, string> = {
  idle: "Tap to talk",
  listening: "Listening…",
  thinking: "Working on it…",
  speaking: "Copilot is speaking",
};

function VoiceMode() {
  const queryClient = useQueryClient();
  const [state, setState] = useState<VoiceState>("idle");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);

  // Everything the audio loop needs lives in refs so callbacks never see stale values.
  const session = useRef(0); // bumping it cancels whatever is in flight
  const handsFree = useRef(false);
  const mutedRef = useRef(false);
  const convRef = useRef<string | undefined>(undefined);
  const mic = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const meter = useRef<number | undefined>(undefined);
  const player = useRef<HTMLAudioElement | null>(null);
  mutedRef.current = muted;

  const stopListening = () => {
    window.clearInterval(meter.current);
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
  };
  const silence = () => {
    player.current?.pause();
    player.current = null;
  };
  const halt = () => {
    session.current += 1;
    handsFree.current = false;
    window.clearInterval(meter.current);
    if (recorder.current && recorder.current.state !== "inactive") {
      recorder.current.ondataavailable = null;
      recorder.current.onstop = null;
      recorder.current.stop();
    }
    silence();
    setState("idle");
  };

  useEffect(
    () => () => {
      halt();
      mic.current?.getTracks().forEach((t) => t.stop());
      void audioCtx.current?.close();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const play = (src: string, id: number, revoke: boolean) =>
    new Promise<void>((resolve) => {
      const audio = new Audio(src);
      player.current = audio;
      audio.muted = mutedRef.current;
      const done = () => {
        if (revoke) URL.revokeObjectURL(src);
        resolve();
      };
      audio.onended = done;
      audio.onerror = done;
      audio.onpause = () => {
        if (!audio.ended) done();
      };
      void audio.play().catch(() => {
        if (session.current === id) setNote("Sound couldn't start. Tap the orb to continue.");
        done();
      });
    });

  const speak = async (text: string, id: number) => {
    setState("speaking");
    if (mutedRef.current) {
      // Muted: nothing is spoken, so leave the caption up for a reading pause instead.
      await new Promise((r) => window.setTimeout(r, Math.min(6000, 1200 + text.length * 35)));
      return;
    }
    try {
      const response = await authedFetch("/api/voice/speak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
      if (!response.ok) throw new Error("speech failed");
      const url = URL.createObjectURL(await response.blob());
      if (session.current !== id) return void URL.revokeObjectURL(url);
      await play(url, id, true);
    } catch {
      if (session.current === id) setNote("Copilot's voice is unavailable right now, so the reply is shown as text.");
    }
  };

  const respond = async (text: string, id: number) => {
    setState("thinking");
    setTurns((prev) => [...prev, { who: "you", text }]);
    let reply = "";
    let failed: string | null = null;
    await streamChat({ ...(convRef.current ? { conversationId: convRef.current } : {}), text, mode: "plan", scope: [], voice: true }, (event) => {
      if (event.t === "conv") {
        convRef.current = event.id;
        setConversationId(event.id);
      } else if (event.t === "delta") reply += event.text;
      else if (event.t === "part" && event.part.kind === "approval") {
        const approval = event.part;
        setApprovals((prev) => [approval, ...prev]);
      } else if (event.t === "error") failed = event.message;
    });
    void queryClient.invalidateQueries({ queryKey: ["approvals"] });
    void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    void queryClient.invalidateQueries({ queryKey: ["pulse"] });
    if (session.current !== id) return;
    reply = reply.trim();
    if (!reply) {
      setNote(failed ?? "Copilot didn't answer. Please try again.");
      setState("idle");
      return;
    }
    setTurns((prev) => [...prev, { who: "copilot", text: reply }]);
    await speak(reply, id);
    if (session.current !== id) return;
    if (handsFree.current) void listen(id);
    else setState("idle");
  };

  const listen = async (id: number) => {
    const stream = mic.current;
    if (!stream) return setState("idle");
    const ctx = (audioCtx.current ??= new AudioContext());
    if (ctx.state === "suspended") await ctx.resume();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    const source = ctx.createMediaStreamSource(stream);
    source.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);

    const rec = new MediaRecorder(stream);
    recorder.current = rec;
    const chunks: Blob[] = [];
    let heard = false;
    const started = Date.now();
    let lastLoud = started;

    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    rec.onstop = async () => {
      window.clearInterval(meter.current);
      source.disconnect();
      if (session.current !== id) return;
      if (!heard) {
        handsFree.current = false;
        return setState("idle");
      }
      setState("thinking");
      try {
        const recording = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        let blob: Blob;
        try {
          blob = await recordingToWav(recording, ctx);
        } catch {
          throw new Error("The microphone recording couldn't be read. Please try again, or use another browser.");
        }
        if (session.current !== id) return;
        const response = await authedFetch("/api/voice/transcribe", { method: "POST", headers: { "content-type": blob.type }, body: blob });
        const data = (await response.json()) as { text?: string; error?: string };
        if (session.current !== id) return;
        if (!response.ok) throw new Error(data.error);
        if (data.text) return void respond(data.text, id);
        void listen(id);
      } catch (error) {
        if (session.current !== id) return;
        setNote(error instanceof Error && error.message ? error.message : "Copilot couldn't hear that. Please try again.");
        handsFree.current = false;
        setState("idle");
      }
    };
    rec.start();
    setState("listening");

    // Stop by itself once the person has spoken and then paused, or if nobody speaks.
    meter.current = window.setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const v of samples) sum += ((v - 128) / 128) ** 2;
      const now = Date.now();
      if (Math.sqrt(sum / samples.length) > 0.035) {
        heard = true;
        lastLoud = now;
      }
      if ((heard && now - lastLoud > 1400) || (!heard && now - started > 9000) || now - started > 45_000) stopListening();
    }, 100);
  };

  const start = async () => {
    setNote(null);
    const id = ++session.current;
    if (!mic.current) {
      try {
        mic.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      } catch {
        setNote("Copilot needs your microphone. Allow it in your browser, or type your request below.");
        return;
      }
    }
    if (session.current !== id) return;
    handsFree.current = true;
    if (turns.length === 0) {
      setTurns([{ who: "copilot", text: GREETING }]);
      setState("speaking");
      await play(greeting.url, id, false);
      if (session.current !== id) return;
    }
    void listen(id);
  };

  const onOrb = () => {
    if (state === "idle") void start();
    else if (state === "listening") stopListening();
    else halt();
  };
  const onTyped = (e: FormEvent) => {
    e.preventDefault();
    const text = typed.trim();
    if (!text || state === "thinking") return;
    halt();
    setTyped("");
    setNote(null);
    void respond(text, ++session.current);
  };

  const latest = turns.at(-1);
  const started = turns.length > 0;

  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-blueprint [mask-image:radial-gradient(ellipse_at_50%_40%,black,transparent_70%)]" />

      <header className="relative flex h-14 items-center gap-2 px-3 sm:px-6">
        <Button asChild variant="ghost" size="sm">
          <Link to="/app" search={conversationId ? { c: conversationId } : {}}>
            <ArrowLeft /> <span className="hidden sm:inline">{conversationId ? "Continue in chat" : "Back to chat"}</span>
          </Link>
        </Button>
        <BrandLockup className="mx-auto" />
        <ThemeToggle />
      </header>

      <div className="relative mx-auto grid w-full max-w-6xl flex-1 gap-8 px-4 pb-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="flex min-w-0 flex-col items-center justify-center text-center">
          <button
            type="button"
            onClick={onOrb}
            aria-label={state === "idle" ? "Start talking" : state === "listening" ? "Finish speaking" : "Stop"}
            className="rounded-full outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
          >
            <VoiceOrb state={state} className="w-64 sm:w-80" />
          </button>

          <p role="status" className="label-mono mt-2 text-brand-ink">
            {LABEL[state]}
          </p>
          <div className="mt-3">
            <VoiceBars active={state === "listening" || (state === "speaking" && !muted)} />
          </div>
          {note && <p role="alert" className="mt-1 max-w-md text-sm text-muted-foreground">{note}</p>}

          <div className="mt-4 flex min-h-28 w-full max-w-xl flex-col items-center justify-start">
            {!started ? (
              <>
                <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Talk to the factory.</h1>
                <p className="mt-2 text-muted-foreground">Hands-free for the shop floor. Tap the orb, say what you need, and pause when you're done.</p>
              </>
            ) : captions && latest ? (
              <div key={turns.length} className="animate-rise">
                <p className="label-mono text-muted-foreground">{latest.who === "you" ? "You" : "Copilot"}</p>
                <p className={cn("mt-1.5 text-xl leading-snug font-medium text-balance sm:text-2xl", latest.who === "you" && "text-muted-foreground")}>
                  {latest.text}
                </p>
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex max-w-full flex-wrap items-center justify-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-12 rounded-full bg-card"
              aria-label={muted ? "Unmute Copilot voice" : "Mute Copilot voice"}
              aria-pressed={muted}
              onClick={() => {
                setMuted((value) => !value);
                if (player.current) player.current.muted = !muted;
              }}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </Button>
            <Button type="button" className="h-12 rounded-full px-6 text-[15px] shadow-brand" onClick={onOrb}>
              {state === "idle" ? <Mic /> : <Square />}
              {state === "idle" ? (started ? "Talk again" : "Start talking") : state === "listening" ? "Done speaking" : "Stop"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-12 rounded-full bg-card"
              aria-label={captions ? "Hide captions" : "Show captions"}
              aria-pressed={captions}
              onClick={() => setCaptions((value) => !value)}
            >
              <Captions />
            </Button>
            <Button asChild variant="destructive" size="icon" className="size-12 rounded-full" aria-label="End voice mode">
              <Link to="/app" search={conversationId ? { c: conversationId } : {}}>
                <PhoneOff />
              </Link>
            </Button>
          </div>

          <form onSubmit={onTyped} className="mt-5 flex w-full max-w-md items-center gap-2">
            <Input aria-label="Type instead of talking" placeholder="Or type it here" value={typed} maxLength={500} onChange={(e) => setTyped(e.target.value)} className="h-10 bg-card" />
            <Button type="submit" size="icon" aria-label="Send typed request" disabled={!typed.trim() || state === "thinking"} className="shrink-0 rounded-full">
              <ArrowUp />
            </Button>
          </form>
          <p className="mt-4 text-xs text-muted-foreground">Eddie · Natural male voice · Powered by ElevenLabs</p>
        </section>

        <aside className="flex flex-col gap-4 lg:py-6">
          {approvals.length > 0 && (
            <div className="space-y-3">
              {approvals.map((a) => (
                <ApprovalCard key={a.id} part={a} />
              ))}
            </div>
          )}
          {!started && (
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
          )}
          <div className="flex min-h-40 flex-1 flex-col rounded-2xl border bg-card/80 p-4 backdrop-blur-sm">
            <p className="label-mono flex items-center gap-2 text-muted-foreground">
              <MessageSquareText className="size-3.5" /> Transcript
            </p>
            {turns.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">What you and Copilot say appears here, and is saved so you can continue in chat.</p>
            ) : (
              <ol className="mt-3 space-y-3 overflow-y-auto text-sm">
                {turns.map((t, i) => (
                  <li key={i} className="animate-rise">
                    <span className={cn("label-mono", t.who === "you" ? "text-muted-foreground" : "text-brand-ink")}>{t.who === "you" ? "You" : "Copilot"}</span>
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
