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

*Power Learn Project - Exclusive Software Engineering Cohort | Week 1: Data Layer | Week 2: Complete Backend | Week 3: React Catalog | Week 4: State, Auth Flow and Booking UI*

</div>

---

## Executive Summary

A production-grade library management API built on NestJS 12, Prisma 6 and PostgreSQL. The system models users with role-based access (Patron and Librarian), a normalized genre catalogue, a book inventory with per-copy tracking and a stretch Review entity for reader feedback.

Week 1 established the 3NF data layer. Week 2 adds the full REST surface on top of it: validated CRUD for genres and books with search, filtering and pagination, JWT authentication with bcrypt password hashing, role-based authorization that restricts every write route to librarians and rate limiting on the credential endpoints.

Week 3 adds the patron-facing front end in `client/`: a React 19 single page app with a dark glassmorphic design system called Obsidian Cyber-Library. It offers a live catalog grid with debounced search, genre filter pills, title and author sorting, pagination and a full book detail page, all fed by the Week 2 API.

Week 4 adds the global state layer: a `useReducer` reading list that persists to `localStorage`, a JWT auth flow with login, register and logout, a `ProtectedRoute` guard, a merge of a guest's saved books into their account on login and a study space booking form that is ready for the Week 5 API. The API also gained `sortBy` and `sortOrder` on `GET /books` and the reviews on `GET /books/:id`.

![Catalog on desktop](docs/screenshots/catalog-desktop.png)

---

## Architecture

```
 Client (Postman / future React app)
        |
        v
 +--------------------------------------------------------------+
 |  Global layer (main.ts and AppModule)                        |
 |   CORS -> ThrottlerGuard (100 req/min) -> ValidationPipe     |
 |   (whitelist + transform)                                    |
 +--------------------------------------------------------------+
        |
        v
 +----------------+   +------------------------------------------+
 |  Controllers   |-->|  Route guards (write routes only)        |
 |  routing only  |   |  JwtAuthGuard -> RolesGuard @Roles()     |
 +----------------+   +------------------------------------------+
        |                              |
        v                              v  JwtStrategy.validate()
 +----------------+            +------------------+
 |   Services     |            |  User lookup     |
 |  business rules|            |  (current role)  |
 +----------------+            +------------------+
        |                              |
        +--------------+---------------+
                       v
              PrismaService (PrismaClient)
                       |
                       v
                  PostgreSQL
```

| Module | Responsibility |
|---|---|
| `PrismaModule` | Exports `PrismaService`, the single database gateway |
| `AuthModule` | `register` and `login`, JWT issuing, `JwtStrategy`, `JwtAuthGuard`, `RolesGuard` and `@Roles()` |
| `UsersModule` | `GET /users/profile` for the authenticated account |
| `GenresModule` | Full CRUD for genres with a derived slug |
| `BooksModule` | Full CRUD for books with genre filter, case-insensitive search, whitelisted sorting and pagination. The detail route includes reviews with the reviewer name |

### Security model

- **Roles are server-authoritative.** `POST /auth/register` always creates a `PATRON`. Any `role` field in the body is stripped by the whitelist `ValidationPipe`.
- **Password hashes never leave the service layer.** Every user query uses an explicit `select` allowlist (`api/src/users/user.select.ts`) that omits `password`.
- **Tokens are re-checked against the database.** `JwtStrategy.validate()` loads the account on every guarded request, so a deleted or demoted user loses access immediately instead of when the token expires (1 hour).
- **Guards fail closed.** `RolesGuard` denies the request when no authenticated user is attached.
- **Login does not leak which emails exist.** Unknown emails and wrong passwords return the same `401` and take comparable time.
- **Rate limiting.** 100 requests per minute globally, 5 per minute on `POST /auth/login` and 10 per minute on `POST /auth/register`.

---

## Frontend

The client lives in `client/` and talks to the API through `VITE_API_URL` (default `http://localhost:3000`).

### Routes

| Path | Component | Purpose |
|---|---|---|
| `/` | `HomePage` | Search, genre pills, sort controls and the paginated book grid |
| `/books/:id` | `BookDetail` | Full metadata, stock meter, save toggle and reviews for one book |
| `/reading-list` | `ReadingListPage` | Inspect, remove or clear the saved books. Public, so guests can use it |
| `/login` | `LoginPage` | Controlled form posting to `/auth/login` |
| `/register` | `RegisterPage` | Controlled form posting to `/auth/register`, then signs in |
| `/bookings` | `SpaceBookingPage` | **Protected.** Study space request form. Visitors who are logged out go to `/login` and return here afterwards |
| `*` | `NotFound` | Friendly fallback for unknown addresses |

### Component composition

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
      ReadingListPage   saved books with remove and a two step clear
      LoginPage         AuthLayout, FormField, PasswordField
      RegisterPage      AuthLayout, FormField, PasswordField, strength meter
      ProtectedRoute    guards SpaceBookingPage
        SpaceBookingPage  space dropdown, date and time inputs, confirmation panel
```

### State architecture (Week 4)

| Piece | File | Responsibility |
|---|---|---|
| Reading list reducer | `context/ReadingListContext.jsx` | `ADD_BOOK` (ignores duplicates), `REMOVE_BOOK`, `CLEAR_LIST` and an internal `HYDRATE`. A persistence effect writes every change to `localStorage` and the initial state is read from it. A `storage` listener keeps several tabs in sync |
| Auth state machine | `context/AuthContext.jsx` | `guest`, `checking` and `authenticated`. The JWT lives in `localStorage` under `library-auth-token`. A stored token is confirmed with `GET /users/profile` on load and dropped on `401` or when it has expired. Exposes `login`, `register`, `logout` and the merge notice |
| Route guard | `components/ProtectedRoute.jsx` | Redirects to `/login` and passes the intended location in router state. Shows a short "Checking your session" panel while a stored token is verified |
| Storage helpers | `lib/readingListStorage.js` | Per owner slots, input sanitising and the guest merge |
| Booking rules | `lib/booking.js` | Hardcoded study spaces and the pure `validateBooking` function |

How the pieces fit together:

- **One reading list per owner.** The list is stored under `reading-list:guest` or `reading-list:user:<id>`. The user id comes from the token payload, so the correct list renders on the first paint after a reload. When the owner changes, the provider swaps lists during render, which avoids a flash of the previous owner's books.
- **Guest merge on login.** Before the auth state flips, `login` calls `mergeGuestList(userId)`. It appends guest books that the account does not already hold, empties the guest slot so nothing is merged twice and reports how many were added. `MergeNotice` shows that count.
- **Registration.** `POST /auth/register` returns the user but no token, so the client follows it with a login using the same credentials. If that second step fails the visitor lands on the login form with a notice.
- **Errors.** `parseAuthError` maps `400` validation messages onto their fields, `409` onto the email field, `401` to a general message and network and `429` failures to their own copy.
- **Frontend protection is a convenience only.** The API guards verify the signature and role on every request.
- **Logout** runs in one transition together with the navigation to `/`, so a protected page never gets the chance to redirect to `/login` first. A user's list stays in storage for the next login but is hidden once they log out.

Booking form rules: a space is required, the date cannot be in the past or more than 60 days ahead, sessions run between 08:00 and 20:00, the end must be after the start and the length must be between 30 minutes and 4 hours. A valid request shows a confirmation panel with the exact `POST /bookings` payload. Nothing is sent yet because the endpoint arrives in Week 5 and the panel says so.

### Data flow decisions

- **State is lifted to `HomePage`.** `SearchBar` reports changes upward through `onSearch` and `BookGrid` receives plain props, so neither child knows the other exists.
- **Debounce.** Each keystroke cancels the previous 400ms timer in the effect cleanup, so only a pause in typing triggers a request.
- **No stale responses.** Every fetch is tied to an `AbortController` that the effect cleanup aborts. A slow earlier response can never overwrite newer results.
- **Derived loading state.** A request key decides whether the stored result is current. The grid keeps the previous results dimmed with an "Updating" hint instead of flashing back to skeletons on every keystroke.
- **Filters survive navigation.** `HomePage` mirrors its filters into `sessionStorage`, so the Back button returns to the same filtered view. The genre tag on a book page jumps to the catalog filtered by that genre.
- **Distinct failure modes.** Network failure, rate limiting, server error and unknown book each get their own message with a retry action.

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

### Known limitations

- Booking requests are validated but not stored or sent. The conflict checking API arrives in Week 5.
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
```

| Entity | Key Fields | Notes |
|---|---|---|
| `User` | `id`, `email`, `name`, `password`, `role`, timestamps | Role default: PATRON. `password` holds a bcrypt hash |
| `Genre` | `id`, `name`, `slug` | Unique slug for URL-safe lookups |
| `Book` | `id`, `title`, `author`, `isbn`, `coverImage`, `totalCopies`, `availableCopies`, `genreId`, timestamps | FK to Genre. `coverImage` is optional |
| `Review` | `id`, `rating`, `comment`, `bookId`, `userId`, timestamps | Stretch entity |

---

## API Endpoints

All routes live at the root with no global prefix. Write routes require `Authorization: Bearer <token>` from a `LIBRARIAN` account.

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
| POST | `/books` | Librarian | Create a book. `availableCopies` starts equal to `totalCopies` |
| PATCH | `/books/:id` | Librarian | Update a book. Changing `totalCopies` shifts `availableCopies` by the same amount |
| DELETE | `/books/:id` | Librarian | Delete a book. Blocked with `409` while it has reviews |

`GET /books` returns a paginated envelope:

```json
{
  "data": [{ "id": 1, "title": "Dune", "genre": { "id": 1, "name": "Science Fiction" } }],
  "meta": { "total": 16, "page": 1, "limit": 10, "totalPages": 2 }
}
```

Error mapping: `400` validation or malformed id, `401` missing or invalid token, `403` wrong role, `404` unknown resource, `409` duplicate email, ISBN or genre and `429` rate limit exceeded.

---

## Repository Structure

```
library-management-system/
|
|-- .gitignore
|-- LICENSE
|-- README.md                          This file
|
|-- docs/
|   |-- postman_collection.json        43 requests covering every endpoint with test scripts
|   +-- screenshots/                   Playwright verification captures
|       |-- booking-confirmation-desktop.png
|       |-- booking-confirmation-mobile.png
|       |-- bookings-desktop.png
|       |-- bookings-mobile.png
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
|       +-- register-mobile.png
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
|       |   |-- BookDetail.jsx         GET /books/:id detail view
|       |   |-- LoginPage.jsx          Controlled login form
|       |   |-- RegisterPage.jsx       Controlled register form with strength meter
|       |   |-- ReadingListPage.jsx    Saved books with remove and clear
|       |   |-- SpaceBookingPage.jsx   Protected study space booking form
|       |   +-- NotFound.jsx
|       |-- components/
|       |   |-- Navbar.jsx             Links, reading list badge, auth controls and phone tab bar
|       |   |-- ProtectedRoute.jsx     Redirects to /login when there is no token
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
|       |   +-- StateMessage.jsx       Shared error and empty panel
|       +-- lib/
|           |-- api.js                 API base URL and error classification
|           |-- book.js                Cover themes, availability and date helpers
|           |-- booking.js             Study spaces and booking validation
|           |-- filters.js             Filter persistence and defaults
|           |-- jwt.js                 Token decode, expiry check and storage
|           |-- readingListStorage.js  Per owner list storage and guest merge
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
    |   |-- schema.prisma              Role enum, User, Genre, Book, Review
    |   |-- seed.ts                    Idempotent seed: genres, books and test accounts
    |   +-- migrations/
    |       |-- migration_lock.toml
    |       |-- 20261116235746_init/
    |       |   +-- migration.sql
    |       +-- 20261203145407_add_user_password_and_book_cover/
    |           +-- migration.sql
    |
    |-- src/
    |   |-- main.ts                    Bootstrap: ValidationPipe and CORS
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
        |-- app.e2e-spec.ts            End-to-end test (needs a live database)
        +-- jest-e2e.json              E2E test configuration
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

Use `npx prisma migrate deploy` instead on a shared or production database.

### 6. Seed the database

Inserts 5 genres, 16 books and two test accounts. Safe to re-run:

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
```

`npm test` runs the unit and HTTP level suites against a mocked database, so it needs no connection.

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
| `PORT` | No | HTTP port. Defaults to `3000` |
| `SEED_LIBRARIAN_PASSWORD` | Production seed only | Overrides the development librarian password |
| `SEED_PATRON_PASSWORD` | Production seed only | Overrides the development patron password |

The `api/.env` file is Git-ignored. Never commit it. Use `api/.env.example` as the source of truth for required variables.

Client variable, set in `client/.env` (Git-ignored) with `client/.env.example` as the template:

| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | Yes | Base URL of the NestJS API, for example `http://localhost:3000`. Only this value changes between local and production |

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
3. Run the folders in order: Health, Auth, Users, Genres then Books. Login requests store the tokens and create requests store the ids that later requests use.

Each request carries test scripts that assert the status code and the main security properties, for example that a patron receives `403` on a write route and that no response contains a password.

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
