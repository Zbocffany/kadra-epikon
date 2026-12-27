// Kluby zawodników (karta Kluby) — zbiór player-clubs (migracja 072, uzupełnienia w 104) połączony z faktami piłkarzy
// (players-poland / players-rivals) po (osoba, numer meczu). Występ, gol i asysta liczą się tak jak na karcie Piłkarze;
// ten zbiór dokłada tylko klub zawodnika w dniu meczu. Nazwa klubu w meczu — dawne nazwy z 071 (clubNameOn).
// Kraj klubu w dniu meczu (polski / zagraniczny) — historia przynależności miasta klubu (104; Pogoń Lwów w 1921 r. to
// klub polski). Zbiór sprzed 104 nie ma tej historii — wtedy obecny kraj miasta. Konfederacje krajów klubów (105) —
// widok „Wg konfederacji” (dzisiejsza konfederacja dzisiejszego kraju klubu; w dymku — inna w dniu meczu).

import { clubNameOn, type ClubNamePeriod } from '@/lib/clubs/clubName'
import { UNKNOWN_CLUB_ID } from '@/lib/constants/pseudoClub'
import { FEDERATION_OPTIONS } from '@/lib/public/filters/matchFilters'
import { decadeStartForYear } from '@/lib/public/matches/periods'
import { teamFifaOfSide, teamNameOfSide, type PublicMatch, type Side } from '@/lib/public/matches/catalog'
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
  // (105) Konfederacje krajów klubów (obecnych i z okresów miast): [kod FIFA, nazwa kraju, obecna konfederacja (skrót
  // albo null), [[konfederacja w okresie (null = poza konfederacjami), od (null = od początku), do]]].
  federations?: Array<[string | null, string | null, string | null, Array<[string | null, string | null, string]>]>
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
  // Dzisiejsza konfederacja dzisiejszego kraju klubu (skrót, np. UEFA); null — poza konfederacjami albo brak danych.
  federation: string | null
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
  // Konfederacja kraju w danym dniu (okres z 070, inaczej obecna); kraj bez wpisu — null.
  federationOn: (country: ClubCountry, date: string) => string | null
}

type FederationEntry = { current: string | null; periods: Array<{ federation: string | null; from: string | null; to: string }> }

const decoded = new WeakMap<PlayerClubsDataset, PlayerClubs>()

export function decodePlayerClubs(dataset: PlayerClubsDataset): PlayerClubs {
  const cached = decoded.get(dataset)
  if (cached) return cached

  const federations = new Map<string, FederationEntry>()
  for (const [fifa, countryName, current, periods] of dataset.federations ?? []) {
    const entry: FederationEntry = { current: current ?? null, periods: (periods ?? []).map(([federation, from, to]) => ({ federation: federation ?? null, from: from ?? null, to })) }
    if (fifa) federations.set(`fifa:${fifa}`, entry)
    if (countryName) federations.set(`name:${countryName}`, entry)
  }
  const federationEntry = (country: ClubCountry) =>
    (country.fifa ? federations.get(`fifa:${country.fifa}`) : undefined) ?? (country.name ? federations.get(`name:${country.name}`) : undefined) ?? null

  const clubs: PublicClub[] = dataset.clubs.map(([id, name, fifa, countryName, cityName, voivodeship], idx) => ({
    idx,
    id,
    name,
    fifa: fifa ?? null,
    countryName: countryName ?? null,
    federation: federationEntry({ fifa: fifa ?? null, name: countryName ?? null })?.current ?? null,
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
    federationOn: (country, date) => {
      const entry = federationEntry(country)
      if (!entry) return null
      const day = date.slice(0, 10)
      const period = entry.periods.find((candidate) => (!candidate.from || candidate.from <= day) && day <= candidate.to)
      return period ? period.federation : entry.current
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
  // Reprezentacje, w których grał jako gracz tego klubu (wg filtrów), od najwcześniejszej (`first` — pierwszy mecz w niej) — flagi przy rywalach.
  teams: Array<{ name: string; fifa: string | null; first: PublicMatch }>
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
  // Konfederacje z dni meczów inne niż dzisiejsza (dymek widoku „Wg konfederacji”; null — poza konfederacjami).
  otherFederations: Array<{ federation: string | null; fromYear: number; toYear: number }>
}

// Drużyna zawodnika w meczu (strona z kadry meczu) — do listy reprezentacji wpisu, od najwcześniejszego meczu w każdej.
function addTeam(teams: ClubPlayerEntry['teams'], match: PublicMatch, side: Side) {
  const name = teamNameOfSide(match, side)
  if (!name) return
  const known = teams.find((team) => team.name === name)
  if (!known) teams.push({ name, fifa: teamFifaOfSide(match, side), first: match })
  else if (earlier(match, known.first)) known.first = match
  else return
  if (teams.length > 1) teams.sort((a, b) => (earlier(a.first, b.first) ? -1 : earlier(b.first, a.first) ? 1 : 0))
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
  otherFederations: Map<string, { fromYear: number; toYear: number }>
}

// Klucz konfederacji w mapach (null — poza konfederacjami).
const NO_FEDERATION = 'none'
// Grupa pseudoklubu „Brak klubu” (zawodnik bez klubu) w widokach Wg krajów i Wg konfederacji (decyzja użytkownika
// 2026-12-27: „Bez klubu” zamiast „Kraj nieznany” / „Bez konfederacji”).
export const NO_CLUB_GROUP = 'noclub'
const NO_CLUB_LABEL = 'Bez klubu'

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
        acc = { club, names: new Map(), byPlayer: new Map(), matchIdxs: new Set(), appearances: 0, goals: 0, assists: 0, polish: 0, foreign: 0, first: row.match, last: row.match, otherCountries: new Map(), otherFederations: new Map() }
        byClub.set(club.idx, acc)
      }
      acc.appearances += 1
      acc.goals += row.goals
      acc.assists += row.assists
      if (where === 'polish') acc.polish += 1
      else if (where === 'foreign') acc.foreign += 1
      if (country.name && country.name !== club.countryName) addYear(acc.otherCountries, country.name, row.match.year)
      if (country.fifa || country.name) {
        const federationThen = playerClubs.federationOn(country, row.match.date)
        if (federationThen !== club.federation) addYear(acc.otherFederations, federationThen ?? NO_FEDERATION, row.match.year)
      }
      acc.matchIdxs.add(row.match.idx)
      if (earlier(row.match, acc.first)) acc.first = row.match
      if (earlier(acc.last, row.match)) acc.last = row.match
      const entry = acc.byPlayer.get(player.id)
      if (entry) {
        entry.appearances += 1
        entry.goals += row.goals
        entry.assists += row.assists
        addTeam(entry.teams, row.match, row.side)
        if (earlier(row.match, entry.first)) entry.first = row.match
        if (earlier(entry.last, row.match)) entry.last = row.match
      } else {
        const teams: ClubPlayerEntry['teams'] = []
        addTeam(teams, row.match, row.side)
        acc.byPlayer.set(player.id, { player, appearances: 1, goals: row.goals, assists: row.assists, first: row.match, last: row.match, teams })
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
    otherFederations: [...acc.otherFederations.entries()]
      .sort((a, b) => a[1].fromYear - b[1].fromYear)
      .map(([key, years]) => ({ federation: key === NO_FEDERATION ? null : key, ...years })),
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
    const noClub = row.club.id === UNKNOWN_CLUB_ID
    const key = noClub ? NO_CLUB_GROUP : row.club.fifa ?? row.club.countryName ?? 'none'
    let group = byCountry.get(key)
    if (!group) {
      group = { name: noClub ? NO_CLUB_LABEL : row.club.countryName ?? 'Kraj nieznany', fifa: noClub ? null : row.club.fifa, rows: [] }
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

export type ClubFederationGroup = {
  // Skrót konfederacji albo 'none' (kraj poza konfederacjami / bez danych).
  key: string
  label: string
  // Kontynent konfederacji („Europa”), jak w widoku Wg konfederacji karty Rywale.
  region: string
  rows: ClubRow[]
  stats: ClubStats
  first: PublicMatch
  last: PublicMatch
  // Kluby, których kraj w dniu meczu był w innej konfederacji (null — poza konfederacjami).
  otherFederationClubs: Array<{ club: string; federation: string | null; fromYear: number; toYear: number }>
}

// Widok „Wg konfederacji” (decyzja użytkownika 2026-12-27): kluby pogrupowane po dzisiejszej konfederacji dzisiejszego
// kraju klubu — jeden klub = jeden wiersz, jak „Wg krajów”; inna konfederacja z dnia meczu — w dymku grupy.
export function groupClubsByFederation(rows: readonly ClubRow[]): ClubFederationGroup[] {
  const byFederation = new Map<string, ClubRow[]>()
  for (const row of rows) {
    const key = row.club.id === UNKNOWN_CLUB_ID ? NO_CLUB_GROUP : row.club.federation ?? NO_FEDERATION
    const list = byFederation.get(key)
    if (list) list.push(row)
    else byFederation.set(key, [row])
  }
  return [...byFederation.entries()].map(([key, list]) => ({
    key,
    label: key === NO_CLUB_GROUP ? NO_CLUB_LABEL : key === NO_FEDERATION ? 'Bez konfederacji' : key,
    region: FEDERATION_OPTIONS.find((option) => option.key === key)?.region ?? (key === NO_FEDERATION ? 'kraje poza konfederacjami' : ''),
    rows: list,
    stats: sumClubStats(list),
    ...firstAndLast(list),
    otherFederationClubs: list
      .flatMap((row) => row.otherFederations.map((other) => ({ club: row.club.name, ...other })))
      .sort((a, b) => a.fromYear - b.fromYear || POLISH_COLLATOR.compare(a.club, b.club)),
  }))
}

// Mecze, w których zagrał zawodnik klubu, jako udział w meczach zestawu (0–1; zestaw bez meczów — 0).
export function matchShare(matches: number, total: number): number {
  return total > 0 ? matches / total : 0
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

// Wykres „Polskie a zagraniczne” (Polska → Ogólne → Wszystkie; pomysł użytkownika 2026-12-27): występy w klubach
// polskich i zagranicznych (kraj klubu w dniu meczu) — sumy i średnie na występ. `keep` — kluby z listy (wyszukiwarka,
// „>1”); zawodnik grający w obu rodzajach klubów liczy się w obu grupach.
export type ClubLocationTotals = {
  clubs: number
  players: number
  matches: number
  appearances: number
  starts: number
  minutes: number
  goals: number
  assists: number
}

export function clubLocationTotals(
  players: readonly PublicPlayer[],
  playerClubs: PlayerClubs,
  allowed: Uint8Array,
  keep: ReadonlySet<string> | null,
): Record<ClubLocation, ClubLocationTotals> {
  const empty = () => ({ clubs: new Set<string>(), players: new Set<string>(), matches: new Set<number>(), appearances: 0, starts: 0, minutes: 0, goals: 0, assists: 0 })
  const acc = { polish: empty(), foreign: empty() }
  for (const player of players) {
    for (const row of player.rows) {
      if (!row.played || allowed[row.match.idx] !== 1) continue
      const club = playerClubs.clubOf(player.id, row.match.idx)
      if (!club || (keep && !keep.has(club.id))) continue
      const where = clubLocationOn(club, row.match.date)
      if (!where) continue
      const side = acc[where]
      side.clubs.add(club.id)
      side.players.add(player.id)
      side.matches.add(row.match.idx)
      side.appearances += 1
      if (row.isStarting === true) side.starts += 1
      side.minutes += row.minutes
      side.goals += row.goals
      side.assists += row.assists
    }
  }
  const totals = (side: ReturnType<typeof empty>): ClubLocationTotals => ({
    clubs: side.clubs.size,
    players: side.players.size,
    matches: side.matches.size,
    appearances: side.appearances,
    starts: side.starts,
    minutes: side.minutes,
    goals: side.goals,
    assists: side.assists,
  })
  return { polish: totals(acc.polish), foreign: totals(acc.foreign) }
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
