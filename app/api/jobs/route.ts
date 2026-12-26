import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { apiError } from "@/lib/api-error";
import { checkRateLimit } from "@/lib/rate-limit";
import { logRequest } from "@/lib/logger";

const path = "/api/jobs";
const CreateJobSchema = z.object({
  company: z.string().min(1),
  role: z.string().min(1),
  location: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const method = "GET";
  const start = Date.now();
  
  const user = await getSessionUser(request);
  if (!user) {
    logRequest({
      method,
      path,
      status:401,
      durationMs: Date.now() - start,
      errorCode: "UNAUTHORIZED",
    });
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

    logRequest({
      method,
      path,
      status: 200,
      durationMs: Date.now() - start,
      errorCode: undefined,
    });
    return NextResponse.json({ jobs: result.rows });
  } catch (err) {
    logRequest({
      method,
      path,
      status: 500,
      durationMs: Date.now() - start,
      errorCode: "INTERNAL_ERROR",
      errorMessage: err instanceof Error ? err.message : String(err)
    });
    return apiError(500, "INTERNAL_ERROR", "Internal server error");
  }
}

export async function POST(request: NextRequest) {
  const method = "POST";
  const start = Date.now();

  const user = await getSessionUser(request);
  if (!user) {
    logRequest({
      method,
      path,
      status: 401,
      durationMs: Date.now() - start,
      errorCode: "UNAUTHORIZED",
    });
    return apiError(401, "UNAUTHORIZED", "Authentication required");
  }

  const limit = checkRateLimit(`create-job:${user.userId}`, 3, 30_000);
  if (!limit.allowed) {
    logRequest({
      method,
      path,
      status: 429,
      durationMs: Date.now() - start,
      errorCode: "RATE_LIMITED",
    });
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
    logRequest({
      method,
      path,
      status: 400,
      durationMs: Date.now() - start,
      errorCode: "BAD_REQUEST",
    });
    return apiError(400, "BAD_REQUEST", "Invalid JSON");
  }

  const parsed = CreateJobSchema.safeParse(body);
  if (!parsed.success) {
    logRequest({
      method,
      path,
      status: 400,
      durationMs: Date.now() - start,
      errorCode: "VALIDATION_ERROR",
    });
    return apiError(400, "VALIDATION_ERROR", "Validation failed", z.flattenError(parsed.error));
  }

  const { company, role, location } = parsed.data;

  try {
    const result = await pool.query(
      "INSERT INTO jobs (user_id, company, role, location) VALUES ($1, $2, $3, $4) RETURNING id, user_id, company, role, status, location, created_at",
      [user.userId, company, role, location ?? null],
    );

    logRequest({
      method,
      path,
      status: 201,
      durationMs: Date.now() - start,
      errorCode: undefined,
    });
    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (err) {
    logRequest({
      method,
      path,
      status: 500,
      durationMs: Date.now() - start,
      errorCode: "INTERNAL_ERROR",
      errorMessage: err instanceof Error ? err.message : String(err)
    });
    return apiError(500, "INTERNAL_ERROR", "Internal server error");
  }
}