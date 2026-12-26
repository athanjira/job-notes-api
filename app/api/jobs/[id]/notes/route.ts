import { apiError } from "@/lib/api-error";
import { getSessionUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { logRequest } from "@/lib/logger";
import { NextRequest, NextResponse } from "next/server";
import z from "zod";

const path = "/api/jobs/[id]/notes";
const createNoteSchema = z.object({
    body: z.string().min(1).max(2000)
});

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
    const method = "POST";
    const start = Date.now();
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
        return apiError(400, "BAD_REQUEST", "Invalid JSON");
    }

    const parsed = createNoteSchema.safeParse(body);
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
        const result = await pool.query(
            "SELECT user_id FROM jobs WHERE id = $1",
            [id],
        );
        if (result.rowCount === 0) {
            logRequest({
                method,
                path,
                status: 404,
                durationMs: Date.now() - start,
                errorCode: "NOT_FOUND",
            });
            return apiError(404, "NOT_FOUND", "Job not found");
        }
        if (Number(result.rows[0].user_id) !== Number(user.userId)) {
            logRequest({
                method,
                path,
                status: 403,
                durationMs: Date.now() - start,
                errorCode: "FORBIDDEN",
            });
            return apiError(403, "FORBIDDEN", "You do not have permission to add a note to this job");
        }

        const insertResult = await pool.query(
            "INSERT INTO notes (job_id, body) VALUES ($1, $2) RETURNING id, job_id, body, created_at",
            [id, parsed.data.body]
        );
        logRequest({
            method,
            path,
            status: 201,
            durationMs: Date.now() - start,
            errorCode: undefined,
        });
        return NextResponse.json(insertResult.rows[0], { status: 201 });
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
