import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";

export type Db = SupabaseClient<Database>;

/** The only kinds of change Copilot can make. Each runs only after its approval is approved. */
export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hold_lot"), target: z.string().min(1), note: z.string().default("") }),
  z.object({ type: z.literal("release_lot"), target: z.string().min(1), note: z.string().default("") }),
  z.object({ type: z.literal("set_work_order_status"), target: z.string().min(1), status: z.enum(["planned", "running", "paused", "done"]) }),
  z.object({
    type: z.literal("reschedule_work_order"),
    target: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    line: z.string().default(""),
  }),
  z.object({ type: z.literal("create_replenishment"), target: z.string().min(1), quantity: z.number().positive() }),
  z.object({
    type: z.literal("update_customer_order"),
    target: z.string().min(1),
    status: z.enum(["on_track", "at_risk", "late", "shipped"]),
    note: z.string().default(""),
  }),
  z.object({
    type: z.literal("set_line_status"),
    target: z.string().min(1),
    status: z.enum(["running", "changeover", "stopped", "idle"]),
    note: z.string().default(""),
  }),
]);
export type FactoryAction = z.infer<typeof actionSchema>;

const must = <T>(res: { data: T; error: { message: string } | null }): NonNullable<T> => {
  if (res.error || res.data == null) throw new Error(res.error?.message ?? "No data returned");
  return res.data;
};

/**
 * Factory tables have no direct-read access for signed-in people: every read goes through this
 * file with the admin client, after the caller's sign-in was checked by the route or server function.
 */
const db = supabaseAdmin;

/** The short factory status shown beside the chat and on the approvals screen. */
export async function factoryPulse() {
  const [lines, lots, orders, events] = await Promise.all([
    db.from("factory_lines").select("name,status,note").order("name"),
    db.from("factory_lots").select("code,status").eq("status", "on_hold"),
    db.from("factory_customer_orders").select("code,status").in("status", ["at_risk", "late"]),
    db.from("factory_events").select("id,module,summary,created_at").order("created_at", { ascending: false }).limit(30),
  ]);
  return { lines: must(lines), holds: must(lots), risks: must(orders), events: must(events) };
}

/** Everything Copilot knows about the factory right now, as compact text for its instructions. */
export async function factorySnapshot(): Promise<string> {
  const [lines, lots, workOrders, materials, orders, replenishments] = await Promise.all([
    db.from("factory_lines").select("name,status,note").order("name"),
    db.from("factory_lots").select("code,material,quantity,supplier,status,note").order("code"),
    db.from("factory_work_orders").select("code,product,line,status,start_date,due_date,lot_code").order("start_date"),
    db.from("factory_materials").select("code,name,on_hand,required,unit,supplier,next_receipt").order("name"),
    db.from("factory_customer_orders").select("code,customer,product,quantity,due_date,status,note,work_order_code").order("due_date"),
    db.from("factory_replenishments").select("material_code,quantity,supplier,status,expected_date").order("created_at", { ascending: false }).limit(20),
  ]);
  return JSON.stringify({
    lines: must(lines),
    lots: must(lots),
    work_orders: must(workOrders),
    materials: must(materials),
    customer_orders: must(orders),
    replenishment_orders: must(replenishments),
  });
}

/** Returns a reason when an action points at something that does not exist. */
export async function checkActions(actions: FactoryAction[]): Promise<string | null> {
  const exists = async (kind: "lot" | "work order" | "material" | "customer order" | "line", id: string) => {
    const found =
      kind === "lot"
        ? await db.from("factory_lots").select("code").eq("code", id).maybeSingle()
        : kind === "work order"
          ? await db.from("factory_work_orders").select("code").eq("code", id).maybeSingle()
          : kind === "material"
            ? await db.from("factory_materials").select("code").eq("code", id).maybeSingle()
            : kind === "customer order"
              ? await db.from("factory_customer_orders").select("code").eq("code", id).maybeSingle()
              : await db.from("factory_lines").select("name").eq("name", id).maybeSingle();
    return found.data ? null : `There is no ${kind} called ${id}.`;
  };
  for (const a of actions) {
    const kind =
      a.type === "hold_lot" || a.type === "release_lot"
        ? "lot"
        : a.type === "set_work_order_status" || a.type === "reschedule_work_order"
          ? "work order"
          : a.type === "create_replenishment"
            ? "material"
            : a.type === "update_customer_order"
              ? "customer order"
              : "line";
    const problem = (await exists(kind, a.target)) ?? (a.type === "reschedule_work_order" && a.line ? await exists("line", a.line) : null);
    if (problem) return problem;
  }
  return null;
}

type Event = { module: string; summary: string };

async function applyOne(a: FactoryAction, userId: string): Promise<Event[]> {
  switch (a.type) {
    case "hold_lot": {
      must(await db.from("factory_lots").update({ status: "on_hold", ...(a.note ? { note: a.note } : {}) }).eq("code", a.target).select("code"));
      const paused = must(
        await db.from("factory_work_orders").update({ status: "paused" }).eq("lot_code", a.target).in("status", ["planned", "running"]).select("code"),
      );
      const events: Event[] = [{ module: "QMS", summary: `Lot ${a.target} placed on hold` }, { module: "WMS", summary: `Stock of lot ${a.target} blocked` }];
      if (paused.length) {
        const codes = paused.map((w) => w.code);
        events.push({ module: "MES", summary: `Paused ${codes.join(", ")}` });
        const flagged = must(
          await db
            .from("factory_customer_orders")
            .update({ status: "at_risk", note: `Lot ${a.target} is on hold` })
            .in("work_order_code", codes)
            .in("status", ["on_track", "at_risk"])
            .select("code"),
        );
        if (flagged.length) events.push({ module: "OMS", summary: `Flagged ${flagged.map((o) => o.code).join(", ")} as at risk` });
      }
      return events;
    }
    case "release_lot": {
      must(await db.from("factory_lots").update({ status: "released", note: a.note }).eq("code", a.target).select("code"));
      const resumed = must(await db.from("factory_work_orders").update({ status: "planned" }).eq("lot_code", a.target).eq("status", "paused").select("code"));
      const events: Event[] = [{ module: "QMS", summary: `Lot ${a.target} released` }];
      if (resumed.length) events.push({ module: "MES", summary: `${resumed.map((w) => w.code).join(", ")} ready to run again` });
      return events;
    }
    case "set_work_order_status":
      must(await db.from("factory_work_orders").update({ status: a.status }).eq("code", a.target).select("code"));
      return [{ module: "MES", summary: `${a.target} set to ${a.status}` }];
    case "reschedule_work_order": {
      const current = must(await db.from("factory_work_orders").select("start_date,due_date").eq("code", a.target).single());
      const shift = Math.round((Date.parse(a.date) - Date.parse(current.start_date)) / 86_400_000);
      const due = new Date(Date.parse(current.due_date) + shift * 86_400_000).toISOString().slice(0, 10);
      must(await db.from("factory_work_orders").update({ start_date: a.date, due_date: due, ...(a.line ? { line: a.line } : {}) }).eq("code", a.target).select("code"));
      return [{ module: "APS", summary: `${a.target} moved to ${a.date}${a.line ? ` on ${a.line}` : ""}` }];
    }
    case "create_replenishment": {
      const material = must(await db.from("factory_materials").select("name,unit,supplier").eq("code", a.target).single());
      const expected = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
      must(
        await db
          .from("factory_replenishments")
          .insert({ material_code: a.target, quantity: a.quantity, supplier: material.supplier, expected_date: expected, created_by: userId })
          .select("id"),
      );
      return [{ module: "WMS", summary: `Ordered ${a.quantity} ${material.unit} of ${material.name} from ${material.supplier}, expected ${expected}` }];
    }
    case "update_customer_order":
      must(await db.from("factory_customer_orders").update({ status: a.status, note: a.note }).eq("code", a.target).select("code"));
      return [{ module: "OMS", summary: `${a.target} marked ${a.status.replace("_", " ")}` }];
    case "set_line_status":
      must(await db.from("factory_lines").update({ status: a.status, note: a.note }).eq("name", a.target).select("name"));
      return [{ module: "MES", summary: `${a.target} set to ${a.status}` }];
  }
}

export type Decision = { status: "approved" | "declined" | "already_decided"; result: string };

/**
 * Approves or declines one of the caller's pending approvals. Factory rows change only here,
 * and only for an approval this user owns that is still pending.
 */
export async function decideApproval(userId: string, approvalId: string, approve: boolean): Promise<Decision> {
  const claimed = must(
    await supabaseAdmin
      .from("approvals")
      .update({ status: approve ? "approved" : "declined", decided_at: new Date().toISOString() })
      .eq("id", approvalId)
      .eq("user_id", userId)
      .eq("status", "pending")
      .select("id,actions"),
  );
  const row = claimed[0];
  if (!row) return { status: "already_decided", result: "This was already decided." };
  if (!approve) return { status: "declined", result: "Declined. Nothing was changed." };

  const actions = z.array(actionSchema).parse(row.actions);
  const events: Event[] = [];
  let failure: string | null = null;
  for (const action of actions) {
    try {
      events.push(...(await applyOne(action, userId)));
    } catch (error) {
      console.error("[approval] action failed", action.type, error);
      failure = `One step could not be completed (${action.type.replaceAll("_", " ")} ${action.target}).`;
      break;
    }
  }
  if (events.length) {
    await supabaseAdmin.from("factory_events").insert(events.map((e) => ({ ...e, user_id: userId, approval_id: approvalId })));
  }
  const result = [events.map((e) => e.summary).join(". "), failure].filter(Boolean).join(". ") || "Nothing needed changing.";
  await supabaseAdmin.from("approvals").update({ result }).eq("id", approvalId);
  return { status: "approved", result };
}
