const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");

const sampleTrip = {
  id: 7,
  driver_id: 101,
  driver_name: "Jordan Lee",
  origin: "UCLA",
  destination: "LAX Terminal 4",
  departure_time: "2099-11-25T14:30:00-08:00",
  seats_total: 4,
  seats_available: 2,
  price: 15,
  notes: "One suitcase each",
};

async function startServer(t, user) {
  const trips = [{ ...sampleTrip }];
  const app = createApp({ trips, currentUser: () => user });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

test("GET /api/trips/:id returns every field the detail page shows", async (t) => {
  const url = await startServer(t, null);
  const response = await fetch(`${url}/api/trips/7`);
  assert.equal(response.status, 200);
  const trip = await response.json();

  for (const field of [
    "driver_id",
    "driver_name",
    "origin",
    "destination",
    "departure_time",
    "seats_total",
    "seats_available",
    "price",
    "notes",
  ]) {
    assert.ok(field in trip, `missing ${field}`);
  }

  assert.deepEqual(trip, sampleTrip);
});

test("GET /api/trips/:id returns 404 for an unknown trip", async (t) => {
  const url = await startServer(t, null);
  const response = await fetch(`${url}/api/trips/999`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Trip not found" });
});

test("GET /api/trips/:id returns 400 for ids that are not positive integers", async (t) => {
  const url = await startServer(t, null);

  for (const badId of ["abc", "0", "-3", "1.5"]) {
    const response = await fetch(`${url}/api/trips/${badId}`);
    assert.equal(response.status, 400, `id ${badId}`);
  }
});

test("GET /api/me returns the signed-in user", async (t) => {
  const url = await startServer(t, { id: 101, name: "Jordan Lee" });
  const response = await fetch(`${url}/api/me`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { id: 101, name: "Jordan Lee" });
});
test("GET /api/me returns 401 when nobody is signed in", async (t) => {
  const url = await startServer(t, null);
  const response = await fetch(`${url}/api/me`);
  assert.equal(response.status, 401);
});