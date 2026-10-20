# Cavity backend

Backend for the Cavity Android app, running on Node.js 24 and Express 5. It serves both the API and the static pages in `public/` (including `/` and `/recover.html`) on the same port.

## Local development with Docker

Start the [Traefik proxy](https://github.com/ninjinskii/traefik) if you want to use `https://cavity.njk.localhost`, then run:

```bash
docker compose up --build -d
```

The app is also available directly at `http://localhost:8000/`, without Traefik. Compose runs `npm run dev`, which restarts the server when the source changes. View its logs with `docker compose logs -f web`.

On a new PostgreSQL database, load the complete schema:

```bash
docker compose exec -T db psql -U postgres -d cavity < schema.sql
```

For an existing database, apply any migrations it has not yet received, in order. The Node migration adds `migrations/20261020_rate_limit_counter.sql`:

```bash
docker compose exec -T db psql -U postgres -d cavity < migrations/20261020_rate_limit_counter.sql
```

## Run and check without Docker

Use Node.js 24 and a running PostgreSQL database. Install the locked dependencies, set the environment variables described below, then run:

```bash
npm ci
npm run dev
```

Use `npm start` to run without file watching. Run the checks with:

```bash
npm test
npm run typecheck
npm run lint
```

The tests use Node's test runner and retain the existing BDD suites. Set `RATE_LIMIT_TEST_DATABASE_URL` to a PostgreSQL database containing the rate limit table to run the database concurrency test; without it, that test is skipped. The same checks can be run in Compose with `docker compose exec web npm test` (and the corresponding `typecheck` or `lint` command).

## Configuration

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port; defaults to `8000`. |
| `DEVELOPMENT_MODE=1` | Use the local PostgreSQL DAOs and log account confirmation and recovery links instead of sending email. |
| `DATABASE_URL` | Local PostgreSQL connection in `user,password,host,port,database` format when development mode is enabled. Compose supplies `postgres,plout,db,5432,cavity`. |
| `SUPABASE_URL`, `SUPABASE_KEY` | Supabase API credentials for account and data access outside development mode. |
| `RATE_LIMIT_DATABASE_URL` | Direct PostgreSQL connection string for the shared rate limiter in production. The rate limit migration must be applied there. In development mode, `DATABASE_URL` is used if this is unset. |
| `TOKEN_SECRET` | JWT signing secret. Production requires at least 100 characters. Keep the existing value when migrating so issued tokens remain valid. |
| `SENDINBLUE_API_KEY` | Brevo API key used to send account emails in production. |

## Deployment

Build the image with `docker build .` or deploy the Node.js 24 application with `npm ci` and `npm start`. The service listens on `PORT` or `8000`, and serves `public/` together with the API. Configure the production variables above, apply `migrations/20261020_rate_limit_counter.sql` to the rate limit database, and keep the existing `TOKEN_SECRET` during the cutover. No hosting provider is configured in this repository.
