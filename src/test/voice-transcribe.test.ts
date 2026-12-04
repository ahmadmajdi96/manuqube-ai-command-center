// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ authenticate: vi.fn(), transcribe: vi.fn(), post: undefined as ((args: { request: Request }) => Promise<Response>) | undefined }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { server: { handlers: { POST: (args: { request: Request }) => Promise<Response> } } }) => {
    mocks.post = options.server.handlers.POST;
    return options;
  },
}));
vi.mock("@/lib/mq/request-auth.server", () => ({ authenticateRequest: mocks.authenticate, unauthorized: () => Response.json({ error: "Please sign in again." }, { status: 401 }) }));
vi.mock("@lovable.dev/ai-gateway", () => ({ transcribeAudio: mocks.transcribe, GatewayError: class extends Error {} }));
import "@/routes/api/voice/transcribe";

async function upload(type: string) {
  if (!mocks.post) throw new Error("Missing transcription handler");
  return mocks.post({ request: new Request("http://localhost/api/voice/transcribe", { method: "POST", headers: { "content-type": type }, body: new Uint8Array(1000) }) });
}

describe("Voice transcription uploads", () => {
  beforeEach(() => {
    mocks.authenticate.mockReset().mockResolvedValue({ userId: "test-person" });
    mocks.transcribe.mockReset().mockResolvedValue({ text: " Check Line 2. " });
  });

  it("sends WAV recordings with their correct filename and returns recognized words", async () => {
    const response = await upload("audio/wav");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: "Check Line 2." });
    const payload = mocks.transcribe.mock.calls[0]?.[0];
    expect(payload?.model).toBe("openai/gpt-transcribe");
    expect(payload?.file.name).toBe("speech.wav");
    expect(payload?.file.type).toBe("audio/wav");
    expect(payload?.file.size).toBe(1000);
  });

  it("preserves MP4 filenames for existing browser uploads", async () => {
    await upload("audio/mp4;codecs=mp4a.40.2");
    const payload = mocks.transcribe.mock.calls[0]?.[0];
    expect(payload?.file.name).toBe("speech.mp4");
    expect(payload?.file.type).toBe("audio/mp4");
  });

  it("does not call transcription for a signed-out request", async () => {
    mocks.authenticate.mockResolvedValue(null);
    expect((await upload("audio/wav")).status).toBe(401);
    expect(mocks.transcribe).not.toHaveBeenCalled();
  });
});