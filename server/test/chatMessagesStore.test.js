const test = require("node:test");
const assert = require("node:assert/strict");
const { newDb } = require("pg-mem");
const { createSchema } = require("../db");
const { createChatMessagesStore, createMemoryChatMessagesStore } = require("../chatMessagesStore");

// Same tests for the Postgres (pg-mem) and in-memory versions, so both behave alike.
const STORES = {
  postgres: async () => {
    const { Pool } = newDb().adapters.createPg();
    const pool = new Pool();
    await createSchema(pool);
    return createChatMessagesStore(pool);
  },
  memory: async () => createMemoryChatMessagesStore([]),
};

const FROM_DRIVER = { trip_id: 1, sender_id: 999, sender_name: "Joe Bruin", message: "Meet at De Neve?" };
const FROM_RIDER = { trip_id: 1, sender_id: 201, sender_name: "Josie Bruin", message: "Sounds good" };

for (const [kind, freshStore] of Object.entries(STORES)) {
  test(`chat messages (${kind}): create saves the message with id 1 and a created_at time`, async () => {
    const messages = await freshStore();

    const { created_at, ...saved } = await messages.create(FROM_DRIVER);

    assert.deepEqual(saved, { id: 1, ...FROM_DRIVER });
    assert.equal(new Date(created_at).toISOString(), created_at);
    assert.ok(Math.abs(Date.now() - Date.parse(created_at)) < 10_000);
  });

  test(`chat messages (${kind}): listForTrip returns that trip's messages oldest first`, async () => {
    const messages = await freshStore();
    await messages.create(FROM_DRIVER);
    await messages.create({ ...FROM_RIDER, trip_id: 2 });
    await messages.create(FROM_RIDER);

    const chat = await messages.listForTrip(1);

    assert.deepEqual(chat.map((item) => item.message), ["Meet at De Neve?", "Sounds good"]);
  });

  test(`chat messages (${kind}): listForTrip is empty for a trip with no messages`, async () => {
    const messages = await freshStore();
    await messages.create(FROM_DRIVER);

    assert.deepEqual(await messages.listForTrip(2), []);
  });
}

test("chat messages (memory): uses the array it was given and keeps time order over id order", async () => {
  const existing = [
    { id: 2, ...FROM_RIDER, created_at: "2020-01-01T00:00:02.000Z" },
    { id: 1, ...FROM_DRIVER, created_at: "2020-01-01T00:00:01.000Z" },
  ];
  const messages = createMemoryChatMessagesStore(existing);

  const saved = await messages.create({ ...FROM_DRIVER, message: "On my way" });

  assert.equal(saved.id, 3);
  assert.equal(existing.length, 3);
  assert.deepEqual((await messages.listForTrip(1)).map((item) => item.id), [1, 2, 3]);
});
