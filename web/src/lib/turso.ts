import "server-only";
import { cache } from "react";
import { createClient, type Client } from "@libsql/client";
import { formatDate, parseTechStack } from "./format";
import {
  canonicalizeSkill,
  classifySkillCategory,
  cleanBlueprintTechStack,
  computeSkillPercentage,
  dedupeProjects,
  isExcludedExperienceLevel,
  isNonEngineeringSkill,
  isSeniorTitle,
  mergeSkillStatsRows,
  type RawSkillStatRow,
} from "./market-helpers";

export { formatDate, parseTechStack, canonicalizeSkill };

export const FALLBACK_BLUEPRINT_TITLES = new Set([
  "Idempotent PromptPay Webhook Processor",
  "Delivery Telemetry Ingestion with a Dead-Letter Table",
  "Offline-Tolerant Delivery Dispatch Board",
  "Condo Parcel Locker Notification Portal",
  "Thai SME Invoice Extraction & Validation Queue",
  "Zero-Downtime Env Config & Health Gate Runner",
]);

// Mirrors the generated_projects columns in src/storage/schema.py (shared by SQLite and Turso).
export interface GeneratedProject {
  id: number;
  title: string;
  role: string;
  difficulty: string;
  domain: string;
  tech_stack: string;
  spec_markdown: string;
  provenance: "llm" | "fallback" | string;
  created_at: string;
}

export type ProjectSummary = Omit<GeneratedProject, "spec_markdown">;

let rawUrl = process.env.TURSO_DATABASE_URL?.trim();
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

if (rawUrl?.startsWith("libsql://")) {
  rawUrl = "https://" + rawUrl.slice("libsql://".length);
}
const url = rawUrl;

export const turso: Client | null = url
  ? createClient({
      url,
      authToken: authToken || undefined,
    })
  : null;

export const isTursoConfigured = Boolean(turso);

if (!turso) {
  console.warn(
    "[Turso] TURSO_DATABASE_URL environment variable is not defined or empty. LibSQL client is disabled."
  );
} else {
  console.log("[Turso] LibSQL client configured.");
}

export async function getAllProjects(): Promise<GeneratedProject[]> {
  if (!turso) {
    console.warn("[Turso] getAllProjects: Client not configured (missing TURSO_DATABASE_URL).");
    return [];
  }
  try {
    let result;
    let hasProvenanceCol = true;
    try {
      result = await turso.execute(
        "SELECT id, title, role, difficulty, domain, tech_stack, spec_markdown, provenance, created_at FROM generated_projects WHERE id IN (SELECT MAX(id) FROM generated_projects GROUP BY title) ORDER BY created_at DESC, id DESC"
      );
    } catch (queryErr) {
      const errStr = String(queryErr);
      if (errStr.includes("no such column: provenance")) {
        hasProvenanceCol = false;
        result = await turso.execute(
          "SELECT id, title, role, difficulty, domain, tech_stack, spec_markdown, created_at FROM generated_projects WHERE id IN (SELECT MAX(id) FROM generated_projects GROUP BY title) ORDER BY created_at DESC, id DESC"
        );
      } else {
        throw queryErr;
      }
    }

    const mapped = result.rows.map((row) => {
      const title = String(row.title ?? "");
      const rawProvenance = hasProvenanceCol && row.provenance != null ? String(row.provenance).trim() : "";
      const provenance = rawProvenance || (FALLBACK_BLUEPRINT_TITLES.has(title) ? "fallback" : "llm");
      const cleanedStack = cleanBlueprintTechStack(String(row.tech_stack ?? ""));
      return {
        id: Number(row.id),
        title,
        role: String(row.role ?? ""),
        difficulty: String(row.difficulty ?? "Intermediate"),
        domain: String(row.domain ?? ""),
        tech_stack: JSON.stringify(cleanedStack),
        spec_markdown: String(row.spec_markdown ?? ""),
        provenance,
        created_at: String(row.created_at ?? ""),
      };
    });
    return dedupeProjects(mapped);
  } catch (err) {
    console.error("[Turso] Could not fetch projects:", err);
    return [];
  }
}

export const getProjectById = cache(async (id: string | number): Promise<GeneratedProject | null> => {
  if (!turso) {
    console.warn(`[Turso] getProjectById(${id}): Client not configured (missing TURSO_DATABASE_URL).`);
    return null;
  }
  if (!/^\d+$/.test(String(id))) {
    return null;
  }
  try {
    let result;
    let hasProvenanceCol = true;
    try {
      result = await turso.execute({
        sql: "SELECT id, title, role, difficulty, domain, tech_stack, spec_markdown, provenance, created_at FROM generated_projects WHERE id = ? LIMIT 1",
        args: [id],
      });
    } catch (queryErr) {
      const errStr = String(queryErr);
      if (errStr.includes("no such column: provenance")) {
        hasProvenanceCol = false;
        result = await turso.execute({
          sql: "SELECT id, title, role, difficulty, domain, tech_stack, spec_markdown, created_at FROM generated_projects WHERE id = ? LIMIT 1",
          args: [id],
        });
      } else {
        throw queryErr;
      }
    }

    if (result.rows.length === 0) {
      return null;
    }
    const row = result.rows[0];
    const title = String(row.title ?? "");
    const rawProvenance = hasProvenanceCol && row.provenance != null ? String(row.provenance).trim() : "";
    const provenance = rawProvenance || (FALLBACK_BLUEPRINT_TITLES.has(title) ? "fallback" : "llm");
    const cleanedStack = cleanBlueprintTechStack(String(row.tech_stack ?? ""));
    return {
      id: Number(row.id),
      title,
      role: String(row.role ?? ""),
      difficulty: String(row.difficulty ?? "Intermediate"),
      domain: String(row.domain ?? ""),
      tech_stack: JSON.stringify(cleanedStack),
      spec_markdown: String(row.spec_markdown ?? ""),
      provenance,
      created_at: String(row.created_at ?? ""),
    };
  } catch (err) {
    console.error(`[Turso] Could not fetch project ${id}:`, err);
    return null;
  }
});

export interface MarketMetricItem {
  name: string;
  count: number;
  percentage?: number;
}

export interface CompensatedSkillItem {
  skill: string;
  avg_salary: number;
  sample_count: number;
}

export interface MarketAnalytics {
  totalJobs: number;
  totalSkills: number;
  totalBlueprints: number;
  languages: MarketMetricItem[];
  clouds: MarketMetricItem[];
  databases: MarketMetricItem[];
  frameworks: MarketMetricItem[];
  top_compensated_skills: CompensatedSkillItem[];
}

function aggregateCompensationRows(
  rows: ReadonlyArray<Record<string, unknown>>
): {
  list: CompensatedSkillItem[];
  map: Map<string, { avgSalary: number; sampleCount: number }>;
} {
  const grouped = new Map<
    string,
    { canonical: string; jobSalaries: Map<string, number> }
  >();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (isExcludedExperienceLevel(row.experience_level != null ? String(row.experience_level) : null)) {
      continue;
    }
    if (isSeniorTitle(row.job_title != null ? String(row.job_title) : null) !== null) {
      continue;
    }
    const midSalary = Number(row.mid_salary ?? 0);
    if (!Number.isFinite(midSalary) || midSalary <= 0) {
      continue;
    }
    const { canonical, lower } = canonicalizeSkill(String(row.skill_name ?? ""));
    if (!lower || isNonEngineeringSkill(canonical)) {
      continue;
    }

    const jobKey = String(row.job_id ?? `row_${i}`);
    let entry = grouped.get(lower);
    if (!entry) {
      entry = { canonical, jobSalaries: new Map<string, number>() };
      grouped.set(lower, entry);
    }
    if (!entry.jobSalaries.has(jobKey)) {
      entry.jobSalaries.set(jobKey, midSalary);
    }
  }

  const list: CompensatedSkillItem[] = [];
  const map = new Map<string, { avgSalary: number; sampleCount: number }>();
  for (const [lower, entry] of grouped.entries()) {
    const sampleCount = entry.jobSalaries.size;
    if (sampleCount < 5) continue;
    let sum = 0;
    for (const sal of entry.jobSalaries.values()) {
      sum += sal;
    }
    const avgSalary = Math.round(sum / sampleCount);
    list.push({
      skill: entry.canonical,
      avg_salary: avgSalary,
      sample_count: sampleCount,
    });
    map.set(lower, { avgSalary, sampleCount });
  }

  list.sort((a, b) => b.avg_salary - a.avg_salary);
  return { list, map };
}

export async function getMarketAnalytics(): Promise<MarketAnalytics | null> {
  if (!turso) {
    console.warn("[Turso] getMarketAnalytics: Client is not configured. Missing TURSO_DATABASE_URL.");
    return null;
  }

  try {
    const [analyzedJobsRes, projectsRes, skillStatsRes] = await Promise.allSettled([
      turso.execute(
        `SELECT s.job_id, s.experience_level, j.title
         FROM skills_extracted s
         LEFT JOIN jobs j ON s.job_id = j.id
         WHERE (s.experience_level IS NULL OR LOWER(s.experience_level) NOT IN ('non-tech', 'senior', 'lead'))`
      ),
      getAllProjects(),
      turso.execute(
        "SELECT skill, category, job_count, salary_count, avg_salary_thb FROM skill_stats ORDER BY job_count DESC"
      ),
    ]);

    let analyzedJobsRows =
      analyzedJobsRes.status === "fulfilled" ? analyzedJobsRes.value.rows : [];
    if (analyzedJobsRes.status === "rejected") {
      try {
        const legacyAnalyzed = await turso.execute(
          "SELECT job_id, experience_level FROM skills_extracted WHERE (experience_level IS NULL OR LOWER(experience_level) NOT IN ('non-tech', 'senior', 'lead'))"
        );
        analyzedJobsRows = legacyAnalyzed.rows;
      } catch {
        analyzedJobsRows = [];
      }
    }

    const analyzedJobIds = new Set<string>();
    let analyzedRowCount = 0;
    for (const r of analyzedJobsRows) {
      if (isExcludedExperienceLevel(r.experience_level != null ? String(r.experience_level) : null)) {
        continue;
      }
      if (isSeniorTitle(r.title != null ? String(r.title) : null) !== null) {
        continue;
      }
      const jid = r.job_id != null ? String(r.job_id) : "";
      if (jid) {
        analyzedJobIds.add(jid);
      } else {
        analyzedRowCount += 1;
      }
    }
    const analyzedJobsCount = analyzedJobIds.size + analyzedRowCount;
    const totalBlueprintsCount =
      projectsRes.status === "fulfilled" ? projectsRes.value.length : 0;

    // Fast path: merge pre-aggregated skill_stats with analyzed Entry/Junior denominator
    if (skillStatsRes.status === "fulfilled" && skillStatsRes.value.rows.length > 0) {
      const statsRows: RawSkillStatRow[] = skillStatsRes.value.rows.map((r) => ({
        skill: String(r.skill ?? ""),
        category: r.category != null ? String(r.category) : null,
        job_count: Number(r.job_count ?? 0),
        salary_count: r.salary_count != null ? Number(r.salary_count) : null,
        avg_salary_thb: r.avg_salary_thb != null ? Number(r.avg_salary_thb) : null,
      }));
      const merged = mergeSkillStatsRows(statsRows, analyzedJobsCount);
      const maxCount = statsRows.reduce((m, r) => Math.max(m, Number(r.job_count ?? 0)), 0);
      const denominator = analyzedJobsCount || maxCount;

      console.log(
        `[Turso] getMarketAnalytics: Loaded pre-aggregated skill_stats with ${statsRows.length} rows (${merged.totalSkillMentions} total mentions across ${denominator} analyzed jobs).`
      );

      return {
        totalJobs: denominator,
        totalSkills: merged.totalSkillMentions,
        totalBlueprints: totalBlueprintsCount,
        languages: merged.languages,
        clouds: merged.clouds,
        databases: merged.databases,
        frameworks: merged.frameworks,
        top_compensated_skills: merged.topCompensatedSkills,
      };
    }

    // Fallback path: Query raw skills_extracted table if skill_stats is not populated
    console.warn("[Turso] getMarketAnalytics: skill_stats is empty or unavailable; falling back to raw skills_extracted scan.");
    const [skillsRes, compRes] = await Promise.allSettled([
      turso.execute(
        `SELECT s.*, j.title AS job_title
         FROM skills_extracted s
         LEFT JOIN jobs j ON s.job_id = j.id
         WHERE (s.experience_level IS NULL OR LOWER(s.experience_level) NOT IN ('non-tech', 'senior', 'lead'))`
      ),
      turso.execute(`
        SELECT
          s.job_id,
          s.skill_name,
          s.experience_level,
          j.title AS job_title,
          ((j.min_salary + j.max_salary) / 2.0) AS mid_salary
        FROM skills_extracted s
        JOIN jobs j ON s.job_id = j.id
        WHERE j.min_salary IS NOT NULL
          AND j.max_salary IS NOT NULL
          AND j.currency = 'THB'
          AND s.skill_name IS NOT NULL
          AND (s.experience_level IS NULL OR LOWER(s.experience_level) NOT IN ('non-tech', 'senior', 'lead'))
      `),
    ]);

    if (analyzedJobsRes.status === "rejected") {
      console.error("[Turso] getMarketAnalytics: Failed to query analyzed jobs:", analyzedJobsRes.reason);
    }
    if (projectsRes.status === "rejected") {
      console.error("[Turso] getMarketAnalytics: Failed to query blueprints:", projectsRes.reason);
    }
    if (skillsRes.status === "rejected") {
      console.warn("[Turso] getMarketAnalytics: Filtered skills query rejected:", skillsRes.reason);
    }
    if (compRes.status === "rejected") {
      console.warn("[Turso] getMarketAnalytics: Compensation aggregation query rejected:", compRes.reason);
    }

    let skillsRows =
      skillsRes.status === "fulfilled" ? skillsRes.value.rows : [];

    if (skillsRes.status === "rejected") {
      try {
        console.warn("[Turso] getMarketAnalytics: Attempting fallback unfiltered SELECT * FROM skills_extracted...");
        const fallbackSkillsRes = await turso.execute("SELECT * FROM skills_extracted");
        skillsRows = fallbackSkillsRes.rows;
        console.log(`[Turso] getMarketAnalytics: Fallback query succeeded with ${skillsRows.length} rows.`);
      } catch (fallbackErr) {
        console.error("[Turso] getMarketAnalytics: Fallback query also failed:", fallbackErr);
      }
    }

    const filteredSkillsRows = skillsRows.filter((row) => {
      if (isExcludedExperienceLevel(row.experience_level != null ? String(row.experience_level) : null)) {
        return false;
      }
      return isSeniorTitle(row.job_title != null ? String(row.job_title) : null) === null;
    });

    if (filteredSkillsRows.length === 0) {
      console.warn(
        `[Turso] getMarketAnalytics: No Entry/Junior skills found (analyzedCount=${analyzedJobsCount}, blueprintsCount=${totalBlueprintsCount}). Returning null to trigger empty state.`
      );
      return null;
    }

    const categoryCounters: Record<string, Map<string, { name: string; count: number }>> = {
      language: new Map(),
      cloud: new Map(),
      database: new Map(),
      framework: new Map(),
    };
    let totalSkillMentions = 0;

    for (const row of filteredSkillsRows) {
      const allTokens: string[] = [];
      const fields = [
        row.skill_name,
        row.skill,
        row.must_have_skills,
        row.nice_to_have_skills,
        row.frameworks,
        row.databases,
        row.cloud_infra,
        row.tools,
      ];

      for (const f of fields) {
        if (!f) continue;
        allTokens.push(...parseTechStack(String(f)));
      }

      const seenLower = new Set<string>();
      for (const rawToken of allTokens) {
        const { canonical, lower } = canonicalizeSkill(rawToken);
        if (!lower || seenLower.has(lower)) continue;
        seenLower.add(lower);
        totalSkillMentions += 1;

        const category = classifySkillCategory(canonical);
        const targetMap = categoryCounters[category];
        if (targetMap) {
          const prev = targetMap.get(lower);
          if (prev) {
            prev.count += 1;
          } else {
            targetMap.set(lower, { name: canonical, count: 1 });
          }
        }
      }
    }

    const denominator = analyzedJobsCount || filteredSkillsRows.length;
    const toSortedItems = (counter: Map<string, { name: string; count: number }>): MarketMetricItem[] => {
      return Array.from(counter.values())
        .map(({ name, count }) => ({
          name,
          count,
          percentage: computeSkillPercentage(count, denominator),
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);
    };

    console.log(
      `[Turso] getMarketAnalytics: Aggregated metrics across ${filteredSkillsRows.length} Entry/Junior skill records (${totalSkillMentions} total mentions).`
    );

    const topCompensatedSkills =
      compRes.status === "fulfilled"
        ? aggregateCompensationRows(compRes.value.rows).list.slice(0, 10)
        : [];

    return {
      totalJobs: denominator,
      totalSkills: totalSkillMentions,
      totalBlueprints: totalBlueprintsCount,
      languages: toSortedItems(categoryCounters.language),
      clouds: toSortedItems(categoryCounters.cloud),
      databases: toSortedItems(categoryCounters.database),
      frameworks: toSortedItems(categoryCounters.framework),
      top_compensated_skills: topCompensatedSkills,
    };
  } catch (err) {
    console.error("[Turso] Market analytics query failed:", err);
    return null;
  }
}

export const getAnalyticsData = getMarketAnalytics;

export * from "./skill-gap-types";
import type {
  SkillGapResponse,
  RecommendedSkill,
  MatchedBlueprint,
} from "./skill-gap-types";

export interface SkillGapBaseData {
  jobSkillsMap: Map<string, Set<string>>;
  canonicalMap: Map<string, string>;
  overallFrequency: Map<string, number>;
  salaryMap: Map<string, { avgSalary: number; sampleCount: number }>;
  allProjects: GeneratedProject[];
  timestamp: number;
}

const SKILL_GAP_CACHE_TTL_MS = 10 * 60 * 1000;
let cachedBaseData: SkillGapBaseData | null = null;
let baseDataPromise: Promise<SkillGapBaseData> | null = null;

export function clearSkillGapCache(): void {
  cachedBaseData = null;
  baseDataPromise = null;
  console.log("[Turso] In-memory skill-gap cache cleared.");
}

export async function getSkillGapBaseData(): Promise<SkillGapBaseData> {
  const now = Date.now();
  if (cachedBaseData && now - cachedBaseData.timestamp < SKILL_GAP_CACHE_TTL_MS) {
    return cachedBaseData;
  }

  if (baseDataPromise) {
    return baseDataPromise;
  }

  baseDataPromise = (async () => {
    try {
      if (!turso) {
        return {
          jobSkillsMap: new Map(),
          canonicalMap: new Map(),
          overallFrequency: new Map(),
          salaryMap: new Map(),
          allProjects: [],
          timestamp: Date.now(),
        };
      }

      const [skillsRes, blueprintsRes, compRes] = await Promise.allSettled([
        turso.execute(
          `SELECT s.job_id, s.skill_name, s.skill, s.must_have_skills, s.nice_to_have_skills,
                  s.frameworks, s.databases, s.cloud_infra, s.tools, s.experience_level, j.title AS job_title
           FROM skills_extracted s
           LEFT JOIN jobs j ON s.job_id = j.id
           WHERE (s.experience_level IS NULL OR LOWER(s.experience_level) NOT IN ('non-tech', 'senior', 'lead'))`
        ),
        getAllProjects(),
        turso.execute(`
          SELECT
            s.job_id,
            s.skill_name,
            s.experience_level,
            j.title AS job_title,
            ((j.min_salary + j.max_salary) / 2.0) AS mid_salary
          FROM skills_extracted s
          JOIN jobs j ON s.job_id = j.id
          WHERE j.min_salary IS NOT NULL
            AND j.max_salary IS NOT NULL
            AND j.currency = 'THB'
            AND s.skill_name IS NOT NULL
            AND (s.experience_level IS NULL OR LOWER(s.experience_level) NOT IN ('non-tech', 'senior', 'lead'))
        `),
      ]);

      let skillsRows = skillsRes.status === "fulfilled" ? skillsRes.value.rows : [];
      if (skillsRes.status === "rejected" || skillsRows.length === 0) {
        try {
          const fallbackRes = await turso.execute("SELECT * FROM skills_extracted");
          skillsRows = fallbackRes.rows;
        } catch (err) {
          console.error("[Turso] getSkillGapBaseData: Fallback skills query failed:", err);
        }
      }

      const allProjects = blueprintsRes.status === "fulfilled" ? blueprintsRes.value : [];
      const salaryMap =
        compRes.status === "fulfilled"
          ? aggregateCompensationRows(compRes.value.rows).map
          : new Map<string, { avgSalary: number; sampleCount: number }>();

      const jobSkillsMap = new Map<string, Set<string>>();
      const canonicalMap = new Map<string, string>();
      const overallFrequency = new Map<string, number>();

      for (const row of skillsRows) {
        if (isExcludedExperienceLevel(row.experience_level != null ? String(row.experience_level) : null)) {
          continue;
        }
        if (isSeniorTitle(row.job_title != null ? String(row.job_title) : null) !== null) {
          continue;
        }
        const jobId = String(row.job_id ?? row.id ?? "");
        if (!jobId) continue;

        const fields = [
          row.skill_name,
          row.skill,
          row.must_have_skills,
          row.nice_to_have_skills,
          row.frameworks,
          row.databases,
          row.cloud_infra,
          row.tools,
        ];

        const jobSkillSet = jobSkillsMap.get(jobId) ?? new Set<string>();

        for (const f of fields) {
          if (!f) continue;
          const tokens = parseTechStack(String(f));
          for (const tok of tokens) {
            const { canonical, lower } = canonicalizeSkill(tok);
            if (!lower) continue;
            if (!jobSkillSet.has(lower)) {
              jobSkillSet.add(lower);
              canonicalMap.set(lower, canonical);
              overallFrequency.set(lower, (overallFrequency.get(lower) || 0) + 1);
            }
          }
        }

        if (jobSkillSet.size > 0) {
          jobSkillsMap.set(jobId, jobSkillSet);
        }
      }

      const baseData: SkillGapBaseData = {
        jobSkillsMap,
        canonicalMap,
        overallFrequency,
        salaryMap,
        allProjects,
        timestamp: Date.now(),
      };

      cachedBaseData = baseData;
      return baseData;
    } catch (err) {
      if (cachedBaseData) {
        console.warn("[Turso] getSkillGapBaseData query failed, serving stale cache:", err);
        return cachedBaseData;
      }
      throw err;
    } finally {
      baseDataPromise = null;
    }
  })();

  return baseDataPromise;
}

export async function calculateSkillGap(userSkills: string[] = []): Promise<SkillGapResponse> {
  const fallbackSuggestions = [
    "Python", "TypeScript", "React", "Docker", "PostgreSQL", "FastAPI",
    "AWS", "Go", "Kubernetes", "Next.js", "Redis", "Node.js"
  ];

  if (!turso) {
    return {
      userSkills,
      totalTechJobs: 0,
      matchedJobsCount: 0,
      coverageRate: 0,
      recommendedSkills: [],
      relevantBlueprints: [],
      popularSuggestions: fallbackSuggestions,
    };
  }

  const { jobSkillsMap, canonicalMap, overallFrequency, salaryMap, allProjects } =
    await getSkillGapBaseData();

  const totalTechJobs = Math.max(jobSkillsMap.size, 1);

    const userLowerSet = new Set(
      userSkills
        .map((s) => canonicalizeSkill(s).lower)
        .filter(Boolean)
    );

    const matchedJobIds = new Set<string>();
    if (userLowerSet.size > 0) {
      for (const [jobId, skills] of jobSkillsMap.entries()) {
        for (const s of skills) {
          if (userLowerSet.has(s)) {
            matchedJobIds.add(jobId);
            break;
          }
        }
      }
    }

    const matchedJobsCount = matchedJobIds.size;
    const coverageRate = userLowerSet.size > 0
      ? Math.round((matchedJobsCount / totalTechJobs) * 100)
      : 0;

    // Calculate companion synergies and unlock potential
    const companionStats = new Map<string, { lower: string; coOccurCount: number; unlockCount: number }>();

    for (const [jobId, skills] of jobSkillsMap.entries()) {
      const isJobMatched = matchedJobIds.has(jobId);

      for (const skill of skills) {
        if (userLowerSet.has(skill)) continue;

        let stat = companionStats.get(skill);
        if (!stat) {
          stat = { lower: skill, coOccurCount: 0, unlockCount: 0 };
          companionStats.set(skill, stat);
        }

        if (isJobMatched) {
          stat.coOccurCount += 1;
        } else {
          stat.unlockCount += 1;
        }
      }
    }

    const rankedCandidates = Array.from(companionStats.values())
      .map((c) => {
        const score = matchedJobsCount > 0
          ? c.unlockCount * 2.0 + c.coOccurCount * 1.5
          : c.unlockCount * 2.0;
        return { ...c, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    const recommendedSkills: RecommendedSkill[] = rankedCandidates.map((c) => {
      const coOccurRate = matchedJobsCount > 0
        ? Math.round((c.coOccurCount / matchedJobsCount) * 100)
        : 0;
      const unlockPct = totalTechJobs > 0
        ? Math.round((c.unlockCount / totalTechJobs) * 100)
        : 0;

      const salaryInfo = salaryMap.get(c.lower);

      return {
        name: canonicalMap.get(c.lower) || c.lower,
        coOccurrenceCount: c.coOccurCount,
        coOccurrenceRate: coOccurRate,
        unlockJobsCount: c.unlockCount,
        unlockPercentage: unlockPct,
        avgSalary: salaryInfo?.avgSalary,
        salarySampleCount: salaryInfo?.sampleCount,
      };
    });

    // Score & match generated blueprints
    const scoredBlueprints: MatchedBlueprint[] = allProjects.map((p) => {
      const stack = parseTechStack(p.tech_stack);
      const matchedSkills: string[] = [];
      const missingSkills: string[] = [];

      for (const s of stack) {
        const { canonical, lower } = canonicalizeSkill(s);
        if (userLowerSet.has(lower)) {
          matchedSkills.push(canonical);
        } else {
          missingSkills.push(canonical);
        }
      }

      const matchPercentage = stack.length > 0
        ? Math.round((matchedSkills.length / stack.length) * 100)
        : 0;

      return {
        id: p.id,
        title: p.title,
        role: p.role,
        difficulty: p.difficulty,
        domain: p.domain,
        techStack: stack,
        matchedSkills,
        missingSkills,
        matchPercentage,
      };
    });

    scoredBlueprints.sort((a, b) => {
      if (b.matchPercentage !== a.matchPercentage) {
        return b.matchPercentage - a.matchPercentage;
      }
      return b.id - a.id;
    });

    const relevantBlueprints = scoredBlueprints.slice(0, 3);

    const popularSuggestions = Array.from(overallFrequency.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 16)
      .map(([lower]) => canonicalMap.get(lower) || lower);

    return {
      userSkills,
      totalTechJobs,
      matchedJobsCount,
      coverageRate,
      recommendedSkills,
      relevantBlueprints,
      popularSuggestions: popularSuggestions.length > 0 ? popularSuggestions : fallbackSuggestions,
    };
}

