import { apiError } from "@/lib/api-error";
import { getSessionUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import z from "zod";

const createNoteSchema = z.object({
    body: z.string().min(1).max(2000)
});

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
    const { id } = await context.params;
    const jobId = Number(id);

    if (!Number.isInteger(jobId) || jobId <= 0) {
        return apiError(400, "BAD_REQUEST", "Invalid job id");
    }

    const user = await getSessionUser(request);
    if (!user) {
        return apiError(401, "UNAUTHORIZED", "Authentication required");
    }

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return apiError(400, "BAD_REQUEST", "Invalid JSON");
    }

    const parsed = createNoteSchema.safeParse(body);
    if (!parsed.success) {
        return apiError(400, "VALIDATION_ERROR", "Validation failed", z.flattenError(parsed.error));
    }

    try {
        const result = await pool.query(
            "SELECT user_id FROM jobs WHERE id = $1",
            [id],
        );
        if (result.rowCount === 0) {
            return apiError(404, "NOT_FOUND", "Job not found");
        }
        if (Number(result.rows[0].user_id) !== Number(user.userId)) {
            return apiError(403, "FORBIDDEN", "You do not have permission to add a note to this job");
        }

        const insertResult = await pool.query(
            "INSERT INTO notes (job_id, body) VALUES ($1, $2) RETURNING id, job_id, body, created_at",
            [id, parsed.data.body]
        );
        return NextResponse.json(insertResult.rows[0], { status: 201 });
    } catch (err) {
        console.error("POST /api/notes failed:", err);
        return apiError(500, "INTERNAL_ERROR", "Internal server error");
    }
}