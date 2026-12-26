import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { createSessionToken, SESSION_COOKIE, verifyPassword } from "@/lib/auth";
import { apiError } from "@/lib/api-error";
import { logRequest } from "@/lib/logger";

const path = "/api/auth/login";
const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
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

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    logRequest({
      method,
      path,
      status: 400,
      durationMs: Date.now() - start,
      errorCode: "VALIDATION_ERROR",
    });
    return apiError(400, "VALIDATION_ERROR", "Email and password are required");
  }

  const { email, password } = parsed.data;

  try {
    const result = await pool.query(
      "SELECT id, email, password_hash FROM users WHERE email = $1",
      [email.toLowerCase()],
    );
    const user = result.rows[0];

    if (!user || !user.password_hash || !verifyPassword(password, user.password_hash)) {
      logRequest({
        method,
        path,
        status: 401,
        durationMs: Date.now() - start,
        errorCode: "UNAUTHORIZED",
      });
      return apiError(401, "UNAUTHORIZED", "Invalid email or password");
    }

    const token = await createSessionToken({
      userId: Number(user.id),
      email: user.email,
    });

    const response = NextResponse.json({ id: user.id, email: user.email });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    logRequest({
      method,
      path,
      status: 200,
      durationMs: Date.now() - start,
      errorCode: undefined,
    });
    return response;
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