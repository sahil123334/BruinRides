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
