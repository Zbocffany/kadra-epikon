// Rywale → Bramki (2026-12-29, tabela 9 punktów zaakceptowana przez użytkownika): bramki Polski z każdym rywalem —
// zdobyte i stracone (także na mecz), czyste konta i mecze bez gola, najwyższe wyniki (wynik od strony Polski) oraz
// rzuty karne w meczu, dogrywki i serie karnych. Mecze jak w Ogólne (isCountryStatsMatch: rozegrane, bez walkowerów,
// poprzednicy u następców); gole bez serii karnych, samobójczy — dla drużyny, której go zaliczono. Rodzaje goli i karne
// z przebiegów meczów (results.ts, zbiór „podsumowanie meczu”) — te same reguły co Mecze → Gole (goals.ts).

import { goalsOfSide, otherSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { goalKinds, penaltiesOf, recordValue, type GoalKindCount } from '@/lib/public/matches/goals'
import type { MatchFlow } from '@/lib/public/matches/results'
import type { MissKind, SummaryPerson } from '@/lib/public/matches/summary'

// Gole meczu od strony Polski; null — mecz bez wyniku w danych.
export function polandScore(match: PublicMatch): [number, number] | null {
  if (!match.finalScore) return null
  return [goalsOfSide(match, match.polandSide), goalsOfSide(match, otherSide(match.polandSide))]
}

// ---------------------------------------------------------------------------
// Bramki: zdobyte, stracone, czyste konta, mecze bez gola
// ---------------------------------------------------------------------------

export type RivalGoalStats = {
  matches: number
  // Mecze z wynikiem w danych — podstawa średnich i odsetków.
  scoredMatches: number
  scored: number
  conceded: number
  // Mecze bez straconego gola / bez gola Polski.
  cleanSheets: number
  blanks: number
}

export function rivalGoalStats(matches: readonly PublicMatch[]): RivalGoalStats {
  const stats: RivalGoalStats = { matches: 0, scoredMatches: 0, scored: 0, conceded: 0, cleanSheets: 0, blanks: 0 }
  for (const match of matches) {
    stats.matches += 1
    const score = polandScore(match)
    if (!score) continue
    stats.scoredMatches += 1
    stats.scored += score[0]
    stats.conceded += score[1]
    if (score[1] === 0) stats.cleanSheets += 1
    if (score[0] === 0) stats.blanks += 1
  }
  return stats
}

// Średnia na mecz albo odsetek meczów; null — brak meczów z wynikiem.
export function perMatch(value: number, stats: RivalGoalStats): number | null {
  return stats.scoredMatches > 0 ? value / stats.scoredMatches : null
}

// Rodzaje goli obu drużyn w meczach (z gry, z karnego, samobójcze przeciwnika); mecze bez przebiegu — pominięte.
export function rivalGoalKinds(matches: readonly PublicMatch[], flows: ReadonlyMap<number, MatchFlow>): { poland: GoalKindCount; rival: GoalKindCount } {
  const list: MatchFlow[] = []
  for (const match of matches) {
    const flow = flows.get(match.idx)
    if (flow) list.push(flow)
  }
  return goalKinds(list)
}

// ---------------------------------------------------------------------------
// Najwyższe wyniki
// ---------------------------------------------------------------------------

// Najwyższe zwycięstwo i porażka — największa różnica (przy tej samej — więcej goli zwycięzcy), najwięcej goli
// w meczu — suma; reguły z Mecze → Gole → Rekordy (recordValue). Ex aequo — mecze z tą samą wartością (ten sam wynik,
// przy sumie — ta sama liczba goli); `matches` od najnowszego, pokazywany jest pierwszy.
export type ResultRecordKey = 'win' | 'loss' | 'total'
export type ResultRecord = { value: number; score: [number, number]; matches: PublicMatch[] }
export type ResultRecords = Record<ResultRecordKey, ResultRecord | null>
export const RESULT_RECORD_KEYS: readonly ResultRecordKey[] = ['win', 'loss', 'total']

export function resultRecords(matches: readonly PublicMatch[]): ResultRecords {
  const records: ResultRecords = { win: null, loss: null, total: null }
  // Od najnowszego — przy ex aequo pierwszy na liście jest najnowszy mecz.
  const newestFirst = [...matches].reverse()
  for (const key of RESULT_RECORD_KEYS) {
    for (const match of newestFirst) {
      const score = polandScore(match)
      if (!score) continue
      const record = recordValue(key, { scored: score[0], conceded: score[1], flow: null })
      if (!record) continue
      const best = records[key]
      if (!best || record.value > best.value) records[key] = { value: record.value, score, matches: [match] }
      else if (record.value === best.value) best.matches.push(match)
    }
  }
  return records
}

// Kolejność meczów w rozwinięciu „Najwyższe wyniki”: od najwyższego zwycięstwa do najwyższej porażki — różnica malejąco;
// przy tej samej: zwycięstwa i remisy — więcej goli Polski wyżej, porażki — więcej straconych niżej; potem od najnowszego.
export function compareByResult(a: PublicMatch, b: PublicMatch): number {
  const sa = polandScore(a)
  const sb = polandScore(b)
  if (!sa || !sb) return sa ? -1 : sb ? 1 : 0
  const margin = sb[0] - sb[1] - (sa[0] - sa[1])
  if (margin !== 0) return margin
  const goals = sa[0] - sa[1] < 0 ? sa[1] - sb[1] : sb[0] - sa[0]
  return goals || b.date.localeCompare(a.date) || b.idx - a.idx
}

// ---------------------------------------------------------------------------
// Rzuty karne w meczu, dogrywki, serie karnych
// ---------------------------------------------------------------------------

export type PenaltySide = { scored: number; taken: number; saved: number; missed: number }
export type RivalPenaltyStats = {
  poland: PenaltySide
  rival: PenaltySide
  // Mecze z dogrywką (także złoty gol) i serie karnych od strony Polski.
  extraTime: number
  shootoutsWon: number
  shootoutsLost: number
  // Mecze z rzutem karnym, dogrywką albo serią karnych — chronologicznie.
  matches: PublicMatch[]
}

const emptySide = (): PenaltySide => ({ scored: 0, taken: 0, saved: 0, missed: 0 })

export function hasExtraTime(match: PublicMatch): boolean {
  return match.resultType === 'EXTRA_TIME' || match.resultType === 'EXTRA_TIME_AND_PENALTIES' || match.resultType === 'GOLDEN_GOAL'
}

export function hasShootout(match: PublicMatch): boolean {
  return match.resultType === 'PENALTIES' || match.resultType === 'EXTRA_TIME_AND_PENALTIES'
}

// Seria karnych od strony Polski: 'W' / 'L'; null — bez serii albo bez wyniku serii w danych.
export function shootoutOutcome(match: PublicMatch): 'W' | 'L' | null {
  if (!hasShootout(match) || match.homeShootoutGoals === null || match.awayShootoutGoals === null) return null
  const own = match.polandSide === 1 ? match.homeShootoutGoals : match.awayShootoutGoals
  const other = match.polandSide === 1 ? match.awayShootoutGoals : match.homeShootoutGoals
  return own > other ? 'W' : own < other ? 'L' : null
}

export function rivalPenaltyStats(matches: readonly PublicMatch[], flows: ReadonlyMap<number, MatchFlow>): RivalPenaltyStats {
  const stats: RivalPenaltyStats = { poland: emptySide(), rival: emptySide(), extraTime: 0, shootoutsWon: 0, shootoutsLost: 0, matches: [] }
  for (const match of matches) {
    const flow = flows.get(match.idx)
    let penalties = 0
    if (flow) {
      const counts = penaltiesOf(flow)
      for (const [side, count] of [[stats.poland, counts.poland], [stats.rival, counts.rival]] as const) {
        side.scored += count.scored
        side.taken += count.taken
      }
      for (const miss of flow.misses) {
        const side = miss.polish ? stats.poland : stats.rival
        if (miss.kind === 'saved') side.saved += 1
        else side.missed += 1
      }
      penalties = counts.poland.taken + counts.rival.taken
    }
    const extra = hasExtraTime(match)
    const shootout = shootoutOutcome(match)
    if (extra) stats.extraTime += 1
    if (shootout === 'W') stats.shootoutsWon += 1
    else if (shootout === 'L') stats.shootoutsLost += 1
    if (penalties > 0 || extra || hasShootout(match)) stats.matches.push(match)
  }
  return stats
}

// Rzut karny w meczu (rozwinięcie widoku Karne): wykonawca, minuta, wykorzystany albo nie (obroniony — z bramkarzem,
// jeśli wpisany). Po kolei: minuta, doliczona, kolejność zdarzeń; bez minuty — na końcu.
export type PenaltyEvent = {
  key: string
  polish: boolean
  scored: boolean
  minute: number | null
  extra: number
  taker: SummaryPerson | null
  miss: MissKind | null
  keeper: SummaryPerson | null
  order: number
}

export function penaltyEvents(flow: MatchFlow): PenaltyEvent[] {
  const events: PenaltyEvent[] = []
  flow.goals.forEach((goal, index) => {
    if (goal.kind !== 'penalty') return
    events.push({ key: `g${index}`, polish: goal.polish, scored: true, minute: goal.minute, extra: goal.extra, taker: goal.scorer, miss: null, keeper: null, order: goal.order })
  })
  flow.misses.forEach((miss, index) => {
    events.push({ key: `m${index}`, polish: miss.polish, scored: false, minute: miss.minute, extra: miss.extra, taker: miss.taker, miss: miss.kind, keeper: miss.keeper, order: miss.order })
  })
  const minuteKey = (event: { minute: number | null; extra: number }) => (event.minute === null ? Number.POSITIVE_INFINITY : event.minute * 100 + event.extra)
  return events.sort((a, b) => minuteKey(a) - minuteKey(b) || a.order - b.order)
}
