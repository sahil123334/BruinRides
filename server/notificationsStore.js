// Notifications storage: only saves and reads rows. The wording of each
// notification lives in notifications.js (createNotifier), which writes through
// one of these. Same idea as tripsStore.js: Postgres for the real server, memory for tests.

// Postgres gives back Date objects; the rest of the app uses ISO strings.
function fromRow(row) {
  if (!row) return null;
  return { ...row, created_at: new Date(row.created_at).toISOString() };
}

function createNotificationsStore(pool) {
  return {
    async add({ userId, type, message, tripId = null }, queryable = pool) {
      const { rows } = await queryable.query(
        "INSERT INTO notifications (user_id, type, message, trip_id) VALUES ($1, $2, $3, $4) RETURNING *",
        [userId, type, message, tripId ?? null],
      );
      return fromRow(rows[0]);
    },
    // Newest first.
    async listFor(userId) {
      const { rows } = await pool.query("SELECT * FROM notifications WHERE user_id = $1 ORDER BY id DESC", [userId]);
      return rows.map(fromRow);
    },
    async unreadCount(userId) {
      const { rows } = await pool.query(
        "SELECT COUNT(*) AS count FROM notifications WHERE user_id = $1 AND read = false",
        [userId],
      );
      return Number(rows[0].count);
    },
    // Returns null when it doesn't exist or isn't the user's.
    async markRead(userId, id) {
      const { rows } = await pool.query(
        "UPDATE notifications SET read = true WHERE id = $1 AND user_id = $2 RETURNING *",
        [id, userId],
      );
      return fromRow(rows[0]);
    },
    async markAllRead(userId) {
      await pool.query("UPDATE notifications SET read = true WHERE user_id = $1", [userId]);
    },
  };
}

// Plain (not async) functions, so notifications.js's createNotificationStore([])
// keeps answering immediately like it always has. `await` works on these too.
function createMemoryNotificationsStore(notifications) {
  return {
    add({ userId, type, message, tripId = null }) {
      const notification = {
        id: notifications.reduce((highest, item) => Math.max(highest, item.id), 0) + 1,
        user_id: userId,
        type,
        message,
        trip_id: tripId ?? null,
        read: false,
        created_at: new Date().toISOString(),
      };
      notifications.push(notification);
      return notification;
    },
    listFor(userId) {
      return notifications.filter((item) => item.user_id === userId).sort((a, b) => b.id - a.id);
    },
    unreadCount(userId) {
      return notifications.filter((item) => item.user_id === userId && !item.read).length;
    },
    markRead(userId, id) {
      const notification = notifications.find((item) => item.id === id && item.user_id === userId);
      if (!notification) return null;
      notification.read = true;
      return notification;
    },
    markAllRead(userId) {
      for (const item of notifications) {
        if (item.user_id === userId) item.read = true;
      }
    },
  };
}

module.exports = { createNotificationsStore, createMemoryNotificationsStore };
