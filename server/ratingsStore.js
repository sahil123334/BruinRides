// us11 post-trip ratings. same two versions as the other stores (see profilesStore.js).
const COLUMNS = "id, trip_id, rater_id, rater_name, ratee_id, stars, comment, created_at";
// postgres gives back Date objects, the rest of the app uses ISO strings
function fromRow(row) {
  return { ...row, created_at: new Date(row.created_at).toISOString() };
}
function createRatingsStore(pool) {
  return {
    // null instead of an error when this rater already rated this person on this trip
    async create(rating) {
      try {
        const { rows } = await pool.query(
          `INSERT INTO ratings (trip_id, rater_id, rater_name, ratee_id, stars, comment)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${COLUMNS}`,
          [rating.trip_id, rating.rater_id, rating.rater_name, rating.ratee_id, rating.stars, rating.comment],
        );
        return fromRow(rows[0]);
      } catch (error) {
        if (error.code === "23505") return null; // unique_violation
        throw error;
      }
    },
    async listFor(rateeId) {
      const { rows } = await pool.query(`SELECT ${COLUMNS} FROM ratings WHERE ratee_id = $1 ORDER BY id DESC`, [rateeId]);
      return rows.map(fromRow);
    },
    async ratedBy(tripId, raterId) {
      const { rows } = await pool.query(
        "SELECT ratee_id FROM ratings WHERE trip_id = $1 AND rater_id = $2",
        [tripId, raterId],
      );
      return rows.map((row) => row.ratee_id);
    },
  };
}

function createMemoryRatingsStore(ratings) {
  return {
    async create(input) {
      const duplicate = ratings.some((rating) =>
        rating.trip_id === input.trip_id && rating.rater_id === input.rater_id && rating.ratee_id === input.ratee_id);
      if (duplicate) return null;
      const nextId = ratings.reduce((highest, rating) => Math.max(highest, rating.id), 0) + 1;
      const rating = { id: nextId, ...input, created_at: new Date().toISOString() };
      ratings.push(rating);
      return { ...rating };
    },
    async listFor(rateeId) {
      return ratings.filter((rating) => rating.ratee_id === rateeId).reverse().map((rating) => ({ ...rating }));
    },
    async ratedBy(tripId, raterId) {
      return ratings
        .filter((rating) => rating.trip_id === tripId && rating.rater_id === raterId)
        .map((rating) => rating.ratee_id);
    },
  };
}

module.exports = { createRatingsStore, createMemoryRatingsStore };