const losAngelesClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

function clockParts(instant) {
  return Object.fromEntries(losAngelesClock.formatToParts(new Date(instant))
    .filter((part) => part.type !== 'literal')
    .map((part) => [part.type, part.value]))
}

export function formatLosAngelesInput(instant) {
  const clock = clockParts(instant)
  return `${clock.year}-${clock.month}-${clock.day}T${clock.hour}:${clock.minute}`
}

export function parseLosAngelesTime(value) {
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
    const clock = clockParts(instant)
    const difference = wallTime - Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute)
    if (difference === 0) return new Date(instant)
    instant += difference
  }
  return null
}
