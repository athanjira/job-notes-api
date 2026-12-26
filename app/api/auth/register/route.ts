import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { apiError } from "@/lib/api-error";
import { logRequest } from "@/lib/logger";

const path = "/api/auth/register";
const registerSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
});

export async function POST(request: NextRequest) {
  const method = "POST";
  const start = Date.now();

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

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    logRequest({
      method,
      path,
      status: 400,
      durationMs: Date.now() - start,
      errorCode: "VALIDATION_ERROR",
    });
    return apiError(400, "VALIDATION_ERROR", "Invalid email or password (min 8 chars)");
  }

  const { email, password } = parsed.data;
  const passwordHash = hashPassword(password);

  try {
    const result = await pool.query(
      "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, created_at",
      [email.toLowerCase(), passwordHash],
    );
    logRequest({
      method,
      path,
      status: 201,
      durationMs: Date.now() - start,
      errorCode: undefined,
    });
    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (err: any) {
    if (err.code === "23505") {
      logRequest({
        method,
        path,
        status: 409,
        durationMs: Date.now() - start,
        errorCode: "CONFLICT",
      });
      return apiError(409, "CONFLICT", "Email already registered");
    }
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
