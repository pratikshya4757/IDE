# Admin portal — `/admin`

For the platform owner: every student, live monitor, candidates, heatmaps, all tests and results.

| Folder | What's inside | Read first |
|---|---|---|
| `web/` | The pages in the browser (React) | `web/README.md` |
| `server/` | The API those pages call (Express) | `server/README.md` |

**Where it is connected to the other portals**
- Website: `src/App.tsx` (which address opens which page) and `src/services.ts` (server calls).
- Server: `server/src/app.ts` (which URL goes to which portal, and the shared test store, grader and live hub).
- Code used by more than one portal is in `Shared/`.

In code, `@admin/...` means `Admin/web/...` (for example `@admin/layout/...`).
