import { beforeAll, afterAll, describe, expect, it } from "vitest";

const BASE = "http://localhost:3000";
let cookie = "";
let createdJobId: number | null = null;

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
});

afterAll(async () => {
  if (createdJobId) {
    await fetch(`${BASE}/api/jobs/${createdJobId}`, {
      method: "DELETE",
      headers: { Cookie: cookie },
    });
  }
});

describe("Jobs API", () => {
  it("happy path: creates and updates a job", async () => {
    const createRes = await fetch(`${BASE}/api/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        company: "Vitest Corp",
        role: "AI Engineer",
        location: "Munich",
      }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    createdJobId = created.job?.id ?? created.id;
    expect(createdJobId).toBeTruthy();

    const patchRes = await fetch(`${BASE}/api/jobs/${createdJobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ status: "applied" }),
    });
    expect(patchRes.status).toBe(200);
  });

  it("validation error: rejects invalid status with 400", async () => {
    const res = await fetch(`${BASE}/api/jobs/${createdJobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ status: "not-a-valid-status" }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("ownership check: blocks editing another user's job with 403", async () => {
    const res = await fetch(`${BASE}/api/jobs/1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ status: "applied" }),
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("FORBIDDEN");
  });
});