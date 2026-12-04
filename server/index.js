const { createApp } = require("./app");
const { googleVerifier } = require("./googleVerifier");
const { Pool } = require("pg");
const { createSchema, withTransaction } = require("./db");
const { createUsersStore } = require("./usersStore");
const { createTripsStore } = require("./tripsStore");
const { createRideRequestsStore } = require("./rideRequestsStore");
const { createSeatRequestsStore } = require("./seatRequestsStore");
const { createNotificationsStore } = require("./notificationsStore");
const { createChatMessagesStore } = require("./chatMessagesStore");
const { createProfilesStore } = require("./profilesStore");
const { createRatingsStore } = require("./ratingsStore");
const { createHiddenTripsStore } = require("./hiddenTripsStore");

// Load server/.env (built into Node 20.12+, no dotenv needed).
try {
  process.loadEnvFile(`${__dirname}/.env`);
} catch {
  // No .env file; rely on real environment variables.
}

const port = Number(process.env.PORT) || 3001;
const host = process.env.HOST || "127.0.0.1";

const { GOOGLE_CLIENT_ID, JWT_SECRET, DATABASE_URL } = process.env;

async function start() {
  // With DATABASE_URL, everything is saved in Postgres (hosted on Supabase).
  // Without it, data lives in memory and is lost on restart (tests, quick local runs).
  let stores = {};
  let users;
  if (DATABASE_URL) {
    // Supabase requires SSL. Its certificate isn't in Node's default trust
    // store, so the connection is encrypted but the certificate isn't checked.
    const pool = new Pool({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false } });
    await createSchema(pool);
    users = createUsersStore(pool);
    stores = {
      transaction: (action) => withTransaction(pool, action),
      trips: createTripsStore(pool),
      rideRequests: createRideRequestsStore(pool),
      seatRequests: createSeatRequestsStore(pool),
      notifications: createNotificationsStore(pool),
      chatMessages: createChatMessagesStore(pool),
      profiles: createProfilesStore(pool),
      ratings: createRatingsStore(pool),
      hiddenTrips: createHiddenTripsStore(pool),
    };
    console.log("Saving data in Postgres (DATABASE_URL).");
  } else {
    console.warn("No DATABASE_URL: data is kept in memory and lost when the server stops.");
  }

  // Google login (User Story 1) also needs the database to save users.
  let auth;
  if (GOOGLE_CLIENT_ID && JWT_SECRET && users) {
    auth = { verifyIdToken: googleVerifier(GOOGLE_CLIENT_ID), jwtSecret: JWT_SECRET };
  } else {
    console.warn(
      "Google login is disabled: set GOOGLE_CLIENT_ID, JWT_SECRET and DATABASE_URL in server/.env (see .env.example).",
    );
  }

  createApp({ stores, auth, users }).listen(port, host, () => {
    console.log(`Server running on http://${host}:${port}`);
  });
}

start().catch((error) => {
  console.error("Server failed to start:", error.message);
  process.exit(1);
});
