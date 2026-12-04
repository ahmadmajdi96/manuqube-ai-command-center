import { createFileRoute, Link } from "@tanstack/react-router";
import { AudioLines, BookOpenText, CalendarClock, LogOut, Menu, MessageSquareText, Plus, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { BrandLockup, BrandMark } from "@/components/mq/brand";
import { Composer } from "@/components/mq/composer";
import { MessagePart } from "@/components/mq/message-parts";
import { ModuleChip, modStyle } from "@/components/mq/module-chip";
import { ThemeToggle } from "@/components/mq/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { respond, type ChatMessage, type Mode } from "@/lib/mq/demo";
import { MODULES, type ModuleCode } from "@/lib/mq/modules";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app")({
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

const RECENT = [
  { group: "Today", items: ["Quality hold on LT-2084", "Line 3 schedule for week 50"] },
  { group: "Yesterday", items: ["Seal kit shortage", "Night shift what-if", "Change EC-311 sign-off"] },
];
const SOON = [
  { icon: CalendarClock, label: "Automations" },
  { icon: ShieldCheck, label: "Approvals" },
  { icon: BookOpenText, label: "Command library" },
];
const AUTOMATIONS = [
  { name: "Morning shortage check", when: "Every day · 06:00", module: "WMS" as const, live: true },
  { name: "Hold → reschedule → notify", when: "When a lot is held", module: "QMS" as const, live: true },
  { name: "Weekly schedule draft", when: "Fridays · 15:00", module: "APS" as const, live: false },
];

function SidebarBody({ name, onNew }: { name: string; onNew: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-5 pb-4">
        <BrandLockup />
      </div>
      <div className="px-3">
        <Button type="button" variant="outline" className="w-full justify-start bg-card" onClick={onNew}>
          <Plus /> New conversation
        </Button>
      </div>
      <nav className="mt-4 space-y-0.5 px-3 text-sm">
        <span className="flex items-center gap-2.5 rounded-lg bg-sidebar-accent px-2.5 py-2 font-medium">
          <MessageSquareText className="size-4 text-brand-ink" /> Agent chat
        </span>
        <Link to="/voice" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-sidebar-accent">
          <AudioLines className="size-4" /> Voice mode
        </Link>
        {SOON.map((item) => (
          <span key={item.label} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-muted-foreground">
            <item.icon className="size-4" /> {item.label}
            <span className="label-mono ml-auto rounded border px-1.5 py-0.5 text-[9px]">Soon</span>
          </span>
        ))}
      </nav>
      <div className="mt-5 min-h-0 flex-1 overflow-y-auto px-3">
        {RECENT.map((g) => (
          <div key={g.group} className="mb-4">
            <p className="label-mono px-2.5 pb-1.5 text-muted-foreground">{g.group}</p>
            {g.items.map((title) => (
              <p key={title} className="truncate rounded-lg px-2.5 py-1.5 text-sm text-muted-foreground">
                {title}
              </p>
            ))}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2.5 border-t p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
          {name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="truncate text-xs text-muted-foreground">Quality lead · Plant 1</p>
        </div>
        <Button asChild variant="ghost" size="icon" aria-label="Sign out">
          <Link to="/">
            <LogOut />
          </Link>
        </Button>
      </div>
    </div>
  );
}

function Workspace() {
  const [name, setName] = useState("Guest");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>("plan");
  const [scope, setScope] = useState<ModuleCode[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const nextId = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("mq-user")?.split("@")[0]?.replace(/[._-]+/g, " ").trim();
      if (saved) setName(saved.charAt(0).toUpperCase() + saved.slice(1));
    } catch {
      // Keep the guest greeting.
    }
    return () => window.clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  const send = (text: string) => {
    const id = () => `m${nextId.current++}`;
    setMessages((prev) => [...prev, { id: id(), role: "user", parts: [{ kind: "text", text }] }]);
    setDraft("");
    setBusy(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setMessages((prev) => [...prev, { id: id(), role: "assistant", parts: respond(text, mode) }]);
      setBusy(false);
    }, 900);
  };
  const reset = () => {
    window.clearTimeout(timer.current);
    setMessages([]);
    setBusy(false);
    setDraft("");
    setMenuOpen(false);
  };
  const toggleScope = (code: ModuleCode) =>
    setScope((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));

  const shown = scope.length ? MODULES.filter((m) => scope.includes(m.code)) : MODULES;
  const suggestions = shown.flatMap((m) => m.prompts.map((p) => ({ code: m.code, text: p }))).filter((_, i) => scope.length > 0 || i % 2 === 0).slice(0, 6);

  return (
    <div className="flex h-dvh overflow-hidden">
      <aside className="hidden w-72 shrink-0 border-r bg-sidebar lg:block">
        <SidebarBody name={name} onNew={reset} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3 sm:px-5">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="Open menu" className="lg:hidden">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 bg-sidebar p-0">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <SidebarBody name={name} onNew={reset} />
            </SheetContent>
          </Sheet>
          <h1 className="min-w-0 truncate text-sm font-medium">
            {messages.length ? "Conversation with Copilot" : "New conversation"}
          </h1>
          <span className="label-mono ml-2 hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-muted-foreground sm:inline-flex">
            <span className="size-1.5 rounded-full bg-success" /> 9 modules connected
          </span>
          <div className="ml-auto flex items-center gap-1">
            <Button asChild variant="outline" size="sm" className="bg-card">
              <Link to="/voice">
                <AudioLines /> <span className="hidden sm:inline">Voice mode</span>
              </Link>
            </Button>
            <ThemeToggle />
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <main className="relative flex min-w-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
                {messages.length === 0 ? (
                  <div className="relative animate-rise pt-[6vh]">
                    <div className="pointer-events-none absolute -top-10 left-1/2 size-96 -translate-x-1/2 bg-glow" />
                    <BrandMark className="relative mx-auto h-14" />
                    <h2 className="relative mt-6 text-center text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                      Hello {name}. What should the factory do next?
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
                          onClick={() => send(s.text)}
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
                          <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-[15px] font-medium text-primary-foreground">
                            {m.parts.map((p, i) => (p.kind === "text" ? <span key={i}>{p.text}</span> : null))}
                          </div>
                        </li>
                      ) : (
                        <li key={m.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 animate-rise">
                          <BrandMark className="mt-0.5 h-6" />
                          <div className="space-y-3.5">
                            <p className="label-mono text-muted-foreground">ManuQube Copilot</p>
                            {m.parts.map((p, i) => (
                              <MessagePart key={i} part={p} onPick={send} />
                            ))}
                          </div>
                        </li>
                      ),
                    )}
                    {busy && (
                      <li role="status" aria-label="Copilot is working" className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
                        <BrandMark className="h-6" />
                        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                          {[0, 1, 2].map((i) => (
                            <span key={i} className="size-1.5 animate-dot rounded-full bg-primary" style={{ animationDelay: `${i * 0.15}s` }} />
                          ))}
                          <span className="ml-2">Checking the modules…</span>
                        </span>
                      </li>
                    )}
                  </ol>
                )}
                <div ref={endRef} className="h-4" />
              </div>
            </div>

            <div className="shrink-0 bg-linear-to-t from-background via-background to-transparent px-4 pt-2 pb-4 sm:px-6">
              <div className="mx-auto w-full max-w-3xl">
                <Composer value={draft} onChange={setDraft} onSend={send} busy={busy} mode={mode} onMode={setMode} scope={scope} onToggleScope={toggleScope} />
              </div>
            </div>
          </main>

          <aside className="hidden w-80 shrink-0 overflow-y-auto border-l bg-surface-inset/60 p-5 xl:block" aria-label="Factory pulse">
            <p className="label-mono text-muted-foreground">Factory pulse</p>
            <ul className="mt-3 grid grid-cols-3 gap-2">
              {MODULES.map((m) => (
                <li key={m.code} style={modStyle(m.code)} className="rounded-lg border bg-card px-2.5 py-2">
                  <p className="flex items-center gap-1.5 font-mono text-[11px] font-medium tracking-wider">
                    <span className="size-1.5 rounded-full bg-mod" /> {m.code}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">{m.role}</p>
                </li>
              ))}
            </ul>

            <p className="label-mono mt-7 text-muted-foreground">Waiting for you</p>
            <div className="mt-3 space-y-2">
              {[
                { title: "Release lot LT-2071", meta: "Quality disposition", code: "QMS" as const },
                { title: "Overtime on Line 2, Saturday", meta: "Schedule change", code: "APS" as const },
              ].map((a) => (
                <button key={a.title} type="button" onClick={() => send(`Tell me about: ${a.title}`)} className="w-full rounded-xl border bg-card p-3 text-left transition-colors hover:border-primary/60">
                  <ModuleChip code={a.code} />
                  <p className="mt-2 text-sm font-medium">{a.title}</p>
                  <p className="text-xs text-muted-foreground">{a.meta}</p>
                </button>
              ))}
            </div>

            <p className="label-mono mt-7 text-muted-foreground">Automations</p>
            <ul className="mt-3 space-y-2">
              {AUTOMATIONS.map((a) => (
                <li key={a.name} className="rounded-xl border bg-card p-3">
                  <div className="flex items-center gap-2">
                    <span className={cn("size-1.5 rounded-full", a.live ? "bg-success" : "bg-muted-foreground")} />
                    <p className="min-w-0 flex-1 truncate text-sm font-medium">{a.name}</p>
                    <ModuleChip code={a.module} />
                  </div>
                  <p className="mt-1 pl-3.5 text-xs text-muted-foreground">{a.when} · {a.live ? "Running" : "Paused"}</p>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-xs text-muted-foreground">Sample data for the preview.</p>
          </aside>
        </div>
      </div>
    </div>
  );
}
