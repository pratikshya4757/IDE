# Company API — `/api/v1/company`

Company and admin accounts (`requireStaff(env, ['company','admin'])`).
`companyTests.controller.ts` scopes everything by owner: a company reading another
company's test gets 404. Full route list at the top of `company.routes.ts`.
