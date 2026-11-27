# Database schema draft

## users

| Field             | Type        | Notes                             |
| ----------------- | ----------- | --------------------------------- |
| id                | integer     | Primary key                       |
| name              | text        | Student name                      |
| email             | text        | Unique UCLA email                 |
| password_hash     | text        | Hashed password                   |
| email_verified_at | timestamptz | Empty until the email is verified |
| created_at        | timestamptz | When the account was created      |

## trips

| Field          | Type        | Notes                                        |
| -------------- | ----------- | -------------------------------------------- |
| id             | integer     | Primary key                                  |
| driver_id      | integer     | References users.id                          |
| origin         | text        | Pickup location                              |
| destination    | text        | Drop-off location                            |
| departure_time | timestamptz | Departure date and time, with timezone       |
| seats_total    | integer     | Passenger seats offered, from 1 to 7         |
| price_cents    | integer     | Price per passenger in cents; 1500 means $15 |
| notes          | text        | Optional extra details                       |
| status         | text        | active or cancelled                          |
| created_at     | timestamptz | When the trip was posted                     |

## seat_requests

| Field      | Type        | Notes                                     |
| ---------- | ----------- | ----------------------------------------- |
| id         | integer     | Primary key                               |
| trip_id    | integer     | References trips.id                       |
| rider_id   | integer     | References users.id                       |
| status     | text        | pending, accepted, declined, or withdrawn |
| created_at | timestamptz | When the request was made                 |

## ride_requests (US10)

Proposed PostgreSQL table for "Looking for a Ride" posts. The current US10
implementation stores these records in memory; this draft does not create a
table or provide a database migration.

| Field              | Type        | Notes                                      |
| ------------------ | ----------- | ------------------------------------------ |
| id                 | integer     | Server/database-generated primary key      |
| rider_id           | integer     | References users.id; taken from the session |
| destination        | text        | Required; trimmed length from 1 to 120      |
| earliest_departure | timestamptz | Start of the rider's departure window       |
| latest_departure   | timestamptz | End of the rider's departure window         |
| created_at         | timestamptz | Server/database-generated creation time     |

A ride request describes a rider's desired journey. A `seat_requests` record
describes a booking request for an existing trip; the two resources have
independent IDs and storage.

The current API contract is:

- `POST /api/ride-requests` creates a request for the authenticated user. Only
  destination and the departure window are client-supplied. Both timestamps
  require an explicit timezone; the start must be in the future at creation,
  and the end must be strictly after the start. Overnight windows are allowed.
- `GET /api/ride-requests` lists requests whose `latest_departure` is still in
  the future, including requests without offers. Optional destination matching
  is case-insensitive and partial. The optional date filter matches
  `earliest_departure` on the `America/Los_Angeles` calendar, including daylight
  saving changes. Results sort by `earliest_departure`, then `id`.
- `GET /api/ride-requests/:id` returns a request independently of list filters
  so offer links can load it by ID. The trip form receives that ID through
  `/trips/new?ride_request=<id>`.
- Responses expose these six fields, with departure timestamps normalized to
  UTC ISO 8601 strings. Validation errors use HTTP 400 with an `errors` object;
  authentication and detail errors use an `error` string.
- Offering a ride opens the existing trip form. Posting that trip does not
  modify the request, create a seat reservation, or store a separate offer.

Remaining integration work:

1. Connect the shared authentication middleware before the routes so it supplies
   `req.user`. Verify creation with a real session and rejection without one.
   Jaivin owns the shared authentication work.
2. Coordinate the migration and PostgreSQL queries with Raghav, who owns the
   shared database setup. Preserve the API validation, ordering, filtering,
   timestamp serialization, and requester ownership rules above.
3. Add integration tests against PostgreSQL, including creating a request,
   restarting the application, and retrieving the same request afterward.
   Existing tests cover in-memory behavior only.
