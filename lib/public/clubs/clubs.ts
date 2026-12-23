// Kluby zawodników (karta Kluby) — zbiór player-clubs (migracja 072) połączony z faktami piłkarzy
// (players-poland / players-rivals) po (osoba, numer meczu). Występ i gol liczą się tak jak na karcie Piłkarze;
// ten zbiór dokłada tylko klub zawodnika w dniu meczu. Nazwa klubu w meczu — dawne nazwy z 071 (clubNameOn).

import { clubNameOn, type ClubNamePeriod } from '@/lib/clubs/clubName'
import type { PublicPlayer } from '@/lib/public/players/players'
import { displayName, POLISH_COLLATOR } from '@/lib/public/people'

export type PlayerClubsDataset = {
  version: number
  // [id, obecna nazwa, kod FIFA kraju klubu, nazwa kraju klubu]
  clubs: Array<[string, string, string | null, string | null]>
  // [clubIdx, dawna nazwa, od (null = od początku), do]
  periods: Array<[number, string, string | null, string]>
  people: string[]
  // [personIdx, matchIdx (katalog), clubIdx]
  facts: Array<[number, number, number]>
}

export type PublicClub = {
  idx: number
  id: string
  name: string
  fifa: string | null
  countryName: string | null
  periods: ClubNamePeriod[]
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

  const clubs: PublicClub[] = dataset.clubs.map(([id, name, fifa, countryName], idx) => ({
    idx,
    id,
    name,
    fifa: fifa ?? null,
    countryName: countryName ?? null,
    periods: [],
    searchNames: [name],
  }))
  for (const [clubIdx, name, from, to] of dataset.periods) {
    const club = clubs[clubIdx]
    if (!club) continue
    club.periods.push({ name, valid_from: from, valid_to: to })
    if (!club.searchNames.includes(name)) club.searchNames.push(name)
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

export type ClubStats = {
  // Różni zawodnicy z co najmniej jednym występem.
  players: number
  // Mecze, w których zagrał co najmniej jeden zawodnik klubu.
  matches: number
  appearances: number
  goals: number
}

export type ClubPlayerEntry = {
  player: PublicPlayer
  appearances: number
  goals: number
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
}

// Wiersze klubów z występów zawodników (tylko mecze dozwolone przez filtry, tylko rozegrane występy).
export function buildClubRows(players: readonly PublicPlayer[], playerClubs: PlayerClubs, allowed: Uint8Array): ClubRow[] {
  type Acc = { club: PublicClub; names: Map<string, { fromYear: number; toYear: number }>; byPlayer: Map<string, ClubPlayerEntry>; matchIdxs: Set<number>; appearances: number; goals: number }
  const byClub = new Map<number, Acc>()
  for (const player of players) {
    for (const row of player.rows) {
      if (!row.played || allowed[row.match.idx] !== 1) continue
      const club = playerClubs.clubOf(player.id, row.match.idx)
      if (!club) continue
      let acc = byClub.get(club.idx)
      if (!acc) {
        acc = { club, names: new Map(), byPlayer: new Map(), matchIdxs: new Set(), appearances: 0, goals: 0 }
        byClub.set(club.idx, acc)
      }
      acc.appearances += 1
      acc.goals += row.goals
      acc.matchIdxs.add(row.match.idx)
      const entry = acc.byPlayer.get(player.id) ?? { player, appearances: 0, goals: 0 }
      entry.appearances += 1
      entry.goals += row.goals
      acc.byPlayer.set(player.id, entry)
      const nameThen = clubNameOn(club.name, club.periods, row.match.date)
      if (nameThen !== club.name) {
        const years = acc.names.get(nameThen)
        if (years) {
          years.fromYear = Math.min(years.fromYear, row.match.year)
          years.toYear = Math.max(years.toYear, row.match.year)
        } else {
          acc.names.set(nameThen, { fromYear: row.match.year, toYear: row.match.year })
        }
      }
    }
  }
  return [...byClub.values()].map((acc) => {
    const entries = [...acc.byPlayer.values()].sort((a, b) =>
      b.appearances - a.appearances || b.goals - a.goals || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player))
    )
    return {
      key: acc.club.id,
      club: acc.club,
      formerNames: [...acc.names.entries()].sort((a, b) => a[1].fromYear - b[1].fromYear).map(([name]) => name),
      formerNameYears: [...acc.names.entries()].sort((a, b) => a[1].fromYear - b[1].fromYear).map(([name, years]) => ({ name, ...years })),
      players: entries,
      playerIds: new Set(acc.byPlayer.keys()),
      matchIdxs: acc.matchIdxs,
      stats: { players: acc.byPlayer.size, matches: acc.matchIdxs.size, appearances: acc.appearances, goals: acc.goals },
    }
  })
}

// Sumy kilku wierszy (belka kraju): zawodnicy i mecze bez powtórzeń.
export function sumClubStats(rows: readonly ClubRow[]): ClubStats {
  const playerIds = new Set<string>()
  const matchIdxs = new Set<number>()
  let appearances = 0
  let goals = 0
  for (const row of rows) {
    for (const id of row.playerIds) playerIds.add(id)
    for (const idx of row.matchIdxs) matchIdxs.add(idx)
    appearances += row.stats.appearances
    goals += row.stats.goals
  }
  return { players: playerIds.size, matches: matchIdxs.size, appearances, goals }
}

export type ClubCountryGroup = {
  key: string
  name: string
  fifa: string | null
  rows: ClubRow[]
  stats: ClubStats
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
  return [...byCountry.entries()].map(([key, group]) => ({ key, ...group, stats: sumClubStats(group.rows) }))
}
