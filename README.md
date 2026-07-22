# URL Shortener — Build Summary

A REST API-first URL shortener built with Node.js, Express, and PostgreSQL. This doc walks through what was built, why, and how each file works — so it can be revisited later or used as capstone documentation.

## Tech Stack

- **Backend:** Node.js + Express
- **Database:** PostgreSQL (`pg` driver)
- **Dev tooling:** nodemon (auto-restart on file changes)
- **Config:** dotenv (environment variables)

## Project Structure

```
url-shortner/
├── db/
│   └── pool.js          # PostgreSQL connection pool
├── models/
│   └── urlModel.js       # SQL queries (create, lookup, click tracking)
├── controllers/
│   └── urlController.js  # Request/response handling + validation
├── routes/
│   └── urls.js            # Maps HTTP paths to controller functions
├── index.js               # App entry point
├── .env                    # DB credentials (not committed to git)
└── package.json
```

## Steps We Followed

### 1. Project setup
```bash
mkdir url-shortener && cd url-shortener
npm init -y
npm install express pg dotenv
npm install -D nodemon
```
Installed Express (server framework), `pg` (Postgres client), `dotenv` (env vars), and `nodemon` as a dev dependency.

Added scripts to `package.json`:
```json
"scripts": {
  "dev": "nodemon index.js",
  "start": "node index.js"
}
```

### 2. Folder structure
```bash
mkdir routes controllers db models
```
Kept each concern separate:
- `db/` — connection setup only
- `models/` — talks to the database (SQL queries)
- `controllers/` — business logic; takes a request, calls a model, sends a response
- `routes/` — just maps a URL path + HTTP method to a controller function

### 3. PostgreSQL installation & setup (macOS)
```bash
brew install postgresql@16
brew services start postgresql@16
createdb urlshortener
```
Created the `urlshortener` database locally.

### 4. Database schema
```sql
CREATE TABLE urls (
  id SERIAL PRIMARY KEY,
  short_code VARCHAR(10) UNIQUE,
  long_url TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  click_count INTEGER DEFAULT 0
);

CREATE INDEX idx_short_code ON urls(short_code);
```
- `id SERIAL` — auto-incrementing integer, used to generate the short code
- `short_code` — the actual short identifier users hit (e.g. `short.ly/1`)
- `click_count` — basic analytics without needing a separate table
- Index on `short_code` — redirects are the most frequent operation (read-heavy), so this lookup needs to be fast

### 5. Database connection — `db/pool.js`
```js
require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT || 5432,
});

module.exports = pool;
```
**Logic:** creates a reusable connection pool to Postgres instead of opening a new connection per request (much more efficient). Every model file imports this same `pool` to run queries.

### 6. Environment variables — `.env` (project root)
```
DB_USER=your_mac_username
DB_HOST=localhost
DB_NAME=urlshortener
DB_PASSWORD=
DB_PORT=5432
```
Keeps DB credentials out of source code. Added to `.gitignore` so it's never pushed to a repo.

### 7. Short code generation logic — inside `models/urlModel.js`
```js
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

function toBase62(num) {
  let result = '';
  while (num > 0) {
    result = ALPHABET[num % 62] + result;
    num = Math.floor(num / 62);
  }
  return result || '0';
}
```
**Logic:** converts the auto-incrementing `id` (base 10) into a base62 string using 62 possible characters per digit. This keeps short codes compact — e.g. id `12345` becomes a handful of characters instead of a long number.

### 8. Model — `models/urlModel.js`
```js
async function createUrl(longUrl) {
  const insertResult = await pool.query(
    'INSERT INTO urls (long_url) VALUES ($1) RETURNING id',
    [longUrl]
  );
  const id = insertResult.rows[0].id;

  const shortCode = toBase62(id);
  await pool.query(
    'UPDATE urls SET short_code = $1 WHERE id = $2',
    [shortCode, id]
  );

  return shortCode;
}
```
**Logic:** insert-first, encode-second. We need the database-generated `id` before we can create the short code, so we:
1. Insert the row (without `short_code` yet) → get back the auto-generated `id`
2. Base62-encode that `id`
3. Update the row with the resulting `short_code`

This guarantees no collisions — every `id` is unique by definition, so no retry logic is needed.

Also included:
- `findByShortCode(shortCode)` — looks up a row by its short code (used on redirect)
- `incrementClickCount(shortCode)` — increments the click counter each time a short link is visited

### 9. Controller — `controllers/urlController.js`
Two handlers:
- **`handleCreateUrl`** — validates the incoming `longUrl` (must exist, must be a valid URL via the built-in `URL()` constructor), calls `createUrl()`, returns the short code + full short URL as JSON
- **`handleRedirect`** — looks up the short code, returns `404` if not found, increments the click count, then issues an HTTP `302` redirect to the original long URL

**Logic:** controllers are the "translation layer" — they take raw HTTP request data, hand off the actual work to the model, and shape the model's result into an HTTP response (status codes + JSON).

### 10. Routes — `routes/urls.js`
```js
router.post('/api/urls', handleCreateUrl);
router.get('/:shortCode', handleRedirect);
```
**Logic:** routes contain no logic themselves — they just wire an HTTP method + path to the controller function responsible for it. `POST /api/urls` creates a new short link; `GET /:shortCode` is the redirect endpoint (`:shortCode` is a dynamic route parameter).

### 11. Entry point — `index.js`
```js
const express = require('express');
require('dotenv').config();

const app = express();
app.use(express.json());

const urlRoutes = require('./routes/urls');
app.use('/', urlRoutes);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
```
**Logic:** `express.json()` middleware parses incoming JSON request bodies automatically (needed for the `POST /api/urls` body). All routes from `routes/urls.js` are mounted at the root path. Server starts listening on port 3000.

## Testing (via Postman)

**Create a short URL:**
- `POST http://localhost:3000/api/urls`
- Body → raw → JSON: `{ "longUrl": "https://www.google.com" }`
- Returns: `{ "shortCode": "1", "shortUrl": "http://localhost:3000/1" }`

**Test the redirect:**
- `GET http://localhost:3000/1` → redirects to `https://www.google.com`

**Error cases confirmed:**
- Invalid URL string → `400`
- Non-existent short code → `404`

## What's Working End-to-End

Request → Express route → Controller (validation) → Model (SQL query via connection pool) → PostgreSQL → response back to client. Confirmed both the create flow and the redirect flow work, including click count incrementing on each visit.

## Possible Next Steps (Stretch Features)

- Custom aliases (user-chosen short codes)
- Link expiration (`expires_at` column + check on redirect)
- Full click analytics (separate `clicks` table: timestamp, referrer, etc.)
- Redis caching in front of the `short_code` lookup for scale
- Rate limiting on the create endpoint
- User accounts (auth) so users can manage their own links
