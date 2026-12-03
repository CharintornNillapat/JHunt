"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  BookmarkCheck,
  Briefcase,
  Calendar,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";

import type { GeneratedProject } from "@/lib/turso";
import {
  classifyBlueprintCategory,
  formatDate,
  parseTechStack,
  type BlueprintCategory,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { dispatchWebGLPulse } from "@/lib/webgl-events";
import SpotlightCard from "@/components/SpotlightCard";

interface BlueprintCatalogProps {
  initialProjects: GeneratedProject[];
}

type RoleCategory = "ALL" | BlueprintCategory;

const CATEGORIES: { id: RoleCategory; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "BACKEND", label: "Backend & Systems" },
  { id: "FULLSTACK", label: "Full-Stack & Frontend" },
  { id: "DATA_AI", label: "Data & AI/ML" },
  { id: "CLOUD_DEVOPS", label: "Cloud & DevOps" },
];

export function extractProblemExcerpt(specMarkdown: string): string {
  if (!specMarkdown) return "";
  const normalized = specMarkdown.replace(/\r\n/g, "\n").trim();
  const withoutFrontmatter = normalized.startsWith("---\n")
    ? normalized.replace(/^---\n[\s\S]*?\n---\n?/, "")
    : normalized;

  const lines = withoutFrontmatter.split("\n");
  const coreIdx = lines.findIndex((line) => /^##\s+core problem\b/i.test(line.trim()));
  const startIdx = coreIdx >= 0 ? coreIdx + 1 : 0;

  const collected: string[] = [];
  let inCodeFence = false;
  for (let i = startIdx; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("```")) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;
    if (coreIdx >= 0 && /^#{1,3}\s+/.test(trimmed)) break;
    if (!trimmed) {
      if (collected.length > 0) break;
      continue;
    }
    if (trimmed.startsWith("#") || trimmed.startsWith(">") || trimmed === "---") {
      continue;
    }
    collected.push(trimmed.replace(/^[-*]\s+/, ""));
    if (collected.join(" ").length >= 180) break;
  }

  const plain = collected
    .join(" ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!plain) return "";
  if (plain.length <= 180) return plain;
  const sliced = plain.slice(0, 177);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 100 ? sliced.slice(0, lastSpace) : sliced).trim()}...`;
}

export default function BlueprintCatalog({ initialProjects }: BlueprintCatalogProps) {
  const [selectedCategory, setSelectedCategory] = useState<RoleCategory>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTech, setSelectedTech] = useState<string | null>(null);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const categoryCounts = useMemo(() => {
    const counts: Record<RoleCategory, number> = {
      ALL: initialProjects.length,
      BACKEND: 0,
      FULLSTACK: 0,
      DATA_AI: 0,
      CLOUD_DEVOPS: 0,
    };
    for (const p of initialProjects) {
      counts[classifyBlueprintCategory(p.role)] += 1;
    }
    return counts;
  }, [initialProjects]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore shortcut if user is currently typing in an input, textarea, or contentEditable
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      // '/' shortcut: focus search input
      if (e.key === "/" && !isEditing) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      // 'Escape' shortcut: dismiss query or active tag filter
      if (e.key === "Escape") {
        if (document.activeElement === searchInputRef.current) {
          if (searchQuery) {
            setSearchQuery("");
          } else {
            searchInputRef.current?.blur();
          }
        } else if (selectedTech) {
          setSelectedTech(null);
        } else if (searchQuery) {
          setSearchQuery("");
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [searchQuery, selectedTech]);

  const filteredProjects = useMemo(() => {
    return initialProjects.filter((project) => {
      const matchesCategory =
        selectedCategory === "ALL" ||
        classifyBlueprintCategory(project.role) === selectedCategory;

      // Search filter
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        project.title.toLowerCase().includes(q) ||
        project.tech_stack.toLowerCase().includes(q) ||
        project.domain.toLowerCase().includes(q) ||
        project.role.toLowerCase().includes(q);

      // Tech tag filter
      const matchesTech =
        !selectedTech ||
        parseTechStack(project.tech_stack).some(
          (t) => t.toLowerCase() === selectedTech.toLowerCase()
        );

      return matchesCategory && matchesSearch && matchesTech;
    });
  }, [initialProjects, selectedCategory, searchQuery, selectedTech]);

  const isDefaultAll =
    selectedCategory === "ALL" && !searchQuery.trim() && !selectedTech;

  const handleSelectCategory = (category: RoleCategory) => {
    setSelectedCategory(category);
    dispatchWebGLPulse({ kind: "filter-change", intensity: 0.45 });
  };

  const handleToggleTech = (tech: string, isSelected: boolean) => {
    setSelectedTech(isSelected ? null : tech);
    dispatchWebGLPulse({ kind: "filter-change", intensity: 0.45 });
  };

  return (
    <div className="w-full space-y-6">
      {/* Blueprint Counter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 select-none">
        <div
          className="flex items-center gap-2 text-xs font-mono text-zinc-400"
          aria-live="polite"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
          <span>Showing</span>
          <span className="font-semibold text-zinc-200 tabular-nums">{filteredProjects.length}</span>
          <span>of</span>
          <span className="tabular-nums">{initialProjects.length}</span>
          <span>blueprints</span>
        </div>
      </div>

      {/* Controls Bar: Role Tabs & Instant Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-white/[0.07]">
        {/* Animated Filter Tabs */}
        <div className="flex items-center gap-1.5 p-1 rounded-lg bg-zinc-900 border border-white/[0.08] overflow-x-auto no-scrollbar">
          {CATEGORIES.map((tab) => {
            const isActive = selectedCategory === tab.id;
            const count = categoryCounts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => handleSelectCategory(tab.id)}
                className={cn(
                  "relative px-3 sm:px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-all duration-150 active:scale-95 flex items-center gap-1.5 min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
                  isActive ? "text-cyan-300" : "text-zinc-400 hover:text-zinc-200"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeCategoryPill"
                    className="absolute inset-0 rounded-md bg-cyan-950/60 border border-cyan-500/30 shadow-sm"
                    transition={{ type: "spring", stiffness: 380, damping: 28 }}
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                <span
                  className={cn(
                    "relative z-10 font-mono text-[10px] tabular-nums transition-colors",
                    isActive ? "text-cyan-400" : "text-zinc-500"
                  )}
                >
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Active Tech Filter */}
        <div className="flex flex-wrap items-center gap-2">
          {selectedTech && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 text-xs font-mono shadow-sm">
              <span>Tech: {selectedTech}</span>
              <button
                type="button"
                onClick={() => setSelectedTech(null)}
                aria-label={`Clear ${selectedTech} filter`}
                className="text-cyan-400 hover:text-white p-0.5 rounded active:scale-90 transition-transform focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
          <div className="relative min-w-[240px] md:w-72">
            <Search
              className={cn(
                "absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 transition-colors duration-150 pointer-events-none",
                isSearchFocused ? "text-cyan-400" : "text-zinc-500"
              )}
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Filter by tech, domain, or role"
              placeholder="Filter by tech, domain, or role..."
              className={cn(
                "w-full bg-zinc-900/80 border rounded-lg pl-9 pr-9 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 transition-all duration-150 focus:outline-none min-h-[38px]",
                isSearchFocused
                  ? "border-cyan-500/60 ring-2 ring-cyan-500/20 shadow-lg shadow-cyan-950/30 bg-zinc-900"
                  : "border-white/[0.08] hover:border-white/[0.14]"
              )}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search input"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white rounded-md hover:bg-zinc-800 active:scale-90 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 min-h-[28px] min-w-[28px] flex items-center justify-center"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Catalog Grid */}
      <div className="min-h-[480px]">
        <AnimatePresence mode="popLayout">
          {filteredProjects.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center p-12 sm:p-16 rounded-xl border border-dashed border-white/[0.08] bg-zinc-950/40 text-center"
            >
              <div className="h-10 w-10 rounded-full bg-zinc-900 border border-white/[0.08] flex items-center justify-center mb-3 text-cyan-400">
                <SlidersHorizontal className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-semibold text-zinc-200 mb-1">
                No matching architecture blueprints
              </h3>
              <p className="text-xs text-zinc-400 max-w-sm mb-6 leading-relaxed">
                No blueprints match your current criteria. Reset your filters or pick a common production technology below.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mb-6">
                <span className="text-[11px] font-mono text-zinc-500">Suggestions:</span>
                {["Python", "FastAPI", "PostgreSQL", "Docker"].map((tech) => (
                  <button
                    key={tech}
                    onClick={() => {
                      setSelectedCategory("ALL");
                      setSearchQuery("");
                      setSelectedTech(tech);
                    }}
                    className="font-mono text-[11px] px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-white/[0.08] hover:border-cyan-500/40 text-zinc-300 hover:text-cyan-300 active:scale-95 transition-all min-h-[32px] inline-flex items-center"
                  >
                    {tech}
                  </button>
                ))}
              </div>
              {(selectedCategory !== "ALL" || searchQuery || selectedTech) && (
                <button
                  onClick={() => {
                    setSelectedCategory("ALL");
                    setSearchQuery("");
                    setSelectedTech(null);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-950/80 hover:bg-cyan-900/90 border border-cyan-500/40 text-cyan-300 hover:text-white text-xs font-mono font-medium shadow-lg shadow-cyan-950/40 active:scale-95 transition-all min-h-[44px]"
                >
                  <span>Reset All Filters</span>
                  <span className="text-cyan-400">&rarr;</span>
                </button>
              )}
            </motion.div>
          ) : (
          <motion.div
            layout
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            {filteredProjects.map((project, index) => {
              const techStack = parseTechStack(project.tech_stack);
              const isFeatured = isDefaultAll && index === 0;
              const pillLimit = isFeatured ? 7 : 5;
              const problemExcerpt = isFeatured
                ? extractProblemExcerpt(project.spec_markdown)
                : "";

              return (
                <motion.div
                  key={project.id}
                  layout
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.2, delay: Math.min(index * 0.04, 0.3) }}
                  className={isFeatured ? "h-full lg:col-span-2" : "h-full"}
                >
                  <SpotlightCard
                    data-cursor="VIEW"
                    className="h-full p-6 flex flex-col justify-between"
                  >
                    <div>
                      {/* Header: Role Badge + Guide Source Badge */}
                      <div className="flex items-center justify-between gap-2 mb-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isFeatured && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-cyan-500/20 border border-cyan-400/50 text-cyan-200">
                              Featured
                            </span>
                          )}
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-medium bg-cyan-950/80 border border-cyan-800/60 text-cyan-300">
                            {project.role}
                          </span>
                          {project.provenance === "fallback" ? (
                            <span
                              title="Curated starter blueprint"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-amber-950/60 border border-amber-600/40 text-amber-300"
                            >
                              <BookmarkCheck className="h-3 w-3 text-amber-400" />
                              <span>Starter Guide</span>
                            </span>
                          ) : (
                            <span
                              title="Generated from active Thailand job postings"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-cyan-950/60 border border-cyan-500/30 text-cyan-300"
                            >
                              <Sparkles className="h-3 w-3 text-cyan-400" />
                              <span>Market-Based</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Blueprint Title */}
                      <Link
                        href={`/blueprints/${project.id}`}
                        className={cn(
                          "block font-semibold text-zinc-100 hover:text-cyan-300 transition-colors leading-snug mb-2.5",
                          isFeatured ? "text-lg sm:text-xl" : "text-base"
                        )}
                      >
                        {project.title}
                      </Link>

                      {isFeatured && problemExcerpt && (
                        <p className="text-xs sm:text-sm text-zinc-300/90 leading-relaxed line-clamp-2 mb-4">
                          {problemExcerpt}
                        </p>
                      )}

                      {isFeatured && (
                        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-white/[0.03] border border-white/[0.07] mb-4 font-mono text-[11px]">
                          <div className="min-w-0">
                            <span className="text-[10px] text-zinc-400 uppercase block">Track</span>
                            <span className="text-zinc-200 truncate block">{project.role}</span>
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] text-zinc-400 uppercase block">Domain</span>
                            <span className="text-zinc-200 truncate block">
                              {project.domain || "Tech"}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] text-zinc-400 uppercase block">Level</span>
                            <span className="text-zinc-200 truncate block">
                              {project.difficulty || "Junior"}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Domain & Difficulty */}
                      {!isFeatured && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400 mb-4 font-mono">
                          <div className="flex items-center gap-1.5">
                            <Briefcase className="h-3.5 w-3.5 text-zinc-500" />
                            <span className="truncate max-w-[200px]">
                              {project.domain || "High-Scale Tech"}
                            </span>
                          </div>
                          <span>•</span>
                          <span className="text-zinc-500">{project.difficulty}</span>
                        </div>
                      )}

                      {/* Tech Stack Pills (Click-to-Filter) */}
                      <div className="flex flex-wrap gap-1.5 mb-6">
                        {techStack.slice(0, pillLimit).map((tech) => {
                          const isSelected =
                            selectedTech?.toLowerCase() === tech.toLowerCase();
                          return (
                            <button
                              key={tech}
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                handleToggleTech(tech, isSelected);
                              }}
                              aria-pressed={isSelected}
                              aria-label={`Filter by ${tech}`}
                              className={cn(
                                "font-mono text-[11px] px-2.5 py-1 rounded transition-all duration-150 active:scale-95 min-h-[32px] inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950",
                                isSelected
                                  ? "bg-cyan-950/90 border border-cyan-500/50 text-cyan-200 ring-1 ring-cyan-500/30 font-medium shadow-sm"
                                  : "bg-zinc-800/70 border border-white/[0.06] text-zinc-300 hover:border-cyan-500/40 hover:text-zinc-100"
                              )}
                            >
                              {tech}
                            </button>
                          );
                        })}
                        {techStack.length > pillLimit && (
                          <span className="font-mono text-[10px] px-2 py-1 rounded bg-zinc-800/40 text-zinc-500 inline-flex items-center">
                            +{techStack.length - pillLimit}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Footer */}
                    <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2 text-xs text-zinc-500">
                      <span className="flex items-center gap-1.5 font-mono text-[11px]">
                        <Calendar className="h-3 w-3" />
                        {formatDate(project.created_at)}
                      </span>

                      <div className="flex items-center gap-3">
                        {isFeatured && techStack.length > 0 && (
                          <Link
                            href={`/jobs?skills=${encodeURIComponent(techStack.slice(0, 4).join(","))}`}
                            className="inline-flex items-center gap-1 text-zinc-300 hover:text-cyan-300 font-mono text-[11px] transition-colors"
                          >
                            <Briefcase className="h-3 w-3 text-cyan-400" />
                            <span>Matching Jobs</span>
                          </Link>
                        )}
                        <Link
                          href={`/blueprints/${project.id}`}
                          className="inline-flex items-center gap-1 text-cyan-400 font-medium hover:translate-x-0.5 transition-transform"
                        >
                          <span>View Blueprint</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </SpotlightCard>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
  );
}
