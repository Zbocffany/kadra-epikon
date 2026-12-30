// Jedenastka zestawu meczów (pomysł testerów 2026-12-21): najczęściej grający Polacy ustawieni w formacji, w której
// Polska najczęściej zaczynała mecze z tego zestawu. Zestaw = mecze po filtrach karty (Mecze → Wszystkie), mecze roku,
// dekady, rozgrywek albo trenera. Liczone w przeglądarce ze zbioru piłkarzy (fakty występów z pozycją).
//
// Zasady (decyzje użytkownika 2026-12-21):
// - Formacja: liczba obrońców, pomocników i napastników w wyjściowej jedenastce (baza zna tylko 4 linie, więc 4-2-3-1
//   to 4-5-1); najczęstsza w zestawie, przy remisie — ta z nowszym meczem.
// - Pozycja zawodnika: najczęstsza w jego występach z zestawu, przy remisie — z nowszego występu.
// - Kolejność: występy, minuty, gole, asysty, alfabetycznie. Linie wypełniają się od góry tej kolejności; gdy linii
//   zabraknie chętnych (rzadkie), wchodzą najwyżej stojący, którzy na tej pozycji choć raz zagrali.
// - Rezerwowi: kolejni w tej samej kolejności (domyślnie 5).

import { comparePeopleByName } from '@/lib/public/people'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { PlayerPosition, PlayerRow, PublicPlayer } from '@/lib/public/players/players'

// Które występy zawodnika liczą się do kolejności (Kluby: tylko występy jako gracz danego klubu); formacja — zawsze
// ze wszystkich wyjściowych jedenastek zestawu.
export type ElevenRowFilter = (player: PublicPlayer, row: PlayerRow) => boolean

// Czyja jedenastka: Polski (na start) albo rywala (Rywale → Zawodnicy, 2026-12-29 — zawodnicy rywala z meczów z Polską,
// formacja z wyjściowych jedenastek rywala).
export type ElevenTeam = 'poland' | 'rival'
const ofTeam = (row: PlayerRow, team: ElevenTeam) => row.isPolandPlayer === (team === 'poland')

export const ELEVEN_LINES: readonly PlayerPosition[] = ['GK', 'DEF', 'MID', 'ATT']
export const ELEVEN_BENCH_SIZE = 5

export type ElevenFormation = {
  def: number
  mid: number
  att: number
  // „4-4-2”
  label: string
  // Mecze zestawu, w których Polska zaczęła w tej formacji / mecze z pełną wyjściową jedenastką.
  matches: number
  total: number
}

export type ElevenPlayer = {
  player: PublicPlayer
  // Pozycja na boisku (rezerwowi — ich najczęstsza).
  position: PlayerPosition
  // Miejsce w kolejności zestawu (1 = najwięcej występów).
  rank: number
  apps: number
  starts: number
  minutes: number
  goals: number
  assists: number
  captain: number
  // Występy na każdej pozycji.
  byPosition: Record<PlayerPosition, number>
  // Pierwszy i ostatni występ w zestawie.
  first: PublicMatch
  last: PublicMatch
  // Mecze zestawu, w których zagrał, od najstarszego (kluby z dnia meczu w panelu szczegółów).
  matches: PublicMatch[]
}

export type BestEleven = {
  formation: ElevenFormation | null
  lines: Record<PlayerPosition, ElevenPlayer[]>
  bench: ElevenPlayer[]
  // Mecze zestawu z występami Polaków.
  matches: number
}

const emptyLines = (): Record<PlayerPosition, ElevenPlayer[]> => ({ GK: [], DEF: [], MID: [], ATT: [] })
const emptyCounts = (): Record<PlayerPosition, number> => ({ GK: 0, DEF: 0, MID: 0, ATT: 0 })

const laterMatch = (a: PublicMatch, b: PublicMatch) => (a.date !== b.date ? a.date > b.date : a.idx > b.idx)

export function compareElevenPlayers(a: ElevenPlayer, b: ElevenPlayer): number {
  return b.apps - a.apps
    || b.minutes - a.minutes
    || b.goals - a.goals
    || b.assists - a.assists
    || comparePeopleByName(a.player, b.player)
}

// Najczęstsza formacja wyjściowej jedenastki w zestawie (mecze z 11 wyjściowymi, jednym bramkarzem i znanymi pozycjami).
function formationOf(players: readonly PublicPlayer[], inSet: ReadonlySet<number>, team: ElevenTeam): ElevenFormation | null {
  const starters = new Map<number, { match: PublicMatch, counts: Record<PlayerPosition, number>, unknown: number }>()
  for (const player of players) {
    for (const row of player.rows) {
      if (!ofTeam(row, team) || row.isStarting !== true || !inSet.has(row.match.idx)) continue
      let entry = starters.get(row.match.idx)
      if (!entry) starters.set(row.match.idx, entry = { match: row.match, counts: emptyCounts(), unknown: 0 })
      if (row.position) entry.counts[row.position] += 1
      else entry.unknown += 1
    }
  }
  const byShape = new Map<string, { def: number, mid: number, att: number, matches: number, latest: PublicMatch }>()
  let total = 0
  for (const { match, counts, unknown } of starters.values()) {
    if (unknown > 0 || counts.GK !== 1 || counts.DEF + counts.MID + counts.ATT !== 10) continue
    total += 1
    const label = `${counts.DEF}-${counts.MID}-${counts.ATT}`
    const shape = byShape.get(label)
    if (!shape) byShape.set(label, { def: counts.DEF, mid: counts.MID, att: counts.ATT, matches: 1, latest: match })
    else {
      shape.matches += 1
      if (laterMatch(match, shape.latest)) shape.latest = match
    }
  }
  let best: [string, { def: number, mid: number, att: number, matches: number, latest: PublicMatch }] | null = null
  for (const entry of byShape) {
    if (!best || entry[1].matches > best[1].matches || (entry[1].matches === best[1].matches && laterMatch(entry[1].latest, best[1].latest))) best = entry
  }
  if (!best) return null
  const [label, { def, mid, att, matches }] = best
  return { def, mid, att, label, matches, total }
}

// Występy Polaków (albo zawodników rywala) w zestawie, zawodnik po zawodniku (z pozycją, kolejnością i pierwszym /
// ostatnim meczem).
export function elevenCandidates(players: readonly PublicPlayer[], inSet: ReadonlySet<number>, keepRow?: ElevenRowFilter, team: ElevenTeam = 'poland'): ElevenPlayer[] {
  const candidates: ElevenPlayer[] = []
  for (const player of players) {
    let entry: ElevenPlayer | null = null
    const lastMatchAt: Partial<Record<PlayerPosition, PublicMatch>> = {}
    for (const row of player.rows) {
      if (!ofTeam(row, team) || !row.played || !inSet.has(row.match.idx)) continue
      if (keepRow && !keepRow(player, row)) continue
      if (!entry) {
        entry = {
          player, position: 'MID', rank: 0, apps: 0, starts: 0, minutes: 0, goals: 0, assists: 0, captain: 0,
          byPosition: emptyCounts(), first: row.match, last: row.match, matches: [],
        }
      }
      entry.apps += 1
      if (row.isStarting === true) entry.starts += 1
      entry.minutes += row.minutes
      entry.goals += row.goals
      entry.assists += row.assists
      if (row.isCaptain) entry.captain += 1
      entry.matches.push(row.match)
      if (laterMatch(entry.first, row.match)) entry.first = row.match
      if (laterMatch(row.match, entry.last)) entry.last = row.match
      if (row.position) {
        entry.byPosition[row.position] += 1
        const known = lastMatchAt[row.position]
        if (!known || laterMatch(row.match, known)) lastMatchAt[row.position] = row.match
      }
    }
    if (!entry) continue
    entry.matches.sort((a, b) => (laterMatch(a, b) ? 1 : -1))
    let position: PlayerPosition | null = null
    for (const line of ELEVEN_LINES) {
      const count = entry.byPosition[line]
      if (count === 0) continue
      if (!position || count > entry.byPosition[position]
        || (count === entry.byPosition[position] && laterMatch(lastMatchAt[line]!, lastMatchAt[position]!))) position = line
    }
    // Bez żadnej znanej pozycji — tylko wśród rezerwowych (na boisku nie ma dla niego miejsca).
    entry.position = position ?? 'MID'
    if (!position) entry.byPosition = emptyCounts()
    candidates.push(entry)
  }
  candidates.sort(compareElevenPlayers)
  candidates.forEach((candidate, index) => { candidate.rank = index + 1 })
  return candidates
}

export function buildBestEleven(players: readonly PublicPlayer[], inSet: ReadonlySet<number>, benchSize = ELEVEN_BENCH_SIZE, keepRow?: ElevenRowFilter, team: ElevenTeam = 'poland'): BestEleven {
  const formation = formationOf(players, inSet, team)
  const candidates = elevenCandidates(players, inSet, keepRow, team)
  const matches = new Set(candidates.flatMap((candidate) => candidate.matches.map((match) => match.idx))).size
  const lines = emptyLines()
  if (!formation) return { formation, lines, bench: candidates.slice(0, benchSize), matches }

  const slots: Record<PlayerPosition, number> = { GK: 1, DEF: formation.def, MID: formation.mid, ATT: formation.att }
  const placed = new Set<ElevenPlayer>()
  for (const candidate of candidates) {
    const knownPosition = candidate.byPosition[candidate.position] > 0
    if (knownPosition && lines[candidate.position].length < slots[candidate.position]) {
      lines[candidate.position].push(candidate)
      placed.add(candidate)
    }
  }
  // Wolne miejsca w linii: najwyżej stojący z tych, którzy na tej pozycji zagrali choć raz.
  for (const line of ELEVEN_LINES) {
    for (const candidate of candidates) {
      if (lines[line].length >= slots[line]) break
      if (placed.has(candidate) || candidate.byPosition[line] === 0) continue
      lines[line].push({ ...candidate, position: line })
      placed.add(candidate)
    }
    lines[line].sort(compareElevenPlayers)
  }
  const bench = candidates.filter((candidate) => !placed.has(candidate)).slice(0, benchSize)
  return { formation, lines, bench, matches }
}
