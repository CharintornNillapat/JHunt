"use client";

import { useState, useCallback } from "react";
import type { MarketAnalytics } from "@/lib/turso";
import type { SkillGapResponse } from "@/lib/skill-gap-types";
import { canonicalizeSkill } from "@/lib/market-helpers";
import SkillGapMatcher from "@/components/SkillGapMatcher";
import AnalyticsCharts from "@/components/AnalyticsCharts";

interface AnalyticsWorkspaceProps {
  analytics: MarketAnalytics;
  initialSkillGap: SkillGapResponse | null;
}

const MAX_SELECTED_SKILLS = 30;

export default function AnalyticsWorkspace({
  analytics,
  initialSkillGap,
}: AnalyticsWorkspaceProps) {
  const [selectedSkills, setSelectedSkills] = useState<string[]>(
    initialSkillGap?.userSkills ?? []
  );

  const addSkill = useCallback((rawSkill: string) => {
    const { canonical, lower } = canonicalizeSkill(rawSkill);
    if (!lower) return;
    setSelectedSkills((prev) => {
      if (prev.length >= MAX_SELECTED_SKILLS) return prev;
      if (prev.some((s) => canonicalizeSkill(s).lower === lower)) return prev;
      return [...prev, canonical];
    });
  }, []);

  const removeSkill = useCallback((rawSkill: string) => {
    const targetLower = canonicalizeSkill(rawSkill).lower;
    if (!targetLower) return;
    setSelectedSkills((prev) =>
      prev.filter((s) => canonicalizeSkill(s).lower !== targetLower)
    );
  }, []);

  const toggleSkill = useCallback((rawSkill: string) => {
    const { canonical, lower } = canonicalizeSkill(rawSkill);
    if (!lower) return;
    setSelectedSkills((prev) => {
      const exists = prev.some((s) => canonicalizeSkill(s).lower === lower);
      if (exists) {
        return prev.filter((s) => canonicalizeSkill(s).lower !== lower);
      }
      if (prev.length >= MAX_SELECTED_SKILLS) return prev;
      return [...prev, canonical];
    });
  }, []);

  const setStack = useCallback((skills: string[]) => {
    const seen = new Set<string>();
    const deduped: string[] = [];
    for (const raw of skills) {
      const { canonical, lower } = canonicalizeSkill(raw);
      if (!lower || seen.has(lower)) continue;
      seen.add(lower);
      deduped.push(canonical);
      if (deduped.length >= MAX_SELECTED_SKILLS) break;
    }
    setSelectedSkills(deduped);
  }, []);

  return (
    <div className="space-y-10">
      <SkillGapMatcher
        initialData={initialSkillGap}
        selectedSkills={selectedSkills}
        onAddSkill={addSkill}
        onRemoveSkill={removeSkill}
        onSetSkills={setStack}
      />

      <AnalyticsCharts
        analytics={analytics}
        selectedSkills={selectedSkills}
        onToggleSkill={toggleSkill}
      />
    </div>
  );
}
