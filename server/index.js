const { createApp } = require("./app");
const { googleVerifier } = require("./googleVerifier");

// Load server/.env (built into Node 20.12+, no dotenv needed).
try {
  process.loadEnvFile(`${__dirname}/.env`);
} catch {
  // No .env file; rely on real environment variables.
}

const port = Number(process.env.PORT) || 3001;
const host = process.env.HOST || "127.0.0.1";

// Google login (User Story 1) needs both values. Without them the server still
// runs (e.g. for trying other stories), but login is turned off.
const { GOOGLE_CLIENT_ID, JWT_SECRET } = process.env;
let auth;
if (GOOGLE_CLIENT_ID && JWT_SECRET) {
  auth = { verifyIdToken: googleVerifier(GOOGLE_CLIENT_ID), jwtSecret: JWT_SECRET };
} else {
  console.warn("Google login is disabled: set GOOGLE_CLIENT_ID and JWT_SECRET in server/.env (see .env.example).");
}

createApp({ auth }).listen(port, host, () => {
  console.log(`Server running on http://${host}:${port}`);
});
