# Student API

Any signed-in user. Mounted in `server/src/app.ts`.

| File | Routes |
|---|---|
| `execution.*` | `POST /api/v1/execution/run` — run code in the Docker sandbox |
| `studentTests.*` | `/api/v1/tests` — list, start, autosave, run samples, submit (copies the test's owner onto the attempt) |
| `activity.routes.ts` | `/api/v1/activity` — "what I'm working on", for the Live Monitor |
| `submission.*` | `/api/v1/submissions` — older editor submissions |
