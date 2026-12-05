# Company portal — `/company`

For companies writing tests. Company **and** admin accounts may open it.
A company sees only the tests it created; an admin sees every company's tests.

| Folder | What it does |
|---|---|
| `layout/CompanyPanel.tsx` | Sidebar (Tests, Test Results), account, sign-out |
| `tests/` | `TestsView` (list) and `TestEditor` (questions, verify solution, publish, email invitations) |
| `results/` | Results list + detail, Export CSV, Regrade |
| `services/companyTestService.ts` | Calls `/api/v1/company/...` |

**Connections**
- Publishing a test makes it appear in the **student portal** for assigned emails.
- Admins open the same pages inside `/admin/tests` (links are built by `shared/tests/portalPath.ts`).
