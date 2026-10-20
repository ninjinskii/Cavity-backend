# Cavity backup API

Backend for the Cavity Android app. The service runs on Node.js 24 and Express 5.

## Local development

Start the [Traefik](https://github.com/ninjinskii/traefik) proxy, then:

```bash
docker compose up --build -d
```

The API is available at `https://cavity.njk.localhost` and listens on port 8000 in the container. Compose starts the app in watch mode. To initialize a fresh PostgreSQL database, apply `schema.sql` to the local `cavity` database. For an existing database, apply `migrations/20261020_rate_limit_counter.sql` once.

```bash
docker compose exec -T db psql -U postgres -d cavity < schema.sql
```

The local app uses `DATABASE_URL=postgres,plout,db,5432,cavity`. In production it uses `SUPABASE_URL` and `SUPABASE_KEY` for account and data access. The shared rate limiter requires `RATE_LIMIT_DATABASE_URL`, a direct PostgreSQL connection string to a database where the rate limit migration has been applied. The production service also needs `TOKEN_SECRET` (at least 100 characters) and `SENDINBLUE_API_KEY` for account emails.

## Tests

```bash
npm install
npm test
npm run typecheck
```

The tests run with Node's test runner and keep the existing BDD suites. Set `RATE_LIMIT_TEST_DATABASE_URL` to a dedicated PostgreSQL test database to run the concurrency test; otherwise that test is skipped. The Docker development container can run the same commands through `docker compose exec web`.

## Deployment

Build the Docker image and set the production environment variables above. The target hosting platform is still to be selected. Apply the rate limit migration before switching traffic. The service listens on `PORT` or 8000 by default.
