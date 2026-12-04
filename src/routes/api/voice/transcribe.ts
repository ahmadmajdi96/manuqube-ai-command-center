import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/voice/transcribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticateRequest, unauthorized } = await import("@/lib/mq/request-auth.server");
        if (!(await authenticateRequest(request))) return unauthorized();
        const audio = await request.blob();
        if (audio.size < 800) return Response.json({ text: "" });
        if (audio.size > 8_000_000) return Response.json({ error: "That recording is too long. Please try a shorter request." }, { status: 413 });
        const { transcribeAudio, GatewayError } = await import("@lovable.dev/ai-gateway");
        try {
          const type = (request.headers.get("content-type") ?? "audio/webm").split(";")[0]?.trim().toLowerCase() || "audio/webm";
          const extensions: Record<string, string> = { "audio/wav": "wav", "audio/x-wav": "wav", "audio/mp4": "mp4", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/webm": "webm" };
          const file = new File([audio], `speech.${extensions[type] ?? "webm"}`, { type });
          const result = await transcribeAudio({ model: "openai/gpt-transcribe", file });
          return Response.json({ text: (typeof result === "string" ? result : result.text).trim() });
        } catch (error) {
          if (error instanceof GatewayError) console.error("[voice] transcribe failed", error.code, error.httpStatus, error.message, error.ids);
          else console.error("[voice] transcribe failed", error);
          const message = error instanceof GatewayError && error.httpStatus === 400
            ? "The speech service couldn't read the recording. Please record your request again."
            : "Transcription is unavailable right now. Please try again, or type your request below.";
          return Response.json({ error: message }, { status: 502 });
        }
      },
    },
  },
});
