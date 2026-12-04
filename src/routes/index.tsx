import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { AudioLines, Check, MessageSquareText, ShieldCheck } from "lucide-react";
import { useEffect } from "react";

import { BrandLockup, BrandMark } from "@/components/mq/brand";
import { ModuleChip, modStyle } from "@/components/mq/module-chip";
import { ThemeToggle } from "@/components/mq/theme-toggle";
import { SignInPanel } from "@/components/mq/sign-in-panel";
import { supabase } from "@/integrations/supabase/client";
import { MODULES } from "@/lib/mq/modules";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ManuQube Copilot — Run the factory from one conversation" },
      { name: "description", content: "Sign in to ManuQube Copilot, the assistant that plans, checks and runs work across every ManuQube module by chat or voice." },
      { property: "og:title", content: "ManuQube Copilot" },
      { property: "og:description", content: "One conversation that plans, checks and runs work across every ManuQube module." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  // Runs again after a sign-in elsewhere on the page (Google or Lovable) and moves on to the workspace.
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/app", search: {} });
  },
  component: Entrance,
});

const PROMISES = [
  { icon: MessageSquareText, title: "Say it once", text: "One request can touch planning, quality, the line and the warehouse." },
  { icon: ShieldCheck, title: "You stay in charge", text: "Copilot shows its plan and waits for the right person to approve." },
  { icon: AudioLines, title: "Hands busy? Talk", text: "Voice mode for the shop floor, with live captions." },
];

function Entrance() {
  const navigate = useNavigate();
  // Someone who is already signed in goes straight to their workspace.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/app", search: {}, replace: true });
    });
  }, [navigate]);

  return (
    <main className="relative grid min-h-dvh overflow-hidden lg:grid-cols-[1.15fr_minmax(420px,0.85fr)]">
      <div className="pointer-events-none absolute inset-0 bg-blueprint [mask-image:radial-gradient(ellipse_at_30%_30%,black,transparent_75%)]" />
      <div className="pointer-events-none absolute -top-40 -left-40 size-[720px] bg-glow" />

      {/* Brand side */}
      <section className="relative flex flex-col px-6 py-8 sm:px-12 lg:py-10">
        <header className="flex items-center justify-between">
          <BrandLockup />
          <ThemeToggle className="lg:hidden" />
        </header>

        <div className="my-auto max-w-2xl py-12">
          <p className="label-mono flex items-center gap-2 text-brand-ink">
            <span className="size-1.5 rounded-full bg-primary" /> 09 modules · one assistant
          </p>
          <h1 className="mt-5 text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
            Run the whole factory from <span className="text-brand-ink">one conversation.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            ManuQube Copilot plans, checks and carries out work across every module. Type it, pick a command, or just say it out loud.
          </p>

          {/* A glimpse of the chat */}
          <div className="mt-9 max-w-xl rounded-2xl border bg-card/80 p-4 shadow-lift backdrop-blur-sm animate-rise">
            <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground">
              Place a quality hold on lot LT-2084
            </div>
            <div className="mt-3 flex gap-3">
              <BrandMark className="mt-0.5 h-5 shrink-0" />
              <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
                {(["QMS", "WMS", "MES", "APS"] as const).map((code, i) => (
                  <li key={code} className="flex items-center gap-2">
                    <Check className="size-3.5 shrink-0 text-success" />
                    <ModuleChip code={code} />
                    <span className="truncate text-muted-foreground">
                      {["Hold raised with evidence", "480 kg blocked in 2 bins", "Work order paused on Line 3", "Schedule re-checked"][i]}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <ul className="mt-9 grid gap-5 sm:grid-cols-3">
            {PROMISES.map((p) => (
              <li key={p.title}>
                <p.icon className="size-5 text-brand-ink" />
                <p className="mt-2 text-sm font-semibold">{p.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{p.text}</p>
              </li>
            ))}
          </ul>
        </div>

        <ul className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Connected modules">
          {MODULES.map((m) => (
            <li key={m.code} style={modStyle(m.code)} className="flex items-center gap-1.5 font-mono text-[11px] tracking-wider text-muted-foreground">
              <span className="size-1.5 rounded-full bg-mod" />
              {m.code}
            </li>
          ))}
        </ul>
      </section>

      {/* Sign-in side */}
      <section className="relative flex items-center justify-center border-t bg-surface-inset/70 px-6 py-12 backdrop-blur-sm lg:border-t-0 lg:border-l">
        <ThemeToggle className="absolute top-6 right-6 hidden lg:inline-flex" />
        <SignInPanel />
      </section>
    </main>
  );
}
