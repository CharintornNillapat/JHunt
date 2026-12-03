"use client";

import React, { useState, useEffect, useRef, useTransition } from "react";
import Link from "next/link";
import {
  Sparkles,
  Plus,
  X,
  TrendingUp,
  Check,
  CheckCircle2,
  Search,
  ArrowUpRight,
  Layers,
  Banknote,
  Briefcase,
  Compass,
  MapPin,
} from "lucide-react";
import SpotlightCard from "./SpotlightCard";
import type { SkillGapResponse } from "@/lib/skill-gap-types";
import { canonicalizeSkill, sanitizeExternalUrl } from "@/lib/market-helpers";
import { dispatchWebGLPulse } from "@/lib/webgl-events";
import { cn } from "@/lib/utils";

interface SkillGapMatcherProps {
  initialData?: SkillGapResponse | null;
  selectedSkills: string[];
  onAddSkill: (skill: string) => void;
  onRemoveSkill: (skill: string) => void;
  onSetSkills: (skills: string[]) => void;
}

interface StackPreset {
  id: string;
  label: string;
  description: string;
  skills: string[];
}

const STACK_PRESETS: StackPreset[] = [
  {
    id: "backend-junior",
    label: "Backend Junior",
    description: "Core APIs, SQL databases, and containers",
    skills: ["Python", "SQL", "Docker", "REST API"],
  },
  {
    id: "frontend-junior",
    label: "Frontend Junior",
    description: "Modern React, TypeScript, and UI styling",
    skills: ["TypeScript", "React", "Next.js", "Tailwind CSS"],
  },
  {
    id: "fullstack-ts",
    label: "Full-Stack JS/TS",
    description: "End-to-end TypeScript, React, Node.js, and PostgreSQL",
    skills: ["TypeScript", "React", "Node.js", "PostgreSQL"],
  },
  {
    id: "data-analytics",
    label: "Data & Analytics",
    description: "SQL querying, Python, BI dashboards, and analytics",
    skills: ["Python", "SQL", "Power BI", "Data Analytics"],
  },
];

function RadialGauge({
  percentage,
  isHighlight,
}: {
  percentage: number;
  isHighlight?: boolean;
}) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (Math.min(100, Math.max(0, percentage)) / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center shrink-0">
      <svg
        className="w-16 h-16 sm:w-24 sm:h-24 transform -rotate-90 transition-transform duration-500 motion-reduce:transition-none"
        viewBox="0 0 96 96"
        aria-hidden="true"
      >
        <circle
          cx="48"
          cy="48"
          r={radius}
          className="text-zinc-800/80 stroke-current"
          strokeWidth="7"
          fill="transparent"
        />
        <circle
          cx="48"
          cy="48"
          r={radius}
          className={cn(
            "stroke-current transition-all duration-700 ease-out motion-reduce:transition-none",
            isHighlight ? "text-emerald-400" : "text-cyan-400"
          )}
          strokeWidth="7"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          fill="transparent"
        />
      </svg>
      <div className="absolute flex flex-col items-center justify-center text-center">
        <span className="text-xl sm:text-2xl font-bold font-mono text-white tracking-tight tabular-nums">
          {percentage}%
        </span>
        <span className="text-[8px] sm:text-[9px] font-mono uppercase tracking-wider text-zinc-400">
          Match
        </span>
      </div>
    </div>
  );
}

function areSkillSetsEqual(a?: string[], b?: string[]): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  const setA = new Set(a.map((s) => canonicalizeSkill(s).lower).filter(Boolean));
  const setB = new Set(b.map((s) => canonicalizeSkill(s).lower).filter(Boolean));
  if (setA.size !== setB.size) return false;
  for (const item of setA) {
    if (!setB.has(item)) return false;
  }
  return true;
}

export default function SkillGapMatcher({
  initialData,
  selectedSkills,
  onAddSkill,
  onRemoveSkill,
  onSetSkills,
}: SkillGapMatcherProps) {
  const [data, setData] = useState<SkillGapResponse | null>(initialData ?? null);
  const [inputValue, setInputValue] = useState("");
  const [, startTransition] = useTransition();
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastFetchedSkillsRef = useRef<string[] | null>(
    initialData?.userSkills ?? []
  );
  const prevCoverageRef = useRef<number>(initialData?.coverageRate ?? 0);
  const deltaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasMountedSkillPulseRef = useRef<boolean>(false);
  const [delta, setDelta] = useState<number | null>(null);

  const popularSkills =
    data?.popularSuggestions && data.popularSuggestions.length > 0
      ? data.popularSuggestions.slice(0, 12)
      : [
          "Python",
          "TypeScript",
          "React",
          "Docker",
          "PostgreSQL",
          "FastAPI",
          "AWS",
          "Go",
          "Kubernetes",
          "Next.js",
          "Redis",
          "Node.js",
        ];

  const selectedLowerSet = new Set(
    selectedSkills.map((s) => canonicalizeSkill(s).lower).filter(Boolean)
  );

  const filteredSuggestions = inputValue.trim()
    ? popularSkills
        .filter(
          (s) =>
            s.toLowerCase().includes(inputValue.trim().toLowerCase()) &&
            !selectedLowerSet.has(canonicalizeSkill(s).lower)
        )
        .slice(0, 5)
    : [];

  useEffect(() => {
    if (areSkillSetsEqual(selectedSkills, lastFetchedSkillsRef.current ?? undefined)) {
      return;
    }

    let isCancelled = false;
    const controller = new AbortController();

    async function fetchGap() {
      setIsLoading(true);
      try {
        const res = await fetch("/api/skill-gap", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userSkills: selectedSkills }),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("Failed to calculate skill gap");
        const json: SkillGapResponse = await res.json();
        if (!isCancelled) {
          lastFetchedSkillsRef.current = selectedSkills;
          const diff = json.coverageRate - prevCoverageRef.current;
          prevCoverageRef.current = json.coverageRate;
          if (diff !== 0 && selectedSkills.length > 0) {
            if (deltaTimerRef.current) clearTimeout(deltaTimerRef.current);
            setDelta(diff);
            deltaTimerRef.current = setTimeout(() => setDelta(null), 3500);
          } else if (selectedSkills.length === 0) {
            setDelta(null);
          }
          startTransition(() => {
            setData(json);
          });
        }
      } catch (err: unknown) {
        if ((err as Error).name !== "AbortError") {
          console.error("Skill gap matcher fetch error:", err);
        }
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    }

    fetchGap();

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [selectedSkills]);

  useEffect(() => {
    if (!hasMountedSkillPulseRef.current) {
      hasMountedSkillPulseRef.current = true;
      return;
    }
    dispatchWebGLPulse({
      kind: "skill-change",
      intensity: Math.min(1, 0.35 + selectedSkills.length * 0.12),
      count: selectedSkills.length,
    });
  }, [selectedSkills]);

  useEffect(() => {
    return () => {
      if (deltaTimerRef.current) clearTimeout(deltaTimerRef.current);
    };
  }, []);

  const handleAddFromInput = (skill: string) => {
    const trimmed = skill.trim();
    if (!trimmed) return;
    onAddSkill(trimmed);
    setInputValue("");
    if (inputRef.current) inputRef.current.focus();
  };

  const handleClearStack = () => {
    onSetSkills([]);
    setInputValue("");
    setDelta(null);
    prevCoverageRef.current = 0;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && inputValue.trim()) {
      e.preventDefault();
      handleAddFromInput(inputValue);
    }
  };

  const hasSelected = selectedSkills.length > 0;
  const coverageRate = hasSelected ? (data?.coverageRate ?? 0) : 0;
  const matchedJobsCount = hasSelected ? (data?.matchedJobsCount ?? 0) : 0;
  const totalTechJobs = data?.totalTechJobs ?? 0;

  const fitAssessment = !hasSelected
    ? { label: "Pick a starter role or add skills", color: "text-zinc-400" }
    : coverageRate >= 50
    ? { label: "Strong Market Fit", color: "text-emerald-400" }
    : coverageRate >= 25
    ? { label: "Good Core Stack", color: "text-cyan-400" }
    : { label: "Focused Skill Set", color: "text-amber-400" };

  return (
    <SpotlightCard
      className="p-4 sm:p-6 lg:p-8 border border-white/[0.08] bg-[#0c0d12] rounded-2xl relative overflow-hidden backdrop-blur-xl"
      spotlightColor="rgba(6, 182, 212, 0.15)"
    >
      <div className="sr-only" aria-live="polite">
        {hasSelected
          ? `Job match updated to ${coverageRate}% across ${totalTechJobs} junior engineering postings`
          : "No skills selected. Pick a starter role or add skills to benchmark your stack."}
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-white/[0.06]">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-cyan-950/70 border border-cyan-500/30 text-cyan-300 text-[11px] font-mono tracking-wide mb-2.5">
            <Sparkles className="h-3 w-3 text-cyan-400" />
            <span>Interactive Stack Benchmark</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            Check Your Stack
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1 max-w-2xl leading-relaxed">
            Add skills you know or pick a starter role to see how many Thailand junior jobs you
            qualify for and what to learn next.
          </p>
        </div>

        {hasSelected && (
          <button
            type="button"
            onClick={handleClearStack}
            className="self-start sm:self-center text-xs font-mono text-zinc-300 hover:text-rose-300 transition-colors duration-150 motion-reduce:transition-none px-3.5 py-2 rounded-lg border border-white/[0.08] hover:border-rose-500/30 bg-zinc-900/60 min-h-[44px] inline-flex items-center justify-center active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
          >
            Clear Stack
          </button>
        )}
      </div>

      {/* Main Interactive Benchmarking Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 py-6">
        {/* Left Column: Starter Presets, Input & Chips */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
          <div>
            <div className="mb-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">
                  Starter Role Presets
                </span>
                <span className="text-[11px] font-mono text-zinc-500">
                  1-Click Stack
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {STACK_PRESETS.map((preset) => {
                  const isActive = areSkillSetsEqual(selectedSkills, preset.skills);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSetSkills(preset.skills)}
                      aria-pressed={isActive}
                      title={preset.description}
                      className={cn(
                        "flex flex-col text-left p-2.5 rounded-lg border transition-colors duration-150 motion-reduce:transition-none min-h-[44px] justify-center active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950",
                        isActive
                          ? "bg-cyan-950/90 border-cyan-500/50 text-cyan-200 ring-1 ring-cyan-500/30"
                          : "bg-zinc-900/70 border-white/[0.08] text-zinc-300 hover:text-white hover:bg-zinc-800/80 hover:border-white/[0.15]"
                      )}
                    >
                      <span className="text-xs font-semibold font-mono leading-tight">
                        {preset.label}
                      </span>
                      <span className="text-[10px] text-zinc-400 font-mono truncate mt-0.5">
                        {preset.skills.slice(0, 3).join(", ")}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label
              htmlFor="stack-skill-input"
              className="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-2"
            >
              Your Skills ({selectedSkills.length} selected)
            </label>

            <div className="relative">
              <div className="relative flex items-center">
                <Search className="absolute left-3.5 h-4 w-4 text-zinc-500 pointer-events-none" />
                <input
                  id="stack-skill-input"
                  ref={inputRef}
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a skill (e.g. Python, React, Docker) and press Enter..."
                  className="w-full pl-10 pr-16 py-2.5 text-sm bg-zinc-900/90 border border-white/[0.1] rounded-xl text-white placeholder-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus:border-cyan-500/50 transition-colors font-mono min-h-[44px]"
                />
                {inputValue && (
                  <button
                    type="button"
                    onClick={() => handleAddFromInput(inputValue)}
                    className="absolute right-2 px-3 py-1.5 text-xs font-mono rounded-lg bg-cyan-950 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-900 active:scale-95 transition-colors min-h-[36px] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                  >
                    Add
                  </button>
                )}
              </div>

              {filteredSuggestions.length > 0 && (
                <div className="absolute z-20 mt-1 w-full bg-zinc-900 border border-white/[0.1] rounded-lg shadow-2xl py-1 overflow-hidden">
                  {filteredSuggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => handleAddFromInput(suggestion)}
                      className="w-full text-left px-3.5 py-2.5 min-h-[44px] text-xs font-mono text-zinc-300 hover:bg-cyan-950/60 hover:text-cyan-300 flex items-center justify-between transition-colors duration-150 focus-visible:outline-none focus-visible:bg-cyan-950/70"
                    >
                      <span>{suggestion}</span>
                      <Plus className="h-3.5 w-3.5 text-cyan-400" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-3 min-h-[38px]">
              {!hasSelected ? (
                <span className="text-xs font-mono text-zinc-500">
                  No skills selected yet. Click a preset above, type a skill, or pick below.
                </span>
              ) : (
                selectedSkills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-lg text-xs font-mono bg-cyan-950/60 border border-cyan-500/30 text-cyan-200"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveSkill(skill)}
                      className="hover:text-white active:scale-90 transition-transform p-1 rounded-md hover:bg-cyan-900/70 min-h-[28px] min-w-[28px] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                      aria-label={`Remove ${skill}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>

          <div>
            <span className="block text-[11px] font-mono text-zinc-400 uppercase tracking-wider mb-2">
              Popular Skills
            </span>
            <div className="flex flex-wrap gap-1.5">
              {popularSkills.map((skill) => {
                const isSelected = selectedLowerSet.has(canonicalizeSkill(skill).lower);
                return (
                  <button
                    key={skill}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => (isSelected ? onRemoveSkill(skill) : onAddSkill(skill))}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-mono transition-colors duration-150 motion-reduce:transition-none border min-h-[44px] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950",
                      isSelected
                        ? "bg-cyan-950/90 border-cyan-500/50 text-cyan-300"
                        : "bg-zinc-900/60 border-white/[0.08] text-zinc-300 hover:text-white hover:bg-zinc-800/70 hover:border-white/[0.15]"
                    )}
                  >
                    {isSelected ? (
                      <Check className="h-3 w-3 text-cyan-400" />
                    ) : (
                      <Plus className="h-3 w-3 text-zinc-400" />
                    )}
                    <span>{skill}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Job Match Summary */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-zinc-900/40 border border-white/[0.06] rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
            <span className="text-xs font-mono text-zinc-400 uppercase tracking-wider">
              Junior Job Match
            </span>
            <span
              className={cn(
                "text-[11px] font-mono",
                isLoading ? "text-cyan-400 animate-pulse motion-reduce:animate-none" : "text-zinc-500"
              )}
            >
              {isLoading ? "Updating..." : "Entry & Junior (0-2 yrs)"}
            </span>
          </div>

          {!hasSelected ? (
            <div className="py-6 flex flex-col items-start justify-center space-y-3 flex-1">
              <div className="inline-flex items-center gap-2 text-cyan-300 text-sm font-medium">
                <Compass className="h-4 w-4 shrink-0" />
                <span>Ready when you are</span>
              </div>
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                Pick a starter role above or add your skills to calculate your job match across{" "}
                <span className="font-mono tabular-nums text-zinc-200">
                  {totalTechJobs.toLocaleString()}
                </span>{" "}
                analyzed junior postings in Thailand.
              </p>
            </div>
          ) : (
            <div className="flex flex-row items-center gap-4 py-4">
              <RadialGauge
                percentage={coverageRate}
                isHighlight={delta !== null && delta > 0}
              />

              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xl sm:text-2xl font-bold font-mono text-white tracking-tight tabular-nums">
                    {matchedJobsCount.toLocaleString()}
                  </span>
                  <span className="text-xs sm:text-sm font-normal text-zinc-400 font-sans">
                    / <span className="tabular-nums font-mono">{totalTechJobs.toLocaleString()}</span> jobs
                  </span>
                  {delta !== null && delta > 0 && (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-950/90 border border-emerald-500/50 text-emerald-300">
                      <TrendingUp className="h-2.5 w-2.5" />
                      <span className="tabular-nums">+{delta}% match</span>
                    </span>
                  )}
                </div>
                <div className={`text-xs font-semibold ${fitAssessment.color}`}>
                  {fitAssessment.label}
                </div>
                <p className="text-xs text-zinc-400 leading-snug">
                  Your skills appear in{" "}
                  <span className="font-mono tabular-nums text-zinc-200">{coverageRate}%</span> of
                  analyzed junior tech jobs requiring verified skills.
                </p>
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-white/[0.06] text-[11px] font-mono text-zinc-400">
            Based on {totalTechJobs.toLocaleString()} analyzed Entry & Junior Thailand tech jobs
          </div>
        </div>
      </div>

      {/* Bottom Insights: Next Best Skills + Matching Portfolio Blueprints */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6 border-t border-white/[0.06]">
        {/* Left Section: Next Best Skills */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white tracking-tight">
                {hasSelected ? "Next Best Skills to Learn" : "High-Demand Skills to Start With"}
              </h3>
            </div>
            <span className="text-[11px] font-mono text-zinc-400">
              Highest Job Unlock
            </span>
          </div>

          {data?.recommendedSkills && data.recommendedSkills.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {data.recommendedSkills.slice(0, 4).map((rec) => (
                <div
                  key={rec.name}
                  className="p-3.5 rounded-xl bg-zinc-900/50 border border-white/[0.06] hover:border-cyan-500/30 transition-colors flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5 gap-2">
                      <span className="text-sm font-bold text-white font-mono group-hover:text-cyan-300 transition-colors truncate">
                        {rec.name}
                      </span>
                      <span className="text-[11px] font-mono font-semibold tabular-nums px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/30 text-emerald-300 shrink-0">
                        +{rec.unlockPercentage}% jobs
                      </span>
                    </div>

                    <div className="text-[11px] text-zinc-400 space-y-1 font-mono">
                      {hasSelected && rec.coOccurrenceRate > 0 ? (
                        <div>
                          Paired in{" "}
                          <span className="text-zinc-200 tabular-nums">{rec.coOccurrenceRate}%</span>{" "}
                          of matched jobs
                        </div>
                      ) : (
                        <div>
                          Appears in{" "}
                          <span className="text-zinc-200 tabular-nums">
                            {rec.unlockJobsCount.toLocaleString()}
                          </span>{" "}
                          postings
                        </div>
                      )}
                      {rec.avgSalary && rec.avgSalary > 0 && (
                        <div className="flex items-center gap-1 text-cyan-300 font-semibold font-mono">
                          <Banknote className="h-3 w-3 text-cyan-400 shrink-0" />
                          <span className="tabular-nums">฿{rec.avgSalary.toLocaleString()}/mo</span>
                          {rec.salarySampleCount ? (
                            <span className="text-zinc-400 font-normal tabular-nums text-[10px]">
                              (n={rec.salarySampleCount})
                            </span>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onAddSkill(rec.name)}
                    className="mt-3 w-full min-h-[44px] py-2 px-3 rounded-lg bg-zinc-800/80 hover:bg-cyan-950 border border-white/[0.08] hover:border-cyan-500/40 text-xs font-mono text-zinc-200 hover:text-cyan-300 active:scale-95 transition-colors duration-150 flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add {rec.name}</span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-zinc-900/30 border border-dashed border-white/[0.08] text-center text-xs font-mono text-zinc-400">
              Add skills above to see which complementary tools expand your job reach most.
            </div>
          )}
        </div>

        {/* Right Section: Matching Portfolio Blueprints */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-white tracking-tight">
                Matching Portfolio Blueprints
              </h3>
            </div>
            <Link
              href="/"
              className="text-[11px] font-mono text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded px-2 py-1 min-h-[32px]"
            >
              <span>View All</span>
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>

          {!hasSelected ? (
            <div className="p-6 rounded-xl bg-zinc-900/30 border border-dashed border-white/[0.08] space-y-3 text-center">
              <p className="text-xs text-zinc-400">
                Select skills or pick a starter role above to find portfolio projects tailored to
                your stack.
              </p>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-lg bg-zinc-900 border border-white/10 text-xs font-mono text-cyan-300 hover:border-cyan-500/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <span>Browse all blueprints</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : data?.relevantBlueprints && data.relevantBlueprints.length > 0 ? (
            <div className="space-y-3">
              {data.relevantBlueprints.slice(0, 2).map((bp) => {
                const isFullyUnlocked = bp.matchPercentage === 100;
                const isHighMatch = bp.matchPercentage >= 75 && !isFullyUnlocked;
                return (
                  <div
                    key={bp.id}
                    className={cn(
                      "p-4 rounded-xl border transition-colors duration-150",
                      isFullyUnlocked
                        ? "bg-zinc-900/60 border-emerald-500/30"
                        : "bg-zinc-900/40 border-white/[0.06] hover:border-cyan-500/30"
                    )}
                  >
                    <Link
                      href={`/blueprints/${bp.id}`}
                      className="flex items-start justify-between gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-md"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-white/[0.06]">
                            {bp.role}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-400">
                            {bp.difficulty}
                          </span>
                        </div>
                        <h4 className="text-sm font-semibold text-zinc-100 group-hover:text-cyan-300 transition-colors line-clamp-1">
                          {bp.title}
                        </h4>
                      </div>

                      <div className="text-right shrink-0">
                        {isFullyUnlocked ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-md bg-emerald-950 border border-emerald-500/40 text-emerald-300">
                            <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                            <span>Ready to Build</span>
                          </span>
                        ) : isHighMatch ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-cyan-950/90 border border-cyan-500/40 text-cyan-200 tabular-nums">
                            {bp.matchPercentage}% Stack Match
                          </span>
                        ) : (
                          <span className="inline-flex text-xs font-mono font-bold px-2 py-0.5 rounded border tabular-nums bg-zinc-800/80 border-white/[0.08] text-zinc-300">
                            {bp.matchPercentage}% Stack Match
                          </span>
                        )}
                      </div>
                    </Link>

                    <div className="flex flex-wrap items-center gap-1.5 mt-3">
                      {bp.matchedSkills.map((skill) => (
                        <span
                          key={skill}
                          className="text-[11px] font-mono px-2.5 py-1 rounded bg-cyan-950/60 border border-cyan-500/40 text-cyan-300 min-h-[32px] inline-flex items-center"
                        >
                          ✓ {skill}
                        </span>
                      ))}
                      {bp.missingSkills.slice(0, 3).map((skill) => (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => onAddSkill(skill)}
                          title={`Add ${skill} to your stack`}
                          className="text-[11px] font-mono px-2.5 py-1 rounded bg-zinc-950 border border-white/[0.1] text-zinc-300 hover:text-cyan-300 hover:border-cyan-500/40 hover:bg-cyan-950/40 transition-colors min-h-[32px] inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                        >
                          + {skill}
                        </button>
                      ))}
                      {bp.missingSkills.length > 3 && (
                        <span className="text-[11px] font-mono text-zinc-500 px-1 py-1">
                          +{bp.missingSkills.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-zinc-900/30 border border-dashed border-white/[0.08] space-y-3 text-center">
              <p className="text-xs text-zinc-400">
                No blueprints directly match this exact stack yet. Try adding a core language or
                framework above, or browse all blueprints.
              </p>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-lg bg-zinc-900 border border-white/10 text-xs font-mono text-cyan-300 hover:border-cyan-500/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <span>Browse all blueprints</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Top Matching Real Job Postings */}
      {hasSelected && (
        <div className="pt-6 border-t border-white/[0.06] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-white tracking-tight">
                Top Matching Jobs
              </h3>
            </div>
            <Link
              href={`/jobs?skills=${encodeURIComponent(selectedSkills.join(","))}`}
              className="text-xs font-mono text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded px-2.5 py-1.5 min-h-[36px] self-start sm:self-auto"
            >
              <span>Browse all matching jobs</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {data?.matchedJobs && data.matchedJobs.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.matchedJobs.slice(0, 6).map((job) => {
                const safeUrl = sanitizeExternalUrl(job.url);
                const hasThbSalary =
                  (job.currency ?? "").toUpperCase() === "THB" &&
                  ((job.minSalary ?? 0) > 0 || (job.maxSalary ?? 0) > 0);
                const low = job.minSalary ?? 0;
                const high = job.maxSalary ?? 0;
                const salaryLabel = hasThbSalary
                  ? low > 0 && high > 0 && low !== high
                    ? `฿${Math.min(low, high).toLocaleString()} - ฿${Math.max(low, high).toLocaleString()}/mo`
                    : `฿${(low || high).toLocaleString()}/mo`
                  : null;

                return (
                  <div
                    key={job.id}
                    className="p-4 rounded-xl bg-zinc-900/45 border border-white/[0.07] hover:border-cyan-500/30 transition-colors flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-white/[0.06]">
                              {job.source}
                            </span>
                            {job.role !== "Other" && (
                              <span className="text-[10px] font-mono text-zinc-400">
                                {job.role}
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-semibold text-zinc-100 leading-snug line-clamp-1">
                            {job.title}
                          </h4>
                          <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-zinc-400 mt-0.5">
                            <span className="text-zinc-300">{job.company}</span>
                            {job.location && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 text-zinc-500" />
                                <span>{job.location}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <span className="shrink-0 text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 tabular-nums">
                          {job.matchPercentage}% match
                        </span>
                      </div>

                      {salaryLabel && (
                        <div className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-cyan-300 tabular-nums">
                          <Banknote className="h-3 w-3 text-cyan-400 shrink-0" />
                          <span>{salaryLabel}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        {job.matchedSkills.slice(0, 4).map((skill) => (
                          <span
                            key={skill}
                            className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950/60 border border-cyan-500/40 text-cyan-300"
                          >
                            ✓ {skill}
                          </span>
                        ))}
                        {job.missingSkills.slice(0, 3).map((skill) => (
                          <button
                            key={skill}
                            type="button"
                            onClick={() => onAddSkill(skill)}
                            title={`Add ${skill} to your stack`}
                            className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-950 border border-white/[0.1] text-zinc-300 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                          >
                            + {skill}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-end pt-2 border-t border-white/[0.05]">
                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800/80 hover:bg-cyan-950 border border-white/[0.08] hover:border-cyan-500/40 text-xs font-mono text-cyan-300 hover:text-cyan-200 transition-colors min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                        >
                          <span>Open Posting</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <span className="text-[11px] font-mono text-zinc-500">
                          Link unavailable
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-5 rounded-xl bg-zinc-900/30 border border-dashed border-white/[0.08] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-zinc-400">
                No extracted junior job postings directly match those exact skills yet.
              </p>
              <Link
                href="/jobs"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 border border-white/10 text-xs font-mono text-cyan-300 hover:border-cyan-500/40 transition-colors min-h-[44px] self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <span>Explore all jobs</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      )}
    </SpotlightCard>
  );
}
