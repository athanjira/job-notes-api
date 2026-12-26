import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { apiError } from "@/lib/api-error";
import { logRequest } from "@/lib/logger";
import { z } from "zod";

const path = "/api/jobs/[id]";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const method = "GET";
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

  const { id } = await context.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId) || jobId <= 0) {
    logRequest({
      method,
      path,
      status: 400,
      durationMs: Date.now() - start,
      errorCode: "BAD_REQUEST",
    });
    return apiError(400, "BAD_REQUEST", "Invalid job id");
  }

  try {
    const jobResult = await pool.query(
      "SELECT id, user_id, company, role, status, location, created_at FROM jobs WHERE id = $1",
      [jobId],
    );
    if (jobResult.rows.length === 0) {
      logRequest({
        method,
        path,
        status: 404,
        durationMs: Date.now() - start,
        errorCode: "NOT_FOUND",
      });
      return apiError(404, "NOT_FOUND", "Job not found");
    }
    const { user_id, ...job } = jobResult.rows[0];
    if (Number(user_id) !== user.userId) {
      logRequest({
        method,
        path,
        status: 403,
        durationMs: Date.now() - start,
        errorCode: "FORBIDDEN",
      });
      return apiError(403, "FORBIDDEN", "Forbidden");
    }

    const notesResult = await pool.query(
      "SELECT id, body, created_at FROM notes WHERE job_id = $1 ORDER BY created_at DESC",
      [jobId],
    );

    logRequest({
      method,
      path,
      status: 200,
      durationMs: Date.now() - start,
      errorCode: undefined,
    });
    return NextResponse.json({ job, notes: notesResult.rows });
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

const UpdateJobSchema = z
  .object({
    company: z.string().min(1).optional(),
    role: z.string().min(1).optional(),
    status: z.enum(["saved", "applied", "interview", "offer", "rejected"]).optional(),
    location: z.string().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const method = "PATCH";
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

  const { id } = await context.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId) || jobId <= 0) {
    logRequest({
      method,
      path,
      status: 400,
      durationMs: Date.now() - start,
      errorCode: "BAD_REQUEST",
    });
    return apiError(400, "BAD_REQUEST", "Invalid job id");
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
    return apiError(400, "BAD_REQUEST", "Invalid JSON body");
  }

  const parsed = UpdateJobSchema.safeParse(body);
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

  try {
    const existing = await pool.query(
      "SELECT user_id FROM jobs WHERE id = $1",
      [jobId],
    );
    if (existing.rows.length === 0) {
      logRequest({
        method,
        path,
        status: 404,
        durationMs: Date.now() - start,
        errorCode: "NOT_FOUND",
      });
      return apiError(404, "NOT_FOUND", "Job not found");
    }
    if (Number(existing.rows[0].user_id) !== user.userId) {
      logRequest({
        method,
        path,
        status: 403,
        durationMs: Date.now() - start,
        errorCode: "FORBIDDEN",
      });
      return apiError(403, "FORBIDDEN", "You do not own this job");
    }

    const { company, role, status, location } = parsed.data;
    const updated = await pool.query(
      `UPDATE jobs
       SET company  = COALESCE($1, company),
           role     = COALESCE($2, role),
           status   = COALESCE($3, status),
           location = CASE WHEN $4::boolean THEN $5 ELSE location END
       WHERE id = $6 AND user_id = $7
       RETURNING id, company, role, status, location, created_at`,
      [
        company ?? null,
        role ?? null,
        status ?? null,
        location !== undefined,
        location ?? null,
        jobId,
        user.userId,
      ],
    );

    logRequest({
      method,
      path,
      status: 200,
      durationMs: Date.now() - start,
      errorCode: undefined,
    });
    return NextResponse.json({ job: updated.rows[0] });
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

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const method = "DELETE";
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

  const { id } = await context.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId) || jobId <= 0) {
    logRequest({
      method,
      path,
      status: 400,
      durationMs: Date.now() - start,
      errorCode: "BAD_REQUEST",
    });
    return apiError(400, "BAD_REQUEST", "Invalid job id");
  }

  try {
    const existing = await pool.query(
      "SELECT user_id FROM jobs WHERE id = $1",
      [jobId],
    );

    if (existing.rows.length === 0) {
      logRequest({
        method,
        path,
        status: 404,
        durationMs: Date.now() - start,
        errorCode: "NOT_FOUND",
      });
      return apiError(404, "NOT_FOUND", "Job not found");
    }

    if (Number(existing.rows[0].user_id) !== user.userId) {
      logRequest({
        method,
        path,
        status: 403,
        durationMs: Date.now() - start,
        errorCode: "FORBIDDEN",
      });
      return apiError(403, "FORBIDDEN", "You do not own this job");
    }

    await pool.query("DELETE FROM jobs WHERE id = $1 AND user_id = $2", [
      jobId,
      user.userId,
    ]);

    logRequest({
      method,
      path,
      status: 200,
      durationMs: Date.now() - start,
      errorCode: undefined,
    });
    return NextResponse.json({ deleted: true });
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
