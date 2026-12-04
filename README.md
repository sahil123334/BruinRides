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
- "Looking for a Ride" posts and prefilled trip offers (local demo)
- Profiles with major and year, and post-trip ratings between people who rode together

**Planned**
- Real-time group chat for each trip
- Notifications for seat requests and cancellations
- Profiles and post-trip ratings
- Stretch goals: map view, cost splitting with Venmo links, calendar export, email reminders

## Tech Stack

| Layer     | Tools                                 |
|-----------|---------------------------------------|
| Frontend  | React (Vite), React Router            |
| Backend   | Node.js, Express (REST API)           |
| Database  | PostgreSQL (hosted on Supabase, `pg`) |
| Auth      | Google Sign-In (UCLA), JWT cookie     |
| Real-time | Socket.IO                             |

## Getting Started

All data (users, trips, ride requests, seat requests, notifications and chat)
is stored in PostgreSQL when `DATABASE_URL` is set (see
[Database](#database-supabase-postgres)). Without it, the server keeps data in
memory and loses it on restart. Login uses UCLA Google accounts
(see [Login setup](#user-story-1-log-in-with-a-ucla-google-account)).

```bash
git clone https://github.com/sahil123334/BruinRides.git
cd BruinRides

# backend (local demo of User Story 2)
cd server
npm ci
DEMO_AUTH=1 npm run dev   # or put DEMO_AUTH=1 in server/.env

# frontend (new terminal)
cd ../client
npm ci
npm run dev
```

On Windows PowerShell, use `$env:DEMO_AUTH = "1"` followed by `npm run dev`
instead of the single-line `DEMO_AUTH=1 npm run dev` command.

Open the local URL Vite prints (usually http://localhost:5173/trips).
The frontend proxies `/api` requests to Express on port 3001.

`DEMO_AUTH=1` enables a **fake local driver** so you can test without a Google
account. The header shows it as "Demo Driver (demo)". A real Google login always
takes priority over it. Do not enable this flag in a deployed app.

### Database (Supabase Postgres)

The database is PostgreSQL, hosted on Supabase. The server only uses it as a
plain Postgres database through the standard `pg` driver: no Supabase SDK,
no Supabase Auth, no Supabase-only features.

**Setup:** add `DATABASE_URL` to `server/.env`. Ask Jaivin for it privately (it
contains the database password), or copy it from Supabase > **Connect** >
**Session pooler**. On startup the server creates any missing tables from
`server/schema.sql`.

**Tables:** `users`, `trips`, `ride_requests`, `seat_requests`,
`notifications`, `chat_messages` (all in `server/schema.sql`).

**Where the SQL lives:** only the schema and the store files touch the database:

- `server/schema.sql`: the `CREATE TABLE` statements (safe to run more than once)
- `server/db.js`: runs the schema
- `server/usersStore.js`, `tripsStore.js`, `rideRequestsStore.js`,
  `seatRequestsStore.js`, `notificationsStore.js`, `chatMessagesStore.js`:
  one file per table

Each store file has two versions with the same functions: a Postgres one
(`createTripsStore(pool)`) used by the real server, and an in-memory one
(`createMemoryTripsStore(array)`) used when tests pass arrays into `createApp`.
The same tests run against both, so they behave alike.

Routes call store functions instead of writing SQL, so switching to a local
PostgreSQL only means changing `DATABASE_URL` and the `ssl` option in
`server/index.js`. Switching to another SQL database means changing the driver,
the query placeholders (`$1`) and `schema.sql`.

**Tests never touch Supabase.** Store tests use `pg-mem`, an in-memory
Postgres, so every test starts with an empty database. Route tests and browser
tests use the in-memory stores (browser tests blank `DATABASE_URL` and use
`DEMO_AUTH`).

**Many users at once:** each change is a single `INSERT`, `UPDATE` or `DELETE`,
so Postgres keeps simultaneous requests apart. Accepting a seat only succeeds
while the request is still pending and the trip still has an open seat
(`UPDATE ... WHERE seats_available > 0`), so two clicks can't overbook a trip.
The database also rejects a second seat request from the same rider on a trip.

**Design notes and limits:**

- User ids on trips, requests and messages (`driver_id`, `rider_id`, ...) are not
  foreign keys to `users`, because demo users (`DEMO_AUTH`) have no user row.
  Names are saved on each row instead.
- Tables don't reference each other with foreign keys yet (for example
  `seat_requests.trip_id`). Adding them is the next step.
- The 2 sample trips only load in memory mode; a real database starts empty.

**Note:** Moving all data into Postgres was planned too late. Only the `users`
table existed before this, which was a big oversight on our side. Because of
the deadline, the rest of the database work was written with help from an AI
coding assistant. It followed the same test-first process (failing tests
committed before each change), and every change was reviewed and run by Jaivin
before committing.

### User Story 1: Log in with a UCLA Google account

Students sign in with **Sign in with Google**. Only verified `@g.ucla.edu`
accounts from UCLA's Google Workspace are allowed. Any other account sees
"not a valid UCLA email". Guests can still browse trips. Posting a trip,
requesting a ride, editing a trip, My trips and Notifications ask guests to sign in.

**Setup**

1. `cp server/.env.example server/.env` and `cp client/.env.example client/.env`
2. Put the team's Google OAuth Client ID in both files (ask Jaivin; the client
   secret is not needed).
3. Generate a `JWT_SECRET` for `server/.env`:
   `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
4. Open the app at **http://localhost:5173**, not `127.0.0.1`, which Google
   won't accept. While the Google app is in testing mode, your UCLA email must
   be on the project's test-user list.

Login also needs `DATABASE_URL` (see [Database](#database-supabase-postgres)).
Without `GOOGLE_CLIENT_ID`, `JWT_SECRET` and `DATABASE_URL`, the server still
starts but login is off.

**How it works**

- The browser gets an ID token from Google and sends it to `POST /api/auth/google`.
  The server verifies it with Google, then checks `email_verified`, the
  `@g.ucla.edu` domain, and the Workspace domain (`hd`).
- The server then sets its own 7-day session token in an httpOnly, SameSite=Lax
  cookie (Secure in production). `GET /api/auth/me` returns the current user and
  `POST /api/auth/logout` clears the cookie.
- Every other route gets the logged-in student from that cookie, so `/api/me`,
  posting trips, seat requests and notifications use the real user.

**Assumptions**

- Only `@g.ucla.edu` is allowed. `@ucla.edu` addresses aren't Google accounts,
  so Google sign-in can't verify them.
- Users are stored in the `users` table, keyed by their Google account id
  (`sub`), which never changes, unlike email.

**Tests:** `server/test/auth.test.js` (Google verification is stubbed),
`server/test/usersStore.test.js` (in-memory Postgres) and
`client/e2e/login.spec.js` (Google's sign-in script is replaced with a fake).

### User Story 2: Post a trip

- `POST /api/trips` accepts `origin`, `destination`, `departure_time` (ISO 8601
  with timezone), `seats_total` (integer 1-7), `price` (0-100, up to 2 decimal
  places), and optional `notes`.
- The API returns HTTP 400 with an `errors` object for invalid fields, HTTP 401
  when the user isn't signed in, or HTTP 201 with the new trip and a `Location`
  header when successful.
- After posting, the browser navigates to `/trips/:id`, which uses the existing
  `GET /api/trips/:id` endpoint.
- Created trips are saved in the `trips` table (see
  [Database](#database-supabase-postgres)).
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
- Search reads trips from the `trips` table and keeps these API fields
  (`price` in dollars, `seats_available`).
### User Story 4: View trip details
- /trips/:id shows the driver, route, departure (in Los Angeles time), available seats out of the total, price per seat, and the driver's notes.
- Signed-in viewers can also see accepted riders on the trip detail page; rider names link to their profiles. Pending and declined requests aren't included.
- GET /api/trips/:id returns the trip, HTTP 404 for an unknown trip, or HTTP 400 for an ID that isn't a positive integer.
- GET /api/trips/:id/participants returns the driver and accepted riders to signed-in viewers. Returns HTTP 401 when signed out, 400 for an invalid ID, or 404 for an unknown trip.
- GET /api/me returns the signed-in user's { id, name }, or HTTP 401 when nobody is signed in. The page compares this ID with the trip's driver_id.
- The driver sees Edit and Cancel on their own trip. Everyone else sees Request a Seat, disabled when the trip is full or cancelled. User Story 7 wires up Edit and Cancel, and User Story 5 wires up Request a Seat.
- Once User Story 1 lands, its middleware only needs to set req.user; /api/me and the detail page then work with real accounts.

### User Story 5: Request a seat

- On `/trips/:id`, a signed-in rider clicks **Request a Seat** to create a
  pending request; the button becomes **Withdraw request**. Accepted or declined
  requests show as "Seat confirmed" / "Request declined".
- Requests are blocked (HTTP 409 with an `error`) when the user is the driver,
  already has a request on the trip, or the trip is full, cancelled, or departed.
  Pending requests do **not** use up seats; User Story 6 decrements
  `seats_available` when it accepts.

| Endpoint | Behavior |
| -------- | -------- |
| `POST /api/trips/:id/seat-requests` | Creates a pending request. 201, 400, 401, 404, or 409. |
| `GET /api/trips/:id/seat-requests/mine` | The signed-in user's request on the trip, or `null`. |
| `GET /api/trips/:id/seat-requests` | Driver only (403 otherwise): every request on the trip. |
| `DELETE /api/seat-requests/:id` | Withdraws your own pending request. 204, 404, or 409. |

Seat requests are saved in the `seat_requests` table with fields
`id, trip_id, rider_id, rider_name, status, created_at`.

### User Story 6: Accept or decline seat requests

- Drivers can accept or decline pending requests from **My trips**. Accepting
  reserves one available seat; the server rejects decisions for full trips,
  non-pending requests, cancelled trips, or trips that have departed.
- Before departure, drivers can remove an accepted rider from **My trips**.
  This releases their seat, removes their trip chat access, and notifies them.
- Riders see updated request status in **My trips** and on an open trip detail
  page; those views refresh periodically while visible.
- Accepting, declining, or removing a rider creates a notification for them.

| Endpoint | Behavior |
| -------- | -------- |
| `POST /api/seat-requests/:id/accept` | Driver accepts a pending request. 200, 400, 401, 403, 404, or 409. |
| `POST /api/seat-requests/:id/decline` | Driver declines a pending request. 200, 400, 401, 403, 404, or 409. |
| `DELETE /api/trips/:id/seat-requests/:requestId` | Driver removes an accepted rider before departure, releases the seat, and notifies the rider. 200, 400, 401, 403, 404, or 409. |

### Demo: testing as two users

With `DEMO_AUTH=1`, the dev build shows a **Demo user** dropdown in the navbar.
Post a trip as Demo Driver, switch to Demo User 201 to request a seat, then
switch back to see the notification. This sends an `X-Demo-User-Id` header that
the server only honours in demo mode. Delete `DemoUserSwitcher.jsx`,
`utils/demoUser.js`, and the header check in `getCurrentUser` once real login exists.

### User Story 7: My trips dashboard

- `/dashboard` ("My trips" in the navbar) has two sections. **Driving** lists
  the trips you posted with their status (Upcoming, Full, Departed or
  Cancelled), open seats, accepted riders and pending requests. **Riding** lists
  the seats you requested with their status (Pending, Accepted, Declined or
  Trip cancelled).
- The driver can **Edit** or **Cancel** an upcoming trip from the dashboard or
  the trip page. Edit opens `/trips/:id/edit`, which uses the same form as
  posting. Cancel asks for confirmation first.
- Anyone on a trip can hide it from their own **My trips** list. Hiding does not
  cancel or delete the trip; a message from another user in its group chat makes
  it reappear for the users who hid it.

| Endpoint | Behavior |
| -------- | -------- |
| `GET /api/me/trips` | `{ driving, riding }` for the signed-in user, earliest departure first. 401 when signed out. |
| `DELETE /api/me/trips/:id` | Hides a trip from the signed-in driver's or rider's own list. 204, 400, 401, or 404. |
| `PATCH /api/trips/:id` | Driver edits `origin`, `destination`, `departure_time`, `seats_total`, `price` or `notes`. 200, 400, 401, 403, 404 or 409. |
| `POST /api/trips/:id/cancel` | Driver cancels the trip. Sets `status: "cancelled"` and notifies riders. 200, 401, 403, 404 or 409. |

- Edits are validated with the same rules as posting. `seats_total` can't go
  below the number of accepted riders, and every edit recalculates
  `seats_available` as `seats_total` minus accepted riders.
- The request body can't change `id`, `driver_id`, `status` or
  `seats_available`; only the six fields above are read.
- Cancelled and departed trips can't be edited or cancelled (409). Cancelling
  keeps the trip and its seat requests and notifies every rider with a pending
  or accepted request once, through `notify.tripCancelled` (User Story 9).
- The rules live in `server/tripManagement.js` and `client/src/utils/myTrips.js`
  as plain functions with unit tests. The shared form lives in
  `client/src/components/TripForm.jsx`.

### User Story 8: Trip group chat

- Drivers and accepted riders can open a trip chat from **My trips** or the trip
  details page. Other users receive HTTP 403, including riders with pending or
  declined requests.
- Messages show the sender name and timestamp. The open chat refreshes every
  second while visible so new messages show up for other participants.
- Sending a message makes the trip reappear on other participants' **My trips**
  lists if they had hidden it.
- Chat messages are saved in the `chat_messages` table, so history survives
  server restarts.

| Endpoint | Behavior |
| -------- | -------- |
| `GET /api/trips/:id/chat/messages` | Returns `{ messages }` for the driver or an accepted rider. 200, 400, 401, 403, or 404. |
| `POST /api/trips/:id/chat/messages` | Saves a trimmed message of up to 1000 characters with sender and timestamp. 201, 400, 401, 403, or 404. |

### User Story 9: Request notifications

- The navbar shows **Notifications** with an unread badge (refreshes every 10s
  and on navigation). `/notifications` lists them newest first; clicking one marks
  it read and opens the trip. **Mark all as read** clears the badge.
- Already sent automatically: request submitted and withdrawn (to the driver).
- **For US6 and US7:** call the helpers on `app.locals.notify` in your routes:
  - `notify.seatRequestStatusChanged(trip, request)` after setting
    `request.status` to `"accepted"` or `"declined"` (notifies the rider).
  - `notify.tripCancelled(trip, app.locals.seatRequests)` after cancelling
    (notifies every pending/accepted rider once).

| Endpoint | Behavior |
| -------- | -------- |
| `GET /api/notifications` | The signed-in user's notifications, newest first. |
| `GET /api/notifications/unread-count` | `{ count }` |
| `POST /api/notifications/:id/read` | Marks one read (404 if not yours). |
| `POST /api/notifications/read-all` | Marks all read. 204. |

### User Story 10: Looking for a Ride

- Choose **Request a ride** in the navigation to open `/ride-requests/new`.
  Enter a destination and the earliest and latest departure dates/times.
  The form uses **Los Angeles time**, even when the browser is in another timezone.
- The destination is required and limited to 120 characters after trimming.
  The window must start in the future and end strictly after its start.
  Overnight windows are supported. Invalid entries show inline errors; a failed
  submission keeps the entered values so the rider can correct or retry it.
- Successful posting returns to `/trips?view=requests` with a confirmation.
  The **Looking for a Ride** tab lists requests, including those with no offers,
  ordered by earliest departure and then request ID. A request stays listed until
  its latest departure has passed, including while its window is already open.
- Search requests by a partial destination (case-insensitive), the Los Angeles
  calendar date of the **start** of the window, or both. The tab and applied
  filters survive refresh and Back/Forward navigation. **Clear filters** keeps
  the requests tab selected. Price, seat, and sort controls apply only to trips;
  switching tabs keeps destination/date and drops those trip-specific filters.
- Each request has an **Offer a Ride** link to `/trips/new?ride_request=<id>`.
  The trip form loads the request by ID, prefills the destination and earliest
  departure, and shows the complete requested window. The driver can edit the
  fields and supply the pickup point, capacity, and price. This offer form also
  interprets departure input in Los Angeles time and supports refreshing its link.
- Opening an offer link does not create a trip. Submitting the form creates a
  normal trip; it does not reserve a seat or remove the rider's request.
  Unknown or invalid request links show an error and a link back to requests.
  A failed lookup can be retried before filling out the trip form.

The API uses these endpoints:

| Endpoint | Behavior |
| -------- | -------- |
| `POST /api/ride-requests` | Requires a signed-in user; accepts `destination`, `earliest_departure`, and `latest_departure`. Returns HTTP 201 with the request and a `Location` header, HTTP 400 with field-specific `errors`, or HTTP 401 with an `error`. |
| `GET /api/ride-requests` | Public list with optional `destination` and `date=YYYY-MM-DD` filters. Returns HTTP 200 with an array, including `[]` for no matches. Invalid or repeated filters return HTTP 400 with `errors`. |
| `GET /api/ride-requests/:id` | Public request details. Returns HTTP 200, HTTP 400 for an invalid ID, or HTTP 404 for an unknown request. Errors use an `error` message. |

POST timestamps must be ISO 8601 values with an explicit timezone. Responses
normalize them to UTC. The server generates `id`, `rider_id`, and `created_at`;
the client cannot choose the requester identity. For example:

```json
{
  "destination": "LAX Terminal 4",
  "earliest_departure": "2099-06-02T14:00:00-07:00",
  "latest_departure": "2099-06-02T16:00:00-07:00"
}
```

Ride requests are saved in the `ride_requests` table (see
[Database](#database-supabase-postgres)). Use `DEMO_AUTH=1` for the local demo
described above. The proposed
`ride_requests` table and integration requirements are in
[the schema draft](docs/api-design.md#ride_requests-us10).

Route tests use injected users or demo authentication with the in-memory
store; `server/test/rideRequestsStore.test.js` covers saving to Postgres.

The US10 implementation checkpoint passed 49 backend tests, 14 frontend unit
tests, 40 Chromium browser tests, client lint, and the production build.
The checks can be run from the repository root with:

```bash
cd server
npm test
cd ../client
npm test
npm run lint
npm run build
npm run test:e2e
```

The browser tests cover request creation, validation, filtering, tab/history
restoration, requests without offers, prefilled offers, and recovery from failed
requests. They also check Los Angeles times from a browser in another timezone.
See the browser setup instructions below for installing Chromium and the ports
used by the suite.

### User Story 11: Profiles and ratings

- **Profile** in the navbar opens `/users/me`, where you can set your major and
  year. Anyone signed in can open `/users/:id` to see a person's name, major,
  year, average rating and reviews (newest first, each linking to the rider and
  the trip). Driver names on trip pages and rider names on the dashboard link to
  profiles, so a driver can check a rider before accepting.
- After a trip **departs**, everyone who rode (the driver and accepted riders) sees
  **Rate your trip** on the trip page and can give each other person 1-5 stars
  with an optional comment, once per trip. Cancelled trips can't be rated.

| Endpoint | Behavior |
| -------- | -------- |
| `GET /api/users/:id/profile` | `{ id, name, major, year, average_rating, rating_count, reviews }`. 401, 400 or 404. |
| `PATCH /api/me/profile` | Sets your `major` (up to 80 characters) and `year` (from a fixed list). 400 with `errors`. |
| `GET /api/trips/:id/ratings/mine` | `{ can_rate, reason?, people: [{ id, name, role, rated }] }` for the signed-in user. |
| `POST /api/trips/:id/ratings` | `{ ratee_id, stars, comment? }`. 201, or 400/401/403/404/409 with the reason. |

- Rules live in `server/ratingRules.js` and the routes in `server/ratingRoutes.js`
  (registered with one line in `app.js`). Data is in the `profiles` and `ratings`
  tables; `UNIQUE (trip_id, rater_id, ratee_id)` and `CHECK (stars BETWEEN 1 AND 5)`
  enforce the rules in the database too. `profilesStore.js` and `ratingsStore.js`
  have Postgres and in-memory versions tested together, like the other stores.
- Browser tests can't create a trip that already departed, so
  `e2e/profilesRatings.spec.js` fakes the two rating endpoints for the rating form;
  `server/test/ratings.test.js` covers the real rating rules end to end.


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
