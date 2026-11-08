function validateTrip(input) {
  const errors = {};
  const data = input && typeof input === "object" && !Array.isArray(input) ? input : {};

  const origin = typeof data.origin === "string" ? data.origin.trim() : "";
  const destination = typeof data.destination === "string" ? data.destination.trim() : "";
  const notes = typeof data.notes === "string" ? data.notes.trim() : "";

  if (!origin || origin.length > 120) {
    errors.origin = "Enter a starting point (up to 120 characters).";
  }
  if (!destination || destination.length > 120) {
    errors.destination = "Enter a destination (up to 120 characters).";
  }

  // Require a timezone so that everyone sees the same departure instant.
  const departure = data.departure_time;
  const isoWithTimezone = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;
  const parts = typeof departure === "string" ? departure.match(isoWithTimezone) : null;
  const departureDate = parts
    ? new Date(departure)
    : null;

  // Date.parse normalizes some impossible dates (such as February 30).
  const calendarDate = parts
    ? new Date(Date.UTC(+parts[1], +parts[2] - 1, +parts[3], +parts[4], +parts[5], +(parts[6] || 0)))
    : null;
  const validCalendarDate = parts && calendarDate.getUTCFullYear() === +parts[1] &&
    calendarDate.getUTCMonth() === +parts[2] - 1 &&
    calendarDate.getUTCDate() === +parts[3] &&
    calendarDate.getUTCHours() === +parts[4] &&
    calendarDate.getUTCMinutes() === +parts[5];

  if (!departureDate || !validCalendarDate || Number.isNaN(departureDate.getTime()) || departureDate.getTime() <= Date.now()) {
    errors.departure_time = "Choose a valid future departure date and time.";
  }

  if (!Number.isInteger(data.seats_total) || data.seats_total < 1 || data.seats_total > 7) {
    errors.seats_total = "Enter a whole number of seats from 1 to 7.";
  }

  if (typeof data.price !== "number" || !Number.isFinite(data.price) ||
      data.price < 0 || data.price > 100 ||
      Math.abs(data.price * 100 - Math.round(data.price * 100)) > 1e-8) {
    errors.price = "Enter a price from $0 to $100, with at most 2 decimal places.";
  }

  if (data.notes != null && typeof data.notes !== "string") {
    errors.notes = "Notes must be text.";
  } else if (notes.length > 1000) {
    errors.notes = "Keep notes under 1,000 characters.";
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  return {
    errors,
    trip: {
      origin,
      destination,
      departure_time: departureDate.toISOString(),
      seats_total: data.seats_total,
      price: data.price,
      notes,
    },
  };
}

module.exports = { validateTrip };
