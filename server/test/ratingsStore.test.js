const test = require("node:test");
const assert = require("node:assert/strict");
const { newDb } = require("pg-mem");
const { createSchema } = require("../db");
const { createRatingsStore, createMemoryRatingsStore } = require("../ratingsStore");
// us11 same tests for both versions of the ratings store (see profilesStore.test.js)
const STORES = {
  postgres: async () => {
    const { Pool } = newDb().adapters.createPg();
    const pool = new Pool();
    await createSchema(pool);
    return createRatingsStore(pool);
  },
  memory: async () => createMemoryRatingsStore([]),
};
function rating(overrides) {
  return { trip_id: 5, rater_id: 201, rater_name: "Alex", ratee_id: 101, stars: 5, comment: "smooth ride", ...overrides };
}

for (const [kind, freshStore] of Object.entries(STORES)) {
  test(`ratings (${kind}): creating a rating returns it with id 1 and a timestamp`, async () => {
    const ratings = await freshStore();
    const { id, created_at, ...rest } = await ratings.create(rating());
    assert.equal(id, 1);
    assert.equal(typeof created_at, "string");
    assert.deepEqual(rest, rating());
  });
  test(`ratings (${kind}): rating the same person twice on the same trip returns null`, async () => {
    const ratings = await freshStore();
    await ratings.create(rating());
    assert.equal(await ratings.create(rating({ stars: 1 })), null);
    assert.equal((await ratings.listFor(101)).length, 1);
  });

  test(`ratings (${kind}): the same pair can rate each other again on a different trip`, async () => {
    const ratings = await freshStore();
    await ratings.create(rating());
    assert.notEqual(await ratings.create(rating({ trip_id: 6 })), null);
  });

  test(`ratings (${kind}): listFor returns only ratings about that user, newest first`, async () => {
    const ratings = await freshStore();
    await ratings.create(rating({ rater_id: 201, comment: "first" }));
    await ratings.create(rating({ rater_id: 202, rater_name: "Sam", comment: "second" }));
    await ratings.create(rating({ rater_id: 101, ratee_id: 201, comment: "about alex" }));
    assert.deepEqual((await ratings.listFor(101)).map((item) => item.comment), ["second", "first"]);
    assert.deepEqual(await ratings.listFor(999), []);
  });

  test(`ratings (${kind}): ratedBy lists who a rater already rated on one trip`, async () => {
    const ratings = await freshStore();
    await ratings.create(rating({ ratee_id: 101 }));
    await ratings.create(rating({ ratee_id: 202 }));
    await ratings.create(rating({ ratee_id: 203, trip_id: 6 }));
    assert.deepEqual((await ratings.ratedBy(5, 201)).sort(), [101, 202]);
    assert.deepEqual(await ratings.ratedBy(5, 999), []);
  });
}