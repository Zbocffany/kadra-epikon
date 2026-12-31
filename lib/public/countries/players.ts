// Rywale → Zawodnicy (2026-12-29, tabela 9 punktów zaakceptowana przez użytkownika: w widokach zawodników wiersz =
// zawodnik przeciw rywalowi — rekord rywala w kolumnie z nazwiskiem miał ex aequo u 36 z 91 rywali (gole) i u 68
// (mecze); na start ▼ Gole; Jedenastka rywala bez klubów; bez kolumny Debiutanci). Liczone w przeglądarce ze zbiorów
// piłkarzy (`players-poland`, `players-rivals` — występy z golami i asystami) i przebiegu meczów (strzelcy rywala).
//
// - Para „zawodnik przeciw rywalowi”: wiersz rywala jak w Ogólne (kraj-następca, `buildCountryRows` — ZSRR w Rosji),
//   mecze, w których zawodnik zagrał (sama ławka — nie). Gole bez serii karnych i bez samobójczych (fakty występu).
//   Polak — przeciw rywalowi, zawodnik rywala — przeciw Polsce (ten sam wiersz rywala). Bilans — Polski (karne = remis).
// - Reprezentacja z dnia meczu (`teams`): ZSRR przy zawodniku, który grał w wierszu Rosji.
// - Od 2026-12-31 także Miasta i stadiony → Zawodnicy: wiersz karty (`row`) to rywal (CountryRow) albo miejsce
//   (VenueRow) — liczenie par, sortowanie i rekordy są wspólne (`PairRow`: klucz, nazwa, mecze).

import { outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import type { CountryRow } from '@/lib/public/countries/countries'
import type { MatchFlow } from '@/lib/public/matches/results'
import type { SummaryPerson } from '@/lib/public/matches/summary'
import type { PlayerRow, PublicPlayer } from '@/lib/public/players/players'
import { displayName, POLISH_COLLATOR } from '@/lib/public/people'

export type PairTeam = { name: string; fifa: string | null }

// Wiersz karty, z którym zawodnik tworzy parę: rywal (Rywale) albo miasto / stadion (Miasta i stadiony).
export type PairRow = { key: string; name: string; matches: readonly PublicMatch[] }

export type PlayerPair<R extends PairRow = CountryRow> = {
  // `${id zawodnika}|${klucz wiersza}`.
  key: string
  player: PublicPlayer
  row: R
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

// Pary zawodnik × wiersz (rywal albo miejsce; `rows` — mecze w zakresie filtrów). `polish` — Polacy albo zawodnicy rywali.
export function playerPairs<R extends PairRow>(players: readonly PublicPlayer[], rows: readonly R[], polish: boolean): PlayerPair<R>[] {
  const rowOf = new Map<number, R>()
  for (const row of rows) for (const match of row.matches) rowOf.set(match.idx, row)
  const pairs = new Map<string, PlayerPair<R>>()
  for (const player of players) {
    for (const row of player.rows) {
      if (!row.played || row.isPolandPlayer !== polish) continue
      const owner = rowOf.get(row.match.idx)
      if (!owner) continue
      const key = `${player.id}|${owner.key}`
      let pair = pairs.get(key)
      if (!pair) {
        pair = { key, player, row: owner, teams: [], rows: [], goals: 0, assists: 0, wins: 0, draws: 0, losses: 0 }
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

// Pary według wiersza (Wszyscy: Polacy przeciw rywalowi / w miejscu, liczby kolumn).
export function pairsByRow<R extends PairRow>(pairs: readonly PlayerPair<R>[]): Map<string, PlayerPair<R>[]> {
  const byRow = new Map<string, PlayerPair<R>[]>()
  for (const pair of pairs) {
    const list = byRow.get(pair.row.key)
    if (list) list.push(pair)
    else byRow.set(pair.row.key, [pair])
  }
  return byRow
}

// ---------------------------------------------------------------------------
// Sortowanie par (Polacy, Zawodnicy rywali)
// ---------------------------------------------------------------------------

export type PairSortKey = 'matches' | 'goals' | 'assists' | 'wins' | 'draws' | 'losses'

export function pairValue(pair: PlayerPair<PairRow>, key: PairSortKey): number {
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
// asyst / goli; Mecze — więcej goli; bilans — więcej meczów, potem więcej goli. Na końcu nazwisko i wiersz.
export function comparePairs(key: PairSortKey, dir: 'asc' | 'desc') {
  const factor = dir === 'desc' ? 1 : -1
  return (a: PlayerPair<PairRow>, b: PlayerPair<PairRow>) =>
    factor * (pairValue(b, key) - pairValue(a, key))
    || (key === 'goals' || key === 'assists'
      ? a.rows.length - b.rows.length || (key === 'goals' ? b.assists - a.assists : b.goals - a.goals)
      : key === 'matches' ? b.goals - a.goals : b.rows.length - a.rows.length || b.goals - a.goals)
    || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player))
    || POLISH_COLLATOR.compare(a.row.name, b.row.name)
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

export type PairRecord<P extends PlayerPair<PairRow> = PlayerPair> = { value: number; pairs: P[] }

export function bestPairs<P extends PlayerPair<PairRow>>(pairs: readonly P[], valueOf: (pair: P) => number): PairRecord<P> | null {
  let best: PairRecord<P> | null = null
  for (const pair of pairs) {
    const value = valueOf(pair)
    if (value <= 0) continue
    if (!best || value > best.value) best = { value, pairs: [pair] }
    else if (value === best.value) best.pairs.push(pair)
  }
  best?.pairs.sort((a, b) => b.rows.length - a.rows.length || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player)))
  return best
}
