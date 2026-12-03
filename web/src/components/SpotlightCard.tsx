"use client";

import React, { useRef, useState, useCallback } from "react";
import { cn } from "@/lib/utils";

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
}

export default function SpotlightCard({
  children,
  className,
  spotlightColor = "rgba(6, 182, 212, 0.14)",
  ...props
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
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
      rx: Number((-normY * 2.5).toFixed(2)),
      ry: Number((normX * 2.5).toFixed(2)),
    });
  }, []);

  const handlePointerEnter = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") {
      setIsHovered(true);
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
              transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(-2px)`,
            }
          : undefined
      }
      className={cn(
        "relative rounded-xl border border-white/[0.10] bg-[#0a0c12]/62 backdrop-blur-xl shadow-lg shadow-black/25 overflow-hidden transition-all duration-200 ease-out group",
        "hover:border-white/[0.16] hover:shadow-xl hover:shadow-cyan-950/25 active:translate-y-0",
        "motion-reduce:transform-none motion-reduce:transition-none",
        className
      )}
      {...props}
    >
      {/* Top Specular Glass Highlight */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.16] to-transparent z-10"
        aria-hidden="true"
      />
      {/* Radial Spotlight Glow */}
      <div
        className="pointer-events-none absolute -inset-px transition-opacity duration-300 z-0"
        style={{
          opacity: isHovered ? 1 : 0,
          background: `radial-gradient(160px circle at ${mousePos.x}px ${mousePos.y}px, ${spotlightColor}, transparent 80%), radial-gradient(420px circle at ${mousePos.x}px ${mousePos.y}px, rgba(6, 182, 212, 0.05), transparent 80%)`,
        }}
        aria-hidden="true"
      />
      {/* Subtle border sheen */}
      <div
        className="pointer-events-none absolute inset-0 rounded-xl transition-opacity duration-300 z-0"
        style={{
          opacity: isHovered ? 0.85 : 0,
          boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.14)",
        }}
        aria-hidden="true"
      />
      {/* Card Content Container */}
      <div className="relative z-10 w-full h-full flex flex-col">{children}</div>
    </div>
  );
}
