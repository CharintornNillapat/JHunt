"use client";

import React, { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Banknote,
  Briefcase,
  Calendar,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import SpotlightCard from "./SpotlightCard";
import { formatDate } from "@/lib/format";
import {
  canonicalizeSkill,
  filterJobPostings,
  MARKET_ROLES,
  parseSkillsQueryParam,
  sanitizeExternalUrl,
  type JobPostingItem,
  type JobSourceLabel,
} from "@/lib/market-helpers";
import { cn } from "@/lib/utils";

interface JobsExplorerProps {
  jobs: JobPostingItem[];
}

const PAGE_SIZE = 20;

function formatThbSalary(
  minSalary: number | null,
  maxSalary: number | null,
  currency: string | null
): string | null {
  if ((currency ?? "").trim().toUpperCase() !== "THB") return null;
  const low = minSalary != null && minSalary > 0 ? minSalary : 0;
  const high = maxSalary != null && maxSalary > 0 ? maxSalary : 0;
  if (low === 0 && high === 0) return null;
  if (low > 0 && high > 0 && low !== high) {
    const minVal = Math.min(low, high);
    const maxVal = Math.max(low, high);
    return `฿${minVal.toLocaleString()} - ฿${maxVal.toLocaleString()}/mo`;
  }
  return `฿${(low || high).toLocaleString()}/mo`;
}

export default function JobsExplorer({ jobs }: JobsExplorerProps) {
  const searchParams = useSearchParams();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRole, setSelectedRole] = useState<string>(() => {
    const rawRole = (searchParams.get("role") ?? "").trim();
    return (MARKET_ROLES as readonly string[]).includes(rawRole) ? rawRole : "All";
  });
  const [selectedSource, setSelectedSource] = useState<string>(() => {
    const rawSource = (searchParams.get("source") ?? "").trim().toLowerCase();
    if (rawSource === "jobthai") return "JobThai";
    if (rawSource === "blognone") return "Blognone";
    if (rawSource === "jobsdb") return "JobsDB";
    return "All";
  });
  const [selectedSkills, setSelectedSkills] = useState<string[]>(() =>
    parseSkillsQueryParam(searchParams.get("skills"), searchParams.get("skill"))
  );
  const [salaryOnly, setSalaryOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const hasJobsDb = useMemo(
    () => jobs.some((job) => job.source === "JobsDB"),
    [jobs]
  );

  const sourceOptions = useMemo<readonly string[]>(() => {
    const base: JobSourceLabel[] = ["JobThai", "Blognone"];
    if (hasJobsDb || selectedSource === "JobsDB") {
      base.push("JobsDB");
    }
    return ["All", ...base];
  }, [hasJobsDb, selectedSource]);

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = { All: jobs.length };
    for (const role of MARKET_ROLES) {
      counts[role] = 0;
    }
    for (const job of jobs) {
      if (job.role !== "Other" && counts[job.role] !== undefined) {
        counts[job.role] += 1;
      }
    }
    return counts;
  }, [jobs]);

  const selectedSkillLowerSet = useMemo(
    () => new Set(selectedSkills.map((s) => canonicalizeSkill(s).lower).filter(Boolean)),
    [selectedSkills]
  );

  const filteredJobs = useMemo(
    () =>
      filterJobPostings(jobs, {
        query: searchQuery,
        role: selectedRole,
        source: selectedSource,
        skills: selectedSkills,
        salaryOnly,
      }),
    [jobs, searchQuery, selectedRole, selectedSource, selectedSkills, salaryOnly]
  );

  const visibleJobs = useMemo(
    () => filteredJobs.slice(0, visibleCount),
    [filteredJobs, visibleCount]
  );

  const remainingCount = Math.max(0, filteredJobs.length - visibleJobs.length);
  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedRole !== "All" ||
    selectedSource !== "All" ||
    selectedSkills.length > 0 ||
    salaryOnly;

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setVisibleCount(PAGE_SIZE);
  };

  const handleRoleChange = (role: string) => {
    setSelectedRole(role);
    setVisibleCount(PAGE_SIZE);
  };

  const handleSourceChange = (source: string) => {
    setSelectedSource(source);
    setVisibleCount(PAGE_SIZE);
  };

  const handleSalaryToggle = () => {
    setSalaryOnly((prev) => !prev);
    setVisibleCount(PAGE_SIZE);
  };

  const handleToggleSkill = (skill: string) => {
    const { canonical, lower } = canonicalizeSkill(skill);
    if (!lower) return;
    setSelectedSkills((prev) => {
      const exists = prev.some((item) => canonicalizeSkill(item).lower === lower);
      if (exists) {
        return prev.filter((item) => canonicalizeSkill(item).lower !== lower);
      }
      if (prev.length >= 15) return prev;
      return [...prev, canonical];
    });
    setVisibleCount(PAGE_SIZE);
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedRole("All");
    setSelectedSource("All");
    setSelectedSkills([]);
    setSalaryOnly(false);
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite">
        Showing {visibleJobs.length} of {filteredJobs.length} matching junior tech jobs
      </div>

      {/* Filter Toolbar */}
      <SpotlightCard
        className="p-4 sm:p-6 border border-white/[0.08] bg-[#0c0d12] rounded-2xl"
        spotlightColor="rgba(6, 182, 212, 0.12)"
      >
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search by title, company, location, or skill..."
                aria-label="Search jobs by title, company, location, or skill"
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-zinc-900/90 border border-white/[0.1] rounded-xl text-white placeholder-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus:border-cyan-500/50 transition-colors font-mono min-h-[44px]"
              />
            </div>

            <button
              type="button"
              onClick={handleSalaryToggle}
              aria-pressed={salaryOnly}
              className={cn(
                "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-mono transition-colors duration-150 motion-reduce:transition-none min-h-[44px] shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950",
                salaryOnly
                  ? "bg-emerald-950/80 border-emerald-500/50 text-emerald-300"
                  : "bg-zinc-900/80 border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/[0.16]"
              )}
            >
              <Banknote className="h-4 w-4" />
              <span>Disclosed Salary Only</span>
            </button>
          </div>

          {/* Role Filter Pills */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 uppercase tracking-wider">
              <span>Role Track</span>
              <span className="tabular-nums text-zinc-300">
                {filteredJobs.length.toLocaleString()} matching job
                {filteredJobs.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(["All", ...MARKET_ROLES] as const).map((role) => {
                const isActive = selectedRole === role;
                const count = roleCounts[role] ?? 0;
                return (
                  <button
                    key={role}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleRoleChange(role)}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-mono transition-colors duration-150 motion-reduce:transition-none min-h-[44px] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
                      isActive
                        ? "bg-cyan-950/90 border-cyan-500/50 text-cyan-200"
                        : "bg-zinc-900/70 border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/[0.16]"
                    )}
                  >
                    <span>{role}</span>
                    <span
                      className={cn(
                        "text-[10px] tabular-nums px-1.5 py-0.5 rounded bg-black/30",
                        isActive ? "text-cyan-300" : "text-zinc-400"
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Source Pills + Active Skill Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-white/[0.06]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-400 uppercase tracking-wider mr-1">
                <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-500" />
                <span>Source:</span>
              </span>
              {sourceOptions.map((src) => {
                const isActive = selectedSource === src;
                return (
                  <button
                    key={src}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleSourceChange(src)}
                    className={cn(
                      "px-3 py-2 rounded-lg border text-xs font-mono transition-colors duration-150 motion-reduce:transition-none min-h-[44px] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
                      isActive
                        ? "bg-cyan-950/90 border-cyan-500/50 text-cyan-200"
                        : "bg-zinc-900/70 border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/[0.16]"
                    )}
                  >
                    {src}
                  </button>
                );
              })}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/[0.08] bg-zinc-900/70 text-xs font-mono text-zinc-300 hover:text-rose-300 hover:border-rose-500/30 transition-colors min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Clear all filters</span>
              </button>
            )}
          </div>

          {selectedSkills.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.05]">
              <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">
                Skill Filters (any match):
              </span>
              {selectedSkills.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-lg text-xs font-mono bg-cyan-950/70 border border-cyan-500/40 text-cyan-200"
                >
                  <span>{skill}</span>
                  <button
                    type="button"
                    onClick={() => handleToggleSkill(skill)}
                    aria-label={`Remove ${skill} filter`}
                    className="p-1.5 rounded-md hover:bg-cyan-900/70 text-cyan-300 hover:text-white min-h-[28px] min-w-[28px] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </SpotlightCard>

      {/* Job Results List */}
      {visibleJobs.length > 0 ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleJobs.map((job) => {
              const safeUrl = sanitizeExternalUrl(job.url);
              const thbSalary = formatThbSalary(
                job.minSalary,
                job.maxSalary,
                job.currency
              );
              const displayDate = formatDate(job.postedAt ?? "");

              return (
                <SpotlightCard
                  key={job.id}
                  className="p-5 flex flex-col justify-between gap-4 border border-white/[0.08] bg-[#0d0e12] rounded-xl"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={cn(
                              "text-[10px] font-mono font-semibold px-2 py-0.5 rounded border",
                              job.source === "JobThai"
                                ? "bg-amber-950/60 border-amber-500/30 text-amber-300"
                                : job.source === "Blognone"
                                ? "bg-sky-950/60 border-sky-500/30 text-sky-300"
                                : "bg-zinc-800 border-white/[0.08] text-zinc-300"
                            )}
                          >
                            {job.source}
                          </span>
                          {job.role !== "Other" && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-900 border border-white/[0.08] text-zinc-300">
                              {job.role}
                            </span>
                          )}
                          {job.experienceLevel && (
                            <span className="text-[10px] font-mono text-zinc-400">
                              {job.experienceLevel}
                            </span>
                          )}
                        </div>

                        <h2 className="text-base font-bold text-white leading-snug break-words">
                          {job.title}
                        </h2>

                        <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-400">
                          <span className="inline-flex items-center gap-1.5 text-zinc-300 font-medium">
                            <Briefcase className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                            <span>{job.company}</span>
                          </span>
                          {job.location && (
                            <span className="inline-flex items-center gap-1 text-zinc-400">
                              <MapPin className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                              <span>{job.location}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {thbSalary && (
                        <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-950/70 border border-emerald-500/30 text-emerald-300 text-xs font-mono font-semibold tabular-nums">
                          {thbSalary}
                        </span>
                      )}
                    </div>

                    {job.skills.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {job.skills.slice(0, 6).map((skill) => {
                          const isSelected = selectedSkillLowerSet.has(
                            canonicalizeSkill(skill).lower
                          );
                          return (
                            <button
                              key={skill}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => handleToggleSkill(skill)}
                              title={
                                isSelected
                                  ? `Remove ${skill} filter`
                                  : `Filter jobs requiring ${skill}`
                              }
                              className={cn(
                                "text-[11px] font-mono px-2.5 py-1 rounded border transition-colors min-h-[36px] inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
                                isSelected
                                  ? "bg-cyan-950/80 border-cyan-500/50 text-cyan-200"
                                  : "bg-zinc-900/70 border-white/[0.08] text-zinc-300 hover:text-cyan-300 hover:border-cyan-500/40"
                              )}
                            >
                              {skill}
                            </button>
                          );
                        })}
                        {job.skills.length > 6 && (
                          <span className="text-[11px] font-mono text-zinc-500 px-1.5 py-1 tabular-nums">
                            +{job.skills.length - 6} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400 tabular-nums">
                      <Calendar className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                      <span>{displayDate}</span>
                    </span>

                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-200 hover:text-white text-xs font-mono font-semibold transition-colors min-h-[44px] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                      >
                        <span>Open Original Posting</span>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                      </a>
                    ) : (
                      <span className="inline-flex items-center px-3 py-2 rounded-lg bg-zinc-900/60 border border-white/[0.06] text-xs font-mono text-zinc-500 min-h-[44px]">
                        Link unavailable
                      </span>
                    )}
                  </div>
                </SpotlightCard>
              );
            })}
          </div>

          {remainingCount > 0 && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/[0.1] hover:border-cyan-500/40 text-sm font-mono text-zinc-200 hover:text-cyan-300 transition-colors min-h-[44px] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <span>
                  Show more jobs ({remainingCount.toLocaleString()} remaining)
                </span>
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="p-10 rounded-2xl border border-dashed border-white/[0.1] bg-[#0c0d12] text-center space-y-4">
          <p className="text-sm text-zinc-300">
            No junior tech postings match your current filters.
          </p>
          <p className="text-xs text-zinc-500">
            Try removing a skill filter, switching roles, or turning off the disclosed salary filter.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-950/80 border border-cyan-500/40 text-xs font-mono text-cyan-200 hover:bg-cyan-900 transition-colors min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset filters</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
