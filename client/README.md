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

## Structure

- `src/main.jsx` wraps the app in `BrowserRouter`
- `src/App.jsx` holds the glass navbar and the route table
- `src/pages/` holds `HomePage`, `BookDetail` and `NotFound`
- `src/components/` holds `SearchBar`, `GenreFilter`, `SortControls`, `BookGrid`, `BookCard` and the shared pieces
- `src/lib/` holds the API helpers, book helpers and filter persistence

See the root `README.md` for the design decisions, verification table and known limitations.
