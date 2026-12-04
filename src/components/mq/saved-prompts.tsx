import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { Play, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ModuleChip } from "@/components/mq/module-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { HANDOFF_KEY, type Handoff } from "@/lib/mq/commands";
import { MODULES, type ModuleCode } from "@/lib/mq/modules";
import { promptsQuery, type SavedPrompt } from "@/lib/mq/queries";

export function useHandoff() {
  const navigate = useNavigate();
  return (text: string, send: boolean) => {
    const handoff: Handoff = { text, send };
    try {
      sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(handoff));
    } catch {
      // The chat simply opens empty.
    }
    void navigate({ to: "/app", search: {} });
  };
}

type Kind = SavedPrompt["kind"];
type Template = { name: string; hint: string; instruction: string; module: ModuleCode };

/** The list and the "add" form shared by Automations and the Command library. */
export function SavedPrompts({ kind, templates }: { kind: Kind; templates: Template[] }) {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const queryClient = useQueryClient();
  const handoff = useHandoff();
  const prompts = useQuery(promptsQuery);
  const mine = (prompts.data ?? []).filter((p) => p.kind === kind);
  const [name, setName] = useState("");
  const [instruction, setInstruction] = useState("");
  const [module, setModule] = useState<ModuleCode>("MES");
  const [saving, setSaving] = useState(false);
  const isCommand = kind === "command";

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["prompts"] });
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = isCommand ? `/${name.trim().replace(/^\/+/, "").replace(/\s+/g, "-").toLowerCase()}` : name.trim();
    if (cleanName.length < 2 || !instruction.trim()) return;
    setSaving(true);
    const { error } = await supabase
      .from("saved_prompts")
      .insert({ user_id: user.id, kind, name: cleanName, hint: instruction.trim().slice(0, 70), instruction: instruction.trim(), module });
    setSaving(false);
    if (error) return void toast.error("That couldn't be saved. Please try again.");
    setName("");
    setInstruction("");
    await refresh();
  };
  const remove = async (id: string) => {
    const { error } = await supabase.from("saved_prompts").delete().eq("id", id);
    if (error) return void toast.error("That couldn't be removed.");
    await refresh();
  };
  const run = async (p: SavedPrompt) => {
    if (!isCommand) await supabase.from("saved_prompts").update({ last_run_at: new Date().toISOString() }).eq("id", p.id);
    handoff(p.instruction, !isCommand);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        {prompts.isLoading && <p role="status" className="text-sm text-muted-foreground">Loading…</p>}
        {prompts.isSuccess && mine.length === 0 && (
          <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
            {isCommand ? "You haven't added your own commands yet." : "You haven't saved any automations yet."} Start from one of the ideas in the form.
          </p>
        )}
        <ul className="space-y-2">
          {mine.map((p) => (
            <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-card p-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className={isCommand ? "font-mono text-sm font-medium text-brand-ink" : "text-sm font-medium"}>{p.name}</p>
                  <ModuleChip code={p.module} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{p.instruction}</p>
                {!isCommand && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {p.last_run_at ? `Last run ${new Date(p.last_run_at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : "Not run yet"}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button type="button" size="sm" variant="outline" className="bg-card" onClick={() => void run(p)}>
                  <Play /> {isCommand ? "Use" : "Run now"}
                </Button>
                <Button type="button" size="icon" variant="ghost" aria-label={`Delete ${p.name}`} onClick={() => void remove(p.id)}>
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <form onSubmit={(e) => void add(e)} className="h-fit space-y-4 rounded-xl border bg-card p-4">
        <p className="font-medium">{isCommand ? "Add a command" : "New automation"}</p>
        <div className="space-y-1.5">
          <Label htmlFor="prompt-name">{isCommand ? "Command" : "Name"}</Label>
          <Input id="prompt-name" value={name} maxLength={40} required placeholder={isCommand ? "/shortages" : "Morning shortage check"} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prompt-text">What should Copilot do?</Label>
          <Textarea id="prompt-text" value={instruction} maxLength={600} required rows={4} placeholder="Describe the job in your own words" onChange={(e) => setInstruction(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prompt-module">Module</Label>
          <Select value={module} onValueChange={(v) => setModule(v as ModuleCode)}>
            <SelectTrigger id="prompt-module">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MODULES.map((m) => (
                <SelectItem key={m.code} value={m.code}>
                  {m.code} · {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" disabled={saving} className="w-full">
          <Plus /> Save
        </Button>
        <div>
          <p className="label-mono text-muted-foreground">Ideas</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {templates.map((t) => (
              <button
                key={t.name}
                type="button"
                onClick={() => {
                  setName(t.name);
                  setInstruction(t.instruction);
                  setModule(t.module);
                }}
                className="rounded-full border px-2.5 py-1 text-xs transition-colors hover:border-primary/60"
              >
                {t.name}
              </button>
            ))}
          </div>
        </div>
      </form>
    </div>
  );
}
