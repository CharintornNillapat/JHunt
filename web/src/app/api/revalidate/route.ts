import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { clearSkillGapCache } from "@/lib/turso";
import { clearSkillGapResponseCache } from "@/app/api/skill-gap/route";
import {
  getRevalidateSecret,
  isValidRevalidateToken,
} from "@/lib/revalidate-auth";

export async function POST(request: NextRequest) {
  const secret = getRevalidateSecret();
  if (!secret) {
    return NextResponse.json(
      { message: "Server misconfiguration" },
      { status: 500 }
    );
  }

  const token = request.headers.get("x-revalidate-token");
  if (!isValidRevalidateToken(token, secret)) {
    return NextResponse.json(
      { message: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    clearSkillGapCache();
    clearSkillGapResponseCache();
    revalidatePath("/");
    revalidatePath("/jobs");
    revalidatePath("/analytics");

    return NextResponse.json({
      revalidated: true,
      paths: ["/", "/jobs", "/analytics"],
      now: Date.now(),
    });
  } catch (err: unknown) {
    const errName = err instanceof Error ? err.name : "UnknownError";
    console.error(`[Revalidate] Failed to revalidate paths (${errName}).`);
    return NextResponse.json(
      { message: "Failed to revalidate paths" },
      { status: 500 }
    );
  }
}
