"use client";

import { useState, useRef, useMemo } from "react";
import type { MarketAnalytics, MarketMetricItem } from "@/lib/turso";
import { canonicalizeSkill } from "@/lib/market-helpers";
import {
  Terminal,
  Cloud,
  Database,
  Code2,
  Banknote,
  Layers,
  Check,
  Plus,
  FileSpreadsheet,
  FileJson,
  Filter,
} from "lucide-react";
import SpotlightCard from "@/components/SpotlightCard";
import { cn } from "@/lib/utils";

interface AnalyticsChartsProps {
  analytics: MarketAnalytics;
  selectedSkills: string[];
  onToggleSkill: (skill: string) => void;
}

type DemandCategory =
  | "all"
  | "languages"
  | "frameworks"
  | "databases"
  | "cloudAndTools";

interface CategoryTabConfig {
  id: DemandCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DEMAND_TABS: readonly CategoryTabConfig[] = [
  { id: "all", label: "All", icon: Layers },
  { id: "languages", label: "Languages", icon: Code2 },
  { id: "frameworks", label: "Frameworks", icon: Terminal },
  { id: "databases", label: "Databases", icon: Database },
  { id: "cloudAndTools", label: "Cloud & Tools", icon: Cloud },
];

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsv(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return '""';
  const str = String(val);
  return `"${str.replace(/"/g, '""')}"`;
}

export default function AnalyticsCharts({
  analytics,
  selectedSkills,
  onToggleSkill,
}: AnalyticsChartsProps) {
  const [activeCategory, setActiveCategory] = useState<DemandCategory>("all");
  const [activeRole, setActiveRole] = useState<string>("All");
  const [exportStatus, setExportStatus] = useState<"idle" | "csv" | "json">("idle");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const selectedLowerSet = useMemo(() => {
    const next = new Set<string>();
    for (const s of selectedSkills) {
      const { lower } = canonicalizeSkill(s);
      if (lower) next.add(lower);
    }
    return next;
  }, [selectedSkills]);

  const activeRoleMetrics = useMemo(() => {
    const byRole = analytics.skillsByRole;
    if (byRole && byRole[activeRole]) {
      return byRole[activeRole];
    }
    if (byRole && byRole.All) {
      return byRole.All;
    }
    const cloudAndTools = analytics.cloudAndTools ?? analytics.clouds ?? [];
    const fallbackAll = [
      ...analytics.languages,
      ...analytics.frameworks,
      ...analytics.databases,
      ...cloudAndTools,
    ]
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
    return {
      jobCount: analytics.totalJobs,
      all: fallbackAll,
      languages: analytics.languages,
      frameworks: analytics.frameworks,
      databases: analytics.databases,
      cloudAndTools,
    };
  }, [analytics, activeRole]);

  const visibleItems: MarketMetricItem[] = useMemo(() => {
    if (activeCategory === "languages") return activeRoleMetrics.languages;
    if (activeCategory === "frameworks") return activeRoleMetrics.frameworks;
    if (activeCategory === "databases") return activeRoleMetrics.databases;
    if (activeCategory === "cloudAndTools") return activeRoleMetrics.cloudAndTools;
    return activeRoleMetrics.all;
  }, [activeCategory, activeRoleMetrics]);

  const maxPercentage = useMemo(() => {
    if (visibleItems.length === 0) return 100;
    return Math.max(...visibleItems.map((i) => i.percentage ?? 0), 1);
  }, [visibleItems]);

  const handleTabKeyDown = (e: React.KeyboardEvent, index: number) => {
    const tabCount = DEMAND_TABS.length;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      const nextIdx = (index + 1) % tabCount;
      setActiveCategory(DEMAND_TABS[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      const prevIdx = (index - 1 + tabCount) % tabCount;
      setActiveCategory(DEMAND_TABS[prevIdx].id);
      tabRefs.current[prevIdx]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveCategory(DEMAND_TABS[0].id);
      tabRefs.current[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveCategory(DEMAND_TABS[tabCount - 1].id);
      tabRefs.current[tabCount - 1]?.focus();
    }
  };

  const roleLabel = activeRole === "All" ? "Entry & Junior" : `${activeRole} Junior`;

  const exportCSV = () => {
    const today = new Date().toISOString().split("T")[0];
    const filename = `jhunt-market-analytics-${today}.csv`;
    const rows: string[] = [
      "Role,Category,Skill_Name,Job_Count,Demand_Percentage,Avg_Salary_THB,Min_Salary_THB,Max_Salary_THB,Sample_Count",
    ];

    visibleItems.forEach((item) => {
      rows.push(
        `${escapeCsv(activeRole)},${escapeCsv(activeCategory)},${escapeCsv(item.name)},${item.count},${item.percentage ?? ""},"","","",""`
      );
    });

    (analytics.top_compensated_skills || []).forEach((item) => {
      rows.push(
        `"All","Compensation",${escapeCsv(item.skill)},"","",${item.avg_salary},${item.min_salary ?? ""},${item.max_salary ?? ""},${item.sample_count}`
      );
    });

    const csvContent = "\uFEFF" + rows.join("\r\n");
    downloadBlob(csvContent, filename, "text/csv;charset=utf-8;");
    setExportStatus("csv");
    setTimeout(() => setExportStatus("idle"), 2000);
  };

  const exportJSON = () => {
    const today = new Date().toISOString().split("T")[0];
    const filename = `jhunt-market-analytics-${today}.json`;
    const payload = {
      metadata: {
        source: "JHunt Thailand Entry & Junior Tech Market",
        exported_at: new Date().toISOString(),
        role_filter: activeRole,
        category_filter: activeCategory,
        total_jobs: analytics.totalJobs,
        total_blueprints: analytics.totalBlueprints,
      },
      role_metrics: activeRoleMetrics,
      top_compensated_skills: analytics.top_compensated_skills || [],
    };
    downloadBlob(
      JSON.stringify(payload, null, 2),
      filename,
      "application/json;charset=utf-8;"
    );
    setExportStatus("json");
    setTimeout(() => setExportStatus("idle"), 2000);
  };

  const compensatedSkills = useMemo(
    () => analytics.top_compensated_skills || [],
    [analytics.top_compensated_skills]
  );
  const maxAvgSalary = useMemo(() => {
    if (compensatedSkills.length === 0) return 1;
    return Math.max(...compensatedSkills.map((s) => s.avg_salary), 1);
  }, [compensatedSkills]);

  return (
    <div className="space-y-8">
      <div className="sr-only" aria-live="polite">
        {exportStatus === "csv"
          ? "Market analytics exported as CSV"
          : exportStatus === "json"
          ? "Market analytics exported as JSON"
          : `Showing ${activeCategory} skills for ${roleLabel} jobs`}
      </div>

      {/* Section 3: Unified Market Demand Explorer */}
      <SpotlightCard className="p-4 sm:p-6 lg:p-8 border border-white/[0.08] bg-[#0c0d12] rounded-2xl">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.06]">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Market Demand Explorer
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              Showing top skills across{" "}
              <span className="font-mono tabular-nums text-zinc-200">
                {activeRoleMetrics.jobCount.toLocaleString()}
              </span>{" "}
              {roleLabel} jobs. Click any skill to add or remove it from your stack above.
            </p>
          </div>
          <span className="text-[11px] font-mono text-zinc-400 shrink-0">
            Shares computed per analyzed job
          </span>
        </div>

        {/* Controls: Category Tabs + Role Filter Pills */}
        <div className="py-5 space-y-4 border-b border-white/[0.06]">
          <div
            role="tablist"
            aria-label="Skill category filters"
            className="flex items-center gap-1.5 overflow-x-auto pb-1"
          >
            {DEMAND_TABS.map((tab, idx) => {
              const isSelected = activeCategory === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`demand-tab-${tab.id}`}
                  aria-selected={isSelected}
                  aria-controls={`demand-panel-${tab.id}`}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => setActiveCategory(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={cn(
                    "inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-mono font-medium transition-colors duration-150 motion-reduce:transition-none shrink-0 min-h-[44px] active:scale-95",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950",
                    isSelected
                      ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 ring-1 ring-cyan-500/30"
                      : "bg-zinc-900/80 text-zinc-300 hover:text-white hover:bg-zinc-800/80 border border-white/[0.08]"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-3.5 w-3.5",
                      isSelected ? "text-cyan-400" : "text-zinc-400"
                    )}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {analytics.roleBreakdown && analytics.roleBreakdown.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-400 mr-1">
                <Filter className="h-3 w-3" />
                <span>Role:</span>
              </span>
              <button
                type="button"
                aria-pressed={activeRole === "All"}
                onClick={() => setActiveRole("All")}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors duration-150 motion-reduce:transition-none min-h-[44px] inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
                  activeRole === "All"
                    ? "bg-cyan-950/90 border-cyan-500/50 text-cyan-200"
                    : "bg-zinc-900/60 border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/[0.15]"
                )}
              >
                <span>All Roles</span>
                <span className="text-zinc-400 tabular-nums">
                  ({analytics.totalJobs.toLocaleString()})
                </span>
              </button>
              {analytics.roleBreakdown.map((rb) => {
                const isRoleActive = activeRole === rb.role;
                return (
                  <button
                    key={rb.role}
                    type="button"
                    aria-pressed={isRoleActive}
                    onClick={() => setActiveRole(rb.role)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors duration-150 motion-reduce:transition-none min-h-[44px] inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
                      isRoleActive
                        ? "bg-cyan-950/90 border-cyan-500/50 text-cyan-200"
                        : "bg-zinc-900/60 border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/[0.15]"
                    )}
                  >
                    <span>{rb.role}</span>
                    <span className="text-zinc-400 tabular-nums">({rb.count})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Ranked Horizontal Skill Rows */}
        <div
          role="tabpanel"
          id={`demand-panel-${activeCategory}`}
          aria-labelledby={`demand-tab-${activeCategory}`}
          className="py-5 space-y-3"
        >
          {visibleItems.length > 0 ? (
            visibleItems.map((item, idx) => {
              const pct = item.percentage ?? 0;
              const barWidth = Math.max(4, Math.min(100, (pct / maxPercentage) * 100));
              const inStack = selectedLowerSet.has(canonicalizeSkill(item.name).lower);
              return (
                <div
                  key={item.name}
                  className="grid grid-cols-12 items-center gap-3 py-2 px-2.5 rounded-xl bg-zinc-900/30 border border-white/[0.04] hover:border-white/[0.1] transition-colors"
                >
                  <div className="col-span-5 sm:col-span-3 flex items-center gap-2.5 min-w-0">
                    <span className="text-[11px] font-mono tabular-nums text-zinc-500 w-5 shrink-0">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="text-xs sm:text-sm font-medium text-zinc-100 truncate">
                      {item.name}
                    </span>
                  </div>

                  <div className="hidden sm:block sm:col-span-5">
                    <div className="h-2.5 w-full rounded-full bg-zinc-800/80 overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-300 motion-reduce:transition-none",
                          inStack
                            ? "bg-gradient-to-r from-emerald-500 to-cyan-400"
                            : "bg-gradient-to-r from-cyan-500 to-sky-400"
                        )}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>

                  <div className="col-span-4 sm:col-span-2 text-right font-mono tabular-nums text-xs">
                    <span className="text-cyan-300 font-semibold">{pct}%</span>{" "}
                    <span className="text-zinc-400">(n={item.count.toLocaleString()})</span>
                  </div>

                  <div className="col-span-3 sm:col-span-2 flex justify-end">
                    <button
                      type="button"
                      aria-pressed={inStack}
                      onClick={() => onToggleSkill(item.name)}
                      className={cn(
                        "inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-mono border min-h-[44px] sm:min-h-[36px] min-w-[76px] transition-colors duration-150 motion-reduce:transition-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
                        inStack
                          ? "bg-cyan-950/90 border-cyan-500/50 text-cyan-200"
                          : "bg-zinc-900 border-white/[0.1] text-zinc-300 hover:text-white hover:border-cyan-500/40"
                      )}
                    >
                      {inStack ? (
                        <>
                          <Check className="h-3 w-3 text-cyan-300" />
                          <span>In Stack</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3 w-3 text-zinc-400" />
                          <span>Add</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="p-8 rounded-xl bg-zinc-900/30 border border-dashed border-white/[0.08] text-center text-xs font-mono text-zinc-400">
              No skills recorded for this role and category combination yet.
            </div>
          )}
        </div>

        {/* Understated Footer Export Actions */}
        <div className="pt-4 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <span className="text-xs text-zinc-500">
            Counts reflect unique Entry & Junior postings mentioning each standardized skill.
          </span>
          <div className="flex items-center gap-2 self-start sm:self-center">
            <button
              type="button"
              onClick={exportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono bg-zinc-900/70 text-zinc-300 hover:text-white border border-white/[0.08] hover:border-white/20 min-h-[44px] sm:min-h-[36px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              aria-label="Export active market demand data as CSV"
            >
              {exportStatus === "csv" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Exported CSV</span>
                </>
              ) : (
                <>
                  <FileSpreadsheet className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Export CSV</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={exportJSON}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono bg-zinc-900/70 text-zinc-300 hover:text-white border border-white/[0.08] hover:border-white/20 min-h-[44px] sm:min-h-[36px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              aria-label="Export active market demand data as JSON"
            >
              {exportStatus === "json" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Exported JSON</span>
                </>
              ) : (
                <>
                  <FileJson className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Export JSON</span>
                </>
              )}
            </button>
          </div>
        </div>
      </SpotlightCard>

      {/* Section 4: Entry/Junior Compensation Benchmarks (Single Consolidated Table) */}
      <SpotlightCard className="p-4 sm:p-6 lg:p-8 border border-white/[0.08] bg-[#0c0d12] rounded-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <Banknote className="h-4 w-4 text-cyan-400 shrink-0" />
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Entry/Junior Compensation Benchmarks
            </h2>
          </div>
          <span className="text-[11px] font-mono text-zinc-400">
            THB/month (n &gt;= 5 postings)
          </span>
        </div>

        {compensatedSkills.length > 0 ? (
          <div className="mt-4 space-y-2">
            <div className="hidden sm:grid sm:grid-cols-12 pb-2 px-2 text-[11px] font-mono uppercase tracking-wider text-zinc-400 border-b border-white/[0.06]">
              <div className="col-span-3">Skill</div>
              <div className="col-span-4">Avg Monthly (THB)</div>
              <div className="col-span-3 text-right">Observed Range</div>
              <div className="col-span-2 text-right">Sample Size</div>
            </div>

            <div className="divide-y divide-white/[0.05]">
              {compensatedSkills.map((item) => {
                const barWidth = Math.max(8, Math.round((item.avg_salary / maxAvgSalary) * 100));
                const rangeText =
                  item.min_salary != null && item.max_salary != null
                    ? `฿${item.min_salary.toLocaleString()} - ฿${item.max_salary.toLocaleString()}`
                    : "N/A";
                const isSmallSample = item.sample_count < 10;

                return (
                  <div
                    key={item.skill}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 py-3 px-2 items-center hover:bg-white/[0.02] rounded-lg transition-colors"
                  >
                    <div className="sm:col-span-3 flex items-center justify-between sm:justify-start gap-2">
                      <span className="text-sm font-medium text-zinc-100">{item.skill}</span>
                      <span className="sm:hidden font-mono tabular-nums text-xs text-cyan-300 font-semibold">
                        ฿{item.avg_salary.toLocaleString()}/mo
                      </span>
                    </div>

                    <div className="sm:col-span-4 flex items-center gap-3">
                      <span className="hidden sm:inline-block w-28 shrink-0 font-mono tabular-nums text-xs text-cyan-300 font-semibold">
                        ฿{item.avg_salary.toLocaleString()}/mo
                      </span>
                      <div className="h-2 flex-1 rounded-full bg-zinc-800/80 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-sky-400"
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-3 flex items-center justify-between sm:justify-end text-xs font-mono tabular-nums text-zinc-300">
                      <span className="sm:hidden text-zinc-500">Range:</span>
                      <span>{rangeText}</span>
                    </div>

                    <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-1.5 text-xs font-mono tabular-nums">
                      <span className="sm:hidden text-zinc-500">Samples:</span>
                      <div className="inline-flex items-center gap-1.5">
                        {isSmallSample && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-500/30 text-amber-300">
                            Small sample
                          </span>
                        )}
                        <span className="text-zinc-300">n={item.sample_count}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-4 py-10 px-6 flex flex-col items-center justify-center text-center border border-dashed border-white/[0.08] rounded-xl bg-zinc-950/20">
            <Banknote className="h-8 w-8 text-zinc-600 mb-2.5 stroke-1" />
            <p className="text-xs font-mono text-zinc-400 max-w-md">
              Not enough disclosed THB salary postings yet. Benchmarks appear once at least 5
              Entry & Junior postings disclose THB salary for a skill.
            </p>
          </div>
        )}

        <p className="mt-4 pt-3 border-t border-white/[0.06] text-xs text-zinc-400">
          Disclosed THB monthly salaries for Entry & Junior postings only. Skills require at least 5
          disclosed postings (n &gt;= 5) to appear.
        </p>
      </SpotlightCard>
    </div>
  );
}
