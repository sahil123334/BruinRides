const { createApp } = require("./app");
const { googleVerifier } = require("./googleVerifier");
const { Pool } = require("pg");
const { createSchema } = require("./db");
const { createUsersStore } = require("./usersStore");

// Load server/.env (built into Node 20.12+, no dotenv needed).
try {
  process.loadEnvFile(`${__dirname}/.env`);
} catch {
  // No .env file; rely on real environment variables.
}

const port = Number(process.env.PORT) || 3001;
const host = process.env.HOST || "127.0.0.1";

// Google login (User Story 1) needs these values, and stores users in the
// database (Supabase Postgres). Without them the server still runs (e.g. for
// trying other stories with DEMO_AUTH=1), but login is turned off.
const { GOOGLE_CLIENT_ID, JWT_SECRET, DATABASE_URL } = process.env;

async function start() {
  let auth;
  let users;
  if (GOOGLE_CLIENT_ID && JWT_SECRET && DATABASE_URL) {
    // Supabase requires SSL. Its certificate isn't in Node's default trust
    // store, so the connection is encrypted but the certificate isn't checked.
    const pool = new Pool({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false } });
    await createSchema(pool);
    users = createUsersStore(pool);
    auth = { verifyIdToken: googleVerifier(GOOGLE_CLIENT_ID), jwtSecret: JWT_SECRET };
  } else {
    console.warn(
      "Google login is disabled: set GOOGLE_CLIENT_ID, JWT_SECRET and DATABASE_URL in server/.env (see .env.example).",
    );
  }

  createApp({ auth, users }).listen(port, host, () => {
    console.log(`Server running on http://${host}:${port}`);
  });
}

start().catch((error) => {
  console.error("Server failed to start:", error.message);
  process.exit(1);
});
