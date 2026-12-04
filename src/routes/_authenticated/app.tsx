import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AudioLines } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/mq/app-shell";
import { BrandMark } from "@/components/mq/brand";
import { Composer } from "@/components/mq/composer";
import { MessagePart } from "@/components/mq/message-parts";
import { ModuleChip, modStyle } from "@/components/mq/module-chip";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { streamChat } from "@/lib/mq/chat-client";
import { HANDOFF_KEY, type Handoff } from "@/lib/mq/commands";
import { MODULES, type ModuleCode } from "@/lib/mq/modules";
import { approvalsQuery, conversationsQuery, promptsQuery, pulseQuery } from "@/lib/mq/queries";
import type { ChatMessage, Mode, Part } from "@/lib/mq/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/app")({
  validateSearch: (s: Record<string, unknown>): { c?: string } => {
    const c = s["c"];
    return typeof c === "string" && /^[0-9a-f-]{36}$/.test(c) ? { c } : {};
  },
  head: () => ({
    meta: [
      { title: "Agent chat — ManuQube Copilot" },
      { name: "description", content: "Chat with ManuQube Copilot to plan, check and run work across every factory module." },
      { property: "og:title", content: "Agent chat — ManuQube Copilot" },
      { property: "og:description", content: "Chat with ManuQube Copilot to plan, check and run work across every factory module." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Workspace,
});

const LINE_TONE: Record<string, string> = { running: "bg-success", changeover: "bg-warning", stopped: "bg-destructive", idle: "bg-muted-foreground" };

function Workspace() {
  const { c } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [live, setLive] = useState<{ text: string; parts: Part[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>("plan");
  const [scope, setScope] = useState<ModuleCode[]>([]);
  const activeId = useRef<string | undefined>(undefined);
  const nextId = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  const conversations = useQuery(conversationsQuery);
  const approvals = useQuery(approvalsQuery);
  const prompts = useQuery(promptsQuery);
  const pulse = useQuery(pulseQuery);
  const title = conversations.data?.find((x) => x.id === c)?.title ?? (c ? "Conversation with Copilot" : "New conversation");

  // Opening a saved conversation loads it; the one being written right now is already on screen.
  useEffect(() => {
    if (c === activeId.current) return;
    activeId.current = c;
    setMessages([]);
    setLive(null);
    setLoading(false);
    if (!c) return;
    setLoading(true);
    void supabase
      .from("messages")
      .select("id,role,parts")
      .eq("conversation_id", c)
      .order("created_at")
      .then(({ data, error }) => {
        // Ignore a load that finished after the person moved to another conversation.
        if (activeId.current !== c) return;
        setLoading(false);
        if (error || !data) return void toast.error("That conversation couldn't be opened.");
        setMessages(data.map((m) => ({ id: m.id, role: m.role === "user" ? "user" : "assistant", parts: m.parts as Part[] })));
      });
  }, [c]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, live]);

  const send = async (text: string) => {
    if (busy) return;
    const id = () => `local-${nextId.current++}`;
    let startedIn = activeId.current;
    const acc: { text: string; parts: Part[] } = { text: "", parts: [] };
    setMessages((prev) => [...prev, { id: id(), role: "user", parts: [{ kind: "text", text }] }]);
    setDraft("");
    setBusy(true);
    setLive({ text: "", parts: [] });

    await streamChat({ ...(startedIn ? { conversationId: startedIn } : {}), text, mode, scope }, (event) => {
      if (event.t === "conv") {
        startedIn = event.id;
        activeId.current = event.id;
        void navigate({ search: { c: event.id }, replace: true });
        void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      } else if (event.t === "delta") {
        acc.text += event.text;
      } else if (event.t === "part") {
        acc.parts.push(event.part);
      } else if (event.t === "error") {
        toast.error(event.message);
      }
      if (activeId.current === startedIn) setLive({ text: acc.text, parts: [...acc.parts] });
    });

    const parts: Part[] = [...(acc.text.trim() ? [{ kind: "text" as const, text: acc.text.trim() }] : []), ...acc.parts];
    if (activeId.current === startedIn) {
      if (parts.length) setMessages((prev) => [...prev, { id: id(), role: "assistant", parts }]);
      setLive(null);
    }
    setBusy(false);
    void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    void queryClient.invalidateQueries({ queryKey: ["approvals"] });
  };

  // "Run" and "Use" buttons on other pages hand their text over once.
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    let handoff: Handoff | null = null;
    try {
      const raw = sessionStorage.getItem(HANDOFF_KEY);
      sessionStorage.removeItem(HANDOFF_KEY);
      handoff = raw ? (JSON.parse(raw) as Handoff) : null;
    } catch {
      // No handoff.
    }
    if (!handoff?.text) return;
    if (handoff.send) void sendRef.current(handoff.text);
    else setDraft(handoff.text);
  }, []);

  const toggleScope = (code: ModuleCode) =>
    setScope((prev) => (prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]));

  const shown = scope.length ? MODULES.filter((m) => scope.includes(m.code)) : MODULES;
  const suggestions = shown
    .flatMap((m) => m.prompts.map((p) => ({ code: m.code, text: p })))
    .filter((_, i) => scope.length > 0 || i % 2 === 0)
    .slice(0, 6);
  const extraCommands = (prompts.data ?? [])
    .filter((p) => p.kind === "command")
    .map((p) => ({ name: p.name, hint: p.hint, insert: p.instruction, module: p.module }));
  const waiting = (approvals.data ?? []).filter((a) => a.status === "pending");
  const automations = (prompts.data ?? []).filter((p) => p.kind === "automation");
  const empty = messages.length === 0 && !live && !loading;

  return (
    <AppShell
      title={title}
      activeConversation={c}
      actions={
        <Button asChild variant="outline" size="sm" className="bg-card">
          <Link to="/voice">
            <AudioLines /> <span className="hidden sm:inline">Voice mode</span>
          </Link>
        </Button>
      }
    >
      <main className="relative flex min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
            {loading && <p role="status" className="text-center text-sm text-muted-foreground">Opening conversation…</p>}
            {empty ? (
              <div className="relative animate-rise pt-[6vh]">
                <div className="pointer-events-none absolute -top-10 left-1/2 size-96 -translate-x-1/2 bg-glow" />
                <BrandMark className="relative mx-auto h-14" />
                <h2 className="relative mt-6 text-center text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                  Hello {user.name}. What should the factory do next?
                </h2>
                <p className="relative mt-3 text-center text-muted-foreground">
                  Pick where to work, then choose a starting point or write your own.
                </p>

                <div role="group" aria-label="Choose modules" className="relative mt-8 flex flex-wrap justify-center gap-2">
                  {MODULES.map((m) => {
                    const on = scope.includes(m.code);
                    return (
                      <button
                        key={m.code}
                        type="button"
                        style={modStyle(m.code)}
                        aria-pressed={on}
                        title={`${m.name} · ${m.role}`}
                        onClick={() => toggleScope(m.code)}
                        className={cn(
                          "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
                          on ? "border-mod bg-mod/18" : "bg-card hover:border-mod/60",
                        )}
                      >
                        <span className="size-2 rounded-full bg-mod" />
                        <span className="font-mono text-xs font-medium tracking-wider">{m.code}</span>
                        <span className="hidden text-muted-foreground sm:inline">{m.role}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="relative mt-8 grid gap-3 sm:grid-cols-2">
                  {suggestions.map((s) => (
                    <button
                      key={s.text}
                      type="button"
                      style={modStyle(s.code)}
                      onClick={() => void send(s.text)}
                      className="group rounded-xl border bg-card p-4 text-left transition-colors hover:border-mod/70"
                    >
                      <ModuleChip code={s.code} />
                      <p className="mt-2.5 text-sm font-medium">{s.text}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <ol className="space-y-7">
                {messages.map((m) =>
                  m.role === "user" ? (
                    <li key={m.id} className="flex justify-end animate-rise">
                      <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-[15px] font-medium whitespace-pre-wrap text-primary-foreground">
                        {m.parts.map((p, i) => (p.kind === "text" ? <span key={i}>{p.text}</span> : null))}
                      </div>
                    </li>
                  ) : (
                    <li key={m.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 animate-rise">
                      <BrandMark className="mt-0.5 h-6" />
                      <div className="space-y-3.5">
                        <p className="label-mono text-muted-foreground">ManuQube Copilot</p>
                        {m.parts.map((p, i) => (
                          <MessagePart key={i} part={p} onPick={(option) => void send(option)} />
                        ))}
                      </div>
                    </li>
                  ),
                )}
                {live && (
                  <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                    <BrandMark className="mt-0.5 h-6" />
                    <div className="space-y-3.5">
                      <p className="label-mono text-muted-foreground">ManuQube Copilot</p>
                      {live.text && <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{live.text}</p>}
                      {live.parts.map((p, i) => (
                        <MessagePart key={i} part={p} onPick={() => undefined} />
                      ))}
                      {busy && (
                        <span role="status" aria-label="Copilot is working" className="flex items-center gap-1.5 text-sm text-muted-foreground">
                          {[0, 1, 2].map((i) => (
                            <span key={i} className="size-1.5 animate-dot rounded-full bg-primary" style={{ animationDelay: `${i * 0.15}s` }} />
                          ))}
                          {!live.text && live.parts.length === 0 && <span className="ml-2">Checking the factory…</span>}
                        </span>
                      )}
                    </div>
                  </li>
                )}
              </ol>
            )}
            <div ref={endRef} className="h-4" />
          </div>
        </div>

        <div className="shrink-0 bg-linear-to-t from-background via-background to-transparent px-4 pt-2 pb-4 sm:px-6">
          <div className="mx-auto w-full max-w-3xl">
            <Composer
              value={draft}
              onChange={setDraft}
              onSend={(text) => void send(text)}
              busy={busy}
              mode={mode}
              onMode={setMode}
              scope={scope}
              onToggleScope={toggleScope}
              extraCommands={extraCommands}
            />
          </div>
        </div>
      </main>

      <aside className="hidden w-80 shrink-0 overflow-y-auto border-l bg-surface-inset/60 p-5 xl:block" aria-label="Factory pulse">
        <p className="label-mono text-muted-foreground">Factory pulse</p>
        <ul className="mt-3 grid grid-cols-2 gap-2">
          {(pulse.data?.lines ?? []).map((line) => (
            <li key={line.name} title={line.note} className="rounded-lg border bg-card px-2.5 py-2">
              <p className="flex items-center gap-1.5 text-xs font-medium">
                <span className={cn("size-1.5 rounded-full", LINE_TONE[line.status] ?? "bg-muted-foreground")} /> {line.name}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground capitalize">{line.status}</p>
            </li>
          ))}
        </ul>
        <dl className="mt-2 grid grid-cols-2 gap-2">
          <div className="rounded-lg border bg-card px-2.5 py-2">
            <dt className="text-[11px] text-muted-foreground">Lots on hold</dt>
            <dd className="text-lg font-semibold">{pulse.data?.holds.length ?? "–"}</dd>
          </div>
          <div className="rounded-lg border bg-card px-2.5 py-2">
            <dt className="text-[11px] text-muted-foreground">Orders at risk</dt>
            <dd className="text-lg font-semibold">{pulse.data?.risks.length ?? "–"}</dd>
          </div>
        </dl>

        <p className="label-mono mt-7 text-muted-foreground">Waiting for you</p>
        <div className="mt-3 space-y-2">
          {waiting.length === 0 && <p className="text-sm text-muted-foreground">Nothing needs your approval.</p>}
          {waiting.slice(0, 4).map((a) => (
            <Link key={a.id} to="/approvals" className="block rounded-xl border bg-card p-3 transition-colors hover:border-primary/60">
              <p className="text-sm font-medium">{a.title}</p>
              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{a.summary}</p>
            </Link>
          ))}
        </div>

        <p className="label-mono mt-7 text-muted-foreground">Automations</p>
        <ul className="mt-3 space-y-2">
          {automations.length === 0 && (
            <li className="text-sm text-muted-foreground">
              None yet.{" "}
              <Link to="/automations" className="text-brand-ink underline-offset-4 hover:underline">
                Create one
              </Link>
            </li>
          )}
          {automations.slice(0, 4).map((a) => (
            <li key={a.id} className="rounded-xl border bg-card p-3">
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 truncate text-sm font-medium">{a.name}</p>
                <ModuleChip code={a.module} />
              </div>
              <button type="button" disabled={busy} onClick={() => void send(a.instruction)} className="mt-1 text-xs text-brand-ink underline-offset-4 hover:underline disabled:opacity-50">
                Run now
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </AppShell>
  );
}
