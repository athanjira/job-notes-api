import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const BASE = "http://localhost:3000";
let cookie = "";
let createdNoteId: number | null = null;
let jobId: string;

if (!process.env.DATABASE_URL) {
  process.loadEnvFile(".env");
}
const db = new Pool({ connectionString: process.env.DATABASE_URL });

beforeAll(async () => {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "dana@example.com",
      password: "secret-password-1",
    }),
  });
  expect(res.status).toBe(200);
  const raw = res.headers.get("set-cookie");
  expect(raw).toBeTruthy();
  cookie = raw!.split(";")[0]; // "session=<jwt>"

  const jobRes = await fetch(`${BASE}/api/jobs`, {    
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        company: "Vitest Corp",
        role: "AI Engineer",
        location: "Munich",
      }),
  });
  expect(jobRes.status).toBe(201);
  jobId = (await jobRes.json()).id;
});

afterAll(async () => {
  if (jobId) {
    await db.query("DELETE FROM jobs WHERE id = $1", [jobId]);
  }
  await db.end();
});

describe("Notes API", () => {
  it("should create a new note", async () => {
    const res = await fetch(`${BASE}/api/jobs/${jobId}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ body: "Test note" }),
    });
    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created).toHaveProperty("id");
    createdNoteId = created.id;
    expect(created.body).toBe("Test note");
  });

  it("ownership check: blocks adding a note to another user's job with 403", async () => {
    const res = await fetch(`${BASE}/api/jobs/2/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ id: 2, body: "Test note" }),
    });
    expect(res.status).toBe(403);
  });
}); 