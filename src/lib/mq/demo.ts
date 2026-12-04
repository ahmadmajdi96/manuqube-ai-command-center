import type { ModuleCode } from "./modules";

// Scripted replies for the visual prototype. Nothing here talks to a real system.

export type Mode = "ask" | "plan" | "act";

export type Step = { module: ModuleCode; label: string; detail: string };

export type Part =
  | { kind: "text"; text: string }
  | { kind: "steps"; title: string; steps: Step[] }
  | { kind: "approval"; title: string; summary: string; facts: { label: string; value: string }[] }
  | { kind: "options"; question: string; options: string[] }
  | { kind: "table"; title: string; columns: string[]; rows: string[][] }
  | { kind: "metrics"; items: { label: string; value: string; trend: string }[] };

export type ChatMessage = { id: string; role: "user" | "assistant"; parts: Part[] };

export type SlashCommand = { name: string; hint: string; insert: string; module: ModuleCode };

export const SLASH_COMMANDS: SlashCommand[] = [
  { name: "/hold", hint: "Place a quality hold on a lot", insert: "Place a quality hold on lot LT-2084", module: "QMS" },
  { name: "/schedule", hint: "Rebuild or adjust a production schedule", insert: "Rebuild next week's schedule for Line 3", module: "APS" },
  { name: "/stock", hint: "Check stock levels and shortages", insert: "Show materials running low this week", module: "WMS" },
  { name: "/start", hint: "Release or start a work order", insert: "Start work order WO-4417 on Line 3", module: "MES" },
  { name: "/orders", hint: "Find customer orders at risk", insert: "Which customer orders are at risk this week?", module: "OMS" },
  { name: "/trace", hint: "Trace a lot across the factory", insert: "Trace lot LT-2084 from receipt to shipment", module: "QMS" },
  { name: "/access", hint: "See or change who can approve", insert: "Who can approve a quality release today?", module: "AMS" },
  { name: "/report", hint: "Summarise today's factory performance", insert: "Give me today's factory summary", module: "MES" },
];

const has = (text: string, ...words: string[]) => words.some((w) => text.includes(w));

export function respond(input: string, mode: Mode): Part[] {
  const t = input.toLowerCase();

  if (has(t, "hit due dates", "fewest changeovers", "balance the load")) {
    return [
      { kind: "text", text: `Done. I rebuilt the Line 3 schedule to ${t.includes("due") ? "protect due dates" : t.includes("changeover") ? "keep changeovers to a minimum" : "spread work evenly across shifts"}. Here is the proposal.` },
      {
        kind: "table",
        title: "Proposed schedule · Line 3 · week 50",
        columns: ["Work order", "Product", "Start", "Due", "Status"],
        rows: [
          ["WO-4417", "Valve housing P-2200", "Mon 06:00", "Tue", "On time"],
          ["WO-4421", "Pump body P-1840", "Tue 14:00", "Thu", "On time"],
          ["WO-4409", "Flange kit P-0912", "Wed 22:00", "Fri", "1 day early"],
          ["WO-4430", "Valve housing P-2200", "Thu 18:00", "Mon", "On time"],
        ],
      },
      {
        kind: "approval",
        title: "Publish this schedule to the shop floor?",
        summary: "Operators on Line 3 will see the new sequence and materials will be reserved.",
        facts: [
          { label: "Changeovers", value: "5 → 3" },
          { label: "Late orders", value: "2 → 0" },
          { label: "Modules touched", value: "APS, MES, WMS" },
        ],
      },
    ];
  }

  if (has(t, "create replenishment", "replenish")) {
    return [
      { kind: "text", text: "I drafted three replenishment orders against your preferred suppliers." },
      {
        kind: "approval",
        title: "Send 3 replenishment orders?",
        summary: "Orders go to the suppliers on file and expected receipts appear in the warehouse plan.",
        facts: [
          { label: "Total value", value: "$18,420" },
          { label: "Earliest arrival", value: "Wed 9 Dec" },
          { label: "Modules touched", value: "WMS, OMS" },
        ],
      },
    ];
  }

  if (has(t, "hold", "lt-2084", "trace", "non-conform")) {
    return [
      { kind: "text", text: "Lot LT-2084 failed incoming inspection, so I followed it through the factory. This is what a hold would set in motion:" },
      {
        kind: "steps",
        title: "Quality hold · LT-2084",
        steps: [
          { module: "QMS", label: "Raise the hold", detail: "Inspection record IR-5521 attached as evidence" },
          { module: "WMS", label: "Block the stock", detail: "480 kg across 2 bins made unavailable" },
          { module: "MES", label: "Stop affected units", detail: "WO-4417 paused at operation 30 on Line 3" },
          { module: "APS", label: "Re-check the schedule", detail: "Line 3 plan is no longer feasible for Tuesday" },
          { module: "OMS", label: "Flag customer orders", detail: "SO-1182 and SO-1190 may ship late" },
        ],
      },
      {
        kind: "approval",
        title: mode === "act" ? "Apply the hold across all five modules?" : "Ready to apply this hold?",
        summary: "Nothing changes until someone with quality authority approves.",
        facts: [
          { label: "Approver", value: "Quality lead (you)" },
          { label: "Orders affected", value: "2" },
          { label: "Reversible", value: "Yes, with disposition" },
        ],
      },
    ];
  }

  if (has(t, "schedule", "plan", "shift", "line 3")) {
    return [
      { kind: "text", text: "I can rebuild that schedule now. One thing changes the result quite a bit:" },
      {
        kind: "options",
        question: "What matters most for this schedule?",
        options: ["Hit due dates", "Fewest changeovers", "Balance the load"],
      },
    ];
  }

  if (has(t, "stock", "material", "inventory", "low", "warehouse")) {
    return [
      { kind: "text", text: "Three materials will run out before their next receipt, based on this week's plan." },
      {
        kind: "table",
        title: "Materials running low",
        columns: ["Material", "On hand", "Needed", "Runs out", "Supplier"],
        rows: [
          ["Steel bar 40 mm", "1,200 kg", "2,900 kg", "Wed", "Nordstahl"],
          ["Seal kit SK-22", "340 pcs", "800 pcs", "Thu", "Sealtec"],
          ["Coating C-771", "60 L", "140 L", "Fri", "Arvo Chem"],
        ],
      },
      {
        kind: "options",
        question: "What should I do about it?",
        options: ["Create replenishment orders", "Rebuild next week's schedule for Line 3", "Just keep watching"],
      },
    ];
  }

  if (has(t, "order", "risk", "customer", "so-")) {
    return [
      { kind: "text", text: "Four customer orders are at risk this week. Two of them trace back to the same held lot." },
      {
        kind: "table",
        title: "Orders at risk",
        columns: ["Order", "Customer", "Due", "Cause"],
        rows: [
          ["SO-1182", "Hartmann AG", "Tue", "Lot LT-2084 on hold"],
          ["SO-1190", "Bluefield Pumps", "Wed", "Lot LT-2084 on hold"],
          ["SO-1203", "Mersin Hydraulics", "Thu", "Line 2 capacity"],
          ["SO-1207", "Oakridge Tools", "Fri", "Seal kit shortage"],
        ],
      },
      {
        kind: "options",
        question: "Where should I start?",
        options: ["Trace lot LT-2084", "Show materials running low this week", "Rebuild next week's schedule for Line 3"],
      },
    ];
  }

  if (has(t, "approve", "access", "who can")) {
    return [
      { kind: "text", text: "Two people can approve a quality release on today's shift." },
      {
        kind: "table",
        title: "Quality release authority · today",
        columns: ["Person", "Role", "Shift", "Available"],
        rows: [
          ["Layla Haddad", "Quality lead", "Day", "Yes"],
          ["Omar Nasser", "Plant manager", "Day", "In a meeting until 11:00"],
        ],
      },
    ];
  }

  if (has(t, "just keep watching")) {
    return [{ kind: "text", text: "Understood. I'll keep an eye on those three materials and tell you the moment any of them drops below one day of cover." }];
  }

  return [
    { kind: "text", text: "Here is how the factory looks right now. Ask me to dig into any number, or tell me what to change." },
    {
      kind: "metrics",
      items: [
        { label: "Output today", value: "1,284 units", trend: "+6% vs plan" },
        { label: "First-pass quality", value: "98.2%", trend: "1 lot on hold" },
        { label: "Orders on time", value: "92%", trend: "4 at risk" },
        { label: "Lines running", value: "5 of 6", trend: "Line 2 changeover" },
      ],
    },
    {
      kind: "options",
      question: "What would you like to look at?",
      options: ["Which customer orders are at risk this week?", "Trace lot LT-2084", "Show materials running low this week"],
    },
  ];
}
