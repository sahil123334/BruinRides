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

Open the local URL Vite prints (usually http://localhost:5173/trips).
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

### User Story 3: Browse and search trips

- `/trips` is the browse page and the default home page. Search by a partial
  destination (case-insensitive), a departure date, or both. Filters are saved
  in the URL, including when refreshing or using the browser's Back button.
- `GET /api/trips?destination=LAX&date=2026-11-25` returns a JSON array of
  matching trips, earliest departure first. Both filters are optional. Only
  future trips with open seats are returned; cancelled trips are excluded.
- Dates use the `America/Los_Angeles` calendar day, including daylight-saving
  changes. The browse page also displays departures in Los Angeles time.
- Invalid filters return HTTP 400 with an `errors` object. A valid search with
  no matches returns HTTP 200 with `[]`; the page shows “No trips found.”
- Each result links to the existing trip detail page. Posting a trip makes it
  immediately searchable. Browsing does not require the demo authentication flag.
- Storage is still in memory. The database integration must preserve these API
  fields, including converting stored `price_cents` into `price` in dollars
  and calculating `seats_available` from accepted requests.
### User Story 4: View trip details
- /trips/:id shows the driver, route, departure (in Los Angeles time), available seats out of the total, price per seat, and the driver's notes.
- GET /api/trips/:id returns the trip, HTTP 404 for an unknown trip, or HTTP 400 for an ID that isn't a positive integer.
- GET /api/me returns the signed-in user's { id, name }, or HTTP 401 when nobody is signed in. The page compares this ID with the trip's driver_id.
- The driver sees Edit and Cancel on their own trip. Everyone else sees Request a Seat, disabled when the trip is full or cancelled. User Story 7 wires up Edit and Cancel, and User Story 5 wires up Request a Seat.
- Once User Story 1 lands, its middleware only needs to set req.user; /api/me and the detail page then work with real accounts.
### User Story 12: Sort and advanced filters

- Combine destination and departure date with a maximum price per seat and a
  minimum number of available seats. Select earliest departure, lowest price,
  or highest price, then click **Search trips** to apply the search.
- Filters and sorting are saved in the URL, including through refresh,
  Back/Forward navigation, and returning from trip details. **Clear filters**
  resets all fields and returns to earliest-departure order.
- The same `GET /api/trips` endpoint accepts these additional optional parameters:

| Parameter | Accepted values | Default |
| --------- | --------------- | ------- |
| `max_price` | Dollars from 0 to 100, with up to 2 decimal places | No price limit |
| `min_seats` | Integer from 1 to 7; checks available seats, not total capacity | 1 |
| `sort` | `departure`, `price_asc`, or `price_desc` | `departure` |

For example:

```text
GET /api/trips?destination=LAX&date=2026-11-25&max_price=15.50&min_seats=2&sort=price_asc
```

- Price and seat limits are inclusive; `max_price=0` finds free rides. All
  filters apply together, and past, full, and cancelled trips remain excluded.
- Equal prices are ordered by earliest departure, then trip ID. Departure
  sorting also uses trip ID to break ties. Searching does not reorder storage.
- Omitted or empty parameters use their defaults. Invalid values, unsupported
  sort orders, and repeated parameters return HTTP 400 with field-specific
  messages in `errors`; the page displays those messages so the search can be
  corrected. A valid search with no matches returns HTTP 200 with `[]`.

The backend tests cover filtering, price and seat boundaries, sort orders and
ties, validation, timezone boundaries, and searching a newly posted trip.
Browser tests exercise combined filters, the real post/search/detail flow,
URL restoration, history, clearing filters, and recovery from invalid searches.
They also simulate loading, server failure, retry, and an outdated response.
To run them, install dependencies in both `server` and `client`, then:

```bash
cd client
npx playwright install chromium  # once per machine/browser update
npm run test:e2e
```

The browser suite starts and stops its own local demo backend on port 3001 and
Vite on port 5174. Stop any existing servers on those ports before running it.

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
