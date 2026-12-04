import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const decideApprovalFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), approve: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { decideApproval } = await import("./factory.server");
    return decideApproval(context.userId, data.id, data.approve);
  });

/** Factory status for the side panels; signed-in people only, read on the server. */
export const getPulseFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { factoryPulse } = await import("./factory.server");
    return factoryPulse();
  });
