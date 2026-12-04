import { createFileRoute } from "@tanstack/react-router";

import { AppShell } from "@/components/mq/app-shell";
import { SavedPrompts } from "@/components/mq/saved-prompts";

export const Route = createFileRoute("/_authenticated/automations")({
  head: () => ({
    meta: [
      { title: "Automations — ManuQube Copilot" },
      { name: "description", content: "Save the jobs you repeat and let ManuQube Copilot run them with one tap." },
      { property: "og:title", content: "Automations — ManuQube Copilot" },
      { property: "og:description", content: "Save the jobs you repeat and let ManuQube Copilot run them with one tap." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Automations,
});

const TEMPLATES = [
  { name: "Morning shortage check", hint: "", module: "WMS" as const, instruction: "List every material that will run out before its next receipt and propose replenishment orders for them." },
  { name: "Orders at risk", hint: "", module: "OMS" as const, instruction: "Show the customer orders at risk or late, explain the cause of each, and suggest what to do." },
  { name: "Hold follow-up", hint: "", module: "QMS" as const, instruction: "List every lot on hold, the work orders and customer orders it blocks, and how long each has been waiting." },
  { name: "Daily summary", hint: "", module: "MES" as const, instruction: "Give me today's factory summary: lines, work orders in progress, holds and orders at risk." },
];

function Automations() {
  return (
    <AppShell title="Automations">
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight">Automations</h2>
          <p className="mt-1 mb-6 max-w-2xl text-sm text-muted-foreground">
            Save a job once, then run it with one tap. Copilot does the checking and brings any change to you for approval.
          </p>
          <SavedPrompts kind="automation" templates={TEMPLATES} />
        </div>
      </main>
    </AppShell>
  );
}
