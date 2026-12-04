-- BruinRides database schema (PostgreSQL; hosted on Supabase, pg-mem in tests).
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  -- Google account id ("sub"); never changes, unlike email.
  google_id TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  picture TEXT
);

-- Trips drivers post. driver_id is not a foreign key to users: demo users and
-- the seed trips' drivers don't have user rows. status is NULL until cancelled.
CREATE TABLE IF NOT EXISTS trips (
  id SERIAL PRIMARY KEY,
  driver_id INTEGER NOT NULL,
  driver_name TEXT NOT NULL,
  origin TEXT NOT NULL,
  destination TEXT NOT NULL,
  departure_time TIMESTAMPTZ NOT NULL,
  seats_total INTEGER NOT NULL,
  seats_available INTEGER NOT NULL CHECK (seats_available >= 0),
  price DOUBLE PRECISION NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT
);

-- Riders looking for a ride (no trip yet). rider_id is not a foreign key, same as trips.
CREATE TABLE IF NOT EXISTS ride_requests (
  id SERIAL PRIMARY KEY,
  rider_id INTEGER NOT NULL,
  destination TEXT NOT NULL,
  earliest_departure TIMESTAMPTZ NOT NULL,
  latest_departure TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A rider asking for a seat on a trip. Withdrawing deletes the row.
-- trip_id isn't a foreign key yet so the seed and test data stay simple.
CREATE TABLE IF NOT EXISTS seat_requests (
  id SERIAL PRIMARY KEY,
  trip_id INTEGER NOT NULL,
  rider_id INTEGER NOT NULL,
  rider_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (trip_id, rider_id)
);

-- In-app notifications (User Story 9). trip_id is NULL for ones not about a trip.
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  trip_id INTEGER,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Trip group chat (User Story 8).
CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  trip_id INTEGER NOT NULL,
  sender_id INTEGER NOT NULL,
  sender_name TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A user can hide a trip from their own dashboard. Chat activity clears the
-- hidden rows for everyone except the person who sent the new message.
CREATE TABLE IF NOT EXISTS hidden_trips (
  user_id INTEGER NOT NULL,
  trip_id INTEGER NOT NULL,
  PRIMARY KEY (user_id, trip_id)
);

-- Major and year people fill in on their profile (User Story 11). user_id isn't a
-- foreign key to users, same as trips: demo users don't have user rows.
CREATE TABLE IF NOT EXISTS profiles (
  user_id INTEGER PRIMARY KEY,
  major TEXT NOT NULL DEFAULT '',
  year TEXT NOT NULL DEFAULT ''
);

-- Post-trip ratings (User Story 11). One per rater, per person, per trip.
CREATE TABLE IF NOT EXISTS ratings (
  id SERIAL PRIMARY KEY,
  trip_id INTEGER NOT NULL,
  rater_id INTEGER NOT NULL,
  rater_name TEXT NOT NULL,
  ratee_id INTEGER NOT NULL,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (trip_id, rater_id, ratee_id)
);
