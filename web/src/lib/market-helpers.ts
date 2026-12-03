export const EXCLUDE_SENIORITY_EN: readonly string[] = [
  "senior",
  "sr",
  "staff",
  "principal",
  "architect",
  "lead",
  "tech lead",
  "team lead",
  "manager",
  "project manager",
  "engineering manager",
  "director",
  "head of",
  "head",
  "chief",
  "cto",
  "cio",
  "vp",
  "avp",
  "svp",
  "supervisor",
  "expert",
  "mid-senior",
  "mid to senior",
];

export const EXCLUDE_SENIORITY_TH: readonly string[] = [
  "ผู้จัดการ",
  "หัวหน้า",
  "อาวุโส",
  "ผู้อำนวยการ",
  "ผู้เชี่ยวชาญ",
];

export const EXCLUDED_EXPERIENCE_LEVELS: ReadonlySet<string> = new Set([
  "non-tech",
  "senior",
  "lead",
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compileAsciiSeniorityRule(term: string): RegExp {
  const lowered = term.trim().toLowerCase();
  if (lowered === "sr") {
    return /(?<![a-z0-9])sr(?:\.|(?![a-z0-9]))/i;
  }
  return new RegExp(`(?<![a-z0-9])${escapeRegex(lowered)}(?![a-z0-9])`, "i");
}

const ASCII_SENIORITY_RULES: ReadonlyArray<{ term: string; pattern: RegExp }> =
  EXCLUDE_SENIORITY_EN.map((term) => ({
    term: term.toLowerCase(),
    pattern: compileAsciiSeniorityRule(term),
  }));

export function isSeniorTitle(title: string | null | undefined): string | null {
  if (!title || !title.trim()) {
    return null;
  }

  for (const rule of ASCII_SENIORITY_RULES) {
    if (rule.pattern.test(title)) {
      return rule.term;
    }
  }

  const lower = title.toLowerCase();
  for (const term of EXCLUDE_SENIORITY_TH) {
    if (lower.includes(term.toLowerCase())) {
      return term.toLowerCase();
    }
  }

  return null;
}

export function isExcludedExperienceLevel(level: string | null | undefined): boolean {
  return EXCLUDED_EXPERIENCE_LEVELS.has((level ?? "").trim().toLowerCase());
}

export const KNOWN_LANGUAGES: ReadonlySet<string> = new Set([
  "python",
  "typescript",
  "javascript",
  "go",
  "golang",
  "java",
  "c++",
  "c#",
  "rust",
  "php",
  "sql",
  "kotlin",
  "swift",
  "ruby",
  "scala",
  "dart",
  "r",
  "html",
  "css",
]);

export const KNOWN_CLOUDS: ReadonlySet<string> = new Set([
  "aws",
  "gcp",
  "azure",
  "docker",
  "kubernetes",
  "terraform",
  "cloudflare",
  "linux",
]);

export const KNOWN_DBS: ReadonlySet<string> = new Set([
  "postgresql",
  "redis",
  "mongodb",
  "mysql",
  "kafka",
  "elasticsearch",
  "sqlite",
  "dynamodb",
  "rabbitmq",
  "sql server",
  "bigquery",
]);

export const KNOWN_FWS: ReadonlySet<string> = new Set([
  "fastapi",
  "react",
  "next.js",
  "django",
  "spring boot",
  "express",
  "vue",
  "vue.js",
  "tailwind css",
  "pytorch",
  "nodejs",
  "node.js",
  "nestjs",
  ".net",
  "angular",
  "laravel",
  "flask",
  "svelte",
  "nuxt",
]);

export const KNOWN_TOOLS: ReadonlySet<string> = new Set([
  "rest api",
  "graphql",
  "ci/cd",
  "github actions",
  "power bi",
  "tableau",
  "data analytics",
  "dbt",
  "airflow",
  "apache airflow",
  "spark",
  "apache spark",
  "pandas",
  "excel",
  "git",
  "linux",
  "jenkins",
  "prometheus",
  "grafana",
  "ansible",
  "helm",
]);

const GENERIC_NOISE_SKILLS: ReadonlySet<string> = new Set([
  "cloud",
  "cloud computing",
  "it infrastructure",
  "infrastructure",
  "nosql",
  "no sql",
  "database",
  "databases",
  "software development",
  "software engineering",
  "programming",
  "web development",
  "backend",
  "frontend",
  "fullstack",
  "full stack",
  "data",
  "ai",
  "it",
  "tech",
  "technology",
]);

const BASELINE_NOISE_TOOLS: ReadonlySet<string> = new Set([
  "git",
  "github",
  "gitlab",
  "vs code",
  "vscode",
  "bash",
  "postman",
  "jira",
]);

const NON_ENGINEERING_SKILLS: ReadonlySet<string> = new Set([
  "project management",
  "product management",
  "people management",
  "team management",
  "agile",
  "scrum",
  "kanban",
  "communication",
  "leadership",
  "problem solving",
  "english",
  "thai",
  "microsoft office",
  "ms office",
  "excel",
  "powerpoint",
  "word",
  "jira",
  "confluence",
  "stakeholder management",
  "business analysis",
  "sales",
  "marketing",
]);

export function canonicalizeSkill(raw: string): { canonical: string; lower: string } {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return { canonical: "", lower: "" };
  }

  const cleaned = trimmed.replace(/\s+v?\d+(?:\.\d+)*$/i, "").trim() || trimmed;
  const lower = cleaned.toLowerCase();

  let canonical: string | null = null;
  if (lower === "golang" || lower === "go") canonical = "Go";
  else if (lower === "nodejs" || lower === "node.js" || lower === "node") canonical = "Node.js";
  else if (
    lower === "postgres" ||
    lower === "postgresql" ||
    lower.startsWith("postgres ") ||
    lower.startsWith("postgresql ")
  ) {
    canonical = "PostgreSQL";
  } else if (
    lower === "ms sql" ||
    lower === "ms sql server" ||
    lower === "mssql" ||
    lower === "microsoft sql server" ||
    lower === "sql server"
  ) {
    canonical = "SQL Server";
  } else if (lower === "mysql" || lower === "my sql") canonical = "MySQL";
  else if (lower === "nosql" || lower === "no sql") canonical = "NoSQL";
  else if (
    lower === "rest" ||
    lower === "rest api" ||
    lower === "restful" ||
    lower === "restful api"
  ) {
    canonical = "REST API";
  } else if (lower === "graphql") canonical = "GraphQL";
  else if (lower === "ci/cd" || lower === "cicd" || lower === "ci cd") canonical = "CI/CD";
  else if (lower === "csharp" || lower === "c#") canonical = "C#";
  else if (
    lower === "dotnet" ||
    lower === ".net" ||
    lower === ".net core" ||
    lower === "asp.net" ||
    lower === "asp.net core"
  ) {
    canonical = ".NET";
  } else if (lower === "springboot" || lower === "spring boot") canonical = "Spring Boot";
  else if (lower === "nestjs" || lower === "nest.js") canonical = "NestJS";
  else if (lower === "expressjs" || lower === "express.js" || lower === "express") {
    canonical = "Express";
  } else if (lower === "github actions") canonical = "GitHub Actions";
  else if (lower === "powerbi" || lower === "power bi") canonical = "Power BI";
  else if (
    lower === "data analysis" ||
    lower === "data analytics" ||
    lower === "data-analysis" ||
    lower === "data-analytics"
  ) {
    canonical = "Data Analytics";
  } else if (lower === "bigquery" || lower === "google bigquery") canonical = "BigQuery";
  else if (lower === "k8s" || lower === "kubernetes") canonical = "Kubernetes";
  else if (lower === "ts" || lower === "typescript") canonical = "TypeScript";
  else if (lower === "js" || lower === "javascript") canonical = "JavaScript";
  else if (lower === "py" || lower === "python" || lower === "python3" || lower.startsWith("python ")) {
    canonical = "Python";
  } else if (lower === "react" || lower === "react.js" || lower === "reactjs") canonical = "React";
  else if (lower === "nextjs" || lower === "next.js") canonical = "Next.js";
  else if (lower === "vue" || lower === "vue.js" || lower === "vuejs") canonical = "Vue.js";
  else if (lower === "fastapi" || lower === "fast api") canonical = "FastAPI";
  else if (lower === "aws" || lower === "amazon web services") canonical = "AWS";
  else if (
    lower === "gcp" ||
    lower === "google cloud" ||
    lower === "google cloud platform"
  ) {
    canonical = "GCP";
  } else if (lower === "docker") canonical = "Docker";
  else if (lower === "sql") canonical = "SQL";
  else if (lower === "mongodb" || lower === "mongo") canonical = "MongoDB";
  else if (lower === "tailwind" || lower === "tailwindcss" || lower === "tailwind css") {
    canonical = "Tailwind CSS";
  } else {
    canonical = cleaned;
    if (/^[a-z0-9\s.\-#+]+$/i.test(canonical) && canonical.length > 1) {
      canonical = canonical.charAt(0).toUpperCase() + canonical.slice(1);
    }
  }

  return { canonical, lower: canonical.toLowerCase() };
}

export function classifySkillCategory(
  canonical: string,
  defaultCategory?: string | null
): string {
  const lower = (canonical ?? "").trim().toLowerCase();
  if (KNOWN_LANGUAGES.has(lower)) return "language";
  if (KNOWN_CLOUDS.has(lower)) return "cloud";
  if (KNOWN_DBS.has(lower)) return "database";
  if (KNOWN_FWS.has(lower)) return "framework";
  if (KNOWN_TOOLS.has(lower)) return "tool";
  if (defaultCategory === "language") {
    return "other";
  }
  if (
    defaultCategory === "cloud" ||
    defaultCategory === "database" ||
    defaultCategory === "framework" ||
    defaultCategory === "tool"
  ) {
    return defaultCategory;
  }
  return "other";
}

export function isNonEngineeringSkill(skillName: string): boolean {
  const rawLower = (skillName ?? "").trim().toLowerCase();
  if (!rawLower) return false;
  if (NON_ENGINEERING_SKILLS.has(rawLower)) return true;
  const { lower } = canonicalizeSkill(skillName);
  return NON_ENGINEERING_SKILLS.has(lower);
}

export function isGenericNoiseSkill(skillName: string): boolean {
  const rawLower = (skillName ?? "").trim().toLowerCase();
  if (!rawLower) return false;
  if (GENERIC_NOISE_SKILLS.has(rawLower)) return true;
  const { lower } = canonicalizeSkill(skillName);
  return GENERIC_NOISE_SKILLS.has(lower);
}

export function cleanBlueprintTechStack(rawStack: string | string[]): string[] {
  let rawItems: string[] = [];
  if (Array.isArray(rawStack)) {
    rawItems = rawStack.map((item) => String(item ?? "").trim()).filter(Boolean);
  } else if (typeof rawStack === "string" && rawStack.trim()) {
    try {
      const parsed = JSON.parse(rawStack);
      if (Array.isArray(parsed)) {
        rawItems = parsed.map((item) => String(item ?? "").trim()).filter(Boolean);
      } else {
        rawItems = rawStack.split(",").map((s) => s.trim()).filter(Boolean);
      }
    } catch {
      rawItems = rawStack.split(",").map((s) => s.trim()).filter(Boolean);
    }
  }

  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of rawItems) {
    const { canonical, lower } = canonicalizeSkill(item);
    if (!lower || BASELINE_NOISE_TOOLS.has(lower) || seen.has(lower)) {
      continue;
    }
    seen.add(lower);
    cleaned.push(canonical);
  }
  return cleaned;
}

export interface RawSkillStatRow {
  skill: string;
  category?: string | null;
  job_count: number;
  salary_count?: number | null;
  avg_salary_thb?: number | null;
}

export interface SkillMetricItem {
  name: string;
  count: number;
  percentage: number;
  category?: string;
}

export interface MergedCompensatedSkill {
  skill: string;
  avg_salary: number;
  min_salary?: number;
  max_salary?: number;
  sample_count: number;
}

export type MarketRole =
  | "Backend"
  | "Frontend"
  | "Full-Stack"
  | "Data"
  | "AI/ML"
  | "DevOps"
  | "Other";

export const MARKET_ROLES: readonly MarketRole[] = [
  "Backend",
  "Frontend",
  "Full-Stack",
  "Data",
  "AI/ML",
  "DevOps",
];

const THAI_ROLE_KEYWORDS: ReadonlyArray<{ role: MarketRole; keywords: readonly string[] }> = [
  { role: "Full-Stack", keywords: ["ฟูลสแต็ก", "เต็มรูปแบบ"] },
  {
    role: "Data",
    keywords: ["วิศวกรข้อมูล", "นักวิเคราะห์ข้อมูล", "นักวิทยาศาสตร์ข้อมูล", "ข้อมูลขนาดใหญ่"],
  },
  {
    role: "AI/ML",
    keywords: ["วิศวกรปัญญาประดิษฐ์", "วิศวกร ai", "วิศวกรเอไอ", "ปัญญาประดิษฐ์", "การเรียนรู้ของเครื่อง"],
  },
  { role: "DevOps", keywords: ["วิศวกรคลาวด์", "วิศวกรระบบ"] },
  { role: "Frontend", keywords: ["นักพัฒนาฟรอนต์เอนด์", "ฟรอนต์เอนด์", "ส่วนหน้า"] },
  { role: "Backend", keywords: ["นักพัฒนาแบ็กเอนด์", "แบ็กเอนด์", "ส่วนหลัง"] },
];

const ENGLISH_ROLE_PATTERNS: ReadonlyArray<{ role: MarketRole; pattern: RegExp }> = [
  { role: "Full-Stack", pattern: /\b(?:full[-\s]?stack|fullstack)\b/i },
  {
    role: "Data",
    pattern:
      /\b(?:data\s+(?:engineer|analyst|scientist|architect)|bi\s+developer|business\s+intelligence|etl\s+developer|big\s+data|analytics\s+engineer)\b/i,
  },
  {
    role: "AI/ML",
    pattern:
      /\b(?:ai\s+engineer|machine\s+learning|ml\s+engineer|deep\s+learning|computer\s+vision|nlp\s+engineer|llm\s+engineer|ai\s+researcher)\b/i,
  },
  {
    role: "DevOps",
    pattern:
      /\b(?:devops|sre|site\s+reliability|cloud\s+engineer|cloud\s+architect|platform\s+engineer|infrastructure\s+engineer|sysadmin)\b/i,
  },
  {
    role: "Frontend",
    pattern:
      /\b(?:front[-\s]?end|frontend|ui\/ux\s+developer|client[-\s]?side|react\s+developer|vue\s+developer|angular\s+developer)\b/i,
  },
  {
    role: "Backend",
    pattern:
      /(?:\b(?:back[-\s]?end|backend|server[-\s]?side|api\s+developer|golang\s+developer|go\s+developer|python\s+developer|java\s+developer|node(?:\.js)?\s+developer|php\s+developer)\b|(?<![a-z0-9])(?:\.net|c#)\s+developer\b)/i,
  },
];

const FRONTEND_SIGNATURES: ReadonlySet<string> = new Set([
  "react", "vue", "vue.js", "angular", "next.js", "nuxt", "svelte", "typescript",
  "javascript", "html", "css", "tailwind", "tailwind css", "redux", "webpack",
]);

const BACKEND_SIGNATURES: ReadonlySet<string> = new Set([
  "go", "golang", "java", "python", "fastapi", "django", "flask", "spring",
  "spring boot", "node.js", "express", "nestjs", "nest.js", "c#", ".net", "php",
  "laravel", "postgresql", "mysql", "mongodb", "redis", "rest api", "grpc", "graphql",
]);

const DATA_SIGNATURES: ReadonlySet<string> = new Set([
  "spark", "apache spark", "airflow", "apache airflow", "dbt", "sql", "bigquery",
  "snowflake", "hadoop", "databricks", "kafka", "apache kafka", "pandas", "power bi", "data analytics",
]);

const AI_SIGNATURES: ReadonlySet<string> = new Set([
  "pytorch", "tensorflow", "keras", "opencv", "scikit-learn", "huggingface",
  "transformers", "langchain", "llama", "deep learning", "nlp", "llm",
]);

const DEVOPS_SIGNATURES: ReadonlySet<string> = new Set([
  "kubernetes", "k8s", "docker", "terraform", "ansible", "ci/cd", "github actions",
  "aws", "gcp", "azure", "helm", "prometheus", "grafana", "jenkins",
]);

const GENERIC_DEV_THAI: readonly string[] = [
  "โปรแกรมเมอร์",
  "นักพัฒนาซอฟต์แวร์",
  "วิศวกรซอฟต์แวร์",
  "นักพัฒนา",
];

const GENERIC_DEV_ENGLISH = /\b(?:software\s+(?:engineer|developer)|developer|programmer|coder)\b/i;

function hasAnySignature(skills: ReadonlySet<string>, signatures: ReadonlySet<string>): boolean {
  for (const s of skills) {
    if (signatures.has(s)) return true;
  }
  return false;
}

export function classifyJobRole(
  title: string | null | undefined,
  skills?: readonly string[]
): MarketRole {
  const titleClean = (title ?? "").trim();
  const titleLower = titleClean.toLowerCase();

  for (const entry of THAI_ROLE_KEYWORDS) {
    for (const kw of entry.keywords) {
      if (titleLower.includes(kw)) {
        return entry.role;
      }
    }
  }

  for (const entry of ENGLISH_ROLE_PATTERNS) {
    if (entry.pattern.test(titleClean)) {
      return entry.role;
    }
  }

  if (skills && skills.length > 0) {
    const normalized = new Set<string>();
    for (const raw of skills) {
      const { lower } = canonicalizeSkill(raw);
      if (lower) normalized.add(lower);
    }
    const hasFe = hasAnySignature(normalized, FRONTEND_SIGNATURES);
    const hasBe = hasAnySignature(normalized, BACKEND_SIGNATURES);
    const hasData = hasAnySignature(normalized, DATA_SIGNATURES);
    const hasAi = hasAnySignature(normalized, AI_SIGNATURES);
    const hasDevops = hasAnySignature(normalized, DEVOPS_SIGNATURES);

    if (hasFe && hasBe) return "Full-Stack";
    if (hasAi) return "AI/ML";
    if (hasData) return "Data";
    if (hasDevops && !hasBe && !hasFe) return "DevOps";
    if (hasFe && !hasBe) return "Frontend";
    if (hasBe) return "Backend";
  }

  for (const kw of GENERIC_DEV_THAI) {
    if (titleLower.includes(kw)) {
      return "Backend";
    }
  }
  if (GENERIC_DEV_ENGLISH.test(titleClean)) {
    return "Backend";
  }

  return "Other";
}

export function computeSkillPercentage(count: number, denominator: number): number {
  if (count <= 0 || denominator <= 0) {
    return 0;
  }
  const raw = Math.min((count / denominator) * 100, 100);
  if (raw >= 1) {
    return Math.round(raw);
  }
  return Math.max(0.1, Math.round(raw * 10) / 10);
}

export function mergeSkillStatsRows(
  rows: RawSkillStatRow[],
  analyzedJobsCount: number
): {
  totalSkillMentions: number;
  languages: SkillMetricItem[];
  clouds: SkillMetricItem[];
  databases: SkillMetricItem[];
  frameworks: SkillMetricItem[];
  cloudAndTools: SkillMetricItem[];
  topCompensatedSkills: MergedCompensatedSkill[];
} {
  const merged = new Map<
    string,
    {
      canonical: string;
      category: string;
      jobCount: number;
      salaryCount: number;
      weightedSalarySum: number;
    }
  >();

  let totalSkillMentions = 0;
  let maxMergedJobCount = 0;

  for (const row of rows) {
    const { canonical, lower } = canonicalizeSkill(String(row.skill ?? ""));
    if (!lower || isNonEngineeringSkill(canonical) || isGenericNoiseSkill(canonical)) {
      continue;
    }

    const jobCount = Math.max(0, Number(row.job_count ?? 0));
    const salaryCount = Math.max(0, Number(row.salary_count ?? 0));
    const avgSalary = Math.max(0, Number(row.avg_salary_thb ?? 0));
    const resolvedCategory = classifySkillCategory(canonical, row.category ?? null);

    totalSkillMentions += jobCount;

    const existing = merged.get(lower);
    if (!existing) {
      merged.set(lower, {
        canonical,
        category: resolvedCategory,
        jobCount,
        salaryCount: salaryCount > 0 && avgSalary > 0 ? salaryCount : 0,
        weightedSalarySum: salaryCount > 0 && avgSalary > 0 ? salaryCount * avgSalary : 0,
      });
      if (jobCount > maxMergedJobCount) {
        maxMergedJobCount = jobCount;
      }
    } else {
      existing.jobCount += jobCount;
      if (existing.category === "other" && resolvedCategory !== "other") {
        existing.category = resolvedCategory;
      }
      if (salaryCount > 0 && avgSalary > 0) {
        existing.salaryCount += salaryCount;
        existing.weightedSalarySum += salaryCount * avgSalary;
      }
      if (existing.jobCount > maxMergedJobCount) {
        maxMergedJobCount = existing.jobCount;
      }
    }
  }

  // Clamp denominator so pre-rollup cache never yields > 100% shares
  const effectiveDenominator = Math.max(analyzedJobsCount, maxMergedJobCount, 1);

  const partitionCategories = (cats: ReadonlySet<string>): SkillMetricItem[] => {
    const items: SkillMetricItem[] = [];
    for (const entry of merged.values()) {
      if (cats.has(entry.category)) {
        items.push({
          name: entry.canonical,
          count: entry.jobCount,
          percentage: computeSkillPercentage(entry.jobCount, effectiveDenominator),
        });
      }
    }
    return items
      .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.name.localeCompare(b.name)))
      .slice(0, 10);
  };

  const topCompensatedSkills: MergedCompensatedSkill[] = [];
  for (const entry of merged.values()) {
    if (entry.salaryCount >= 5 && entry.weightedSalarySum > 0) {
      topCompensatedSkills.push({
        skill: entry.canonical,
        avg_salary: Math.round(entry.weightedSalarySum / entry.salaryCount),
        sample_count: entry.salaryCount,
      });
    }
  }
  topCompensatedSkills.sort((a, b) => b.avg_salary - a.avg_salary);

  return {
    totalSkillMentions,
    languages: partitionCategories(new Set(["language"])),
    clouds: partitionCategories(new Set(["cloud"])),
    databases: partitionCategories(new Set(["database"])),
    frameworks: partitionCategories(new Set(["framework"])),
    cloudAndTools: partitionCategories(new Set(["cloud", "tool"])),
    topCompensatedSkills: topCompensatedSkills.slice(0, 10),
  };
}

export interface RawJobMarketRow {
  job_id: string;
  title?: string | null;
  experience_level?: string | null;
  min_salary?: number | null;
  max_salary?: number | null;
  currency?: string | null;
  skills: readonly string[];
}

export interface RoleSkillMetrics {
  jobCount: number;
  all: SkillMetricItem[];
  languages: SkillMetricItem[];
  frameworks: SkillMetricItem[];
  databases: SkillMetricItem[];
  cloudAndTools: SkillMetricItem[];
}

export interface RoleBreakdownItem {
  role: MarketRole;
  count: number;
  percentage: number;
}

export interface AggregatedMarketData {
  analyzedPostingsCount: number;
  jobsWithSkillsCount: number;
  totalSkillMentions: number;
  topSkill: SkillMetricItem | null;
  overallAvgSalary: number | null;
  overallSalarySampleCount: number;
  roleBreakdown: RoleBreakdownItem[];
  skillsByRole: Record<string, RoleSkillMetrics>;
  languages: SkillMetricItem[];
  clouds: SkillMetricItem[];
  databases: SkillMetricItem[];
  frameworks: SkillMetricItem[];
  cloudAndTools: SkillMetricItem[];
  topCompensatedSkills: MergedCompensatedSkill[];
}

function buildRoleSkillMetrics(
  skillCounts: Map<string, { name: string; count: number; category: string }>,
  jobCount: number
): RoleSkillMetrics {
  const allItems: SkillMetricItem[] = [];
  for (const entry of skillCounts.values()) {
    allItems.push({
      name: entry.name,
      count: entry.count,
      percentage: computeSkillPercentage(entry.count, jobCount),
      category: entry.category,
    });
  }
  allItems.sort((a, b) => (b.count !== a.count ? b.count - a.count : a.name.localeCompare(b.name)));

  return {
    jobCount,
    all: allItems.slice(0, 12),
    languages: allItems.filter((i) => i.category === "language").slice(0, 10),
    frameworks: allItems.filter((i) => i.category === "framework").slice(0, 10),
    databases: allItems.filter((i) => i.category === "database").slice(0, 10),
    cloudAndTools: allItems
      .filter((i) => i.category === "cloud" || i.category === "tool")
      .slice(0, 10),
  };
}

export function aggregateMarketRows(
  rows: readonly RawJobMarketRow[]
): AggregatedMarketData {
  const dedupedById = new Map<
    string,
    {
      title: string | null;
      experience_level: string | null;
      min_salary: number | null;
      max_salary: number | null;
      currency: string | null;
      skills: string[];
    }
  >();

  for (const row of rows) {
    const jobId = String(row.job_id ?? "").trim();
    if (!jobId) continue;
    const existing = dedupedById.get(jobId);
    if (!existing) {
      dedupedById.set(jobId, {
        title: row.title ?? null,
        experience_level: row.experience_level ?? null,
        min_salary: row.min_salary ?? null,
        max_salary: row.max_salary ?? null,
        currency: row.currency ?? null,
        skills: [...row.skills],
      });
    } else {
      if (!existing.title && row.title) existing.title = row.title;
      if (!existing.experience_level && row.experience_level) {
        existing.experience_level = row.experience_level;
      }
      if ((existing.min_salary == null || existing.max_salary == null) && row.min_salary != null) {
        existing.min_salary = row.min_salary;
        existing.max_salary = row.max_salary ?? row.min_salary;
        existing.currency = row.currency ?? existing.currency;
      }
      for (const s of row.skills) {
        existing.skills.push(s);
      }
    }
  }

  let analyzedPostingsCount = 0;
  let jobsWithSkillsCount = 0;
  let totalSkillMentions = 0;

  let overallSalarySum = 0;
  let overallSalaryCount = 0;

  const allSkillCounts = new Map<string, { name: string; count: number; category: string }>();
  const roleJobCounts = new Map<MarketRole, number>();
  const roleSkillCounts = new Map<MarketRole, Map<string, { name: string; count: number; category: string }>>();
  for (const role of MARKET_ROLES) {
    roleJobCounts.set(role, 0);
    roleSkillCounts.set(role, new Map());
  }

  const salaryStats = new Map<
    string,
    { canonical: string; sumMid: number; minObserved: number; maxObserved: number; count: number }
  >();

  for (const job of dedupedById.values()) {
    if (isExcludedExperienceLevel(job.experience_level)) continue;
    if (isSeniorTitle(job.title) !== null) continue;

    analyzedPostingsCount += 1;

    const cleanedMap = new Map<string, { name: string; category: string }>();
    for (const rawToken of job.skills) {
      const { canonical, lower } = canonicalizeSkill(String(rawToken ?? ""));
      if (!lower || isNonEngineeringSkill(canonical) || isGenericNoiseSkill(canonical)) {
        continue;
      }
      if (!cleanedMap.has(lower)) {
        cleanedMap.set(lower, {
          name: canonical,
          category: classifySkillCategory(canonical),
        });
      }
    }

    const currency = String(job.currency ?? "").trim().toUpperCase();
    const rawMin = job.min_salary != null ? Number(job.min_salary) : 0;
    const rawMax = job.max_salary != null ? Number(job.max_salary) : 0;
    const hasValidThbSalary =
      currency === "THB" &&
      Number.isFinite(rawMin) &&
      Number.isFinite(rawMax) &&
      rawMin > 0 &&
      rawMax > 0;

    if (hasValidThbSalary) {
      const low = Math.min(rawMin, rawMax);
      const high = Math.max(rawMin, rawMax);
      const mid = (low + high) / 2;
      overallSalarySum += mid;
      overallSalaryCount += 1;

      for (const [lower, info] of cleanedMap.entries()) {
        const sEntry = salaryStats.get(lower);
        if (!sEntry) {
          salaryStats.set(lower, {
            canonical: info.name,
            sumMid: mid,
            minObserved: low,
            maxObserved: high,
            count: 1,
          });
        } else {
          sEntry.sumMid += mid;
          if (low < sEntry.minObserved) sEntry.minObserved = low;
          if (high > sEntry.maxObserved) sEntry.maxObserved = high;
          sEntry.count += 1;
        }
      }
    }

    if (cleanedMap.size === 0) {
      continue;
    }

    jobsWithSkillsCount += 1;
    totalSkillMentions += cleanedMap.size;

    const canonicalList = Array.from(cleanedMap.values()).map((v) => v.name);
    const role = classifyJobRole(job.title, canonicalList);
    if (role !== "Other") {
      roleJobCounts.set(role, (roleJobCounts.get(role) ?? 0) + 1);
    }
    const targetRoleMap = role !== "Other" ? roleSkillCounts.get(role) : undefined;

    for (const [lower, info] of cleanedMap.entries()) {
      const existingAll = allSkillCounts.get(lower);
      if (existingAll) {
        existingAll.count += 1;
      } else {
        allSkillCounts.set(lower, { name: info.name, count: 1, category: info.category });
      }
      if (targetRoleMap) {
        const existingRole = targetRoleMap.get(lower);
        if (existingRole) {
          existingRole.count += 1;
        } else {
          targetRoleMap.set(lower, { name: info.name, count: 1, category: info.category });
        }
      }
    }
  }

  const allMetrics = buildRoleSkillMetrics(allSkillCounts, jobsWithSkillsCount);
  const clouds = Array.from(allSkillCounts.values())
    .filter((entry) => entry.category === "cloud")
    .map((entry) => ({
      name: entry.name,
      count: entry.count,
      percentage: computeSkillPercentage(entry.count, jobsWithSkillsCount),
      category: entry.category,
    }))
    .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.name.localeCompare(b.name)))
    .slice(0, 10);

  const skillsByRole: Record<string, RoleSkillMetrics> = {
    All: allMetrics,
  };
  const roleBreakdown: RoleBreakdownItem[] = [];
  for (const role of MARKET_ROLES) {
    const rCount = roleJobCounts.get(role) ?? 0;
    const rMap = roleSkillCounts.get(role) ?? new Map();
    skillsByRole[role] = buildRoleSkillMetrics(rMap, rCount);
    if (rCount > 0) {
      roleBreakdown.push({
        role,
        count: rCount,
        percentage: computeSkillPercentage(rCount, jobsWithSkillsCount),
      });
    }
  }
  roleBreakdown.sort((a, b) => b.count - a.count);

  const topCompensatedSkills: MergedCompensatedSkill[] = [];
  for (const entry of salaryStats.values()) {
    if (entry.count >= 5) {
      topCompensatedSkills.push({
        skill: entry.canonical,
        avg_salary: Math.round(entry.sumMid / entry.count),
        min_salary: Math.round(entry.minObserved),
        max_salary: Math.round(entry.maxObserved),
        sample_count: entry.count,
      });
    }
  }
  topCompensatedSkills.sort((a, b) => b.avg_salary - a.avg_salary);

  return {
    analyzedPostingsCount,
    jobsWithSkillsCount,
    totalSkillMentions,
    topSkill: allMetrics.all[0] ?? null,
    overallAvgSalary:
      overallSalaryCount >= 5 ? Math.round(overallSalarySum / overallSalaryCount) : null,
    overallSalarySampleCount: overallSalaryCount,
    roleBreakdown,
    skillsByRole,
    languages: allMetrics.languages,
    clouds,
    databases: allMetrics.databases,
    frameworks: allMetrics.frameworks,
    cloudAndTools: allMetrics.cloudAndTools,
    topCompensatedSkills: topCompensatedSkills.slice(0, 10),
  };
}

const BLUEPRINT_STOPWORDS: ReadonlySet<string> = new Set([
  "a",
  "an",
  "the",
  "for",
  "with",
  "in",
  "of",
  "and",
  "to",
  "on",
  "system",
  "service",
  "platform",
  "app",
  "application",
  "thailand",
  "thai",
  "realtime",
  "real",
  "time",
  "processor",
  "engine",
  "gateway",
  "pipeline",
  "handler",
  "idempotent",
]);

function singularizeWord(token: string): string {
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) {
    return token.slice(0, -1);
  }
  return token;
}

export function normalizeBlueprintTitle(title: string): string {
  const cleaned = (title ?? "").toLowerCase().replace(/[^a-z0-9\s]/g, " ");
  const tokens: string[] = [];
  for (const raw of cleaned.split(/\s+/)) {
    if (!raw || BLUEPRINT_STOPWORDS.has(raw)) continue;
    const singular = singularizeWord(raw);
    if (!singular || BLUEPRINT_STOPWORDS.has(singular)) continue;
    tokens.push(singular);
  }
  return tokens.join(" ");
}

function bigramDiceCoefficient(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;

  const countsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    countsA.set(bg, (countsA.get(bg) ?? 0) + 1);
  }

  let intersection = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const remaining = countsA.get(bg) ?? 0;
    if (remaining > 0) {
      intersection += 1;
      countsA.set(bg, remaining - 1);
    }
  }

  return (2 * intersection) / (a.length - 1 + (b.length - 1));
}

export function isDuplicateBlueprintTitle(
  candidate: string,
  existingTitles: readonly string[],
  threshold = 0.78
): boolean {
  const normCand = normalizeBlueprintTitle(candidate);
  if (!normCand) return false;
  const candTokens = new Set(normCand.split(" ").filter(Boolean));

  for (const existing of existingTitles) {
    const normExist = normalizeBlueprintTitle(String(existing ?? ""));
    if (!normExist) continue;
    if (normCand === normExist) return true;

    const existTokens = new Set(normExist.split(" ").filter(Boolean));
    if (candTokens.size >= 2 && existTokens.size >= 2) {
      let intersection = 0;
      for (const tok of candTokens) {
        if (existTokens.has(tok)) intersection += 1;
      }
      const union = candTokens.size + existTokens.size - intersection;
      if (union > 0 && intersection / union >= 0.6) {
        return true;
      }
      const minSize = Math.min(candTokens.size, existTokens.size);
      if (minSize > 0 && intersection >= 2 && intersection / minSize >= 0.66) {
        return true;
      }
    }

    if (bigramDiceCoefficient(normCand, normExist) >= threshold) {
      return true;
    }
  }

  return false;
}

export function dedupeProjects<T extends { id: number; title: string; created_at: string }>(
  projects: T[]
): T[] {
  const sorted = [...projects].sort((a, b) => {
    const timeCmp = String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""));
    if (timeCmp !== 0) return timeCmp;
    return Number(b.id) - Number(a.id);
  });

  const kept: T[] = [];
  const keptTitles: string[] = [];
  for (const project of sorted) {
    if (isDuplicateBlueprintTitle(project.title, keptTitles)) {
      continue;
    }
    kept.push(project);
    keptTitles.push(project.title);
  }
  return kept;
}

export type JobSourceLabel = "JobThai" | "Blognone" | "JobsDB" | "Other";

export function sanitizeExternalUrl(rawUrl: string | null | undefined): string | null {
  const trimmed = (rawUrl ?? "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function normalizeJobSource(
  source: string | null | undefined,
  jobId?: string | null
): JobSourceLabel {
  const srcLower = (source ?? "").trim().toLowerCase();
  if (srcLower === "jobthai") return "JobThai";
  if (srcLower === "blognone") return "Blognone";
  if (srcLower === "jobsdb") return "JobsDB";

  const idLower = (jobId ?? "").trim().toLowerCase();
  if (idLower.startsWith("jobthai_")) return "JobThai";
  if (idLower.startsWith("blognone_")) return "Blognone";
  if (idLower.startsWith("jobsdb_")) return "JobsDB";
  return "Other";
}

export interface JobPostingItem {
  id: string;
  title: string;
  company: string;
  url: string | null;
  source: JobSourceLabel;
  location: string | null;
  salaryText: string | null;
  minSalary: number | null;
  maxSalary: number | null;
  currency: string | null;
  postedAt: string | null;
  experienceLevel: string | null;
  role: MarketRole;
  skills: string[];
}

export interface MatchedJobItem {
  id: string;
  title: string;
  company: string;
  url: string | null;
  source: JobSourceLabel;
  location: string | null;
  minSalary: number | null;
  maxSalary: number | null;
  currency: string | null;
  postedAt: string | null;
  role: MarketRole;
  matchedSkills: string[];
  missingSkills: string[];
  matchPercentage: number;
}

export interface JobFilterOptions {
  query?: string;
  role?: string;
  source?: string;
  skills?: readonly string[];
  salaryOnly?: boolean;
}

export function parseSkillsQueryParam(
  rawSkills: string | readonly string[] | null | undefined,
  rawSkill?: string | readonly string[] | null | undefined
): string[] {
  const rawTokens: string[] = [];
  const collect = (val: string | readonly string[] | null | undefined) => {
    if (!val) return;
    if (typeof val === "string") {
      for (const part of val.split(",")) {
        const trimmed = part.trim();
        if (trimmed) rawTokens.push(trimmed);
      }
    } else {
      for (const entry of val) {
        for (const part of String(entry ?? "").split(",")) {
          const trimmed = part.trim();
          if (trimmed) rawTokens.push(trimmed);
        }
      }
    }
  };

  collect(rawSkills);
  collect(rawSkill);

  const seen = new Set<string>();
  const result: string[] = [];
  for (const token of rawTokens) {
    const { canonical, lower } = canonicalizeSkill(token);
    if (!lower || seen.has(lower)) continue;
    seen.add(lower);
    result.push(canonical);
    if (result.length >= 15) break;
  }
  return result;
}

export function filterJobPostings(
  jobs: readonly JobPostingItem[],
  filters: JobFilterOptions
): JobPostingItem[] {
  const queryLower = (filters.query ?? "").trim().toLowerCase();
  const roleFilter = (filters.role ?? "").trim();
  const sourceFilterLower = (filters.source ?? "").trim().toLowerCase();
  const salaryOnly = Boolean(filters.salaryOnly);

  const requestedLowerSet = new Set<string>();
  if (filters.skills && filters.skills.length > 0) {
    for (const raw of filters.skills) {
      const { lower } = canonicalizeSkill(raw);
      if (lower) requestedLowerSet.add(lower);
    }
  }

  const matchedWithScore: Array<{ job: JobPostingItem; skillHits: number }> = [];

  for (const job of jobs) {
    if (roleFilter && roleFilter !== "All" && job.role !== roleFilter) {
      continue;
    }
    if (
      sourceFilterLower &&
      sourceFilterLower !== "all" &&
      job.source.toLowerCase() !== sourceFilterLower
    ) {
      continue;
    }
    if (salaryOnly) {
      const curr = (job.currency ?? "").trim().toUpperCase();
      const hasThb =
        curr === "THB" && ((job.minSalary ?? 0) > 0 || (job.maxSalary ?? 0) > 0);
      if (!hasThb) continue;
    }
    if (queryLower) {
      const haystackTitle = job.title.toLowerCase();
      const haystackCompany = job.company.toLowerCase();
      const haystackLocation = (job.location ?? "").toLowerCase();
      const haystackSkills = job.skills.some((s) => s.toLowerCase().includes(queryLower));
      if (
        !haystackTitle.includes(queryLower) &&
        !haystackCompany.includes(queryLower) &&
        !haystackLocation.includes(queryLower) &&
        !haystackSkills
      ) {
        continue;
      }
    }

    let skillHits = 0;
    if (requestedLowerSet.size > 0) {
      const seenJobLower = new Set<string>();
      for (const s of job.skills) {
        const { lower } = canonicalizeSkill(s);
        if (lower && !seenJobLower.has(lower)) {
          seenJobLower.add(lower);
          if (requestedLowerSet.has(lower)) {
            skillHits += 1;
          }
        }
      }
      if (skillHits === 0) continue;
    }

    matchedWithScore.push({ job, skillHits });
  }

  if (requestedLowerSet.size > 0) {
    matchedWithScore.sort((a, b) => {
      if (b.skillHits !== a.skillHits) return b.skillHits - a.skillHits;
      const dateCmp = String(b.job.postedAt ?? "").localeCompare(
        String(a.job.postedAt ?? "")
      );
      if (dateCmp !== 0) return dateCmp;
      return String(b.job.id).localeCompare(String(a.job.id));
    });
  }

  return matchedWithScore.map((item) => item.job);
}

export function rankMatchingJobs(
  jobs: readonly JobPostingItem[],
  userSkills: readonly string[],
  limit = 6
): MatchedJobItem[] {
  const userLowerSet = new Set<string>();
  for (const raw of userSkills) {
    const { lower } = canonicalizeSkill(raw);
    if (lower) userLowerSet.add(lower);
  }
  if (userLowerSet.size === 0 || limit <= 0) {
    return [];
  }

  const ranked: MatchedJobItem[] = [];
  for (const job of jobs) {
    if (!job.skills || job.skills.length === 0) continue;

    const seenSkills = new Set<string>();
    const matchedSkills: string[] = [];
    const missingSkills: string[] = [];

    for (const rawSkill of job.skills) {
      const { canonical, lower } = canonicalizeSkill(rawSkill);
      if (!lower || seenSkills.has(lower)) continue;
      seenSkills.add(lower);
      if (userLowerSet.has(lower)) {
        matchedSkills.push(canonical);
      } else {
        missingSkills.push(canonical);
      }
    }

    if (matchedSkills.length === 0 || seenSkills.size === 0) continue;

    const matchPercentage = Math.round(
      (matchedSkills.length / seenSkills.size) * 100
    );

    ranked.push({
      id: job.id,
      title: job.title,
      company: job.company,
      url: job.url,
      source: job.source,
      location: job.location,
      minSalary: job.minSalary,
      maxSalary: job.maxSalary,
      currency: job.currency,
      postedAt: job.postedAt,
      role: job.role,
      matchedSkills,
      missingSkills,
      matchPercentage,
    });
  }

  ranked.sort((a, b) => {
    if (b.matchPercentage !== a.matchPercentage) {
      return b.matchPercentage - a.matchPercentage;
    }
    if (b.matchedSkills.length !== a.matchedSkills.length) {
      return b.matchedSkills.length - a.matchedSkills.length;
    }
    const dateCmp = String(b.postedAt ?? "").localeCompare(String(a.postedAt ?? ""));
    if (dateCmp !== 0) return dateCmp;
    return String(b.id).localeCompare(String(a.id));
  });

  return ranked.slice(0, limit);
}
