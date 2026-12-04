import { supabase } from "@/integrations/supabase/client";

import type { ModuleCode } from "./modules";
import type { ChatEvent, Mode } from "./types";

/** fetch() to this app's own /api routes with the signed-in person's token attached. */
export async function authedFetch(path: string, init: RequestInit = {}) {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);
  return fetch(path, { ...init, headers });
}

export type ChatRequest = { conversationId?: string; text: string; mode: Mode; scope: ModuleCode[]; voice?: boolean };

/** Sends one message and calls onEvent for every line Copilot streams back. */
export async function streamChat(body: ChatRequest, onEvent: (event: ChatEvent) => void): Promise<void> {
  let response: Response;
  try {
    response = await authedFetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    onEvent({ t: "error", message: "Copilot can't be reached. Check your connection and try again." });
    return;
  }
  if (!response.ok || !response.body) {
    const detail = (await response.json().catch(() => null)) as { error?: string } | null;
    onEvent({ t: "error", message: detail?.error ?? "Copilot couldn't answer. Please try again." });
    return;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const drain = (final: boolean) => {
    const lines = buffer.split("\n");
    buffer = final ? "" : (lines.pop() ?? "");
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        onEvent(JSON.parse(line) as ChatEvent);
      } catch {
        // A partial line; the rest arrives with the next chunk.
      }
    }
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      drain(false);
    }
    drain(true);
  } catch {
    onEvent({ t: "error", message: "The reply was cut off. Please try again." });
  }
}
