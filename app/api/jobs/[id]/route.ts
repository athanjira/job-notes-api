import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId) || jobId <= 0) {
    return NextResponse.json({ error: "Invalid job id" }, { status: 400 });
  }

  try {
    const jobResult = await pool.query(
      "SELECT id, user_id, company, role, status, location, created_at FROM jobs WHERE id = $1",
      [jobId],
    );
    if (jobResult.rows.length === 0) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }
    const { user_id, ...job } = jobResult.rows[0];
    if (Number(user_id) !== user.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const notesResult = await pool.query(
      "SELECT id, body, created_at FROM notes WHERE job_id = $1 ORDER BY created_at DESC",
      [jobId],
    );

    return NextResponse.json({ job, notes: notesResult.rows });
  } catch (err) {
    console.error("GET /api/jobs/[id] failed:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId) || jobId <= 0) {
    return NextResponse.json({ error: "Invalid job id" }, { status: 400 });
  }

  try {
    const existing = await pool.query(
      "SELECT user_id FROM jobs WHERE id = $1",
      [jobId],
    );

    if (existing.rows.length === 0) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    if (Number(existing.rows[0].user_id) !== user.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await pool.query("DELETE FROM jobs WHERE id = $1 AND user_id = $2", [
      jobId,
      user.userId,
    ]);

    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("DELETE /api/jobs/[id] failed:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}