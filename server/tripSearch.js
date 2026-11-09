const departureDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function validateSearch(query) {
  const errors = {};
  const destination = typeof query.destination === "string" ? query.destination.trim() : "";
  const date = typeof query.date === "string" ? query.date : "";

  if ((query.destination !== undefined && typeof query.destination !== "string") || destination.length > 120) {
    errors.destination = "Enter a destination up to 120 characters.";
  }

  const parsedDate = new Date(`${date}T00:00:00Z`);
  if ((query.date !== undefined && typeof query.date !== "string") ||
      (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== date))) {
    errors.date = "Enter a valid date in YYYY-MM-DD format.";
  }

  return { errors, filters: { destination, date } };
}

function searchTrips(trips, { destination, date }, now = Date.now()) {
  return trips.filter((trip) => {
    const departure = new Date(trip.departure_time);
    return departure.getTime() > now && trip.seats_available > 0 &&
      trip.status !== "cancelled" &&
      trip.destination.toLowerCase().includes(destination.toLowerCase()) &&
      (!date || departureDay.format(departure) === date);
  }).sort((a, b) => new Date(a.departure_time) - new Date(b.departure_time) || a.id - b.id);
}

module.exports = { validateSearch, searchTrips };
