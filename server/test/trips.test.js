const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");
const { validateTrip } = require("../tripValidation");

function validTrip() {
  return {
    origin: " UCLA ",
    destination: " LAX ",
    departure_time: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    seats_total: 3,
    price: 12.5,
    notes: "One bag per rider",
  };
}

async function startServer(t, user) {
  const trips = [];
  const app = createApp({ trips, currentUser: () => user });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return { url: `http://127.0.0.1:${server.address().port}`, trips };
}

test("validates required fields and range limits", () => {
  const invalid = validateTrip({
    origin: " ",
    destination: "",
    departure_time: "yesterday",
    seats_total: 8,
    price: -1,
    notes: "x".repeat(1001),
  });
  assert.deepEqual(Object.keys(invalid.errors).sort(), [
    "departure_time", "destination", "notes", "origin", "price", "seats_total",
  ]);
  assert.equal(invalid.trip, undefined);
});

test("rejects past times and prices with too many decimal places", () => {
  const past = { ...validTrip(), departure_time: new Date(Date.now() - 10000).toISOString() };
  assert.ok(validateTrip(past).errors.departure_time);
  assert.ok(validateTrip({ ...validTrip(), price: 10.123 }).errors.price);
  assert.ok(validateTrip({ ...validTrip(), seats_total: 2.5 }).errors.seats_total);
  assert.ok(validateTrip({ ...validTrip(), departure_time: "2030-02-30T10:00:00Z" }).errors.departure_time);
});

test("accepts boundary seat and price values", () => {
  for (const seats_total of [1, 7]) {
    for (const price of [0, 100]) {
      const result = validateTrip({ ...validTrip(), seats_total, price });
      assert.deepEqual(result.errors, {});
    }
  }
});

test("POST creates a trip and GET returns it", async (t) => {
  const { url, trips } = await startServer(t, { id: 42, name: "UCLA Student" });
  const response = await fetch(`${url}/api/trips`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...validTrip(), driver_id: 777 }),
  });
  assert.equal(response.status, 201);
  assert.equal(response.headers.get("location"), "/api/trips/1");
  const trip = await response.json();
  assert.equal(trip.id, 1);
  assert.equal(trip.driver_id, 42);
  assert.equal(trip.origin, "UCLA");
  assert.equal(trip.destination, "LAX");
  assert.equal(trip.seats_available, 3);
  assert.equal(trips.length, 1);

  const detail = await fetch(`${url}/api/trips/1`);
  assert.deepEqual(await detail.json(), trip);
});

test("POST rejects an unauthenticated user", async (t) => {
  const { url, trips } = await startServer(t, null);
  const response = await fetch(`${url}/api/trips`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validTrip()),
  });
  assert.equal(response.status, 401);
  assert.equal(trips.length, 0);
});

test("POST returns field errors and does not create an invalid trip", async (t) => {
  const { url, trips } = await startServer(t, { id: 42 });
  const response = await fetch(`${url}/api/trips`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...validTrip(), price: 105, seats_total: 0 }),
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.ok(body.errors.price);
  assert.ok(body.errors.seats_total);
  assert.equal(trips.length, 0);
});

test("GET rejects missing or invalid trip IDs", async (t) => {
  const { url } = await startServer(t, null);
  assert.equal((await fetch(`${url}/api/trips/not-a-number`)).status, 400);
  assert.equal((await fetch(`${url}/api/trips/999`)).status, 404);
});
