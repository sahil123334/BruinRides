// Trips storage. Routes call these functions instead of touching SQL or arrays.
// Two versions with the same functions (tested together in test/tripsStore.test.js):
// - createTripsStore(pool): Postgres, used by the real server
// - createMemoryTripsStore(array): plain array, used by tests that pass trips into createApp

// Columns a driver can change when editing a trip.
const EDITABLE = ["origin", "destination", "departure_time", "seats_total", "price", "notes", "seats_available"];

// Postgres gives back Date objects; the rest of the app uses ISO strings.
// A trip only has a status once it's cancelled.
function fromRow(row) {
  if (!row) return null;
  const { status, ...trip } = row;
  trip.departure_time = new Date(row.departure_time).toISOString();
  return status ? { ...trip, status } : trip;
}

function createTripsStore(pool) {
  async function one(sql, params, queryable = pool) {
    const { rows } = await queryable.query(sql, params);
    return fromRow(rows[0]);
  }

  return {
    async list() {
      const { rows } = await pool.query("SELECT * FROM trips ORDER BY id");
      return rows.map(fromRow);
    },
    get(id) {
      return one("SELECT * FROM trips WHERE id = $1", [id]);
    },
    create(trip) {
      return one(
        `INSERT INTO trips (driver_id, driver_name, origin, destination, departure_time, seats_total, seats_available, price, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8) RETURNING *`,
        [trip.driver_id, trip.driver_name, trip.origin, trip.destination, trip.departure_time, trip.seats_total, trip.price, trip.notes],
      );
    },
    update(id, changes) {
      const columns = EDITABLE.filter((column) => column in changes);
      const sets = columns.map((column, index) => `${column} = $${index + 2}`);
      return one(`UPDATE trips SET ${sets.join(", ")} WHERE id = $1 RETURNING *`, [
        id,
        ...columns.map((column) => changes[column]),
      ]);
    },
    cancel(id) {
      return one("UPDATE trips SET status = 'cancelled' WHERE id = $1 RETURNING *", [id]);
    },
    // One statement, so two riders can't both take the last seat.
    takeSeat(id) {
      return one(
        "UPDATE trips SET seats_available = seats_available - 1 WHERE id = $1 AND seats_available > 0 RETURNING *",
        [id],
      );
    },
    // Return one seat after an accepted rider leaves; never exceed total capacity.
    returnSeat(id, queryable = pool) {
      return one(
        "UPDATE trips SET seats_available = LEAST(seats_total, seats_available + 1) WHERE id = $1 AND seats_available < seats_total RETURNING *",
        [id],
        queryable,
      );
    },
  };
}

function createMemoryTripsStore(trips) {
  const find = (id) => trips.find((trip) => trip.id === id) || null;

  return {
    async list() {
      return [...trips].sort((a, b) => a.id - b.id);
    },
    async get(id) {
      return find(id);
    },
    async create(fields) {
      const trip = {
        id: Math.max(0, ...trips.map((item) => item.id)) + 1,
        driver_id: fields.driver_id,
        driver_name: fields.driver_name,
        origin: fields.origin,
        destination: fields.destination,
        departure_time: fields.departure_time,
        seats_total: fields.seats_total,
        price: fields.price,
        notes: fields.notes,
        seats_available: fields.seats_total,
      };
      trips.push(trip);
      return trip;
    },
    async update(id, changes) {
      const trip = find(id);
      if (!trip) return null;
      for (const column of EDITABLE) if (column in changes) trip[column] = changes[column];
      return trip;
    },
    async cancel(id) {
      const trip = find(id);
      if (!trip) return null;
      trip.status = "cancelled";
      return trip;
    },
    async takeSeat(id) {
      const trip = find(id);
      if (!trip || trip.seats_available <= 0) return null;
      trip.seats_available -= 1;
      return trip;
    },
    async returnSeat(id) {
      const trip = find(id);
      if (!trip || trip.seats_available >= trip.seats_total) return null;
      trip.seats_available += 1;
      return trip;
    },
  };
}

module.exports = { createTripsStore, createMemoryTripsStore };
