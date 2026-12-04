import type { ModuleCode } from "./modules";

export type Mode = "ask" | "plan" | "act";

export type Step = { module: ModuleCode; label: string; detail: string };

export type Part =
  | { kind: "text"; text: string }
  | { kind: "steps"; title: string; steps: Step[] }
  | { kind: "approval"; id: string; title: string; summary: string; facts: { label: string; value: string }[] }
  | { kind: "options"; question: string; options: string[] }
  | { kind: "table"; title: string; columns: string[]; rows: string[][] }
  | { kind: "metrics"; items: { label: string; value: string; trend: string }[] };

export type ChatMessage = { id: string; role: "user" | "assistant"; parts: Part[] };

/** One line of the /api/chat stream (newline-delimited JSON). */
export type ChatEvent =
  | { t: "conv"; id: string; title: string }
  | { t: "delta"; text: string }
  | { t: "part"; part: Part }
  | { t: "done" }
  | { t: "error"; message: string };

export const MODULE_CODES = ["MES", "OMS", "QMS", "EMS", "RMS", "PLMS", "AMS", "APS", "WMS"] as const;

export const textOf = (parts: Part[]) =>
  parts
    .filter((p): p is Extract<Part, { kind: "text" }> => p.kind === "text")
    .map((p) => p.text)
    .join(" ")
    .trim();
