import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

const CreateJobSchema = z.object({
  company: z.string().min(1),
  role: z.string().min(1),
  location: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = CreateJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 },
    );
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
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}