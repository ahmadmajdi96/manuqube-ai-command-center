import logo from "@/assets/mq-logo.png.asset.json";
import { cn } from "@/lib/utils";

export const ASSISTANT_NAME = "ManuQube Copilot";

export function BrandMark({ className }: { className?: string }) {
  return <img src={logo.url} alt="" width={512} height={403} className={cn("h-8 w-auto", className)} />;
}

export function BrandLockup({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark className="h-7" />
      <span className="text-[15px] font-semibold tracking-tight">
        ManuQube <span className="text-brand-ink">Copilot</span>
      </span>
    </span>
  );
}
