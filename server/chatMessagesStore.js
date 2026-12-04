// Trip chat storage. Same idea as tripsStore.js: Postgres for the real server,
// memory for tests. Message rules (length, who can chat) stay in tripChat.js.
const { listTripChatMessages } = require("./tripChat");

// Postgres gives back Date objects; the rest of the app uses ISO strings.
function fromRow(row) {
  return { ...row, created_at: new Date(row.created_at).toISOString() };
}

function createChatMessagesStore(pool) {
  return {
    // Oldest first.
    async listForTrip(tripId) {
      const { rows } = await pool.query(
        "SELECT * FROM chat_messages WHERE trip_id = $1 ORDER BY created_at, id",
        [tripId],
      );
      return rows.map(fromRow);
    },
    async create({ trip_id, sender_id, sender_name, message }, queryable = pool) {
      const { rows } = await queryable.query(
        "INSERT INTO chat_messages (trip_id, sender_id, sender_name, message) VALUES ($1, $2, $3, $4) RETURNING *",
        [trip_id, sender_id, sender_name, message],
      );
      return fromRow(rows[0]);
    },
  };
}

function createMemoryChatMessagesStore(chatMessages) {
  return {
    async listForTrip(tripId) {
      return listTripChatMessages(chatMessages, tripId);
    },
    async create({ trip_id, sender_id, sender_name, message }) {
      const saved = {
        id: chatMessages.reduce((highest, item) => Math.max(highest, item.id), 0) + 1,
        trip_id,
        sender_id,
        sender_name,
        message,
        created_at: new Date().toISOString(),
      };
      chatMessages.push(saved);
      return saved;
    },
  };
}

module.exports = { createChatMessagesStore, createMemoryChatMessagesStore };
