# Admin API — `/api/v1/admin`

Admin accounts only (`requireStaff(env, ['admin'])`).

| File | What it does |
|---|---|
| `admin.controller.ts` | Candidates (database submissions + tests taken), activity for heatmaps |
| `live.controller.ts` | Server-Sent Events stream of students working |
| `admin.routes.ts` | The route list |
