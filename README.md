# BruinRides

BruinRides helps UCLA students share rides to LAX, Union Station, and home for breaks. Drivers post trips with open seats, riders search and request a spot, and everyone coordinates in one place instead of scattered Facebook, Discord, and group chat threads.

Built for CS 35L at UCLA, Fall 2026.

## Features

**Core**
- Sign up and log in with a `@ucla.edu` or `@g.ucla.edu` email
- Post a trip with route, date, time, seats, price, and notes
- Browse and search upcoming trips by destination and date
- Request a seat, and let drivers accept or decline requests
- A "My Trips" dashboard for trips the user drives and trips they ride

**Planned**
- Real-time group chat for each trip
- Notifications for seat requests and cancellations
- "Looking for a Ride" posts for riders without a car
- Profiles and post-trip ratings
- Stretch goals: map view, cost splitting with Venmo links, calendar export, email reminders

## Tech Stack

| Layer     | Tools                                 |
|-----------|---------------------------------------|
| Frontend  | React (Vite), React Router            |
| Backend   | Node.js, Express (REST API)           |
| Database  | PostgreSQL                            |
| Auth      | bcrypt password hashing, JWT sessions |
| Real-time | Socket.IO                             |

## Getting Started

The project currently uses temporary in-memory trip data. PostgreSQL and actual
UCLA login are planned but are not integrated yet.

```bash
git clone https://github.com/sahil123334/BruinRides.git
cd BruinRides

# backend (local demo of User Story 2)
cd server
npm ci
DEMO_AUTH=1 npm run dev

# frontend (new terminal)
cd ../client
npm ci
npm run dev
```

On Windows PowerShell, use `$env:DEMO_AUTH = "1"` followed by `npm run dev`
instead of the single-line `DEMO_AUTH=1 npm run dev` command.

Open the local URL Vite prints (usually http://localhost:5173/trips/new).
The frontend proxies `/api` requests to Express on port 3001.

`DEMO_AUTH=1` enables a **fake local driver** so you can test posting a trip
before User Story 1 is merged. Do not enable this flag in a deployed app.
Without it, posting trips returns HTTP 401 until real authentication is wired.

### User Story 2: Post a trip

- `POST /api/trips` accepts `origin`, `destination`, `departure_time` (ISO 8601
  with timezone), `seats_total` (integer 1-7), `price` (0-100, up to 2 decimal
  places), and optional `notes`.
- The API returns HTTP 400 with an `errors` object for invalid fields, HTTP 401
  when the user isn't signed in, or HTTP 201 with the new trip and a `Location`
  header when successful.
- After posting, the browser navigates to `/trips/:id`, which uses the existing
  `GET /api/trips/:id` endpoint.
- Created trips are currently stored in the same in-memory list as User Story 4's
  sample trips. **They disappear when the server restarts.** Replace this list
  with the team's PostgreSQL queries when the schema is ready.
- Once User Story 1 is available, its authentication middleware should set
  `req.user = { id, name }` before the trip routes, and the local demo flag
  should be removed.

Run the tests and checks before opening a pull request:

```bash
cd server
npm ci
npm test

cd ../client
npm ci
npm test
npm run lint
npm run build
```

For a normal (non-demo) backend start after authentication is integrated:

```bash
cd server
npm install
npm run dev
```

## Workflow

- Create a feature branch for each user story: `feature/us2-post-trip`
- Open a pull request into `main` / potentially get teammates' review before merging, especially for bigger features
- Track user stories and bugs in GitHub Issues

## Team
Sahil Reddy, Jaivin Phabiani, Shreyam Battacharya, Akhil Byju, Raghav Arul
