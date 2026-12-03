import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BarChart3, Briefcase, ChevronDown } from "lucide-react";
import { getAllProjects } from "@/lib/turso";
import BlueprintCatalog from "@/components/BlueprintCatalog";
import ScrollReveal from "@/components/ScrollReveal";

export const metadata: Metadata = {
  title: "Portfolio Project Blueprints",
  description:
    "Practical portfolio projects inspired by real entry-level and junior (0-2 yrs) engineering jobs in Thailand across Backend, Frontend, Full-Stack, Data, AI/ML, and Cloud/DevOps.",
  openGraph: {
    title: "Portfolio Project Blueprints | JHunt",
    description:
      "Practical portfolio projects inspired by real entry-level and junior (0-2 yrs) engineering jobs in Thailand.",
    url: "/",
  },
};

export const revalidate = 3600;

export default async function HomePage() {
  const projects = await getAllProjects();

  return (
    <div className="flex-1 flex flex-col relative">
      {/* Full-Viewport Editorial Hero Above Persistent Global WebGL Stage */}
      <section className="relative isolate overflow-hidden border-b border-white/[0.06] min-h-[72vh] lg:min-h-[78vh] flex items-center py-14 sm:py-20">
        <div
          className="pointer-events-none absolute inset-0 z-[5] hidden md:block bg-gradient-to-r from-[#05070d]/85 via-[#05070d]/45 to-transparent"
          aria-hidden="true"
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 w-full">
          <div className="max-w-3xl">
            {/* Hero Badge */}
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/60 backdrop-blur-md border border-cyan-500/30 text-cyan-300 text-[11px] font-mono tracking-wide mb-6 shadow-sm">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping motion-reduce:hidden absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-cyan-400" />
              </span>
              <span>Thailand Junior Tech Projects</span>
            </div>

            {/* Hero Heading */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white mb-5 leading-[1.08]">
              Portfolio{" "}
              <span className="bg-gradient-to-r from-cyan-400 via-sky-300 to-indigo-400 bg-clip-text text-transparent">
                Project Blueprints
              </span>
            </h1>

            {/* Subtitle */}
            <p className="text-zinc-300/90 text-sm sm:text-base leading-relaxed mb-8 max-w-2xl">
              Practical portfolio projects inspired by real entry-level and junior
              (0-2 yrs) engineering jobs in Thailand across Backend, Frontend,
              Full-Stack, Data, AI/ML, and Cloud/DevOps.
            </p>

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#catalog"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 backdrop-blur-xl border border-cyan-400/40 text-sm font-medium text-cyan-100 shadow-lg shadow-cyan-950/30 transition-all duration-150 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <span>Explore Blueprints</span>
                <ArrowRight className="h-4 w-4 text-cyan-300" />
              </a>
              <Link
                href="/jobs"
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#0a0c12]/65 hover:bg-[#0e121c]/80 backdrop-blur-xl border border-white/[0.12] hover:border-white/[0.22] text-sm font-medium text-zinc-200 transition-all duration-150 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <Briefcase className="h-4 w-4 text-cyan-400" />
                <span>Browse Live Jobs</span>
              </Link>
              <Link
                href="/analytics"
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#0a0c12]/65 hover:bg-[#0e121c]/80 backdrop-blur-xl border border-white/[0.12] hover:border-white/[0.22] text-sm font-medium text-zinc-200 transition-all duration-150 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <BarChart3 className="h-4 w-4 text-indigo-400" />
                <span>Check Your Stack</span>
              </Link>
            </div>
          </div>

          {/* Subtle Scroll Cue */}
          <a
            href="#catalog"
            className="mt-12 inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400 hover:text-cyan-300 transition-colors"
          >
            <ChevronDown className="h-3.5 w-3.5 animate-bounce motion-reduce:animate-none" />
            <span>Scroll to explore blueprints</span>
          </a>
        </div>
      </section>

      {/* Catalog Main */}
      <main id="catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex-1 w-full">
        <ScrollReveal>
          <BlueprintCatalog initialProjects={projects} />
        </ScrollReveal>
      </main>
    </div>
  );
}
