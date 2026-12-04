// @vitest-environment node
import { describe, expect, it } from "vitest";
import { encodeMonoWav } from "@/lib/mq/voice-audio";

describe("Microphone audio compatibility", () => {
  it("encodes signed mono PCM samples with a valid WAV header", async () => {
    const blob = encodeMonoWav(new Float32Array([-1, 0, 1]), 48000);
    const bytes = await blob.arrayBuffer();
    const view = new DataView(bytes);
    expect(blob.type).toBe("audio/wav");
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("RIFF");
    expect(new TextDecoder().decode(bytes.slice(8, 12))).toBe("WAVE");
    expect(view.getUint32(4, true)).toBe(bytes.byteLength - 8);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(48000);
    expect(view.getUint32(40, true)).toBe(6);
    expect(view.getInt16(44, true)).toBe(-32768);
    expect(view.getInt16(46, true)).toBe(0);
    expect(view.getInt16(48, true)).toBe(32767);
  });

  it("clips loud samples instead of overflowing and corrupting the audio", async () => {
    const view = new DataView(await encodeMonoWav(new Float32Array([-2, 2]), 16000).arrayBuffer());
    expect(view.getInt16(44, true)).toBe(-32768);
    expect(view.getInt16(46, true)).toBe(32767);
  });
});