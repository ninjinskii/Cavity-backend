# Cavity backend

Node.js 24 and Express 5 backend for the Cavity Android app. The API and `public/` pages share one HTTP port.

## Local development

```sh
docker compose up --build -d
```

Compose starts MySQL 8.4 and loads `schema.sql` into the new database. The API is available at `http://localhost:8000/`. For a persistent Compose database, schema changes must be applied explicitly; the initialization script only runs on a fresh volume.

Without Docker, use Node.js 24 and MySQL 8.4, load `schema.sql` with `mysql -u root -p < schema.sql`, then run `npm ci` and `npm run dev`. For production, run `npm run build` followed by `npm start`. The build bundles the API into `dist/api/main.js` and copies the static pages to `dist/public/`.

For Hostinger's managed Node.js hosting, select Node.js 24, use `npm run build` as the build command, and start the application with `npm start` (entry file `dist/api/main.js` if Hostinger asks for one). Keep the project root as the root directory so `package.json` and `public/` are included. Set production environment variables in Hostinger's dashboard.

## Configuration

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Required MySQL URL, for example `mysql://cavity:password@127.0.0.1:3306/cavity`. |
| `RATE_LIMIT_DATABASE_URL` | Optional MySQL URL for shared rate limits; defaults to `DATABASE_URL`. |
| `TOKEN_SECRET` | JWT signing secret; production requires at least 100 characters. Keep its old value to retain existing sessions. |
| `DEVELOPMENT_MODE=1` | Log confirmation and recovery links instead of sending email; use the local error reporter. |
| `SENDINBLUE_API_KEY` | Brevo API key for account emails in production. |
| `PORT` | HTTP port, default `8000`. |
| `MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL=1` | Allow password key retrieval for local development without TLS. Use TLS or a trusted server key for remote MySQL. |

## Checks

```sh
npm test
npm run typecheck
npm run lint
```

Set `RATE_LIMIT_TEST_DATABASE_URL` to a disposable MySQL database URL to run the rate limiter concurrency test. Keep `TOKEN_SECRET`, account password hashes and `session_version` when importing existing data. The branch contains the MySQL schema and runtime. Importing existing PostgreSQL data is a separate migration step.

## Import existing PostgreSQL data

The one-time script `scripts/migrate-postgres-to-mysql.mjs` copies the 16 account and content tables. It leaves out `rate_limit_counter`, whose counters are temporary. It copies password hashes, account IDs, reset tokens and `session_version` unchanged. The script does not read or print passwords or row contents in its progress output.

1. Create a fresh, empty MySQL database with `mysql -u root -p < schema.sql`.
2. Install dependencies with `npm ci` on Node.js 24. Set `POSTGRES_URL` and `MYSQL_URL` to connection URLs for the source and destination databases. Keep credentials outside shell history, for example in a private environment file loaded by your shell.
3. Run `node scripts/migrate-postgres-to-mysql.mjs --check` to compare tables and columns, confirm the MySQL tables are empty, and detect references to missing accounts that MySQL foreign keys would reject.
4. Stop writes to PostgreSQL, then run `node scripts/migrate-postgres-to-mysql.mjs --execute` while writes remain stopped. The import uses a PostgreSQL snapshot and one MySQL transaction. If a copy or verification fails, the MySQL transaction is rolled back.
5. Keep the original `TOKEN_SECRET` in the new backend if existing JWTs must remain valid. Start the new backend only after the script reports a committed migration.

The script rejects a nonempty destination. Recreate the MySQL database from `schema.sql` before retrying after a previously committed run. For a remote MySQL server, use a protected connection. `MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL=1` is available only for trusted local development without TLS.
