import type { MatchSummary, SummaryGoal } from '@/lib/public/matches/summary'
import type { SubOnTime } from '@/lib/public/players/players'

// Szybkość goli zawodnika w jednym meczu (Piłkarze → Gole → „2+ w meczu” → Mecze, 2026-12-21, uwaga testerów
// „najszybszy hat-trick, najszybsze 2 gole” — oba odczytania naraz, decyzja użytkownika):
// - `span` („Od 1. gola”) — najszybsza seria N kolejnych goli zawodnika: minuty od pierwszego do N-tego gola serii
//   (przy 4 golach i N = 3 liczy się najszybsza trójka, np. 9', 40', 41', 43' → 40'–43' = 3 minuty);
// - `fromEntry` („Od wejścia”) — w której minucie swojej gry padł N-ty gol: 1. skład — od początku meczu, z ławki — od
//   wejścia (wejście w 60. i gol w 60. = 1. minuta gry, jak minute_count i migracja 088).
// Zegar: doliczony czas się liczy (90+3 = 93; Lewandowski z Gruzją 2015: 89', 90+2', 90+3' = 4 minuty), a przez
// przerwę doliczony czas poprzedniej części ginie (44' i 46' = 2 minuty, 45+2' i 47' = 2 minuty) — długości doliczonego
// czasu nie ma w danych. Części meczu: 1. połowa do 45., 2. do 90., dogrywka do 105. i do 120.

export type GoalClock = { minute: number; extra: number }
export type GoalSpeed = {
  // N — do którego gola (2, 3 albo 4 — próg widoku).
  nth: number
  // Wszystkie gole zawodnika w meczu (bez samobójczych), po kolei.
  goals: GoalClock[]
  // Najszybsza seria N goli: minuty i pierwszy gol serii (numer w `goals`).
  span: number
  spanStart: number
  // Minuta gry przy N-tym golu; null — nie wiadomo, kiedy wszedł (skład nieznany albo wejście bez minuty).
  fromEntry: number | null
  // Wejście z ławki (null — 1. skład albo nie wiadomo).
  subOn: SubOnTime | null
}

function partOf(minute: number): number {
  return minute <= 45 ? 0 : minute <= 90 ? 1 : minute <= 105 ? 2 : 3
}

// Minuty między dwoma chwilami meczu (`to` nie wcześniej niż `from`).
export function minutesBetween(from: GoalClock, to: GoalClock): number {
  if (partOf(from.minute) === partOf(to.minute)) return to.minute + to.extra - (from.minute + from.extra)
  return to.minute - from.minute + to.extra
}

const clockKey = (goal: GoalClock) => goal.minute * 100 + goal.extra

// Gole zawodnika w meczu (gole i karne, bez samobójczych) z minutą, po kolei; null — któryś gol bez minuty (seria
// byłaby niepewna).
export function playerGoalClocks(summary: MatchSummary, personId: string): GoalClock[] | null {
  const own = summary.goals.filter((goal: SummaryGoal) => goal.kind !== 'own' && goal.scorer?.id === personId)
  if (own.some((goal) => goal.minute === null)) return null
  return own
    .map((goal) => ({ minute: goal.minute as number, extra: goal.extra, order: goal.order }))
    .sort((a, b) => clockKey(a) - clockKey(b) || a.order - b.order)
    .map(({ minute, extra }) => ({ minute, extra }))
}

// `isStarting` — wiersz zawodnika (true 1. skład, false z ławki, null nie wiadomo); `subOn` — minuta wejścia z ławki.
// null — mniej niż N goli z minutą.
export function goalSpeed(goals: readonly GoalClock[] | null, nth: number, isStarting: boolean | null, subOn: SubOnTime | null): GoalSpeed | null {
  if (!goals || goals.length < nth || nth < 2) return null
  let span = Infinity
  let spanStart = 0
  for (let start = 0; start + nth <= goals.length; start += 1) {
    const value = minutesBetween(goals[start], goals[start + nth - 1])
    if (value < span) {
      span = value
      spanStart = start
    }
  }
  const target = goals[nth - 1]
  // Gol przed wejściem (błąd w danych) — 0, jak w 088.
  const fromEntry = isStarting === true
    ? minutesBetween({ minute: 0, extra: 0 }, target)
    : isStarting === false && subOn
      ? Math.max(0, minutesBetween(subOn, target) + 1)
      : null
  return { nth, goals: [...goals], span, spanStart, fromEntry, subOn: isStarting === false ? subOn : null }
}
