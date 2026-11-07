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
