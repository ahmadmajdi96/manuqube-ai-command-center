import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { MODULE_CODES, textOf, type ChatEvent, type Part } from "@/lib/mq/types";

const bodySchema = z.object({
  conversationId: z.string().uuid().optional(),
  text: z.string().trim().min(1).max(4000),
  mode: z.enum(["ask", "plan", "act"]),
  scope: z.array(z.enum(MODULE_CODES)).max(9),
  voice: z.boolean().optional(),
});

const describe = (parts: Part[]) =>
  [
    textOf(parts),
    ...parts.map((p) =>
      p.kind === "table"
        ? `[Showed a table: ${p.title}]`
        : p.kind === "options"
          ? `[Asked: ${p.question} Options: ${p.options.join(" / ")}]`
          : p.kind === "approval"
            ? `[Proposed for approval (id ${p.id}): ${p.title}]`
            : p.kind === "steps"
              ? `[Showed steps: ${p.title}]`
              : "",
    ),
  ]
    .filter(Boolean)
    .join("\n");

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticateRequest, unauthorized } = await import("@/lib/mq/request-auth.server");
        const auth = await authenticateRequest(request);
        if (!auth) return unauthorized();
        const parsed = bodySchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "That message couldn't be read." }, { status: 400 });
        const { supabase, userId } = auth;
        const body = parsed.data;

        let conversationId = body.conversationId;
        let created: { id: string; title: string } | null = null;
        if (conversationId) {
          const { data } = await supabase.from("conversations").select("id").eq("id", conversationId).maybeSingle();
          if (!data) return Response.json({ error: "That conversation no longer exists." }, { status: 404 });
        } else {
          const title = body.text.length > 60 ? `${body.text.slice(0, 57)}…` : body.text;
          const { data, error } = await supabase.from("conversations").insert({ user_id: userId, title }).select("id,title").single();
          if (error || !data) return Response.json({ error: "The conversation couldn't be started." }, { status: 500 });
          created = data;
          conversationId = data.id;
        }
        const convId = conversationId;

        const { data: rows } = await supabase
          .from("messages")
          .select("role,parts")
          .eq("conversation_id", convId)
          .order("created_at", { ascending: false })
          .limit(24);
        const history = (rows ?? [])
          .reverse()
          .map((r) => ({ role: r.role === "user" ? ("user" as const) : ("assistant" as const), text: describe(r.parts as Part[]) }))
          .filter((m) => m.text);

        await supabase.from("messages").insert({ conversation_id: convId, user_id: userId, role: "user", parts: [{ kind: "text", text: body.text }] });

        const { runAgent } = await import("@/lib/mq/agent.server");
        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            const emit = (event: ChatEvent) => {
              try {
                controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
              } catch {
                // The reader left; the reply is still saved below.
              }
            };
            if (created) emit({ t: "conv", ...created });
            const parts = await runAgent(
              { db: supabase, userId, conversationId: convId, history, text: body.text, mode: body.mode, scope: body.scope, voice: body.voice ?? false },
              emit,
            );
            if (parts.length) {
              await supabase.from("messages").insert({ conversation_id: convId, user_id: userId, role: "assistant", parts });
            }
            await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
            emit({ t: "done" });
            try {
              controller.close();
            } catch {
              // Already closed by the reader.
            }
          },
        });
        return new Response(stream, {
          headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
        });
      },
    },
  },
});
