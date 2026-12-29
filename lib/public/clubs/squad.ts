// Kluby → Skład (2026-12-27, tabela 9 punktów zaakceptowana przez użytkownika): z ilu klubów składa się drużyna
// w meczu. Liczymy zawodników, którzy zagrali (na boisku), 1. skład osobno; klub i jego kraj — z dnia meczu, jak
// w Ogólnych (`clubCountryOn`: Pogoń Lwów w 1921 r. to klub polski).
// - Polska: kluby reprezentantów, zawodnicy z klubów polskich i zagranicznych.
// - Rywale: kluby zawodników rywala, zawodnicy z polskich klubów i spoza kraju rywala — kraj klubu w dniu meczu inny
//   niż kraj rywala w dniu meczu (Dynamo Kijów w 1985 r. to dla ZSRR klub własny, Köln w 1981 r. dla RFN też).
// Pseudoklub „Brak klubu” — zawodnik na boisku bez klubu: liczy się do „na boisku”, ale nie do klubów, krajów,
// polskich, zagranicznych ani spoza kraju.
// Ligi (wykres Polska → Wg lat / Wg dekad): występy według kraju klubu w dniu meczu — pięć lig na stałe (kolory nie
// zmieniają się między latami), RFN razem z Niemcami (ta sama Bundesliga), reszta (także ZSRR i NRD) — „inne”
// (decyzja użytkownika 2026-12-27).

import { clubNameOn } from '@/lib/clubs/clubName'
import { UNKNOWN_CLUB_ID } from '@/lib/constants/pseudoClub'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { decadeStartForYear } from '@/lib/public/matches/periods'
import type { PlayerPosition, PlayerRow, PublicPlayer } from '@/lib/public/players/players'
import { displayName, POLISH_COLLATOR } from '@/lib/public/people'
import { clubCountryOn, type ClubCountry, type PlayerClubs, type PublicClub } from './clubs'

// ---------------------------------------------------------------------------
// Ligi
// ---------------------------------------------------------------------------

export type LeagueKey = 'POL' | 'GER' | 'ITA' | 'ENG' | 'FRA' | 'other'

export const LEAGUES: ReadonlyArray<{ key: LeagueKey; label: string; title: string }> = [
  { key: 'POL', label: 'Polska', title: 'Kluby z Polski (w dniu meczu)' },
  { key: 'GER', label: 'Niemcy', title: 'Kluby z Niemiec, przed zjednoczeniem — z RFN (ta sama Bundesliga)' },
  { key: 'ITA', label: 'Włochy', title: 'Kluby z Włoch' },
  { key: 'ENG', label: 'Anglia', title: 'Kluby z Anglii' },
  { key: 'FRA', label: 'Francja', title: 'Kluby z Francji' },
  { key: 'other', label: 'inne', title: 'Kluby z pozostałych krajów (także ZSRR i NRD)' },
]

const LEAGUE_CODES: Readonly<Record<string, LeagueKey>> = { POL: 'POL', GER: 'GER', RFN: 'GER', FRG: 'GER', ITA: 'ITA', ENG: 'ENG', FRA: 'FRA' }
const LEAGUE_NAMES: Readonly<Record<string, LeagueKey>> = { Polska: 'POL', Niemcy: 'GER', RFN: 'GER', Włochy: 'ITA', Anglia: 'ENG', Francja: 'FRA' }

export function leagueOf(country: ClubCountry): LeagueKey {
  return (country.fifa ? LEAGUE_CODES[country.fifa] : undefined) ?? (country.name ? LEAGUE_NAMES[country.name] : undefined) ?? 'other'
}

export type LeagueCounts = Record<LeagueKey, number>

export function emptyLeagues(): LeagueCounts {
  return { POL: 0, GER: 0, ITA: 0, ENG: 0, FRA: 0, other: 0 }
}

// ---------------------------------------------------------------------------
// Mecz
// ---------------------------------------------------------------------------

export type SquadPlayer = { player: PublicPlayer; row: PlayerRow }

// Klub w meczu: nazwa z dnia meczu, jego zawodnicy (najpierw 1. skład od bramkarza, potem wchodzący według minuty),
// polski / zagraniczny (kraj w dniu meczu) i — u rywali — czy z kraju rywala.
export type SquadClub = {
  club: PublicClub
  name: string
  players: SquadPlayer[]
  starters: number
  goals: number
  polish: boolean
  own: boolean
}

// Najwięcej z jednego klubu: wartość i kluby, które ją mają (ex aequo — wszystkie, w kolejności składu).
export type SquadTop = { value: number; clubs: SquadClub[] }

export type SquadMatch = {
  match: PublicMatch
  // Zawodnicy, którzy zagrali (1. skład i wchodzący z ławki).
  onPitch: number
  clubs: number
  starterClubs: number
  countries: number
  // Kraje klubów zawodników 1. składu (kraj klubu w dniu meczu).
  starterCountries: number
  // Zawodnicy 1. składu z trzech klubów, które dały ich najwięcej (trzon składu; razem).
  startTop3: number
  // Zawodnicy z klubów polskich / zagranicznych (kraj klubu w dniu meczu) i — u rywali — spoza kraju rywala.
  polish: number
  foreign: number
  outside: number
  // Zawodnicy bez klubu („Brak klubu”) albo bez wpisanego klubu.
  noClub: number
  noClubPlayers: SquadPlayer[]
  // Kluby: od największej liczby zawodników (potem więcej w 1. składzie, więcej goli, nazwa).
  squad: SquadClub[]
  top: SquadTop
  topStart: SquadTop
  topGoals: SquadTop
  leagues: LeagueCounts
}

const POSITION_ORDER: Record<PlayerPosition, number> = { GK: 0, DEF: 1, MID: 2, ATT: 3 }

// Kolejność zawodników klubu w składzie meczu: 1. skład od bramkarza, potem wchodzący według minuty (też Okrągłe liczby → Kluby).
export function compareSquadPlayers(a: SquadPlayer, b: SquadPlayer): number {
  const startA = a.row.isStarting ? 0 : 1
  const startB = b.row.isStarting ? 0 : 1
  if (startA !== startB) return startA - startB
  if (a.row.isStarting) {
    const posA = a.row.position ? POSITION_ORDER[a.row.position] : 9
    const posB = b.row.position ? POSITION_ORDER[b.row.position] : 9
    if (posA !== posB) return posA - posB
  } else {
    // Wchodzący: według minuty wejścia (bez minuty — na końcu).
    const minA = a.row.subOn ? a.row.subOn.minute * 100 + a.row.subOn.extra : 99999
    const minB = b.row.subOn ? b.row.subOn.minute * 100 + b.row.subOn.extra : 99999
    if (minA !== minB) return minA - minB
  }
  return POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player))
}

function compareSquadClubs(a: SquadClub, b: SquadClub): number {
  return b.players.length - a.players.length || b.starters - a.starters || b.goals - a.goals || POLISH_COLLATOR.compare(a.name, b.name)
}

function topOf(squad: readonly SquadClub[], value: (club: SquadClub) => number): SquadTop {
  let best = 0
  for (const club of squad) best = Math.max(best, value(club))
  return { value: best, clubs: best > 0 ? squad.filter((club) => value(club) === best) : [] }
}

const sameCountry = (a: ClubCountry, fifa: string | null, name: string | null) =>
  (a.fifa && fifa ? a.fifa === fifa : a.name !== null && a.name === name)

// Mecze z liczbami składu: tylko mecze z listy (`matches` — rozegrane, bez walkowerów) dozwolone przez filtry i tylko
// występy rozegrane. Mecz bez żadnego zawodnika w danych albo bez klubu żadnego z nich (nie wiadomo, z jakich klubów
// była drużyna — np. Korea Północna w 1986 r.) — pominięty.
export function buildSquadMatches(
  matches: readonly PublicMatch[],
  players: readonly PublicPlayer[],
  playerClubs: PlayerClubs,
  allowed: Uint8Array,
): SquadMatch[] {
  const wanted = new Set<number>()
  for (const match of matches) if (allowed[match.idx] === 1) wanted.add(match.idx)
  const byMatch = new Map<number, SquadPlayer[]>()
  for (const player of players) {
    for (const row of player.rows) {
      if (!row.played || !wanted.has(row.match.idx)) continue
      const list = byMatch.get(row.match.idx)
      if (list) list.push({ player, row })
      else byMatch.set(row.match.idx, [{ player, row }])
    }
  }

  const result: SquadMatch[] = []
  for (const match of matches) {
    const list = byMatch.get(match.idx)
    if (!list || list.length === 0) continue
    const clubs = new Map<number, SquadClub>()
    const countries = new Set<string>()
    const starterCountries = new Set<string>()
    const leagues = emptyLeagues()
    let polish = 0
    let foreign = 0
    let outside = 0
    const noClubPlayers: SquadPlayer[] = []
    for (const entry of list) {
      const club = playerClubs.clubOf(entry.player.id, match.idx)
      if (!club || club.id === UNKNOWN_CLUB_ID) {
        noClubPlayers.push(entry)
        continue
      }
      const country = clubCountryOn(club, match.date)
      const known = Boolean(country.fifa || country.name)
      const isPolish = country.fifa === 'POL'
      const own = known && sameCountry(country, match.opponentCountryFifa, match.opponentCountryName)
      let squadClub = clubs.get(club.idx)
      if (!squadClub) {
        squadClub = { club, name: clubNameOn(club.name, club.periods, match.date), players: [], starters: 0, goals: 0, polish: isPolish, own }
        clubs.set(club.idx, squadClub)
      }
      squadClub.players.push(entry)
      if (entry.row.isStarting) squadClub.starters += 1
      squadClub.goals += entry.row.goals
      if (known) {
        countries.add(country.fifa ?? `name:${country.name}`)
        if (entry.row.isStarting) starterCountries.add(country.fifa ?? `name:${country.name}`)
        if (isPolish) polish += 1
        else foreign += 1
        if (!own) outside += 1
      }
      leagues[leagueOf(country)] += 1
    }
    const squad = [...clubs.values()]
    if (squad.length === 0) continue
    for (const squadClub of squad) squadClub.players.sort(compareSquadPlayers)
    squad.sort(compareSquadClubs)
    noClubPlayers.sort(compareSquadPlayers)
    result.push({
      match,
      onPitch: list.length,
      clubs: squad.length,
      starterClubs: squad.filter((squadClub) => squadClub.starters > 0).length,
      countries: countries.size,
      starterCountries: starterCountries.size,
      startTop3: squad.map((squadClub) => squadClub.starters).sort((a, b) => b - a).slice(0, 3).reduce((sum, value) => sum + value, 0),
      polish,
      foreign,
      outside,
      noClub: noClubPlayers.length,
      noClubPlayers,
      squad,
      top: topOf(squad, (squadClub) => squadClub.players.length),
      topStart: topOf(squad, (squadClub) => squadClub.starters),
      topGoals: topOf(squad, (squadClub) => squadClub.goals),
      leagues,
    })
  }
  return result
}

// ---------------------------------------------------------------------------
// Lata i dekady
// ---------------------------------------------------------------------------

export type SquadSums = {
  clubs: number
  starterClubs: number
  countries: number
  starterCountries: number
  // Zawodnicy 1. składu z największego klubu i z trzech największych (sumy z meczów).
  topStart: number
  startTop3: number
  polish: number
  foreign: number
  outside: number
}

export type SquadPeriod = {
  key: string
  start: number
  entries: SquadMatch[]
  sums: SquadSums
  // Mecz z najwięcej zawodnikami jednego klubu (przy remisie — najnowszy).
  best: SquadMatch
  leagues: LeagueCounts
}

const dateKey = (match: PublicMatch) => `${match.date}${match.time ?? ''}`

export function newerFirst(a: SquadMatch, b: SquadMatch): number {
  return dateKey(b.match).localeCompare(dateKey(a.match)) || b.match.idx - a.match.idx
}

export function groupSquadByPeriod(entries: readonly SquadMatch[], unit: 'year' | 'decade'): SquadPeriod[] {
  const byStart = new Map<number, SquadMatch[]>()
  for (const entry of entries) {
    const start = unit === 'decade' ? decadeStartForYear(entry.match.year) : entry.match.year
    const list = byStart.get(start)
    if (list) list.push(entry)
    else byStart.set(start, [entry])
  }
  return [...byStart.entries()].map(([start, list]) => {
    const sorted = [...list].sort(newerFirst)
    const sums: SquadSums = { clubs: 0, starterClubs: 0, countries: 0, starterCountries: 0, topStart: 0, startTop3: 0, polish: 0, foreign: 0, outside: 0 }
    const leagues = emptyLeagues()
    let best = sorted[0]
    for (const entry of sorted) {
      sums.clubs += entry.clubs
      sums.starterClubs += entry.starterClubs
      sums.countries += entry.countries
      sums.starterCountries += entry.starterCountries
      sums.topStart += entry.topStart.value
      sums.startTop3 += entry.startTop3
      sums.polish += entry.polish
      sums.foreign += entry.foreign
      sums.outside += entry.outside
      for (const league of LEAGUES) leagues[league.key] += entry.leagues[league.key]
      if (entry.top.value > best.top.value) best = entry
    }
    return { key: `${unit}:${start}`, start, entries: sorted, sums, best, leagues }
  })
}

// ---------------------------------------------------------------------------
// Rekordy (liczone z bieżącej listy, jak w Meczach)
// ---------------------------------------------------------------------------

// `match` — wartość meczu (najwięcej / najmniej); `count` — mecze spełniające warunek (wartość — ich liczba; w kolumnie
// Mecz pierwszy albo ostatni taki mecz).
export type SquadRecordKey =
  | 'topPitch'
  | 'topStart'
  | 'topGoals'
  | 'mostClubs'
  | 'fewestClubs'
  | 'mostCountries'
  | 'mostForeign'
  | 'mostOutside'
  | 'mostPolish'
  | 'xiNoPolish'
  | 'pitchNoPolish'
  | 'noForeign'

export type SquadRecordRule =
  | { kind: 'match'; dir: 'max' | 'min'; value: (entry: SquadMatch) => number }
  | { kind: 'count'; pick: 'first' | 'last'; test: (entry: SquadMatch) => boolean }

const starterPolish = (entry: SquadMatch) => entry.squad.reduce((sum, club) => sum + (club.polish ? club.starters : 0), 0)
const starterCount = (entry: SquadMatch) => entry.squad.reduce((sum, club) => sum + club.starters, 0)

export const SQUAD_RECORD_RULES: Record<SquadRecordKey, SquadRecordRule> = {
  topPitch: { kind: 'match', dir: 'max', value: (entry) => entry.top.value },
  topStart: { kind: 'match', dir: 'max', value: (entry) => entry.topStart.value },
  topGoals: { kind: 'match', dir: 'max', value: (entry) => entry.topGoals.value },
  mostClubs: { kind: 'match', dir: 'max', value: (entry) => entry.clubs },
  fewestClubs: { kind: 'match', dir: 'min', value: (entry) => entry.clubs },
  mostCountries: { kind: 'match', dir: 'max', value: (entry) => entry.countries },
  mostForeign: { kind: 'match', dir: 'max', value: (entry) => entry.foreign },
  mostOutside: { kind: 'match', dir: 'max', value: (entry) => entry.outside },
  mostPolish: { kind: 'match', dir: 'max', value: (entry) => entry.polish },
  // 1. skład bez nikogo z polskiego klubu — tylko pełna, znana jedenastka (zawodnik bez klubu nie liczy się jako polski).
  xiNoPolish: { kind: 'count', pick: 'first', test: (entry) => starterCount(entry) >= 11 && starterPolish(entry) === 0 },
  pitchNoPolish: { kind: 'count', pick: 'first', test: (entry) => entry.polish === 0 && entry.onPitch - entry.noClub > 0 },
  noForeign: { kind: 'count', pick: 'last', test: (entry) => entry.foreign === 0 && entry.onPitch - entry.noClub > 0 },
}

export type SquadRecordResult = {
  // Wartość rekordu (`count` — liczba meczów); null — brak meczów.
  value: number | null
  // Mecz w kolumnie Mecz: najnowszy z rekordem (`count` — pierwszy albo ostatni taki).
  match: SquadMatch | null
  // Inne mecze z tą samą wartością (dymek „+N”).
  ties: SquadMatch[]
  // Rozwinięcie: `match` — 10 meczów najbliżej rekordu (więcej przy ex aequo na 10. miejscu), `count` — wszystkie takie
  // mecze (pierwszy / ostatni na górze).
  list: SquadMatch[]
}

export const RECORD_LIST_SIZE = 10

export function squadRecord(entries: readonly SquadMatch[], rule: SquadRecordRule): SquadRecordResult {
  if (rule.kind === 'count') {
    const hits = entries.filter(rule.test).sort(newerFirst)
    if (rule.pick === 'first') hits.reverse()
    return { value: hits.length, match: hits[0] ?? null, ties: [], list: hits }
  }
  if (entries.length === 0) return { value: null, match: null, ties: [], list: [] }
  const factor = rule.dir === 'max' ? -1 : 1
  const sorted = [...entries].sort((a, b) => factor * (rule.value(a) - rule.value(b)) || newerFirst(a, b))
  const best = rule.value(sorted[0])
  const tied = sorted.filter((entry) => rule.value(entry) === best)
  const cut = sorted[Math.min(RECORD_LIST_SIZE, sorted.length) - 1]
  const cutValue = rule.value(cut)
  const list = sorted.filter((entry, index) => index < RECORD_LIST_SIZE || rule.value(entry) === cutValue)
  return { value: best, match: tied[0], ties: tied.slice(1), list }
}
