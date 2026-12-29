// Kluby → Zawodnicy (2026-12-27, tabela 9 punktów zaakceptowana przez użytkownika): ścieżka klubowa reprezentanta Polski
// w kadrze. Tylko Polska. Wiersz = reprezentant; kluby — z dni meczów kadry (nie cała kariera klubowa): klub, jego nazwa
// i kraj (polski / zagraniczny) z dnia meczu.
// - Filtry wybierają mecze (z MŚ — kluby z meczów na mistrzostwach świata); Polskie / Zagraniczne — liczą się tylko mecze
//   jako gracz klubu polskiego / zagranicznego.
// - Etap (spell) = kolejne mecze (po filtrach) jako gracz tego samego klubu; powrót do klubu to osobny etap (Saganowski:
//   Legia → … → Legia). Zmiany = przejścia między etapami. Mecz bez klubu w danych („Brak klubu”) liczy się do meczów
//   i goli, ale nie do klubów i nie przerywa etapu; przy Polskie / Zagraniczne — nie liczy się wcale.
// - Dekada debiutu (Wg dekad) — z całej kariery w kadrze, bez filtrów.
// - Droga zawodnika (wykres Wg dekad, 2026-12-29 po uwagach testerów — „Polskie i zagraniczne” było niejasne): kolejność
//   krajów klubów w meczach kadry (`pathKind`) — tylko polskie · wyjechali za granicę · wrócili z zagranicy · tylko
//   zagraniczne.

import { clubNameOn } from '@/lib/clubs/clubName'
import { UNKNOWN_CLUB_ID } from '@/lib/constants/pseudoClub'
import { decadeStartForYear } from '@/lib/public/matches/periods'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { PlayerRow, PublicPlayer } from '@/lib/public/players/players'
import { displayName, POLISH_COLLATOR } from '@/lib/public/people'
import { normalizeText } from '@/lib/public/format'
import {
  clubCountryOn,
  clubPeriodLabel,
  type ClubCountry,
  type ClubLocation,
  type PlayerClubs,
  type PublicClub,
} from '@/lib/public/clubs/clubs'

export type PathSpell = {
  club: PublicClub
  // Nazwy klubu w meczach etapu po kolei (zwykle jedna); kraj klubu w pierwszym meczu etapu.
  names: string[]
  countryThen: ClubCountry
  location: ClubLocation | null
  from: PublicMatch
  to: PublicMatch
  matches: number
  goals: number
}

export type PlayerPath = {
  player: PublicPlayer
  spells: PathSpell[]
  clubs: number
  countries: number
  changes: number
  // Mecze i gole w zakresie (także bez klubu w danych); mecze jako gracz klubu polskiego / zagranicznego.
  matches: number
  goals: number
  polish: number
  foreign: number
  first: PublicMatch
  last: PublicMatch
  // Rok debiutu w kadrze i lata wszystkich meczów (cała kariera, bez filtrów) — Wg dekad i kolor dekady.
  debutYear: number
  careerYears: number[]
}

function earlier(a: PublicMatch, b: PublicMatch): boolean {
  return a.date < b.date || (a.date === b.date && a.idx < b.idx)
}

function locationOf(country: ClubCountry): ClubLocation | null {
  if (!country.fifa && !country.name) return null
  return country.fifa === 'POL' ? 'polish' : 'foreign'
}

function playedRows(player: PublicPlayer): PlayerRow[] {
  return player.rows
    .filter((row) => row.played && row.isPolandPlayer)
    .sort((a, b) => (earlier(a.match, b.match) ? -1 : earlier(b.match, a.match) ? 1 : 0))
}

function isRepresentative(player: PublicPlayer): boolean {
  return player.roles.includes('PLAYER') && player.has_represented_poland
}

// Ścieżki reprezentantów z meczami w zakresie filtrów (`allowed`) i — przy `location` — tylko meczami jako gracz klubu
// polskiego / zagranicznego. Zawodnik bez żadnego klubu w zakresie — pominięty.
export function buildPlayerPaths(
  players: readonly PublicPlayer[],
  playerClubs: PlayerClubs,
  allowed: Uint8Array,
  location: ClubLocation | null = null
): PlayerPath[] {
  const result: PlayerPath[] = []
  for (const player of players) {
    if (!isRepresentative(player)) continue
    const career = playedRows(player)
    if (career.length === 0) continue
    const spells: PathSpell[] = []
    const countries = new Set<string>()
    let matches = 0
    let goals = 0
    let polish = 0
    let foreign = 0
    let first: PublicMatch | null = null
    let last: PublicMatch | null = null
    for (const row of career) {
      if (allowed[row.match.idx] !== 1) continue
      const club = playerClubs.clubOf(player.id, row.match.idx)
      const known = club && club.id !== UNKNOWN_CLUB_ID ? club : null
      const country = known ? clubCountryOn(known, row.match.date) : null
      const rowLocation = country ? locationOf(country) : null
      if (location && rowLocation !== location) continue
      matches += 1
      goals += row.goals
      first ??= row.match
      last = row.match
      if (!known || !country) continue
      if (rowLocation === 'polish') polish += 1
      else if (rowLocation === 'foreign') foreign += 1
      const countryKey = country.fifa ?? country.name
      if (countryKey) countries.add(countryKey)
      const name = clubNameOn(known.name, known.periods, row.match.date)
      const current = spells[spells.length - 1]
      if (current && current.club.idx === known.idx) {
        current.to = row.match
        current.matches += 1
        current.goals += row.goals
        if (!current.names.includes(name)) current.names.push(name)
      } else {
        spells.push({ club: known, names: [name], countryThen: country, location: rowLocation, from: row.match, to: row.match, matches: 1, goals: row.goals })
      }
    }
    if (spells.length === 0 || !first || !last) continue
    result.push({
      player,
      spells,
      clubs: new Set(spells.map((spell) => spell.club.idx)).size,
      countries: countries.size,
      changes: spells.length - 1,
      matches,
      goals,
      polish,
      foreign,
      first,
      last,
      debutYear: career[0].match.year,
      careerYears: career.map((row) => row.match.year),
    })
  }
  return result
}

// Udział meczów jako gracz klubu zagranicznego (0–1); bez meczów z krajem klubu — null.
export function pathForeignShare(path: { polish: number; foreign: number }): number | null {
  const total = path.polish + path.foreign
  return total > 0 ? path.foreign / total : null
}

// Szukaj: nazwisko (pełne imię i nazwisko, pseudonim) albo klub ścieżki, także dawna nazwa (`query` znormalizowane).
export function pathMatchesQuery(path: PlayerPath, query: string): boolean {
  if (!query) return true
  if (normalizeText(displayName(path.player)).includes(query)) return true
  return path.spells.some((spell) => spell.club.searchNames.some((name) => normalizeText(name).includes(query)))
}

// Więcej klubów wyżej; równe — więcej meczów, potem alfabetycznie.
export function moreClubsFirst(a: PlayerPath, b: PlayerPath): number {
  return b.clubs - a.clubs || b.matches - a.matches || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player))
}

// --- Grupy ---

export type PathStats = {
  players: number
  // Sumy (średnie w grupie — z sum).
  clubs: number
  countries: number
  changes: number
  matches: number
  goals: number
  polish: number
  foreign: number
  // Zawodnicy z klubem zagranicznym; zawodnicy według drogi (`PathKind`).
  withForeign: number
} & Record<PathKind, number>

export const EMPTY_PATH_STATS: PathStats = {
  players: 0, clubs: 0, countries: 0, changes: 0, matches: 0, goals: 0, polish: 0, foreign: 0, withForeign: 0,
  onlyPolish: 0, wentAbroad: 0, cameBack: 0, onlyForeign: 0,
}

// Droga zawodnika w kadrze — kolejność krajów klubów z meczów kadry (kraj klubu w dniu meczu; mecze w zakresie filtrów):
// - onlyPolish — wszystkie mecze jako gracz klubu polskiego;
// - wentAbroad — najpierw klub polski, potem zagraniczny, bez powrotu do klubu polskiego;
// - cameBack — po meczach jako gracz klubu zagranicznego znowu jako gracz klubu polskiego (także debiut już z zagranicy
//   i ponowny wyjazd po powrocie);
// - onlyForeign — wszystkie mecze jako gracz klubu zagranicznego.
// Bez żadnego meczu z krajem klubu — null.
export type PathKind = 'onlyPolish' | 'wentAbroad' | 'cameBack' | 'onlyForeign'
export const PATH_KINDS: readonly PathKind[] = ['onlyPolish', 'wentAbroad', 'cameBack', 'onlyForeign']

export function pathKind(path: { spells: readonly { location: ClubLocation | null }[] }): PathKind | null {
  let polish = false
  let foreign = false
  for (const spell of path.spells) {
    if (spell.location === 'foreign') foreign = true
    else if (spell.location === 'polish') {
      if (foreign) return 'cameBack'
      polish = true
    }
  }
  if (foreign) return polish ? 'wentAbroad' : 'onlyForeign'
  return polish ? 'onlyPolish' : null
}

export function sumPathStats(paths: readonly PlayerPath[]): PathStats {
  const stats = { ...EMPTY_PATH_STATS }
  for (const path of paths) {
    stats.players += 1
    stats.clubs += path.clubs
    stats.countries += path.countries
    stats.changes += path.changes
    stats.matches += path.matches
    stats.goals += path.goals
    stats.polish += path.polish
    stats.foreign += path.foreign
    if (path.foreign > 0) stats.withForeign += 1
    const kind = pathKind(path)
    if (kind) stats[kind] += 1
  }
  return stats
}

export type PathGroup = {
  key: string
  // Liczba klubów albo początek dekady debiutu.
  start: number
  label: string
  paths: PlayerPath[]
  stats: PathStats
}

export function clubCountLabel(clubs: number): string {
  if (clubs === 1) return '1 klub'
  const lastDigit = clubs % 10
  const lastTwo = clubs % 100
  return `${clubs} ${lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'kluby' : 'klubów'}`
}

function groupsOf(paths: readonly PlayerPath[], keyOf: (path: PlayerPath) => number, prefix: string, labelOf: (start: number) => string): PathGroup[] {
  const byStart = new Map<number, PlayerPath[]>()
  for (const path of paths) {
    const start = keyOf(path)
    const list = byStart.get(start)
    if (list) list.push(path)
    else byStart.set(start, [path])
  }
  return [...byStart.entries()].map(([start, list]) => ({
    key: `${prefix}:${start}`,
    start,
    label: labelOf(start),
    paths: [...list].sort(moreClubsFirst),
    stats: sumPathStats(list),
  }))
}

// Wg liczby klubów: od 1 klubu w górę.
export function groupPathsByClubCount(paths: readonly PlayerPath[]): PathGroup[] {
  return groupsOf(paths, (path) => path.clubs, 'clubs', clubCountLabel).sort((a, b) => a.start - b.start)
}

// Wg dekad: dekada debiutu w kadrze (z całej kariery), od najnowszej.
export function groupPathsByDecade(paths: readonly PlayerPath[]): PathGroup[] {
  return groupsOf(paths, (path) => decadeStartForYear(path.debutYear), 'decade', (start) => clubPeriodLabel('decade', start)).sort((a, b) => b.start - a.start)
}
