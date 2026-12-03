"use client";

import dynamic from "next/dynamic";

const ThreeCanvas = dynamic(() => import("@/components/ThreeCanvas"), {
  ssr: false,
  loading: () => (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[#05070d] print:hidden"
      aria-hidden="true"
    />
  ),
});

export default function GlobalWebGLStage() {
  return <ThreeCanvas />;
}
