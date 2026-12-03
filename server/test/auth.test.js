const test = require("node:test");
const assert = require("node:assert/strict");
const { newDb } = require("pg-mem");
const jwt = require("jsonwebtoken");
const { createApp } = require("../app");
const { createSchema } = require("../db");
const { createUsersStore } = require("../usersStore");

// A fresh in-memory Postgres (pg-mem) users table, so tests never touch Supabase.
async function freshUsersStore() {
  const { Pool } = newDb().adapters.createPg();
  const pool = new Pool();
  await createSchema(pool);
  return createUsersStore(pool);
}

// Google token verification is stubbed: unit tests never call Google.
async function startServer(t, { verifyIdToken = async () => ({}), trips = [], users } = {}) {
  users = users || (await freshUsersStore());
  const app = createApp({ trips, users, auth: { verifyIdToken, jwtSecret: "test-secret" } });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

function login(url, body) {
  return fetch(`${url}/api/auth/google`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("US-1: logging in without a Google credential is rejected with 400", async (t) => {
  const url = await startServer(t);

  const response = await login(url, {});

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "Missing Google credential" });
});

test("US-1: a verified @g.ucla.edu account logs in and gets its user info back", async (t) => {
  const url = await startServer(t, {
    verifyIdToken: async (credential) => {
      assert.equal(credential, "valid-ucla-token");
      return {
        sub: "google-123",
        email: "joe@g.ucla.edu",
        email_verified: true,
        hd: "g.ucla.edu",
        name: "Joe Bruin",
        picture: "https://example.com/joe.png",
      };
    },
  });

  const response = await login(url, { credential: "valid-ucla-token" });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    user: { id: 1, email: "joe@g.ucla.edu", name: "Joe Bruin", picture: "https://example.com/joe.png" },
  });
});

test("US-1: a second student who logs in gets a different id", async (t) => {
  const accounts = {
    "joe-token": { sub: "google-joe", email: "joe@g.ucla.edu", email_verified: true, hd: "g.ucla.edu", name: "Joe Bruin", picture: null },
    "josie-token": { sub: "google-josie", email: "josie@g.ucla.edu", email_verified: true, hd: "g.ucla.edu", name: "Josie Bruin", picture: null },
  };
  const url = await startServer(t, { verifyIdToken: async (credential) => accounts[credential] });
  const joe = await (await login(url, { credential: "joe-token" })).json();
  const josie = await (await login(url, { credential: "josie-token" })).json();

  assert.equal(joe.user.id, 1);
  assert.equal(josie.user.id, 2);
});

test("US-1: the same student logging in twice keeps the same id", async (t) => {
  const joe = { sub: "google-joe", email: "joe@g.ucla.edu", email_verified: true, hd: "g.ucla.edu", name: "Joe Bruin", picture: null };
  const url = await startServer(t, { verifyIdToken: async () => joe });
  const first = await (await login(url, { credential: "joe-token" })).json();
  const second = await (await login(url, { credential: "joe-token" })).json();

  assert.equal(first.user.id, 1);
  assert.equal(second.user.id, 1);
});

test("US-1: a gmail.com account is rejected as not a valid UCLA email", async (t) => {
  const url = await startServer(t, {
    verifyIdToken: async () => ({
      sub: "google-gmail",
      email: "joe@gmail.com",
      email_verified: true,
      name: "Joe Gmail",
      picture: null,
    }),
  });

  const response = await login(url, { credential: "gmail-token" });

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "not a valid UCLA email" });
});

test("US-1: a @ucla.edu account is rejected because only Google @g.ucla.edu accounts are allowed", async (t) => {
  const url = await startServer(t, {
    verifyIdToken: async () => ({
      sub: "google-ucla",
      email: "joe@ucla.edu",
      email_verified: true,
      hd: "ucla.edu",
      name: "Joe Bruin",
      picture: null,
    }),
  });

  const response = await login(url, { credential: "ucla-edu-token" });

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "not a valid UCLA email" });
});

test("US-1: an account with an empty email is rejected as not a valid UCLA email", async (t) => {
  const url = await startServer(t, {
    verifyIdToken: async () => ({
      sub: "google-no-email",
      email: "",
      email_verified: false,
      name: "No Email",
      picture: null,
    }),
  });

  const response = await login(url, { credential: "no-email-token" });

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "not a valid UCLA email" });
});

test("US-1: an unverified @g.ucla.edu email is rejected as not a valid UCLA email", async (t) => {
  const url = await startServer(t, {
    verifyIdToken: async () => ({
      sub: "google-unverified",
      email: "joe@g.ucla.edu",
      email_verified: false,
      hd: "g.ucla.edu",
      name: "Joe Bruin",
      picture: null,
    }),
  });

  const response = await login(url, { credential: "unverified-token" });

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "not a valid UCLA email" });
});

test("US-1: a @g.ucla.edu email from a non-UCLA Google Workspace is rejected", async (t) => {
  const url = await startServer(t, {
    verifyIdToken: async () => ({
      sub: "google-other-org",
      email: "joe@g.ucla.edu",
      email_verified: true,
      hd: "evil.example.com",
      name: "Joe Bruin",
      picture: null,
    }),
  });

  const response = await login(url, { credential: "other-org-token" });

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "not a valid UCLA email" });
});

test("US-1: a credential Google says is invalid is rejected with 401", async (t) => {
  const url = await startServer(t, {
    verifyIdToken: async () => {
      throw new Error("Token used too late");
    },
  });

  const response = await login(url, { credential: "expired-token" });

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Invalid Google credential" });
});

// --- Sessions ---

const JOE = {
  sub: "google-joe",
  email: "joe@g.ucla.edu",
  email_verified: true,
  hd: "g.ucla.edu",
  name: "Joe Bruin",
  picture: null,
};

function sessionCookie(response) {
  return response.headers.get("set-cookie").split(";")[0];
}

test("US-1: logging in sets an httpOnly session cookie", async (t) => {
  const url = await startServer(t, { verifyIdToken: async () => JOE });

  const response = await login(url, { credential: "joe-token" });

  const setCookie = response.headers.get("set-cookie");
  assert.match(setCookie, /^bruinrides_session=[^;]+;/);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Lax/);
  assert.match(setCookie, /Path=\//);
});

test("US-1: GET /api/auth/me returns the logged-in user from the session cookie", async (t) => {
  const url = await startServer(t, { verifyIdToken: async () => JOE });
  const cookie = sessionCookie(await login(url, { credential: "joe-token" }));

  const response = await fetch(`${url}/api/auth/me`, { headers: { Cookie: cookie } });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    user: { id: 1, email: "joe@g.ucla.edu", name: "Joe Bruin", picture: null },
  });
});

test("US-1: GET /api/auth/me without a session cookie returns 401", async (t) => {
  const url = await startServer(t);

  const response = await fetch(`${url}/api/auth/me`);

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Please sign in first" });
});

test("US-1: GET /api/auth/me with a tampered session cookie returns 401", async (t) => {
  const url = await startServer(t);

  const response = await fetch(`${url}/api/auth/me`, {
    headers: { Cookie: "bruinrides_session=not-a-real-token" },
  });

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Please sign in first" });
});

// Old cookies only held a users-table row id. A teammate's "user 1" cookie from
// their own in-memory users signed them in as whoever is user 1 in Supabase.
test("US-1: a session cookie holding only a row id doesn't sign you in as that row's user", async (t) => {
  const users = await freshUsersStore();
  await users.create({ googleId: "google-jaivin", email: "jaivin@g.ucla.edu", name: "Jaivin", picture: null });
  const url = await startServer(t, { users });
  const oldCookie = jwt.sign({ sub: 1 }, "test-secret", { expiresIn: "7d" });

  const response = await fetch(`${url}/api/auth/me`, {
    headers: { Cookie: `bruinrides_session=${oldCookie}` },
  });

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Please sign in first" });
});

test("US-1: logging out clears the session cookie", async (t) => {
  const url = await startServer(t, { verifyIdToken: async () => JOE });
  const cookie = sessionCookie(await login(url, { credential: "joe-token" }));

  const response = await fetch(`${url}/api/auth/logout`, { method: "POST", headers: { Cookie: cookie } });

  assert.equal(response.status, 204);
  assert.match(response.headers.get("set-cookie"), /^bruinrides_session=;.*Expires=Thu, 01 Jan 1970/);
});

test("US-1: the session cookie lasts 7 days", async (t) => {
  const url = await startServer(t, { verifyIdToken: async () => JOE });

  const response = await login(url, { credential: "joe-token" });

  assert.match(response.headers.get("set-cookie"), /Max-Age=604800;/);
});

test("US-1: the session cookie is Secure (HTTPS only) in production", async (t) => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  t.after(() => {
    process.env.NODE_ENV = previous;
  });
  const url = await startServer(t, { verifyIdToken: async () => JOE });

  const response = await login(url, { credential: "joe-token" });

  assert.match(response.headers.get("set-cookie"), /; Secure/);
});

// --- The rest of the app uses the logged-in user ---

test("US-1: GET /api/me returns the logged-in student", async (t) => {
  const url = await startServer(t, { verifyIdToken: async () => JOE });
  const cookie = sessionCookie(await login(url, { credential: "joe-token" }));

  const response = await fetch(`${url}/api/me`, { headers: { Cookie: cookie } });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { id: 1, name: "Joe Bruin" });
});

test("US-1: a posted trip uses the logged-in student as the driver", async (t) => {
  const url = await startServer(t, { verifyIdToken: async () => JOE });
  const cookie = sessionCookie(await login(url, { credential: "joe-token" }));

  const response = await fetch(`${url}/api/trips`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      origin: "UCLA",
      destination: "LAX",
      departure_time: "2099-06-02T14:00:00.000Z",
      seats_total: 3,
      price: 15,
    }),
  });

  assert.equal(response.status, 201);
  const trip = await response.json();
  assert.equal(trip.driver_id, 1);
  assert.equal(trip.driver_name, "Joe Bruin");
});

// --- Users are saved in the database ---

test("DB: logging in saves the student in the users table", async (t) => {
  const users = await freshUsersStore();
  const url = await startServer(t, { users, verifyIdToken: async () => JOE });

  await login(url, { credential: "joe-token" });

  assert.deepEqual(await users.findByGoogleId("google-joe"), {
    id: 1,
    email: "joe@g.ucla.edu",
    name: "Joe Bruin",
    picture: null,
  });
});

test("DB: a student already in the users table logs in as that user", async (t) => {
  const users = await freshUsersStore();
  await users.create({ googleId: "google-other", email: "other@g.ucla.edu", name: "Other", picture: null });
  await users.create({ googleId: "google-joe", email: "joe@g.ucla.edu", name: "Joe Bruin", picture: null });
  const url = await startServer(t, { users, verifyIdToken: async () => JOE });

  const response = await login(url, { credential: "joe-token" });

  assert.equal((await response.json()).user.id, 2);
});
