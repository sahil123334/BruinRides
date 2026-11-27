function parseDeparture(value) {
  // Require an explicit timezone and reject calendar dates Date would normalize.
  const isoWithTimezone = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;
  const parts = typeof value === "string" ? value.match(isoWithTimezone) : null;
  if (!parts) return null;

  const departure = new Date(value);
  const calendarDate = new Date(Date.UTC(
    +parts[1], +parts[2] - 1, +parts[3], +parts[4], +parts[5], +(parts[6] || 0),
  ));
  if (!Number.isFinite(departure.getTime()) ||
      calendarDate.getUTCFullYear() !== +parts[1] ||
      calendarDate.getUTCMonth() !== +parts[2] - 1 ||
      calendarDate.getUTCDate() !== +parts[3] ||
      calendarDate.getUTCHours() !== +parts[4] ||
      calendarDate.getUTCMinutes() !== +parts[5] ||
      calendarDate.getUTCSeconds() !== +(parts[6] || 0)) {
    return null;
  }
  return departure;
}

function validateRideRequest(input) {
  const errors = {};
  const data = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const destination = typeof data.destination === "string" ? data.destination.trim() : "";

  if (!destination || destination.length > 120) {
    errors.destination = "Enter a destination (up to 120 characters).";
  }

  const earliest = parseDeparture(data.earliest_departure);
  const latest = parseDeparture(data.latest_departure);

  if (!earliest || earliest.getTime() <= Date.now()) {
    errors.earliest_departure = "Choose a valid future start date and time with a timezone.";
  }
  if (!latest) {
    errors.latest_departure = "Choose a valid end date and time with a timezone.";
  } else if (earliest && latest.getTime() <= earliest.getTime()) {
    errors.latest_departure = "Choose an end time after the start time.";
  }

  if (Object.keys(errors).length > 0) return { errors };

  return {
    errors,
    request: {
      destination,
      earliest_departure: earliest.toISOString(),
      latest_departure: latest.toISOString(),
    },
  };
}

module.exports = { validateRideRequest };
