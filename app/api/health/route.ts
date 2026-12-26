import { apiError } from "@/lib/api-error";
import { pool } from "@/lib/db";
import { logRequest } from "@/lib/logger";
import { NextRequest, NextResponse } from "next/server";

const path = "/api/health";

export async function GET(request: NextRequest) {
    const method = "GET";
    const start = Date.now();

    try {
        const result = await pool.query(
            "SELECT 1",
        );
        logRequest({
            method,
            path,
            status: 200,
            durationMs: Date.now() - start,
            errorCode: undefined,
        });
        return NextResponse.json({ status: "ok", db: "up" });
    } catch (err) {
        logRequest({
            method,
            path,
            status: 503,
            durationMs: Date.now() - start,
            errorCode: "SERVICE_UNAVAILABLE",
            errorMessage: err instanceof Error ? err.message : String(err)
        });
        return apiError(503, "SERVICE_UNAVAILABLE", "Service unavailable", { db: "down" });
    }
}