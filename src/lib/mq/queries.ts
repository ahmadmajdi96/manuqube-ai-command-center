import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

import type { ModuleCode } from "./modules";

// Browser reads as the signed-in person; row-level security decides what comes back.
const rows = <T>(res: { data: T | null; error: { message: string } | null }): T => {
  if (res.error || res.data === null) throw new Error(res.error?.message ?? "No data");
  return res.data;
};

export const conversationsQuery = queryOptions({
  queryKey: ["conversations"],
  queryFn: async () =>
    rows(await supabase.from("conversations").select("id,title,updated_at").order("updated_at", { ascending: false }).limit(60)),
});

export type ApprovalRow = {
  id: string;
  title: string;
  summary: string;
  facts: { label: string; value: string }[];
  status: "pending" | "approved" | "declined";
  result: string | null;
  created_at: string;
  decided_at: string | null;
  conversation_id: string | null;
};

export const approvalsQuery = queryOptions({
  queryKey: ["approvals"],
  queryFn: async () =>
    rows(
      await supabase
        .from("approvals")
        .select("id,title,summary,facts,status,result,created_at,decided_at,conversation_id")
        .order("created_at", { ascending: false })
        .limit(100),
    ) as unknown as ApprovalRow[],
});

export type SavedPrompt = { id: string; kind: "command" | "automation"; name: string; hint: string; instruction: string; module: ModuleCode; last_run_at: string | null };

export const promptsQuery = queryOptions({
  queryKey: ["prompts"],
  queryFn: async () =>
    rows(await supabase.from("saved_prompts").select("id,kind,name,hint,instruction,module,last_run_at").order("created_at")) as SavedPrompt[],
});

export const pulseQuery = queryOptions({
  queryKey: ["pulse"],
  queryFn: async () => {
    const [lines, lots, orders, events] = await Promise.all([
      supabase.from("factory_lines").select("name,status,note").order("name"),
      supabase.from("factory_lots").select("code,status").eq("status", "on_hold"),
      supabase.from("factory_customer_orders").select("code,status").in("status", ["at_risk", "late"]),
      supabase.from("factory_events").select("id,module,summary,created_at").order("created_at", { ascending: false }).limit(30),
    ]);
    return { lines: rows(lines), holds: rows(lots), risks: rows(orders), events: rows(events) };
  },
});
