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
