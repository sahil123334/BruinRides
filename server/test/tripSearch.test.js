const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");
const { searchTrips } = require("../tripSearch");

const now = Date.parse("2030-06-01T12:00:00Z");
const sample = (id, fields = {}) => ({
  id, destination: "LAX Terminal 4", departure_time: "2030-06-03T18:00:00Z",
  seats_available: 2, status: "active", ...fields,
});

test("lists only upcoming, available trips in departure order without mutating storage", () => {
  const trips = [
    sample(1), sample(2, { departure_time: "2030-06-02T18:00:00Z" }),
    sample(3, { departure_time: "2030-05-31T18:00:00Z" }),
    sample(4, { seats_available: 0 }), sample(5, { status: "cancelled" }),
    sample(6, { departure_time: new Date(now).toISOString() }),
  ];
  const snapshot = structuredClone(trips);
  assert.deepEqual(searchTrips(trips, { destination: "", date: "" }, now).map((trip) => trip.id), [2, 1]);
  assert.deepEqual(trips, snapshot);
});

test("matches a partial destination and Los Angeles departure day, including DST boundaries", () => {
  const trips = [
    sample(1, { departure_time: "2030-06-03T06:59:00Z" }), // June 2 in LA
    sample(2, { departure_time: "2030-06-03T07:00:00Z" }), // June 3 in LA
    sample(3, { destination: "Union Station" }),
    sample(4, { departure_time: "2030-11-03T07:00:00Z" }), // DST ends this day
    sample(5, { departure_time: "2030-11-04T07:59:00Z" }),
    sample(6, { departure_time: "2030-11-04T08:00:00Z" }),
  ];
  assert.deepEqual(searchTrips(trips, { destination: "lAx", date: "2030-06-03" }, now).map((trip) => trip.id), [2]);
  assert.deepEqual(searchTrips(trips, { destination: "", date: "2030-11-03" }, now).map((trip) => trip.id), [4, 5]);
  assert.deepEqual(searchTrips(trips, { destination: "Boston", date: "" }, now), []);
});

test("GET /api/trips validates filters and includes trips created by POST", async (t) => {
  const app = createApp({ trips: [], currentUser: () => ({ id: 42, name: "Driver" }) });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/trips`;
  assert.deepEqual(await (await fetch(url)).json(), []);

  for (const query of ["date=2030-02-30", "date=invalid", "date=2030-2-3", "date=2030-01-01&date=2030-01-02", `destination=${"x".repeat(121)}`, "destination=LAX&destination=UCLA"]) {
    const response = await fetch(`${url}?${query}`);
    assert.equal(response.status, 400, query);
    assert.ok((await response.json()).errors);
  }

  const created = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ origin: "UCLA", destination: "LAX", departure_time: "2099-06-03T01:00:00Z", seats_total: 3, price: 15 }),
  });
  assert.equal(created.status, 201);
  const trip = await created.json();
  const response = await fetch(`${url}?destination=%20lax%20&date=2099-06-02`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), [trip]);
  assert.deepEqual(await (await fetch(`${url}?date=2099-06-03`)).json(), []);
});
