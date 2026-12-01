# Assessment IDE

A desktop-style coding IDE (Monaco, React, TypeScript, Vite) with a backend code
execution engine.

- **Phase 1:** editor, tabs, languages, themes, panels. No autocomplete.
- **Phase 2:** code execution. Run → Node/Express → Python/FastAPI → sandbox → Output panel.

Not included: autocomplete, AI, admin sign-in, assessments, test-case scoring, proctoring.

## Repository layout

```text
./                   React IDE (Vite)          — the only thing the browser loads
server/              Node/Express + TypeScript — application/API layer (public API)
execution-service/   Python/FastAPI            — compute layer (internal only)
execution/docker/    sandbox images: python, node, gcc (C/C++), java
```

## Execution architecture (Phase 2)

```text
Monaco ─► ideActions.runActiveFile ─► services.execution (HTTP adapter)
      ─► POST /api/v1/execution/run            (Vite proxies /api → Express in dev)
Express: helmet ─► request id ─► local-only check ─► sign-in check ─► rate limit + concurrency cap
      ─► zod validation ─► ExecutionService (executionId, audit log)
      ─► executionClient ── X-Internal-Token ──► FastAPI (127.0.0.1 only)
FastAPI: ExecutionManager ─► LanguageRunner (C/C++/Java/Python/JS strategy)
      ─► per-execution temp workspace ─► Sandbox.compile? ─► Sandbox.run
      ─► ProcessManager (spawn argv, stdin, capped output, deadline, tree kill)
      ─► ExecutionResult ─► Express ─► React Output panel
```

The browser never learns the FastAPI URL. Only `server/src/services/execution/executionClient.ts` knows it.

### Sandbox modes (`EXEC_SANDBOX`)

| Mode | Isolation | When |
|---|---|---|
| `docker` (default) | Separate container per phase: `--network none`, read-only rootfs, only this execution's workspace mounted (read-only while running), non-root uid 10001, `--cap-drop ALL`, `no-new-privileges`, memory/swap/CPU/PID limits, `fsize`/`nofile`/`core` ulimits, `--log-driver none`, no host env | Anything beyond local development |
| `unsafe-local` | **None for filesystem or network.** Host processes with a scrubbed environment, temp workspace, timeout, output cap, RSS watchdog and process-tree kill | Only with `EXEC_ENVIRONMENT=development`. The IDE shows **"Unsandboxed (dev)"** |

There is no automatic fallback. If Docker (or a language's image) is unavailable, requests
fail with `503 LANGUAGE_UNAVAILABLE`.

**Per-language routing.** `EXEC_DOCKER_LANGUAGES=c,cpp,java` makes those languages *always*
run in Docker, even when `EXEC_SANDBOX=unsafe-local`. This is the local development default,
so compiled languages never touch the host. The IDE status bar shows the sandbox for the
active file's language, and hovering it lists every language.

### Enabling Docker for C, C++ and Java

1. Install Docker Desktop (Windows: WSL 2 backend) and start it. `docker version` must show a Server section.
2. Build the images once:
   ```powershell
   execution/docker/build.ps1
   ```
   On Linux/macOS, run `execution/docker/build.sh` instead.
3. Restart the execution service. Nothing else changes: C, C++ and Java are already routed to Docker.
4. Verify:
   ```bash
   cd execution-service && .venv/Scripts/python -m pytest tests/test_docker_sandbox.py -v
   ```
   Until these real-Docker tests pass, treat the sandbox as unverified.

If it doesn't work, the execution service log names the cause: `sandbox.docker_not_installed`,
`sandbox.docker_daemon_unreachable` or `sandbox.image_missing`. Users only see a generic message.

### Sign-in and local use

Students sign in with an email link (Supabase); the admin pages need no sign-in. Because the API
returns candidate data, it answers only requests made from the computer it runs on
(`server/src/middleware/localOnly.ts`). Do not remove that check without protecting the admin API.

- **Frontend** (`.env`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- **Server** (`server/.env`): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_ALLOWED_PROVIDERS=email`,
  `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`.
- Sign-in links are emailed by the server over your own SMTP account (Nodemailer), not by Supabase's
  built-in mailer (limited to a few emails per hour). `POST /api/v1/auth/magic-link` asks Supabase to
  create the link (`auth.admin.generateLink`, which sends nothing) and mails it over SMTP; Supabase
  still issues and verifies the session. With Gmail use `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`,
  your address as `SMTP_USER` and `MAIL_FROM`, and an App Password as `SMTP_PASS` (Gmail sends up to
  about 500 emails a day). Each address can request one link per minute. Add the app's URL (e.g.
  `http://localhost:5173`) to Supabase → Authentication → URL Configuration → Redirect URLs.
- Editing activity is recorded and sent with each submission, for the admin heatmaps
  (`src/telemetry/`, stored in `server/data/activity/`). Candidates are told on the sign-in page.

### Running everything

Prerequisites: Node 20+, Python 3.12+. For the isolated sandbox you also need Docker, with the images
built via `execution/docker/build.sh` (or `build.ps1`). In `docker` mode no compilers are needed on the
host. In `unsafe-local` mode, only toolchains on the host PATH work (`python3`, `node`, `gcc`, `g++`,
`javac` + `java`).

```bash
# 1. execution service (FastAPI) — copy .env.example to .env and set EXEC_INTERNAL_TOKEN
cd execution-service
python -m venv .venv && .venv/Scripts/pip install -r requirements.txt   # (bin/pip on Linux/macOS)
.venv/Scripts/python -m uvicorn app.main:app --env-file .env --host 127.0.0.1 --port 8000
```

```bash
# 2. API server (Express) — copy .env.example to .env; EXECUTION_SERVICE_TOKEN = EXEC_INTERNAL_TOKEN
cd server && npm install && npm run dev        # http://127.0.0.1:4000
```

```bash
# 3. IDE
npm install && npm run dev                     # http://localhost:5173
```

### Tests

```bash
cd execution-service && .venv/Scripts/python -m pytest   # Docker tests skip without Docker + images
```

```bash
cd server && npm test
```

## Frontend (Phase 1)

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build
npm run lint
```

## Architecture

```text
components ──► actions ──► services (interfaces) ──► adapters
    │             │                                  (local / placeholder now,
    │             └──► editorBridge ──► Monaco        HTTP → Express later)
    └──► stores (Zustand)
```

- **`MonacoEditor.tsx` is presentational.** It imports nothing from `services/`, `store/`
  or `actions/`. Behaviour is attached by `EditorArea.tsx` through props and `onMount`.
- **Monaco models own file content.** The store holds only metadata (files, tabs,
  active file, dirty flags), so typing never goes through React state. Dirty tracking
  uses Monaco's alternative version id, so undoing back to the saved state marks the
  file clean again.
- **One Monaco instance.** Tabs swap models inside the same editor (`path` prop). Undo
  history and view state are kept per file. Toggling panels or closing every tab never
  remounts the editor.
- **`editorBridge`** is the only module that talks to the live editor: it reads content,
  marks files saved, reveals positions and forwards diagnostics.
- **`services/index.ts`** is the composition root. To connect Express, swap the adapters
  there for HTTP ones built on `services/api/httpClient.ts`; `services/contracts.ts`
  holds the DTOs.
- The browser never calls Python/FastAPI. Express owns persistence and
  forwards execution and analysis to FastAPI.

## Autocomplete is disabled

- There are no `registerCompletionItemProvider` or `registerInlineCompletionsProvider`
  calls anywhere.
- `editor/editorOptions.ts` turns off quick suggestions, trigger characters,
  word-based suggestions, snippets, inline suggestions, parameter hints and inlay hints.
- `editor/monacoSetup.ts` disables the built-in JavaScript language service's completion
  items, signature help, code actions and inlay hints. It keeps syntax diagnostics,
  which feed the Problems panel. It also unbinds Ctrl+Space and similar trigger
  shortcuts.

## Layout

```text
src/
  actions/          ideActions (save/run/submit), workspaceActions (files, languages, bootstrap)
  components/
    editor/         MonacoEditor (wrapper), EditorArea (wiring), EditorTabs
    layout/         IdeShell, TopBar, ActivityBar, SidePanel, BottomPanel, StatusBar, LanguagePicker
    sidebar/        SourceControlView, RunDebugView
    panels/         TerminalView, ProblemsView, OutputView
    common/ ui/     shared pieces + shadcn/ui primitives
  config/           languages.ts (language registry), shortcuts.ts
  editor/           monacoSetup, editorOptions, themes, editorBridge
  services/         contracts, api/httpClient, execution, submission, storage
  store/            ui, workspace, editorStatus, diagnostics, output, run
```

## Keyboard

| Action            | Shortcut        |
| ----------------- | --------------- |
| Save              | Ctrl/⌘+S        |
| Run               | Ctrl/⌘+Enter    |
| Toggle side panel | Ctrl/⌘+B        |
| Toggle panel      | Ctrl/⌘+J        |
| Toggle theme      | Ctrl/⌘+Alt+T    |
| Find / Replace    | Ctrl/⌘+F / Ctrl+H (Monaco) |

## Notes

- Monaco is bundled locally, not loaded from a CDN, and split into lazy chunks.
- shadcn/ui components live in `src/components/ui`. They were written by hand from the
  shadcn sources because the registry was unreachable during setup. `components.json`
  is in place, so `npx shadcn add <component>` works when the registry is reachable.
