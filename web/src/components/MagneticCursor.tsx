"use client";

import { useEffect, useRef, useState } from "react";

export default function MagneticCursor() {
  const [isEnabled, setIsEnabled] = useState(false);
  const [cursorLabel, setCursorLabel] = useState<string>("");
  const [isPressed, setIsPressed] = useState(false);

  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const isFinePointer = window.matchMedia("(pointer: fine)").matches;
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!isFinePointer || prefersReduced) return;

    const enableRaf = requestAnimationFrame(() => setIsEnabled(true));

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let currentLabel = "";
    let activeMagneticEl: HTMLElement | null = null;
    let activeMagneticRect: DOMRect | null = null;
    let animId = 0;

    const resetMagnetic = () => {
      if (activeMagneticEl) {
        activeMagneticEl.style.transform = "";
        activeMagneticEl = null;
      }
      activeMagneticRect = null;
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.34;
      currentY += (targetY - currentY) * 0.34;

      const settled =
        Math.abs(targetX - currentX) < 0.15 && Math.abs(targetY - currentY) < 0.15;
      if (settled) {
        currentX = targetX;
        currentY = targetY;
      }

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) translate(-50%, -50%)`;
      }
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate(-50%, -50%)`;
      }

      if (settled) {
        animId = 0;
        return;
      }
      animId = requestAnimationFrame(tick);
    };

    const ensureAnimating = () => {
      if (!animId) {
        animId = requestAnimationFrame(tick);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      targetX = e.clientX;
      targetY = e.clientY;
      ensureAnimating();

      const target = e.target as HTMLElement | null;
      const cursorEl = target?.closest<HTMLElement>("[data-cursor]");
      const nextLabel = cursorEl?.getAttribute("data-cursor") ?? "";
      if (nextLabel !== currentLabel) {
        currentLabel = nextLabel;
        setCursorLabel(nextLabel);
      }

      const magneticEl = target?.closest<HTMLElement>("[data-magnetic]");
      if (magneticEl !== activeMagneticEl) {
        resetMagnetic();
        activeMagneticEl = magneticEl ?? null;
        activeMagneticRect = activeMagneticEl
          ? activeMagneticEl.getBoundingClientRect()
          : null;
      }
      if (activeMagneticEl) {
        if (!activeMagneticRect) {
          activeMagneticRect = activeMagneticEl.getBoundingClientRect();
        }
        const rect = activeMagneticRect;
        if (rect.width > 0 && rect.height > 0) {
          const offsetX = Math.max(
            -9,
            Math.min(9, ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * 9)
          );
          const offsetY = Math.max(
            -9,
            Math.min(9, ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * 9)
          );
          activeMagneticEl.style.transform = `translate3d(${offsetX.toFixed(1)}px, ${offsetY.toFixed(1)}px, 0)`;
        }
      }
    };

    const handleScrollInvalidate = () => {
      activeMagneticRect = null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse") setIsPressed(true);
    };

    const handlePointerUp = () => {
      setIsPressed(false);
    };

    const handleMouseLeave = () => {
      targetX = -100;
      targetY = -100;
      currentLabel = "";
      setCursorLabel("");
      resetMagnetic();
      ensureAnimating();
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("scroll", handleScrollInvalidate, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("pointerup", handlePointerUp, { passive: true });
    document.addEventListener("mouseleave", handleMouseLeave);

    return () => {
      cancelAnimationFrame(enableRaf);
      if (animId) cancelAnimationFrame(animId);
      resetMagnetic();
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("scroll", handleScrollInvalidate);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      document.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, []);

  if (!isEnabled) return null;

  return (
    <div
      data-custom-cursor="true"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70] overflow-hidden select-none print:hidden"
    >
      {/* Core Pointer Dot */}
      <div
        ref={dotRef}
        className="fixed top-0 left-0 h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.85)] transition-opacity duration-150"
        style={{ opacity: cursorLabel ? 0 : 0.95 }}
      />

      {/* Damped Outer Halo / Label Pill */}
      <div
        ref={ringRef}
        className={
          cursorLabel
            ? "fixed top-0 left-0 flex items-center justify-center rounded-full border border-cyan-400/50 bg-[#070b14]/92 px-3 py-1 text-[10px] font-mono font-semibold tracking-widest text-cyan-200 shadow-lg shadow-cyan-950/50 transition-[width,height,background-color,border-color] duration-150"
            : "fixed top-0 left-0 flex items-center justify-center rounded-full border border-cyan-400/40 bg-cyan-500/[0.04] transition-[width,height,background-color,border-color] duration-150"
        }
        style={
          cursorLabel
            ? { transform: "translate3d(-100px, -100px, 0) translate(-50%, -50%)" }
            : {
                width: isPressed ? "26px" : "34px",
                height: isPressed ? "26px" : "34px",
                transform: "translate3d(-100px, -100px, 0) translate(-50%, -50%)",
              }
        }
      >
        {cursorLabel || null}
      </div>
    </div>
  );
}
