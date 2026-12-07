# Obsidian Library Client

React 19 front end for the Library Management System. It browses the NestJS catalog API with debounced search, genre filters, client side sorting, pagination and a detail view, all in a dark glassmorphic design.

## Quick start

```bash
cp .env.example .env
npm install
npm run dev
```

The app runs at `http://localhost:5173`. The API must be running at the address in `VITE_API_URL`.

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start the Vite dev server on port 5173 |
| `npm run build` | Create a production build in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint with the React hooks rules |

## Environment

| Variable | Description |
|---|---|
| `VITE_API_URL` | Base URL of the NestJS API, for example `http://localhost:3000` |

## Routes

| Path | Page | Access |
|---|---|---|
| `/` | Catalog with debounced search, genre pills, server side sorting and pagination | Public |
| `/books/:id` | Book detail with stock meter, save toggle and reviews | Public |
| `/reading-list` | Saved books, borrow requests and their status | Public list, requests need sign in |
| `/login` and `/register` | Auth forms | Public |
| `/bookings` | Live study space booking with conflict notices and history | Signed in only |
| `/admin` | Librarian console: borrow requests, fines and every booking | Librarians only |

## Structure

- `src/main.jsx` wraps the app in `BrowserRouter`
- `src/App.jsx` nests `AuthProvider` and `ReadingListProvider` around the route table
- `src/context/` holds `AuthContext` (JWT, profile, login, register, logout, guest merge) and `ReadingListContext` (reducer persisted to `localStorage`)
- `src/pages/` holds `HomePage`, `BookDetail`, `ReadingListPage`, `LoginPage`, `RegisterPage`, `SpaceBookingPage`, `AdminPage` and `NotFound`
- `src/components/` holds `Navbar`, `ProtectedRoute` (optionally role based), `SaveButton`, the form controls, the catalog pieces, the shared state panels, the borrow and booking widgets (`BorrowButton`, `BorrowRequestsPanel`, `BookingHistory`, `StatusBadge`) and the librarian lists (`AdminBorrowRequests`, `AdminBookings`)
- `src/lib/` holds the API helpers, token and storage helpers, validation, booking rules, borrow helpers and the `useResource` hook

## Week 5 screens

| Screen | What it does |
|---|---|
| Reading list | "Request to borrow" per saved book. Once a request is open the button becomes its live status. The requests panel lists every request with its fine and lets the patron cancel while it is requested or approved |
| Space booking | Rooms load from `GET /spaces`. A clash shows a "That slot is already taken" notice that names the existing slot. Your bookings list below the form can be cancelled |
| Admin | Stat tiles, status filters and per row actions: Approve, Decline, Mark borrowed (with loan length), Mark returned and Cancel. Past due loans show the fine the return will charge. The second tab lists every booking with a room filter and cancel |

The Admin link in the navigation only appears for librarians. The route guard and the API both enforce the role, so the link is a convenience.

![Admin console](../docs/screenshots/admin-console-desktop.png)

See the root `README.md` for the state architecture, verification table and known limitations.
