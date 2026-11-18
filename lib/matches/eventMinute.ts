type EventTiming = {
  minute: number | null
  minute_extra: number | null
  event_order: number | null
}

export const UNKNOWN_MINUTE_LABEL = 'Minuty nieznane'

export function hasKnownMinute<T extends { minute: number | null }>(event: T): event is T & { minute: number } {
  return event.minute !== null
}

// Zdarzenia bez minuty (tylko żółte kartki) zawsze przed wszystkimi znanymi.
export function compareEventsChronologically(a: EventTiming, b: EventTiming): number {
  if (a.minute === null || b.minute === null) {
    if (a.minute !== b.minute) return a.minute === null ? -1 : 1
  } else if (a.minute !== b.minute) {
    return a.minute - b.minute
  }
  const aExtra = a.minute_extra ?? 0
  const bExtra = b.minute_extra ?? 0
  if (aExtra !== bExtra) return aExtra - bExtra
  return (a.event_order ?? Number.MAX_SAFE_INTEGER) - (b.event_order ?? Number.MAX_SAFE_INTEGER)
}

export function formatEventMinute(event: Pick<EventTiming, 'minute' | 'minute_extra'>): string {
  if (event.minute === null) return "?'"
  return event.minute_extra && event.minute_extra > 0
    ? `${event.minute}+${event.minute_extra}'`
    : `${event.minute}'`
}
