// Podsumowanie meczu (`match-summary`, get_public_match_summary, migracja 093) — gole po kolei i wynik do przerwy.
// Pierwsza część zbioru dla zakładek Meczów (Wyniki); później dojdą kartki, zmiany i debiutanci (nowy format).
// Mecz wskazany numerem z katalogu (idx); mecze liczone do statystyk, bez walkowerów.

import type { Side } from '@/lib/public/matches/catalog'

// [id, first_name, last_name, nickname] — strzelcy goli obu drużyn (także samobójczych).
export type MatchSummaryPersonTuple = [string, string | null, string | null, string | null]
// [minuta, doliczona (0 = brak), strona drużyny, której gol się liczy (1 gospodarz, 2 gość), rodzaj (0 gol, 1 z karnego,
//  2 samobójczy), strzelec (numer w `people`, -1 = bez strzelca w danych)].
export type MatchSummaryGoalTuple = [number | null, number, Side, number, number]
// [matchIdx, do przerwy gospodarz, do przerwy gość (null = nie wpisany), gole po kolei].
export type MatchSummaryTuple = [number, number | null, number | null, MatchSummaryGoalTuple[]]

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
}
export type MatchSummary = { htHome: number | null; htAway: number | null; goals: SummaryGoal[] }

const GOAL_KINDS: readonly GoalKind[] = ['goal', 'penalty', 'own']
const decoded = new WeakMap<MatchSummaryDataset, Map<number, MatchSummary>>()

// Podsumowania po numerze meczu z katalogu (dekodowanie raz na obiekt zbioru).
export function decodeMatchSummary(dataset: MatchSummaryDataset): Map<number, MatchSummary> {
  const cached = decoded.get(dataset)
  if (cached) return cached
  const people = dataset.people.map(([id, first_name, last_name, nickname]): SummaryPerson => ({ id, first_name, last_name, nickname }))
  const summaries = new Map<number, MatchSummary>()
  for (const [matchIdx, htHome, htAway, goals] of dataset.matches) {
    summaries.set(matchIdx, {
      htHome,
      htAway,
      goals: goals.map(([minute, extra, side, kind, scorer]): SummaryGoal => ({
        minute,
        extra,
        side,
        kind: GOAL_KINDS[kind] ?? 'goal',
        scorer: scorer >= 0 ? people[scorer] ?? null : null,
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
