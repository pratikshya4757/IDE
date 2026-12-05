# Shared — used by two or more portals

| Folder | What it does |
|---|---|
| `auth/` | Login page, `RequireSession` (must be signed in), `StaffGate` (must be company/admin) |
| `services/` | HTTP client, auth (Supabase), staff "who am I" (`/api/v1/staff/me`) |
| `store/` | Auth, staff role, UI theme |
| `ui/`, `components/` | Buttons, dialogs, other building blocks |
| `tests/` | `portalPath` — is this page under `/admin` or `/company`? |
| `types/`, `lib/`, `config/`, `telemetry/` | Shared types and helpers |

The portals are connected in two places: `src/App.tsx` (which address shows which page)
and `src/services.ts` (one instance of every service, given to all portals).
