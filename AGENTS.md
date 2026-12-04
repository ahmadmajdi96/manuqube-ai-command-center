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

- The app is a front-end-only prototype: assistant replies and the voice conversation are scripted in `src/lib/mq/demo.ts` and `src/routes/voice.tsx`. Why: the user wants to explore the vision before any backend exists; swap these for real calls later instead of adding parallel logic.
- Module identity (code, name, role, color) comes only from `src/lib/mq/modules.ts`, colored through the `--mod` CSS variable (`modStyle`) and the `bg-mod`/`border-mod` utilities. Why: one source keeps the nine module colors consistent in both themes.
- The assistant's display name lives in `src/components/mq/brand.tsx`; use `BrandMark` (the uploaded logo) as its avatar, never a generic icon. Why: the user chose the name and logo.
- Dark is the default theme, set on `<html>` in `__root.tsx`; the saved choice is `localStorage["mq-theme"]`. Why: matches manuqube.com and avoids a flash on load.
- Prototype voice replies play pre-generated recordings through HTMLAudioElement, using project asset pointers; never fall back to device speech synthesis. Why: consistent natural speech without adding a runtime backend.
