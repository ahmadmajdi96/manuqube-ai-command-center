import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { actionSchema, checkActions, decideApproval, factorySnapshot, type Db } from "./factory.server";
import { MODULE_CODES, textOf, type ChatEvent, type Mode, type Part } from "./types";

// Copilot's thinking runs on Novita AI (the user's own account, linked as the "Novita AI" connection).
// Chosen for low cost while still handling tool calls; change the model here only.
const NOVITA_MODEL = "qwen/qwen3.8-flash";
const NOVITA_URL = "https://connector-gateway.lovable.dev/udc_novita_ai/v3/openai/chat/completions";

class ModelError extends Error {
  constructor(
    readonly status: number,
    detail: string,
  ) {
    super(`Novita request failed [${status}]: ${detail}`);
  }
}

type ToolCall = { name: string; arguments: string };
type ChatTurn =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string; tool_calls?: { id: string; type: "function"; function: ToolCall }[] }
  | { role: "tool"; tool_call_id: string; content: string };

/**
 * Earlier turns in the model's own format. Cards are replayed as the tool calls that made them,
 * so the model keeps calling tools instead of describing cards in words.
 */
function replay(history: { role: "user" | "assistant"; parts: Part[] }[]): ChatTurn[] {
  const turns: ChatTurn[] = [];
  history.forEach((message, m) => {
    const content = textOf(message.parts);
    if (message.role === "user") {
      if (content) turns.push({ role: "user", content });
      return;
    }
    const cards = message.parts.flatMap((part, i): { id: string; name: string; args: unknown; result: string }[] => {
      const id = `call_${m}_${i}`;
      switch (part.kind) {
        case "table":
          return [{ id, name: "show_table", args: { title: part.title, columns: part.columns, rows: part.rows }, result: "Shown." }];
        case "metrics":
          return [{ id, name: "show_metrics", args: { items: part.items }, result: "Shown." }];
        case "steps":
          return [{ id, name: "show_steps", args: { title: part.title, steps: part.steps }, result: "Shown." }];
        case "options":
          return [{ id, name: "ask_options", args: { question: part.question, options: part.options }, result: "Asked. The person's choice follows." }];
        case "approval":
          return [
            {
              id,
              name: "propose_changes",
              args: { title: part.title, summary: part.summary, facts: part.facts },
              result: `Approval ${part.id} created. Its current status is listed in the instructions.`,
            },
          ];
        default:
          return [];
      }
    });
    if (!content && !cards.length) return;
    turns.push({
      role: "assistant",
      content,
      ...(cards.length ? { tool_calls: cards.map((c) => ({ id: c.id, type: "function" as const, function: { name: c.name, arguments: JSON.stringify(c.args) } })) } : {}),
    });
    for (const c of cards) turns.push({ role: "tool", tool_call_id: c.id, content: c.result });
  });
  return turns;
}

/** One streamed Novita chat completion: text arrives through onText, tool calls are returned whole at the end. */
async function streamModel(messages: ChatTurn[], tools: unknown[], onText: (delta: string) => void, forceTool?: string): Promise<ToolCall[]> {
  const gatewayKey = process.env["LOVABLE_API_KEY"];
  const novitaKey = process.env["UDC_NOVITA_AI_API_KEY"];
  if (!gatewayKey || !novitaKey) throw new ModelError(500, "Novita AI is not connected to this project");

  const request = () =>
    fetch(NOVITA_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${gatewayKey}`, "X-Connection-Api-Key": novitaKey, "content-type": "application/json" },
      body: JSON.stringify({
        model: NOVITA_MODEL,
        stream: true,
        enable_thinking: false,
        messages,
        ...(tools.length ? { tools } : {}),
        ...(forceTool ? { tool_choice: { type: "function", function: { name: forceTool } } } : {}),
      }),
    });
  let response = await request();
  // "Couldn't reach Novita" happens before anything is generated, so one more try is safe.
  if (response.status >= 502 && response.status <= 504) {
    console.error(`[copilot] Novita unreachable [${response.status}], trying once more`);
    await response.body?.cancel();
    response = await request();
  }
  if (!response.ok || !response.body) throw new ModelError(response.status, (await response.text()).slice(0, 500));

  const calls = new Map<number, ToolCall>();
  const chunk = z.object({
    error: z.object({ message: z.string().optional() }).optional(),
    choices: z
      .array(
        z.object({
          delta: z
            .object({
              content: z.string().nullish(),
              tool_calls: z
                .array(z.object({ index: z.number().default(0), function: z.object({ name: z.string().nullish(), arguments: z.string().nullish() }).optional() }))
                .nullish(),
            })
            .optional(),
        }),
      )
      .optional(),
  });
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      let parsed;
      try {
        parsed = chunk.safeParse(JSON.parse(payload));
      } catch {
        continue;
      }
      if (!parsed.success) continue;
      if (parsed.data.error) throw new ModelError(502, parsed.data.error.message ?? "stream error");
      const delta = parsed.data.choices?.[0]?.delta;
      if (delta?.content) onText(delta.content);
      for (const call of delta?.tool_calls ?? []) {
        const entry = calls.get(call.index) ?? { name: "", arguments: "" };
        entry.name += call.function?.name ?? "";
        entry.arguments += call.function?.arguments ?? "";
        calls.set(call.index, entry);
      }
    }
  }
  return [...calls.values()].filter((c) => c.name);
}

const str = { type: "string" } as const;
const obj = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const tool = (name: string, description: string, properties: Record<string, unknown>) => ({
  type: "function" as const,
  function: { name, description, strict: true, parameters: obj(properties) },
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
  history: { role: "user" | "assistant"; parts: Part[] }[];
  text: string;
  mode: Mode;
  scope: string[];
  voice: boolean;
};

const MODE_RULE: Record<Mode, string> = {
  ask: "Mode ASK: answer questions only. You cannot propose changes; if asked to change something, say they need to switch to Plan or Act.",
  plan: "Mode PLAN: when a change is wanted, in the same reply call show_steps (what it touches, module by module) and then propose_changes. Use ask_options instead only when you cannot prepare the change without a real choice between different outcomes.",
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
    "You can never change data yourself. The only way to change anything is propose_changes, which the person must approve. The approval card is the confirmation: never ask 'shall I proceed' or offer yes/no options in its place.",
    "When asked what is low, late, at risk or on hold, list only the rows that match, not everything.",
    MODE_RULE[input.mode],
    input.scope.length ? `The person asked you to focus on: ${input.scope.join(", ")}.` : "",
    input.voice
      ? "This is a spoken conversation. Reply in one or two short, natural sentences with no lists, symbols or codes spelled awkwardly. Do not use the card tools except propose_changes; after proposing, ask out loud whether to go ahead. When the person then says yes or no to a pending approval, call decide_approval with its id and say nothing else."
      : "Write plain text without markdown. Every reply starts with one to three short sentences that answer the person; then call card tools for the detail (show_table for any list of rows, show_metrics for headline numbers). Cards exist only when you call the tool: never describe a card in words or brackets. Your turn ends after your tool calls, so never promise more text afterwards. Dates read best as weekday plus day, like Tue 8 Dec.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

const friendly = (error: unknown) => {
  console.error("[copilot] reply failed", error instanceof Error ? error.message : error);
  if (error instanceof ModelError) {
    if (error.status === 401 || error.status === 403) return "Copilot's Novita AI key was refused. Reconnect Novita AI, then try again.";
    if (error.status === 402) return "The Novita AI account is out of credit. Top it up, then try again.";
    if (error.status === 429) return "Copilot is getting too many requests right now. Wait a moment and try again.";
    if (error.status >= 502 && error.status <= 504) return "Novita AI isn't responding right now. Please try again in a moment.";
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
  let needsProposal = false;

  try {
    // A second pass happens only after a spoken yes/no, so Copilot can say what actually happened.
    for (let pass = 0; pass < 2; pass++) {
      // Pass 0 is the reply. A later pass either finishes a plan that stopped at its checklist,
      // or says out loud what a spoken yes/no did.
      const finishing = pass > 0 && needsProposal;
      const calls = await streamModel(
        [
          { role: "system", content: system },
          ...replay(input.history),
          { role: "user", content: input.text },
          ...(finishing ? replay([{ role: "assistant", parts: [...(text.trim() ? [{ kind: "text" as const, text: text.trim() }] : []), ...parts] }]) : []),
          ...notes.map((n) => ({ role: "system" as const, content: n })),
        ],
        pass === 0 ? tools : finishing ? [PROPOSE_TOOL] : [],
        (delta) => {
          if (finishing) return;
          text += delta;
          emit({ t: "delta", text: delta });
        },
        finishing ? "propose_changes" : undefined,
      );
      needsProposal = false;

      let decided = false;
      for (const call of calls) {
        {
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
      // Smaller models often stop after the checklist; in Plan mode the approval card must follow it.
      const kinds = new Set(parts.map((p) => p.kind));
      needsProposal = pass === 0 && !input.voice && input.mode === "plan" && kinds.has("steps") && !kinds.has("approval") && !kinds.has("options");
      if (needsProposal) notes.push("You showed the checklist. Now prepare that change for approval with propose_changes.");
      if (!decided && !needsProposal) break;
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
