import { createFileRoute } from "@tanstack/react-router";

import { AppShell } from "@/components/mq/app-shell";
import { ModuleChip } from "@/components/mq/module-chip";
import { SavedPrompts, useHandoff } from "@/components/mq/saved-prompts";
import { SLASH_COMMANDS } from "@/lib/mq/commands";

export const Route = createFileRoute("/_authenticated/commands")({
  head: () => ({
    meta: [
      { title: "Command library — ManuQube Copilot" },
      { name: "description", content: "Every shortcut ManuQube Copilot understands, plus the ones you add yourself." },
      { property: "og:title", content: "Command library — ManuQube Copilot" },
      { property: "og:description", content: "Every shortcut ManuQube Copilot understands, plus the ones you add yourself." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Commands,
});

const TEMPLATES = [
  { name: "/shortages", hint: "", module: "WMS" as const, instruction: "Show materials that run out before their next receipt" },
  { name: "/line2", hint: "", module: "MES" as const, instruction: "What is running on Line 2 and what is next?" },
  { name: "/late", hint: "", module: "OMS" as const, instruction: "Which customer orders will ship late and why?" },
];

function Commands() {
  const handoff = useHandoff();
  return (
    <AppShell title="Command library">
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight">Command library</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Type / in the chat to use any of these. Tap one to try it now.</p>

          <ul className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {SLASH_COMMANDS.map((c) => (
              <li key={c.name}>
                <button
                  type="button"
                  onClick={() => handoff(c.insert, false)}
                  className="h-full w-full rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/60"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-medium text-brand-ink">{c.name}</span>
                    <ModuleChip code={c.module} />
                  </span>
                  <span className="mt-2 block text-sm">{c.hint}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">“{c.insert}”</span>
                </button>
              </li>
            ))}
          </ul>

          <h3 className="mt-10 mb-4 text-lg font-semibold tracking-tight">Your own commands</h3>
          <SavedPrompts kind="command" templates={TEMPLATES} />
        </div>
      </main>
    </AppShell>
  );
}
