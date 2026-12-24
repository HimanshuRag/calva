
const zones = new Map<string, Intl.DateTimeFormat>()

// RRule operates on a UTC timeline. Encode wall-clock components on that
// timeline and convert each occurrence back independently across DST.
export function wall(date: Date, zone?: string): Date {
  if (!zone) return date
  let fmt = zones.get(zone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, year:'numeric', month:'numeric', day:'numeric',
      hour:'numeric', minute:'numeric', second:'numeric', hourCycle:'h23'
    })
    zones.set(zone,fmt)
  }
  const p = Object.fromEntries(fmt.formatToParts(date).map(x => [x.type, Number(x.value)]))
  return new Date(Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second,date.getUTCMilliseconds()))
}

export function instant(local: Date, zone?: string): Date {
  if (!zone) return local
  const t = local.getTime()
  // Earlier offset for a repeated hour or a skipped local time.
  for (const delta of [-86400000,0,86400000]) {
    const probe = new Date(t + delta)
    const candidate = new Date(t + probe.getTime() - wall(probe,zone).getTime())
    if (wall(candidate,zone).getTime() === t) return candidate
  }
  const before = new Date(t - 86400000)
  return new Date(t + before.getTime() - wall(before,zone).getTime())
}
