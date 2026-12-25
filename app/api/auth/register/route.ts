import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { apiError } from "@/lib/api-error";

const registerSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch (err) {
    console.error("Invalid JSON:", err);
    return apiError(400, "BAD_REQUEST", "Invalid JSON body");
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    console.error("Validation failed:", parsed.error);
    return apiError(400, "VALIDATION_ERROR", "Invalid email or password (min 8 chars)");
  }

  const { email, password } = parsed.data;
  const passwordHash = hashPassword(password);

  try {
    const result = await pool.query(
      "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, created_at",
      [email.toLowerCase(), passwordHash],
    );
    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (err: any) {
    if (err.code === "23505") {
      console.error("Email already registered:", err);
      return apiError(409, "CONFLICT", "Email already registered");
    }
    console.error("Database error:", err);
    return apiError(500, "INTERNAL_ERROR", "Internal server error");
  }
}