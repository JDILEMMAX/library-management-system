# Contributions

I built this capstone **solo**. There is one contributor, so this log has one entry and there is no peer evaluation to record.

| | |
|---|---|
| **Contributor** | Jesse Vincent ([JDILEMMAX](https://github.com/JDILEMMAX)) |
| **Programme** | Power Learn Project, Exclusive Software Engineering Cohort 2026 |
| **Repository** | [JDILEMMAX/library-management-system](https://github.com/JDILEMMAX/library-management-system) |
| **Live client** | [lib-management-system-client.vercel.app](https://lib-management-system-client.vercel.app) |
| **Live API** | [lib-management-system-api.onrender.com](https://lib-management-system-api.onrender.com) |
| **Roles I held** | Team lead, backend, frontend, QA and deployment |

## Weeks 1 to 5 at a glance

| Week | Focus | What I built | Commits |
|---|---|---|---|
| 1 | Foundations | I designed the Prisma schema (`Role`, `User`, `Genre`, `Book`, `Review`) and wrote the Schema Decisions note. I set up the NestJS scaffold, a `PrismaService` with the init lifecycle hook, an idempotent seed (5 genres and 16 books), Supavisor pooling with `directUrl` and the initial migration | `89f667f` `8c1dd47` `b1fd8a9` `d2ecce3` |
| 2 | Complete backend | I implemented Genres and Books CRUD with whitelist validation, bcrypt and JWT auth, `JwtAuthGuard`, `RolesGuard` with `@Roles()`, rate limits, search, genre filter, sorting and pagination. I added `GET /users/profile` and wrote the first Postman collection | `03aaeda` `a9a4442` |
| 3 | React catalog | I built the Vite and Tailwind v4 design system (Obsidian Cyber-Library), the routing, lifted filter state, 400ms debounced search, genre pills, sort controls and a paginated grid with skeleton, error and empty states. I also built the book detail page | `42b87ee` |
| 4 | State and booking UI | I wrote the reading list reducer persisted per owner with cross tab sync and the JWT auth state machine. I added `ProtectedRoute`, the guest list merge on login, validated login and register forms and the booking form | `7eb5189` `db605d3` |
| 5 | Transactions | I implemented the borrow lifecycle in guarded `prisma.$transaction` calls with exact stock and the pure `calculateFine` function. I added rooms and bookings with an advisory lock plus overlap check and the librarian console. I extended the Postman collection to 83 requests and wrote `docs/ARCHITECTURE.md` | `6dbca9c` `f593f2d` |

## Week 6 in detail

I followed the team workflow on a one person team: short lived `feature/*` branches, a Draft Pull Request for each and a review and merge on GitHub before the next branch started.

| PR | Branch | What I delivered |
|---|---|---|
| [#1](https://github.com/JDILEMMAX/library-management-system/pull/1) | `feature/book-reviews` | I designed `POST /books/:id/reviews` and `DELETE /reviews/:id` with a unique `(bookId, userId)` index so one reader cannot review a book twice. I built the rating summary, the accessible star picker and the review form on `BookDetail` |
| [#2](https://github.com/JDILEMMAX/library-management-system/pull/2) | `feature/weekly-booking-calendar` | I implemented `GET /bookings/availability`, a public feed that returns booked time ranges with no personal data. I built the 7 day half hour grid on `SpaceBookingPage` that pre-fills the booking form |
| [#3](https://github.com/JDILEMMAX/library-management-system/pull/3) | `feature/capstone-tests-and-docs` | I wrote the Supertest end to end suites on an in memory database and the review unit tests. I extended the Postman collection to 106 requests and updated the architecture document. I also wrote this file and `DEPLOYMENT.md` |
| [#4](https://github.com/JDILEMMAX/library-management-system/pull/4) | `feature/capstone-finalize` | I deployed the API to Render and the client to Vercel. I restricted CORS to the client origin with `CLIENT_ORIGIN` and added the `vercel.json` rewrite. I updated the README with the live URLs and UN SDG 4 alignment and completed the deployment notes |
| [#5](https://github.com/JDILEMMAX/library-management-system/pull/5) | `feature/live-audit-docs` | I audited the live site in a browser, cleaned up the test rows and recorded the results in `DEPLOYMENT.md` and the README |

### Decisions I made and would defend

- **The database enforces one review per reader.** The service also maps the unique violation to `409`, so two simultaneous posts cannot both succeed.
- **The availability route is privacy safe by construction.** It selects only `date`, `startTime` and `endTime`, so a new column on `Booking` cannot leak by accident.
- **The calendar never writes.** A click only fills the existing form, so the overlap check and the advisory lock stay the single source of truth.
- **End to end tests that need no database.** One `configureApp` function is shared by `main.ts` and the tests, so the tested request chain is the production chain. The old scaffold test passed only because it connected to the live database.
- **CORS is closed by configuration.** In production the API answers only the origins listed in `CLIENT_ORIGIN`. Local development and the tests leave it unset and stay open.
- **I mutation checked the tests.** I broke six risky rules on purpose (roles guard removed, admin guard removed, overlap loosened, fine rounded down, review ownership removed, duplicate mapping removed) and the suite failed each time.

## Tests and checks at the end of Week 6

| Check | Result |
|---|---|
| `npm test` in `api/` | 11 suites, 135 tests |
| `npm run test:e2e` in `api/` | 5 suites, 90 tests, no database or network needed |
| `npm run build` in `api/` | Clean |
| `npm run lint` and `npm run build` in `client/` | Clean |
| Postman collection | 106 requests and 148 assertions passed against the live API |
| Playwright MCP | Both new features verified at 1280px and 375px with no unexpected console errors |
| Live audit | The full flow passed on the Vercel and Render deployment with zero CORS errors. Details in `DEPLOYMENT.md` |

## How the work was done

I own the architecture, the API contracts, the edge case requirements and the review of every change. I wrote the weekly briefs, decided the data model, the guard layout, the booking and review rules and what each test must prove. I read every diff, ran the checks above and merged each Pull Request myself.

I used AI coding assistants as secondary execution tools. They turned my written specifications into code, drafted tests and ran verification passes. They did not choose the design and nothing reached `main` without my review.
