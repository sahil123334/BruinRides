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
