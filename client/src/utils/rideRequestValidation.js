const losAngelesClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

function parseLosAngelesTime(value) {
  const parts = typeof value === 'string'
    ? value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/)
    : null
  if (!parts) return null

  const [, year, month, day, hour, minute] = parts.map(Number)
  const wallTime = Date.UTC(year, month - 1, day, hour, minute)
  const calendar = new Date(wallTime)
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 ||
      calendar.getUTCDate() !== day || calendar.getUTCHours() !== hour ||
      calendar.getUTCMinutes() !== minute) return null

  // Adjust an instant until its Los Angeles clock matches the entered time.
  // A skipped spring-forward time cannot match and is rejected.
  let instant = wallTime
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const clock = Object.fromEntries(losAngelesClock.formatToParts(new Date(instant))
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]))
    const difference = wallTime - Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute)
    if (difference === 0) return new Date(instant)
    instant += difference
  }
  return null
}

export function validateRideRequestForm(values) {
  const errors = {}
  const destination = values.destination.trim()
  const earliest = parseLosAngelesTime(values.earliest_departure)
  const latest = parseLosAngelesTime(values.latest_departure)

  if (!destination || destination.length > 120) {
    errors.destination = 'Enter a destination (up to 120 characters).'
  }
  if (!earliest || earliest.getTime() <= Date.now()) {
    errors.earliest_departure = 'Choose a valid future start date and time in Los Angeles.'
  }
  if (!latest) {
    errors.latest_departure = 'Choose a valid end date and time in Los Angeles.'
  } else if (earliest && latest.getTime() <= earliest.getTime()) {
    errors.latest_departure = 'Choose an end time after the start time.'
  }

  if (Object.keys(errors).length > 0) return { errors }

  return {
    errors,
    payload: {
      destination,
      earliest_departure: earliest.toISOString(),
      latest_departure: latest.toISOString(),
    },
  }
}
