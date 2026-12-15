// Numer debiutanta (zasada serwisu, 2026-12-15 — lib/public/numbering.ts): kolejność pierwszego meczu na boisku,
// a w meczu — wejścia: cały 1. skład ten sam numer, z ławki — według minuty zmiany (ta sama minuta = ten sam numer).
// Jedenastka z pierwszego meczu ma numer 1, kolejny debiutant — 12. Przy wspólnym numerze — alfabetycznie.
// Wyjątek (2026-12-15): gdy choć jeden nowy z ławki w meczu nie ma minuty wejścia w danych (albo nieznane, czy był
// w 1. składzie), wszyscy nowi z ławki tego meczu mają wspólny numer, kolejny po 1. składzie.
// Używają: Piłkarze → Debiuty (wszyscy reprezentanci, bez filtrów) i Okrągłe liczby → Reprezentanci (nowi w zakresie
// filtrów — ta sama reguła w obrębie meczu).

import type { PlayerRow } from '@/lib/public/players/players'
import { numberGroups } from '@/lib/public/numbering'

// Moment wejścia: 0 — 1. skład, 1 — z ławki w znanej minucie, 2 — z ławki bez minuty (albo nieznany skład).
type EntryMoment = { rank: 0 | 1 | 2; minute: number; extra: number }

function entryMoment(row: PlayerRow): EntryMoment {
  if (row.isStarting === true) return { rank: 0, minute: 0, extra: 0 }
  if (row.isStarting === false && row.subOn) return { rank: 1, minute: row.subOn.minute, extra: row.subOn.extra }
  return { rank: 2, minute: 0, extra: 0 }
}

function sameMoment(a: EntryMoment, b: EntryMoment): boolean {
  return a.rank === b.rank && a.minute === b.minute && a.extra === b.extra
}

// Nowi w jednym meczu → grupy o tym samym momencie wejścia, w kolejności wejścia. Kolejność w grupie — jak w `items`
// (wywołujący podaje alfabetycznie).
export function groupByEntry<T>(items: readonly T[], rowOf: (item: T) => PlayerRow): T[][] {
  const moments = items.map((item) => ({ item, moment: entryMoment(rowOf(item)) }))
  if (moments.some(({ moment }) => moment.rank === 2)) {
    for (const entry of moments) if (entry.moment.rank === 1) entry.moment = { rank: 2, minute: 0, extra: 0 }
  }
  moments.sort((a, b) => a.moment.rank - b.moment.rank || a.moment.minute - b.moment.minute || a.moment.extra - b.moment.extra)
  const groups: T[][] = []
  let previous: EntryMoment | null = null
  for (const { item, moment } of moments) {
    if (!previous || !sameMoment(previous, moment)) groups.push([])
    groups[groups.length - 1].push(item)
    previous = moment
  }
  return groups
}

// Numery debiutantów: `items` — po jednym na osobę (z wierszem debiutu); `compareNames` — kolejność przy wspólnym
// numerze. Wynik chronologicznie (mecz, wejście, nazwisko).
export function numberDebuts<T>(
  items: readonly T[],
  rowOf: (item: T) => PlayerRow,
  compareNames: (a: T, b: T) => number,
): Array<{ item: T; number: number }> {
  const byMatch = new Map<number, T[]>()
  for (const item of items) {
    const idx = rowOf(item).match.idx
    const list = byMatch.get(idx)
    if (list) list.push(item)
    else byMatch.set(idx, [item])
  }
  const matches = [...byMatch.values()].sort((a, b) => {
    const ma = rowOf(a[0]).match
    const mb = rowOf(b[0]).match
    return ma.date.localeCompare(mb.date) || ma.idx - mb.idx
  })
  const groups = matches.flatMap((list) => groupByEntry([...list].sort(compareNames), rowOf))
  return numberGroups(groups).flatMap(({ number, items: group }) => group.map((item) => ({ item, number })))
}
