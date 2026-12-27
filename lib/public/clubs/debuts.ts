// Kluby → Debiuty (2026-12-27, tabela 9 punktów zaakceptowana przez użytkownika): debiuty reprezentantów Polski według
// klubu z dnia debiutu i pierwszy reprezentant Polski z każdego klubu. Tylko Polska — pierwszy mecz rywala przeciw
// Polsce to nie debiut.
// - Debiut = pierwszy występ w kadrze (jak Piłkarze → Debiuty): z całej kariery, bez filtrów — filtry wybierają tylko,
//   czyje debiuty widać (mecz debiutu w zakresie filtrów). Klub, jego nazwa i kraj (polski / zagraniczny) — z dnia
//   debiutu. Dorobek debiutanta (mecze, gole) — cała kariera w kadrze, także w innych klubach.
// - Pierwszy reprezentant (decyzja użytkownika 2026-12-27: pierwszy występ, nie pierwszy debiutant) = pierwszy mecz,
//   w którym zagrał zawodnik jako gracz klubu — często już reprezentant, który przeszedł do klubu (Napoli). Też z całej
//   historii, bez filtrów; „Brak klubu” to nie klub — bez wiersza.

import { clubNameOn } from '@/lib/clubs/clubName'
import { UNKNOWN_CLUB_ID } from '@/lib/constants/pseudoClub'
import { decadeStartForYear } from '@/lib/public/matches/periods'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { PlayerRow, PublicPlayer } from '@/lib/public/players/players'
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

// Próg kolumny „10+ meczów” (decyzja użytkownika 2026-12-27).
export const DEBUT_CAPS_THRESHOLD = 10

export type ClubDebut = {
  player: PublicPlayer
  match: PublicMatch
  club: PublicClub
  // Nazwa klubu i kraj jego miasta w dniu debiutu; polski / zagraniczny (null — „Brak klubu”).
  nameThen: string
  countryThen: ClubCountry
  location: ClubLocation | null
  ageDays: number | null
  // Gole w meczu debiutu.
  goals: number
  // Dorobek w kadrze: mecze i gole w całej karierze (bez filtrów).
  caps: number
  careerGoals: number
}

function earlier(a: PublicMatch, b: PublicMatch): boolean {
  return a.date < b.date || (a.date === b.date && a.idx < b.idx)
}

function locationOf(country: ClubCountry): ClubLocation | null {
  if (!country.fifa && !country.name) return null
  return country.fifa === 'POL' ? 'polish' : 'foreign'
}

// Zagrane mecze reprezentanta Polski po kolei (najstarszy pierwszy).
function playedRows(player: PublicPlayer): PlayerRow[] {
  return player.rows
    .filter((row) => row.played && row.isPolandPlayer)
    .sort((a, b) => (earlier(a.match, b.match) ? -1 : earlier(b.match, a.match) ? 1 : 0))
}

function isRepresentative(player: PublicPlayer): boolean {
  return player.roles.includes('PLAYER') && player.has_represented_poland
}

// Najnowszy debiut wyżej; ten sam mecz — alfabetycznie.
export function newerDebutFirst(a: ClubDebut, b: ClubDebut): number {
  return b.match.date.localeCompare(a.match.date) || b.match.idx - a.match.idx || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player))
}

// Debiuty z klubem z dnia debiutu (debiut bez klubu w danych — pominięty), od najnowszego.
export function buildClubDebuts(players: readonly PublicPlayer[], playerClubs: PlayerClubs): ClubDebut[] {
  const result: ClubDebut[] = []
  for (const player of players) {
    if (!isRepresentative(player)) continue
    const rows = playedRows(player)
    const debut = rows[0]
    if (!debut) continue
    const club = playerClubs.clubOf(player.id, debut.match.idx)
    if (!club) continue
    const noClub = club.id === UNKNOWN_CLUB_ID
    const countryThen = noClub ? { fifa: null, name: null } : clubCountryOn(club, debut.match.date)
    result.push({
      player,
      match: debut.match,
      club,
      nameThen: clubNameOn(club.name, club.periods, debut.match.date),
      countryThen,
      location: noClub ? null : locationOf(countryThen),
      ageDays: ageOn(player.birth_date, debut.match.date)?.totalDays ?? null,
      goals: debut.goals,
      caps: rows.length,
      careerGoals: rows.reduce((sum, row) => sum + row.goals, 0),
    })
  }
  return result.sort(newerDebutFirst)
}

// --- Wiersze klubów i grupy ---

export type DebutStats = {
  debutants: number
  // Suma wieku w dniach i liczba debiutantów ze znaną datą urodzenia (średnia — z sum).
  ageDays: number
  aged: number
  goals: number
  caps: number
  // Debiutanci, którzy zagrali w kadrze co najmniej DEBUT_CAPS_THRESHOLD meczów.
  established: number
  polish: number
  foreign: number
}

export const EMPTY_DEBUT_STATS: DebutStats = { debutants: 0, ageDays: 0, aged: 0, goals: 0, caps: 0, established: 0, polish: 0, foreign: 0 }

function addDebut(stats: DebutStats, debut: ClubDebut): void {
  stats.debutants += 1
  if (debut.ageDays !== null) {
    stats.ageDays += debut.ageDays
    stats.aged += 1
  }
  stats.goals += debut.goals
  stats.caps += debut.caps
  if (debut.caps >= DEBUT_CAPS_THRESHOLD) stats.established += 1
  if (debut.location === 'polish') stats.polish += 1
  else if (debut.location === 'foreign') stats.foreign += 1
}

export function averageAgeDays(stats: DebutStats): number | null {
  return stats.aged > 0 ? stats.ageDays / stats.aged : null
}

// Udział debiutantów z klubów zagranicznych (0–1); bez debiutantów z klubem z krajem — null.
export function debutForeignShare(stats: DebutStats): number | null {
  const total = stats.polish + stats.foreign
  return total > 0 ? stats.foreign / total : null
}

export type ClubDebutRow = {
  key: string
  club: PublicClub
  // Debiutanci klubu od najnowszego.
  debuts: ClubDebut[]
  stats: DebutStats
  // Pierwszy i ostatni debiut (okres przy nazwie).
  first: PublicMatch
  last: PublicMatch
  // Nazwy z dni debiutów inne niż obecna (dopisek „1 dawna nazwa”) i kraje z dni debiutów inne niż obecny (dymki).
  formerNameYears: Array<{ name: string; fromYear: number; toYear: number }>
  otherCountries: ClubOtherCountry[]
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

// Kluby z debiutów (kolejność wierszy — według sortowania widoku; tu: od największej liczby debiutantów).
export function buildDebutRows(debuts: readonly ClubDebut[], keyPrefix = ''): ClubDebutRow[] {
  type Acc = { club: PublicClub; debuts: ClubDebut[]; stats: DebutStats; first: PublicMatch; last: PublicMatch; names: Map<string, { fromYear: number; toYear: number }>; countries: Map<string, { fromYear: number; toYear: number }> }
  const byClub = new Map<number, Acc>()
  for (const debut of debuts) {
    let acc = byClub.get(debut.club.idx)
    if (!acc) {
      acc = { club: debut.club, debuts: [], stats: { ...EMPTY_DEBUT_STATS }, first: debut.match, last: debut.match, names: new Map(), countries: new Map() }
      byClub.set(debut.club.idx, acc)
    }
    acc.debuts.push(debut)
    addDebut(acc.stats, debut)
    if (earlier(debut.match, acc.first)) acc.first = debut.match
    if (earlier(acc.last, debut.match)) acc.last = debut.match
    if (debut.nameThen !== debut.club.name) addYear(acc.names, debut.nameThen, debut.match.year)
    if (debut.countryThen.name && debut.countryThen.name !== debut.club.countryName) addYear(acc.countries, debut.countryThen.name, debut.match.year)
  }
  return [...byClub.values()]
    .map((acc) => ({
      key: `${keyPrefix}${acc.club.id}`,
      club: acc.club,
      debuts: [...acc.debuts].sort(newerDebutFirst),
      stats: acc.stats,
      first: acc.first,
      last: acc.last,
      formerNameYears: byFromYear(acc.names),
      otherCountries: byFromYear(acc.countries),
    }))
    .sort((a, b) => b.stats.debutants - a.stats.debutants || POLISH_COLLATOR.compare(a.club.name, b.club.name))
}

export function sumDebutStats(rows: readonly ClubDebutRow[]): DebutStats {
  const stats = { ...EMPTY_DEBUT_STATS }
  for (const row of rows) {
    for (const key of Object.keys(stats) as Array<keyof DebutStats>) stats[key] += row.stats[key]
  }
  return stats
}

function firstAndLast(rows: readonly ClubDebutRow[]): { first: PublicMatch; last: PublicMatch } {
  let first = rows[0].first
  let last = rows[0].last
  for (const row of rows) {
    if (earlier(row.first, first)) first = row.first
    if (earlier(last, row.last)) last = row.last
  }
  return { first, last }
}

export type DebutCountryGroup = {
  key: string
  name: string
  fifa: string | null
  rows: ClubDebutRow[]
  stats: DebutStats
  first: PublicMatch
  last: PublicMatch
  // Kluby, które w dniu debiutu były w innym kraju niż dziś (Ukraina: Pogoń Lwów — Polska, 1921).
  otherCountryClubs: Array<{ club: string } & ClubOtherCountry>
}

// Wg krajów: kluby po obecnym kraju miasta klubu (jak w Ogólnych); „Brak klubu” — grupa „Bez klubu”.
export function groupDebutsByCountry(rows: readonly ClubDebutRow[]): DebutCountryGroup[] {
  const byCountry = new Map<string, { name: string; fifa: string | null; rows: ClubDebutRow[] }>()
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
    key,
    ...group,
    stats: sumDebutStats(group.rows),
    ...firstAndLast(group.rows),
    otherCountryClubs: group.rows
      .flatMap((row) => row.otherCountries.map((other) => ({ club: row.club.name, ...other })))
      .sort((a, b) => a.fromYear - b.fromYear || POLISH_COLLATOR.compare(a.club, b.club)),
  }))
}

export type DebutPeriodGroup = {
  key: string
  unit: ClubPeriodUnit
  start: number
  label: string
  rows: ClubDebutRow[]
  stats: DebutStats
}

// Wg lat / Wg dekad: debiuty okresu, w nim kluby (liczby klubu — z debiutów tego okresu); od najnowszego okresu.
export function groupDebutsByPeriod(debuts: readonly ClubDebut[], unit: ClubPeriodUnit): DebutPeriodGroup[] {
  const byStart = new Map<number, ClubDebut[]>()
  for (const debut of debuts) {
    const start = unit === 'decade' ? decadeStartForYear(debut.match.year) : debut.match.year
    const list = byStart.get(start)
    if (list) list.push(debut)
    else byStart.set(start, [debut])
  }
  return [...byStart.entries()]
    .map(([start, list]) => debutPeriodOf(unit, start, buildDebutRows(list, `${start}:`)))
    .sort((a, b) => b.start - a.start)
}

function debutPeriodOf(unit: ClubPeriodUnit, start: number, rows: ClubDebutRow[]): DebutPeriodGroup {
  return { key: `${unit}:${start}`, unit, start, label: clubPeriodLabel(unit, start), rows, stats: sumDebutStats(rows) }
}

// Okres zawężony do części klubów (szukaj, „>1”) — liczby okresu z tych klubów; bez klubów — null.
export function narrowDebutPeriod(group: DebutPeriodGroup, keep: (row: ClubDebutRow) => boolean): DebutPeriodGroup | null {
  const rows = group.rows.filter(keep)
  if (rows.length === 0) return null
  return rows.length === group.rows.length ? group : debutPeriodOf(group.unit, group.start, rows)
}

// --- Pierwszy reprezentant ---

// Zawodnik w pierwszym meczu jako gracz klubu; `capNumber` — który to był jego mecz w kadrze (1 — debiut).
export type ClubRepresentative = { player: PublicPlayer; match: PublicMatch; capNumber: number }

export type ClubFirst = {
  key: string
  club: PublicClub
  // Pierwszy reprezentant (przy kilku w tym samym meczu — alfabetycznie pierwszy) i pozostali z tego meczu.
  first: ClubRepresentative
  sameMatch: PublicPlayer[]
  // Nazwa i kraj klubu w tym meczu; polski / zagraniczny.
  nameThen: string
  countryThen: ClubCountry
  location: ClubLocation | null
  // Reprezentanci klubu (różni zawodnicy z występem jako gracze klubu, cała historia) i pierwsi z nich po kolei.
  players: number
  earliest: ClubRepresentative[]
}

export const CLUB_FIRSTS_SHOWN = 10

// Pierwszy reprezentant Polski z każdego klubu (bez pseudoklubu „Brak klubu”), od najnowszego.
export function buildClubFirsts(players: readonly PublicPlayer[], playerClubs: PlayerClubs): ClubFirst[] {
  const byClub = new Map<number, { club: PublicClub; reps: ClubRepresentative[] }>()
  for (const player of players) {
    if (!isRepresentative(player)) continue
    const seen = new Set<number>()
    playedRows(player).forEach((row, index) => {
      const club = playerClubs.clubOf(player.id, row.match.idx)
      if (!club || club.id === UNKNOWN_CLUB_ID || seen.has(club.idx)) return
      seen.add(club.idx)
      let acc = byClub.get(club.idx)
      if (!acc) {
        acc = { club, reps: [] }
        byClub.set(club.idx, acc)
      }
      acc.reps.push({ player, match: row.match, capNumber: index + 1 })
    })
  }
  const result: ClubFirst[] = []
  for (const { club, reps } of byClub.values()) {
    reps.sort((a, b) => (earlier(a.match, b.match) ? -1 : earlier(b.match, a.match) ? 1 : 0) || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player)))
    const first = reps[0]
    const countryThen = clubCountryOn(club, first.match.date)
    result.push({
      key: club.id,
      club,
      first,
      sameMatch: reps.slice(1).filter((rep) => rep.match.idx === first.match.idx).map((rep) => rep.player),
      nameThen: clubNameOn(club.name, club.periods, first.match.date),
      countryThen,
      location: locationOf(countryThen),
      players: reps.length,
      earliest: reps.slice(0, CLUB_FIRSTS_SHOWN),
    })
  }
  return result.sort((a, b) => b.first.match.date.localeCompare(a.first.match.date) || b.first.match.idx - a.first.match.idx || POLISH_COLLATOR.compare(a.club.name, b.club.name))
}
