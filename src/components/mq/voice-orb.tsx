import { BrandMark } from "@/components/mq/brand";
import { cn } from "@/lib/utils";

export type VoiceState = "idle" | "listening" | "thinking" | "speaking";

export function VoiceOrb({ state, className }: { state: VoiceState; className?: string }) {
  const live = state === "listening" || state === "speaking";
  return (
    <div className={cn("relative grid aspect-square place-items-center", className)}>
      {live && (
        <>
          <span className="absolute inset-[12%] animate-ripple rounded-full border border-primary/50" />
          <span className="absolute inset-[12%] animate-ripple rounded-full border border-primary/40 [animation-delay:1.1s]" />
        </>
      )}
      <span className="absolute inset-0 animate-breathe rounded-full bg-primary/25 blur-3xl" />
      <span
        className={cn(
          "absolute inset-[14%] rounded-full opacity-90 blur-[2px]",
          state === "thinking" ? "animate-orbit-fast" : "animate-orbit",
        )}
        style={{
          background:
            "conic-gradient(from 0deg, var(--vermilion), color-mix(in oklab, var(--vermilion) 35%, var(--mod-ems)), color-mix(in oklab, var(--vermilion) 30%, transparent), var(--vermilion))",
        }}
      />
      <span className="absolute inset-[19%] rounded-full border border-border bg-card shadow-lift" />
      <BrandMark
        className={cn("relative h-auto w-[30%] transition-transform duration-500", state === "speaking" && "scale-110")}
      />
    </div>
  );
}

export function VoiceBars({ active, count = 28 }: { active: boolean; count?: number }) {
  return (
    <div className="flex h-10 items-center justify-center gap-[3px]" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={cn("w-[3px] rounded-full bg-primary", active ? "animate-bar" : "opacity-30")}
          style={{
            height: `${30 + ((i * 37) % 70)}%`,
            animationDelay: `${(i % 7) * 0.11}s`,
            transform: active ? undefined : "scaleY(0.2)",
          }}
        />
      ))}
    </div>
  );
}
