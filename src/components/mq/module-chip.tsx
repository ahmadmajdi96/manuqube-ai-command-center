import type { CSSProperties } from "react";

import { moduleByCode, type ModuleCode } from "@/lib/mq/modules";
import { cn } from "@/lib/utils";

export const modStyle = (code: ModuleCode) => ({ "--mod": moduleByCode(code).color }) as CSSProperties;

export function ModuleChip({ code, className }: { code: ModuleCode; className?: string }) {
  return (
    <span
      style={modStyle(code)}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-mod/35 bg-mod/12 px-1.5 py-0.5 font-mono text-[10.5px] font-medium tracking-wider",
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-mod" />
      {code}
    </span>
  );
}
