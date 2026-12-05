# Student portal — `/student`

What a signed-in student sees. Anyone signed in may open it.

| Folder / file | What it does |
|---|---|
| `StudentWorkspacePage.tsx` | Loads the workspace (files, sandbox status) and shows the IDE |
| `ide/` | The code editor, file tree, terminal, Run button and their actions |
| `tests/` | `StudentTests` (list of tests open to me) and `TakeTest` (answer, run samples, submit) |
| `account/` | Profile and Settings pages |
| `hooks/` | Keyboard shortcuts and the "unsaved changes" warning |
| `services/` | Calls to the server: `/api/v1/tests`, `/execution`, `/activity` |
| `store/`, `config/` | IDE state and settings |

**Connections**
- Tests come from the **company portal** (published tests assigned to my email).
- Submitting a test → graded on the server → the score appears in company/admin *Test Results*.
- Runs, typing and submissions are sent to the **admin portal** (Live Monitor, heatmaps).
