// Kluby → Wiek (2026-12-27, tabela 9 punktów zaakceptowana przez użytkownika): wiek zawodników przy występach w kadrze
// według klubu z dnia meczu. Polska i Rywale.
// - Wiek w dniu meczu, liczony z występów (każdy występ się liczy; średnia — z sum dni). Występ bez daty urodzenia
//   liczy się do Występów, nie do wieku.
// - Podział: Polska — klub polski / zagraniczny (kraj miasta klubu w dniu meczu); Rywale — klub z kraju reprezentacji
//   zawodnika / spoza kraju (jak „Spoza kraju” w Składzie). „Brak klubu” — w żadnej części.
// - `location` (przełączniki Polskie / Zagraniczne; Rywale — tylko Polskie): tylko występy w klubach polskich /
//   zagranicznych.

import { clubNameOn } from '@/lib/clubs/clubName'
import { UNKNOWN_CLUB_ID } from '@/lib/constants/pseudoClub'
import { decadeStartForYear } from '@/lib/public/matches/periods'
import { teamFifaOfSide, teamNameOfSide, type PublicMatch } from '@/lib/public/matches/catalog'
import type { PublicPlayer } from '@/lib/public/players/players'
import { ageOn, displayName, POLISH_COLLATOR } from '@/lib/public/people'
import {
  clubCountryOn,
  clubPeriodLabel,
  NO_CLUB_GROUP,
  type ClubCountry,
  type ClubLocation,
  type ClubOtherCountry,
  type ClubPeriodUnit,
  type PlayerClubs,
  type PublicClub,
} from '@/lib/public/clubs/clubs'

export type AgeMode = 'poland' | 'rivals'

// Najmłodszy / najstarszy występ.
export type AgeExtreme = { player: PublicPlayer; match: PublicMatch; ageDays: number; club: PublicClub }

export type AgeSum = { sum: number; n: number }

export type AgeStats = {
  appearances: number
  // Występy ze znanym wiekiem i suma wieku w dniach.
  aged: number
  ageSum: number
  // Część a / b podziału (Polska: kluby polskie / zagraniczne; Rywale: własny kraj / spoza kraju) — tylko znany wiek.
  a: AgeSum
  b: AgeSum
  youngest: AgeExtreme | null
  oldest: AgeExtreme | null
}

const emptyStats = (): AgeStats => ({ appearances: 0, aged: 0, ageSum: 0, a: { sum: 0, n: 0 }, b: { sum: 0, n: 0 }, youngest: null, oldest: null })

export function averageAge(stats: AgeStats): number | null {
  return stats.aged > 0 ? stats.ageSum / stats.aged : null
}

export function partAverage(part: AgeSum): number | null {
  return part.n > 0 ? part.sum / part.n : null
}

// Różnica b − a (Polska: zagraniczne − polskie; Rywale: spoza kraju − własny kraj); bez jednej z części — null.
export function ageGap(stats: AgeStats): number | null {
  const a = partAverage(stats.a)
  const b = partAverage(stats.b)
  return a === null || b === null ? null : b - a
}

// Zawodnik klubu: występy z klubem (w zakresie), pierwszy i ostatni z nich z wiekiem; reprezentacja (Rywale — flaga).
export type ClubAgeEntry = {
  player: PublicPlayer
  appearances: number
  first: PublicMatch
  last: PublicMatch
  firstAge: number | null
  lastAge: number | null
  team: { name: string; fifa: string | null } | null
}

export type ClubAgeRow = {
  key: string
  club: PublicClub
  stats: AgeStats
  playerIds: Set<string>
  // Zawodnicy od najmłodszego przy pierwszym występie z klubem (bez daty urodzenia — na końcu).
  players: ClubAgeEntry[]
  first: PublicMatch
  last: PublicMatch
  formerNameYears: Array<{ name: string; fromYear: number; toYear: number }>
  otherCountries: ClubOtherCountry[]
}

function earlier(a: PublicMatch, b: PublicMatch): boolean {
  return a.date < b.date || (a.date === b.date && a.idx < b.idx)
}

function locationOf(country: ClubCountry): ClubLocation | null {
  if (!country.fifa && !country.name) return null
  return country.fifa === 'POL' ? 'polish' : 'foreign'
}

const sameCountry = (a: ClubCountry, fifa: string | null, name: string | null) =>
  (a.fifa && fifa ? a.fifa === fifa : a.name !== null && a.name === name)

function addExtreme(stats: AgeStats, extreme: AgeExtreme) {
  if (!stats.youngest || extreme.ageDays < stats.youngest.ageDays || (extreme.ageDays === stats.youngest.ageDays && earlier(extreme.match, stats.youngest.match))) stats.youngest = extreme
  if (!stats.oldest || extreme.ageDays > stats.oldest.ageDays || (extreme.ageDays === stats.oldest.ageDays && earlier(extreme.match, stats.oldest.match))) stats.oldest = extreme
}

function addYear(map: Map<string, { fromYear: number; toYear: number }>, key: string, year: number) {
  const known = map.get(key)
  if (!known) map.set(key, { fromYear: year, toYear: year })
  else {
    known.fromYear = Math.min(known.fromYear, year)
    known.toYear = Math.max(known.toYear, year)
  }
}

const byFromYear = (entries: Map<string, { fromYear: number; toYear: number }>) =>
  [...entries.entries()].sort((a, b) => a[1].fromYear - b[1].fromYear).map(([name, years]) => ({ name, ...years }))

type RowAcc = {
  club: PublicClub
  stats: AgeStats
  byPlayer: Map<string, ClubAgeEntry>
  first: PublicMatch
  last: PublicMatch
  names: Map<string, { fromYear: number; toYear: number }>
  countries: Map<string, { fromYear: number; toYear: number }>
}

// Występy w klubach w koszykach (`bucketOf`: cała lista, rok, dekada) — mecze w zakresie filtrów, rozegrane występy.
function collect(
  players: readonly PublicPlayer[],
  playerClubs: PlayerClubs,
  allowed: Uint8Array,
  mode: AgeMode,
  location: ClubLocation | null,
  bucketOf: (match: PublicMatch) => number,
): Map<number, Map<number, RowAcc>> {
  const buckets = new Map<number, Map<number, RowAcc>>()
  for (const player of players) {
    for (const row of player.rows) {
      if (!row.played || allowed[row.match.idx] !== 1) continue
      const club = playerClubs.clubOf(player.id, row.match.idx)
      if (!club) continue
      const noClub = club.id === UNKNOWN_CLUB_ID
      const country = noClub ? { fifa: null, name: null } : clubCountryOn(club, row.match.date)
      const where = locationOf(country)
      if (location && where !== location) continue
      const known = Boolean(country.fifa || country.name)
      // Część podziału: Polska — polski / zagraniczny; Rywale — kraj reprezentacji zawodnika / spoza kraju.
      const part: 'a' | 'b' | null = !known
        ? null
        : mode === 'poland'
          ? (where === 'polish' ? 'a' : 'b')
          : sameCountry(country, row.match.opponentCountryFifa, row.match.opponentCountryName) ? 'a' : 'b'
      const bucketKey = bucketOf(row.match)
      let byClub = buckets.get(bucketKey)
      if (!byClub) {
        byClub = new Map()
        buckets.set(bucketKey, byClub)
      }
      let acc = byClub.get(club.idx)
      if (!acc) {
        acc = { club, stats: emptyStats(), byPlayer: new Map(), first: row.match, last: row.match, names: new Map(), countries: new Map() }
        byClub.set(club.idx, acc)
      }
      const ageDays = ageOn(player.birth_date, row.match.date)?.totalDays ?? null
      const stats = acc.stats
      stats.appearances += 1
      if (ageDays !== null) {
        stats.aged += 1
        stats.ageSum += ageDays
        if (part) {
          stats[part].sum += ageDays
          stats[part].n += 1
        }
        addExtreme(stats, { player, match: row.match, ageDays, club })
      }
      if (earlier(row.match, acc.first)) acc.first = row.match
      if (earlier(acc.last, row.match)) acc.last = row.match
      if (!noClub) {
        const nameThen = clubNameOn(club.name, club.periods, row.match.date)
        if (nameThen !== club.name) addYear(acc.names, nameThen, row.match.year)
        if (country.name && country.name !== club.countryName) addYear(acc.countries, country.name, row.match.year)
      }
      const entry = acc.byPlayer.get(player.id)
      if (!entry) {
        const teamName = mode === 'rivals' ? teamNameOfSide(row.match, row.side) : null
        acc.byPlayer.set(player.id, {
          player,
          appearances: 1,
          first: row.match,
          last: row.match,
          firstAge: ageDays,
          lastAge: ageDays,
          team: teamName ? { name: teamName, fifa: teamFifaOfSide(row.match, row.side) } : null,
        })
      } else {
        entry.appearances += 1
        if (earlier(row.match, entry.first)) {
          entry.first = row.match
          entry.firstAge = ageDays
        }
        if (earlier(entry.last, row.match)) {
          entry.last = row.match
          entry.lastAge = ageDays
        }
      }
    }
  }
  return buckets
}

// Najmłodszy przy pierwszym występie wyżej; bez daty urodzenia — na końcu, alfabetycznie.
function youngerFirst(a: ClubAgeEntry, b: ClubAgeEntry): number {
  if (a.firstAge === null || b.firstAge === null) {
    if (a.firstAge !== b.firstAge) return a.firstAge === null ? 1 : -1
  } else if (a.firstAge !== b.firstAge) return a.firstAge - b.firstAge
  return POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player))
}

function toRow(acc: RowAcc, keyPrefix: string): ClubAgeRow {
  return {
    key: `${keyPrefix}${acc.club.id}`,
    club: acc.club,
    stats: acc.stats,
    playerIds: new Set(acc.byPlayer.keys()),
    players: [...acc.byPlayer.values()].sort(youngerFirst),
    first: acc.first,
    last: acc.last,
    formerNameYears: byFromYear(acc.names),
    otherCountries: byFromYear(acc.countries),
  }
}

// Wiersze klubów (kolejność — według sortowania widoku; tu: od największej liczby występów).
export function buildAgeRows(
  players: readonly PublicPlayer[],
  playerClubs: PlayerClubs,
  allowed: Uint8Array,
  mode: AgeMode,
  location: ClubLocation | null = null,
): ClubAgeRow[] {
  const byClub = collect(players, playerClubs, allowed, mode, location, () => 0).get(0)
  return byClub ? sortByAppearances([...byClub.values()].map((acc) => toRow(acc, ''))) : []
}

function sortByAppearances(rows: ClubAgeRow[]): ClubAgeRow[] {
  return rows.sort((a, b) => b.stats.appearances - a.stats.appearances || POLISH_COLLATOR.compare(a.club.name, b.club.name))
}

// Sumy kilku wierszy (kraj, rok, dekada): zawodnicy bez powtórzeń, skrajne — z całej grupy.
export function sumAgeStats(rows: readonly ClubAgeRow[]): { stats: AgeStats; players: number } {
  const stats = emptyStats()
  const ids = new Set<string>()
  for (const row of rows) {
    const s = row.stats
    stats.appearances += s.appearances
    stats.aged += s.aged
    stats.ageSum += s.ageSum
    stats.a.sum += s.a.sum
    stats.a.n += s.a.n
    stats.b.sum += s.b.sum
    stats.b.n += s.b.n
    if (s.youngest) addExtreme(stats, s.youngest)
    if (s.oldest) addExtreme(stats, s.oldest)
    for (const id of row.playerIds) ids.add(id)
  }
  return { stats, players: ids.size }
}

function firstAndLast(rows: readonly ClubAgeRow[]): { first: PublicMatch; last: PublicMatch } {
  let first = rows[0].first
  let last = rows[0].last
  for (const row of rows) {
    if (earlier(row.first, first)) first = row.first
    if (earlier(last, row.last)) last = row.last
  }
  return { first, last }
}

export type AgeGroup = {
  key: string
  label: string
  rows: ClubAgeRow[]
  stats: AgeStats
  players: number
  first: PublicMatch
  last: PublicMatch
}

export type AgeCountryGroup = AgeGroup & {
  fifa: string | null
  // Kluby, które w dniu meczu były w innym kraju niż dziś (Pogoń Lwów — Polska, 1921).
  otherCountryClubs: Array<{ club: string } & ClubOtherCountry>
}

function groupOf(key: string, label: string, rows: ClubAgeRow[]): AgeGroup {
  const { stats, players } = sumAgeStats(rows)
  return { key, label, rows, stats, players, ...firstAndLast(rows) }
}

// Wg krajów: kluby po obecnym kraju miasta klubu (jak w Ogólnych); „Brak klubu” — grupa „Bez klubu”.
export function groupAgesByCountry(rows: readonly ClubAgeRow[]): AgeCountryGroup[] {
  const byCountry = new Map<string, { name: string; fifa: string | null; rows: ClubAgeRow[] }>()
  for (const row of rows) {
    const noClub = row.club.id === UNKNOWN_CLUB_ID
    const key = noClub ? NO_CLUB_GROUP : row.club.fifa ?? row.club.countryName ?? 'none'
    let group = byCountry.get(key)
    if (!group) {
      group = { name: noClub ? 'Bez klubu' : row.club.countryName ?? 'Kraj nieznany', fifa: noClub ? null : row.club.fifa, rows: [] }
      byCountry.set(key, group)
    }
    group.rows.push(row)
  }
  return [...byCountry.entries()].map(([key, group]) => ({
    ...groupOf(key, group.name, group.rows),
    fifa: group.fifa,
    otherCountryClubs: group.rows
      .flatMap((row) => row.otherCountries.map((other) => ({ club: row.club.name, ...other })))
      .sort((a, b) => a.fromYear - b.fromYear || POLISH_COLLATOR.compare(a.club, b.club)),
  }))
}

export type AgePeriodGroup = AgeGroup & { unit: ClubPeriodUnit; start: number }

// Wg lat / Wg dekad: kluby z występami z okresu (liczby klubu — tylko z tego okresu); od najnowszego okresu.
export function groupAgesByPeriod(
  players: readonly PublicPlayer[],
  playerClubs: PlayerClubs,
  allowed: Uint8Array,
  mode: AgeMode,
  location: ClubLocation | null,
  unit: ClubPeriodUnit,
): AgePeriodGroup[] {
  const buckets = collect(players, playerClubs, allowed, mode, location, (match) => (unit === 'decade' ? decadeStartForYear(match.year) : match.year))
  return [...buckets.entries()]
    .map(([start, byClub]) => agePeriodOf(unit, start, sortByAppearances([...byClub.values()].map((acc) => toRow(acc, `${start}:`)))))
    .sort((a, b) => b.start - a.start)
}

function agePeriodOf(unit: ClubPeriodUnit, start: number, rows: ClubAgeRow[]): AgePeriodGroup {
  return { ...groupOf(`${unit}:${start}`, clubPeriodLabel(unit, start), rows), unit, start }
}

// Okres zawężony do części klubów (szukaj, „>1”) — liczby okresu z tych klubów; bez klubów — null.
export function narrowAgePeriod(group: AgePeriodGroup, keep: (row: ClubAgeRow) => boolean): AgePeriodGroup | null {
  const rows = group.rows.filter(keep)
  if (rows.length === 0) return null
  return rows.length === group.rows.length ? group : agePeriodOf(group.unit, group.start, rows)
}
