const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../app");

const DRIVER = { id: 101, name: "Jordan Lee" };
const ACCEPTED_RIDER = { id: 201, name: "Riley Rider" };
const PENDING_RIDER = { id: 202, name: "Casey Pending" };
const DECLINED_RIDER = { id: 203, name: "Taylor Declined" };
const OTHER = { id: 204, name: "Other Student" };

function makeTrip(overrides = {}) {
  return {
    id: 7,
    driver_id: DRIVER.id,
    driver_name: DRIVER.name,
    origin: "UCLA",
    destination: "LAX",
    departure_time: "2099-11-25T14:30:00-08:00",
    seats_total: 4,
    seats_available: 2,
    price: 15,
    notes: "",
    ...overrides,
  };
}

function makeRequest(rider, status) {
  return {
    id: rider.id,
    trip_id: 7,
    rider_id: rider.id,
    rider_name: rider.name,
    status,
    created_at: "2099-01-01T00:00:00.000Z",
  };
}

async function startServer(t, { trips = [makeTrip()], seatRequests = [], chatMessages = [] } = {}) {
  const users = {
    [DRIVER.id]: DRIVER,
    [ACCEPTED_RIDER.id]: ACCEPTED_RIDER,
    [PENDING_RIDER.id]: PENDING_RIDER,
    [DECLINED_RIDER.id]: DECLINED_RIDER,
    [OTHER.id]: OTHER,
  };
  const app = createApp({
    trips,
    seatRequests,
    chatMessages,
    currentUser: (req) => users[req.get("X-Test-User")] || null,
  });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (method, path, user, body) => fetch(`${base}${path}`, {
    method,
    headers: {
      ...(user ? { "X-Test-User": String(user.id) } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { call, chatMessages };
}

test("the driver and accepted riders can read the trip chat", async (t) => {
  const seatRequests = [
    makeRequest(ACCEPTED_RIDER, "accepted"),
    makeRequest(PENDING_RIDER, "pending"),
    makeRequest(DECLINED_RIDER, "declined"),
  ];
  const { call } = await startServer(t, { seatRequests });

  for (const user of [DRIVER, ACCEPTED_RIDER]) {
    const response = await call("GET", "/api/trips/7/chat/messages", user);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { messages: [] });
  }
});

test("only the driver and accepted riders can read the trip chat", async (t) => {
  const seatRequests = [
    makeRequest(ACCEPTED_RIDER, "accepted"),
    makeRequest(PENDING_RIDER, "pending"),
    makeRequest(DECLINED_RIDER, "declined"),
  ];
  const { call } = await startServer(t, { seatRequests });

  for (const user of [PENDING_RIDER, DECLINED_RIDER, OTHER]) {
    const response = await call("GET", "/api/trips/7/chat/messages", user);
    assert.equal(response.status, 403);
  }
  assert.equal((await call("GET", "/api/trips/7/chat/messages", null)).status, 401);
});

test("chat messages are saved with sender details and returned in history", async (t) => {
  const { call, chatMessages } = await startServer(t, {
    seatRequests: [makeRequest(ACCEPTED_RIDER, "accepted")],
  });

  const sent = await call("POST", "/api/trips/7/chat/messages", ACCEPTED_RIDER, {
    message: "  Leaving in five minutes  ",
  });
  assert.equal(sent.status, 201);
  const message = await sent.json();
  assert.equal(message.id, 1);
  assert.equal(message.trip_id, 7);
  assert.equal(message.sender_id, ACCEPTED_RIDER.id);
  assert.equal(message.sender_name, ACCEPTED_RIDER.name);
  assert.equal(message.message, "Leaving in five minutes");
  assert.ok(Number.isFinite(Date.parse(message.created_at)));
  assert.equal(chatMessages.length, 1);

  const history = await call("GET", "/api/trips/7/chat/messages", DRIVER);
  assert.deepEqual((await history.json()).messages, [message]);
});

test("chat history is chronological and only includes messages for that trip", async (t) => {
  const trips = [makeTrip(), makeTrip({ id: 8 })];
  const chatMessages = [
    {
      id: 2,
      trip_id: 7,
      sender_id: ACCEPTED_RIDER.id,
      sender_name: ACCEPTED_RIDER.name,
      message: "The later message",
      created_at: "2099-01-02T00:00:00.000Z",
    },
    {
      id: 3,
      trip_id: 8,
      sender_id: DRIVER.id,
      sender_name: DRIVER.name,
      message: "A different trip",
      created_at: "2099-01-01T00:00:00.000Z",
    },
    {
      id: 1,
      trip_id: 7,
      sender_id: DRIVER.id,
      sender_name: DRIVER.name,
      message: "The earlier message",
      created_at: "2099-01-01T00:00:00.000Z",
    },
  ];
  const { call } = await startServer(t, { trips, chatMessages });

  const response = await call("GET", "/api/trips/7/chat/messages", DRIVER);

  assert.equal(response.status, 200);
  const { messages } = await response.json();
  assert.deepEqual(messages.map((item) => item.message), [
    "The earlier message",
    "The later message",
  ]);
});

test("chat rejects missing, blank, non-text, and overly long messages", async (t) => {
  const { call, chatMessages } = await startServer(t);

  for (const body of [{}, { message: "  " }, { message: 42 }, { message: "x".repeat(1001) }]) {
    const response = await call("POST", "/api/trips/7/chat/messages", DRIVER, body);
    assert.equal(response.status, 400);
  }
  assert.equal(chatMessages.length, 0);
});

test("chat accepts a message at the 1000 character limit", async (t) => {
  const { call, chatMessages } = await startServer(t);
  const message = "x".repeat(1000);

  const response = await call("POST", "/api/trips/7/chat/messages", DRIVER, { message });

  assert.equal(response.status, 201);
  assert.equal((await response.json()).message.length, 1000);
  assert.equal(chatMessages.length, 1);
});

test("chat sender details and timestamp come from the server", async (t) => {
  const { call } = await startServer(t, {
    seatRequests: [makeRequest(ACCEPTED_RIDER, "accepted")],
  });

  const response = await call("POST", "/api/trips/7/chat/messages", ACCEPTED_RIDER, {
    message: "See you soon",
    sender_id: OTHER.id,
    sender_name: OTHER.name,
    trip_id: 999,
    created_at: "2000-01-01T00:00:00.000Z",
  });

  assert.equal(response.status, 201);
  const saved = await response.json();
  assert.equal(saved.sender_id, ACCEPTED_RIDER.id);
  assert.equal(saved.sender_name, ACCEPTED_RIDER.name);
  assert.equal(saved.trip_id, 7);
  assert.notEqual(saved.created_at, "2000-01-01T00:00:00.000Z");
  assert.ok(Number.isFinite(Date.parse(saved.created_at)));
});

test("posting to the chat requires a participant and a signed-in user", async (t) => {
  const { call, chatMessages } = await startServer(t, {
    seatRequests: [makeRequest(PENDING_RIDER, "pending")],
  });
  const body = { message: "Can you see this?" };

  assert.equal((await call("POST", "/api/trips/7/chat/messages", PENDING_RIDER, body)).status, 403);
  assert.equal((await call("POST", "/api/trips/7/chat/messages", OTHER, body)).status, 403);
  assert.equal((await call("POST", "/api/trips/7/chat/messages", null, body)).status, 401);
  assert.equal(chatMessages.length, 0);
});

test("chat routes validate trip ids and report missing trips", async (t) => {
  const { call } = await startServer(t);

  assert.equal((await call("GET", "/api/trips/nope/chat/messages", DRIVER)).status, 400);
  assert.equal((await call("POST", "/api/trips/999/chat/messages", DRIVER, { message: "Hi" })).status, 404);
});
