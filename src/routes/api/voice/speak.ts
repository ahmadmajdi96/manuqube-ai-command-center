import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Eddie: the natural male voice chosen for Copilot.
const VOICE_ID = "l7kNoIfnJKPg7779LI2t";

export const Route = createFileRoute("/api/voice/speak")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticateRequest, unauthorized } = await import("@/lib/mq/request-auth.server");
        if (!(await authenticateRequest(request))) return unauthorized();
        const parsed = z.object({ text: z.string().trim().min(1).max(1200) }).safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "Nothing to say." }, { status: 400 });
        const { generateSpeech, GatewayError } = await import("@lovable.dev/ai-gateway");
        try {
          const audio = await generateSpeech({
            model: "elevenlabs/eleven_v3",
            voice_id: VOICE_ID,
            text: parsed.data.text,
            output_format: "mp3_44100_128",
            voice_settings: { stability: 0.5, similarity_boost: 0.75, speed: 0.97 },
          });
          return audio.toResponse({ headers: { "cache-control": "no-store" } });
        } catch (error) {
          if (error instanceof GatewayError) console.error("[voice] speech failed", error.code, error.httpStatus, error.ids);
          else console.error("[voice] speech failed", error);
          return Response.json({ error: "Copilot's voice is unavailable right now." }, { status: 502 });
        }
      },
    },
  },
});
