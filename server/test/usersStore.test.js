const test = require("node:test");
const assert = require("node:assert/strict");
const { newDb } = require("pg-mem");
const { createSchema } = require("../db");
const { createUsersStore } = require("../usersStore");

// Each test gets its own empty in-memory Postgres (pg-mem), so tests never
// touch Supabase and never see each other's data.
async function freshStore() {
  const { Pool } = newDb().adapters.createPg();
  const pool = new Pool();
  await createSchema(pool);
  return createUsersStore(pool);
}

const JOE = { googleId: "google-joe", email: "joe@g.ucla.edu", name: "Joe Bruin", picture: null };
const JOSIE = { googleId: "google-josie", email: "josie@g.ucla.edu", name: "Josie Bruin", picture: "https://example.com/josie.png" };

test("DB: creating a user returns it with id 1", async () => {
  const users = await freshStore();

  const user = await users.create(JOE);

  assert.deepEqual(user, { id: 1, email: "joe@g.ucla.edu", name: "Joe Bruin", picture: null });
});

test("DB: a second user gets id 2", async () => {
  const users = await freshStore();
  await users.create(JOE);

  const josie = await users.create(JOSIE);

  assert.equal(josie.id, 2);
});

test("DB: findByGoogleId returns the matching user", async () => {
  const users = await freshStore();
  await users.create(JOE);
  await users.create(JOSIE);

  const found = await users.findByGoogleId("google-josie");

  assert.deepEqual(found, {
    id: 2,
    email: "josie@g.ucla.edu",
    name: "Josie Bruin",
    picture: "https://example.com/josie.png",
  });
});

test("DB: findByGoogleId returns null for an unknown Google account", async () => {
  const users = await freshStore();

  assert.equal(await users.findByGoogleId("google-nobody"), null);
});

test("DB: findById returns the matching user", async () => {
  const users = await freshStore();
  await users.create(JOE);

  assert.deepEqual(await users.findById(1), { id: 1, email: "joe@g.ucla.edu", name: "Joe Bruin", picture: null });
});

test("DB: findById returns null for an unknown id", async () => {
  const users = await freshStore();

  assert.equal(await users.findById(42), null);
});

test("DB: the same Google account can't be stored twice", async () => {
  const users = await freshStore();
  await users.create(JOE);

  await assert.rejects(users.create(JOE));
});
