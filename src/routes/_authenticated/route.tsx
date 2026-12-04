import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";

// Everything under here needs a signed-in person. The session lives in the browser, so this runs client-side only.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) throw redirect({ to: "/" });
    const meta = user.user_metadata as Record<string, unknown>;
    const given = typeof meta["full_name"] === "string" ? meta["full_name"] : typeof meta["name"] === "string" ? meta["name"] : "";
    const fromEmail = (user.email ?? "").split("@")[0]?.replace(/[._-]+/g, " ").trim() ?? "";
    const name = (given || fromEmail || "there").replace(/^./, (ch) => ch.toUpperCase());
    return { user: { id: user.id, email: user.email ?? "", name } };
  },
  component: () => <Outlet />,
});
