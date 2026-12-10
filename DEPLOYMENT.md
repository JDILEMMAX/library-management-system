# Deployment

How the Library Management System is shipped: the NestJS API on **Render**, the React client on **Vercel** and PostgreSQL on **Supabase**.

## Live URLs

| Part | Platform | URL |
|---|---|---|
| Client | Vercel | [lib-management-system-client.vercel.app](https://lib-management-system-client.vercel.app) |
| API | Render | [lib-management-system-api.onrender.com](https://lib-management-system-api.onrender.com) |
| Database | Supabase PostgreSQL | Private, reached only through the API |

## How the pieces connect

```mermaid
flowchart LR
    Browser["Browser"] -- "HTTPS, static files" --> Vercel["Vercel: client/ (Vite build)"]
    Browser -- "HTTPS, Bearer JWT, VITE_API_URL" --> Render["Render web service: api/ (node dist/main.js)"]
    Render -- "DATABASE_URL, transaction pooler 6543" --> DB[("Supabase PostgreSQL")]
    Deploy["Deploy step: prisma migrate deploy"] -. "DIRECT_URL, session pooler 5432" .-> DB
```

## Prerequisites

- The repository pushed to GitHub with `main` as the deploy branch
- A Supabase project with a connection string for each pooler (see `api/.env.example`)
- A Render account and a Vercel account, both connected to the GitHub repository
- Node.js 20.19 or higher. The project is developed on Node 24

## Environment variables

### API (Render)

| Variable | Value | Notes |
|---|---|---|
| `DATABASE_URL` | Transaction pooler string, port `6543`, with `pgbouncer=true` | Runtime connection |
| `DIRECT_URL` | Session pooler string, port `5432` | Used only by `prisma migrate deploy` |
| `JWT_SECRET` | A fresh random value | The API refuses to start without it. Generate one with `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` and never reuse the development secret |
| `CLIENT_ORIGIN` | `https://lib-management-system-client.vercel.app` | Comma separated list of origins allowed to call the API from a browser. No trailing slash. When it is unset the API allows every origin, which is only right for local development |
| `NODE_VERSION` | An LTS release of 20.19 or higher | Render reads it when choosing the Node version |
| `SEED_LIBRARIAN_PASSWORD` | A strong password | Only when seeding. `NODE_ENV` is `production` at runtime on Render and the seed refuses to run without it |
| `SEED_PATRON_PASSWORD` | A strong password | Same as above |

Render sets `PORT` itself (default `10000`) and the API already reads it. Render sets `NODE_ENV=production` for the running service only, so the build step still installs the dev dependencies that `nest build` and `prisma` need.

### Client (Vercel)

| Variable | Value | Notes |
|---|---|---|
| `VITE_API_URL` | The Render service URL with no trailing slash | Read at build time, so changing it needs a redeploy |

## Deploy the API on Render

Create a **Web Service** from the GitHub repository and use these settings.

| Setting | Value |
|---|---|
| Runtime | Node |
| Root Directory | `api` |
| Build Command | `npm install && npx prisma generate && npm run build` |
| Start Command | `npx prisma migrate deploy && node dist/main.js` |
| Health Check Path | `/` |

Why each command matters:

- `npx prisma generate` is required in the build. The Prisma Client is generated code that is not committed. Without it the service crashes on startup.
- `npx prisma migrate deploy` applies the committed migrations without prompting and never resets data. Use it in production and keep `migrate dev` for local work.
- `node dist/main.js` runs the compiled output from `nest build`, not the TypeScript source.

The four migrations applied in order are `init`, `add_user_password_and_book_cover`, `add_borrows_and_bookings` and `add_review_unique_per_reader`.

### Seed data (once)

A fresh database needs the genres, books, rooms and the two starter accounts. Open a Render shell on the service (or run it locally against the production `DIRECT_URL`) and run:

```bash
npx prisma db seed
```

The seed uses upserts, so running it twice is safe and it never overwrites an existing password.

## Deploy the client on Vercel

Import the same repository as a new project.

| Setting | Value |
|---|---|
| Framework Preset | Vite |
| Root Directory | `client` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Environment Variable | `VITE_API_URL` set to `https://lib-management-system-api.onrender.com` |

`client/vercel.json` is committed and live. It rewrites every path to `/index.html` so a refresh on a deep link such as `/books/7` loads the app instead of a Vercel `404`.

## Production configuration in the repository

Two small changes were made once the real URLs existed, so the repository matches what is live.

1. **CORS is restricted by `CLIENT_ORIGIN`.** `configureApp` in `api/src/app.setup.ts` reads the variable as a comma separated list and passes it to `enableCors`. Set it on Render to the Vercel URL. A request from any other origin gets no `Access-Control-Allow-Origin` header and the browser blocks it. Unset, every origin is allowed, which keeps local development and the end to end tests simple. `api/test/cors.e2e-spec.ts` covers both modes.
2. **Single page app rewrite.** `client/vercel.json` sends every path to `/index.html`.

```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

After changing `CLIENT_ORIGIN` Render restarts the service by itself. After changing `VITE_API_URL` Vercel needs a new deployment because Vite reads it at build time.

## Verify a deployment

Replace `API_URL` and `CLIENT_URL` with the live addresses.

```bash
curl -i API_URL/                       # 200 and the greeting
curl -i API_URL/spaces                 # 200 and the five rooms
curl -i "API_URL/books?limit=3"        # 200 and a data and meta envelope
curl -i API_URL/users/profile          # 401 without a token
curl -i -X POST API_URL/books -H "Content-Type: application/json" -d "{}"   # 401
```

Then walk the flows in a browser at `CLIENT_URL`:

1. Search, filter and open a book, then refresh the book page to confirm the rewrite works.
2. Register, log in and post a review with the star picker.
3. Save a book, request to borrow it, then approve, hand over and return it as the librarian and check the stock.
4. Open the booking page, pick a room, click an open calendar slot and book it, then try an overlapping slot to see the `409`.
5. Confirm a patron cannot open `/admin` and that the browser console has no CORS errors.

## Operational notes

- **Cold starts.** A free Render instance spins down when idle and takes a while to wake, so the first request after a pause is slow. The client already shows distinct loading and error states.
- **Rate limits.** The throttler keeps its counters in memory, which is correct for one instance. Scaling to several instances would need a shared store.
- **Rollback.** Redeploy a previous build from the Render dashboard. Migrations only move forward. The only change that would ever need reversing here is the review index, with `DROP INDEX "Review_bookId_userId_key";`.
- **Secrets.** Nothing secret is committed. Real values live only in the Render and Vercel dashboards.

## Deployment notes and issues resolved

| Area | Symptom | Cause | Fix |
|---|---|---|---|
| Vercel | Refreshing or opening `/books/7` directly returned `404 NOT_FOUND` while the home page loaded | Vercel looked for a file at that path and the app is a single page app with client side routes | Added `client/vercel.json` with a rewrite of `/(.*)` to `/index.html` |
| CORS | The live API answered `Access-Control-Allow-Origin: *` to a request from an unrelated origin | `enableCors()` had no allow list, so every origin was accepted | `configureApp` now restricts CORS to `CLIENT_ORIGIN`. The variable is set on Render after this change is merged |
| Database | A new empty database would have needed the seed | Production reuses the Supabase project that already holds the seeded genres, books, rooms and accounts | No second seed was needed. The migrations are applied by the start command and the seed is idempotent, so it never overwrites a password if it is ever re-run |

### Reusing the seeded Supabase database

The API on Render points `DATABASE_URL` and `DIRECT_URL` at the same Supabase project that development used, so the 5 genres, 16 books, 5 rooms and two accounts were already in place. Every earlier verification run deleted its own test rows, which left the database at its seeded baseline. The trade off is that development and production share data. If this ever carries real members, give production its own project and run `npx prisma migrate deploy` followed by `npx prisma db seed` against it.

## Deployment log

| Date | Step | Outcome |
|---|---|---|
| 2026-12-10 | API running on Render from `api/` with the build and start commands above | Live. `GET /`, `GET /spaces` and `GET /books` answer `200` and `GET /users/profile` answers `401` without a token |
| 2026-12-10 | Client running on Vercel from `client/` with `VITE_API_URL` set | Live. The home page answers `200` |
| 2026-12-10 | Command line probe before the production hardening change | Deep link `404` and open CORS found. Both are addressed by the changes above |
| After merge | Set `CLIENT_ORIGIN` on Render, then audit the live site in a browser | Recorded in the final audit |
