"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { dispatchWebGLPulse } from "@/lib/webgl-events";

type IntroPhase = "loading" | "splitting" | "done";

const IGNITION_MS = 1480;
const UNMOUNT_DELAY_MS = 760;
const SKIP_UNMOUNT_DELAY_MS = 560;

export default function IntroCurtain() {
  const [phase, setPhase] = useState<IntroPhase>("loading");
  const phaseRef = useRef<IntroPhase>("loading");
  const counterRef = useRef<HTMLSpanElement>(null);
  const seamRef = useRef<HTMLDivElement>(null);
  const splitActionRef = useRef<((fromSkip?: boolean) => void) | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      phaseRef.current = "done";
      const reduceRaf = requestAnimationFrame(() => setPhase("done"));
      return () => cancelAnimationFrame(reduceRaf);
    }

    let rafId = 0;
    let unmountTimer = 0;

    const triggerSplit = (fromSkip = false) => {
      if (phaseRef.current !== "loading") return;
      phaseRef.current = "splitting";

      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }

      if (counterRef.current) {
        counterRef.current.textContent = "100%";
      }
      if (seamRef.current) {
        seamRef.current.style.transform = "scaleX(1)";
      }

      dispatchWebGLPulse({ kind: "route-change", intensity: 1.0 });
      setPhase("splitting");

      unmountTimer = window.setTimeout(
        () => {
          phaseRef.current = "done";
          setPhase("done");
        },
        fromSkip ? SKIP_UNMOUNT_DELAY_MS : UNMOUNT_DELAY_MS
      );
    };

    splitActionRef.current = triggerSplit;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        triggerSplit(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const startTime = performance.now();
    const tick = (now: number) => {
      if (phaseRef.current !== "loading") return;
      const elapsed = Math.max(0, now - startTime);
      const raw = Math.min(1, elapsed / IGNITION_MS);
      const eased = 1 - Math.pow(1 - raw, 3);
      const pct = Math.min(100, Math.round(eased * 100));

      if (counterRef.current) {
        counterRef.current.textContent = `${String(pct).padStart(2, "0")}%`;
      }
      if (seamRef.current) {
        seamRef.current.style.transform = `scaleX(${eased.toFixed(4)})`;
      }

      if (raw < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
        triggerSplit(false);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (unmountTimer) window.clearTimeout(unmountTimer);
      window.removeEventListener("keydown", onKeyDown);
      splitActionRef.current = null;
    };
  }, []);

  if (phase === "done") return null;

  const isSplitting = phase === "splitting";

  return (
    <div
      data-intro-curtain={phase}
      aria-hidden={isSplitting}
      className={cn(
        "intro-curtain-root fixed inset-0 z-[80] overflow-hidden select-none print:hidden",
        isSplitting ? "pointer-events-none" : "pointer-events-auto"
      )}
    >
      <div
        className={cn(
          "fixed inset-x-0 top-0 h-1/2 bg-[#05070d] border-b border-cyan-400/20 intro-curtain-top",
          isSplitting && "intro-curtain-top-open"
        )}
      />

      <div
        className={cn(
          "fixed inset-x-0 bottom-0 h-1/2 bg-[#05070d] border-t border-cyan-400/20 intro-curtain-bottom",
          isSplitting && "intro-curtain-bottom-open"
        )}
      />

      <div
        ref={seamRef}
        aria-hidden="true"
        style={{ transform: "scaleX(0)" }}
        className={cn(
          "pointer-events-none fixed inset-x-0 top-1/2 z-10 h-px -translate-y-1/2 origin-center bg-gradient-to-r from-transparent via-cyan-300/90 to-transparent shadow-[0_0_16px_rgba(34,211,238,0.55)] transition-opacity duration-300",
          isSplitting ? "opacity-0" : "opacity-100"
        )}
      />

      <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
        <div
          className={cn(
            "intro-hud-enter relative flex items-center justify-center transition-[opacity,transform] duration-300",
            isSplitting ? "opacity-0 scale-[0.96]" : "opacity-100 scale-100"
          )}
        >
          <div
            aria-hidden="true"
            className="absolute w-56 h-56 sm:w-64 sm:h-64 rounded-full border border-dashed border-cyan-400/25 intro-orbit-cw"
          />
          <div
            aria-hidden="true"
            className="absolute w-40 h-40 sm:w-44 sm:h-44 rounded-full border border-white/10 border-t-cyan-300/60 intro-orbit-ccw"
          />

          <div className="relative flex flex-col items-center text-center">
            <span className="font-mono text-[10px] tracking-[0.24em] uppercase text-cyan-300/75">
              13.75°N 100.50°E · BKK HUB
            </span>
            <span className="mt-2 text-2xl sm:text-3xl font-semibold tracking-[0.28em] text-zinc-50 drop-shadow-[0_0_18px_rgba(34,211,238,0.3)]">
              JHUNT
            </span>
            <span
              ref={counterRef}
              className="mt-2 font-mono text-xs tracking-[0.2em] tabular-nums text-cyan-200/90"
            >
              00%
            </span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => splitActionRef.current?.(true)}
        aria-label="Skip intro animation"
        className={cn(
          "fixed bottom-6 right-6 z-30 inline-flex items-center justify-center min-h-[44px] px-4 rounded-full border border-white/15 bg-[#090d17] text-xs font-mono tracking-[0.18em] uppercase text-zinc-200 hover:border-cyan-400/50 hover:text-cyan-200 active:scale-[0.97] transition-[opacity,border-color,color,transform] duration-200 cursor-pointer",
          isSplitting ? "opacity-0 pointer-events-none" : "opacity-100 pointer-events-auto"
        )}
      >
        Skip
      </button>
    </div>
  );
}
