import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/voice/transcribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticateRequest, unauthorized } = await import("@/lib/mq/request-auth.server");
        if (!(await authenticateRequest(request))) return unauthorized();
        const audio = await request.blob();
        if (audio.size < 800 || audio.size > 8_000_000) return Response.json({ text: "" });
        const { transcribeAudio, GatewayError } = await import("@lovable.dev/ai-gateway");
        try {
          const type = request.headers.get("content-type") ?? "audio/webm";
          const file = new File([audio], type.includes("mp4") ? "speech.mp4" : "speech.webm", { type });
          const result = await transcribeAudio({ model: "openai/gpt-transcribe", file });
          return Response.json({ text: (typeof result === "string" ? result : result.text).trim() });
        } catch (error) {
          if (error instanceof GatewayError) console.error("[voice] transcribe failed", error.code, error.httpStatus, error.ids);
          else console.error("[voice] transcribe failed", error);
          return Response.json({ error: "Copilot couldn't hear that. Please try again." }, { status: 502 });
        }
      },
    },
  },
});
