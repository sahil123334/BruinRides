const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");

// us7 PATCH /api/trips/:id lets the drivers edit there own trip
const DRIVER = { id: 101, name: "Jordan Lee" };
const RIDER = { id: 202, name: "Demo User 202" };
const inDays = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

function makeTrips() {
  return [
    {
      id: 1, driver_id: 101, driver_name: "Jordan Lee",
      origin: "UCLA", destination: "LAX Terminal 4", departure_time: inDays(5),
      seats_total: 4, seats_available: 2, price: 15, notes: "one bag each",
    },
    {
      id: 2, driver_id: 101, driver_name: "Jordan Lee", status: "cancelled",
      origin: "UCLA", destination: "Union Station", departure_time: inDays(5),
      seats_total: 3, seats_available: 3, price: 10, notes: "",
    },
    {
      id: 3, driver_id: 101, driver_name: "Jordan Lee",
      origin: "UCLA", destination: "Santa Monica", departure_time: inDays(-1),
      seats_total: 3, seats_available: 3, price: 5, notes: "",
    },
  ];
}

// two accepted riders & one pending on trip 1
function makeRequests() {
  return [
    { id: 1, trip_id: 1, rider_id: 201, rider_name: "A", status: "accepted" },
    { id: 2, trip_id: 1, rider_id: 202, rider_name: "B", status: "accepted" },
    { id: 3, trip_id: 1, rider_id: 203, rider_name: "C", status: "pending" },
  ];
}

async function startServer(t, user) {
  const trips = makeTrips();
  const seatRequests = makeRequests();
  const app = createApp({ trips, seatRequests, currentUser: () => user });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const patch = (id, body) => fetch(`${url}/api/trips/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { trips, patch };
}

test("the driver can edit their trip and gets the updated trip back", async (t) => {
  const { trips, patch } = await startServer(t, DRIVER);
  const response = await patch(1, { destination: "LAX Terminal 7", price: 12.5, notes: "  two bags ok  " });
  assert.equal(response.status, 200);
  const trip = await response.json();
  assert.equal(trip.destination, "LAX Terminal 7");
  assert.equal(trip.price, 12.5);
  assert.equal(trip.notes, "two bags ok");
  assert.equal(trip.origin, "UCLA");
  assert.deepEqual(trips[0], trip);
});

test("changing capacity recalculates open seats from accepted riders", async (t) => {
  const { patch } = await startServer(t, DRIVER);
  const response = await patch(1, { seats_total: 6 });
  assert.equal(response.status, 200);
  const trip = await response.json();
  assert.equal(trip.seats_total, 6);
  assert.equal(trip.seats_available, 4);
});

test("capacity can drop to exactly the number of accepted riders", async (t) => {
  const { patch } = await startServer(t, DRIVER);
  const response = await patch(1, { seats_total: 2 });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).seats_available, 0);
});

test("capacity below the accepted riders is rejected and nothing changes", async (t) => {
  const { trips, patch } = await startServer(t, DRIVER);
  const before = structuredClone(trips[0]);
  const response = await patch(1, { seats_total: 1, price: 20 });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    errors: { seats_total: "You can't lower seats to 1: 2 riders are already accepted." },
  });
  assert.deepEqual(trips[0], before);
});

test("invalid fields return field errors and nothing changes", async (t) => {
  const { trips, patch } = await startServer(t, DRIVER);
  const before = structuredClone(trips[0]);
  const response = await patch(1, { seats_total: 8, price: -1, origin: " " });
  assert.equal(response.status, 400);
  const { errors } = await response.json();
  assert.deepEqual(Object.keys(errors).sort(), ["origin", "price", "seats_total"]);
  assert.deepEqual(trips[0], before);
});

test("the body can't change the driver, id, status or open seats directly", async (t) => {
  const { patch } = await startServer(t, DRIVER);
  const response = await patch(1, {
    id: 99, driver_id: 777, driver_name: "Someone Else",
    status: "cancelled", seats_available: 7, notes: "updated",
  });
  assert.equal(response.status, 200);
  const trip = await response.json();
  assert.equal(trip.id, 1);
  assert.equal(trip.driver_id, 101);
  assert.equal(trip.driver_name, "Jordan Lee");
  assert.equal(trip.status, undefined);
  assert.equal(trip.seats_available, 2);
  assert.equal(trip.notes, "updated");
});

test("a body that isn't a JSON object is rejected", async (t) => {
  const { patch } = await startServer(t, DRIVER);
  const response = await patch(1, ["not", "an", "object"]);
  assert.equal(response.status, 400);
});
test("signed-out users get 401 and other users get 403", async (t) => {
  const signedOut = await startServer(t, null);
  assert.equal((await signedOut.patch(1, { notes: "hi" })).status, 401);

  const rider = await startServer(t, RIDER);
  const response = await rider.patch(1, { notes: "hi" });
  assert.equal(response.status, 403);
  assert.equal(rider.trips[0].notes, "one bag each");
});
test("unknown and invalid trip ids return 404 and 400", async (t) => {
  const { patch } = await startServer(t, DRIVER);
  assert.equal((await patch(999, { notes: "hi" })).status, 404);
   assert.equal((await patch("abc", { notes: "hi" })).status, 400);
});
test("cancelled and departed trips can't be edited", async (t) => {
  const { patch } = await startServer(t, DRIVER);
  const cancelled = await patch(2, { notes: "hi" });
  assert.equal(cancelled.status, 409);
  assert.deepEqual(await cancelled.json(), { error: "This trip was cancelled." });
  const departed = await patch(3, { notes: "hi" });
  assert.equal(departed.status, 409);
  assert.deepEqual(await departed.json(), { error: "This trip has already departed." });
});