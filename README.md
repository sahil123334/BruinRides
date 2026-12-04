# BruinRides

A rideshare board for UCLA students.

## Contents

1. [About](#about)
2. [Setup](#setup)
3. [Testing](#testing)
4. [Diagrams](#diagrams)
5. [API Reference](#api-reference)
6. [AI Usage](#ai-usage)
7. [Team](#team)

## About

BruinRides helps UCLA students share rides to LAX, Union Station and home for breaks. Drivers post trips with open seats, riders search and request a spot, and everyone coordinates in one place instead of scattered group chats. Only verified `@g.ucla.edu` Google accounts can sign in, so every rider and driver is a UCLA student.

Built for CS 35L at UCLA, Fall 2026.

**Features**

- Sign in with a UCLA Google account
- Post a trip with route, date, time, seats, price and notes
- Browse and search trips by destination and date, with sorting and advanced filters
- View trip details, and request a seat or withdraw a request
- Drivers accept or decline seat requests
- A "My trips" dashboard for the trips you drive and ride in, where drivers can edit or cancel a trip
- A group chat for each trip, open to the driver and accepted riders
- Notifications for seat requests, decisions and cancellations
- "Looking for a Ride" posts that drivers can turn into a trip offer
- Profiles with major and year, and post-trip ratings between people who rode together

**Tech stack**

| Layer | Tools |
| --- | --- |
| Frontend | React (Vite), React Router |
| Backend | Node.js, Express 5 (REST API) |
| Database | PostgreSQL hosted on Supabase, through the `pg` driver |
| Auth | Google Sign-In, session in an httpOnly JWT cookie |
| Live updates | Polling (chat every 1s, trip status every 2s, notifications every 10s) |
| Testing | `node:test`, `pg-mem` (in-memory Postgres), Playwright |

## Setup

### Requirements

- Node.js 20.12 or newer (the server reads `.env` with Node's built-in loader)
- npm

### Quick start (no accounts or database needed)

This runs the full app with data kept in memory and a demo login, so you can try every feature without Google or Supabase. Data resets when the server restarts.

```bash
git clone https://github.com/sahil123334/BruinRides.git
cd BruinRides

# terminal 1: backend on http://127.0.0.1:3001
cd server
npm ci
DEMO_AUTH=1 npm run dev
```

```bash
# terminal 2: frontend
cd client
npm ci
npm run dev
```

Open http://localhost:5173. Vite forwards every `/api` request to the backend on port 3001.

On Windows PowerShell, start the backend with `$env:DEMO_AUTH = "1"; npm run dev`.

`DEMO_AUTH=1` adds a **Demo user** dropdown in the header (Demo Driver 999, Demo User 201, Demo User 202), so one person can act as both driver and rider. The server ignores it when `NODE_ENV=production`, and a real Google login always takes priority. Do not enable it in a deployed app.

**Try it:**
1. As Demo Driver, click **Post a trip**.
2. Switch to Demo User 201 and click **Request a Seat** on that trip.
3. Switch back to Demo Driver, open **My trips** and accept the request.
4. Open the trip chat, check **Notifications**, and click a name to see that person's profile.

### Full setup (Google login and Supabase)

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

| Variable | File | Value |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | `server/.env` | The team's Google OAuth Client ID (ask Jaivin) |
| `VITE_GOOGLE_CLIENT_ID` | `client/.env` | The same Client ID |
| `JWT_SECRET` | `server/.env` | Generate one: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `DATABASE_URL` | `server/.env` | Supabase > **Connect** > **Session pooler** connection string (ask Jaivin for access) |

Then start both servers as in the quick start, without `DEMO_AUTH`:

```bash
cd server && npm run dev
cd client && npm run dev
```

- Open **http://localhost:5173**, not `127.0.0.1`; Google only accepts the `localhost` address.
- While the Google app is in testing mode, your UCLA email must be on the project's test-user list.
- On startup the server creates any missing tables from `server/schema.sql`.
- Without all three server variables, the server still starts, but login is off and data stays in memory.

## Testing

### How to run the tests

Install the browser for the end-to-end tests once, then run each suite:

```bash
# one time: browser for the end-to-end tests
cd client
npx playwright install chromium

# server: unit, API and database store tests
cd ../server
npm test

# client: unit tests, lint and production build
cd ../client
npm test
npm run lint
npm run build

# end-to-end browser tests
npm run test:e2e
```

Stop your own dev servers before `npm run test:e2e`. Playwright starts its own backend (port 3001) and frontend (port 5174).

**Tests never touch Supabase.** Store tests use `pg-mem`, an in-memory Postgres that starts empty for every test. API tests pass in-memory stores to `createApp`, and the browser tests run the server with `DATABASE_URL` blanked and `DEMO_AUTH=1`. Google's sign-in is stubbed in `server/test/auth.test.js` and replaced with a fake script in `client/e2e/login.spec.js`.

Every store is tested twice with the same test file: once as the Postgres version (through `pg-mem`) and once as the in-memory version. The fast in-memory store therefore can't drift from what the real database does.

## Diagrams

### Class Diagram

![Class Diagram](docs/ClassDiagram.png)

Shows the core data entities, their key fields, and relationships, including users, trips, ride and seat requests, notifications, chat, profiles, and ratings.

### Sequence Diagram

![Sequence Diagram](docs/SequenceDiagram.png)

Shows how drivers and riders interact with the React client, Express API, Google Identity, and PostgreSQL across sign-in, trip search, seat requests, chat, notifications, and cancellation.

## API Reference

Signed-in routes return 401 when nobody is signed in. Bad input returns 400 with an `errors` object, a missing record returns 404, someone who isn't allowed gets 403, and an action that conflicts with the trip's state (full, cancelled, departed, duplicate) returns 409.

| Area | Endpoint | Behavior |
| --- | --- | --- |
| Auth | `POST /api/auth/google` | Verifies the Google token and the `@g.ucla.edu` Workspace account, then sets the session cookie |
| | `GET /api/auth/me` | Current user from the session |
| | `POST /api/auth/logout` | Clears the session cookie |
| | `GET /api/me` | The signed-in user's `{ id, name }` |
| Trips | `POST /api/trips` | Post a trip. 201 with a `Location` header |
| | `GET /api/trips` | Search upcoming trips with open seats. Optional `destination` and `date` filters, plus sorting and advanced filters |
| | `GET /api/trips/:id` | One trip |
| | `PATCH /api/trips/:id` | Driver edits the trip. Seats can't drop below accepted riders |
| | `POST /api/trips/:id/cancel` | Driver cancels the trip; riders are notified once |
| | `GET /api/me/trips` | `{ driving, riding }` for the dashboard |
| Seat requests | `POST /api/trips/:id/seat-requests` | Request a seat |
| | `GET /api/trips/:id/seat-requests/mine` | Your request on this trip, or `null` |
| | `GET /api/trips/:id/seat-requests` | Driver only: every request on the trip |
| | `DELETE /api/seat-requests/:id` | Withdraw your pending request |
| | `POST /api/seat-requests/:id/accept` | Driver accepts; takes one seat atomically |
| | `POST /api/seat-requests/:id/decline` | Driver declines |
| Chat | `GET /api/trips/:id/chat/messages` | Driver and accepted riders only |
| | `POST /api/trips/:id/chat/messages` | Send a message (up to 1000 characters) |
| Notifications | `GET /api/notifications` | Your notifications, newest first |
| | `GET /api/notifications/unread-count` | `{ count }` |
| | `POST /api/notifications/:id/read` | Mark one as read |
| | `POST /api/notifications/read-all` | Mark all as read |
| Ride requests | `POST /api/ride-requests` | Post a "Looking for a Ride" request |
| | `GET /api/ride-requests` | List requests with optional `destination` and `date` filters |
| | `GET /api/ride-requests/:id` | One request, used to prefill a trip offer |
| Profiles and ratings | `GET /api/users/:id/profile` | Profile, average rating and reviews |
| | `PATCH /api/me/profile` | Edit your own major and year |
| | `GET /api/trips/:id/ratings/mine` | Who you've already rated on this trip |
| | `POST /api/trips/:id/ratings` | Rate someone you shared a departed trip with, once per trip |

**Database:** tables are `users`, `trips`, `ride_requests`, `seat_requests`, `notifications`, `chat_messages`, `profiles` and `ratings`, all defined in `server/schema.sql`. Routes never write SQL; they call the store files. The database also enforces rules with `UNIQUE` and `CHECK` constraints, such as one seat request per rider per trip and ratings from 1 to 5 stars. Tables don't reference each other with foreign keys yet, because demo users have no row in `users`.

## AI Usage

The team used generative AI (Claude Code/Codex) in these ways:

1. **Writing tests from behaviors we chose.** We listed out each behavior and edge case first that we planned on covering, had the AI write the test, and checked that it asserted the right thing and failed for the right reason before writing the code. Red/green commit pairs in the history show each step.
2. **Moving data into Postgres.** The stores, their tests and the route refactor were generated with AI because the database work started late. We set the design first: one store per table with plain SQL, an in-memory version of each store, seat-taking as a single atomic `UPDATE`, and no changes allowed to existing tests. Every change was reviewed and run before committing, and all existing server and browser tests had to pass unchanged.
3. **Explaining concepts and bugs**, such as what Google's `hd` claim proves and why an httpOnly cookie is safer than `localStorage`.
4. **Building User Stories 5 and 9.** For Request a Seat (US 5) and Request Notifications (US 9), AI was also used to develop the feature code itself, not just the tests. The behaviors, endpoints and edge cases were defined first, and every change was reviewed and had to pass the full test suite before merging.

All AI-generated code was reviewed by the team member who committed it.

## Team

Jaivin Phabiani, Shreyam Battacharya, Akhil Byju, Sahil Reddy, Raghav Arul

**Workflow:** each user story lives on its own `feature/` branch and merges into `main` through a pull request. Commit messages use `test:`, `feat:`, `refactor:`, `fix:`, `chore:` and `docs:` prefixes, with failing tests committed before the code that makes them pass.


