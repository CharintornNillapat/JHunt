export function parseTechStack(raw: string): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item).trim()).filter(Boolean);
    }
  } catch {
    // fallback to comma separated
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function formatDate(dateStr: string): string {
  const trimmed = (dateStr ?? "").trim();
  if (!trimmed) return "Recent";
  try {
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
      ? `${trimmed.replace(" ", "T")}Z`
      : trimmed;
    const d = new Date(normalized);
    if (isNaN(d.getTime())) return trimmed;
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return trimmed;
  }
}

export type BlueprintCategory =
  | "BACKEND"
  | "FULLSTACK"
  | "DATA_AI"
  | "CLOUD_DEVOPS";

export function classifyBlueprintCategory(
  role: string | null | undefined
): BlueprintCategory {
  const lower = (role ?? "").trim().toLowerCase();
  if (!lower) return "BACKEND";

  if (
    lower.includes("devops") ||
    lower.includes("cloud") ||
    lower.includes("platform") ||
    lower.includes("sre") ||
    lower.includes("infra")
  ) {
    return "CLOUD_DEVOPS";
  }

  if (
    lower.includes("data") ||
    lower.includes("ai") ||
    lower.includes("ml") ||
    lower.includes("analyst") ||
    lower.includes("machine learning") ||
    lower.includes("vision")
  ) {
    return "DATA_AI";
  }

  if (
    lower.includes("full") ||
    lower.includes("front") ||
    lower.includes("web") ||
    lower.includes("ui") ||
    lower.includes("mobile") ||
    lower.includes("flutter")
  ) {
    return "FULLSTACK";
  }

  return "BACKEND";
}

export function stripBlueprintLeadMetadata(rawMarkdown: string): string {
  let md = (rawMarkdown ?? "")
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n+/, "")
    .replace(/^# .*(?:\r?\n+|$)/, "")
    .replace(/^\r?\n+/, "");

  const lines = md.split(/\r?\n/);
  let idx = 0;
  while (idx < lines.length && lines[idx].trimStart().startsWith(">")) {
    idx += 1;
  }

  if (idx > 0) {
    const leadBlock = lines.slice(0, idx).join("\n");
    if (
      leadBlock.includes("**Role:**") ||
      leadBlock.includes("**Domain:**") ||
      leadBlock.includes("**Difficulty:**") ||
      leadBlock.includes("**Stack:**") ||
      leadBlock.includes("**Provenance:**")
    ) {
      while (idx < lines.length && lines[idx].trim() === "") {
        idx += 1;
      }
      md = lines.slice(idx).join("\n");
    }
  }

  return md;
}
