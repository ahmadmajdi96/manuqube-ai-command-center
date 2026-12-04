import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { AppShell } from "@/components/mq/app-shell";
import { ApprovalCard } from "@/components/mq/message-parts";
import { ModuleChip } from "@/components/mq/module-chip";
import { MODULES, type ModuleCode } from "@/lib/mq/modules";
import { approvalsQuery, pulseQuery } from "@/lib/mq/queries";

export const Route = createFileRoute("/_authenticated/approvals")({
  head: () => ({
    meta: [
      { title: "Approvals — ManuQube Copilot" },
      { name: "description", content: "Every change Copilot proposes waits here for your decision, with a record of what was done." },
      { property: "og:title", content: "Approvals — ManuQube Copilot" },
      { property: "og:description", content: "Every change Copilot proposes waits here for your decision." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Approvals,
});

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const asModule = (code: string): ModuleCode => MODULES.find((m) => m.code === code)?.code ?? "MES";

function Approvals() {
  const approvals = useQuery(approvalsQuery);
  const pulse = useQuery(pulseQuery);
  const all = approvals.data ?? [];
  const pending = all.filter((a) => a.status === "pending");
  const decided = all.filter((a) => a.status !== "pending");

  return (
    <AppShell title="Approvals">
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-5xl gap-10 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold tracking-tight">Waiting for you</h2>
            <p className="mt-1 text-sm text-muted-foreground">Copilot never changes factory data on its own. Each change waits here until you decide.</p>
            <div className="mt-5 space-y-3">
              {approvals.isLoading && <p role="status" className="text-sm text-muted-foreground">Loading…</p>}
              {approvals.isSuccess && pending.length === 0 && (
                <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
                  Nothing is waiting.{" "}
                  <Link to="/app" search={{}} className="text-brand-ink underline-offset-4 hover:underline">
                    Ask Copilot to change something
                  </Link>{" "}
                  and it will show up here.
                </p>
              )}
              {pending.map((a) => (
                <ApprovalCard key={a.id} part={{ kind: "approval", id: a.id, title: a.title, summary: a.summary, facts: a.facts }} />
              ))}
            </div>

            {decided.length > 0 && (
              <>
                <h2 className="mt-10 text-lg font-semibold tracking-tight">Decided</h2>
                <ul className="mt-3 divide-y rounded-xl border bg-card">
                  {decided.map((a) => (
                    <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 p-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{a.title}</p>
                        <p className="mt-0.5 text-sm text-muted-foreground">{a.status === "approved" ? (a.result ?? a.summary) : "Nothing was changed."}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{when(a.decided_at ?? a.created_at)}</p>
                      </div>
                      <span className={`label-mono h-fit rounded-full border px-2 py-0.5 ${a.status === "approved" ? "text-success" : "text-muted-foreground"}`}>
                        {a.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <aside aria-label="Activity trail">
            <p className="label-mono text-muted-foreground">Activity trail</p>
            <ol className="mt-3 space-y-3">
              {pulse.isSuccess && pulse.data.events.length === 0 && <li className="text-sm text-muted-foreground">Approved changes are recorded here.</li>}
              {(pulse.data?.events ?? []).map((e) => (
                <li key={e.id} className="text-sm">
                  <ModuleChip code={asModule(e.module)} />
                  <p className="mt-1">{e.summary}</p>
                  <p className="text-xs text-muted-foreground">{when(e.created_at)}</p>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      </main>
    </AppShell>
  );
}
