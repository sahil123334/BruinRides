const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");

// Google token verification is stubbed: unit tests never call Google.
async function startServer(t, { verifyIdToken = async () => ({}) } = {}) {
  const app = createApp({ auth: { verifyIdToken, jwtSecret: "test-secret" } });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

test("US-1: logging in without a Google credential is rejected with 400", async (t) => {
  const url = await startServer(t);

  const response = await fetch(`${url}/api/auth/google`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });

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

  const response = await fetch(`${url}/api/auth/google`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential: "valid-ucla-token" }),
  });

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
  const login = (credential) =>
    fetch(`${url}/api/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential }),
    }).then((response) => response.json());

  const joe = await login("joe-token");
  const josie = await login("josie-token");

  assert.equal(joe.user.id, 1);
  assert.equal(josie.user.id, 2);
});

test("US-1: the same student logging in twice keeps the same id", async (t) => {
  const joe = { sub: "google-joe", email: "joe@g.ucla.edu", email_verified: true, hd: "g.ucla.edu", name: "Joe Bruin", picture: null };
  const url = await startServer(t, { verifyIdToken: async () => joe });
  const login = () =>
    fetch(`${url}/api/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential: "joe-token" }),
    }).then((response) => response.json());

  const first = await login();
  const second = await login();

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

  const response = await fetch(`${url}/api/auth/google`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential: "gmail-token" }),
  });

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

  const response = await fetch(`${url}/api/auth/google`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential: "ucla-edu-token" }),
  });

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "not a valid UCLA email" });
});
