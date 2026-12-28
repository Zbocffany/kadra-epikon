// Piłkarze → Ogólne → „Przeciwnicy” (2026-12-28, pomysł i decyzje użytkownika; tylko Polska): z iloma
// przeciwnikami (reprezentacjami) zawodnik zagrał i jaka ich część to przeciwnicy, którym strzelił gola, przeciw którym
// miał gola albo asystę, z którymi wygrał. Przeciwnik — kraj-następca jak na karcie Rywale (`opponentSuccessor*`: ZSRR
// w Rosji, RFN w Niemczech, Czechosłowacja w Czechach); kraje z dnia meczu inne niż następca — w `former`. Liczą się
// mecze, w których zawodnik zagrał (sama ławka — nie); gole z karnych tak, samobójcze nie; seria karnych = remis
// (jak Bilans).

import type { PlayerRow } from '@/lib/public/players/players'

// Belka „Przeciwnicy” (i „Na wykresie”): Z golem · Z golem lub asystą · Pokonani.
export type OpponentMeasure = 'goal' | 'involved' | 'beaten'
export const OPPONENT_MEASURES: readonly OpponentMeasure[] = ['goal', 'involved', 'beaten']

export type OpponentLine = {
  id: string
  name: string
  fifa: string | null
  // Kraje z dnia meczu inne niż następca (np. ZSRR przy Rosji).
  former: string[]
  matches: number
  goals: number
  assists: number
  wins: number
  draws: number
  losses: number
  firstYear: number
  lastYear: number
}

export type OpponentTally = {
  // Od najczęstszego przeciwnika (potem więcej goli, nowszy ostatni mecz, nazwa).
  lines: OpponentLine[]
  opponents: number
  goal: number
  involved: number
  beaten: number
}

const COLLATOR = new Intl.Collator('pl')

// Czy przeciwnik „liczy się” w mierze belki.
export function opponentHit(line: OpponentLine, measure: OpponentMeasure): boolean {
  if (measure === 'goal') return line.goals > 0
  if (measure === 'involved') return line.goals + line.assists > 0
  return line.wins > 0
}

// Liczba w mierze belki: gole · gole i asysty · zwycięstwa.
export function opponentValue(line: OpponentLine, measure: OpponentMeasure): number {
  if (measure === 'goal') return line.goals
  if (measure === 'involved') return line.goals + line.assists
  return line.wins
}

export function opponentTally(rows: readonly PlayerRow[]): OpponentTally {
  const byId = new Map<string, OpponentLine>()
  // Ostatni mecz z przeciwnikiem (data i godzina) — przy równej liczbie meczów i goli wyżej nowszy.
  const lastOf = new Map<string, string>()
  for (const row of rows) {
    if (!row.played) continue
    const { match } = row
    const id = match.opponentSuccessorId
    if (!id) continue
    let line = byId.get(id)
    if (!line) {
      line = {
        id,
        name: match.opponentSuccessorName ?? match.opponentCountryName ?? '–',
        fifa: match.opponentSuccessorFifa ?? match.opponentCountryFifa,
        former: [],
        matches: 0,
        goals: 0,
        assists: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        firstYear: match.year,
        lastYear: match.year,
      }
      byId.set(id, line)
    }
    line.matches += 1
    line.goals += row.goals
    line.assists += row.assists
    if (row.outcome === 'W') line.wins += 1
    else if (row.outcome === 'D') line.draws += 1
    else if (row.outcome === 'L') line.losses += 1
    line.firstYear = Math.min(line.firstYear, match.year)
    line.lastYear = Math.max(line.lastYear, match.year)
    const key = `${match.date}${match.time ?? ''}`
    if (key > (lastOf.get(id) ?? '')) lastOf.set(id, key)
    const ofDay = match.opponentCountryName
    if (ofDay && match.opponentCountryId !== id && !line.former.includes(ofDay)) line.former.push(ofDay)
  }
  const lines = [...byId.values()]
    .sort((a, b) => b.matches - a.matches || b.goals - a.goals || (lastOf.get(b.id) ?? '').localeCompare(lastOf.get(a.id) ?? '') || COLLATOR.compare(a.name, b.name))
  return {
    lines,
    opponents: lines.length,
    goal: lines.filter((line) => opponentHit(line, 'goal')).length,
    involved: lines.filter((line) => opponentHit(line, 'involved')).length,
    beaten: lines.filter((line) => opponentHit(line, 'beaten')).length,
  }
}

export const EMPTY_OPPONENTS: OpponentTally = { lines: [], opponents: 0, goal: 0, involved: 0, beaten: 0 }
