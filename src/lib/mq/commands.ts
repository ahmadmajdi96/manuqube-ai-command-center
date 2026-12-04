import type { ModuleCode } from "./modules";

export type SlashCommand = { name: string; hint: string; insert: string; module: ModuleCode };

/** Built-in commands. People add their own in the Command library (saved_prompts, kind "command"). */
export const SLASH_COMMANDS: SlashCommand[] = [
  { name: "/hold", hint: "Place a quality hold on a lot", insert: "Place a quality hold on lot LT-2084", module: "QMS" },
  { name: "/release", hint: "Release a lot that is on hold", insert: "Release lot LT-2071 from hold", module: "QMS" },
  { name: "/schedule", hint: "Rebuild or adjust a production schedule", insert: "Rebuild next week's schedule for Line 3", module: "APS" },
  { name: "/stock", hint: "Check stock levels and shortages", insert: "Show materials running low this week", module: "WMS" },
  { name: "/replenish", hint: "Order more of a material", insert: "Create replenishment orders for the materials running low", module: "WMS" },
  { name: "/start", hint: "Release or start a work order", insert: "Start work order WO-4409 on Line 2", module: "MES" },
  { name: "/orders", hint: "Find customer orders at risk", insert: "Which customer orders are at risk this week?", module: "OMS" },
  { name: "/trace", hint: "Trace a lot across the factory", insert: "Trace lot LT-2084 from receipt to shipment", module: "QMS" },
  { name: "/report", hint: "Summarise today's factory performance", insert: "Give me today's factory summary", module: "MES" },
];

/** One-shot handoff from other pages into the chat: "draft" fills the box, "run" sends it. */
export const HANDOFF_KEY = "mq-handoff";
export type Handoff = { text: string; send: boolean };
