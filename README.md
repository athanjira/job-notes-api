# Job Notes API

A production-deployed TypeScript REST API built with Next.js Route Handlers and PostgreSQL, featuring JWT cookie authentication, row-level ownership checks, Zod validation, rate limiting, structured JSON logging, GitHub Actions CI, and live deployment on Vercel + Neon Postgres.

**Live health check:** https://job-notes-api.vercel.app/api/health

## Architecture & Data Model

```mermaid
erDiagram
  users ||--o{ jobs : owns
  jobs ||--o{ notes : has
  users {
    bigint id PK
    text email UK
    text password_hash
    timestamptz created_at
  }
  jobs {
    bigint id PK
    bigint user_id FK
    text company
    text role
    text location
    text status
    timestamptz created_at
  }
  notes {
    bigint id PK
    bigint job_id FK
    text body
    timestamptz created_at
  }
```

## Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | No | Checks Postgres connectivity (`SELECT 1`) |
| `POST` | `/api/auth/register` | No | Registers a user (salted password hash) |
| `POST` | `/api/auth/login` | No | Verifies credentials and sets `HttpOnly` JWT cookie |
| `POST` | `/api/auth/logout` | No | Clears the session cookie |
| `GET` | `/api/jobs` | Yes | Lists jobs belonging to the logged-in user |
| `POST` | `/api/jobs` | Yes | Creates a job (rate-limited, Zod-validated) |
| `GET` | `/api/jobs/[id]` | Yes | Gets one job (ownership-checked) |
| `PATCH` | `/api/jobs/[id]` | Yes | Updates a job (ownership-checked, Zod-validated) |
| `DELETE` | `/api/jobs/[id]` | Yes | Deletes a job (ownership-checked) |
| `POST` | `/api/jobs/[id]/notes` | Yes | Adds a note to a job (ownership-checked) |

## Status Codes & Error Shape

All errors return `{ "error": { "code": "...", "message": "...", "details": ... } }`:

| Code | Meaning |
| --- | --- |
| `200` / `201` | Success / Created |
| `400` | Invalid JSON, invalid `:id`, or Zod validation error |
| `401` | Missing, expired, or invalid session cookie |
| `403` | Authenticated, but resource belongs to another user |
| `404` | Resource not found |
| `429` | Rate limit exceeded (`Retry-After` header included) |
| `500` / `503` | Unexpected server error / database unreachable |

## Run Locally

1. Copy `.env.example` to `.env` and fill in values (`AUTH_SECRET` must be 16+ characters).
2. Start Postgres via Docker Compose:
   ```bash
   docker compose up -d
   ```
3. Run the SQL files in `sql/` (`000_init.sql`, `001_add_location_to_jobs.sql`, `002_add_password_hash.sql`) against your local DB.
4. Install dependencies and start the server:
   ```bash
   npm ci
   npm run dev
   ```

## Tests & CI

- Typecheck: `npm run typecheck`
- Build: `npm run build`
- API integration tests (Vitest): `npm test`
- GitHub Actions (`.github/workflows/ci.yml`) spins up a fresh `postgres:17` container on every push and runs typecheck, build, migrations, and all API tests.
