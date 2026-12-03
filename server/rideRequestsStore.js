// Ride requests storage (riders looking for a ride). Same idea as tripsStore.js:
// a Postgres version for the real server and an in-memory version for tests.

const TIMES = ["earliest_departure", "latest_departure", "created_at"];

// Postgres gives back Date objects; the rest of the app uses ISO strings.
function fromRow(row) {
  if (!row) return null;
  const request = { ...row };
  for (const column of TIMES) request[column] = new Date(row[column]).toISOString();
  return request;
}

function createRideRequestsStore(pool) {
  return {
    async list() {
      const { rows } = await pool.query("SELECT * FROM ride_requests ORDER BY id");
      return rows.map(fromRow);
    },
    async get(id) {
      const { rows } = await pool.query("SELECT * FROM ride_requests WHERE id = $1", [id]);
      return fromRow(rows[0]);
    },
    async create({ rider_id, destination, earliest_departure, latest_departure }) {
      const { rows } = await pool.query(
        `INSERT INTO ride_requests (rider_id, destination, earliest_departure, latest_departure)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [rider_id, destination, earliest_departure, latest_departure],
      );
      return fromRow(rows[0]);
    },
  };
}

function createMemoryRideRequestsStore(rideRequests) {
  return {
    async list() {
      return [...rideRequests].sort((a, b) => a.id - b.id);
    },
    async get(id) {
      return rideRequests.find((request) => request.id === id) || null;
    },
    async create({ rider_id, destination, earliest_departure, latest_departure }) {
      const request = {
        id: rideRequests.reduce((highest, item) => Math.max(highest, item.id), 0) + 1,
        rider_id,
        destination,
        earliest_departure,
        latest_departure,
        created_at: new Date().toISOString(),
      };
      rideRequests.push(request);
      return request;
    },
  };
}

module.exports = { createRideRequestsStore, createMemoryRideRequestsStore };
