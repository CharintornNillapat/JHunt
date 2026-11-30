import { createHash, timingSafeEqual } from "node:crypto";

export function getRevalidateSecret(
  env: Record<string, string | undefined> = process.env
): string | null {
  const trimmed = (env.REVALIDATE_TOKEN ?? "").trim();
  return trimmed ? trimmed : null;
}

export function isValidRevalidateToken(
  providedToken: string | null | undefined,
  expectedSecret: string
): boolean {
  if (
    typeof providedToken !== "string" ||
    providedToken.length === 0 ||
    expectedSecret.length === 0
  ) {
    return false;
  }
  const providedDigest = createHash("sha256").update(providedToken, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expectedSecret, "utf8").digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}
