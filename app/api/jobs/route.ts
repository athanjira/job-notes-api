import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { apiError } from "@/lib/api-error";
import { checkRateLimit } from "@/lib/rate-limit";

const CreateJobSchema = z.object({
  company: z.string().min(1),
  role: z.string().min(1),
  location: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) {
    console.error("Unauthorized access attempt");
    return apiError(401, "UNAUTHORIZED", "Authentication required");
  }

  const status = request.nextUrl.searchParams.get("status");

  try {
    const result = status
      ? await pool.query(
          "SELECT id, company, role, status, location, created_at FROM jobs WHERE user_id = $1 AND status = $2 ORDER BY created_at DESC",
          [user.userId, status],
        )
      : await pool.query(
          "SELECT id, company, role, status, location, created_at FROM jobs WHERE user_id = $1 ORDER BY created_at DESC",
          [user.userId],
        );

    return NextResponse.json({ jobs: result.rows });
  } catch (err) {
    console.error("GET /api/jobs failed:", err);
    return apiError(500, "INTERNAL_ERROR", "Internal server error");
  }
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) {
    console.error("Unauthorized access attempt");
    return apiError(401, "UNAUTHORIZED", "Authentication required");
  }

  const limit = checkRateLimit(`create-job:${user.userId}`, 3, 30_000);
  if (!limit.allowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      "Too many requests. Please try again later.",
      undefined,
      { "Retry-After": String(limit.retryAfterSeconds) },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    console.error("Invalid JSON body");
    return apiError(400, "BAD_REQUEST", "Invalid JSON");
  }

  const parsed = CreateJobSchema.safeParse(body);
  if (!parsed.success) {
    console.error("Validation failed:", parsed.error);
    return apiError(400, "VALIDATION_ERROR", "Validation failed", z.flattenError(parsed.error));
  }

  const { company, role, location } = parsed.data;

  try {
    const result = await pool.query(
      "INSERT INTO jobs (user_id, company, role, location) VALUES ($1, $2, $3, $4) RETURNING id, user_id, company, role, status, location, created_at",
      [user.userId, company, role, location ?? null],
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (err) {
    console.error("POST /api/jobs failed:", err);
    return apiError(500, "INTERNAL_ERROR", "Internal server error");
  }
}