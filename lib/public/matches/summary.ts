// Podsumowanie meczu (`match-summary`, get_public_match_summary, migracje 093 i 094) — gole po kolei z asystami, wynik do
// przerwy i niewykorzystane rzuty karne. Zakładki Meczów Wyniki i Gole; później dojdą kartki, zmiany i debiutanci (nowy
// format). Mecz wskazany numerem z katalogu (idx); mecze liczone do statystyk, bez walkowerów.

import type { Side } from '@/lib/public/matches/catalog'

// [id, first_name, last_name, nickname] — strzelcy goli obu drużyn (także samobójczych), asystenci, wykonawcy
// i bramkarze niewykorzystanych karnych.
export type MatchSummaryPersonTuple = [string, string | null, string | null, string | null]
// [minuta, doliczona (0 = brak), strona drużyny, której gol się liczy (1 gospodarz, 2 gość), rodzaj (0 gol, 1 z karnego,
//  2 samobójczy), strzelec (numer w `people`, -1 = bez strzelca w danych), asystent (-1 = bez asysty; tylko zwykły gol)].
export type MatchSummaryGoalTuple = [number | null, number, Side, number, number, number]
// Niewykorzystany rzut karny w meczu (bez serii karnych): [minuta, doliczona, strona drużyny wykonawcy, rodzaj
//  (0 obroniony, 1 chybiony), wykonawca, bramkarz (-1 = nie wpisany)].
export type MatchSummaryMissTuple = [number | null, number, Side, number, number, number]
// [matchIdx, do przerwy gospodarz, do przerwy gość (null = nie wpisany), gole po kolei, niewykorzystane karne po kolei].
// Format 2 (094): asystent przy golu i niewykorzystane karne.
export type MatchSummaryTuple = [number, number | null, number | null, MatchSummaryGoalTuple[], MatchSummaryMissTuple[]]

export type MatchSummaryDataset = {
  version: number
  people: MatchSummaryPersonTuple[]
  matches: MatchSummaryTuple[]
}

export type SummaryPerson = { id: string; first_name: string | null; last_name: string | null; nickname: string | null }
export type GoalKind = 'goal' | 'penalty' | 'own'
export type SummaryGoal = {
  minute: number | null
  extra: number
  // Drużyna, której gol się liczy (samobójczy — drużyna przeciwna strzelcowi).
  side: Side
  kind: GoalKind
  scorer: SummaryPerson | null
  // Asystent (tylko zwykły gol; przy karnym i samobójczym — null).
  assist: SummaryPerson | null
}
export type MissKind = 'saved' | 'missed'
export type SummaryMiss = {
  minute: number | null
  extra: number
  // Drużyna wykonawcy.
  side: Side
  kind: MissKind
  taker: SummaryPerson | null
  // Bramkarz, który obronił (gdy wpisany).
  keeper: SummaryPerson | null
}
export type MatchSummary = { htHome: number | null; htAway: number | null; goals: SummaryGoal[]; misses: SummaryMiss[] }

const GOAL_KINDS: readonly GoalKind[] = ['goal', 'penalty', 'own']
const MISS_KINDS: readonly MissKind[] = ['saved', 'missed']
const decoded = new WeakMap<MatchSummaryDataset, Map<number, MatchSummary>>()

// Podsumowania po numerze meczu z katalogu (dekodowanie raz na obiekt zbioru).
export function decodeMatchSummary(dataset: MatchSummaryDataset): Map<number, MatchSummary> {
  const cached = decoded.get(dataset)
  if (cached) return cached
  const people = dataset.people.map(([id, first_name, last_name, nickname]): SummaryPerson => ({ id, first_name, last_name, nickname }))
  const summaries = new Map<number, MatchSummary>()
  const person = (index: number) => (index >= 0 ? people[index] ?? null : null)
  for (const [matchIdx, htHome, htAway, goals, misses] of dataset.matches) {
    summaries.set(matchIdx, {
      htHome,
      htAway,
      goals: goals.map(([minute, extra, side, kind, scorer, assist]): SummaryGoal => ({
        minute,
        extra,
        side,
        kind: GOAL_KINDS[kind] ?? 'goal',
        scorer: person(scorer),
        assist: person(assist),
      })),
      misses: misses.map(([minute, extra, side, kind, taker, keeper]): SummaryMiss => ({
        minute,
        extra,
        side,
        kind: MISS_KINDS[kind] ?? 'missed',
        taker: person(taker),
        keeper: person(keeper),
      })),
    })
  }
  decoded.set(dataset, summaries)
  return summaries
}

// Minuta jak w relacjach: „45+2'”, „90'”; bez minuty w danych — „–”.
export function formatGoalMinute(goal: { minute: number | null; extra: number }): string {
  if (goal.minute === null) return '–'
  return goal.extra > 0 ? `${goal.minute}+${goal.extra}'` : `${goal.minute}'`
}
