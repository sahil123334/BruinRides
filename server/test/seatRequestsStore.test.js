const test = require("node:test");
const assert = require("node:assert/strict");
const { newDb } = require("pg-mem");
const { createSchema } = require("../db");
const { createSeatRequestsStore, createMemorySeatRequestsStore } = require("../seatRequestsStore");

// Same tests for the Postgres (pg-mem) and in-memory versions, so both behave alike.
const STORES = {
  postgres: async () => {
    const { Pool } = newDb().adapters.createPg();
    const pool = new Pool();
    await createSchema(pool);
    return createSeatRequestsStore(pool);
  },
  memory: async () => createMemorySeatRequestsStore([]),
};

const JOSIE_ON_TRIP_1 = { trip_id: 1, rider_id: 201, rider_name: "Josie Bruin" };
const JOE_ON_TRIP_1 = { trip_id: 1, rider_id: 202, rider_name: "Joe Bruin" };
const JOSIE_ON_TRIP_2 = { ...JOSIE_ON_TRIP_1, trip_id: 2 };

function assertRecentIso(value) {
  assert.equal(new Date(value).toISOString(), value);
  assert.ok(Math.abs(Date.now() - Date.parse(value)) < 10_000, `${value} should be about now`);
}

for (const [kind, freshStore] of Object.entries(STORES)) {
  test(`seat requests (${kind}): a new request is pending with id 1 and a created_at time`, async () => {
    const requests = await freshStore();

    const { created_at, ...request } = await requests.create(JOSIE_ON_TRIP_1);

    assert.deepEqual(request, { id: 1, ...JOSIE_ON_TRIP_1, status: "pending" });
    assertRecentIso(created_at);
  });

  test(`seat requests (${kind}): a rider can't request the same trip twice`, async () => {
    const requests = await freshStore();
    await requests.create(JOSIE_ON_TRIP_1);

    await assert.rejects(requests.create(JOSIE_ON_TRIP_1));
  });

  test(`seat requests (${kind}): get returns the request, or null for an unknown id`, async () => {
    const requests = await freshStore();
    const created = await requests.create(JOSIE_ON_TRIP_1);

    assert.deepEqual(await requests.get(1), created);
    assert.equal(await requests.get(42), null);
  });

  test(`seat requests (${kind}): findForRider finds a rider's request on a trip, or null`, async () => {
    const requests = await freshStore();
    await requests.create(JOSIE_ON_TRIP_1);
    await requests.create(JOSIE_ON_TRIP_2);

    assert.equal((await requests.findForRider(2, 201)).id, 2);
    assert.equal(await requests.findForRider(1, 202), null);
  });

  test(`seat requests (${kind}): listForTrip returns only that trip's requests in id order`, async () => {
    const requests = await freshStore();
    await requests.create(JOSIE_ON_TRIP_1);
    await requests.create(JOSIE_ON_TRIP_2);
    await requests.create(JOE_ON_TRIP_1);

    const onTrip1 = await requests.listForTrip(1);

    assert.deepEqual(onTrip1.map((request) => request.id), [1, 3]);
  });

  test(`seat requests (${kind}): listForRider returns only that rider's requests`, async () => {
    const requests = await freshStore();
    await requests.create(JOSIE_ON_TRIP_1);
    await requests.create(JOE_ON_TRIP_1);
    await requests.create(JOSIE_ON_TRIP_2);

    const josies = await requests.listForRider(201);

    assert.deepEqual(josies.map((request) => request.trip_id), [1, 2]);
  });

  test(`seat requests (${kind}): remove deletes the request and returns it`, async () => {
    const requests = await freshStore();
    const created = await requests.create(JOSIE_ON_TRIP_1);

    assert.deepEqual(await requests.remove(1), created);
    assert.equal(await requests.get(1), null);
  });

  test(`seat requests (${kind}): after removing, the rider can request the trip again`, async () => {
    const requests = await freshStore();
    await requests.create(JOSIE_ON_TRIP_1);
    await requests.remove(1);

    const again = await requests.create(JOSIE_ON_TRIP_1);

    assert.equal(again.status, "pending");
  });

  test(`seat requests (${kind}): remove returns null for an unknown id`, async () => {
    const requests = await freshStore();

    assert.equal(await requests.remove(42), null);
  });

  for (const status of ["accepted", "declined"]) {
    test(`seat requests (${kind}): decide moves a pending request to ${status}`, async () => {
      const requests = await freshStore();
      await requests.create(JOSIE_ON_TRIP_1);

      const decided = await requests.decide(1, status);

      assert.equal(decided.status, status);
      assert.equal((await requests.get(1)).status, status);
    });
  }

  test(`seat requests (${kind}): decide only changes pending requests (no double accept)`, async () => {
    const requests = await freshStore();
    await requests.create(JOSIE_ON_TRIP_1);
    await requests.decide(1, "accepted");

    assert.equal(await requests.decide(1, "declined"), null);
    assert.equal((await requests.get(1)).status, "accepted");
  });

  test(`seat requests (${kind}): decide returns null for an unknown id`, async () => {
    const requests = await freshStore();

    assert.equal(await requests.decide(42, "accepted"), null);
  });

  test(`seat requests (${kind}): undecide puts an accepted request back to pending`, async () => {
    const requests = await freshStore();
    await requests.create(JOSIE_ON_TRIP_1);
    await requests.decide(1, "accepted");

    const undone = await requests.undecide(1);

    assert.equal(undone.status, "pending");
  });
}

test("seat requests (memory): uses the array it was given, so ids continue after existing ones", async () => {
  const existing = [{ id: 9, ...JOE_ON_TRIP_1, status: "pending", created_at: "2099-01-01T00:00:00.000Z" }];
  const requests = createMemorySeatRequestsStore(existing);

  const request = await requests.create(JOSIE_ON_TRIP_1);

  assert.equal(request.id, 10);
  assert.equal(existing.length, 2);
});
