import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { actionSchema, checkActions, decideApproval, factorySnapshot, type Db } from "./factory.server";
import { MODULE_CODES, textOf, type ChatEvent, type Mode, type Part } from "./types";

const str = { type: "string" } as const;
const obj = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const tool = (name: string, description: string, properties: Record<string, unknown>) => ({
  type: "function" as const,
  name,
  description,
  strict: true,
  parameters: obj(properties),
});

const DISPLAY_TOOLS = [
  tool("show_table", "Show rows of factory data as a table card.", {
    title: str,
    columns: { type: "array", items: str },
    rows: { type: "array", items: { type: "array", items: str } },
  }),
  tool("show_metrics", "Show two to four headline numbers as cards.", {
    items: { type: "array", items: obj({ label: str, value: str, trend: str }) },
  }),
  tool("show_steps", "Show what a request touches, module by module, as a checklist.", {
    title: str,
    steps: { type: "array", items: obj({ module: { type: "string", enum: MODULE_CODES }, label: str, detail: str }) },
  }),
  tool("ask_options", "Ask the person to pick one of two to four short options when a choice changes the result.", {
    question: str,
    options: { type: "array", items: str },
  }),
];

const PROPOSE_TOOL = tool(
  "propose_changes",
  "Prepare a change to factory data for the person to approve. Nothing changes until they approve. Use '' or 0 for fields an action does not need.",
  {
    title: { type: "string", description: "A short question, such as 'Place lot LT-2084 on hold?'" },
    summary: { type: "string", description: "One sentence on what will happen when approved." },
    facts: { type: "array", description: "Up to three key facts.", items: obj({ label: str, value: str }) },
    actions: {
      type: "array",
      items: obj({
        type: {
          type: "string",
          enum: ["hold_lot", "release_lot", "set_work_order_status", "reschedule_work_order", "create_replenishment", "update_customer_order", "set_line_status"],
          description:
            "hold_lot/release_lot: target lot code (holding also pauses its work orders and flags their customer orders). set_work_order_status: target + status planned|running|paused|done. reschedule_work_order: target + date (new start, YYYY-MM-DD) + optional line. create_replenishment: target material code + quantity. update_customer_order: target + status on_track|at_risk|late|shipped + note. set_line_status: target line name + status running|changeover|stopped|idle + note.",
        },
        target: str,
        status: str,
        date: str,
        line: str,
        quantity: { type: "number" },
        note: str,
      }),
    },
  },
);

const DECIDE_TOOL = tool("decide_approval", "Voice only: record the person's spoken yes or no to a pending approval they were just asked about.", {
  approval_id: str,
  approve: { type: "boolean" },
});

const rawAction = z.object({
  type: z.string(),
  target: z.string(),
  status: z.string(),
  date: z.string(),
  line: z.string(),
  quantity: z.number(),
  note: z.string(),
});

export type AgentInput = {
  db: Db;
  userId: string;
  conversationId: string;
  history: { role: "user" | "assistant"; text: string }[];
  text: string;
  mode: Mode;
  scope: string[];
  voice: boolean;
};

const MODE_RULE: Record<Mode, string> = {
  ask: "Mode ASK: answer questions only. You cannot propose changes; if asked to change something, say they need to switch to Plan or Act.",
  plan: "Mode PLAN: when a change is wanted, first explain what it touches (show_steps), ask with ask_options if an important choice is open, then propose_changes.",
  act: "Mode ACT: when a change is wanted and the request is clear, go straight to propose_changes with a one-line explanation. Do not ask extra questions.",
};

async function instructions(input: AgentInput) {
  const [snapshot, approvals] = await Promise.all([
    factorySnapshot(input.db),
    input.db.from("approvals").select("id,title,status,result,conversation_id").order("created_at", { ascending: false }).limit(8),
  ]);
  return [
    "You are ManuQube Copilot, an assistant that runs factory work across the nine ManuQube modules: MES (execution), OMS (orders), QMS (quality), EMS (engineering changes), RMS (recipes), PLMS (product lifecycle), AMS (access), APS (planning), WMS (warehouse).",
    `Today is ${new Date().toISOString().slice(0, 10)}. This is the live factory data (JSON). It is the only truth: never invent lots, orders, people or numbers, and say plainly when something is not in the data (engineering changes, recipes, bills of material and access rights are not connected yet).`,
    snapshot,
    `This person's recent approvals: ${JSON.stringify(approvals.data ?? [])}`,
    "You can never change data yourself. The only way to change anything is propose_changes, which the person must approve.",
    MODE_RULE[input.mode],
    input.scope.length ? `The person asked you to focus on: ${input.scope.join(", ")}.` : "",
    input.voice
      ? "This is a spoken conversation. Reply in one or two short, natural sentences with no lists, symbols or codes spelled awkwardly. Do not use the card tools except propose_changes; after proposing, ask out loud whether to go ahead. When the person then says yes or no to a pending approval, call decide_approval with its id and say nothing else."
      : "Write plain text without markdown: one to three short sentences first, then call card tools for the detail (tables for lists, metrics for headline numbers). Your turn ends after your tool calls, so never promise more text afterwards. Dates read best as weekday plus day, like Tue 8 Dec.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

const friendly = (error: unknown) => {
  if (error instanceof GatewayError) {
    console.error("[copilot] gateway error", error.code, error.httpStatus, error.ids);
    if (error.code === "payment_required") return "Copilot is out of AI credits for this workspace. Add credits, then try again.";
    if (error.code === "rate_limited") return "Copilot is getting too many requests right now. Wait a moment and try again.";
  } else {
    console.error("[copilot] error", error);
  }
  return "Copilot couldn't finish that reply. Please try again.";
};

/** Runs one Copilot turn, emitting text and cards as they arrive, and returns the parts to save. */
export async function runAgent(input: AgentInput, emit: (event: ChatEvent) => void): Promise<Part[]> {
  const parts: Part[] = [];
  let text = "";
  const flush = () => {
    if (text.trim()) parts.push({ kind: "text", text: text.trim() });
    text = "";
  };
  const card = (part: Part) => {
    flush();
    parts.push(part);
    emit({ t: "part", part });
  };
  const say = (line: string) => {
    text += (text ? " " : "") + line;
    emit({ t: "delta", text: (text.length > line.length ? " " : "") + line });
  };

  const tools = [
    ...(input.voice ? [] : DISPLAY_TOOLS),
    ...(input.mode === "ask" ? [] : [PROPOSE_TOOL]),
    ...(input.voice && input.mode !== "ask" ? [DECIDE_TOOL] : []),
  ];
  const system = await instructions(input);
  const notes: string[] = [];

  try {
    // A second pass happens only after a spoken yes/no, so Copilot can say what actually happened.
    for (let pass = 0; pass < 2; pass++) {
      const stream = await streamResponse({
        model: "openai/gpt-6-astra",
        instructions: system,
        reasoning: { effort: "low" },
        tools: pass === 0 ? tools : [],
        input: [
          ...input.history.map((m) =>
            m.role === "user"
              ? { role: "user" as const, content: m.text }
              : { role: "assistant" as const, content: [{ type: "output_text" as const, text: m.text }] },
          ),
          { role: "user" as const, content: input.text },
          ...notes.map((n) => ({ role: "developer" as const, content: n })),
        ],
      });

      let decided = false;
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") {
          text += event.delta;
          emit({ t: "delta", text: event.delta });
        } else if (event.type === "response.output_item.done" && event.item.type === "function_call") {
          const call = event.item;
          let args: unknown;
          try {
            args = JSON.parse(call.arguments);
          } catch {
            continue;
          }
          if (call.name === "show_table") {
            const a = z.object({ title: z.string(), columns: z.array(z.string()), rows: z.array(z.array(z.string())) }).safeParse(args);
            if (a.success && a.data.rows.length) card({ kind: "table", ...a.data });
          } else if (call.name === "show_metrics") {
            const a = z.object({ items: z.array(z.object({ label: z.string(), value: z.string(), trend: z.string() })) }).safeParse(args);
            if (a.success && a.data.items.length) card({ kind: "metrics", items: a.data.items.slice(0, 4) });
          } else if (call.name === "show_steps") {
            const a = z
              .object({ title: z.string(), steps: z.array(z.object({ module: z.enum(MODULE_CODES), label: z.string(), detail: z.string() })) })
              .safeParse(args);
            if (a.success && a.data.steps.length) card({ kind: "steps", ...a.data });
          } else if (call.name === "ask_options") {
            const a = z.object({ question: z.string(), options: z.array(z.string()).min(1) }).safeParse(args);
            if (a.success) card({ kind: "options", question: a.data.question, options: a.data.options.slice(0, 4) });
          } else if (call.name === "propose_changes" && input.mode !== "ask") {
            const a = z
              .object({
                title: z.string().min(1),
                summary: z.string(),
                facts: z.array(z.object({ label: z.string(), value: z.string() })),
                actions: z.array(rawAction).min(1).max(12),
              })
              .safeParse(args);
            const actions = a.success ? z.array(actionSchema).safeParse(a.data.actions) : null;
            const problem = !a.success || !actions?.success ? "I couldn't prepare that change correctly." : await checkActions(input.db, actions.data);
            if (problem || !a.success || !actions?.success) {
              say(problem ?? "I couldn't prepare that change correctly.");
              continue;
            }
            const facts = a.data.facts.slice(0, 3);
            const { data: row, error } = await supabaseAdmin
              .from("approvals")
              .insert({
                user_id: input.userId,
                conversation_id: input.conversationId,
                title: a.data.title,
                summary: a.data.summary,
                facts,
                actions: actions.data,
              })
              .select("id")
              .single();
            if (error || !row) throw new Error(error?.message ?? "approval not saved");
            card({ kind: "approval", id: row.id, title: a.data.title, summary: a.data.summary, facts });
          } else if (call.name === "decide_approval" && input.voice && pass === 0) {
            const a = z.object({ approval_id: z.string().uuid(), approve: z.boolean() }).safeParse(args);
            if (!a.success) continue;
            // Only an approval raised earlier in this same conversation can be answered by voice.
            const { data: pending } = await input.db
              .from("approvals")
              .select("id")
              .eq("id", a.data.approval_id)
              .eq("conversation_id", input.conversationId)
              .eq("status", "pending")
              .maybeSingle();
            const outcome = pending
              ? await decideApproval(input.userId, a.data.approval_id, a.data.approve)
              : { status: "already_decided" as const, result: "There is nothing waiting for an answer." };
            notes.push(`Result of the person's answer: ${outcome.status}. ${outcome.result} Tell them this in one short spoken sentence.`);
            decided = true;
          }
        }
      }
      if (!decided) break;
    }
  } catch (error) {
    const message = friendly(error);
    flush();
    emit({ t: "error", message });
    if (!parts.length) return [];
    return parts;
  }
  flush();
  if (!parts.length) {
    const fallback = "I don't have anything to add to that. What would you like me to look at?";
    emit({ t: "delta", text: fallback });
    parts.push({ kind: "text", text: fallback });
  }
  // Text always reads first, then the cards.
  const lead = textOf(parts);
  return lead ? [{ kind: "text", text: lead }, ...parts.filter((p) => p.kind !== "text")] : parts;
}
