import type { Metadata } from "next";
import Link from "next/link";
import { getMarketAnalytics, calculateSkillGap } from "@/lib/turso";
import AnalyticsWorkspace from "@/components/AnalyticsWorkspace";
import ScrollReveal from "@/components/ScrollReveal";
import SpotlightCard from "@/components/SpotlightCard";
import { ArrowUpRight, Banknote, Flame, Layers, Sparkles } from "lucide-react";

export const metadata: Metadata = {
  title: "Thailand Tech Market Analytics",
  description:
    "In-demand programming languages, frameworks, tools, stack benchmarking, and disclosed THB salary ranges for entry-level and junior software engineers in Thailand.",
  openGraph: {
    title: "Thailand Tech Market Analytics | JHunt",
    description:
      "In-demand programming languages, frameworks, tools, stack benchmarking, and disclosed THB salary ranges for entry-level and junior software engineers in Thailand.",
    url: "/analytics",
  },
};

export const revalidate = 3600;

export default async function AnalyticsPage() {
  const [analytics, initialSkillGap] = await Promise.all([
    getMarketAnalytics(),
    calculateSkillGap([]),
  ]);

  if (!analytics) {
    return (
      <main className="max-w-7xl mx-auto px-4 py-16 text-sm text-zinc-400">
        No extracted job data yet. This page fills in after the daily pipeline completes its first extraction run.
      </main>
    );
  }

  const topSkill = analytics.topSkill ?? analytics.languages[0] ?? null;
  const jobsSubtext =
    analytics.analyzedPostingsCount > analytics.totalJobs
      ? `Entry & Junior (0-2 yrs) with skills (from ${analytics.analyzedPostingsCount.toLocaleString()} postings scanned)`
      : "Entry & Junior (0-2 yrs) with skills";

  const hasSalaryAvg =
    analytics.overallAvgSalary != null &&
    analytics.overallAvgSalary > 0 &&
    analytics.overallSalarySampleCount >= 5;

  return (
    <div className="flex-1 flex flex-col">
      {/* Header Section */}
      <section className="relative overflow-hidden border-b border-white/[0.06] bg-transparent py-10 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/60 backdrop-blur-md border border-cyan-500/30 text-cyan-300 text-[11px] font-mono tracking-wide mb-4 shadow-sm">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping motion-reduce:hidden absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-cyan-400" />
              </span>
              <span>Thailand Entry & Junior Tech Market</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white mb-4">
              Thailand Tech Market{" "}
              <span className="bg-gradient-to-r from-cyan-400 via-sky-300 to-indigo-400 bg-clip-text text-transparent">
                Analytics
              </span>
            </h1>

            <p className="text-zinc-200/90 text-sm sm:text-base leading-relaxed">
              Explore the most requested skills for entry-level and junior (0-2 yrs) engineering
              roles in Thailand, benchmark your own stack, and check disclosed THB monthly salaries.
            </p>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex-1 w-full">
        <ScrollReveal className="space-y-10">
          {/* 4 Job-Seeker KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SpotlightCard className="p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-zinc-400 mb-3">
                <span className="text-xs font-mono">Analyzed Junior Jobs</span>
                <Layers className="h-4 w-4 text-cyan-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white tracking-tight">
                {analytics.totalJobs.toLocaleString()}
              </div>
              <div className="text-[11px] text-zinc-400 mt-1 font-mono">
                {jobsSubtext}
              </div>
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-zinc-400 mb-3">
                <span className="text-xs font-mono">#1 Most Requested Skill</span>
                <Flame className="h-4 w-4 text-sky-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-bold font-mono text-white tracking-tight truncate">
                {topSkill ? topSkill.name : "None yet"}
              </div>
              <div className="text-[11px] text-zinc-400 mt-1 font-mono tabular-nums">
                {topSkill
                  ? `${topSkill.percentage ?? 0}% of jobs (n=${topSkill.count.toLocaleString()})`
                  : "Waiting for extracted skills"}
              </div>
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-zinc-400 mb-3">
                <span className="text-xs font-mono">Junior Avg Salary</span>
                <Banknote className="h-4 w-4 text-indigo-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white tracking-tight">
                {hasSalaryAvg ? `฿${analytics.overallAvgSalary!.toLocaleString()}/mo` : "N/A"}
              </div>
              <div className="text-[11px] text-zinc-400 mt-1 font-mono tabular-nums">
                {hasSalaryAvg
                  ? `Disclosed THB postings (n=${analytics.overallSalarySampleCount})`
                  : "Needs 5+ disclosed THB postings"}
              </div>
            </div>
          </SpotlightCard>

          <Link
            href="/"
            className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#08080a] group"
          >
            <SpotlightCard className="p-5 h-full flex flex-col justify-between group-hover:border-emerald-500/40 transition-colors">
              <div>
                <div className="flex items-center justify-between text-zinc-400 mb-3">
                  <span className="text-xs font-mono">Portfolio Blueprints</span>
                  <Sparkles className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white tracking-tight">
                  {analytics.totalBlueprints.toLocaleString()}
                </div>
                <div className="text-[11px] text-emerald-400 group-hover:text-emerald-300 mt-1 font-mono inline-flex items-center gap-1">
                  <span>Browse project specs</span>
                  <ArrowUpRight className="h-3 w-3" />
                </div>
              </div>
            </SpotlightCard>
          </Link>
        </div>

        {/* Unified Interactive Workspace */}
        <AnalyticsWorkspace
          analytics={analytics}
          initialSkillGap={initialSkillGap}
        />
        </ScrollReveal>
      </main>
    </div>
  );
}
