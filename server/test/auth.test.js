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
