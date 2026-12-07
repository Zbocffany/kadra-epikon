// Powroty — przerwy między kolejnymi występami zawodnika (Piłkarze → Występy → Powroty; dymek wykresu karier).
//
// Powrót = przerwa co najmniej roku (pełny rok kalendarzowy) między dwoma kolejnymi występami na boisku.
// Przerwa liczy się bez czasu, w którym kadra nie grała przez wojnę (WAR_BREAK — nikt nie mógł wtedy wrócić):
// zawodnik z meczem tuż przed wojną i tuż po niej powrotu nie ma, a 1937 → 1947 to ok. 2 lata, nie 9 (decyzja
// użytkownika 2026-12-07). Rozpiętość (zakładka Wiek) liczy pełny czas — mówi o czym innym.

import type { PlayerRow } from '@/lib/public/players/players'

// Ostatni mecz kadry przed II wojną światową i pierwszy po niej.
export const WAR_BREAK = { from: '1939-08-27', to: '1946-06-11' } as const

const DAY_MS = 86_400_000
const dayOf = (date: string) => Math.round(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / DAY_MS)
const dateOfDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10)

// Pełne lata kalendarzowe między datami (RRRR-MM-DD).
function fullYears(from: string, to: string): number {
  const years = Number(to.slice(0, 4)) - Number(from.slice(0, 4))
  return to.slice(5) < from.slice(5) ? years - 1 : years
}

export type AdjustedGap = {
  // Pełny czas (dni) i w tym czas bez meczów kadry przez wojnę.
  totalDays: number
  warDays: number
  // Przerwa bez wojny (dni) — ta liczy się do progu, sortowania i kolumny Przerwa.
  days: number
  // Data „od” przesunięta o przerwę bez wojny — do zapisu w latach i dniach (bez wojny = data powrotu).
  effectiveEnd: string
  isComeback: boolean
}

export function adjustedGap(from: string, to: string): AdjustedGap {
  const start = dayOf(from)
  const end = dayOf(to)
  const warDays = Math.max(0, Math.min(end, dayOf(WAR_BREAK.to)) - Math.max(start, dayOf(WAR_BREAK.from)))
  const days = end - start - warDays
  const effectiveEnd = warDays > 0 ? dateOfDay(start + days) : to
  return { totalDays: end - start, warDays, days, effectiveEnd, isComeback: fullYears(from, effectiveEnd) >= 1 }
}

export type ComebackGap = AdjustedGap & {
  // Ostatni mecz przed przerwą i mecz powrotu.
  leave: PlayerRow
  back: PlayerRow
  // Mecze kadry w czasie przerwy (z `scopeDates`).
  missed: number
  beforeApps: number
  beforeGoals: number
  afterApps: number
  afterGoals: number
}

// Ile dat leży między `from` a `to` (bez nich); `dates` rosnąco.
export function countBetween(dates: readonly string[], from: string, to: string): number {
  const bound = (value: string, strict: boolean) => {
    let low = 0
    let high = dates.length
    while (low < high) {
      const mid = (low + high) >> 1
      if (strict ? dates[mid] <= value : dates[mid] < value) low = mid + 1
      else high = mid
    }
    return low
  }
  return Math.max(0, bound(to, false) - bound(from, true))
}

// Powroty zawodnika — od najdłuższej przerwy (przy równych — wcześniejsza). `scopeDates` — daty meczów kadry
// w zakresie filtrów, rosnąco (opuszczone mecze).
export function findComebacks(rows: readonly PlayerRow[], scopeDates: readonly string[]): ComebackGap[] {
  const played = rows.filter((row) => row.played).sort((a, b) => a.match.date.localeCompare(b.match.date))
  const goalsBefore = [0]
  for (const row of played) goalsBefore.push(goalsBefore[goalsBefore.length - 1] + row.goals)
  const totalGoals = goalsBefore[played.length]
  const gaps: ComebackGap[] = []
  for (let index = 1; index < played.length; index += 1) {
    const leave = played[index - 1]
    const back = played[index]
    const gap = adjustedGap(leave.match.date, back.match.date)
    if (!gap.isComeback) continue
    gaps.push({
      ...gap,
      leave,
      back,
      missed: countBetween(scopeDates, leave.match.date, back.match.date),
      beforeApps: index,
      beforeGoals: goalsBefore[index],
      afterApps: played.length - index,
      afterGoals: totalGoals - goalsBefore[index],
    })
  }
  return gaps.sort((a, b) => b.days - a.days || a.beforeApps - b.beforeApps)
}
