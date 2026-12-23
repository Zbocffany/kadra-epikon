// Kluby zawodników (karta Kluby) — zbiór player-clubs (migracja 072, uzupełnienia w 104) połączony z faktami piłkarzy
// (players-poland / players-rivals) po (osoba, numer meczu). Występ, gol i asysta liczą się tak jak na karcie Piłkarze;
// ten zbiór dokłada tylko klub zawodnika w dniu meczu. Nazwa klubu w meczu — dawne nazwy z 071 (clubNameOn).
// Kraj klubu w dniu meczu (polski / zagraniczny) — historia przynależności miasta klubu (104; Pogoń Lwów w 1921 r. to
// klub polski). Zbiór sprzed 104 nie ma tej historii — wtedy obecny kraj miasta.

import { clubNameOn, type ClubNamePeriod } from '@/lib/clubs/clubName'
import { decadeStartForYear } from '@/lib/public/matches/periods'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { PublicPlayer } from '@/lib/public/players/players'
import { displayName, POLISH_COLLATOR } from '@/lib/public/people'

export type PlayerClubsDataset = {
  version: number
  // [id, obecna nazwa, kod FIFA kraju klubu, nazwa kraju klubu, (104:) miasto, województwo (tylko kluby z Polski)]
  clubs: Array<[string, string, string | null, string | null, (string | null)?, (string | null)?]>
  // [clubIdx, dawna nazwa, od (null = od początku), do]
  periods: Array<[number, string, string | null, string]>
  // (104) Kraj miasta klubu w okresach: [clubIdx, kod FIFA, nazwa kraju, od (null = od początku), do (null = do dziś)].
  // Tylko kluby, których miasto ma historię przynależności.
  countries?: Array<[number, string | null, string | null, string | null, string | null]>
  people: string[]
  // [personIdx, matchIdx (katalog), clubIdx]
  facts: Array<[number, number, number]>
}

export type ClubCountry = { fifa: string | null; name: string | null }
type ClubCountryPeriod = ClubCountry & { from: string | null; to: string | null }

export type PublicClub = {
  idx: number
  id: string
  name: string
  // Obecny kraj miasta klubu (flaga, „Wg krajów”, mapa świata).
  fifa: string | null
  countryName: string | null
  cityName: string | null
  voivodeship: string | null
  periods: ClubNamePeriod[]
  countryPeriods: ClubCountryPeriod[]
  // Obecna i dawne nazwy (wyszukiwanie: „CWKS” znajduje Legię).
  searchNames: string[]
}

export type PlayerClubs = {
  clubs: PublicClub[]
  clubOf: (personId: string, matchIdx: number) => PublicClub | null
}

const decoded = new WeakMap<PlayerClubsDataset, PlayerClubs>()

export function decodePlayerClubs(dataset: PlayerClubsDataset): PlayerClubs {
  const cached = decoded.get(dataset)
  if (cached) return cached

  const clubs: PublicClub[] = dataset.clubs.map(([id, name, fifa, countryName, cityName, voivodeship], idx) => ({
    idx,
    id,
    name,
    fifa: fifa ?? null,
    countryName: countryName ?? null,
    cityName: cityName ?? null,
    voivodeship: voivodeship ?? null,
    periods: [],
    countryPeriods: [],
    searchNames: [name],
  }))
  for (const [clubIdx, name, from, to] of dataset.periods) {
    const club = clubs[clubIdx]
    if (!club) continue
    club.periods.push({ name, valid_from: from, valid_to: to })
    if (!club.searchNames.includes(name)) club.searchNames.push(name)
  }
  for (const [clubIdx, fifa, name, from, to] of dataset.countries ?? []) {
    clubs[clubIdx]?.countryPeriods.push({ fifa: fifa ?? null, name: name ?? null, from: from ?? null, to: to ?? null })
  }

  const byKey = new Map<string, number>()
  for (const [personIdx, matchIdx, clubIdx] of dataset.facts) {
    const personId = dataset.people[personIdx]
    if (personId) byKey.set(`${personId}|${matchIdx}`, clubIdx)
  }

  const result: PlayerClubs = {
    clubs,
    clubOf: (personId, matchIdx) => {
      const clubIdx = byKey.get(`${personId}|${matchIdx}`)
      return clubIdx === undefined ? null : clubs[clubIdx] ?? null
    },
  }
  decoded.set(dataset, result)
  return result
}

// Kraj klubu w dniu meczu: okres przynależności miasta klubu (obie daty włącznie), poza okresami — obecny kraj.
export function clubCountryOn(club: PublicClub, date: string): ClubCountry {
  const day = date.slice(0, 10)
  const period = club.countryPeriods.find((candidate) => (!candidate.from || candidate.from <= day) && (!candidate.to || day <= candidate.to))
  return period ? { fifa: period.fifa, name: period.name } : { fifa: club.fifa, name: club.countryName }
}

const POLAND_FIFA = 'POL'

// Klub polski (miasto klubu w Polsce w dniu meczu) albo zagraniczny; klub bez kraju („Brak klubu”) — żaden.
export type ClubLocation = 'polish' | 'foreign'

export function clubLocationOn(club: PublicClub, date: string): ClubLocation | null {
  return locationOf(clubCountryOn(club, date))
}

function locationOf(country: ClubCountry): ClubLocation | null {
  if (!country.fifa && !country.name) return null
  return country.fifa === POLAND_FIFA ? 'polish' : 'foreign'
}

// Kraj z dnia meczu inny niż obecny (Pogoń Lwów 1921 — Polska, dziś Ukraina) — z latami tych meczów.
export type ClubOtherCountry = { name: string; fromYear: number; toYear: number }

export type ClubStats = {
  // Różni zawodnicy z co najmniej jednym występem.
  players: number
  // Mecze, w których zagrał co najmniej jeden zawodnik klubu.
  matches: number
  appearances: number
  goals: number
  assists: number
}

export type ClubPlayerEntry = {
  player: PublicPlayer
  appearances: number
  goals: number
  assists: number
  // Pierwszy i ostatni mecz zawodnika jako gracza tego klubu (wg filtrów).
  first: PublicMatch
  last: PublicMatch
}

export type ClubRow = {
  key: string
  club: PublicClub
  // Dawne nazwy, pod którymi klub występuje w meczach na liście (np. „CWKS Warszawa”), od najstarszego meczu.
  formerNames: string[]
  // Te same nazwy z latami pierwszego i ostatniego meczu pod nimi (dymek przy dopisku „1 dawna nazwa”).
  formerNameYears: Array<{ name: string; fromYear: number; toYear: number }>
  players: ClubPlayerEntry[]
  playerIds: Set<string>
  matchIdxs: Set<number>
  stats: ClubStats
  // Pierwszy i ostatni mecz z zawodnikiem klubu (wg filtrów) — okres przy nazwie.
  first: PublicMatch
  last: PublicMatch
  // Występy, gdy klub był polski / zagraniczny (kraj klubu w dniu meczu).
  polishAppearances: number
  foreignAppearances: number
  // Kraje z dni meczów inne niż obecny kraj klubu (dymki: flaga i „Wg krajów” są według dzisiejszych granic).
  otherCountries: ClubOtherCountry[]
}

function earlier(a: PublicMatch, b: PublicMatch): boolean {
  return a.date < b.date || (a.date === b.date && a.idx < b.idx)
}

type ClubAcc = {
  club: PublicClub
  names: Map<string, { fromYear: number; toYear: number }>
  byPlayer: Map<string, ClubPlayerEntry>
  matchIdxs: Set<number>
  appearances: number
  goals: number
  assists: number
  polish: number
  foreign: number
  first: PublicMatch
  last: PublicMatch
  otherCountries: Map<string, { fromYear: number; toYear: number }>
}

function addYear(map: Map<string, { fromYear: number; toYear: number }>, name: string, year: number) {
  const years = map.get(name)
  if (years) {
    years.fromYear = Math.min(years.fromYear, year)
    years.toYear = Math.max(years.toYear, year)
  } else {
    map.set(name, { fromYear: year, toYear: year })
  }
}

// Występy zawodników w klubach — w koszykach (`bucketOf`: cała lista, rok, dekada), tylko mecze dozwolone przez filtry
// i rozegrane występy. `location` — tylko występy w klubach polskich albo zagranicznych (kraj klubu w dniu meczu).
function collectClubs(
  players: readonly PublicPlayer[],
  playerClubs: PlayerClubs,
  allowed: Uint8Array,
  location: ClubLocation | null,
  bucketOf: (match: PublicMatch) => number,
): Map<number, Map<number, ClubAcc>> {
  const buckets = new Map<number, Map<number, ClubAcc>>()
  for (const player of players) {
    for (const row of player.rows) {
      if (!row.played || allowed[row.match.idx] !== 1) continue
      const club = playerClubs.clubOf(player.id, row.match.idx)
      if (!club) continue
      const country = clubCountryOn(club, row.match.date)
      const where = locationOf(country)
      if (location && where !== location) continue
      const bucketKey = bucketOf(row.match)
      let byClub = buckets.get(bucketKey)
      if (!byClub) {
        byClub = new Map()
        buckets.set(bucketKey, byClub)
      }
      let acc = byClub.get(club.idx)
      if (!acc) {
        acc = { club, names: new Map(), byPlayer: new Map(), matchIdxs: new Set(), appearances: 0, goals: 0, assists: 0, polish: 0, foreign: 0, first: row.match, last: row.match, otherCountries: new Map() }
        byClub.set(club.idx, acc)
      }
      acc.appearances += 1
      acc.goals += row.goals
      acc.assists += row.assists
      if (where === 'polish') acc.polish += 1
      else if (where === 'foreign') acc.foreign += 1
      if (country.name && country.name !== club.countryName) addYear(acc.otherCountries, country.name, row.match.year)
      acc.matchIdxs.add(row.match.idx)
      if (earlier(row.match, acc.first)) acc.first = row.match
      if (earlier(acc.last, row.match)) acc.last = row.match
      const entry = acc.byPlayer.get(player.id)
      if (entry) {
        entry.appearances += 1
        entry.goals += row.goals
        entry.assists += row.assists
        if (earlier(row.match, entry.first)) entry.first = row.match
        if (earlier(entry.last, row.match)) entry.last = row.match
      } else {
        acc.byPlayer.set(player.id, { player, appearances: 1, goals: row.goals, assists: row.assists, first: row.match, last: row.match })
      }
      const nameThen = clubNameOn(club.name, club.periods, row.match.date)
      if (nameThen !== club.name) addYear(acc.names, nameThen, row.match.year)
    }
  }
  return buckets
}

function toRow(acc: ClubAcc, keyPrefix: string): ClubRow {
  const entries = [...acc.byPlayer.values()].sort((a, b) =>
    b.appearances - a.appearances || b.goals - a.goals || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player))
  )
  const names = [...acc.names.entries()].sort((a, b) => a[1].fromYear - b[1].fromYear)
  return {
    key: `${keyPrefix}${acc.club.id}`,
    club: acc.club,
    formerNames: names.map(([name]) => name),
    formerNameYears: names.map(([name, years]) => ({ name, ...years })),
    players: entries,
    playerIds: new Set(acc.byPlayer.keys()),
    matchIdxs: acc.matchIdxs,
    stats: { players: acc.byPlayer.size, matches: acc.matchIdxs.size, appearances: acc.appearances, goals: acc.goals, assists: acc.assists },
    first: acc.first,
    last: acc.last,
    polishAppearances: acc.polish,
    foreignAppearances: acc.foreign,
    otherCountries: [...acc.otherCountries.entries()].sort((a, b) => a[1].fromYear - b[1].fromYear).map(([name, years]) => ({ name, ...years })),
  }
}

// Wiersze klubów z występów zawodników (tylko mecze dozwolone przez filtry, tylko rozegrane występy).
export function buildClubRows(players: readonly PublicPlayer[], playerClubs: PlayerClubs, allowed: Uint8Array, location: ClubLocation | null = null): ClubRow[] {
  const byClub = collectClubs(players, playerClubs, allowed, location, () => 0).get(0)
  return byClub ? [...byClub.values()].map((acc) => toRow(acc, '')) : []
}

// Sumy kilku wierszy (kraj, rok, dekada): zawodnicy i mecze bez powtórzeń.
export function sumClubStats(rows: readonly ClubRow[]): ClubStats {
  const playerIds = new Set<string>()
  const matchIdxs = new Set<number>()
  let appearances = 0
  let goals = 0
  let assists = 0
  for (const row of rows) {
    for (const id of row.playerIds) playerIds.add(id)
    for (const idx of row.matchIdxs) matchIdxs.add(idx)
    appearances += row.stats.appearances
    goals += row.stats.goals
    assists += row.stats.assists
  }
  return { players: playerIds.size, matches: matchIdxs.size, appearances, goals, assists }
}

function firstAndLast(rows: readonly ClubRow[]): { first: PublicMatch; last: PublicMatch } {
  let first = rows[0].first
  let last = rows[0].last
  for (const row of rows) {
    if (earlier(row.first, first)) first = row.first
    if (earlier(last, row.last)) last = row.last
  }
  return { first, last }
}

export type ClubCountryGroup = {
  key: string
  name: string
  fifa: string | null
  rows: ClubRow[]
  stats: ClubStats
  first: PublicMatch
  last: PublicMatch
  // Kluby, które w dniu meczu były w innym kraju niż dziś (Ukraina: Pogoń Lwów — Polska, 1921).
  otherCountryClubs: Array<{ club: string } & ClubOtherCountry>
}

// Widok „Wg krajów”: kluby pogrupowane po kraju klubu (obecny kraj miasta klubu).
export function groupClubsByCountry(rows: readonly ClubRow[]): ClubCountryGroup[] {
  const byCountry = new Map<string, { name: string; fifa: string | null; rows: ClubRow[] }>()
  for (const row of rows) {
    const key = row.club.fifa ?? row.club.countryName ?? 'none'
    let group = byCountry.get(key)
    if (!group) {
      group = { name: row.club.countryName ?? 'Kraj nieznany', fifa: row.club.fifa, rows: [] }
      byCountry.set(key, group)
    }
    group.rows.push(row)
  }
  return [...byCountry.entries()].map(([key, group]) => ({
    key,
    ...group,
    stats: sumClubStats(group.rows),
    ...firstAndLast(group.rows),
    otherCountryClubs: group.rows
      .flatMap((row) => row.otherCountries.map((other) => ({ club: row.club.name, ...other })))
      .sort((a, b) => a.fromYear - b.fromYear || POLISH_COLLATOR.compare(a.club, b.club)),
  }))
}

export type ClubPeriodUnit = 'year' | 'decade'

export type ClubPeriodGroup = {
  key: string
  unit: ClubPeriodUnit
  // Rok albo pierwszy rok dekady (1921–1930 → 1921, jak w widokach Wg dekad innych kart).
  start: number
  label: string
  rows: ClubRow[]
  stats: ClubStats
  // Występy w klubach polskich / zagranicznych (kraj klubu w dniu meczu); „Brak klubu” — w żadnej.
  polishAppearances: number
  foreignAppearances: number
  // Kluby, które w tym okresie były zagraniczne (choć raz).
  foreignClubs: number
}

export function clubPeriodLabel(unit: ClubPeriodUnit, start: number): string {
  return unit === 'decade' ? `${start}–${start + 9}` : String(start)
}

// Widoki „Wg lat” / „Wg dekad”: w każdym okresie kluby z występami z tego okresu (liczby klubu — tylko z tego okresu).
export function groupClubsByPeriod(
  players: readonly PublicPlayer[],
  playerClubs: PlayerClubs,
  allowed: Uint8Array,
  unit: ClubPeriodUnit,
  location: ClubLocation | null = null,
): ClubPeriodGroup[] {
  const bucketOf = unit === 'decade' ? (match: PublicMatch) => decadeStartForYear(match.year) : (match: PublicMatch) => match.year
  const groups: ClubPeriodGroup[] = []
  for (const [start, byClub] of collectClubs(players, playerClubs, allowed, location, bucketOf)) {
    groups.push(periodGroupOf(unit, start, [...byClub.values()].map((acc) => toRow(acc, `${start}:`))))
  }
  return groups.sort((a, b) => b.start - a.start)
}

function periodGroupOf(unit: ClubPeriodUnit, start: number, rows: ClubRow[]): ClubPeriodGroup {
  let polish = 0
  let foreign = 0
  let foreignClubs = 0
  for (const row of rows) {
    polish += row.polishAppearances
    foreign += row.foreignAppearances
    if (row.foreignAppearances > 0) foreignClubs += 1
  }
  return {
    key: `${unit}:${start}`,
    unit,
    start,
    label: clubPeriodLabel(unit, start),
    rows,
    stats: sumClubStats(rows),
    polishAppearances: polish,
    foreignAppearances: foreign,
    foreignClubs,
  }
}

// Rok / dekada zawężone do części klubów (wyszukiwarka, „>1”) — liczby okresu z tych klubów; bez klubów — null.
export function narrowClubPeriodGroup(group: ClubPeriodGroup, keep: (row: ClubRow) => boolean): ClubPeriodGroup | null {
  const rows = group.rows.filter(keep)
  if (rows.length === 0) return null
  return rows.length === group.rows.length ? group : periodGroupOf(group.unit, group.start, rows)
}

// Udział występów w klubach zagranicznych (0–1); bez występów w klubach z krajem — null.
export function foreignShare(polish: number, foreign: number): number | null {
  const total = polish + foreign
  return total > 0 ? foreign / total : null
}

// Lata wszystkich występów w klubie (bez filtrów) — kolor dekady klubu („Oznacz dekady kolorem”: dekada, w której
// zawodnicy klubu rozegrali najwięcej meczów, jak u osób).
export function clubAppearanceYears(players: readonly PublicPlayer[], playerClubs: PlayerClubs): Map<string, number[]> {
  const years = new Map<string, number[]>()
  for (const player of players) {
    for (const row of player.rows) {
      if (!row.played) continue
      const club = playerClubs.clubOf(player.id, row.match.idx)
      if (!club) continue
      const list = years.get(club.id)
      if (list) list.push(row.match.year)
      else years.set(club.id, [row.match.year])
    }
  }
  return years
}
