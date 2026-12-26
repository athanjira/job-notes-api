import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { logRequest } from "@/lib/logger";

const path = "/api/auth/logout";

export async function POST() {
  const method = "POST";
  const start = Date.now();

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  logRequest({
    method,
    path,
    status: 200,
    durationMs: Date.now() - start,
    errorCode: undefined,
  });
  return response;
}
