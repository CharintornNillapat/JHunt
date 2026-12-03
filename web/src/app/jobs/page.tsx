import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight, Banknote, Briefcase, Compass, Layers } from "lucide-react";
import JobsExplorer from "@/components/JobsExplorer";
import JobsSkeleton from "@/components/JobsSkeleton";
import ScrollReveal from "@/components/ScrollReveal";
import SpotlightCard from "@/components/SpotlightCard";
import { getJuniorJobPostings } from "@/lib/turso";

export const metadata: Metadata = {
  title: "Junior Tech Jobs in Thailand",
  description:
    "Browse entry-level and junior (0-2 yrs) software engineering job postings in Thailand with extracted tech stacks, disclosed THB salaries, and links to original job ads.",
  openGraph: {
    title: "Junior Tech Jobs in Thailand | JHunt",
    description:
      "Browse entry-level and junior (0-2 yrs) software engineering job postings in Thailand with extracted tech stacks, disclosed THB salaries, and links to original job ads.",
    url: "/jobs",
  },
};

export const revalidate = 3600;

export default async function JobsPage() {
  const jobs = await getJuniorJobPostings(500);

  const salaryCount = jobs.filter(
    (job) =>
      (job.currency ?? "").toUpperCase() === "THB" &&
      ((job.minSalary ?? 0) > 0 || (job.maxSalary ?? 0) > 0)
  ).length;
  const distinctSources = new Set(jobs.map((job) => job.source)).size;

  return (
    <div className="flex-1 flex flex-col">
      {/* Header Section */}
      <section className="relative overflow-hidden border-b border-white/[0.06] bg-transparent py-10 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative flex flex-col md:flex-row md:items-end md:justify-between gap-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/60 backdrop-blur-md border border-cyan-500/30 text-cyan-300 text-[11px] font-mono tracking-wide mb-4 shadow-sm">
              <Briefcase className="h-3 w-3 text-cyan-400" />
              <span>Entry & Junior (0-2 yrs) Postings</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white mb-4">
              Thailand Junior{" "}
              <span className="bg-gradient-to-r from-cyan-400 via-sky-300 to-indigo-400 bg-clip-text text-transparent">
                Tech Jobs
              </span>
            </h1>

            <p className="text-zinc-400 text-sm sm:text-base leading-relaxed">
              Browse verified entry-level software, data, and cloud openings across Thailand,
              filter by skills or role track, and open the original job ad directly to apply.
            </p>
          </div>

          <Link
            href="/analytics"
            className="self-start md:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0a0c12]/65 backdrop-blur-xl hover:bg-cyan-950/70 border border-white/[0.12] hover:border-cyan-500/40 text-xs font-mono text-cyan-300 transition-colors min-h-[44px] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <Compass className="h-4 w-4 shrink-0" />
            <span>Benchmark Your Stack</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        </div>
      </section>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex-1 w-full">
        <ScrollReveal className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <SpotlightCard className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-zinc-400 mb-2">
              <span className="text-xs font-mono">Open Junior Postings</span>
              <Briefcase className="h-4 w-4 text-cyan-400" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white tracking-tight">
              {jobs.length.toLocaleString()}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1 font-mono">
              Senior and Lead titles excluded
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-zinc-400 mb-2">
              <span className="text-xs font-mono">Disclosed THB Salaries</span>
              <Banknote className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white tracking-tight">
              {salaryCount.toLocaleString()}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1 font-mono">
              Postings with monthly THB pay ranges
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-zinc-400 mb-2">
              <span className="text-xs font-mono">Active Job Boards</span>
              <Layers className="h-4 w-4 text-indigo-400" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white tracking-tight">
              {distinctSources}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1 font-mono">
              Direct links to original employer ads
            </div>
          </SpotlightCard>
        </div>

        <Suspense fallback={<JobsSkeleton />}>
          <JobsExplorer jobs={jobs} />
        </Suspense>
        </ScrollReveal>
      </main>
    </div>
  );
}
