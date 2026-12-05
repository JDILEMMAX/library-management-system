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
| `/reading-list` | Saved books | Public |
| `/login` and `/register` | Auth forms | Public |
| `/bookings` | Study space booking form | Signed in only |

## Structure

- `src/main.jsx` wraps the app in `BrowserRouter`
- `src/App.jsx` nests `AuthProvider` and `ReadingListProvider` around the route table
- `src/context/` holds `AuthContext` (JWT, profile, login, register, logout, guest merge) and `ReadingListContext` (reducer persisted to `localStorage`)
- `src/pages/` holds `HomePage`, `BookDetail`, `ReadingListPage`, `LoginPage`, `RegisterPage`, `SpaceBookingPage` and `NotFound`
- `src/components/` holds `Navbar`, `ProtectedRoute`, `SaveButton`, the form controls, the catalog pieces and the shared state panels
- `src/lib/` holds the API helpers, token and storage helpers, validation and booking rules

See the root `README.md` for the state architecture, verification table and known limitations.
