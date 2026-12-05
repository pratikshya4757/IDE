# Admin portal — `/admin`

About every student. Admin accounts only (a company account is sent to `/company`).

| Folder | What it does |
|---|---|
| `layout/` | `AdminPanel` and the sidebar |
| `pages/` | Dashboard, Live Monitor, Candidates, Coding Answers, Heatmap, Test Results |
| `heatmap/` | Turns recorded typing activity into heatmaps |
| `services/`, `store/`, `data/`, `modals/` | Calls to `/api/v1/admin/...`, state, helpers, dialogs |

**Connections**
- Live data comes from students through the server's live stream (`/api/v1/admin/live`).
- The Tests / Test Results pages reuse the **company portal** components.
