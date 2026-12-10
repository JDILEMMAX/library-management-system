# Deployment

How the Library Management System is shipped: the NestJS API on **Render**, the React client on **Vercel** and PostgreSQL on **Supabase**.

> **Status: not deployed yet.** The commands and settings below are ready. The live URLs, the notes from the first deployment and the issue log are filled in after the live deployment.

## Live URLs

| Part | Platform | URL |
|---|---|---|
| Client | Vercel | `TO BE ADDED AFTER DEPLOYMENT` |
| API | Render | `TO BE ADDED AFTER DEPLOYMENT` |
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

- `npx prisma generate` is required in the build. The Prisma Client is generated code that is not committed, and without it the service crashes on startup.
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
| Environment Variable | `VITE_API_URL` set to the Render URL |

## Two changes that go with the first deployment

These are small code changes made when the real URLs exist, so the repository always matches what is live.

1. **Restrict CORS.** `configureApp` in `api/src/app.setup.ts` currently calls `app.enableCors()`, which allows every origin. In production it should allow only the Vercel URL, read from an environment variable such as `CLIENT_ORIGIN`.
2. **Single page app rewrite.** Add `client/vercel.json` with a rewrite of every path to `/index.html`. Without it, refreshing a deep link such as `/books/7` or `/admin` returns a `404` because Vercel looks for a file at that path.

```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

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

To be completed after the live deployment. Each row records a real problem met while deploying and how it was fixed.

| Area | Symptom | Cause | Fix |
|---|---|---|---|
| | | | |

## Deployment log

| Date | Step | Outcome |
|---|---|---|
| | | |
