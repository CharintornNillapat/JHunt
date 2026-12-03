import "server-only";
import { cache } from "react";
import { createClient, type Client } from "@libsql/client";
import { formatDate, parseTechStack } from "./format";
import {
  aggregateMarketRows,
  canonicalizeSkill,
  classifyJobRole,
  cleanBlueprintTechStack,
  dedupeProjects,
  isExcludedExperienceLevel,
  isGenericNoiseSkill,
  isNonEngineeringSkill,
  isSeniorTitle,
  mergeSkillStatsRows,
  normalizeJobSource,
  rankMatchingJobs,
  sanitizeExternalUrl,
  type JobPostingItem,
  type MarketRole,
  type RawJobMarketRow,
  type RawSkillStatRow,
  type RoleBreakdownItem,
  type RoleSkillMetrics,
} from "./market-helpers";

export {
  formatDate,
  parseTechStack,
  canonicalizeSkill,
  type JobPostingItem,
  type MarketRole,
  type RoleBreakdownItem,
  type RoleSkillMetrics,
};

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
  category?: string;
}

export interface CompensatedSkillItem {
  skill: string;
  avg_salary: number;
  min_salary?: number;
  max_salary?: number;
  sample_count: number;
}

export interface MarketAnalytics {
  totalJobs: number;
  analyzedPostingsCount: number;
  totalSkills: number;
  totalBlueprints: number;
  topSkill: MarketMetricItem | null;
  overallAvgSalary: number | null;
  overallSalarySampleCount: number;
  languages: MarketMetricItem[];
  clouds: MarketMetricItem[];
  databases: MarketMetricItem[];
  frameworks: MarketMetricItem[];
  cloudAndTools: MarketMetricItem[];
  roleBreakdown: RoleBreakdownItem[];
  skillsByRole: Record<string, RoleSkillMetrics>;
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
    if (!lower || isNonEngineeringSkill(canonical) || isGenericNoiseSkill(canonical)) {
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

function extractSkillTokensFromRow(row: Record<string, unknown>): string[] {
  const tokens: string[] = [];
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
    tokens.push(...parseTechStack(String(f)));
  }
  return tokens;
}

function collectCleanedRowSkills(row: Record<string, unknown>): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const rawTok of extractSkillTokensFromRow(row)) {
    const { canonical, lower } = canonicalizeSkill(rawTok);
    if (!lower || isNonEngineeringSkill(canonical) || isGenericNoiseSkill(canonical) || seen.has(lower)) {
      continue;
    }
    seen.add(lower);
    cleaned.push(canonical);
  }
  return cleaned;
}

export async function getJuniorJobPostings(limit = 500): Promise<JobPostingItem[]> {
  if (!turso) {
    console.warn("[Turso] getJuniorJobPostings: Client is not configured. Missing TURSO_DATABASE_URL.");
    return [];
  }

  const safeLimit = Math.max(1, Math.min(Math.floor(limit), 1000));

  try {
    const res = await turso.execute({
      sql: `SELECT
              j.id,
              j.title,
              j.company,
              j.url,
              j.location,
              j.salary,
              j.source,
              j.min_salary,
              j.max_salary,
              j.currency,
              j.posted_at,
              j.created_at,
              s.experience_level,
              s.skill_name,
              s.must_have_skills,
              s.nice_to_have_skills,
              s.frameworks,
              s.databases,
              s.cloud_infra,
              s.tools
            FROM jobs j
            LEFT JOIN skills_extracted s ON j.id = s.job_id
            WHERE (s.experience_level IS NULL OR LOWER(s.experience_level) NOT IN ('non-tech', 'senior', 'lead'))
            ORDER BY COALESCE(j.posted_at, j.created_at) DESC, j.id DESC
            LIMIT ?`,
      args: [safeLimit],
    });

    const deduped = new Map<string, JobPostingItem>();
    for (const row of res.rows) {
      const id = String(row.id ?? "").trim();
      const title = String(row.title ?? "").trim();
      const company = String(row.company ?? "").trim();
      const expLevel = row.experience_level != null ? String(row.experience_level).trim() : null;
      if (!id || !title || !company) continue;
      if (isExcludedExperienceLevel(expLevel)) continue;
      if (isSeniorTitle(title) !== null) continue;

      const rowSkills = collectCleanedRowSkills(row as Record<string, unknown>);
      const existing = deduped.get(id);
      if (!existing) {
        const postedRaw = row.posted_at ?? row.created_at;
        deduped.set(id, {
          id,
          title,
          company,
          url: sanitizeExternalUrl(row.url != null ? String(row.url) : null),
          source: normalizeJobSource(row.source != null ? String(row.source) : null, id),
          location: row.location != null && String(row.location).trim() ? String(row.location).trim() : null,
          salaryText: row.salary != null && String(row.salary).trim() ? String(row.salary).trim() : null,
          minSalary: row.min_salary != null && Number.isFinite(Number(row.min_salary)) ? Number(row.min_salary) : null,
          maxSalary: row.max_salary != null && Number.isFinite(Number(row.max_salary)) ? Number(row.max_salary) : null,
          currency: row.currency != null && String(row.currency).trim() ? String(row.currency).trim() : null,
          postedAt: postedRaw != null && String(postedRaw).trim() ? String(postedRaw).trim() : null,
          experienceLevel: expLevel,
          role: classifyJobRole(title, rowSkills),
          skills: rowSkills,
        });
      } else if (rowSkills.length > 0) {
        const seenLower = new Set(existing.skills.map((s) => canonicalizeSkill(s).lower));
        for (const s of rowSkills) {
          const { lower } = canonicalizeSkill(s);
          if (lower && !seenLower.has(lower)) {
            seenLower.add(lower);
            existing.skills.push(s);
          }
        }
        existing.role = classifyJobRole(existing.title, existing.skills);
      }
    }

    return Array.from(deduped.values());
  } catch (err) {
    console.error("[Turso] getJuniorJobPostings query failed:", err);
    return [];
  }
}

export async function getMarketAnalytics(): Promise<MarketAnalytics | null> {
  if (!turso) {
    console.warn("[Turso] getMarketAnalytics: Client is not configured. Missing TURSO_DATABASE_URL.");
    return null;
  }

  try {
    const [skillsRes, projectsRes, skillStatsRes] = await Promise.allSettled([
      turso.execute(
        `SELECT s.job_id, s.skill_name, s.must_have_skills, s.nice_to_have_skills,
                s.frameworks, s.databases, s.cloud_infra, s.tools, s.experience_level,
                j.title AS job_title, j.min_salary, j.max_salary, j.currency
         FROM skills_extracted s
         LEFT JOIN jobs j ON s.job_id = j.id
         WHERE (s.experience_level IS NULL OR LOWER(s.experience_level) NOT IN ('non-tech', 'senior', 'lead'))`
      ),
      getAllProjects(),
      turso.execute(
        "SELECT skill, category, job_count, salary_count, avg_salary_thb FROM skill_stats ORDER BY job_count DESC"
      ),
    ]);

    if (projectsRes.status === "rejected") {
      console.error("[Turso] getMarketAnalytics: Failed to query blueprints:", projectsRes.reason);
    }
    const totalBlueprintsCount =
      projectsRes.status === "fulfilled" ? projectsRes.value.length : 0;

    let skillsRows =
      skillsRes.status === "fulfilled" ? skillsRes.value.rows : [];
    if (skillsRes.status === "rejected") {
      console.warn("[Turso] getMarketAnalytics: Primary skills query rejected; trying legacy table scan.", skillsRes.reason);
      try {
        const legacyRes = await turso.execute(
          "SELECT * FROM skills_extracted WHERE (experience_level IS NULL OR LOWER(experience_level) NOT IN ('non-tech', 'senior', 'lead'))"
        );
        skillsRows = legacyRes.rows;
      } catch (legacyErr) {
        console.warn("[Turso] getMarketAnalytics: Legacy skills query also failed:", legacyErr);
        skillsRows = [];
      }
    }

    if (skillsRows.length > 0) {
      const rawRows: RawJobMarketRow[] = [];
      for (const row of skillsRows) {
        const jobId = String(row.job_id ?? row.id ?? "").trim();
        if (!jobId) continue;
        rawRows.push({
          job_id: jobId,
          title: row.job_title != null ? String(row.job_title) : null,
          experience_level: row.experience_level != null ? String(row.experience_level) : null,
          min_salary: row.min_salary != null ? Number(row.min_salary) : null,
          max_salary: row.max_salary != null ? Number(row.max_salary) : null,
          currency: row.currency != null ? String(row.currency) : null,
          skills: extractSkillTokensFromRow(row as Record<string, unknown>),
        });
      }

      const aggregated = aggregateMarketRows(rawRows);
      if (aggregated.jobsWithSkillsCount > 0) {
        console.log(
          `[Turso] getMarketAnalytics: Aggregated ${aggregated.jobsWithSkillsCount} Entry/Junior jobs with skills (${aggregated.analyzedPostingsCount} postings scanned, ${aggregated.totalSkillMentions} mentions).`
        );
        return {
          totalJobs: aggregated.jobsWithSkillsCount,
          analyzedPostingsCount: aggregated.analyzedPostingsCount,
          totalSkills: aggregated.totalSkillMentions,
          totalBlueprints: totalBlueprintsCount,
          topSkill: aggregated.topSkill,
          overallAvgSalary: aggregated.overallAvgSalary,
          overallSalarySampleCount: aggregated.overallSalarySampleCount,
          languages: aggregated.languages,
          clouds: aggregated.clouds,
          databases: aggregated.databases,
          frameworks: aggregated.frameworks,
          cloudAndTools: aggregated.cloudAndTools,
          roleBreakdown: aggregated.roleBreakdown,
          skillsByRole: aggregated.skillsByRole,
          top_compensated_skills: aggregated.topCompensatedSkills,
        };
      }
    }

    // Fallback path: serve pre-aggregated skill_stats if primary skills_extracted scan is unavailable or empty
    if (skillStatsRes.status === "fulfilled" && skillStatsRes.value.rows.length > 0) {
      const statsRows: RawSkillStatRow[] = skillStatsRes.value.rows.map((r) => ({
        skill: String(r.skill ?? ""),
        category: r.category != null ? String(r.category) : null,
        job_count: Number(r.job_count ?? 0),
        salary_count: r.salary_count != null ? Number(r.salary_count) : null,
        avg_salary_thb: r.avg_salary_thb != null ? Number(r.avg_salary_thb) : null,
      }));
      const maxCount = statsRows.reduce((m, r) => Math.max(m, Number(r.job_count ?? 0)), 0);
      const denominator = maxCount;
      const merged = mergeSkillStatsRows(statsRows, denominator);
      const allMerged = [
        ...merged.languages,
        ...merged.frameworks,
        ...merged.databases,
        ...merged.cloudAndTools,
      ].sort((a, b) => b.count - a.count);

      console.log(
        `[Turso] getMarketAnalytics: Fallback loaded pre-aggregated skill_stats with ${statsRows.length} rows (${merged.totalSkillMentions} total mentions).`
      );

      return {
        totalJobs: denominator,
        analyzedPostingsCount: denominator,
        totalSkills: merged.totalSkillMentions,
        totalBlueprints: totalBlueprintsCount,
        topSkill: allMerged[0] ?? null,
        overallAvgSalary: null,
        overallSalarySampleCount: 0,
        languages: merged.languages,
        clouds: merged.clouds,
        databases: merged.databases,
        frameworks: merged.frameworks,
        cloudAndTools: merged.cloudAndTools,
        roleBreakdown: [],
        skillsByRole: {
          All: {
            jobCount: denominator,
            all: allMerged.slice(0, 12),
            languages: merged.languages,
            frameworks: merged.frameworks,
            databases: merged.databases,
            cloudAndTools: merged.cloudAndTools,
          },
        },
        top_compensated_skills: merged.topCompensatedSkills,
      };
    }

    console.warn(
      `[Turso] getMarketAnalytics: No Entry/Junior skills found (blueprintsCount=${totalBlueprintsCount}). Returning null.`
    );
    return null;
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
  jobPostings: JobPostingItem[];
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
          jobPostings: [],
          timestamp: Date.now(),
        };
      }

      const [skillsRes, blueprintsRes, compRes] = await Promise.allSettled([
        turso.execute(
          `SELECT s.job_id, s.skill_name, s.must_have_skills, s.nice_to_have_skills,
                  s.frameworks, s.databases, s.cloud_infra, s.tools, s.experience_level,
                  j.title AS job_title, j.company, j.url, j.location, j.salary,
                  j.source, j.min_salary, j.max_salary, j.currency, j.posted_at, j.created_at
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
      const jobMetaMap = new Map<string, Omit<JobPostingItem, "skills" | "role">>();

      for (const row of skillsRows) {
        if (isExcludedExperienceLevel(row.experience_level != null ? String(row.experience_level) : null)) {
          continue;
        }
        if (isSeniorTitle(row.job_title != null ? String(row.job_title) : null) !== null) {
          continue;
        }
        const jobId = String(row.job_id ?? row.id ?? "").trim();
        if (!jobId) continue;

        const jobSkillSet = jobSkillsMap.get(jobId) ?? new Set<string>();
        const cleanedSkills = collectCleanedRowSkills(row as Record<string, unknown>);
        for (const canonical of cleanedSkills) {
          const lower = canonicalizeSkill(canonical).lower;
          if (!lower) continue;
          if (!jobSkillSet.has(lower)) {
            jobSkillSet.add(lower);
            canonicalMap.set(lower, canonical);
            overallFrequency.set(lower, (overallFrequency.get(lower) || 0) + 1);
          }
        }

        if (jobSkillSet.size > 0) {
          jobSkillsMap.set(jobId, jobSkillSet);

          const title = row.job_title != null ? String(row.job_title).trim() : "";
          const company = row.company != null ? String(row.company).trim() : "";
          if (title && company && !jobMetaMap.has(jobId)) {
            const postedRaw = row.posted_at ?? row.created_at;
            jobMetaMap.set(jobId, {
              id: jobId,
              title,
              company,
              url: sanitizeExternalUrl(row.url != null ? String(row.url) : null),
              source: normalizeJobSource(row.source != null ? String(row.source) : null, jobId),
              location: row.location != null && String(row.location).trim() ? String(row.location).trim() : null,
              salaryText: row.salary != null && String(row.salary).trim() ? String(row.salary).trim() : null,
              minSalary: row.min_salary != null && Number.isFinite(Number(row.min_salary)) ? Number(row.min_salary) : null,
              maxSalary: row.max_salary != null && Number.isFinite(Number(row.max_salary)) ? Number(row.max_salary) : null,
              currency: row.currency != null && String(row.currency).trim() ? String(row.currency).trim() : null,
              postedAt: postedRaw != null && String(postedRaw).trim() ? String(postedRaw).trim() : null,
              experienceLevel: row.experience_level != null ? String(row.experience_level).trim() : null,
            });
          }
        }
      }

      const jobPostings: JobPostingItem[] = [];
      for (const [jobId, meta] of jobMetaMap.entries()) {
        const lowerSet = jobSkillsMap.get(jobId);
        if (!lowerSet || lowerSet.size === 0) continue;
        const skills = Array.from(lowerSet).map((l) => canonicalMap.get(l) || l);
        jobPostings.push({
          ...meta,
          role: classifyJobRole(meta.title, skills),
          skills,
        });
      }

      const baseData: SkillGapBaseData = {
        jobSkillsMap,
        canonicalMap,
        overallFrequency,
        salaryMap,
        allProjects,
        jobPostings,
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
      matchedJobs: [],
      popularSuggestions: fallbackSuggestions,
    };
  }

  const { jobSkillsMap, canonicalMap, overallFrequency, salaryMap, allProjects, jobPostings } =
    await getSkillGapBaseData();

  const totalTechJobs = jobSkillsMap.size;
  const effectiveDenominator = Math.max(totalTechJobs, 1);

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
    const coverageRate =
      userLowerSet.size > 0 && totalTechJobs > 0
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
        ? Math.round((c.unlockCount / effectiveDenominator) * 100)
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

    let relevantBlueprints: MatchedBlueprint[] = [];
    if (userLowerSet.size > 0) {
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

      relevantBlueprints = scoredBlueprints
        .filter((b) => b.matchPercentage > 0)
        .slice(0, 3);
    }

    const popularSuggestions = Array.from(overallFrequency.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([lower]) => canonicalMap.get(lower) || lower)
      .filter((name) => !isNonEngineeringSkill(name) && !isGenericNoiseSkill(name))
      .slice(0, 16);

    const matchedJobs = userLowerSet.size > 0 ? rankMatchingJobs(jobPostings, userSkills, 6) : [];

    return {
      userSkills,
      totalTechJobs,
      matchedJobsCount,
      coverageRate,
      recommendedSkills,
      relevantBlueprints,
      matchedJobs,
      popularSuggestions: popularSuggestions.length > 0 ? popularSuggestions : fallbackSuggestions,
    };
}

