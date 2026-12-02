const test = require("node:test");
const assert = require("node:assert/strict");
const { newDb } = require("pg-mem");
const { createSchema } = require("../db");
const { createTripsStore, createMemoryTripsStore } = require("../tripsStore");

// The same tests run against both versions of the trips store:
// - Postgres (pg-mem stands in for Supabase, so tests never touch the real database)
// - in-memory (an array; used by tests that pass trips into createApp)
// so both behave exactly alike.
const STORES = {
  postgres: async () => {
    const { Pool } = newDb().adapters.createPg();
    const pool = new Pool();
    await createSchema(pool);
    return createTripsStore(pool);
  },
  memory: async () => createMemoryTripsStore([]),
};

const LAX = {
  driver_id: 999,
  driver_name: "Joe Bruin",
  origin: "UCLA",
  destination: "LAX",
  departure_time: "2099-06-02T21:00:00.000Z",
  seats_total: 3,
  price: 12.5,
  notes: "",
};
const UNION = { ...LAX, destination: "Union Station", seats_total: 1, price: 8, notes: "One bag each" };

for (const [kind, freshStore] of Object.entries(STORES)) {
  test(`trips (${kind}): creating a trip returns it with id 1 and all seats open`, async () => {
    const trips = await freshStore();

    const trip = await trips.create(LAX);

    assert.deepEqual(trip, { id: 1, ...LAX, seats_available: 3 });
  });

  test(`trips (${kind}): a second trip gets id 2`, async () => {
    const trips = await freshStore();
    await trips.create(LAX);

    const second = await trips.create(UNION);

    assert.equal(second.id, 2);
  });

  test(`trips (${kind}): get returns the trip with the same values that went in`, async () => {
    const trips = await freshStore();
    await trips.create(LAX);
    await trips.create(UNION);

    const found = await trips.get(2);

    assert.deepEqual(found, { id: 2, ...UNION, seats_available: 1 });
  });

  test(`trips (${kind}): get returns null for an unknown id`, async () => {
    const trips = await freshStore();

    assert.equal(await trips.get(42), null);
  });

  test(`trips (${kind}): list returns every trip in id order`, async () => {
    const trips = await freshStore();
    await trips.create(LAX);
    await trips.create(UNION);

    const all = await trips.list();

    assert.deepEqual(all.map((trip) => trip.id), [1, 2]);
    assert.deepEqual(all[1], { id: 2, ...UNION, seats_available: 1 });
  });

  test(`trips (${kind}): list is empty when there are no trips`, async () => {
    const trips = await freshStore();

    assert.deepEqual(await trips.list(), []);
  });

  test(`trips (${kind}): update changes the trip's details and seat count`, async () => {
    const trips = await freshStore();
    await trips.create(LAX);
    const changes = {
      origin: "Westwood",
      destination: "Burbank Airport",
      departure_time: "2099-07-01T16:30:00.000Z",
      seats_total: 4,
      price: 20,
      notes: "Leaving from Gayley",
      seats_available: 2,
    };

    const updated = await trips.update(1, changes);

    const expected = { id: 1, driver_id: 999, driver_name: "Joe Bruin", ...changes };
    assert.deepEqual(updated, expected);
    assert.deepEqual(await trips.get(1), expected);
  });

  test(`trips (${kind}): update returns null for an unknown id`, async () => {
    const trips = await freshStore();

    assert.equal(await trips.update(42, { notes: "x" }), null);
  });

  test(`trips (${kind}): cancel marks the trip cancelled and keeps it`, async () => {
    const trips = await freshStore();
    await trips.create(LAX);

    const cancelled = await trips.cancel(1);

    assert.equal(cancelled.status, "cancelled");
    assert.equal((await trips.get(1)).status, "cancelled");
  });

  test(`trips (${kind}): cancel returns null for an unknown id`, async () => {
    const trips = await freshStore();

    assert.equal(await trips.cancel(42), null);
  });

  test(`trips (${kind}): takeSeat lowers the open seats by one`, async () => {
    const trips = await freshStore();
    await trips.create(LAX);

    const trip = await trips.takeSeat(1);

    assert.equal(trip.seats_available, 2);
    assert.equal((await trips.get(1)).seats_available, 2);
  });

  test(`trips (${kind}): takeSeat on a full trip returns null and never goes below 0`, async () => {
    const trips = await freshStore();
    await trips.create(UNION); // 1 seat
    await trips.takeSeat(1);

    const result = await trips.takeSeat(1);

    assert.equal(result, null);
    assert.equal((await trips.get(1)).seats_available, 0);
  });
}

test("trips (memory): uses the array it was given, so ids continue after existing trips", async () => {
  const existing = [{ id: 7, ...LAX, seats_available: 3 }];
  const trips = createMemoryTripsStore(existing);

  const trip = await trips.create(UNION);

  assert.equal(trip.id, 8);
  assert.equal(existing.length, 2);
});
