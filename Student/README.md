# Student portal — `/student`

What a signed-in student uses: the coding workspace, taking tests, account.

| Folder | What's inside | Read first |
|---|---|---|
| `web/` | The pages in the browser (React) | `web/README.md` |
| `server/` | The API those pages call (Express) | `server/README.md` |

**Where it is connected to the other portals**
- Website: `src/App.tsx` (which address opens which page) and `src/services.ts` (server calls).
- Server: `server/src/app.ts` (which URL goes to which portal, and the shared test store, grader and live hub).
- Code used by more than one portal is in `Shared/`.

In code, `@student/...` means `Student/web/...` (for example `@student/layout/...`).
