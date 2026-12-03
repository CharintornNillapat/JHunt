"use client";

import React, { useRef, useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import { dispatchWebGLPulse } from "@/lib/webgl-events";

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
}

export default function SpotlightCard({
  children,
  className,
  spotlightColor = "rgba(34, 211, 238, 0.28)",
  ...props
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const lastPulseTimeRef = useRef<number>(0);
  const [mousePos, setMousePos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [isHovered, setIsHovered] = useState(false);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!cardRef.current || e.pointerType !== "mouse") return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setMousePos({ x, y });

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || rect.width <= 0 || rect.height <= 0) return;

    const normX = (x / rect.width) * 2 - 1;
    const normY = (y / rect.height) * 2 - 1;
    setTilt({
      rx: Number((-normY * 6.5).toFixed(2)),
      ry: Number((normX * 6.5).toFixed(2)),
    });
  }, []);

  const handlePointerEnter = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    setIsHovered(true);

    const now = performance.now();
    if (now - lastPulseTimeRef.current > 200) {
      lastPulseTimeRef.current = now;
      dispatchWebGLPulse({ kind: "card-hover", intensity: 0.4 });
    }
  }, []);

  const handlePointerLeave = useCallback(() => {
    setIsHovered(false);
    setTilt({ rx: 0, ry: 0 });
  }, []);

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      style={
        isHovered
          ? {
              transform: `perspective(800px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(-6px)`,
            }
          : undefined
      }
      className={cn(
        "relative rounded-xl border border-white/[0.11] bg-[#0a0e18]/82 shadow-lg shadow-black/25 overflow-hidden transition-[transform,border-color,box-shadow] duration-200 ease-out group",
        "hover:border-cyan-400/30 hover:shadow-2xl hover:shadow-cyan-950/35 active:translate-y-0",
        "motion-reduce:transform-none motion-reduce:transition-none",
        className
      )}
      {...props}
    >
      {/* Top Specular Glass Highlight */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.20] to-transparent z-10"
        aria-hidden="true"
      />
      {/* Radial Spotlight Glow */}
      <div
        className="pointer-events-none absolute -inset-px transition-opacity duration-300 z-0"
        style={{
          opacity: isHovered ? 1 : 0,
          background: `radial-gradient(280px circle at ${mousePos.x}px ${mousePos.y}px, ${spotlightColor}, transparent 75%), radial-gradient(360px circle at ${mousePos.x}px ${mousePos.y}px, rgba(99, 102, 241, 0.14), transparent 80%)`,
        }}
        aria-hidden="true"
      />
      {/* Animated Iridescent Conic Border Sheen */}
      <div
        className="pointer-events-none absolute inset-0 rounded-xl iridescent-border transition-opacity duration-300 z-0 motion-reduce:animate-none"
        style={{
          opacity: isHovered ? 0.95 : 0,
        }}
        aria-hidden="true"
      />
      {/* Card Content Container */}
      <div className="relative z-10 w-full h-full flex flex-col">{children}</div>
    </div>
  );
}
