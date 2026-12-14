// Najszybciej do N goli (Piłkarze → Gole → Najszybciej, Polska, 2026-12-14): w którym występie i po ilu minutach gry
// zawodnik strzelił N-tego gola w kadrze — w zakresie filtrów (np. tylko mecze o stawkę: N-ty gol w takich meczach).
//
// Mecze — występy na boisku od pierwszego do meczu z N-tym golem włącznie. Minuty — wszystkie minuty gry we
// wcześniejszych występach plus minuta gry, w której padł N-ty gol (licząc od wejścia na boisko, migracja 088; nie
// więcej niż minuty zawodnika w tym meczu). Bez minut goli w danych (dane sprzed migracji) — null.
// Gole jak w kolumnie Gole: także z karnych, bez samobójczych.

import type { PlayerRow } from '@/lib/public/players/players'

export const FASTEST_TARGETS = [10, 20, 30, 50] as const
export type FastestTarget = (typeof FASTEST_TARGETS)[number]
export const DEFAULT_FASTEST_TARGET: FastestTarget = 10

export function isFastestTarget(value: number): value is FastestTarget {
  return (FASTEST_TARGETS as readonly number[]).includes(value)
}

type FastestRow = Pick<PlayerRow, 'played' | 'goals' | 'minutes' | 'goalMinutes'> & { match: { date: string } }

export type FastestGoal<Row extends FastestRow = PlayerRow> = {
  matches: number
  minutes: number | null
  // Minuta gry w meczu z N-tym golem (od wejścia na boisko) — reszta minut to wcześniejsze mecze.
  minuteInMatch: number | null
  // Mecz z N-tym golem i który to gol w tym meczu (1 = pierwszy).
  row: Row
  goalInMatch: number
}

export function fastestToGoals<Row extends FastestRow>(rows: readonly Row[], target: number): FastestGoal<Row> | null {
  const played = rows.filter((row) => row.played).sort((a, b) => a.match.date.localeCompare(b.match.date))
  let goals = 0
  let minutesBefore = 0
  for (let index = 0; index < played.length; index += 1) {
    const row = played[index]
    if (goals + row.goals >= target) {
      const goalInMatch = target - goals
      const raw = row.goalMinutes?.[goalInMatch - 1]
      const minute = raw === undefined ? null : Math.min(Math.max(raw, 0), row.minutes)
      return {
        matches: index + 1,
        minutes: minute === null ? null : minutesBefore + minute,
        minuteInMatch: minute,
        row,
        goalInMatch,
      }
    }
    goals += row.goals
    minutesBefore += row.minutes
  }
  return null
}
