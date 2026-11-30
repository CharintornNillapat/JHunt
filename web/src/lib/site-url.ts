function parseHttpOrigin(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getSiteUrl(
  env: Record<string, string | undefined> = process.env
): string | null {
  const explicit = (env.NEXT_PUBLIC_APP_URL ?? "").trim();
  if (explicit) {
    const origin = parseHttpOrigin(explicit);
    if (!origin) {
      console.warn("[site-url] NEXT_PUBLIC_APP_URL is invalid; ignoring site URL.");
      return null;
    }
    return origin;
  }

  const vercelHost = (env.VERCEL_PROJECT_PRODUCTION_URL ?? "").trim();
  if (vercelHost) {
    return parseHttpOrigin(`https://${vercelHost}`);
  }

  return null;
}
