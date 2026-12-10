# Architecture Deep Dive

The full technical reference for the Library Management System. The root [README](../README.md) holds the overview, the system diagram, the API table and the setup steps. This document holds everything underneath: how the transactional core behaves, how the React client is composed and what every tracked file in `api/`, `client/` and `docs/` is for.

## Contents

1. [Borrow lifecycle at a glance](#borrow-lifecycle-at-a-glance)
2. [Booking conflict sequence](#booking-conflict-sequence)
3. [Weekly calendar data flow](#weekly-calendar-data-flow)
4. [Review rules](#review-rules)
5. [Transactional core](#transactional-core)
6. [Persistence and pooling](#persistence-and-pooling)
7. [Test architecture](#test-architecture)
8. [Client component composition](#client-component-composition)
9. [Client state architecture](#client-state-architecture)
10. [Client data flow decisions](#client-data-flow-decisions)
11. [Repository tree](#repository-tree)

---

## Borrow lifecycle at a glance

Every arrow is a single `prisma.$transaction` guarded on the current status. Any move not drawn here is answered with `409`.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> REQUESTED: patron requests
    REQUESTED --> APPROVED: librarian approves (copy held)
    REQUESTED --> CANCELLED: decline or patron cancel
    APPROVED --> BORROWED: librarian hands over (dueDate set)
    APPROVED --> CANCELLED: cancel (copy released)
    BORROWED --> RETURNED: return (fine computed, copy released)
    BORROWED --> OVERDUE: sweep finds dueDate passed
    OVERDUE --> RETURNED: return (fine computed, copy released)
    RETURNED --> [*]
    CANCELLED --> [*]
```

## Booking conflict sequence

Two patrons asking for overlapping slots at the same instant: the advisory lock makes them take turns, so exactly one wins.

```mermaid
sequenceDiagram
    autonumber
    participant A as Patron A
    participant B as Patron B
    participant S as BookingsService
    participant DB as PostgreSQL

    A->>S: POST /bookings (Room A 14:00 to 15:00)
    B->>S: POST /bookings (Room A 14:30 to 15:30)
    S->>DB: BEGIN then pg_advisory_xact_lock(space 1) for A
    Note over S,DB: B waits for the same lock
    S->>DB: findFirst CONFIRMED overlap (existing start before new end and existing end after new start)
    DB-->>S: none
    S->>DB: INSERT booking then COMMIT (lock released)
    S-->>A: 201 Created
    S->>DB: lock acquired for B, findFirst overlap
    DB-->>S: A's 14:00 to 15:00 booking
    S-->>B: 409 Conflict naming the 14:00 to 15:00 slot
```

## Weekly calendar data flow

The calendar on `/bookings` is a view over one public read. It never writes: a click only fills the same form, so the conflict check and the advisory lock above stay the single source of truth.

```mermaid
sequenceDiagram
    autonumber
    participant P as SpaceBookingPage
    participant C as WeeklyCalendar
    participant S as BookingsService
    participant DB as PostgreSQL

    P->>S: GET /bookings/availability (spaceId, weekStart)
    S->>DB: confirmed bookings of that room from weekStart for 7 days, selecting only date, startTime and endTime
    DB-->>S: rows
    S-->>P: slots with no user id, name, email or booking id
    P->>C: slots, chosen week and the form values
    Note over C: buildDay marks every half hour open, booked, past or beyond the 60 day window
    C-->>P: click on an open cell gives date, startTime and endTime
    P->>P: fills the form and scrolls to it
    P->>S: POST /bookings (overlap check and lock as before)
    S-->>P: 201 or 409, then the grid reloads either way
```

- **Privacy by construction.** The service uses an explicit `select` of three columns, so even a future column on `Booking` cannot leak through this route. The route is public, like `GET /spaces`.
- **The grid is conservative.** A half hour that any booked range touches counts as booked, so a click never suggests a slot the server would refuse. A 09:15 to 09:45 booking blocks both the 09:00 and the 09:30 cells.
- **Suggested length.** A click proposes one hour and shortens it to stop at the next booked or closed cell. The patron can still edit the times in the form.
- **Stale grids are harmless.** If someone books a slot after the grid loaded, the submit answers `409` with the clashing range and the grid reloads to show it.
- **Week navigation** is limited to the 60 day booking window. Picking a date in the form moves the grid to that week.

## Review rules

One review per reader per book, enforced by a unique `(bookId, userId)` index so a double click or a race cannot create two rows. Reading reviews stays public through `GET /books/:id`, which exposes the reviewer name and nothing else.

```mermaid
flowchart TD
    Post["POST /books/:id/reviews"] --> Auth{"Valid JWT"}
    Auth -- no --> R401["401"]
    Auth -- yes --> Body{"Integer rating 1 to 5 and comment up to 1000 characters"}
    Body -- no --> R400["400"]
    Body -- yes --> Book{"Book exists"}
    Book -- no --> R404["404"]
    Book -- yes --> Insert["INSERT with bookId from the route and userId from the token"]
    Insert --> Unique{"Unique index on bookId and userId"}
    Unique -- taken --> R409["409"]
    Unique -- free --> R201["201 with the reviewer name only"]

    Del["DELETE /reviews/:id"] --> Found{"Review exists"}
    Found -- no --> D404["404"]
    Found -- yes --> Owner{"Author or LIBRARIAN"}
    Owner -- no --> D403["403"]
    Owner -- yes --> D200["200"]

    classDef ok fill:#064e3b,stroke:#10b981,color:#fff;
    classDef bad fill:#4c0519,stroke:#f43f5e,color:#fff;
    class R201,D200 ok;
    class R401,R400,R404,R409,D404,D403 bad;
```

The client mirrors the rules before sending anything (`lib/reviews.js`): a rating is required and a comment is capped at 1000 characters. Posting or deleting edits the loaded book in place, so the average and the breakdown update without a reload.

---

## Transactional core

**Borrow lifecycle.** The allowed moves live in one `TRANSITIONS` map in `borrow-requests.service.ts` and are drawn in the state diagram at the top of this document. Anything else returns `409`.

| Move | Who | Effect inside the transaction |
|---|---|---|
| REQUESTED to APPROVED | Librarian | Holds a copy: `availableCopies` goes down by one. A guarded `updateMany` (`availableCopies > 0`) refuses when the shelf is empty |
| APPROVED to BORROWED | Librarian | Sets `dueDate` to today plus `loanDays` (default 14, allowed 1 to 60) |
| BORROWED or OVERDUE to RETURNED | Librarian | Sets `returnDate`, computes `fineAmount` with `calculateFine` and gives the copy back |
| REQUESTED or APPROVED to CANCELLED | Librarian or the owner through `PATCH /borrow-requests/:id` | A cancel from APPROVED gives the held copy back |
| BORROWED to OVERDUE | Automatic | A sweep before every list call marks loans that are past due. Returning still works from either state |

- **Atomic and race safe.** Each move is one `prisma.$transaction` whose status change is an `updateMany` filtered on the current status. If two librarians act on the same request, the second finds zero rows and gets `409`, so stock can never be credited or debited twice.
- **Fines are server side only.** `calculateFine(dueDate, returnDate, ratePerDay = 10)` returns the whole days late (rounded up) times the rate. On time it returns `0`. `fineAmount`, `dueDate`, `returnDate` and `userId` in a request body are stripped by the whitelist pipe.
- **Snapshots.** A request stores `bookTitle` and `bookAuthor` when it is created, so history stays readable if the book is edited later.
- **Limits.** A patron can hold at most 5 open requests and only one open request per book.
- **Ownership.** A patron can only cancel their own request. Someone else's request answers `404`, so ids are not revealed.

**Booking conflicts.** Times are `HH:MM` strings. A new slot clashes with an existing CONFIRMED slot in the same room on the same date when `existing.startTime < new.endTime && existing.endTime > new.startTime`. A booking that starts exactly when another ends is allowed. The check and the insert run in one transaction that first takes a per room `pg_advisory_xact_lock`, so two simultaneous requests for the same slot cannot both pass the check. Three parallel identical requests produced one `201` and two `409`. Cancelled bookings never block a slot.

Booking rules (`bookings/booking-rules.ts`): open 08:00 to 20:00, 30 minutes to 4 hours, up to 60 days ahead. A date counts as past only once it has ended in every time zone, so a visitor far ahead of the server clock is never rejected for booking "today".

---

## Persistence and pooling

| Concern | Choice | Why |
|---|---|---|
| Runtime connection | `DATABASE_URL` through the Supavisor transaction pooler on port 6543 with `pgbouncer=true` | Many short queries share few server connections. Prisma disables prepared statements in this mode |
| Migration connection | `DIRECT_URL` through the Supavisor session pooler on port 5432 | `prisma migrate` needs a session, which the transaction pooler cannot give |
| Interactive transactions | `prisma.$transaction` with `maxWait` 10 s and `timeout` 20 s | The hosted database is a network hop away, so the default 5 s window is too tight for a transaction with several round trips |
| Advisory locks | `pg_advisory_xact_lock(5001, spaceId)` | The lock is scoped to the transaction, so it is released on commit or rollback and stays valid in transaction pooling mode |
| Seed | `prisma/seed.ts`, upserts only | Safe to run any number of times. Genres, books and spaces are upserted by a natural key and accounts are never overwritten |

---

## Test architecture

Two layers, neither needs a database, a `.env` file or the internet.

```mermaid
flowchart LR
    subgraph Unit ["npm test: 11 suites, 135 tests"]
        Spec["*.spec.ts"] --> Svc["One service or pure function"]
        Svc --> Mock[("PrismaService mock with jest.fn")]
    end

    subgraph E2E ["npm run test:e2e: 5 suites, 90 tests"]
        ST["Supertest"] --> App["Real AppModule: throttler, JwtAuthGuard, RolesGuard, ValidationPipe, controllers, services"]
        App --> Fake[("FakePrisma: in memory tables with filters, relations, unique keys and foreign keys")]
    end

    classDef store fill:#1e1b4b,stroke:#818cf8,color:#fff;
    class Mock,Fake store;
```

| Layer | Where | What it proves |
|---|---|---|
| Unit | `api/src/**/*.spec.ts` | A service decision in isolation: fine maths, booking window rules, borrow transitions, review rules, availability shape and the role guard |
| End to end | `api/test/*.e2e-spec.ts` | The whole request chain: `401` without a token, `403` for a patron on librarian routes, validation `400`, booking overlap `409`, the full borrow lifecycle with exact stock, fines from the server clock and one review per reader |

- **One bootstrap for both worlds.** `src/app.setup.ts` (`configureApp`) holds the global `ValidationPipe` and CORS, restricted to the origins in `CLIENT_ORIGIN` when it is set. `main.ts` and the e2e app factory both call it, so the tested chain is the one that runs in production.
- **A fake with real semantics.** `test/support/fake-prisma.ts` honours `where` operators, `orderBy`, `select` and `include` projections, unique constraints (`P2002`) and foreign keys (`P2003`). The review duplicate rule and the ISBN rule are therefore exercised through the same error codes PostgreSQL produces.
- **The tests bite.** Each risky rule was broken on purpose and the suite failed every time: the roles guard removed from a write route, the admin guard removed, the overlap test loosened from `<` to `<=`, the fine rounded down instead of up, the review ownership check removed and the duplicate review mapping removed.
- **Known limit.** The fake runs one request at a time, so it cannot prove the advisory lock under real concurrency. That guarantee was verified against PostgreSQL with three parallel identical requests in Week 5 (one `201`, two `409`).

---

## Client component composition

```
main.jsx                BrowserRouter wraps the app
  App.jsx               AuthProvider > ReadingListProvider > AppShell
    Navbar              links, reading list count badge, auth controls, phone tab bar
    MergeNotice         toast shown after a guest list is merged on login
    Routes (animated route transitions)
      HomePage          owns search, genreId, sortBy, sortOrder and page
        SearchBar       controlled input, 400ms debounce with clearTimeout cleanup
        GenreFilter     animated pills fed by GET /genres
        SortControls    title or author toggle plus A to Z direction
        BookGrid        GET /books with genreId, search, sortBy, sortOrder, page and limit
          BookCard      one book, rendered with key={book.id}, with a SaveButton
          BookCardSkeleton  placeholders keyed skeleton-slot
          StateMessage  error and empty states
      BookDetail        GET /books/:id, reads the id with useParams(), SaveButton, reviews
        ReviewsSection  rating summary, review form, review list with delete or moderate
          Stars         read only stars with fractional fill
          StarPicker    radio group of five interactive stars
      ReadingListPage   saved books with remove and a two step clear, BorrowButton per book
        BorrowRequestsPanel  GET /borrow-requests with StatusBadge, fine and cancel
      LoginPage         AuthLayout, FormField, PasswordField
      RegisterPage      AuthLayout, FormField, PasswordField, strength meter
      ProtectedRoute    guards SpaceBookingPage and, with role="LIBRARIAN", AdminPage
        SpaceBookingPage  GET /spaces, POST /bookings, conflict notice, confirmation panel
          WeeklyCalendar  GET /bookings/availability, 7 day grid that pre-fills the form
          BookingHistory  GET /bookings with cancel
        AdminPage       stats, tabs and a refresh button
          AdminBorrowRequests  status filters, approve, mark borrowed, mark returned, decline
          AdminBookings        status and room filters, cancel
```

---

## Client state architecture

| Piece | File | Responsibility |
|---|---|---|
| Reading list reducer | `context/ReadingListContext.jsx` | `ADD_BOOK` (ignores duplicates), `REMOVE_BOOK`, `CLEAR_LIST` and an internal `HYDRATE`. A persistence effect writes every change to `localStorage` and the initial state is read from it. A `storage` listener keeps several tabs in sync |
| Auth state machine | `context/AuthContext.jsx` | `guest`, `checking` and `authenticated`. The JWT lives in `localStorage` under `library-auth-token`. A stored token is confirmed with `GET /users/profile` on load and dropped on `401` or when it has expired. Exposes `login`, `register`, `logout` and the merge notice |
| Route guard | `components/ProtectedRoute.jsx` | Redirects to `/login` and passes the intended location in router state. Shows a short "Checking your session" panel while a stored token is verified. With a `role` prop it also shows a "no access" panel to signed in visitors of the wrong role |
| Storage helpers | `lib/readingListStorage.js` | Per owner slots, input sanitising and the guest merge |
| Booking rules | `lib/booking.js` | The pure `validateBooking(form, now, spaces)` function. Rooms now come from `GET /spaces` |
| Server data | `lib/useResource.js` | GET a path with an optional token. Keeps the last good data during a reload, aborts superseded requests and exposes `reload` |
| Borrow helpers | `lib/borrow.js` | Open statuses, fine estimate for the late banner and due date wording |
| Calendar helpers | `lib/calendar.js` | Pure functions: Monday of a week, the 24 half hour rows, `buildDay` classification and `suggestRange` for a click |
| Review helpers | `lib/reviews.js` | `summarizeReviews` (average, count, per star tally) and `validateReview` mirroring the API rules |

How the pieces fit together:

- **One reading list per owner.** The list is stored under `reading-list:guest` or `reading-list:user:<id>`. The user id comes from the token payload, so the correct list renders on the first paint after a reload. When the owner changes, the provider swaps lists during render, which avoids a flash of the previous owner's books.
- **Guest merge on login.** Before the auth state flips, `login` calls `mergeGuestList(userId)`. It appends guest books that the account does not already hold, empties the guest slot so nothing is merged twice and reports how many were added. `MergeNotice` shows that count.
- **Registration.** `POST /auth/register` returns the user but no token, so the client follows it with a login using the same credentials. If that second step fails the visitor lands on the login form with a notice.
- **Errors.** `parseAuthError` maps `400` validation messages onto their fields, `409` onto the email field, `401` to a general message and network and `429` failures to their own copy.
- **Frontend protection is a convenience only.** The API guards verify the signature and role on every request.
- **Logout** runs in one transition together with the navigation to `/`, so a protected page never gets the chance to redirect to `/login` first. A user's list stays in storage for the next login but is hidden once they log out.

Booking form rules: a room is required, the date cannot be in the past or more than 60 days ahead, sessions run between 08:00 and 20:00, the end must be after the start and the length must be between 30 minutes and 4 hours. The client checks these first and the API checks them again. A clash with an existing booking comes back as `409` and the page shows who holds the slot instead of a generic error.

---

## Client data flow decisions

- **State is lifted to `HomePage`.** `SearchBar` reports changes upward through `onSearch` and `BookGrid` receives plain props, so neither child knows the other exists.
- **Debounce.** Each keystroke cancels the previous 400ms timer in the effect cleanup, so only a pause in typing triggers a request.
- **No stale responses.** Every fetch is tied to an `AbortController` that the effect cleanup aborts. A slow earlier response can never overwrite newer results.
- **Derived loading state.** A request key decides whether the stored result is current. The grid keeps the previous results dimmed with an "Updating" hint instead of flashing back to skeletons on every keystroke.
- **Filters survive navigation.** `HomePage` mirrors its filters into `sessionStorage`, so the Back button returns to the same filtered view. The genre tag on a book page jumps to the catalog filtered by that genre.
- **Distinct failure modes.** Network failure, rate limiting, server error and unknown book each get their own message with a retry action.

---

## Repository tree

Every file tracked by Git under `api/`, `client/` and `docs/` appears below. Build output (`dist/`), `node_modules/`, `.env` files and the local `misc/` folder are ignored by `.gitignore` and are not part of the repository.

```
library-management-system/
|
|-- .gitignore
|-- LICENSE
|-- README.md                          Project overview and setup
|-- CONTRIBUTIONS.md                   Solo contribution log for Weeks 1 to 6
|-- DEPLOYMENT.md                      Render and Vercel steps, environment variables and issue log
|
|-- docs/
|   |-- ARCHITECTURE.md                Deep dive: diagrams, component and transactional breakdowns and this tree
|   |-- postman_collection.json        106 requests covering every endpoint with test scripts
|   +-- screenshots/                   Playwright verification captures
|       |-- admin-bookings-desktop.png
|       |-- admin-console-desktop.png
|       |-- admin-console-mobile.png
|       |-- admin-forbidden-desktop.png
|       |-- booking-confirmation-desktop.png
|       |-- booking-confirmation-mobile.png
|       |-- booking-conflict-desktop.png
|       |-- bookings-desktop.png
|       |-- bookings-mobile.png
|       |-- borrow-requests-desktop.png
|       |-- calendar-desktop.png
|       |-- calendar-mobile.png
|       |-- calendar-prefill-mobile.png
|       |-- catalog-desktop.png
|       |-- catalog-mobile.png
|       |-- detail-desktop.png
|       |-- detail-mobile.png
|       |-- empty-state-desktop.png
|       |-- error-state-desktop.png
|       |-- guest-merge-desktop.png
|       |-- loading-skeleton-desktop.png
|       |-- login-desktop.png
|       |-- reading-list-desktop.png
|       |-- register-mobile.png
|       |-- reviews-desktop.png
|       |-- reviews-form-mobile.png
|       +-- reviews-summary-desktop.png
|
|-- client/                            React 19 + Vite + Tailwind v4 front end
|   |-- .env.example                   VITE_API_URL template
|   |-- .gitignore
|   |-- README.md                      Client quick start
|   |-- eslint.config.js               ESLint with React hooks rules
|   |-- index.html                     HTML shell and font links
|   |-- package.json                   Dependencies and scripts
|   |-- package-lock.json              Lockfile
|   |-- tailwind.config.js             Obsidian palette, fonts, shadows and animations
|   |-- vercel.json                    Single page app rewrite so deep links survive a refresh
|   |-- vite.config.js                 React and Tailwind plugins
|   |-- public/
|   |   +-- favicon.svg
|   +-- src/
|       |-- main.jsx                   BrowserRouter wraps App
|       |-- App.jsx                    Providers and the route table
|       |-- index.css                  Tailwind import, glass utilities and scrollbars
|       |-- context/
|       |   |-- AuthContext.jsx        JWT state machine: login, register, logout and guest merge
|       |   +-- ReadingListContext.jsx Reducer with ADD_BOOK, REMOVE_BOOK and CLEAR_LIST persisted to localStorage
|       |-- pages/
|       |   |-- HomePage.jsx           Lifted filter state and catalog layout
|       |   |-- AdminPage.jsx          Librarian console: stats, borrow requests and bookings
|       |   |-- BookDetail.jsx         GET /books/:id detail view with the reviews section
|       |   |-- LoginPage.jsx          Controlled login form
|       |   |-- RegisterPage.jsx       Controlled register form with strength meter
|       |   |-- ReadingListPage.jsx    Saved books with borrow requests, remove and clear
|       |   |-- SpaceBookingPage.jsx   Protected live booking form with conflict notice, history and the weekly calendar
|       |   +-- NotFound.jsx
|       |-- components/
|       |   |-- AdminBookings.jsx      Librarian booking list with filters and cancel
|       |   |-- AdminBorrowRequests.jsx Librarian request list with the lifecycle actions
|       |   |-- BookingHistory.jsx     The patron's own bookings with cancel
|       |   |-- BorrowButton.jsx       Request to borrow, then the live status
|       |   |-- BorrowRequestsPanel.jsx The patron's own requests with status and fine
|       |   |-- Navbar.jsx             Links, reading list badge, auth controls and phone tab bar
|       |   |-- ProtectedRoute.jsx     Redirects to /login and can require a role
|       |   |-- ReviewsSection.jsx     Rating summary, review form and review list with delete or moderate
|       |   |-- StarPicker.jsx         Radio group of five interactive stars
|       |   |-- Stars.jsx              Read only stars with fractional fill
|       |   |-- WeeklyCalendar.jsx     7 day half hour availability grid for one room
|       |   |-- MergeNotice.jsx        Toast for the guest list merge
|       |   |-- SaveButton.jsx         Save to Reading List and Saved toggle
|       |   |-- AuthLayout.jsx         Shell for the login and register pages
|       |   |-- FormField.jsx          Glass input and select with inline errors
|       |   |-- PasswordField.jsx      Password input with reveal toggle
|       |   |-- SearchBar.jsx          400ms debounced search
|       |   |-- GenreFilter.jsx        Animated genre pills
|       |   |-- SortControls.jsx       Title or author sort with direction toggle
|       |   |-- BookGrid.jsx           GET /books with loading, error and empty states
|       |   |-- BookCard.jsx           One book linking to /books/:id
|       |   |-- BookCardSkeleton.jsx   Shimmering loading card
|       |   |-- BookCover.jsx          Cover image or generated gradient jacket
|       |   |-- AvailabilityPill.jsx   Stock status badge
|       |   |-- StateMessage.jsx       Shared error and empty panel
|       |   +-- StatusBadge.jsx        Colored badge for borrow and booking statuses
|       +-- lib/
|           |-- api.js                 API base URL, auth config and error classification
|           |-- book.js                Cover themes, availability and date helpers
|           |-- booking.js             Booking validation
|           |-- calendar.js            Week maths, half hour classification and click suggestions
|           |-- borrow.js              Open statuses, fine estimate and due date wording
|           |-- filters.js             Filter persistence and defaults
|           |-- jwt.js                 Token decode, expiry check and storage
|           |-- readingListStorage.js  Per owner list storage and guest merge
|           |-- reviews.js             Rating summary maths and review validation
|           |-- useResource.js         GET hook with abort and reload
|           +-- validation.js          Login and register rules
|
+-- api/                               NestJS application
    |-- .env.example                   Sanitized environment template
    |-- .gitattributes                 Line ending rules
    |-- .oxlintrc.json                 Linting configuration
    |-- .prettierrc                    Formatter configuration
    |-- AGENTS.md                      AI agent guidelines
    |-- README.md                      NestJS default README
    |-- jest.config.ts                 Jest unit test configuration
    |-- nest-cli.json                  NestJS CLI build settings
    |-- package.json                   Dependencies and prisma seed script
    |-- package-lock.json              Lockfile
    |-- tsconfig.json                  TypeScript compiler options
    |-- tsconfig.build.json            Build specific TS overrides
    |
    |-- prisma/
    |   |-- schema.prisma              Enums, User, Genre, Book, Review, BorrowRequest, Space, Booking
    |   |-- seed.ts                    Idempotent seed: genres, books, study spaces and test accounts
    |   +-- migrations/
    |       |-- migration_lock.toml
    |       |-- 20261116235746_init/
    |       |   +-- migration.sql
    |       |-- 20261203145407_add_user_password_and_book_cover/
    |       |   +-- migration.sql
    |       |-- 20261207114237_add_borrows_and_bookings/
    |       |   +-- migration.sql
    |       +-- 20261210120000_add_review_unique_per_reader/
    |           +-- migration.sql          Unique index on (bookId, userId)
    |
    |-- src/
    |   |-- main.ts                    Bootstrap: creates the app, applies configureApp and listens
    |   |-- app.setup.ts               configureApp: ValidationPipe and CORS shared with the e2e tests
    |   |-- app.module.ts              Root module: config, throttler and feature modules
    |   |-- app.controller.ts          Root controller
    |   |-- app.service.ts             Root service
    |   |-- app.controller.spec.ts     Root controller test
    |   |-- app.http.spec.ts           HTTP level tests: guards, validation and throttling
    |   |
    |   |-- auth/
    |   |   |-- auth.module.ts         Passport and JwtModule wiring
    |   |   |-- auth.controller.ts     POST /auth/register and /auth/login
    |   |   |-- auth.service.ts        bcrypt hashing and token issuing
    |   |   |-- auth.service.spec.ts
    |   |   |-- auth.constants.ts      Salt rounds, token lifetime and metadata key
    |   |   |-- authenticated-user.ts  JwtPayload and request types
    |   |   |-- jwt.strategy.ts        Token verification using JWT_SECRET
    |   |   |-- jwt-auth.guard.ts      AuthGuard('jwt')
    |   |   |-- roles.decorator.ts     @Roles()
    |   |   |-- roles.guard.ts         Checks req.user.role against @Roles()
    |   |   |-- roles.guard.spec.ts
    |   |   +-- dto/
    |   |       |-- register.dto.ts
    |   |       +-- login.dto.ts
    |   |
    |   |-- users/
    |   |   |-- users.module.ts
    |   |   |-- users.controller.ts    GET /users/profile
    |   |   |-- users.service.ts
    |   |   +-- user.select.ts         Password-free select allowlist
    |   |
    |   |-- genres/
    |   |   |-- genres.module.ts
    |   |   |-- genres.controller.ts
    |   |   |-- genres.service.ts
    |   |   |-- genres.service.spec.ts
    |   |   |-- slugify.ts
    |   |   +-- dto/
    |   |       |-- create-genre.dto.ts
    |   |       +-- update-genre.dto.ts
    |   |
    |   |-- books/
    |   |   |-- books.module.ts
    |   |   |-- books.controller.ts
    |   |   |-- books.service.ts       Filtering, search, pagination and copy accounting
    |   |   |-- books.service.spec.ts
    |   |   +-- dto/
    |   |       |-- create-book.dto.ts
    |   |       |-- update-book.dto.ts
    |   |       +-- query-books.dto.ts
    |   |
    |   |-- borrow-requests/
    |   |   |-- borrow-requests.module.ts
    |   |   |-- borrow-requests.controller.ts  Patron routes and the librarian routes
    |   |   |-- borrow-requests.service.ts     Lifecycle map, transactions, stock guards and fines
    |   |   |-- borrow-requests.service.spec.ts
    |   |   |-- fine-calculator.ts             Pure calculateFine function
    |   |   |-- fine-calculator.spec.ts
    |   |   +-- dto/
    |   |       |-- create-borrow-request.dto.ts
    |   |       |-- query-borrow-requests.dto.ts
    |   |       +-- update-borrow-status.dto.ts
    |   |
    |   |-- bookings/
    |   |   |-- bookings.module.ts
    |   |   |-- bookings.controller.ts         Spaces, public availability, patron bookings and librarian bookings
    |   |   |-- bookings.service.ts            Advisory lock, overlap check, cancel and the availability feed
    |   |   |-- bookings.service.spec.ts
    |   |   |-- booking-rules.ts               Pure time window rules
    |   |   |-- booking-rules.spec.ts
    |   |   +-- dto/
    |   |       |-- create-booking.dto.ts
    |   |       +-- query-availability.dto.ts
    |   |
    |   |-- reviews/
    |   |   |-- reviews.module.ts
    |   |   |-- reviews.controller.ts          POST /books/:id/reviews and DELETE /reviews/:id
    |   |   |-- reviews.service.ts             One review per reader, owner or librarian delete
    |   |   |-- reviews.service.spec.ts
    |   |   +-- dto/
    |   |       +-- create-review.dto.ts
    |   |
    |   |-- common/
    |   |   |-- parse-id.pipe.ts       Positive 32-bit integer route param
    |   |   +-- trim.transform.ts      String trimming for DTOs
    |   |
    |   +-- prisma/
    |       |-- prisma.module.ts       Exports PrismaService
    |       |-- prisma.service.ts      PrismaClient with OnModuleInit
    |       +-- prisma-error.util.ts   Prisma error code helper
    |
    +-- test/
        |-- auth-and-roles.e2e-spec.ts     Register, login, tokens, 401 and 403 role boundaries, validation and rate limit
        |-- bookings.e2e-spec.ts           Overlap 409, window rules, ownership and the availability feed
        |-- borrow-requests.e2e-spec.ts    Lifecycle, stock arithmetic and server side fines
        |-- reviews.e2e-spec.ts            One review per reader, rating validation and delete rights
        |-- cors.e2e-spec.ts               CLIENT_ORIGIN allow list, several origins and preflight
        |-- jest-e2e.json                  E2E test configuration
        +-- support/
            |-- fake-prisma.ts             In memory PrismaService replacement with real semantics
            +-- test-app.ts                Builds the real AppModule on the fake and signs test tokens
```
