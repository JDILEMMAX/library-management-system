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

*Power Learn Project - Exclusive Software Engineering Cohort | Week 1: Data Layer | Week 2: Complete Backend | Week 3: React Catalog | Week 4: State, Auth Flow and Booking UI | Week 5: Transactions, Bookings and Admin Console*

</div>

---

## Executive Summary

A production-grade library management API built on NestJS 12, Prisma 6 and PostgreSQL. The system models users with role-based access (Patron and Librarian), a normalized genre catalogue, a book inventory with per-copy tracking and a stretch Review entity for reader feedback.

Week 1 established the 3NF data layer. Week 2 adds the full REST surface on top of it: validated CRUD for genres and books with search, filtering and pagination, JWT authentication with bcrypt password hashing, role-based authorization that restricts every write route to librarians and rate limiting on the credential endpoints.

Week 3 adds the patron-facing front end in `client/`: a React 19 single page app with a dark glassmorphic design system called Obsidian Cyber-Library. It offers a live catalog grid with debounced search, genre filter pills, title and author sorting, pagination and a full book detail page, all fed by the Week 2 API.

Week 4 adds the global state layer: a `useReducer` reading list that persists to `localStorage`, a JWT auth flow with login, register and logout, a `ProtectedRoute` guard, a merge of a guest's saved books into their account on login and a study space booking form that waited for the Week 5 API. The API also gained `sortBy` and `sortOrder` on `GET /books` and the reviews on `GET /books/:id`.

Week 5 turns the app into a transactional system. Patrons request books from their reading list and a librarian moves each request through a strict lifecycle (requested, approved, borrowed, returned or cancelled) inside Prisma transactions that keep `availableCopies` exact. Late returns are fined by a pure, unit tested `calculateFine` function that never trusts the client. Study rooms are stored in the database, booked through a conflict checked endpoint that answers `409` on any overlap and managed by librarians in a new `/admin` console.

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
| `BorrowRequestsModule` | Patron requests, the librarian lifecycle with transactional stock changes and the server side fine. Holds the pure `calculateFine` function |
| `BookingsModule` | Public `GET /spaces`, conflict checked bookings, personal history and the librarian view |

### Security model

- **Roles are server-authoritative.** `POST /auth/register` always creates a `PATRON`. Any `role` field in the body is stripped by the whitelist `ValidationPipe`.
- **Password hashes never leave the service layer.** Every user query uses an explicit `select` allowlist (`api/src/users/user.select.ts`) that omits `password`.
- **Tokens are re-checked against the database.** `JwtStrategy.validate()` loads the account on every guarded request, so a deleted or demoted user loses access immediately instead of when the token expires (1 hour).
- **Guards fail closed.** `RolesGuard` denies the request when no authenticated user is attached.
- **Login does not leak which emails exist.** Unknown emails and wrong passwords return the same `401` and take comparable time.
- **Rate limiting.** 100 requests per minute globally, 5 per minute on `POST /auth/login` and 10 per minute on `POST /auth/register`.

### Transactional core (Week 5)

**Borrow lifecycle.** The allowed moves live in one `TRANSITIONS` map in `borrow-requests.service.ts`. Anything else returns `409`.

```
REQUESTED --> APPROVED --> BORROWED --> RETURNED
    |             |            |             ^
    |             |            v             |
    |             |         OVERDUE ---------+
    v             v
CANCELLED     CANCELLED
```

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

## Frontend

The client lives in `client/` and talks to the API through `VITE_API_URL` (default `http://localhost:3000`).

### Routes

| Path | Component | Purpose |
|---|---|---|
| `/` | `HomePage` | Search, genre pills, sort controls and the paginated book grid |
| `/books/:id` | `BookDetail` | Full metadata, stock meter, save toggle and reviews for one book |
| `/reading-list` | `ReadingListPage` | Inspect, remove or clear the saved books and, when signed in, request each one to borrow and track the requests. Public, so guests can use the list |
| `/login` | `LoginPage` | Controlled form posting to `/auth/login` |
| `/register` | `RegisterPage` | Controlled form posting to `/auth/register`, then signs in |
| `/bookings` | `SpaceBookingPage` | **Protected.** Live booking form fed by `GET /spaces`, `409` conflict notice, confirmation and booking history with cancel. Visitors who are logged out go to `/login` and return here afterwards |
| `/admin` | `AdminPage` | **Librarians only.** Circulation desk: summary stats, borrow request management and every space booking. Patrons see a "Librarian access only" panel |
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
      ReadingListPage   saved books with remove and a two step clear, BorrowButton per book
        BorrowRequestsPanel  GET /borrow-requests with StatusBadge, fine and cancel
      LoginPage         AuthLayout, FormField, PasswordField
      RegisterPage      AuthLayout, FormField, PasswordField, strength meter
      ProtectedRoute    guards SpaceBookingPage and, with role="LIBRARIAN", AdminPage
        SpaceBookingPage  GET /spaces, POST /bookings, conflict notice, confirmation panel
          BookingHistory  GET /bookings with cancel
        AdminPage       stats, tabs and a refresh button
          AdminBorrowRequests  status filters, approve, mark borrowed, mark returned, decline
          AdminBookings        status and room filters, cancel
```

### State architecture (Week 4)

| Piece | File | Responsibility |
|---|---|---|
| Reading list reducer | `context/ReadingListContext.jsx` | `ADD_BOOK` (ignores duplicates), `REMOVE_BOOK`, `CLEAR_LIST` and an internal `HYDRATE`. A persistence effect writes every change to `localStorage` and the initial state is read from it. A `storage` listener keeps several tabs in sync |
| Auth state machine | `context/AuthContext.jsx` | `guest`, `checking` and `authenticated`. The JWT lives in `localStorage` under `library-auth-token`. A stored token is confirmed with `GET /users/profile` on load and dropped on `401` or when it has expired. Exposes `login`, `register`, `logout` and the merge notice |
| Route guard | `components/ProtectedRoute.jsx` | Redirects to `/login` and passes the intended location in router state. Shows a short "Checking your session" panel while a stored token is verified. With a `role` prop it also shows a "no access" panel to signed in visitors of the wrong role |
| Storage helpers | `lib/readingListStorage.js` | Per owner slots, input sanitising and the guest merge |
| Booking rules | `lib/booking.js` | The pure `validateBooking(form, now, spaces)` function. Rooms now come from `GET /spaces` |
| Server data | `lib/useResource.js` | GET a path with an optional token. Keeps the last good data during a reload, aborts superseded requests and exposes `reload` |
| Borrow helpers | `lib/borrow.js` | Open statuses, fine estimate for the late banner and due date wording |

How the pieces fit together:

- **One reading list per owner.** The list is stored under `reading-list:guest` or `reading-list:user:<id>`. The user id comes from the token payload, so the correct list renders on the first paint after a reload. When the owner changes, the provider swaps lists during render, which avoids a flash of the previous owner's books.
- **Guest merge on login.** Before the auth state flips, `login` calls `mergeGuestList(userId)`. It appends guest books that the account does not already hold, empties the guest slot so nothing is merged twice and reports how many were added. `MergeNotice` shows that count.
- **Registration.** `POST /auth/register` returns the user but no token, so the client follows it with a login using the same credentials. If that second step fails the visitor lands on the login form with a notice.
- **Errors.** `parseAuthError` maps `400` validation messages onto their fields, `409` onto the email field, `401` to a general message and network and `429` failures to their own copy.
- **Frontend protection is a convenience only.** The API guards verify the signature and role on every request.
- **Logout** runs in one transition together with the navigation to `/`, so a protected page never gets the chance to redirect to `/login` first. A user's list stays in storage for the next login but is hidden once they log out.

Booking form rules: a room is required, the date cannot be in the past or more than 60 days ahead, sessions run between 08:00 and 20:00, the end must be after the start and the length must be between 30 minutes and 4 hours. The client checks these first and the API checks them again. A clash with an existing booking comes back as `409` and the page shows who holds the slot instead of a generic error.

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

### Known limitations

- Overdue status is applied by a sweep when a list is requested, not by a scheduled job. A cron task would keep it current without traffic.
- Fines are calculated and recorded but there is no payment flow and a librarian cannot waive one.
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
| `Review` | `id`, `rating`, `comment`, `bookId`, `userId`, timestamps | Stretch entity |
| `BorrowRequest` | `id`, `userId`, `bookId`, `bookTitle`, `bookAuthor`, `status`, `requestDate`, `dueDate`, `returnDate`, `fineAmount`, `updatedAt` | `status` is the `BorrowStatus` enum (REQUESTED, APPROVED, BORROWED, RETURNED, OVERDUE, CANCELLED). Title and author are snapshots. Indexed on `(userId, status)`, `status` and `bookId` |
| `Space` | `id`, `name` (unique), `kind`, `seats`, `floor`, `features` | Seeded study rooms |
| `Booking` | `id`, `userId`, `spaceId`, `date`, `startTime`, `endTime`, `status`, timestamps | `date` is a `@db.Date`. Times are `HH:MM` strings. `status` is the `BookingStatus` enum (CONFIRMED, CANCELLED). Indexed on `(spaceId, date, status)` for the overlap check |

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
| DELETE | `/books/:id` | Librarian | Delete a book. Blocked with `409` while it has reviews or borrow records |
| POST | `/borrow-requests` | Signed in | Request a book. Body `{ bookId }`. Starts as REQUESTED. `404` unknown book, `409` no copies, duplicate open request or too many open requests |
| GET | `/borrow-requests` | Signed in | The caller's own requests, newest first |
| PATCH | `/borrow-requests/:id` | Signed in | Cancel your own request with `{ status: "CANCELLED" }`. Any other status is `403` |
| GET | `/admin/borrow-requests` | Librarian | Every request with the patron and book stock. Optional `status` filter |
| PATCH | `/admin/borrow-requests/:id` | Librarian | Move a request along the lifecycle. Body `{ status, loanDays? }`. Illegal moves are `409` |
| GET | `/spaces` | Public | List the study rooms |
| POST | `/bookings` | Signed in | Book a room. Body `{ spaceId, date, startTime, endTime }`. `409` on overlap, `400` on rule violations, `404` unknown room |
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

```
library-management-system/
|
|-- .gitignore
|-- LICENSE
|-- README.md                          This file
|
|-- docs/
|   |-- postman_collection.json        83 requests covering every endpoint with test scripts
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
|       |   |-- AdminPage.jsx          Librarian console: stats, borrow requests and bookings
|       |   |-- BookDetail.jsx         GET /books/:id detail view
|       |   |-- LoginPage.jsx          Controlled login form
|       |   |-- RegisterPage.jsx       Controlled register form with strength meter
|       |   |-- ReadingListPage.jsx    Saved books with borrow requests, remove and clear
|       |   |-- SpaceBookingPage.jsx   Protected live booking form with conflict notice and history
|       |   +-- NotFound.jsx
|       |-- components/
|       |   |-- AdminBookings.jsx      Librarian booking list with filters and cancel
|       |   |-- AdminBorrowRequests.jsx Librarian request list with the lifecycle actions
|       |   |-- BookingHistory.jsx     The patron's own bookings with cancel
|       |   |-- BorrowButton.jsx       Request to borrow, then the live status
|       |   |-- BorrowRequestsPanel.jsx The patron's own requests with status and fine
|       |   |-- Navbar.jsx             Links, reading list badge, auth controls and phone tab bar
|       |   |-- ProtectedRoute.jsx     Redirects to /login and can require a role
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
|           |-- borrow.js              Open statuses, fine estimate and due date wording
|           |-- filters.js             Filter persistence and defaults
|           |-- jwt.js                 Token decode, expiry check and storage
|           |-- readingListStorage.js  Per owner list storage and guest merge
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
    |       +-- 20261207114237_add_borrows_and_bookings/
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
    |   |   |-- bookings.controller.ts         Spaces, patron bookings and librarian bookings
    |   |   |-- bookings.service.ts            Advisory lock, overlap check and cancel
    |   |   |-- bookings.service.spec.ts
    |   |   |-- booking-rules.ts               Pure time window rules
    |   |   |-- booking-rules.spec.ts
    |   |   +-- dto/
    |   |       +-- create-booking.dto.ts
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

The Week 5 migration is named `add_borrows_and_bookings`. Use `npx prisma migrate deploy` instead on a shared or production database.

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
3. Run the folders in order: Health, Auth, Users, Genres, Books, Spaces and Bookings then Borrow Requests. Login requests store the tokens and create requests store the ids that later requests use.

Each request carries test scripts that assert the status code and the main security properties, for example that a patron receives `403` on a write route and that no response contains a password.

The Week 5 folders assert the overlap `409`, the back to back booking that is allowed, each validation `400`, ownership `404`, the full borrow lifecycle with the stock arithmetic before and after plus the rule that a client supplied `fineAmount` is ignored. The booking date is generated in a pre-request script so reruns never meet old data. Both folders clean up after themselves.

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
