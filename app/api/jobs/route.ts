import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { z } from "zod";

export async function GET(request: NextRequest) {
  const status = request.nextUrl.searchParams.get("status");

  if (!status) {
    return NextResponse.json({ error: "status is required" }, { status: 400 });
  }

  try {
    const result = await pool.query(
      "SELECT id, company, role, status FROM jobs WHERE status = $1",
      [status],
    );
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  } 
}

const createJobSchema = z.object({
  userId: z.number().int().positive(),
  company: z.string().trim().min(1),
  role: z.string().trim().min(1),
  location: z.string().trim().min(1).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const parsed = createJobSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Bad Request' }, { status: 400 });
    }
    const { userId, company, role, location } = parsed.data;

    try {
      const result = await pool.query(
        `INSERT INTO jobs (user_id, company, role, location) VALUES ($1, $2, $3, $4) RETURNING id, user_id, company, role, status, location, created_at`,
        [userId, company, role, location]
      );
      return NextResponse.json(result.rows[0], { status: 201 });
    } catch (err: any) {
      console.error(err);
      if (err.code === "23503") {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      } else {
        return NextResponse.json({ error: 'internal server error' }, { status: 500 });
      }
    }
  } catch (err: any) {
    console.error(err);
    return NextResponse.json({ error: 'Bad Request' }, { status: 400 });
  }
}