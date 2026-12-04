import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useState, type FormEvent } from "react";

import { BrandMark } from "@/components/mq/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";

function GoogleLogo() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" className="size-[18px]">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

const NOT_INVITED = "That account hasn't been invited to this workspace. Ask the workspace owner to add you.";

/** Sign-in only: accounts are created by the workspace owner, so there is no way to sign up here. */
export function SignInPanel() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setMessage({
        tone: "error",
        text: /confirm/i.test(error.message)
          ? "Please confirm your email first, using the link we sent you."
          : "That email and password don't match an invited account.",
      });
      return;
    }
    void navigate({ to: "/app", search: {} });
  };

  const withProvider = async (provider: "google" | "lovable") => {
    setMessage(null);
    const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
    if (result.error) return setMessage({ tone: "error", text: NOT_INVITED });
    if (result.redirected) return;
    void navigate({ to: "/app", search: {} });
  };

  const forgot = async () => {
    if (!email.trim()) return setMessage({ tone: "error", text: "Enter your work email first, then tap “Forgot password?” again." });
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
    setMessage(
      error
        ? { tone: "error", text: "The reset email couldn't be sent. Please try again in a minute." }
        : { tone: "info", text: "If that email has been invited, a link to set a new password is on its way." },
    );
  };

  return (
    <div className="w-full max-w-sm">
      <BrandMark className="h-12" />
      <h2 className="mt-6 text-2xl font-semibold tracking-tight">Enter your workspace</h2>
      <p className="mt-1.5 text-sm text-muted-foreground">Access is by invitation. Sign in with the account your workspace owner added for you.</p>

      <form onSubmit={(e) => void onSubmit(e)} className="mt-7 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Work email</Label>
          <Input id="email" type="email" required autoComplete="email" placeholder="you@yourfactory.com" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 bg-card" />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <button type="button" onClick={() => void forgot()} className="text-xs text-brand-ink underline-offset-4 hover:underline">
              Forgot password?
            </button>
          </div>
          <Input id="password" type="password" required autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 bg-card" />
        </div>
        {message && (
          <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
            {message.text}
          </p>
        )}
        <Button type="submit" disabled={busy} className="h-11 w-full text-[15px] shadow-brand">
          {busy ? "Signing in…" : "Enter workspace"} <ArrowRight />
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
      </div>

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => void withProvider("google")}
          className="flex h-11 w-full items-center justify-center gap-2.5 rounded-md border border-[#747775] bg-[#FFFFFF] px-3 text-sm font-medium text-[#1F1F1F] dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3]"
        >
          <GoogleLogo /> Continue with Google
        </button>
        <Button type="button" variant="outline" className="h-11 w-full bg-card" onClick={() => void withProvider("lovable")}>
          <LovableMark className="size-[18px]" /> Continue with Lovable
        </Button>
      </div>

      <p className="label-mono mt-10 text-muted-foreground">Every action signed · every approval recorded</p>
    </div>
  );
}
