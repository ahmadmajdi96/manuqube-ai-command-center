import { Link } from "@tanstack/react-router";
import { ArrowUp, AudioLines, Boxes, Paperclip, Slash } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { ModuleChip, modStyle } from "@/components/mq/module-chip";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SLASH_COMMANDS, type Mode } from "@/lib/mq/demo";
import { MODULES, type ModuleCode } from "@/lib/mq/modules";
import { cn } from "@/lib/utils";

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "ask", label: "Ask", hint: "Answers only. Changes nothing." },
  { id: "plan", label: "Plan", hint: "Proposes steps and waits for approval." },
  { id: "act", label: "Act", hint: "Carries out routine work, asks before anything risky." },
];

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSend: (text: string) => void;
  busy: boolean;
  mode: Mode;
  onMode: (mode: Mode) => void;
  scope: ModuleCode[];
  onToggleScope: (code: ModuleCode) => void;
};

export function Composer({ value, onChange, onSend, busy, mode, onMode, scope, onToggleScope }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [index, setIndex] = useState(0);

  const slashQuery = /^\/\S*$/.test(value) ? value.toLowerCase() : null;
  const atMatch = /(^|\s)@(\w*)$/.exec(value);
  const atQuery = atMatch ? (atMatch[2] ?? "").toLowerCase() : null;

  const commands = slashQuery === null ? [] : SLASH_COMMANDS.filter((c) => c.name.startsWith(slashQuery));
  const mentions =
    atQuery === null
      ? []
      : MODULES.filter((m) => m.code.toLowerCase().startsWith(atQuery) || m.name.toLowerCase().includes(atQuery));
  const menuSize = commands.length || mentions.length;

  useEffect(() => setIndex(0), [slashQuery, atQuery]);
  useEffect(() => {
    if (!busy) ref.current?.focus();
  }, [busy]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  const pickCommand = (i: number) => {
    const command = commands[i];
    if (!command) return;
    onChange(command.insert);
    if (!scope.includes(command.module)) onToggleScope(command.module);
    ref.current?.focus();
  };
  const pickMention = (i: number) => {
    const mod = mentions[i];
    if (!mod) return;
    onChange(value.replace(/(^|\s)@\w*$/, "$1"));
    if (!scope.includes(mod.code)) onToggleScope(mod.code);
    ref.current?.focus();
  };
  const submit = () => {
    const text = value.trim();
    if (!text || busy) return;
    onSend(text);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (menuSize > 0) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setIndex((i) => (i + (e.key === "ArrowDown" ? 1 : menuSize - 1)) % menuSize);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        if (commands.length) pickCommand(index);
        else pickMention(index);
        return;
      }
      if (e.key === "Escape") {
        onChange("");
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="relative">
      {menuSize > 0 && (
        <div
          role="listbox"
          aria-label={commands.length ? "Commands" : "Modules"}
          className="absolute inset-x-0 bottom-full z-20 mb-2 max-h-72 overflow-y-auto rounded-xl border bg-popover p-1.5 shadow-lift animate-rise"
        >
          <p className="label-mono px-2.5 py-1.5 text-muted-foreground">
            {commands.length ? "Commands" : "Focus on a module"}
          </p>
          {commands.map((c, i) => (
            <button
              key={c.name}
              type="button"
              role="option"
              aria-selected={i === index}
              onMouseEnter={() => setIndex(i)}
              onClick={() => pickCommand(i)}
              className={cn(
                "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm",
                i === index && "bg-accent",
              )}
            >
              <span className="min-w-0 truncate">
                <span className="font-mono font-medium text-brand-ink">{c.name}</span>
                <span className="ml-3 text-muted-foreground">{c.hint}</span>
              </span>
              <ModuleChip code={c.module} />
            </button>
          ))}
          {mentions.map((m, i) => (
            <button
              key={m.code}
              type="button"
              role="option"
              aria-selected={i === index}
              onMouseEnter={() => setIndex(i)}
              onClick={() => pickMention(i)}
              className={cn(
                "grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm",
                i === index && "bg-accent",
              )}
            >
              <ModuleChip code={m.code} />
              <span className="min-w-0 truncate">
                {m.name} <span className="text-muted-foreground">· {m.does}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="rounded-2xl border bg-card shadow-lift transition-colors focus-within:border-primary/60">
        {scope.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 px-4 pt-3">
            <span className="label-mono text-muted-foreground">Focus</span>
            {scope.map((code) => (
              <button key={code} type="button" onClick={() => onToggleScope(code)} aria-label={`Remove ${code} from focus`}>
                <ModuleChip code={code} className="hover:bg-mod/25" />
              </button>
            ))}
          </div>
        )}
        <textarea
          ref={ref}
          rows={1}
          value={value}
          autoFocus
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Message ManuQube Copilot"
          placeholder="Tell the factory what to do…"
          className="block max-h-[180px] w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] leading-relaxed outline-hidden placeholder:text-muted-foreground"
        />
        <div className="flex items-center gap-1.5 px-2.5 pb-2.5">
          <Button type="button" variant="ghost" size="icon" aria-label="Attach a file" onClick={() => toast("Attaching drawings and reports is part of the vision, not built yet")}>
            <Paperclip />
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label="Show commands" onClick={() => { onChange("/"); ref.current?.focus(); }}>
            <Slash />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="gap-1.5 px-2.5">
                <Boxes /> <span className="hidden sm:inline">{scope.length ? `${scope.length} ${scope.length === 1 ? "module" : "modules"}` : "All modules"}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              <DropdownMenuLabel>Where should Copilot work?</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {MODULES.map((m) => (
                <DropdownMenuCheckboxItem
                  key={m.code}
                  checked={scope.includes(m.code)}
                  onCheckedChange={() => onToggleScope(m.code)}
                  onSelect={(e) => e.preventDefault()}
                >
                  <span style={modStyle(m.code)} className="mr-2 size-2 rounded-full bg-mod" />
                  <span className="font-mono text-xs">{m.code}</span>
                  <span className="ml-2 truncate text-muted-foreground">{m.name}</span>
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <div role="group" aria-label="How much Copilot may do" className="ml-1 flex rounded-lg bg-surface-inset p-0.5">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                title={m.hint}
                aria-pressed={mode === m.id}
                onClick={() => onMode(m.id)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  mode === m.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <Button asChild variant="ghost" size="icon" aria-label="Talk to Copilot">
              <Link to="/voice">
                <AudioLines />
              </Link>
            </Button>
            <Button type="button" size="icon" aria-label="Send message" disabled={!value.trim() || busy} onClick={submit} className="rounded-full shadow-brand">
              <ArrowUp />
            </Button>
          </div>
        </div>
      </div>
      <p className="mt-2 text-center text-xs text-muted-foreground">
        Type / for commands or @ for a module. {MODES.find((m) => m.id === mode)?.hint}
      </p>
    </div>
  );
}
