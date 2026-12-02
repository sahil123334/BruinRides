const test = require("node:test");
const assert = require("node:assert/strict");
const { newDb } = require("pg-mem");
const { createSchema } = require("../db");
const { createRideRequestsStore, createMemoryRideRequestsStore } = require("../rideRequestsStore");

// Same tests for the Postgres (pg-mem) and in-memory versions, so both behave alike.
const STORES = {
  postgres: async () => {
    const { Pool } = newDb().adapters.createPg();
    const pool = new Pool();
    await createSchema(pool);
    return createRideRequestsStore(pool);
  },
  memory: async () => createMemoryRideRequestsStore([]),
};

const TO_LAX = {
  rider_id: 201,
  destination: "LAX",
  earliest_departure: "2099-06-02T18:00:00.000Z",
  latest_departure: "2099-06-02T21:00:00.000Z",
};
const TO_SFO = { ...TO_LAX, rider_id: 202, destination: "SFO" };

function assertRecentIso(value) {
  assert.equal(typeof value, "string");
  assert.equal(new Date(value).toISOString(), value);
  assert.ok(Math.abs(Date.now() - Date.parse(value)) < 10_000, `${value} should be about now`);
}

for (const [kind, freshStore] of Object.entries(STORES)) {
  test(`ride requests (${kind}): creating one returns it with id 1 and a created_at time`, async () => {
    const requests = await freshStore();

    const { created_at, ...request } = await requests.create(TO_LAX);

    assert.deepEqual(request, { id: 1, ...TO_LAX });
    assertRecentIso(created_at);
  });

  test(`ride requests (${kind}): a second one gets id 2`, async () => {
    const requests = await freshStore();
    await requests.create(TO_LAX);

    assert.equal((await requests.create(TO_SFO)).id, 2);
  });

  test(`ride requests (${kind}): get returns the same values that went in`, async () => {
    const requests = await freshStore();
    const created = await requests.create(TO_LAX);

    assert.deepEqual(await requests.get(1), created);
  });

  test(`ride requests (${kind}): get returns null for an unknown id`, async () => {
    const requests = await freshStore();

    assert.equal(await requests.get(42), null);
  });

  test(`ride requests (${kind}): list returns every request in id order`, async () => {
    const requests = await freshStore();
    await requests.create(TO_LAX);
    await requests.create(TO_SFO);

    const all = await requests.list();

    assert.deepEqual(all.map((request) => request.destination), ["LAX", "SFO"]);
  });

  test(`ride requests (${kind}): list is empty when there are none`, async () => {
    const requests = await freshStore();

    assert.deepEqual(await requests.list(), []);
  });
}

test("ride requests (memory): uses the array it was given, so ids continue after existing ones", async () => {
  const existing = [{ id: 4, ...TO_LAX, created_at: "2099-01-01T00:00:00.000Z" }];
  const requests = createMemoryRideRequestsStore(existing);

  const request = await requests.create(TO_SFO);

  assert.equal(request.id, 5);
  assert.equal(existing.length, 2);
});
