import { Check, ChevronDown, CircleDashed, Loader2, ShieldCheck, X } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ModuleChip, modStyle } from "@/components/mq/module-chip";
import { Button } from "@/components/ui/button";
import { decideApprovalFn } from "@/lib/mq/approvals.functions";
import { approvalsQuery } from "@/lib/mq/queries";
import type { Part, Step } from "@/lib/mq/types";
import { cn } from "@/lib/utils";

function StepsCard({ title, steps }: { title: string; steps: Step[] }) {
  const [done, setDone] = useState(0);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDone(steps.length);
      return;
    }
    const timer = window.setInterval(() => {
      setDone((d) => {
        if (d >= steps.length) window.clearInterval(timer);
        return Math.min(d + 1, steps.length);
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [steps.length]);

  const finished = done >= steps.length;

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        {finished ? (
          <Check className="size-4 shrink-0 text-success" />
        ) : (
          <Loader2 className="size-4 shrink-0 animate-spin text-brand-ink" />
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{title}</span>
        <span className="label-mono shrink-0 text-muted-foreground">
          {Math.min(done, steps.length)}/{steps.length} checked
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ol className="border-t px-4 py-3">
          {steps.map((step, i) => {
            const state = i < done ? "done" : i === done ? "running" : "pending";
            return (
              <li key={step.label} style={modStyle(step.module)} className="relative flex gap-3 pb-4 last:pb-0">
                {i < steps.length - 1 && <span className="absolute top-6 bottom-0 left-[9px] w-px bg-border" />}
                <span
                  className={cn(
                    "relative mt-0.5 grid size-[19px] shrink-0 place-items-center rounded-full border",
                    state === "done" && "border-mod bg-mod/20",
                    state === "running" && "border-mod",
                    state === "pending" && "border-border",
                  )}
                >
                  {state === "done" && <Check className="size-3" />}
                  {state === "running" && <Loader2 className="size-3 animate-spin" />}
                  {state === "pending" && <CircleDashed className="size-3 text-muted-foreground" />}
                </span>
                <div className={cn("min-w-0 flex-1 transition-opacity", state === "pending" && "opacity-50")}>
                  <div className="flex flex-wrap items-center gap-2">
                    <ModuleChip code={step.module} />
                    <span className="text-sm font-medium">{step.label}</span>
                  </div>
                  <p className="mt-0.5 text-sm text-muted-foreground">{step.detail}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export function ApprovalCard({ part }: { part: Extract<Part, { kind: "approval" }> }) {
  const queryClient = useQueryClient();
  const approvals = useQuery(approvalsQuery);
  const decide = useServerFn(decideApprovalFn);
  const row = approvals.data?.find((a) => a.id === part.id);
  const mutation = useMutation({
    mutationFn: (approve: boolean) => decide({ data: { id: part.id, approve } }),
    onSuccess: async (outcome) => {
      if (outcome.status === "approved") toast.success("Approved and carried out");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["approvals"] }),
        queryClient.invalidateQueries({ queryKey: ["pulse"] }),
      ]);
    },
    onError: () => toast.error("That couldn't be saved. Please try again."),
  });
  const known = row !== undefined;
  // A card that just arrived is newer than the cached list: refresh once before judging it.
  useEffect(() => {
    if (!known) void queryClient.invalidateQueries({ queryKey: ["approvals"] });
  }, [known, queryClient]);
  const gone = !known && approvals.isSuccess && !approvals.isFetching;
  const status = row?.status ?? (gone ? "declined" : "pending");

  return (
    <div className="rounded-xl border border-primary/40 bg-primary/8 p-4">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-ink" />
        <div className="min-w-0 flex-1">
          <p className="label-mono text-brand-ink">{status === "pending" ? "Needs your approval" : "Decision recorded"}</p>
          <p className="mt-1 font-medium">{part.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{part.summary}</p>
        </div>
      </div>
      {part.facts.length > 0 && (
        <dl className="mt-4 grid gap-2 sm:grid-cols-3">
          {part.facts.map((fact) => (
            <div key={fact.label} className="rounded-lg border bg-card px-3 py-2">
              <dt className="label-mono text-muted-foreground">{fact.label}</dt>
              <dd className="mt-0.5 text-sm font-medium">{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {status === "pending" ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" disabled={!known || mutation.isPending} onClick={() => mutation.mutate(true)}>
            {mutation.isPending && mutation.variables ? <Loader2 className="animate-spin" /> : <Check />} Approve and run
          </Button>
          <Button type="button" variant="ghost" disabled={!known || mutation.isPending} onClick={() => mutation.mutate(false)}>
            <X /> Decline
          </Button>
        </div>
      ) : (
        <p role="status" className={cn("mt-4 flex items-start gap-2 text-sm font-medium", status === "approved" ? "text-success" : "text-muted-foreground")}>
          {status === "approved" ? <Check className="mt-0.5 size-4 shrink-0" /> : <X className="mt-0.5 size-4 shrink-0" />}
          <span>{status === "approved" ? `Approved. ${row?.result ?? ""}` : known ? "Declined. Nothing was changed." : "This request is no longer available."}</span>
        </p>
      )}
    </div>
  );
}

function OptionsCard({ part, onPick }: { part: Extract<Part, { kind: "options" }>; onPick: (option: string) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div>
      <p className="text-sm font-medium">{part.question}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {part.options.map((option) => (
          <button
            key={option}
            type="button"
            disabled={picked !== null}
            aria-pressed={picked === option}
            onClick={() => {
              setPicked(option);
              onPick(option);
            }}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm transition-colors",
              picked === option
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card hover:border-primary/60 hover:bg-primary/10 disabled:opacity-45 disabled:hover:border-border disabled:hover:bg-card",
            )}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

export function MessagePart({ part, onPick }: { part: Part; onPick: (option: string) => void }) {
  switch (part.kind) {
    case "text":
      return <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{part.text}</p>;
    case "steps":
      return <StepsCard title={part.title} steps={part.steps} />;
    case "approval":
      return <ApprovalCard part={part} />;
    case "options":
      return <OptionsCard part={part} onPick={onPick} />;
    case "table":
      return (
        <div className="overflow-hidden rounded-xl border bg-card">
          <p className="label-mono border-b px-4 py-2.5 text-muted-foreground">{part.title}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  {part.columns.map((c) => (
                    <th key={c} className="px-4 py-2 font-medium whitespace-nowrap">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {part.rows.map((row) => (
                  <tr key={row.join("|")} className="border-b last:border-0">
                    {row.map((cell, i) => (
                      <td key={i} className={cn("px-4 py-2.5 whitespace-nowrap", i === 0 && "font-mono text-[13px]")}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    case "metrics":
      return (
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {part.items.map((m) => (
            <div key={m.label} className="rounded-xl border bg-card p-3.5">
              <p className="label-mono text-muted-foreground">{m.label}</p>
              <p className="mt-1.5 text-xl font-semibold tracking-tight">{m.value}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{m.trend}</p>
            </div>
          ))}
        </div>
      );
  }
}
