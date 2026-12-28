// Kluby → Kartki (2026-12-28, tabela 9 punktów zaakceptowana przez użytkownika): kartki zawodników przy występach
// w kadrze według klubu z dnia meczu. Polska i Rywale.
// - Tylko mecze od 31 maja 1970 r. (`cardsCount`, lib/public/cards.ts — zasada, nie przełącznik).
// - Żółte = wszystkie żółte kartoniki (druga żółta też; jak Piłkarze → Kartki); Czerwone — wszystkie czerwone (Razem),
//   w tym bezpośrednie i za drugą żółtą. Kartki (do „Na występ”) = żółte + bezpośrednie czerwone (konwencja serwisu:
//   druga żółta to jedna kartka, nie dwie).
// - Występy — rozegrane (na boisku); minuty — do „Żółta/min”. Kartka na ławce (Rywale: 3 takie) liczy się do klubu,
//   choć to nie występ (jak w Piłkarzach — decyzja użytkownika 2026-12-28).
// - Podział: Polska — klub polski / zagraniczny (kraj miasta klubu w dniu meczu); Rywale — klub z kraju reprezentacji
//   zawodnika / spoza kraju (jak w Wieku). „Brak klubu” — w żadnej części.
// - `location` (przełączniki Polskie / Zagraniczne; Rywale — tylko Polskie): tylko występy w klubach polskich /
//   zagranicznych.

import { clubNameOn } from '@/lib/clubs/clubName'
import { UNKNOWN_CLUB_ID } from '@/lib/constants/pseudoClub'
import { cardsCount } from '@/lib/public/cards'
import { decadeStartForYear } from '@/lib/public/matches/periods'
import { teamFifaOfSide, teamNameOfSide, type PublicMatch } from '@/lib/public/matches/catalog'
import type { PublicPlayer } from '@/lib/public/players/players'
import { displayName, POLISH_COLLATOR } from '@/lib/public/people'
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

export type CardMode = 'poland' | 'rivals'

// Część podziału: występy i kartki (żółte + bezpośrednie czerwone).
export type CardPart = { appearances: number; cards: number }

export type CardStats = {
  appearances: number
  minutes: number
  // Żółte z drugą żółtą.
  yellow: number
  // Czerwone: wszystkie, za drugą żółtą, bezpośrednie.
  red: number
  redSecond: number
  redDirect: number
  a: CardPart
  b: CardPart
}

// Czerwona kartka — kto, w jakim meczu, czy za drugą żółtą.
export type CardRed = { player: PublicPlayer; match: PublicMatch; second: boolean; club: PublicClub }

const emptyStats = (): CardStats => ({ appearances: 0, minutes: 0, yellow: 0, red: 0, redSecond: 0, redDirect: 0, a: { appearances: 0, cards: 0 }, b: { appearances: 0, cards: 0 } })

// Kartki: żółte (z drugą żółtą) + bezpośrednie czerwone.
export const cardsOf = (stats: CardStats) => stats.yellow + stats.redDirect

export function cardRate(stats: CardStats): number | null {
  return stats.appearances > 0 ? cardsOf(stats) / stats.appearances : null
}

export function partRate(part: CardPart): number | null {
  return part.appearances > 0 ? part.cards / part.appearances : null
}

// „Żółta/min”: minuty ÷ żółte. Bez żółtej przy rozegranych minutach — nieskończoność („nigdy”, jak w Piłkarzach);
// bez minut — null.
export function minutesPerYellow(stats: CardStats): number | null {
  if (stats.yellow > 0) return stats.minutes / stats.yellow
  return stats.minutes > 0 ? Number.POSITIVE_INFINITY : null
}

// Zawodnik klubu: występy z klubem (w zakresie) i jego kartki; reprezentacja (Rywale — flaga).
export type ClubCardEntry = {
  player: PublicPlayer
  appearances: number
  // Pierwsze żółte (bez drugich), drugie żółte, bezpośrednie czerwone — ikony jak w Piłkarzach.
  yellowFirst: number
  secondYellow: number
  redDirect: number
  cards: number
  first: PublicMatch
  last: PublicMatch
  team: { name: string; fifa: string | null } | null
}

export type ClubCardRow = {
  key: string
  club: PublicClub
  stats: CardStats
  // Zawodnicy z występem (bez powtórzeń).
  playerIds: Set<string>
  // Mecze z występem zawodnika klubu (do „>1”).
  matches: number
  // Ukarani — od najwięcej kartek; bez kartki — tylko liczba.
  punished: ClubCardEntry[]
  unpunished: number
  reds: CardRed[]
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
  stats: CardStats
  byPlayer: Map<string, ClubCardEntry>
  playerIds: Set<string>
  matchIdx: Set<number>
  reds: CardRed[]
  first: PublicMatch | null
  last: PublicMatch | null
  names: Map<string, { fromYear: number; toYear: number }>
  countries: Map<string, { fromYear: number; toYear: number }>
}

// Występy i kartki w klubach w koszykach (`bucketOf`: cała lista, rok, dekada) — mecze od 1970 r. w zakresie filtrów.
function collect(
  players: readonly PublicPlayer[],
  playerClubs: PlayerClubs,
  allowed: Uint8Array,
  mode: CardMode,
  location: ClubLocation | null,
  bucketOf: (match: PublicMatch) => number,
): Map<number, Map<number, RowAcc>> {
  const buckets = new Map<number, Map<number, RowAcc>>()
  for (const player of players) {
    for (const row of player.rows) {
      if (allowed[row.match.idx] !== 1 || !cardsCount(row.match.date)) continue
      const redDirect = Math.max(0, row.red - row.secondYellow)
      const cards = row.yellow + row.secondYellow + redDirect
      // Ławka liczy się tylko z kartką.
      if (!row.played && cards === 0) continue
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
        acc = { club, stats: emptyStats(), byPlayer: new Map(), playerIds: new Set(), matchIdx: new Set(), reds: [], first: null, last: null, names: new Map(), countries: new Map() }
        byClub.set(club.idx, acc)
      }
      const stats = acc.stats
      if (row.played) {
        stats.appearances += 1
        stats.minutes += row.minutes
        if (part) stats[part].appearances += 1
        acc.playerIds.add(player.id)
        acc.matchIdx.add(row.match.idx)
        if (!acc.first || earlier(row.match, acc.first)) acc.first = row.match
        if (!acc.last || earlier(acc.last, row.match)) acc.last = row.match
      }
      stats.yellow += row.yellow + row.secondYellow
      stats.red += row.red
      stats.redSecond += row.secondYellow
      stats.redDirect += redDirect
      if (part) stats[part].cards += cards
      if (row.red > 0) acc.reds.push({ player, match: row.match, second: row.secondYellow > 0, club })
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
          appearances: row.played ? 1 : 0,
          yellowFirst: row.yellow,
          secondYellow: row.secondYellow,
          redDirect,
          cards,
          first: row.match,
          last: row.match,
          team: teamName ? { name: teamName, fifa: teamFifaOfSide(row.match, row.side) } : null,
        })
      } else {
        if (row.played) entry.appearances += 1
        entry.yellowFirst += row.yellow
        entry.secondYellow += row.secondYellow
        entry.redDirect += redDirect
        entry.cards += cards
        if (earlier(row.match, entry.first)) entry.first = row.match
        if (earlier(entry.last, row.match)) entry.last = row.match
      }
    }
  }
  return buckets
}

// Najwięcej kartek wyżej; równe — więcej czerwonych, więcej występów (kartka na ławce bez występu — niżej), nazwisko.
function mostCards(a: ClubCardEntry, b: ClubCardEntry): number {
  return b.cards - a.cards
    || (b.secondYellow + b.redDirect) - (a.secondYellow + a.redDirect)
    || b.appearances - a.appearances
    || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player))
}

function byDate(a: CardRed, b: CardRed): number {
  return earlier(a.match, b.match) ? -1 : earlier(b.match, a.match) ? 1 : 0
}

function toRow(acc: RowAcc, keyPrefix: string): ClubCardRow {
  const entries = [...acc.byPlayer.values()]
  const punished = entries.filter((entry) => entry.cards > 0).sort(mostCards)
  // Sam wiersz z kartką na ławce (bez występu w zakresie): okres — z meczu tej kartki.
  const fallback = punished[0]?.first ?? entries[0].first
  return {
    key: `${keyPrefix}${acc.club.id}`,
    club: acc.club,
    stats: acc.stats,
    playerIds: acc.playerIds,
    matches: acc.matchIdx.size,
    punished,
    unpunished: entries.filter((entry) => entry.cards === 0).length,
    reds: acc.reds.sort(byDate),
    first: acc.first ?? fallback,
    last: acc.last ?? fallback,
    formerNameYears: byFromYear(acc.names),
    otherCountries: byFromYear(acc.countries),
  }
}

function sortByCards(rows: ClubCardRow[]): ClubCardRow[] {
  return rows.sort((a, b) => b.stats.yellow - a.stats.yellow || b.stats.appearances - a.stats.appearances || POLISH_COLLATOR.compare(a.club.name, b.club.name))
}

// Wiersze klubów (kolejność — według sortowania widoku; tu: od największej liczby żółtych).
export function buildCardRows(
  players: readonly PublicPlayer[],
  playerClubs: PlayerClubs,
  allowed: Uint8Array,
  mode: CardMode,
  location: ClubLocation | null = null,
): ClubCardRow[] {
  const byClub = collect(players, playerClubs, allowed, mode, location, () => 0).get(0)
  return byClub ? sortByCards([...byClub.values()].map((acc) => toRow(acc, ''))) : []
}

// Sumy kilku wierszy (kraj, rok, dekada): zawodnicy bez powtórzeń, czerwone — po kolei.
export function sumCardStats(rows: readonly ClubCardRow[]): { stats: CardStats; players: number; reds: CardRed[] } {
  const stats = emptyStats()
  const ids = new Set<string>()
  const reds: CardRed[] = []
  for (const row of rows) {
    const s = row.stats
    stats.appearances += s.appearances
    stats.minutes += s.minutes
    stats.yellow += s.yellow
    stats.red += s.red
    stats.redSecond += s.redSecond
    stats.redDirect += s.redDirect
    stats.a.appearances += s.a.appearances
    stats.a.cards += s.a.cards
    stats.b.appearances += s.b.appearances
    stats.b.cards += s.b.cards
    for (const id of row.playerIds) ids.add(id)
    reds.push(...row.reds)
  }
  return { stats, players: ids.size, reds: reds.sort(byDate) }
}

function firstAndLast(rows: readonly ClubCardRow[]): { first: PublicMatch; last: PublicMatch } {
  let first = rows[0].first
  let last = rows[0].last
  for (const row of rows) {
    if (earlier(row.first, first)) first = row.first
    if (earlier(last, row.last)) last = row.last
  }
  return { first, last }
}

export type CardGroup = {
  key: string
  label: string
  rows: ClubCardRow[]
  stats: CardStats
  players: number
  reds: CardRed[]
  first: PublicMatch
  last: PublicMatch
}

export type CardCountryGroup = CardGroup & {
  fifa: string | null
  // Kluby, które w dniu meczu były w innym kraju niż dziś (Pogoń Lwów — Polska, 1921).
  otherCountryClubs: Array<{ club: string } & ClubOtherCountry>
}

function groupOf(key: string, label: string, rows: ClubCardRow[]): CardGroup {
  const { stats, players, reds } = sumCardStats(rows)
  return { key, label, rows, stats, players, reds, ...firstAndLast(rows) }
}

// Wg krajów: kluby po obecnym kraju miasta klubu (jak w Ogólnych); „Brak klubu” — grupa „Bez klubu”.
export function groupCardsByCountry(rows: readonly ClubCardRow[]): CardCountryGroup[] {
  const byCountry = new Map<string, { name: string; fifa: string | null; rows: ClubCardRow[] }>()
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

export type CardPeriodGroup = CardGroup & { unit: ClubPeriodUnit; start: number }

// Wg lat / Wg dekad: kluby z występami z okresu (liczby klubu — tylko z tego okresu); od najnowszego okresu.
export function groupCardsByPeriod(
  players: readonly PublicPlayer[],
  playerClubs: PlayerClubs,
  allowed: Uint8Array,
  mode: CardMode,
  location: ClubLocation | null,
  unit: ClubPeriodUnit,
): CardPeriodGroup[] {
  const buckets = collect(players, playerClubs, allowed, mode, location, (match) => (unit === 'decade' ? decadeStartForYear(match.year) : match.year))
  return [...buckets.entries()]
    .map(([start, byClub]) => cardPeriodOf(unit, start, sortByCards([...byClub.values()].map((acc) => toRow(acc, `${start}:`)))))
    .sort((a, b) => b.start - a.start)
}

function cardPeriodOf(unit: ClubPeriodUnit, start: number, rows: ClubCardRow[]): CardPeriodGroup {
  return { ...groupOf(`${unit}:${start}`, clubPeriodLabel(unit, start), rows), unit, start }
}

// Okres zawężony do części klubów (szukaj, „>1” — mecze klubu z tego okresu) — liczby okresu z tych klubów; bez klubów — null.
export function narrowCardPeriod(group: CardPeriodGroup, keep: (row: ClubCardRow) => boolean): CardPeriodGroup | null {
  const rows = group.rows.filter(keep)
  if (rows.length === 0) return null
  return rows.length === group.rows.length ? group : cardPeriodOf(group.unit, group.start, rows)
}
