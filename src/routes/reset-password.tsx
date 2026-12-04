import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

import { BrandLockup } from "@/components/mq/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — ManuQube Copilot" },
      { name: "description", content: "Choose a new password for your ManuQube Copilot account." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Set a new password — ManuQube Copilot" },
      { property: "og:description", content: "Choose a new password for your ManuQube Copilot account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: failure } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (failure) {
      setError(
        /session/i.test(failure.message)
          ? "This link has expired. Ask for a new one from the sign-in page."
          : /pwned|weak|leak/i.test(failure.message)
            ? "That password has appeared in a data leak. Please choose a different one."
            : "The password couldn't be changed. Use at least 8 characters and try again.",
      );
      return;
    }
    void navigate({ to: "/app", search: {} });
  };

  return (
    <main className="grid min-h-dvh place-items-center px-6 py-12">
      <div className="w-full max-w-sm">
        <BrandLockup />
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Set a new password</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Choose a password you don't use anywhere else.</p>
        <form onSubmit={(e) => void onSubmit(e)} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="new-password">New password</Label>
            <Input id="new-password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 bg-card" />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy} className="h-11 w-full">
            {busy ? "Saving…" : "Save and continue"}
          </Button>
        </form>
        <Link to="/" className="mt-6 inline-block text-sm text-brand-ink underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </div>
    </main>
  );
}
