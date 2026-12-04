// Seat requests storage (a rider asking for a seat on a trip). Same idea as
// tripsStore.js: a Postgres version for the real server and an in-memory version for tests.

// Postgres gives back Date objects; the rest of the app uses ISO strings.
function fromRow(row) {
  if (!row) return null;
  return { ...row, created_at: new Date(row.created_at).toISOString() };
}

function createSeatRequestsStore(pool) {
  async function one(sql, params, queryable = pool) {
    const { rows } = await queryable.query(sql, params);
    return fromRow(rows[0]);
  }
  async function many(sql, params) {
    const { rows } = await pool.query(sql, params);
    return rows.map(fromRow);
  }

  return {
    get(id) {
      return one("SELECT * FROM seat_requests WHERE id = $1", [id]);
    },
    findForRider(tripId, riderId) {
      return one("SELECT * FROM seat_requests WHERE trip_id = $1 AND rider_id = $2", [tripId, riderId]);
    },
    listForTrip(tripId) {
      return many("SELECT * FROM seat_requests WHERE trip_id = $1 ORDER BY id", [tripId]);
    },
    listForRider(riderId) {
      return many("SELECT * FROM seat_requests WHERE rider_id = $1 ORDER BY id", [riderId]);
    },
    // The UNIQUE (trip_id, rider_id) constraint rejects a second request on the same trip.
    create({ trip_id, rider_id, rider_name }) {
      return one(
        "INSERT INTO seat_requests (trip_id, rider_id, rider_name) VALUES ($1, $2, $3) RETURNING *",
        [trip_id, rider_id, rider_name],
      );
    },
    remove(id) {
      return one("DELETE FROM seat_requests WHERE id = $1 RETURNING *", [id]);
    },
    // A driver can remove a rider only if this request still holds an accepted seat.
    removeAccepted(id, tripId, queryable = pool) {
      return one(
        "DELETE FROM seat_requests WHERE id = $1 AND trip_id = $2 AND status = 'accepted' RETURNING *",
        [id, tripId],
        queryable,
      );
    },
    // Only a pending request changes, so a double-clicked Accept can't count twice.
    decide(id, status) {
      return one(
        "UPDATE seat_requests SET status = $2 WHERE id = $1 AND status = 'pending' RETURNING *",
        [id, status],
      );
    },
    undecide(id) {
      return one("UPDATE seat_requests SET status = 'pending' WHERE id = $1 RETURNING *", [id]);
    },
  };
}

function createMemorySeatRequestsStore(seatRequests) {
  const byId = (a, b) => a.id - b.id;
  const get = (id) => seatRequests.find((request) => request.id === id) || null;

  return {
    async get(id) {
      return get(id);
    },
    async findForRider(tripId, riderId) {
      return seatRequests.find((request) => request.trip_id === tripId && request.rider_id === riderId) || null;
    },
    async listForTrip(tripId) {
      return seatRequests.filter((request) => request.trip_id === tripId).sort(byId);
    },
    async listForRider(riderId) {
      return seatRequests.filter((request) => request.rider_id === riderId).sort(byId);
    },
    async create({ trip_id, rider_id, rider_name }) {
      if (await this.findForRider(trip_id, rider_id)) {
        throw new Error("This rider already has a request on this trip.");
      }
      const request = {
        id: seatRequests.reduce((highest, item) => Math.max(highest, item.id), 0) + 1,
        trip_id,
        rider_id,
        rider_name,
        status: "pending",
        created_at: new Date().toISOString(),
      };
      seatRequests.push(request);
      return request;
    },
    async remove(id) {
      const request = get(id);
      if (!request) return null;
      seatRequests.splice(seatRequests.indexOf(request), 1);
      return request;
    },
    async removeAccepted(id, tripId) {
      const request = get(id);
      if (!request || request.trip_id !== tripId || request.status !== "accepted") return null;
      seatRequests.splice(seatRequests.indexOf(request), 1);
      return request;
    },
    async decide(id, status) {
      const request = get(id);
      if (!request || request.status !== "pending") return null;
      request.status = status;
      return request;
    },
    async undecide(id) {
      const request = get(id);
      if (!request) return null;
      request.status = "pending";
      return request;
    },
  };
}

module.exports = { createSeatRequestsStore, createMemorySeatRequestsStore };
