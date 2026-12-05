# Shared server code

| Folder | What it does |
|---|---|
| `config/env.ts` | Reads and checks `.env` (incl. `ADMIN_EMAILS`, `COMPANY_EMAILS`, `APP_URL`) |
| `middleware/` | `auth` (who is calling), `staff` (role check), rate limits, errors, local-only |
| `routes/staff.routes.ts` | `GET /api/v1/staff/me` → `{ role, email }` |
| `services/` | Execution client, test store, grading, live hub, activity store |
| `types/`, `lib/` | Shared types and helpers |

Role rule: an email on `ADMIN_EMAILS` is admin; else on `COMPANY_EMAILS` is company; else a student.
