// Checks a "Sign in with Google" ID token with Google's public keys: signature,
// expiry, issuer, and that it was issued for our client id. Returns the token's
// payload (email, email_verified, hd, sub, name, picture).
// Only used by index.js; tests pass a stub instead so they never call Google.
const { OAuth2Client } = require("google-auth-library");

function googleVerifier(clientId) {
  const client = new OAuth2Client(clientId);
  return async (idToken) => {
    const ticket = await client.verifyIdToken({ idToken, audience: clientId });
    return ticket.getPayload();
  };
}

module.exports = { googleVerifier };
