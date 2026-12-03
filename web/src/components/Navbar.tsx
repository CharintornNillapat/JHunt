"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Terminal, BarChart3, Briefcase, Layers } from "lucide-react";
import { cn } from "@/lib/utils";

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg
      role="img"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
    >
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
    </svg>
  );
}

export default function Navbar() {
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 24);
    };
    const rafId = requestAnimationFrame(onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const navItems = [
    { href: "/", label: "Blueprints", icon: Layers },
    { href: "/jobs", label: "Jobs", icon: Briefcase },
    { href: "/analytics", label: "Market Analytics", icon: BarChart3 },
  ];

  return (
    <>
      <div
        className="fixed top-0 inset-x-0 h-24 bg-gradient-to-b from-[#05070d]/95 via-[#05070d]/65 to-transparent pointer-events-none z-40 print:hidden"
        aria-hidden="true"
      />
      <header className="sticky top-3 z-50 w-full px-3 sm:px-6 print:hidden">
      <div
        className={cn(
          "max-w-6xl mx-auto h-14 px-3 sm:px-5 rounded-2xl flex items-center justify-between backdrop-blur-md border transition-[background-color,border-color,box-shadow] duration-200",
          isScrolled
            ? "bg-[#080a10]/80 border-cyan-500/25 shadow-xl shadow-cyan-950/30"
            : "bg-[#0a0c12]/65 border-white/[0.10] shadow-lg shadow-black/25"
        )}
      >
        {/* Brand / Logo */}
        <div className="flex items-center gap-3 sm:gap-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#08080a] rounded-lg"
          >
            <div className="h-8 w-8 rounded-lg bg-gradient-to-tr from-cyan-500 via-sky-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-500/20 group-hover:scale-[1.03] active:scale-95 transition-transform duration-200 ease-out">
              <Terminal className="h-4 w-4 text-white" />
            </div>
            <span className="font-bold text-sm sm:text-base tracking-tight bg-gradient-to-r from-white via-zinc-200 to-zinc-400 bg-clip-text text-transparent">
              JHunt
            </span>
          </Link>

          {/* Navigation Links with animated active pill */}
          <nav className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.06]">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.label}
                  className={cn(
                    "relative flex items-center gap-2 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-900",
                    isActive ? "text-cyan-300" : "text-zinc-400 hover:text-zinc-200"
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="activeNavPill"
                      className="absolute inset-0 rounded-lg bg-cyan-950/70 border border-cyan-500/30 shadow-sm"
                      transition={{ type: "spring", stiffness: 380, damping: 28 }}
                    />
                  )}
                  <Icon className="h-3.5 w-3.5 relative z-10" />
                  <span className="relative z-10 hidden sm:inline">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* GitHub link */}
        <div className="flex items-center gap-3">
          <a
            href="https://github.com/CharintornNillapat/JHunt"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.10] hover:border-white/[0.20] hover:bg-white/[0.10] text-zinc-300 hover:text-white active:scale-95 transition-[background-color,border-color,color,transform] duration-150 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-1 focus-visible:ring-offset-[#08080a]"
          >
            <GithubIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">GitHub</span>
          </a>
        </div>
      </div>
    </header>
    </>
  );
}
