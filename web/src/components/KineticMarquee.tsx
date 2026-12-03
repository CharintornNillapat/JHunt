"use client";

import { useEffect, useRef } from "react";

interface KineticMarqueeProps {
  items: string[];
}

export default function KineticMarquee({ items }: KineticMarqueeProps) {
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    let lastY = window.scrollY;
    let currentSkew = 0;
    let targetSkew = 0;
    let rafId = 0;

    const handleScroll = () => {
      const nextY = window.scrollY;
      const delta = nextY - lastY;
      lastY = nextY;
      targetSkew = Math.max(-3, Math.min(3, delta * 0.14));
    };

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      currentSkew += (targetSkew - currentSkew) * 0.12;
      targetSkew *= 0.88;
      if (trackRef.current && Math.abs(currentSkew) > 0.01) {
        trackRef.current.style.transform = `skewX(${currentSkew.toFixed(2)}deg)`;
      } else if (trackRef.current) {
        trackRef.current.style.transform = "";
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  if (items.length === 0) return null;

  const renderSequence = (prefix: string) => (
    <div className="flex items-center gap-3 pr-3 shrink-0">
      {items.map((item, idx) => (
        <span
          key={`${prefix}-${idx}-${item}`}
          className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/[0.03] border border-white/[0.08] text-xs font-mono text-zinc-300 tracking-wide whitespace-nowrap"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400/80" />
          <span>{item}</span>
        </span>
      ))}
    </div>
  );

  return (
    <div
      className="relative w-full overflow-hidden border-y border-white/10 bg-[#06080f]/45 backdrop-blur-md py-3.5 group select-none"
      aria-label="In-demand engineering skills across Thailand blueprints"
    >
      <div
        className="pointer-events-none absolute inset-y-0 left-0 w-16 sm:w-28 bg-gradient-to-r from-[#06080f]/65 to-transparent z-10"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-y-0 right-0 w-16 sm:w-28 bg-gradient-to-l from-[#06080f]/65 to-transparent z-10"
        aria-hidden="true"
      />

      <div ref={trackRef} className="transition-transform duration-75 ease-out">
        <div className="flex w-max animate-marquee group-hover:[animation-play-state:paused] motion-reduce:animate-none">
          {renderSequence("track-a")}
          <div aria-hidden="true">{renderSequence("track-b")}</div>
        </div>
      </div>
    </div>
  );
}
