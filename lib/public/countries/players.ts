// Rywale → Zawodnicy (2026-12-29, tabela 9 punktów zaakceptowana przez użytkownika: w widokach zawodników wiersz =
// zawodnik przeciw rywalowi — rekord rywala w kolumnie z nazwiskiem miał ex aequo u 36 z 91 rywali (gole) i u 68
// (mecze); na start ▼ Gole; Jedenastka rywala bez klubów; bez kolumny Debiutanci). Liczone w przeglądarce ze zbiorów
// piłkarzy (`players-poland`, `players-rivals` — występy z golami i asystami) i przebiegu meczów (strzelcy rywala).
//
// - Para „zawodnik przeciw rywalowi”: wiersz rywala jak w Ogólne (kraj-następca, `buildCountryRows` — ZSRR w Rosji),
//   mecze, w których zawodnik zagrał (sama ławka — nie). Gole bez serii karnych i bez samobójczych (fakty występu).
//   Polak — przeciw rywalowi, zawodnik rywala — przeciw Polsce (ten sam wiersz rywala). Bilans — Polski (karne = remis).
// - Reprezentacja z dnia meczu (`teams`): ZSRR przy zawodniku, który grał w wierszu Rosji.

import { outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import type { CountryRow } from '@/lib/public/countries/countries'
import type { MatchFlow } from '@/lib/public/matches/results'
import type { SummaryPerson } from '@/lib/public/matches/summary'
import type { PlayerRow, PublicPlayer } from '@/lib/public/players/players'
import { displayName, POLISH_COLLATOR } from '@/lib/public/people'

export type PairTeam = { name: string; fifa: string | null }

export type PlayerPair = {
  // `${id zawodnika}|${wiersz rywala}`.
  key: string
  player: PublicPlayer
  rival: CountryRow
  // Reprezentacje rywala z dni meczów (np. ZSRR, potem Rosja), od najwcześniejszej.
  teams: PairTeam[]
  // Występy zawodnika w tych meczach, chronologicznie.
  rows: PlayerRow[]
  goals: number
  assists: number
  // Bilans Polski w tych meczach (karne = remis).
  wins: number
  draws: number
  losses: number
}

// Drużyna rywala w meczu (nazwa z dnia meczu, kod FIFA).
export function rivalTeamOf(match: PublicMatch): PairTeam {
  const home = match.polandSide !== 1
  return {
    name: match.opponentCountryName ?? (home ? match.homeTeamName : match.awayTeamName),
    fifa: home ? match.homeFifa : match.awayFifa,
  }
}

function compareRows(a: PlayerRow, b: PlayerRow): number {
  return a.match.date.localeCompare(b.match.date) || (a.match.time ?? '').localeCompare(b.match.time ?? '') || a.match.idx - b.match.idx
}

// Pary zawodnik × rywal z wierszy rywali (`rows` — mecze w zakresie filtrów). `polish` — Polacy albo zawodnicy rywali.
export function playerPairs(players: readonly PublicPlayer[], rows: readonly CountryRow[], polish: boolean): PlayerPair[] {
  const rivalOf = new Map<number, CountryRow>()
  for (const row of rows) for (const match of row.matches) rivalOf.set(match.idx, row)
  const pairs = new Map<string, PlayerPair>()
  for (const player of players) {
    for (const row of player.rows) {
      if (!row.played || row.isPolandPlayer !== polish) continue
      const rival = rivalOf.get(row.match.idx)
      if (!rival) continue
      const key = `${player.id}|${rival.key}`
      let pair = pairs.get(key)
      if (!pair) {
        pair = { key, player, rival, teams: [], rows: [], goals: 0, assists: 0, wins: 0, draws: 0, losses: 0 }
        pairs.set(key, pair)
      }
      pair.rows.push(row)
      pair.goals += row.goals
      pair.assists += row.assists
      const outcome = outcomeForSide(row.match, row.match.polandSide)
      if (outcome === 'W') pair.wins += 1
      else if (outcome === 'D') pair.draws += 1
      else if (outcome === 'L') pair.losses += 1
    }
  }
  for (const pair of pairs.values()) {
    pair.rows.sort(compareRows)
    for (const row of pair.rows) {
      const team = rivalTeamOf(row.match)
      if (!pair.teams.some((item) => item.name === team.name)) pair.teams.push(team)
    }
  }
  return [...pairs.values()]
}

// Pary według wiersza rywala (Wszyscy: Polacy przeciw rywalowi, liczby kolumn).
export function pairsByRival(pairs: readonly PlayerPair[]): Map<string, PlayerPair[]> {
  const byRival = new Map<string, PlayerPair[]>()
  for (const pair of pairs) {
    const list = byRival.get(pair.rival.key)
    if (list) list.push(pair)
    else byRival.set(pair.rival.key, [pair])
  }
  return byRival
}

// ---------------------------------------------------------------------------
// Sortowanie par (Polacy, Zawodnicy rywali)
// ---------------------------------------------------------------------------

export type PairSortKey = 'matches' | 'goals' | 'assists' | 'wins' | 'draws' | 'losses'

export function pairValue(pair: PlayerPair, key: PairSortKey): number {
  switch (key) {
    case 'goals': return pair.goals
    case 'assists': return pair.assists
    case 'wins': return pair.wins
    case 'draws': return pair.draws
    case 'losses': return pair.losses
    default: return pair.rows.length
  }
}

// Gole i asysty — przy tej samej liczbie wyżej zawodnik z mniejszą liczbą meczów (tabela 9 punktów), potem więcej
// asyst / goli; Mecze — więcej goli; bilans — więcej meczów, potem więcej goli. Na końcu nazwisko i rywal.
export function comparePairs(key: PairSortKey, dir: 'asc' | 'desc') {
  const factor = dir === 'desc' ? 1 : -1
  return (a: PlayerPair, b: PlayerPair) =>
    factor * (pairValue(b, key) - pairValue(a, key))
    || (key === 'goals' || key === 'assists'
      ? a.rows.length - b.rows.length || (key === 'goals' ? b.assists - a.assists : b.goals - a.goals)
      : key === 'matches' ? b.goals - a.goals : b.rows.length - a.rows.length || b.goals - a.goals)
    || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player))
    || POLISH_COLLATOR.compare(a.rival.name, b.rival.name)
}

// ---------------------------------------------------------------------------
// Strzelcy rywala (Wszyscy) — z przebiegu meczów: gole zawodników rywala, bez samobójczych
// ---------------------------------------------------------------------------

export type ScorerCount = { person: SummaryPerson; goals: number }

export function rivalScorers(matches: readonly PublicMatch[], flows: ReadonlyMap<number, MatchFlow> | null): ScorerCount[] {
  const byId = new Map<string, ScorerCount>()
  for (const match of matches) {
    const flow = flows?.get(match.idx)
    if (!flow) continue
    for (const goal of flow.goals) {
      if (goal.polish || goal.kind === 'own' || !goal.scorer) continue
      const entry = byId.get(goal.scorer.id)
      if (entry) entry.goals += 1
      else byId.set(goal.scorer.id, { person: goal.scorer, goals: 1 })
    }
  }
  return [...byId.values()].sort((a, b) => b.goals - a.goals || POLISH_COLLATOR.compare(displayName(a.person), displayName(b.person)))
}

// ---------------------------------------------------------------------------
// Rekordy listy (ramka): najwięcej meczów / goli w parze; ex aequo — wszystkie pary z tą wartością
// ---------------------------------------------------------------------------

export type PairRecord = { value: number; pairs: PlayerPair[] }

export function bestPairs(pairs: readonly PlayerPair[], valueOf: (pair: PlayerPair) => number): PairRecord | null {
  let best: PairRecord | null = null
  for (const pair of pairs) {
    const value = valueOf(pair)
    if (value <= 0) continue
    if (!best || value > best.value) best = { value, pairs: [pair] }
    else if (value === best.value) best.pairs.push(pair)
  }
  best?.pairs.sort((a, b) => b.rows.length - a.rows.length || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player)))
  return best
}
