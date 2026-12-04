// Per-user trip visibility. Hiding a trip only removes it from that user's
// dashboard; new messages from other users make it visible again.
function createHiddenTripsStore(pool) {
  return {
    async listForUser(userId) {
      const { rows } = await pool.query("SELECT trip_id FROM hidden_trips WHERE user_id = $1", [userId]);
      return rows.map((row) => row.trip_id);
    },
    async hide(userId, tripId, queryable = pool) {
      await queryable.query(
        "INSERT INTO hidden_trips (user_id, trip_id) VALUES ($1, $2) ON CONFLICT (user_id, trip_id) DO NOTHING",
        [userId, tripId],
      );
    },
    async unhideOthers(tripId, senderId, queryable = pool) {
      await queryable.query(
        "DELETE FROM hidden_trips WHERE trip_id = $1 AND user_id <> $2",
        [tripId, senderId],
      );
    },
  };
}

function createMemoryHiddenTripsStore(hiddenTrips) {
  return {
    async listForUser(userId) {
      return hiddenTrips.filter((item) => item.user_id === userId).map((item) => item.trip_id);
    },
    async hide(userId, tripId) {
      if (!hiddenTrips.some((item) => item.user_id === userId && item.trip_id === tripId)) {
        hiddenTrips.push({ user_id: userId, trip_id: tripId });
      }
    },
    async unhideOthers(tripId, senderId) {
      for (let index = hiddenTrips.length - 1; index >= 0; index -= 1) {
        const item = hiddenTrips[index];
        if (item.trip_id === tripId && item.user_id !== senderId) hiddenTrips.splice(index, 1);
      }
    },
  };
}

module.exports = { createHiddenTripsStore, createMemoryHiddenTripsStore };
