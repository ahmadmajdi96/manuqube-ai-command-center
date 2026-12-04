<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Copilot's replies come from one server agent (`src/lib/mq/agent.server.ts`) streamed through `/api/chat`; chat and voice both call it. Why: one brain keeps both surfaces consistent.
- Copilot's text model is called on Novita AI through the linked `udc_novita_ai` connection (connector gateway, chat-completions format) in `streamModel`; speech and transcription stay on the Lovable AI Gateway. Why: the user asked for Novita with their own key and a low-cost model.
- Factory tables have no browser access (no policies or grants for signed-in users); read them only in `factory.server.ts` with the admin client behind an auth check (`getPulseFn`, `/api/chat`). Why: security scan flagged open read rules.
- Factory rows change only in `decideApproval` (`src/lib/mq/factory.server.ts`) after the owner of a pending approval approves it. Why: the user wants a human decision before any change.
- Factory data is sample rows seeded by migration until a real ManuQube API exists; add new change types to `actionSchema` rather than writing to tables elsewhere. Why: one swap point for the real system.
- Sign-up is closed in auth settings and the entrance (`/`) only signs in; signed-in pages live under `src/routes/_authenticated/` using `AppShell`. Why: access is invite-only.
- Raw `/api` routes authenticate with `authenticateRequest` (`request-auth.server.ts`) and are called through `authedFetch`. Why: streaming and audio need raw responses, which server functions cannot return.
- Module identity (code, name, role, color) comes only from `src/lib/mq/modules.ts`, colored through the `--mod` CSS variable (`modStyle`) and the `bg-mod`/`border-mod` utilities. Why: one source keeps the nine module colors consistent in both themes.
- The assistant's display name lives in `src/components/mq/brand.tsx`; use `BrandMark` (the uploaded logo) as its avatar, never a generic icon. Why: the user chose the name and logo.
- Dark is the default theme, set on `<html>` in `__root.tsx`; the saved choice is `localStorage["mq-theme"]`. Why: matches manuqube.com and avoids a flash on load.
- Voice mode is microphone → `/api/voice/transcribe` → the chat agent (voice flag) → `/api/voice/speak` with the Eddie ElevenLabs voice; never fall back to device speech synthesis. Why: the user rejected robotic device voices.
- Normalize microphone recordings to mono PCM WAV in `voice-audio.ts` before transcription. Why: browser-specific recording containers can be rejected by the speech service.
