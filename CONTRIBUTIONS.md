# Contributions

This capstone was built **solo**. There is one contributor, so this log has one entry and there is no peer evaluation to record.

| | |
|---|---|
| **Contributor** | Jesse Vincent ([JDILEMMAX](https://github.com/JDILEMMAX)) |
| **Programme** | Power Learn Project, Exclusive Software Engineering Cohort 2026 |
| **Repository** | [JDILEMMAX/library-management-system](https://github.com/JDILEMMAX/library-management-system) |
| **Roles held** | Team lead, backend, frontend, QA and deployment |

## Weeks 1 to 5 at a glance

| Week | Focus | What was built | Commits |
|---|---|---|---|
| 1 | Foundations | NestJS scaffold, Prisma schema (`Role`, `User`, `Genre`, `Book`, `Review`), `PrismaService` with the init lifecycle hook, an idempotent seed (5 genres and 16 books), Supavisor pooling with `directUrl`, the initial migration and the Schema Decisions write-up | `89f667f` `8c1dd47` `b1fd8a9` `d2ecce3` |
| 2 | Complete backend | Genres and Books CRUD, whitelist validation, bcrypt and JWT auth, `JwtAuthGuard`, `RolesGuard` with `@Roles()`, rate limits, search, genre filter, sorting and pagination, `GET /users/profile` and the first Postman collection | `03aaeda` `a9a4442` |
| 3 | React catalog | Vite and Tailwind v4 design system (Obsidian Cyber-Library), routing, lifted filter state, 400ms debounced search, genre pills, sort controls, paginated grid with skeleton, error and empty states and the book detail page | `42b87ee` |
| 4 | State and booking UI | Reading list reducer persisted per owner with cross tab sync, the JWT auth state machine, `ProtectedRoute`, guest list merge on login, validated login and register forms and the booking form | `7eb5189` `db605d3` |
| 5 | Transactions | Borrow lifecycle in guarded `prisma.$transaction` calls with exact stock, the pure `calculateFine` function, rooms and bookings with an advisory lock plus overlap check, the librarian console, an 83 request Postman collection and `docs/ARCHITECTURE.md` | `6dbca9c` `f593f2d` |

## Week 6 in detail

Week 6 followed the team workflow on a one person team: short lived `feature/*` branches, a Draft Pull Request for each, review and merge on GitHub before the next branch started.

| PR | Branch | Delivered |
|---|---|---|
| [#1](https://github.com/JDILEMMAX/library-management-system/pull/1) | `feature/book-reviews` | `POST /books/:id/reviews` and `DELETE /reviews/:id`, a unique `(bookId, userId)` index so one reader cannot review a book twice and the rating summary, accessible star picker and review form on `BookDetail` |
| [#2](https://github.com/JDILEMMAX/library-management-system/pull/2) | `feature/weekly-booking-calendar` | `GET /bookings/availability`, a public feed that returns booked time ranges with no personal data and a 7 day half hour grid on `SpaceBookingPage` that pre-fills the booking form |
| #3 | `feature/capstone-tests-and-docs` | Four Supertest end to end suites on an in memory database, review unit tests, the 106 request Postman collection, the updated architecture document, this file and `DEPLOYMENT.md` |
| Pending | after deployment | README with the live URLs, SDG 4 alignment and the issues resolved while deploying |

### Decisions worth defending

- **The database enforces one review per reader.** The service also maps the unique violation to `409`, so two simultaneous posts cannot both succeed.
- **The availability route is privacy safe by construction.** It selects only `date`, `startTime` and `endTime`, so a new column on `Booking` cannot leak by accident.
- **The calendar never writes.** A click only fills the existing form, so the overlap check and the advisory lock stay the single source of truth.
- **End to end tests that need no database.** One `configureApp` function is shared by `main.ts` and the tests, so the tested request chain is the production chain. The old scaffold test passed only because it connected to the live database.
- **The tests were mutation checked.** Six risky rules were broken on purpose (roles guard removed, admin guard removed, overlap loosened, fine rounded down, review ownership removed, duplicate mapping removed) and the suite failed each time.

## Tests and checks at the end of Week 6

| Check | Result |
|---|---|
| `npm test` in `api/` | 11 suites, 135 tests |
| `npm run test:e2e` in `api/` | 4 suites, 86 tests, no database or network needed |
| `npm run build` in `api/` | Clean |
| `npm run lint` and `npm run build` in `client/` | Clean |
| Postman collection | 106 requests and 148 assertions passed against the live API |
| Playwright MCP | Both new features verified at 1280px and 375px with no unexpected console errors |

## How the work was done

AI coding assistants were used to implement tasks from written briefs. Jesse set the requirements and the design decisions, reviewed the output, ran the checks above and approved every merge. The weekly briefs live in a local, Git ignored `misc/` folder.
