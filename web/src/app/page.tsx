import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BarChart3, Briefcase, ChevronDown } from "lucide-react";
import { parseTechStack } from "@/lib/format";
import { getAllProjects } from "@/lib/turso";
import BlueprintCatalog from "@/components/BlueprintCatalog";
import KineticMarquee from "@/components/KineticMarquee";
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

  const seenTokens = new Set<string>();
  const marqueeItems: string[] = [];
  for (const project of projects) {
    if (project.role && !seenTokens.has(project.role)) {
      seenTokens.add(project.role);
      marqueeItems.push(project.role);
    }
    for (const tech of parseTechStack(project.tech_stack)) {
      if (!seenTokens.has(tech)) {
        seenTokens.add(tech);
        marqueeItems.push(tech);
      }
      if (marqueeItems.length >= 20) break;
    }
    if (marqueeItems.length >= 20) break;
  }

  const resolvedMarquee =
    marqueeItems.length > 0
      ? marqueeItems
      : [
          "TypeScript",
          "Python",
          "FastAPI",
          "Next.js",
          "PostgreSQL",
          "Docker",
          "AWS",
          "Go",
          "React",
          "Redis",
        ];

  return (
    <div className="flex-1 flex flex-col relative">
      {/* Full-Viewport Editorial Hero Above Persistent Global WebGL Stage */}
      <section className="relative isolate overflow-hidden min-h-[72vh] lg:min-h-[82vh] flex items-center py-14 sm:py-20">
        <div
          className="pointer-events-none absolute inset-0 z-[5] bg-[radial-gradient(ellipse_at_22%_46%,rgba(5,7,13,0.52)_0%,rgba(5,7,13,0.16)_46%,transparent_74%)]"
          aria-hidden="true"
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 w-full">
          <div className="max-w-4xl">
            {/* Hero Badge */}
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/60 backdrop-blur-md border border-cyan-500/30 text-cyan-300 text-[11px] font-mono tracking-wide mb-6 shadow-sm">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping motion-reduce:hidden absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-cyan-400" />
              </span>
              <span>Thailand Junior Tech Projects</span>
            </div>

            {/* Editorial Display Headline */}
            <h1 className="text-[clamp(3.2rem,7.5vw,5.75rem)] font-extrabold tracking-[-0.04em] leading-[0.98] text-white mb-6">
              <span className="block overflow-hidden">
                <span className="block hero-reveal-line motion-reduce:animate-none hero-stroke-text">
                  Portfolio
                </span>
              </span>
              <span className="block overflow-hidden">
                <span
                  className="block hero-reveal-line motion-reduce:animate-none bg-gradient-to-r from-white via-cyan-200 to-indigo-300 bg-clip-text text-transparent"
                  style={{ animationDelay: "90ms" }}
                >
                  Project Blueprints
                </span>
              </span>
            </h1>

            {/* Subtitle */}
            <p className="text-zinc-200/90 text-sm sm:text-base lg:text-lg leading-relaxed mb-8 max-w-2xl">
              Practical portfolio projects inspired by real entry-level and junior
              (0-2 yrs) engineering jobs in Thailand across Backend, Frontend,
              Full-Stack, Data, AI/ML, and Cloud/DevOps.
            </p>

            {/* Magnetic Primary Actions */}
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#catalog"
                data-magnetic=""
                data-cursor="EXPLORE"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 backdrop-blur-xl border border-cyan-400/45 text-sm font-medium text-cyan-100 shadow-lg shadow-cyan-950/35 transition-all duration-150 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <span>Explore Blueprints</span>
                <ArrowRight className="h-4 w-4 text-cyan-300" />
              </a>
              <Link
                href="/jobs"
                data-magnetic=""
                data-cursor="OPEN"
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#0a0c12]/65 hover:bg-[#0e121c]/80 backdrop-blur-xl border border-white/[0.12] hover:border-white/[0.24] text-sm font-medium text-zinc-200 transition-all duration-150 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <Briefcase className="h-4 w-4 text-cyan-400" />
                <span>Browse Live Jobs</span>
              </Link>
              <Link
                href="/analytics"
                data-magnetic=""
                data-cursor="OPEN"
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#0a0c12]/65 hover:bg-[#0e121c]/80 backdrop-blur-xl border border-white/[0.12] hover:border-white/[0.24] text-sm font-medium text-zinc-200 transition-all duration-150 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <BarChart3 className="h-4 w-4 text-indigo-400" />
                <span>Check Your Stack</span>
              </Link>
            </div>
          </div>

          {/* Subtle Scroll Cue */}
          <a
            href="#catalog"
            className="mt-12 inline-flex items-center gap-1.5 text-xs font-mono text-zinc-200/90 hover:text-cyan-300 transition-colors"
          >
            <ChevronDown className="h-3.5 w-3.5 animate-bounce motion-reduce:animate-none" />
            <span>Scroll to explore blueprints</span>
          </a>
        </div>
      </section>

      <KineticMarquee items={resolvedMarquee} />

      {/* Catalog Main */}
      <main
        id="catalog"
        className="scroll-mt-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex-1 w-full"
      >
        <ScrollReveal>
          <BlueprintCatalog initialProjects={projects} />
        </ScrollReveal>
      </main>
    </div>
  );
}
