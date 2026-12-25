import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { createSessionToken, SESSION_COOKIE, verifyPassword } from "@/lib/auth";
import { apiError } from "@/lib/api-error";

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch (err) {
    console.error("Invalid JSON:", err);
    return apiError(400, "BAD_REQUEST", "Invalid JSON body");
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    console.error("Validation failed:", parsed.error);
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
      console.error("Invalid login attempt for email:", email);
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
    return response;
  } catch (err) {
    console.error(err);
    return apiError(500, "INTERNAL_ERROR", "Internal server error");
  }
}