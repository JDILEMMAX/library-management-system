<div align="center">

# Library Management System

### Full-Stack NestJS + Prisma + PostgreSQL API

![Stack](https://img.shields.io/badge/stack-NestJS%20%7C%20Prisma%20%7C%20PostgreSQL-blueviolet?style=flat-square)
![Language](https://img.shields.io/badge/language-TypeScript-3178C6?style=flat-square)
![ORM](https://img.shields.io/badge/ORM-Prisma%20v6-2D3748?style=flat-square)
![Auth](https://img.shields.io/badge/auth-JWT%20%7C%20Passport%20%7C%20RBAC-orange?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-lightgrey?style=flat-square)
![PLP Cohort](https://img.shields.io/badge/PLP-Exclusive%20SE%20Cohort-purple?style=flat-square)

*Power Learn Project - Exclusive Software Engineering Cohort | Week 1: Data Layer | Week 2: Complete Backend*

</div>

---

## Executive Summary

A production-grade library management API built on NestJS 12, Prisma 6 and PostgreSQL. The system models users with role-based access (Patron and Librarian), a normalized genre catalogue, a book inventory with per-copy tracking and a stretch Review entity for reader feedback.

Week 1 established the 3NF data layer. Week 2 adds the full REST surface on top of it: validated CRUD for genres and books with search, filtering and pagination, JWT authentication with bcrypt password hashing, role-based authorization that restricts every write route to librarians and rate limiting on the credential endpoints.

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
| `BooksModule` | Full CRUD for books with genre filter, case-insensitive search and pagination |

### Security model

- **Roles are server-authoritative.** `POST /auth/register` always creates a `PATRON`. Any `role` field in the body is stripped by the whitelist `ValidationPipe`.
- **Password hashes never leave the service layer.** Every user query uses an explicit `select` allowlist (`api/src/users/user.select.ts`) that omits `password`.
- **Tokens are re-checked against the database.** `JwtStrategy.validate()` loads the account on every guarded request, so a deleted or demoted user loses access immediately instead of when the token expires (1 hour).
- **Guards fail closed.** `RolesGuard` denies the request when no authenticated user is attached.
- **Login does not leak which emails exist.** Unknown emails and wrong passwords return the same `401` and take comparable time.
- **Rate limiting.** 100 requests per minute globally, 5 per minute on `POST /auth/login` and 10 per minute on `POST /auth/register`.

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
| GET | `/books` | Public | List books. Query: `genreId`, `search`, `page` (default 1), `limit` (default 10, max 100) |
| GET | `/books/:id` | Public | Get one book with its genre |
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
|   +-- postman_collection.json        40 requests covering every endpoint with test scripts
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
