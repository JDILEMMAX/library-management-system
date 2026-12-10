<div align="center">

# Library Management System

### Full-Stack NestJS API and React Catalog

![Stack](https://img.shields.io/badge/stack-NestJS%20%7C%20React%20%7C%20Prisma%20%7C%20PostgreSQL-blueviolet?style=flat-square)
![UI](https://img.shields.io/badge/UI-Vite%20%7C%20Tailwind%20v4-06b6d4?style=flat-square)
![Language](https://img.shields.io/badge/language-TypeScript%20%7C%20JSX-3178C6?style=flat-square)
![ORM](https://img.shields.io/badge/ORM-Prisma%20v6-2D3748?style=flat-square)
![Auth](https://img.shields.io/badge/auth-JWT%20%7C%20Passport%20%7C%20RBAC-orange?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-lightgrey?style=flat-square)
![PLP Cohort](https://img.shields.io/badge/PLP-Exclusive%20SE%20Cohort-purple?style=flat-square)

*Power Learn Project - Exclusive Software Engineering Cohort | Week 1: Data Layer | Week 2: Complete Backend | Week 3: React Catalog | Week 4: State, Auth Flow and Booking UI | Week 5: Transactions, Bookings and Admin Console | Week 6: Reviews, Calendar, Tests and Deployment*

</div>

---

## Live Deployment

| Part | Platform | URL |
|---|---|---|
| **Client** | Vercel | [lib-management-system-client.vercel.app](https://lib-management-system-client.vercel.app) |
| **API** | Render | [lib-management-system-api.onrender.com](https://lib-management-system-api.onrender.com) |
| **Database** | Supabase PostgreSQL | Private, reached only through the API |

The Render free tier sleeps when idle, so the first request after a pause can take a little while to wake. Setup, environment variables and the issues met while deploying are in [DEPLOYMENT.md](DEPLOYMENT.md). Who built what is in [CONTRIBUTIONS.md](CONTRIBUTIONS.md).

The seeded demo accounts are listed under [Seeded test accounts](#seeded-test-accounts).

---

## Executive Summary

A production-grade library management API built on NestJS 12, Prisma 6 and PostgreSQL. The system models users with role-based access (Patron and Librarian), a normalized genre catalogue, a book inventory with per-copy tracking and a stretch Review entity for reader feedback.

Week 1 established the 3NF data layer. Week 2 adds the full REST surface on top of it: validated CRUD for genres and books with search, filtering and pagination, JWT authentication with bcrypt password hashing, role-based authorization that restricts every write route to librarians and rate limiting on the credential endpoints.

Week 3 adds the patron-facing front end in `client/`: a React 19 single page app with a dark glassmorphic design system called Obsidian Cyber-Library. It offers a live catalog grid with debounced search, genre filter pills, title and author sorting, pagination and a full book detail page, all fed by the Week 2 API.

Week 4 adds the global state layer: a `useReducer` reading list that persists to `localStorage`, a JWT auth flow with login, register and logout, a `ProtectedRoute` guard, a merge of a guest's saved books into their account on login and a study space booking form that waited for the Week 5 API. The API also gained `sortBy` and `sortOrder` on `GET /books` and the reviews on `GET /books/:id`.

Week 5 turns the app into a transactional system. Patrons request books from their reading list and a librarian moves each request through a strict lifecycle (requested, approved, borrowed, returned or cancelled) inside Prisma transactions that keep `availableCopies` exact. Late returns are fined by a pure, unit tested `calculateFine` function that never trusts the client. Study rooms are stored in the database, booked through a conflict checked endpoint that answers `409` on any overlap and managed by librarians in a new `/admin` console.

Week 6 closes the capstone. Readers can rate and review books (one review per reader, enforced by a unique database index) and see the average as stars. The booking page gains a weekly calendar fed by a public, privacy safe availability endpoint. A click on an open slot pre-fills the booking form. The API is covered by 135 unit tests and 90 end to end Supertest tests that need no database, the Postman collection grows to 106 requests and the system is deployed on Render and Vercel with CORS restricted to the client origin.

### UN SDG 4: Quality Education

This project supports [Sustainable Development Goal 4](https://sdgs.un.org/goals/goal4) (inclusive and equitable quality education and lifelong learning). A library is a learning commons. The catalog makes books easy to find and see as available. Reviews let readers guide each other to useful titles. Study room booking with a visible weekly calendar gives students a quiet place to learn without double booking. Everything runs on free tier hosting and a responsive, keyboard friendly interface, so a small or under-resourced library could run it.

![Catalog on desktop](docs/screenshots/catalog-desktop.png)

---

## Architecture

A deeper reference with the lifecycle state diagram, the booking conflict sequence, the component tree and the full file by file tree lives in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

The system is a React 19 single page app talking to a NestJS 12 API that persists to Supabase PostgreSQL through Prisma 6. Requests cross four layers: the browser, the guarded gateway, the domain services and the persistence layer.

### System Flow

```mermaid
flowchart LR
    Visitor(((Patron or Librarian)))

    subgraph Browser ["Client Browser: React 19 SPA"]
        UI(["Pages and Routes"])
        Guard{"ProtectedRoute<br/>role gate"}
        AuthCtx(["AuthContext<br/>guest, checking, authenticated"])
        ListCtx(["ReadingListContext<br/>useReducer"])
        Store[("localStorage<br/>JWT and reading lists")]
        Client[["Vite API Client<br/>axios and AbortController"]]
    end

    subgraph Gateway ["NestJS API Gateway"]
        Throttle[["ThrottlerGuard<br/>100 per min, login 5"]]
        Jwt[["JwtAuthGuard<br/>token and live user lookup"]]
        Roles[["RolesGuard<br/>LIBRARIAN routes"]]
        Pipe[["ValidationPipe<br/>whitelist and transform"]]
    end

    subgraph Domain ["Domain Services"]
        Fine>"calculateFine<br/>pure function"]
        Auth["Auth Service<br/>bcrypt and JWT issue"]
        Catalog["Catalog Service<br/>books, genres, search"]
        Booking["Bookings Service<br/>advisory lock, overlap check, availability"]
        Reviews["Reviews Service<br/>one per reader"]
        Borrow["Borrow Lifecycle<br/>guarded transactions and stock"]
    end

    subgraph Persistence ["Persistence Layer"]
        Prisma[["Prisma 6 ORM<br/>Client and Migrate"]]
        TxPool[("Supavisor Transaction Pooler<br/>port 6543")]
        SessPool[("Supavisor Session Pooler<br/>port 5432")]
        PG[("Supabase PostgreSQL")]
    end

    %% Browser flow
    Visitor -- "Browse, request, book" --> UI
    UI --> Guard
    UI <--> AuthCtx
    UI <--> ListCtx
    AuthCtx <-.-> Store
    ListCtx <-.-> Store
    UI --> Client

    %% Gateway flow
    Client == "HTTPS with Bearer JWT" ===> Throttle
    Throttle --> Jwt
    Jwt --> Roles
    Roles --> Pipe

    %% Domain routing
    Pipe -- "register, login" ---> Auth
    Pipe -- "GET /books,<br/>/genres" ---> Catalog
    Pipe -- "POST /bookings,<br/>409 on overlap,<br/>GET /bookings/availability" ---> Booking
    Pipe -- "POST /books/:id/reviews<br/>409 on duplicate" ---> Reviews
    Pipe -- "PATCH /admin/<br/>borrow-requests" ---> Borrow
    Fine -. "fineAmount on return" .-> Borrow

    %% Persistence
    Auth --> Prisma
    Catalog --> Prisma
    Booking -- "pg_advisory_xact_lock" --> Prisma
    Reviews --> Prisma
    Borrow -- "prisma.$transaction" --> Prisma
    Prisma == "Runtime: DATABASE_URL" ===> TxPool
    Prisma -. "Migrations: DIRECT_URL" .-> SessPool
    TxPool --> PG
    SessPool --> PG

    %% Theme and aesthetics
    classDef default fill:#020617,stroke:#38bdf8,stroke-width:1px,color:#e0f2fe;
    classDef highlight fill:#082f49,stroke:#0ea5e9,stroke-width:2px,color:#fff;
    classDef target fill:#1e1b4b,stroke:#818cf8,stroke-width:2px,color:#fff;
    classDef userNode fill:#0f172a,stroke:#7dd3fc,stroke-width:2px,color:#fff;

    class Visitor userNode;
    class UI,Guard,AuthCtx,ListCtx,Store,Client default;
    class Throttle,Jwt,Roles,Pipe highlight;
    class Auth,Catalog,Booking,Borrow,Fine,Reviews highlight;
    class Prisma,TxPool,SessPool,PG target;

    style Browser fill:transparent,stroke:#0ea5e9,stroke-width:2px,stroke-dasharray: 5 5,color:#38bdf8
    style Gateway fill:transparent,stroke:#0ea5e9,stroke-width:2px,stroke-dasharray: 5 5,color:#38bdf8
    style Domain fill:transparent,stroke:#6366f1,stroke-width:2px,stroke-dasharray: 5 5,color:#818cf8
    style Persistence fill:transparent,stroke:#8b5cf6,stroke-width:2px,stroke-dasharray: 5 5,color:#fb7185
```

Public routes such as `GET /books` skip the JWT and role guards. The runtime client uses the transaction mode pooler for short queries. Migrations use the session mode pooler because `prisma migrate` needs session features. The deeper request, lifecycle and conflict diagrams are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

| Module | Responsibility |
|---|---|
| `PrismaModule` | Exports `PrismaService`, the single database gateway |
| `AuthModule` | `register` and `login`, JWT issuing, `JwtStrategy`, `JwtAuthGuard`, `RolesGuard` and `@Roles()` |
| `UsersModule` | `GET /users/profile` for the authenticated account |
| `GenresModule` | Full CRUD for genres with a derived slug |
| `BooksModule` | Full CRUD for books with genre filter, case-insensitive search, whitelisted sorting and pagination. The detail route includes reviews with the reviewer name |
| `BorrowRequestsModule` | Patron requests, the librarian lifecycle with transactional stock changes and the server side fine. Holds the pure `calculateFine` function |
| `BookingsModule` | Public `GET /spaces`, conflict checked bookings, personal history, the librarian view and the public `GET /bookings/availability` feed |
| `ReviewsModule` | `POST /books/:id/reviews` and `DELETE /reviews/:id`. One review per reader, enforced by a unique `(bookId, userId)` index |

### Security model

- **Roles are server-authoritative.** `POST /auth/register` always creates a `PATRON`. Any `role` field in the body is stripped by the whitelist `ValidationPipe`.
- **Password hashes never leave the service layer.** Every user query uses an explicit `select` allowlist (`api/src/users/user.select.ts`) that omits `password`.
- **Tokens are re-checked against the database.** `JwtStrategy.validate()` loads the account on every guarded request, so a deleted or demoted user loses access immediately instead of when the token expires (1 hour).
- **Guards fail closed.** `RolesGuard` denies the request when no authenticated user is attached.
- **Login does not leak which emails exist.** Unknown emails and wrong passwords return the same `401` and take comparable time.
- **CORS is an allow list in production.** When `CLIENT_ORIGIN` is set (comma separated) only those origins may call the API from a browser. Unset, every origin is allowed for local development.
- **Availability exposes no personal data.** The public feed selects only `date`, `startTime` and `endTime`.
- **Rate limiting.** 100 requests per minute globally, 5 per minute on `POST /auth/login` and 10 per minute on `POST /auth/register`.

### Transactional core (Week 5)

The borrow lifecycle, stock accounting, fine rules and the booking conflict check are written up in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#transactional-core) with a state diagram and a sequence diagram. The guarantees in brief:

- **Atomic moves.** Every lifecycle change is one `prisma.$transaction` whose status change is an `updateMany` filtered on the current status, so a stale or repeated action finds zero rows and answers `409`.
- **Exact stock.** A copy is held on approval and released on return or on a cancel from approved. The guarded decrement refuses to go below zero.
- **Server side fines.** `calculateFine(dueDate, returnDate, ratePerDay = 10)` runs on the server only. Client supplied `fineAmount`, `dueDate` and `returnDate` are stripped by the whitelist pipe.
- **No double booking.** A per room `pg_advisory_xact_lock` and an overlap `findFirst` run in one transaction. Three parallel identical requests produced one `201` and two `409`.

---

## Frontend

The client lives in `client/` and talks to the API through `VITE_API_URL` (default `http://localhost:3000`).

### Routes

| Path | Component | Purpose |
|---|---|---|
| `/` | `HomePage` | Search, genre pills, sort controls and the paginated book grid |
| `/books/:id` | `BookDetail` | Full metadata, stock meter, save toggle, the rating summary and reviews with a star picker form for signed-in readers |
| `/reading-list` | `ReadingListPage` | Inspect, remove or clear the saved books and, when signed in, request each one to borrow and track the requests. Public, so guests can use the list |
| `/login` | `LoginPage` | Controlled form posting to `/auth/login` |
| `/register` | `RegisterPage` | Controlled form posting to `/auth/register`, then signs in |
| `/bookings` | `SpaceBookingPage` | **Protected.** Live booking form fed by `GET /spaces`, a weekly availability calendar that pre-fills the form, `409` conflict notice, confirmation and booking history with cancel. Visitors who are logged out go to `/login` and return here afterwards |
| `/admin` | `AdminPage` | **Librarians only.** Circulation desk: summary stats, borrow request management and every space booking. Patrons see a "Librarian access only" panel |
| `*` | `NotFound` | Friendly fallback for unknown addresses |

### Client architecture

The component tree, the reducer and context design, the guest list merge and the data flow decisions (debounce, request cancellation, derived loading state) are documented in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#client-component-composition). The short version:

- **Two providers.** `AuthProvider` (a `guest`, `checking` and `authenticated` state machine holding the JWT) wraps `ReadingListProvider` (a reducer persisted per owner in `localStorage`).
- **Route guard.** `ProtectedRoute` redirects guests to `/login` and, with a `role` prop, shows a no access panel to the wrong role. The API guards are the real boundary.
- **Server data.** `useResource` fetches a path with an abortable request and keeps the last good data while it reloads.

Booking form rules: a room is required, the date cannot be in the past or more than 60 days ahead, sessions run between 08:00 and 20:00, the end must be after the start and the length must be between 30 minutes and 4 hours. The client checks these first and the API checks them again. A clash with an existing booking comes back as `409` and the page shows who holds the slot instead of a generic error.

### Design system: Obsidian Cyber-Library

| Token | Value |
|---|---|
| Background | Obsidian `#090d16` blending into `#0f172a` with faint cyan and emerald aurora glows |
| Surfaces | Frosted glass: `backdrop-blur-xl bg-slate-900/60 border border-slate-800` (`glass` utility) |
| Accents | Cyan `#06b6d4` for interaction and emerald `#10b981` for availability |
| Typography | Fraunces for headings, Manrope for body and JetBrains Mono for ISBNs |
| Motion | Card lift on hover, press scale on buttons, staggered card entrance, route fade and shimmer skeletons. All disabled under `prefers-reduced-motion` |

Design tokens live in `client/tailwind.config.js` and the glass utilities, scrollbars and keyframes in `client/src/index.css`.

### Verification with Playwright MCP

The NestJS API on port 3000 and the Vite client on port 5173 were driven in Chromium against the seeded Supabase database.

| Check | Result |
|---|---|
| Initial render | 12 cards from the database, "16 titles", 5 genre pills with live counts |
| Debounce | Six keystrokes in 424ms produced exactly one `GET /books?search=hobbit` request, 446ms after the last key |
| Genre filter | Fantasy pill sent `genreId=3` and showed the 4 Fantasy titles |
| Sorting | Author then Z to A sent `sortBy=author&sortOrder=desc` and "Yuval Noah Harari" led across all 16 titles, not just the first page |
| Pagination | Page 2 requested `page=2&limit=12` and showed the remaining 4 titles |
| Navigation | Card click opened `/books/7` with full metadata. Back restored the filters |
| Empty state | A nonsense query showed "No books found" and Clear filters reset every control |
| Error state | With the API stopped the grid showed "Cannot reach the library server" and Try again recovered once it returned |
| Unknown book | `/books/99999` showed "Book not found" |
| Responsive | 1280px shows 4 columns and 375px shows 2 columns with no horizontal overflow |
| Reading list add and remove | Saving two cards set `aria-pressed`, moved the Navbar badge to 2 and wrote both books to `reading-list:guest`. Saving a book twice never duplicated it. Removing from the list and from the card updated the badge |
| Persistence | A full reload of `/reading-list` rebuilt the same two books and the badge from `localStorage` |
| Two step clear | The first click asked for confirmation and reverted after 4 seconds. The second click emptied the list and the storage slot |
| Protected route | Logged out, `/bookings` redirected to `/login` with a "Log in to continue" hint and no token was stored |
| Validation | An empty login showed inline errors without any request. A short password was blocked by the client. A wrong password showed "Invalid email or password." and a duplicate email showed "Email is already registered" on the email field |
| Register and JWT | A new account was created and signed in. The stored token decodes to the user id and the `PATRON` role with an `exp` claim. The Navbar showed the user badge and the visitor landed on the catalog |
| Guest merge | Two guest books moved into `reading-list:user:<id>` on register and the guest slot was emptied. A second login with one duplicate and one new guest book reported "1 guest book added" for a list of 3 |
| Redirect after login | Logging in from the `/bookings` redirect returned straight to `/bookings` |
| Session restore | A reload of `/bookings` stayed signed in. A forged token was rejected with `401` and the visitor was sent to `/login` |
| Logout | From `/bookings`, Log out went to `/` with the token cleared and the badge hidden |
| Booking form | An empty submit showed four errors. A past date and an end before the start were blocked. A valid request showed the confirmation with reference, summary and payload at 1280px and at 375px |
| Reviews | A temporary review on book 7 rendered with its rating and the reviewer name. The test data was deleted afterwards |
| Console | No errors apart from the ones provoked on purpose: refused connection, `401` and `409` responses |

| Loading skeleton | Empty state | Error state |
|---|---|---|
| ![Skeleton](docs/screenshots/loading-skeleton-desktop.png) | ![Empty](docs/screenshots/empty-state-desktop.png) | ![Error](docs/screenshots/error-state-desktop.png) |

| Book detail | Catalog on mobile | Detail on mobile |
|---|---|---|
| ![Detail](docs/screenshots/detail-desktop.png) | ![Catalog mobile](docs/screenshots/catalog-mobile.png) | ![Detail mobile](docs/screenshots/detail-mobile.png) |

| Reading list | Login | Guest merge |
|---|---|---|
| ![Reading list](docs/screenshots/reading-list-desktop.png) | ![Login](docs/screenshots/login-desktop.png) | ![Guest merge](docs/screenshots/guest-merge-desktop.png) |

| Space booking | Booking confirmation | Booking on mobile | Confirmation on mobile |
|---|---|---|---|
| ![Bookings](docs/screenshots/bookings-desktop.png) | ![Confirmation](docs/screenshots/booking-confirmation-desktop.png) | ![Bookings mobile](docs/screenshots/bookings-mobile.png) | ![Confirmation mobile](docs/screenshots/booking-confirmation-mobile.png) |

| Register on mobile |
|---|
| ![Register mobile](docs/screenshots/register-mobile.png) |

#### Week 5 verification

The same setup, plus the Jest suites and a Postman run against the live API.

| Check | Result |
|---|---|
| Unit tests | 119 tests in 10 suites pass. `fine-calculator.spec.ts` covers on time, early, 3 days late (30), a partial day, exactly 24 hours, 30 days, a custom rate, a zero rate, no mutation of inputs and invalid input |
| Build and lint | `npm run build` in `api/` and `client/` plus `npm run lint` in `client/` all finish clean |
| Postman | The Spaces and Bookings and Borrow Requests folders ran against the live API. Every status and body assertion passed |
| Patron borrow flow | Saving a book and pressing Request to borrow created a REQUESTED row. The button turned into the live status badge and the request appeared in the panel |
| Double booking | Booking Room A from 14:00 to 15:00 succeeded. Booking 14:30 to 15:30 showed "That slot is already taken" naming the existing slot while the browser logged one `409` |
| Concurrency | Three simultaneous identical booking requests returned one `201` and two `409` |
| Role boundary | A patron opening `/admin` saw "Librarian access only" and no Admin link. The same token got `403` from `/admin/*` |
| Librarian lifecycle | Approve, Mark borrowed (due date shown) and Mark returned worked from the console. Stock dropped on approval and returned on return |
| Fine | A loan backdated by 49 hours was marked OVERDUE by the sweep, showed "Returning now charges 30.00" and was charged 30.00 on return. A client body carrying `fineAmount` was ignored |
| Responsive | The console and booking pages at 375px had no horizontal overflow and the Admin tab appeared in the phone tab bar for librarians |
| Console | The only errors were the `409` provoked on purpose and one bug found during this run, a `dateStyle` plus `weekday` mix that made `Intl.DateTimeFormat` throw in the booking history. It was fixed before the commit |
| Cleanup | All test bookings and requests were deleted and every book's `availableCopies` matched `totalCopies` afterwards |

| Patron requests | Conflict notice | Booking confirmation |
|---|---|---|
| ![Borrow requests](docs/screenshots/borrow-requests-desktop.png) | ![Booking conflict](docs/screenshots/booking-conflict-desktop.png) | ![Confirmation](docs/screenshots/booking-confirmation-desktop.png) |

| Admin console | Admin bookings | Patron blocked | Admin on mobile |
|---|---|---|---|
| ![Admin console](docs/screenshots/admin-console-desktop.png) | ![Admin bookings](docs/screenshots/admin-bookings-desktop.png) | ![Forbidden](docs/screenshots/admin-forbidden-desktop.png) | ![Admin mobile](docs/screenshots/admin-console-mobile.png) |

#### Week 6 verification

| Check | Result |
|---|---|
| Unit tests | 135 tests in 11 suites pass, including the review rules and the availability shape |
| End to end tests | 90 tests in 5 suites drive the real `AppModule` through Supertest over an in memory database: `401` without a token, `403` on librarian routes, validation `400`, booking overlap `409`, the borrow lifecycle with exact stock, server side fines, one review per reader and the CORS allow list. No network and no production data |
| Mutation check | Six risky rules were broken on purpose (roles guard, admin guard, overlap check, fine rounding, review ownership, duplicate review mapping) and the suite failed each time |
| Postman | 106 requests and 148 assertions passed against the API, including the Reviews folder and the availability requests |
| Reviews | The rating summary shows the average with fractional star fill. The star picker is keyboard accessible and a second review of the same book is refused with `409`. Authors and librarians can delete |
| Calendar | The 7 day half hour grid marks booked slots, never exposes who booked them and a click on an open slot pre-fills the date and start time of the form |
| Responsive | Both features were checked at 1280px and 375px with no horizontal overflow and no unexpected console errors |

| Reviews | Rating summary | Review form on mobile |
|---|---|---|
| ![Reviews](docs/screenshots/reviews-desktop.png) | ![Summary](docs/screenshots/reviews-summary-desktop.png) | ![Review form mobile](docs/screenshots/reviews-form-mobile.png) |

| Weekly calendar | Calendar on mobile | Pre-filled form on mobile |
|---|---|---|
| ![Calendar](docs/screenshots/calendar-desktop.png) | ![Calendar mobile](docs/screenshots/calendar-mobile.png) | ![Prefill mobile](docs/screenshots/calendar-prefill-mobile.png) |

#### Live production audit

The deployed client and API were driven with Playwright MCP at 1280px and 375px. Every flow below passed with zero CORS errors and no unexpected console errors. The only logged errors were the `409`, `403` and `401` responses provoked on purpose. The audit rows were removed afterwards. The full table is in [DEPLOYMENT.md](DEPLOYMENT.md#live-audit-results).

| Area | Result |
|---|---|
| Deep link | `/books/7` and a reload on `/reading-list` load the app, so `vercel.json` works |
| Catalog | Debounced search sends one request and the genre filter returns the right books |
| Reviews | Post shows the average and the name, a duplicate answers `409` and delete answers `200` |
| Booking | The calendar click pre-fills the form, the booking is confirmed and an overlap answers `409` |
| Borrowing | Request, approve, borrow and return all work and the stock returns to normal |
| Access | A patron is blocked from `/admin` and the API answers `403` |
| CORS | Only the Vercel origin is allowed |

| Live review | Live conflict notice | Live librarian console |
|---|---|---|
| ![Live review](docs/screenshots/live-reviews-desktop.png) | ![Live conflict](docs/screenshots/live-booking-conflict.png) | ![Live admin](docs/screenshots/live-admin-lifecycle.png) |

| Live calendar on mobile |
|---|
| ![Live calendar mobile](docs/screenshots/live-calendar-mobile.png) |

### Known limitations

- Overdue status is applied by a sweep when a list is requested, not by a scheduled job. A cron task would keep it current without traffic.
- Fines are calculated and recorded but there is no payment flow and a librarian cannot waive one.
- The seeded demo accounts, including the librarian, work on the live site so reviewers can sign in. Change their passwords in the database before real members use it.
- Development and the live site share one Supabase project. A real deployment with members should use a separate production database.
- Study rooms are seeded and read only. There is no admin screen for adding rooms.
- Reading lists live in `localStorage` per browser. They are not synced to the backend, which was the optional stretch goal.
- The JWT is kept in `localStorage`, which is simple but readable by any script on the page. An httpOnly cookie would need a backend change.
- Registration needs two requests because the API returns no token on register. The login endpoint allows 5 requests per minute.

---

## Domain Model

```
  User (PATRON | LIBRARIAN)
   |
   | 1 ------ * Review * ------ 1
                                |
  Genre 1 --- * Book 1 ---------+
                  |
                  | 1 --- * BorrowRequest * --- 1 User
  Space 1 --- * Booking * --- 1 User
```

| Entity | Key Fields | Notes |
|---|---|---|
| `User` | `id`, `email`, `name`, `password`, `role`, timestamps | Role default: PATRON. `password` holds a bcrypt hash |
| `Genre` | `id`, `name`, `slug` | Unique slug for URL-safe lookups |
| `Book` | `id`, `title`, `author`, `isbn`, `coverImage`, `totalCopies`, `availableCopies`, `genreId`, timestamps | FK to Genre. `coverImage` is optional |
| `Review` | `id`, `rating`, `comment`, `bookId`, `userId`, timestamps | `rating` is 1 to 5. Unique on `(bookId, userId)` so each reader reviews a book once |
| `BorrowRequest` | `id`, `userId`, `bookId`, `bookTitle`, `bookAuthor`, `status`, `requestDate`, `dueDate`, `returnDate`, `fineAmount`, `updatedAt` | `status` is the `BorrowStatus` enum (REQUESTED, APPROVED, BORROWED, RETURNED, OVERDUE, CANCELLED). Title and author are snapshots. Indexed on `(userId, status)`, `status` and `bookId` |
| `Space` | `id`, `name` (unique), `kind`, `seats`, `floor`, `features` | Seeded study rooms |
| `Booking` | `id`, `userId`, `spaceId`, `date`, `startTime`, `endTime`, `status`, timestamps | `date` is a `@db.Date`. Times are `HH:MM` strings. `status` is the `BookingStatus` enum (CONFIRMED, CANCELLED). Indexed on `(spaceId, date, status)` for the overlap check |

---

## API Endpoints

All routes live at the root with no global prefix. Catalog write routes require `Authorization: Bearer <token>` from a `LIBRARIAN` account. The live base URL is `https://lib-management-system-api.onrender.com`.

| Method | Route | Access | Description |
|---|---|---|---|
| POST | `/auth/register` | Public | Create a patron account. Returns the user without the password |
| POST | `/auth/login` | Public | Returns `{ accessToken, user }` |
| GET | `/users/profile` | Any signed-in user | Returns the authenticated account |
| GET | `/genres` | Public | List genres with book counts |
| GET | `/genres/:id` | Public | Get one genre |
| POST | `/genres` | Librarian | Create a genre. The slug is derived from the name when omitted |
| PATCH | `/genres/:id` | Librarian | Update a genre |
| DELETE | `/genres/:id` | Librarian | Delete a genre. Blocked with `409` while it still has books |
| GET | `/books` | Public | List books. Query: `genreId`, `search`, `sortBy` (`title` or `author`, default `title`), `sortOrder` (`asc` or `desc`, default `asc`), `page` (default 1), `limit` (default 10, max 100). Ties always break on `id` so pages never overlap |
| GET | `/books/:id` | Public | Get one book with its genre and its reviews, newest first. Each review carries only the reviewer `name` |
| POST | `/books/:id/reviews` | Signed in | Review a book. Body `{ rating, comment? }` with `rating` 1 to 5 and `comment` up to 1000 characters. `404` unknown book, `409` when you already reviewed it |
| DELETE | `/reviews/:id` | Author or Librarian | Delete a review. Anyone else gets `403` |
| POST | `/books` | Librarian | Create a book. `availableCopies` starts equal to `totalCopies` |
| PATCH | `/books/:id` | Librarian | Update a book. Changing `totalCopies` shifts `availableCopies` by the same amount |
| DELETE | `/books/:id` | Librarian | Delete a book. Blocked with `409` while it has reviews or borrow records |
| POST | `/borrow-requests` | Signed in | Request a book. Body `{ bookId }`. Starts as REQUESTED. `404` unknown book, `409` no copies, duplicate open request or too many open requests |
| GET | `/borrow-requests` | Signed in | The caller's own requests, newest first |
| PATCH | `/borrow-requests/:id` | Signed in | Cancel your own request with `{ status: "CANCELLED" }`. Any other status is `403` |
| GET | `/admin/borrow-requests` | Librarian | Every request with the patron and book stock. Optional `status` filter |
| PATCH | `/admin/borrow-requests/:id` | Librarian | Move a request along the lifecycle. Body `{ status, loanDays? }`. Illegal moves are `409` |
| GET | `/spaces` | Public | List the study rooms |
| POST | `/bookings` | Signed in | Book a room. Body `{ spaceId, date, startTime, endTime }`. `409` on overlap, `400` on rule violations, `404` unknown room |
| GET | `/bookings/availability` | Public | Booked time ranges for one room and week. Query: `spaceId`, `weekStart` (`YYYY-MM-DD`). Returns `{ spaceId, weekStart, weekEnd, slots: [{ date, startTime, endTime }] }` and no personal data |
| GET | `/bookings` | Signed in | The caller's own bookings with the room |
| PATCH | `/bookings/:id/cancel` | Signed in | Cancel your own booking. `409` when already cancelled |
| GET | `/admin/bookings` | Librarian | Every booking with the room and the patron |
| PATCH | `/admin/bookings/:id/cancel` | Librarian | Cancel any booking |

`GET /books` returns a paginated envelope:

```json
{
  "data": [{ "id": 1, "title": "Dune", "genre": { "id": 1, "name": "Science Fiction" } }],
  "meta": { "total": 16, "page": 1, "limit": 10, "totalPages": 2 }
}
```

Error mapping: `400` validation or malformed id, `401` missing or invalid token, `403` wrong role, `404` unknown resource, `409` duplicate email, ISBN or genre, a booking overlap or an illegal borrow transition and `429` rate limit exceeded.

---

## Repository Structure

The important directories, with files left out except the root files. The complete file by file tree, with a note on every tracked file, lives in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#repository-tree).

```
library-management-system/
|
|-- .gitignore                         Ignored paths: env files, build output and dependencies
|-- CONTRIBUTIONS.md                   Solo contribution log for Weeks 1 to 6
|-- DEPLOYMENT.md                      Render and Vercel steps, environment variables and issue log
|-- LICENSE                            MIT license
|-- README.md                          This file
|
|-- api/                               NestJS 12 application with its own package.json
|   |-- prisma/                        schema.prisma and the idempotent seed.ts
|   |   +-- migrations/                Ordered SQL migrations and the lock file
|   |-- src/                           Application code, one folder per feature module, plus app.setup.ts (validation and CORS shared with the tests)
|   |   |-- auth/                      Register, login, JWT strategy and role guards
|   |   |-- bookings/                  Study spaces, conflict checked bookings and time rules
|   |   |-- books/                     Book CRUD, search, filters and pagination
|   |   |-- borrow-requests/           Borrow lifecycle, stock transactions and calculateFine
|   |   |-- common/                    Shared pipes and transforms
|   |   |-- genres/                    Genre CRUD with slugs
|   |   |-- prisma/                    PrismaService and the error helper
|   |   |-- reviews/                   One review per reader, with delete rights
|   |   +-- users/                     Profile route and the password free select
|   +-- test/                          Supertest e2e suites, the in memory FakePrisma and the Jest config
|
|-- client/                            React 19, Vite and Tailwind v4 single page app
|   |-- vercel.json                    Single page app rewrite so deep links survive a refresh
|   |-- public/                        Static assets such as the favicon
|   +-- src/                           React source, one folder per concern
|       |-- components/                Reusable UI: navigation, forms, cards and admin lists
|       |-- context/                   Auth and reading list state
|       |-- lib/                       API client, storage, validation, booking, review and calendar helpers
|       +-- pages/                     One component per route
|
+-- docs/                              ARCHITECTURE.md and the Postman collection
    +-- screenshots/                   Playwright verification captures
```

---

## Prerequisites

- Node.js 20.19 or higher
- npm 9 or higher
- A PostgreSQL database (local or hosted, for example Neon, Supabase or Railway)

---

## Setup

### 1. Clone the repository

```bash
git clone https://github.com/JDILEMMAX/library-management-system.git
cd library-management-system
```

### 2. Configure environment

```bash
cp api/.env.example api/.env
```

Fill in `api/.env` with real values. See the table below.

### 3. Install dependencies

```bash
cd api
npm install
```

### 4. Generate the Prisma client

```bash
npx prisma generate
```

### 5. Apply database migrations

```bash
npx prisma migrate dev
```

The latest migration is `add_review_unique_per_reader`. Use `npx prisma migrate deploy` instead on a shared or production database.

### 6. Seed the database

Inserts 5 genres, 16 books, 5 study spaces and two test accounts. Safe to re-run:

```bash
npx prisma db seed
```

### 7. Start the development server

```bash
npm run start:dev
```

The API is available at `http://localhost:3000`.

### 8. Verify

```bash
npm run build
npm test
npm run test:e2e
```

`npm test` runs the unit and HTTP level suites against a mocked database. `npm run test:e2e` runs the Supertest suites against an in memory fake, so neither needs a connection or touches real data.

### 9. Run the client

In a second terminal:

```bash
cd client
cp .env.example .env
npm install
npm run dev
```

The catalog is available at `http://localhost:5173`. The API must be running on `http://localhost:3000` (or whatever `VITE_API_URL` points at). Check the client with `npm run lint` and `npm run build`.

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string used by the running API (pooled) |
| `DIRECT_URL` | Yes | Direct or session-mode connection string used by Prisma migrations |
| `JWT_SECRET` | Yes | Secret that signs and verifies tokens. The API refuses to start without it. Generate one with `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `PORT` | No | HTTP port. Defaults to `3000`. Render sets it for you |
| `CLIENT_ORIGIN` | Production | Comma separated web origins allowed to call the API, for example `https://lib-management-system-client.vercel.app`. Unset allows every origin, which is for local development only |
| `SEED_LIBRARIAN_PASSWORD` | Production seed only | Overrides the development librarian password |
| `SEED_PATRON_PASSWORD` | Production seed only | Overrides the development patron password |

The `api/.env` file is Git-ignored. Never commit it. Use `api/.env.example` as the source of truth for required variables.

Client variable, set in `client/.env` (Git-ignored) with `client/.env.example` as the template:

| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | Yes | Base URL of the NestJS API, for example `http://localhost:3000`. Only this value changes between local and production. On Vercel it is `https://lib-management-system-api.onrender.com` |

### Seeded test accounts

| Role | Email | Development password |
|---|---|---|
| `LIBRARIAN` | `librarian@example.com` | `Librarian#2026` |
| `PATRON` | `patron@example.com` | `Patron#2026` |

These passwords are for local development only. When `NODE_ENV=production` the seed refuses to run without the `SEED_*_PASSWORD` variables. Re-running the seed never overwrites an existing password.

---

## Testing the API with Postman

1. Import `docs/postman_collection.json`.
2. Start the API and seed the database.
3. Run the folders in order: Health, Auth, Users, Genres, Books, Reviews, Spaces and Bookings then Borrow Requests. Login requests store the tokens and create requests store the ids that later requests use.

Each request carries test scripts that assert the status code and the main security properties, for example that a patron receives `403` on a write route and that no response contains a password.

The Week 5 folders assert the overlap `409`, the back to back booking that is allowed, each validation `400`, ownership `404`, the full borrow lifecycle with the stock arithmetic before and after plus the rule that a client supplied `fineAmount` is ignored. The booking date is generated in a pre-request script so reruns never meet old data. Both folders clean up after themselves.

The Week 6 additions cover the Reviews folder (create, `409` duplicate, validation, ownership and librarian delete) and the public availability requests, bringing the collection to 106 requests. To run it against the live API set the `baseUrl` collection variable to `https://lib-management-system-api.onrender.com`.

The login route allows 5 requests per minute. Re-running the whole collection within a minute can return `429`, which is the rate limiter working as intended.

---

## Schema Decisions

### Why `Book` references `Genre` via a foreign key rather than embedding

The schema places genre data in its own `Genre` table and links each `Book` row to it through a `genreId` integer foreign key. This is a deliberate application of Third Normal Form (3NF) normalization. The reasoning follows three axes:

**Avoiding update anomalies**

If genre data were embedded directly inside each book row - as a plain string column or a JSON blob - then correcting a genre name (for example changing "Sci-Fi" to "Science Fiction") would require a bulk update touching every book row that held that value. With a separate `Genre` table, a single `UPDATE genres SET name = 'Science Fiction' WHERE id = 1` propagates the change to all related books instantly, because books hold only the reference (`genreId`), not the data itself.

**Referential integrity**

The foreign key constraint means the database engine guarantees that no `Book` row can reference a `genreId` that does not exist in the `Genre` table. Embedding a genre string provides no such guarantee: two books could store "sci-fi" and "Sci-Fi" and "science fiction" as three separate values with no enforcement that they represent the same concept.

**Indexed relational queries**

Because `genreId` is a typed integer foreign key, PostgreSQL can index it and answer queries like "give me all books in genre 3" via an efficient index scan. Filtering on an embedded string requires a full table scan or a more expensive expression index. Joining `books` to `genres` on an integer key is one of the most optimized operations a relational database performs.

**Contrast with document database embedding**

In a document database such as MongoDB, embedding the genre object inside each book document is a common and often correct pattern. Document stores are optimized for fetching a complete document in one read: if the application almost always needs the genre name together with the book, embedding avoids a join. The tradeoff is that updating the genre name requires a multi-document write. There is no built-in referential integrity. For a library system where genres are shared reference data that changes independently of books, a relational foreign key is the more appropriate model. The normalized design also makes it straightforward to add genre-level metadata (description, parent category, display order) without altering the `Book` table at all.

**How modeling in Prisma felt different from a document database**

The biggest difference was where the rules live. In Prisma I declared the `Book` to `Genre` relation once in `schema.prisma` and the database itself then enforced it. When the API receives a `genreId` that does not exist, PostgreSQL rejects the insert with a foreign key error that the service maps to a clean `400`. Deleting a genre that still owns books is refused the same way and becomes a `409`. In a document database I would have had to decide up front between embedding and referencing, then write that integrity logic by hand in application code and accept that nothing below it would catch a mistake. The relational model also paid off on the read side: `include: { genre: true }` returns the genre with each book from a single normalized source, whereas embedded documents would have forced me to rewrite every affected book whenever a genre was renamed.

---

<div align="center">

[Jesse Vincent](https://github.com/JDILEMMAX) - Power Learn Project - Exclusive SE Cohort 2026

</div>
