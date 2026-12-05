# Assessment IDE: Project Documentation

_Last updated: 1 December 2026. Describes the working tree at commit `07bf7fc` plus uncommitted changes._

## Contents

1. [Overview](#1-overview)
2. [Architecture](#2-architecture)
3. [Getting started](#3-getting-started)
4. [Using the IDE](#4-using-the-ide)
5. [Admin portal](#5-admin-portal)
6. [Code execution](#6-code-execution)
7. [API reference](#7-api-reference)
8. [Security](#8-security)
9. [Data model](#9-data-model)
10. [Configuration reference](#10-configuration-reference)
11. [Development](#11-development)
12. [Troubleshooting](#12-troubleshooting)
13. [Known issues and limitations](#13-known-issues-and-limitations)

---

## 1. Overview

A browser-based coding IDE intended to be the core interface of a coding-assessment platform.
Candidates write code in a Monaco editor, run it in a sandbox, and submit it. An admin portal
shows candidates and their submissions.

| Area | State |
|---|---|
| Editor (C, C++, Java, JavaScript, Python) | Working |
| Code execution with time, output and memory limits | Working |
| Interactive terminal with program input | Working |
| Student sign-in (email magic link) | Working with Supabase; admin pages need no sign-in |
| Saved files and run history | Stored in Supabase per student |
| Submissions | **Partial:** code is stored, but it is not graded (see section 13) |
| Live monitor (admins see students in real time) | Working |
| Admin portal | **Partial:** open to anyone using this computer; submissions are not graded |
| Activity heatmaps | Working for submissions made with activity recording |
| Problems, test cases, scoring, timers, AI features, proctoring | Not built |

Autocomplete and AI code suggestions are deliberately disabled.

**This project is not ready for production or for untrusted users.** Read section 13 first.

## 2. Architecture

```text
Browser: React + TypeScript + Vite                              :5173
  pages: sign-in, IDE (/student), admin (/admin)
  │  /api/v1/*  (Vite dev proxy)              ──► Supabase (sign-in, saved files, run history)
  ▼
Server: Node + Express + TypeScript   (application layer)       :4000
  local-only check · student token check · validation · rate limit · submissions · activity · admin data
  │  X-Internal-Token                         ──► Supabase (service-role key)
  ▼
Execution service: Python + FastAPI   (compute layer, internal) :8000
  ExecutionManager → language runner → sandbox → process manager
  ▼
Sandbox: Docker containers (isolated)  or  unsafe-local host processes (development only)
```

### Design rules

- User code is never executed in the browser or inside the Express process.
- The browser calls the Express API and Supabase. It never calls the execution service.
- `MonacoEditor.tsx` only edits text. It makes no network calls and records nothing; `src/telemetry/`
  records activity, attached by `EditorArea.tsx`.
- Network access in the frontend goes through `src/services/`.
- Monaco's text models own file contents. Zustand stores hold only metadata.

### Repository layout

```text
IDE/
├── src/                     Frontend
│   ├── components/
│   │   ├── layout/          TopBar, ActivityBar, SidePanel, BottomPanel, StatusBar, IdeShell
│   │   ├── editor/          MonacoEditor, EditorArea, EditorTabs
│   │   ├── panels/          TerminalView, ProblemsView, OutputView
│   │   ├── sidebar/         RunDebugView, SourceControlView
│   │   ├── auth/            sign-in page and account menu
│   │   ├── admin/           dashboard, live monitor, candidates, coding answers, heatmaps
│   │   └── ui/, common/     shared primitives
│   ├── actions/             user commands (save, run, submit, files, languages)
│   ├── services/            admin, api, auth, execution, live, storage, submission; index.ts wires them
│   ├── store/               Zustand stores
│   ├── editor/              Monaco setup, options, themes, editorBridge
│   ├── config/              languages, shortcuts, sign-in methods
│   ├── telemetry/           records how a student writes each file
│   ├── data/                builds heatmaps from recorded activity
│   └── hooks/, lib/, types/
├── server/                  Express API
│   ├── src/                 routes → controllers → services; middleware, config, lib, types
│   └── tests/
├── execution-service/       FastAPI
│   ├── app/                 api, config, core, models,
│   │                        services/{runners, sandbox, execution_service, process_manager, workspace}
│   └── tests/
├── execution/docker/        one Dockerfile per toolchain, build scripts
└── docs/                    this file
```

### Technology

| Layer | Stack |
|---|---|
| Frontend | React, TypeScript, Vite, Monaco (`@monaco-editor/react`, bundled locally), Tailwind CSS, shadcn/ui (Radix), Lucide, Zustand, React Router, react-resizable-panels |
| Server | Node.js, Express 5, TypeScript, Zod, Pino, Helmet, Supabase JS, Vitest |
| Execution service | Python, FastAPI, Uvicorn, Pydantic, psutil, pytest |
| Data and sign-in | Supabase (Postgres + Auth) |
| Sandbox | Docker: `python:3.12-slim`, `node:22-slim`, `gcc:14`, `eclipse-temurin:21-jdk` |

## 3. Getting started

### Prerequisites

- Node.js 20 or newer, and npm
- Python 3.12 or newer
- A Supabase project
- Docker Desktop, for the isolated sandbox. In this project's local setup C, C++ and Java require it.

### Install (once)

Run from the project root (`D:\projects\IDE`), PowerShell:

```powershell
npm install
```

```powershell
npm --prefix server install
```

```powershell
py -m venv execution-service\.venv
```

```powershell
execution-service\.venv\Scripts\pip install -r execution-service\requirements.txt
```

```powershell
execution\docker\build.ps1
```

On Linux or macOS use `execution/docker/build.sh` and `.venv/bin/`.

### Configure

Copy each example file to `.env` in the same folder and fill it in. `.env` files are git-ignored.

| File | Minimum to set |
|---|---|
| `.env` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| `server/.env` | `EXECUTION_SERVICE_URL=http://127.0.0.1:8000`, `EXECUTION_SERVICE_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_ALLOWED_PROVIDERS=email` |
| `execution-service/.env` | `EXEC_INTERNAL_TOKEN` (same value as `EXECUTION_SERVICE_TOKEN`), `EXEC_SANDBOX` |

Never put the service-role key in the root `.env` or anywhere in `src/`.

### Supabase

1. Under **Authentication → Providers**, enable **Email** (used for magic links).
2. Under **Authentication → URL Configuration**, set the Site URL to `http://localhost:5173`
   and add it to the Redirect URLs.
3. Create the tables in section 9. The repository has no migration files.

### Run

Use three terminals, in this order, from the project root.

Execution service (port 8000):

```powershell
.\execution-service\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir execution-service --env-file execution-service/.env --host 127.0.0.1 --port 8000
```

Server (port 4000):

```powershell
npm --prefix server run dev
```

Frontend (port 5173):

```powershell
npm run dev
```

Open <http://localhost:5173>.

### Verify

<http://127.0.0.1:4000/api/v1/health> should return `{"status":"ok","executionService":"up"}`.

## 4. Using the IDE

### Signing in

At `/student`, enter your email and open the link that arrives. There is no guest access. The sign-in
page states that activity is recorded. `/admin` opens without sign-in.

### Files and languages

| Language | Extensions | Default file |
|---|---|---|
| C | `.c` | `main.c` |
| C++ | `.cpp`, `.cc`, `.cxx` | `main.cpp` |
| Java | `.java` | `Main.java` |
| JavaScript | `.js` | `main.js` |
| Python | `.py` | `main.py` |

- Choose a language from the top bar, or create a file with **+** (the extension sets the language).
- A dot on a tab means unsaved changes. Leaving the page with unsaved changes asks for confirmation.
- **Save** writes to browser storage and to the Supabase `user_files` table.

### Copy and paste

Copy, cut, paste and drag-and-drop are blocked everywhere in the student IDE, including the terminal
input, and the editor's right-click menu and F1 command list are off. A short notice explains when
something is blocked. The admin portal is not affected. To allow the clipboard again, set
`CLIPBOARD_DISABLED` to `false` in `src/config/clipboard.ts`.

This discourages copying but cannot enforce it: developer tools, browser extensions or retyping from
another screen get around it.

### Running code

Press **Run**. Output appears in the **Terminal** tab.

- If the code appears to read input (for example `input()`, `scanf`, `cin`, `Scanner`), the terminal
  asks for it first. Press Enter to send; Shift+Enter adds a line. All input is sent at once; the
  program cannot ask again while running.
- Terminal commands: `run`, `clear` (or `cls`), `help`. Commands starting with `python`, `java`,
  `node`, `gcc` or `g++` run the active file. This is not a real shell.
- **Cancel** or Ctrl+C resets the terminal. It does not stop a program already running on the server;
  that ends at the time limit.
- Each completed run is recorded in `code_submissions`.

### Other panels

- **Problems:** live syntax errors for JavaScript only.
- **Output:** save and submit messages.
- **Run and Debug** (side panel): runtime availability. Its input box is currently not used by Run.
- **Source Control** (side panel): lists unsaved files. It is not version control.
- **Status bar:** sandbox state for the active language ("Sandbox: Docker", "Unsandboxed (dev)",
  "Sandbox unavailable" or "Execution offline"), the "Visible to evaluator" notice, cursor position,
  indentation and word wrap.

### Keyboard shortcuts

| Action | Windows / Linux | macOS |
|---|---|---|
| Save | Ctrl+S | ⌘S |
| Run | Ctrl+Enter | ⌘Enter |
| Toggle side panel | Ctrl+B | ⌘B |
| Toggle bottom panel | Ctrl+J | ⌘J |
| Toggle theme | Ctrl+Alt+T | ⌘⌥T |
| Find (editor) | Ctrl+F | ⌘F |

## 5. Admin portal

At `/admin`. Pages: Dashboard, Live Monitor, All Candidates, Candidate Details and Coding Answers.
Stored data comes from `GET /api/v1/admin/candidates`.

There is no sign-in, so anyone using this computer can open these pages.

Read these before relying on anything shown there:

- The lists start empty, show an error if loading fails, and refresh when a student submits while the
  portal is open.
- Only recorded facts are shown. A missing value appears as a dash. There are no scores or test
  results, because nothing grades candidates.
- The database may still hold made-up values written earlier, and **Submit** still writes some (see
  section 13). The portal does not display them, apart from assessment names.

### Activity heatmaps (`/admin/generate-heatmap`)

While a signed-in student types, `src/telemetry/` records, for each file:

| Recorded | Meaning |
|---|---|
| Time per line | Seconds the cursor was on the line, up to 60 seconds after the last interaction, in 10-second slots |
| Edits and cursor visits per line | Counted per minute; history moves with a line when lines are inserted or removed |
| Keystrokes, pastes, cursor moves | Counted per minute |
| Times the page was left | The tab was hidden while the file was open |

Pasted text itself is not stored separately. Minutes count only while the file is open and the page
visible. The recording stays in the student's browser until **Submit** sends it, and it keeps
accumulating across submissions of the same file.

The server stores one JSON file per submission in `server/data/activity/` (git-ignored). In the
portal, **Generate Heatmap** (on the page, a candidate's submissions or the code viewer) shows:

- **A. Line-wise activity:** low, medium or high compared with the busiest line.
- **B. Cursor time matrix:** a row for every line of code, a column for each stretch of time (10 seconds
  or longer, about a dozen columns), shaded from light orange to dark red by cursor time. Recordings
  made before slots were captured show edits and visits per minute instead.
- **C. Session timeline:** share of each time window spent active.

Submissions without recorded activity show "No activity recorded". The data comes from the student's
browser and can be falsified; treat it as a prompt for questions, not proof. It does not follow work
done outside the editor.

### Live monitor (`/admin/live`)

Shows each signed-in student who has the IDE open: online state, active file and its code, last run
result and last submission.

1. The IDE checks for changes about every 1.5 seconds and sends them to `POST /api/v1/activity`.
   An unchanged IDE sends a heartbeat every 15 seconds.
2. The server takes the student's identity from the verified token, never from the request body.
3. The admin page receives updates from `GET /api/v1/admin/live` (Server-Sent Events) and reconnects
   automatically.
4. A student is shown as offline after 45 seconds of silence.

Limits: live state is held in the server's memory, so it is lost on restart and works with a single
server instance only. At most 20 admin viewers can connect at once.

Students see "Visible to evaluator" in the status bar. Tell candidates what is shared and obtain
their consent before using this in a real assessment.

### Tests (`/admin/tests`, `/admin/test-results`)

The admin writes tests; students take them at `/student/tests` (the **Tests** button in the IDE top bar).
The code editor at `/student` is unchanged.

1. **Write.** A test has a title, a duration (1–600 minutes) and up to 50 questions: multiple choice
   (2–8 options, one or more correct) or coding (allowed languages, an optimal solution, up to 20 test
   cases of input and expected output, each optionally hidden). Each question has its own marks.
2. **Verify.** *Verify solution* runs the optimal solution on every test case through the normal execution
   path (Express → execution service) and shows pass/fail with the actual output. A blank expected output
   can be filled from the solution with *Fill blank outputs, then verify*.
3. **Open.** A test can be opened only when every coding question has a passing check. Changing a
   question's solution or test cases makes its check stale; an open test edited that way is hidden again.
4. **Take.** The timer starts at *Start* and keeps running if the student leaves. Answers autosave. *Run
   samples* runs the visible cases only. Submitting is final; an attempt that runs out of time is
   submitted automatically (30 seconds of grace). Copy and paste are blocked as in the editor.
5. **Score.** The server grades: MCQ is all-or-nothing, coding marks are proportional to passed cases
   (hidden ones included). If code cannot run, those marks stay pending and *Grade again* on the result
   page retries them. Only the admin sees scores.

Students never receive correct options, the optimal solution or hidden cases. Hiding or deleting a test
keeps the results already collected. Data is stored in `server/data/tests/store.json` (git-ignored).
Any signed-in student can take any open test; there is no invite list.

## 6. Code execution

### Flow

1. The terminal sends `{ language, code, stdin }` to `POST /api/v1/execution/run`.
2. The server checks the token, applies the rate limit, validates the request, creates an `executionId`
   and calls the execution service.
3. The service creates a temporary folder, writes the source, compiles if needed, runs, classifies the
   result and deletes the folder.
4. The result returns to the terminal.

### Languages

| Language | Compile | Run |
|---|---|---|
| C | `gcc -std=c17 -O2` (links `-lm`) | the binary |
| C++ | `g++ -std=c++17 -O2` | the binary |
| Java | `javac` | `java` (class name detected from the source) |
| Python | none | `python3 -I -B` |
| JavaScript | none | `node` |

### Sandbox modes

| `EXEC_SANDBOX` | Isolation |
|---|---|
| `docker` | One container per compile and per run: no network, read-only filesystem, non-root user, all capabilities dropped, no privilege escalation, memory/CPU/process limits, container removed afterwards |
| `unsafe-local` | **No filesystem or network isolation.** Programs run as processes on your computer. Only allowed when `EXEC_ENVIRONMENT=development` |

`EXEC_DOCKER_LANGUAGES` (for example `c,cpp,java`) forces those languages into Docker regardless of
`EXEC_SANDBOX`. If Docker is unavailable they are refused; they never fall back to the host.

### Default limits

| Limit | Default |
|---|---|
| Run time / compile time | 5 s / 20 s |
| Memory (run / compile) | 256 MB / 1024 MB |
| CPUs / processes (Docker) | 1 / 128 |
| Output (stdout + stderr) | 64 KB |
| Source code / input | 64 KB / 64 KB |
| File size written (Docker) | 16 MB |
| Concurrent executions / queue wait | 4 / 10 s |
| Runs per student | 30 per minute, 2 at once |

## 7. API reference

Base path `/api/v1`. Requests from other computers are refused with 403. Student routes need
`Authorization: Bearer <Supabase access token>`.

| Method and path | Sign-in | Purpose |
|---|---|---|
| `GET /health` | no | Server status and whether the execution service is up |
| `POST /execution/run` | yes | Run code |
| `GET /execution/runtimes` | yes | Sandbox and language availability, limits |
| `POST /submissions` | yes | Store a submission and its activity |
| `POST /activity` | yes | Student reports `{ fileName, language, code? }` for the live monitor |
| `GET /admin/candidates` | no | Candidates with sessions and submissions |
| `POST /admin/candidates` | no | Add a candidate `{ name, email }` |
| `GET /admin/submissions/:id/activity` | no | Recorded activity for one submission |
| `GET /admin/live` | no | Server-Sent Events stream of live student activity |
| `GET/POST /admin/tests`, `GET/PUT/DELETE /admin/tests/:id` | no | List, create, read, update, delete tests |
| `POST /admin/tests/:id/questions/:qid/verify` | no | Run the optimal solution on the test cases `{ fillBlank }` |
| `POST /admin/tests/:id/publish` | no | Open or hide a test `{ published }`; 409 until verified |
| `GET /admin/test-results`, `GET /admin/test-results/:id` | no | Scores and per-question detail |
| `POST /admin/test-results/:id/regrade` | no | Grade pending coding marks again |
| `GET /tests` | yes | Open tests and this student's state |
| `POST /tests/:id/start`, `PUT /tests/:id/answers`, `POST /tests/:id/run`, `POST /tests/:id/submit` | yes | Take a test |

### Run code

Request (unknown fields are rejected):

```json
{ "language": "python", "code": "print(input())", "stdin": "hello" }
```

`language` is one of `c`, `cpp`, `java`, `javascript`, `python`.

Response:

```json
{
  "executionId": "6f1c1f7e-3a9b-4b44-9d59-5d4c1b1a2c3d",
  "status": "success",
  "stdout": "hello\n",
  "stderr": "",
  "exitCode": 0,
  "executionTimeMs": 42,
  "memoryUsageKb": null,
  "errorType": null,
  "message": "Process exited with code 0.",
  "outputTruncated": false,
  "sandbox": "docker"
}
```

| `status` | `errorType` |
|---|---|
| `success` | `null` |
| `compile_error` | `COMPILATION_ERROR` |
| `runtime_error` | `RUNTIME_ERROR` |
| `timeout` | `TIMEOUT` |
| `memory_limit` | `MEMORY_LIMIT` |
| `output_limit` | `OUTPUT_LIMIT_EXCEEDED` |
| `system_error` | `SYSTEM_ERROR` |

A program that fails still returns HTTP 200 with the status above.

### Submit

```json
{ "language": "python", "fileName": "main.py", "source": "print(1)",
  "problemId": "q-1", "problemTitle": "Example", "activity": { "version": 1, "…": "…" } }
```

`language`, `fileName` and `source` are required; `activity` is optional (`server/src/types/activity.ts`)
and an invalid one is ignored. Returns
`{ "status": "accepted", "submissionId": "…", "activityRecorded": true, "message": "…" }`.

### Errors

```json
{ "error": { "code": "INVALID_REQUEST", "message": "Invalid activity report.", "requestId": "…" } }
```

| HTTP | Codes |
|---|---|
| 400 | `INVALID_REQUEST` |
| 401 | `UNAUTHORIZED` |
| 403 | `FORBIDDEN` (another computer, or a sign-in method that is not allowed) |
| 404 | `NOT_FOUND` |
| 413 | `PAYLOAD_TOO_LARGE` |
| 429 | `RATE_LIMITED`, `RUN_IN_PROGRESS` |
| 500 | `INTERNAL_ERROR`, `DATABASE_ERROR` |
| 502 | `EXECUTION_SERVICE_ERROR` |
| 503 | `EXECUTION_SERVICE_UNAVAILABLE`, `LANGUAGE_UNAVAILABLE`, `EXECUTION_BUSY`, `AUTH_UNAVAILABLE`, `SERVICE_UNAVAILABLE` |
| 504 | `EXECUTION_SERVICE_TIMEOUT` |

### Internal API (server → execution service)

Header `X-Internal-Token`.

| Method and path | Purpose |
|---|---|
| `POST /internal/v1/executions` | `{ executionId, language, code, stdin }` |
| `GET /internal/v1/runtimes` | Availability per language |
| `GET /health` | Liveness (no token) |

## 8. Security

Students sign in. **The admin pages and API do not**: anyone who can use this computer can read
candidate data.

### Protections in place

- The API accepts only loopback connections addressed to a local host name
  (`server/src/middleware/localOnly.ts`).
- Running code and submitting require sign-in.
- Request validation and size limits; security headers (Helmet).
- A shared token between the server and the execution service.
- Commands are built as argument lists; user code is never placed on a command line.
- A fresh temporary folder per run, always removed.
- Execution logs record ids and outcomes, never source code or input.

### Required before anyone else uses it

1. Protect the admin API with sign-in and an admin role, then replace the local-only check.
2. Use `EXEC_SANDBOX=docker` for every language.
3. Harden the sandbox (gVisor, Kata or Firecracker) and run it on a dedicated host.
4. Review Row Level Security policies; the browser writes to Supabase directly.
5. Move rate limiting to a shared store; use TLS between services.
6. Stop storing made-up scores and test results with submissions, or grade them.
7. Get candidates' consent to activity recording and set how long it is kept.

## 9. Data model

There are **no migration files** in the repository. The list below is inferred from the code, so
column types, constraints and security policies must be checked in the Supabase dashboard.

| Table | Written by | Columns used |
|---|---|---|
| `user_files` | browser | `user_id`, `file_name`, `file_path`, `language`, `code` |
| `code_submissions` | browser | `user_id`, `file_name`, `language`, `code`, `stdin`, `status`, `stdout`, `stderr`, `exit_code`, `execution_time_ms` |
| `candidates` | server | `id`, `auth_user_id`, `name`, `email`, `avatar_url`, `status`, `created_at` |
| `assessments` | server | `id`, `title`, `duration_mins` |
| `assessment_sessions` | server | `id`, `candidate_id`, `assessment_id`, `status`, `score`, `started_at`, `submitted_at`, `time_used_mins` |
| `submissions` | server | `id`, `session_id`, `candidate_id`, `problem_id`, `problem_title`, `language`, `file_name`, `source_code`, `status`, `score`, `test_cases_passed`, `test_cases_total`, `keystrokes_count`, `time_spent_secs`, `submitted_at` |

`keystrokes_count` and `time_spent_secs` come from the recorded activity (0 without it). Activity
itself is in files, not the database.

## 10. Configuration reference

### Frontend (`.env`)

| Variable | Purpose |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Supabase project (public values) |
| `VITE_API_BASE_URL` | API base; default `/api/v1` |
| `API_PROXY_TARGET` | Dev proxy target; default `http://127.0.0.1:4000` |

### Server (`server/.env`)

| Variable | Default |
|---|---|
| `NODE_ENV` | `development` |
| `HOST` / `PORT` | `127.0.0.1` / `4000` |
| `LOG_LEVEL` | `info` |
| `TRUST_PROXY` | `false` |
| `EXECUTION_SERVICE_URL` | `http://127.0.0.1:8001` in code. **Set it to port 8000** to match the commands here |
| `EXECUTION_SERVICE_TOKEN` | none; required in production |
| `EXECUTION_SERVICE_TIMEOUT_MS` | `45000` |
| `MAX_CODE_BYTES` / `MAX_STDIN_BYTES` | `65536` / `65536` |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX_RUNS` / `RATE_LIMIT_MAX_CONCURRENT` | `60000` / `30` / `2` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | none; needed for sign-in and stored data. The service-role key is a secret |
| `AUTH_ALLOWED_PROVIDERS` | `email` |

### Execution service (`execution-service/.env`)

| Variable | Default |
|---|---|
| `EXEC_ENVIRONMENT` | `development` |
| `EXEC_SANDBOX` | `docker` |
| `EXEC_DOCKER_LANGUAGES` | empty |
| `EXEC_INTERNAL_TOKEN` | none; required in production |
| `EXEC_RUN_TIMEOUT_S` / `EXEC_COMPILE_TIMEOUT_S` | `5` / `20` |
| `EXEC_MEMORY_LIMIT_MB` / `EXEC_COMPILE_MEMORY_LIMIT_MB` | `256` / `1024` |
| `EXEC_CPU_LIMIT` / `EXEC_PIDS_LIMIT` | `1` / `128` |
| `EXEC_OUTPUT_LIMIT_BYTES` | `65536` |
| `EXEC_MAX_CODE_BYTES` / `EXEC_MAX_STDIN_BYTES` | `65536` / `65536` |
| `EXEC_MAX_CONCURRENT_EXECUTIONS` | `4` |
| `EXEC_IMAGE_PYTHON`, `_NODE`, `_GCC`, `_JAVA` | `ide-exec-<name>:1` |

## 11. Development

### Commands

| Task | Command (from the project root) |
|---|---|
| Frontend type check and build | `npm run build` |
| Lint | `npm run lint` |
| Server type check | `npm --prefix server run typecheck` |
| Server build / start | `npm --prefix server run build` / `npm --prefix server start` |
| Server tests | `npm --prefix server test` |
| Execution service tests | `cd execution-service; .venv\Scripts\python -m pytest` |

### Test status on 1 December 2026

The execution service result is from 28 November; that suite was not run again.

| Suite | Result |
|---|---|
| Frontend type check | Passes |
| Server type check | Passes |
| Server tests | 76 pass |
| Execution service tests | **53 pass, 1 fail, 18 skipped.** The failing test reads the local `.env`, whose per-language routing it does not expect. The skipped tests need Docker, which was not running |

### Adding a language

1. `src/config/languages.ts`: add the definition.
2. `src/store/terminalStore.ts`: add the displayed run command and input detection.
3. `server/src/types/execution.ts`: add to `LANGUAGES`.
4. `execution-service`: add to the `Language` enum, add a runner in `services/runners/`, and update
   the language list and image setting in `config/settings.py`.
5. `execution/docker/`: add or extend a Dockerfile and the build scripts.
6. Add tests.

### Where to change things

| To change | Look in |
|---|---|
| Editor behaviour | `src/editor/editorOptions.ts`, `monacoSetup.ts` |
| Colors and themes | `src/index.css`, `src/editor/themes.ts` |
| Shortcuts | `src/config/shortcuts.ts` |
| An API call from the frontend | `src/services/` |
| A server endpoint | `server/src/routes/`, `controllers/` |
| Limits | `execution-service/.env`, `server/.env` |

## 12. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Health shows `executionService: "down"` | The execution service is not running, or `EXECUTION_SERVICE_URL` has the wrong port |
| "Sandbox unavailable" | Start Docker Desktop; build the images with `execution\docker\build.ps1` |
| "Please sign in to continue" (401) | Session missing or expired; sign in again |
| "Sign-in could not be verified" (503) | The server cannot reach Supabase, or it is not configured |
| Sign-in link does nothing or lands elsewhere | Add `http://localhost:5173` to the Supabase redirect URLs |
| A heatmap says "No activity recorded" | The submission was made without recording; submit again |
| Live Monitor shows no students | A student needs to be signed in with the IDE open on this computer |
| "This server only accepts requests from the computer it runs on" (403) | Open the app as `http://localhost:5173` on the same computer |
| "Too many runs" or "A run is already in progress" (429) | Wait for the period shown |
| Run works but status shows "Unsandboxed (dev)" | `EXEC_SANDBOX=unsafe-local`; switch to `docker` |

## 13. Known issues and limitations

**High**

- The admin pages and API need no sign-in (section 8).
- Submissions are **not graded**, yet the server still stores each one as `accepted`, score 100,
  10 of 10 tests passed.
- With `unsafe-local`, submitted code can read and change files on the host and use the network.

**Medium**

- No database migrations; the schema and security policies are not versioned.
- Recorded activity comes from the student's browser and can be falsified.
- Live monitor state is in memory only (section 5).
- The Run and Debug input box is not used.
- Cancel does not stop a running program.
- The code default for `EXECUTION_SERVICE_URL` (8001) differs from the documented port (8000).

**Not built**

Problem statements, test cases, scoring, assessment timers and assignment, profile and settings pages,
interactive (live) terminal sessions, AI features and proctoring.
