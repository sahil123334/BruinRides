const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");
const { validateSearch, searchTrips } = require("../tripSearch");

const now = Date.parse("2099-06-01T12:00:00Z");
const trip = (id, fields = {}) => ({
  id, destination: "LAX", departure_time: "2099-06-03T18:00:00Z",
  price: 10, seats_available: 2, status: "active", ...fields,
});

async function startServer(t, trips) {
  const server = createApp({ trips }).listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}/api/trips`;
}

test("validates optional maximum prices in dollars, including zero and the upper limit", () => {
  for (const [value, expected] of [[undefined, undefined], ["", undefined], ["0", 0], ["12.50", 12.5], ["100", 100]]) {
    const { errors, filters } = validateSearch({ max_price: value });
    assert.deepEqual(errors, {}, String(value));
    assert.equal(filters.maxPrice, expected);
  }
  for (const value of ["-1", "100.01", "12.345", "Infinity", "NaN", "free", "1e1", "0x10", " ", ["10", "20"], {}]) {
    assert.ok(validateSearch({ max_price: value }).errors.max_price, JSON.stringify(value));
  }
});

test("maximum price is inclusive and combines with destination, date, and trip availability", () => {
  const trips = [
    trip(1, { price: 0 }), trip(2, { price: 12.5 }), trip(3, { price: 12.51 }),
    trip(4, { destination: "Union Station" }),
    trip(5, { departure_time: "2099-06-04T18:00:00Z" }),
    trip(6, { seats_available: 0 }), trip(7, { status: "cancelled" }),
    trip(8, { departure_time: "2099-05-31T18:00:00Z" }),
  ];
  const snapshot = structuredClone(trips);
  const filters = validateSearch({ destination: "lax", date: "2099-06-03", max_price: "12.50" }).filters;
  assert.deepEqual(searchTrips(trips, filters, now).map(({ id }) => id), [1, 2]);
  assert.deepEqual(searchTrips(trips, { ...filters, maxPrice: 0 }, now).map(({ id }) => id), [1]);
  assert.deepEqual(trips, snapshot);
});

test("GET /api/trips applies maximum price and returns field errors for invalid prices", async (t) => {
  const url = await startServer(t, [trip(1, { price: 0 }), trip(2, { price: 12.5 }), trip(3, { price: 13 })]);
  const response = await fetch(`${url}?destination=LAX&date=2099-06-03&max_price=12.50`);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).map(({ id }) => id), [1, 2]);
  assert.deepEqual((await (await fetch(`${url}?max_price=0`)).json()).map(({ id }) => id), [1]);
  for (const query of ["max_price=-1", "max_price=100.01", "max_price=1.001", "max_price=10&max_price=20"]) {
    const invalid = await fetch(`${url}?${query}`);
    assert.equal(invalid.status, 400, query);
    assert.ok((await invalid.json()).errors.max_price);
  }
});

test("validates minimum available seats as an integer from 1 to 7", () => {
  for (const [value, expected] of [[undefined, 1], ["", 1], ["1", 1], ["3", 3], ["7", 7]]) {
    const { errors, filters } = validateSearch({ min_seats: value });
    assert.deepEqual(errors, {}, String(value));
    assert.equal(filters.minSeats, expected);
  }
  for (const value of ["0", "8", "-1", "2.5", "2.0", "1e0", "two", " ", ["2", "3"], {}]) {
    assert.ok(validateSearch({ min_seats: value }).errors.min_seats, JSON.stringify(value));
  }
});

test("minimum seats uses available capacity and combines with the other filters", () => {
  const trips = [
    trip(1, { seats_available: 3, price: 12.5 }),
    trip(2, { seats_total: 7, seats_available: 2 }),
    trip(3, { seats_available: 7, price: 0 }),
    trip(4, { seats_available: 4, price: 13 }),
    trip(5, { seats_available: 4, destination: "Union Station" }),
    trip(6, { seats_available: 4, departure_time: "2099-06-04T18:00:00Z" }),
  ];
  const filters = validateSearch({ destination: "LAX", date: "2099-06-03", max_price: "12.50", min_seats: "3" }).filters;
  assert.deepEqual(searchTrips(trips, filters, now).map(({ id }) => id), [1, 3]);
  assert.deepEqual(searchTrips(trips, { ...filters, minSeats: 7 }, now).map(({ id }) => id), [3]);
  assert.deepEqual(searchTrips([trips[1]], filters, now), []);
});

test("GET /api/trips filters by minimum seats and rejects invalid seat counts", async (t) => {
  const url = await startServer(t, [trip(1), trip(2, { seats_available: 3 }), trip(3, { seats_available: 7, price: 20 })]);
  const response = await fetch(`${url}?min_seats=3&max_price=10`);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).map(({ id }) => id), [2]);
  assert.deepEqual((await (await fetch(`${url}?min_seats=7`)).json()).map(({ id }) => id), [3]);
  for (const query of ["min_seats=0", "min_seats=8", "min_seats=2.5", "min_seats=2&min_seats=3"]) {
    const invalid = await fetch(`${url}?${query}`);
    assert.equal(invalid.status, 400, query);
    assert.ok((await invalid.json()).errors.min_seats);
  }
});

test("validates supported sort orders and defaults to earliest departure", () => {
  for (const [value, expected] of [[undefined, "departure"], ["", "departure"], ["departure", "departure"], ["price_asc", "price_asc"], ["price_desc", "price_desc"]]) {
    const { errors, filters } = validateSearch({ sort: value });
    assert.deepEqual(errors, {}, String(value));
    assert.equal(filters.sort, expected);
  }
  for (const value of ["price", "random", "PRICE_ASC", ["departure", "price_asc"], {}]) {
    assert.ok(validateSearch({ sort: value }).errors.sort, JSON.stringify(value));
  }
});

test("sorts by price with departure and id tie-breakers without mutating storage", () => {
  const trips = [
    trip(4, { departure_time: "2099-06-04T18:00:00Z" }), trip(3), trip(2),
    trip(5, { price: 20, departure_time: "2099-06-05T18:00:00Z" }),
    trip(1, { price: 0, departure_time: "2099-06-06T18:00:00Z" }),
  ];
  const snapshot = structuredClone(trips);
  for (const [sort, expected] of [[undefined, [2, 3, 4, 5, 1]], ["departure", [2, 3, 4, 5, 1]], ["price_asc", [1, 2, 3, 4, 5]], ["price_desc", [5, 2, 3, 4, 1]]]) {
    const filters = validateSearch({ sort }).filters;
    assert.deepEqual(searchTrips(trips, filters, now).map(({ id }) => id), expected, String(sort));
    assert.deepEqual(trips, snapshot);
  }
});

test("GET /api/trips combines sorting with every filter and rejects unsupported sort orders", async (t) => {
  const url = await startServer(t, [
    trip(1, { price: 20, seats_available: 3 }),
    trip(2, { seats_available: 3, departure_time: "2099-06-04T18:00:00Z" }),
    trip(3, { price: 5, seats_available: 1 }),
    trip(4, { seats_available: 3, destination: "Union Station" }),
    trip(5, { price: 11, seats_available: 3, departure_time: "2099-06-04T18:00:00Z" }),
  ]);
  const response = await fetch(`${url}?destination=lax&date=2099-06-04&max_price=15&min_seats=3&sort=price_desc`);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).map(({ id }) => id), [5, 2]);
  for (const query of ["sort=price", "sort=random", "sort=departure&sort=price_asc"]) {
    const invalid = await fetch(`${url}?${query}`);
    assert.equal(invalid.status, 400, query);
    assert.ok((await invalid.json()).errors.sort);
  }
  const invalid = await fetch(`${url}?max_price=-1&min_seats=0&sort=random`);
  assert.equal(invalid.status, 400);
  assert.deepEqual(Object.keys((await invalid.json()).errors).sort(), ["max_price", "min_seats", "sort"]);
});
