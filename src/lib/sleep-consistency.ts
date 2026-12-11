export function shiftDay(day: string, offset: number) {
  const date = new Date(day + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export function sleepConsistency(logs: { day: string; durationMinutes: number }[], today: string, start: string, due: boolean, goal = 480) {
  const dates = new Set(logs.filter(log => log.day <= today).map(log => log.day))
  const calendar = Array.from({ length: 28 }, (_, i) => {
    const day = shiftDay(today, i - 27)
    return { day, status: dates.has(day) ? 'logged' : day < start ? 'untracked' : day === today && !due ? 'pending' : 'missed' }
  })
  const streak = (qualified: Set<string>) => {
    let current = 0
    let cursor = qualified.has(today) ? today : shiftDay(today, -1)
    while (qualified.has(cursor)) { current++; cursor = shiftDay(cursor, -1) }
    let best = 0, run = 0, previous = ''
    for (const day of [...qualified].filter(day => day <= today).sort()) {
      run = previous && shiftDay(previous, 1) === day ? run + 1 : 1
      best = Math.max(best, run); previous = day
    }
    return { current, best }
  }
  return { calendar, logging: streak(dates), goal: streak(new Set(logs.filter(log => dates.has(log.day) && log.durationMinutes >= goal).map(log => log.day))) }
}
