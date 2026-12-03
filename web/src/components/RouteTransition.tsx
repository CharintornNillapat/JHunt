"use client";

import React, { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { dispatchWebGLPulse } from "@/lib/webgl-events";

export default function RouteTransition({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const prevPathRef = useRef<string>(pathname);

  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      dispatchWebGLPulse({ kind: "route-change", intensity: 0.55 });
    }
  }, [pathname]);

  return (
    <div
      key={pathname}
      className="flex-1 flex flex-col animate-route-enter motion-reduce:animate-none"
    >
      {children}
    </div>
  );
}
