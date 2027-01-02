// Karta Serie → Drużynowe → Skład (tabela 9 punktów zaakceptowana przez użytkownika 2027-01-02). Skład meczu =
// zawodnicy Polski, którzy zagrali (także z ławki; sama kadra meczowa nie wystarczy — decyzja użytkownika 2027-01-02),
// z klubem i krajem klubu z dnia meczu (decyzja użytkownika — nie cała historia zawodnika; Pogoń Lwów w 1921 r. to
// klub polski), miastem urodzenia i debiutem (pierwszy mecz zawodnika na boisku). Występ bez klubu („Brak klubu”)
// nie liczy się do żadnego klubu i nie przerywa serii „tylko polskie / tylko zagraniczne kluby”.

import { clubNameOn } from '@/lib/clubs/clubName'
import { UNKNOWN_CLUB_ID } from '@/lib/constants/pseudoClub'
import { clubCountryOn, clubLocationOn, type ClubCountry, type ClubLocation, type PlayerClubs, type PublicClub } from '@/lib/public/clubs/clubs'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { compareMatchesChronologically } from '@/lib/public/milestones/milestones'
import { POLISH_COLLATOR } from '@/lib/public/people'
import { isBornInPoland } from '@/lib/public/players/bornInPoland'
import type { PublicPlayer } from '@/lib/public/players/players'
import type { BirthCity } from '@/lib/public/venues/birthplaces'

export type SquadEntry = {
  player: PublicPlayer
  // Klub z dnia meczu; null — bez klubu albo brak danych.
  club: PublicClub | null
  // Nazwa klubu z dnia meczu (dawne nazwy).
  clubName: string | null
  // Kraj klubu z dnia meczu (historia przynależności miasta klubu).
  country: ClubCountry | null
  location: ClubLocation | null
  city: BirthCity | null
  bornInPoland: boolean
  // Pierwszy mecz zawodnika na boisku.
  debut: boolean
}

// Numer meczu (katalog) → zawodnicy, którzy zagrali (po nazwisku).
export type SquadIndex = ReadonlyMap<number, readonly SquadEntry[]>

export function buildSquadIndex(
  players: readonly PublicPlayer[],
  clubs: Pick<PlayerClubs, 'clubOf'>,
  births: ReadonlyMap<string, BirthCity>
): Map<number, SquadEntry[]> {
  const index = new Map<number, SquadEntry[]>()
  for (const player of players) {
    const rows = player.rows.filter((row) => row.isPolandPlayer && row.played).sort((a, b) => compareMatchesChronologically(a.match, b.match))
    const city = births.get(player.id) ?? null
    const bornInPoland = isBornInPoland(player)
    rows.forEach((row, order) => {
      const found = clubs.clubOf(player.id, row.match.idx)
      const club = found && found.id !== UNKNOWN_CLUB_ID ? found : null
      const entry: SquadEntry = {
        player,
        club,
        clubName: club ? clubNameOn(club.name, club.periods, row.match.date) : null,
        country: club ? clubCountryOn(club, row.match.date) : null,
        location: club ? clubLocationOn(club, row.match.date) : null,
        city,
        bornInPoland,
        debut: order === 0,
      }
      const list = index.get(row.match.idx)
      if (list) list.push(entry)
      else index.set(row.match.idx, [entry])
    })
  }
  const nameOf = (entry: SquadEntry) => `${entry.player.last_name ?? ''} ${entry.player.first_name ?? ''}`
  for (const list of index.values()) list.sort((a, b) => POLISH_COLLATOR.compare(nameOf(a), nameOf(b)))
  return index
}

// Rodzaje serii w widoku Wszystkie (kolejność belki „Seria”).
export type SquadStreakKind = 'debut' | 'noDebut' | 'polishClub' | 'foreignClub' | 'onlyPolish' | 'onlyForeign'
export const SQUAD_STREAK_KINDS: readonly SquadStreakKind[] = ['debut', 'noDebut', 'polishClub', 'foreignClub', 'onlyPolish', 'onlyForeign']

// Warunek meczu serii; mecz bez składu w danych — żaden rodzaj (przerywa serię).
export function squadHit(kind: SquadStreakKind, squad: SquadIndex): (match: PublicMatch) => boolean {
  return (match) => {
    const entries = squad.get(match.idx)
    if (!entries || entries.length === 0) return false
    switch (kind) {
      case 'debut':
        return entries.some((entry) => entry.debut)
      case 'noDebut':
        return !entries.some((entry) => entry.debut)
      case 'polishClub':
        return entries.some((entry) => entry.location === 'polish')
      case 'foreignClub':
        return entries.some((entry) => entry.location === 'foreign')
      case 'onlyPolish':
        return !entries.some((entry) => entry.location === 'foreign')
      case 'onlyForeign':
        return !entries.some((entry) => entry.location === 'polish')
    }
  }
}

// Zawodnicy, przez których mecz przerywa serię „bez / tylko” (debiutanci, zawodnicy z klubu drugiego rodzaju);
// w pozostałych rodzajach — nikt (przerywa brak takiego zawodnika).
export function squadBreakers(kind: SquadStreakKind, entries: readonly SquadEntry[]): SquadEntry[] {
  if (kind === 'noDebut') return entries.filter((entry) => entry.debut)
  if (kind === 'onlyPolish') return entries.filter((entry) => entry.location === 'foreign')
  if (kind === 'onlyForeign') return entries.filter((entry) => entry.location === 'polish')
  return []
}

// Występy zawodników z klubów polskich i zagranicznych (bez klubu — osobno).
export type SquadBalance = { polish: number; foreign: number; none: number }

export function squadBalance(entries: Iterable<SquadEntry>): SquadBalance {
  const balance = { polish: 0, foreign: 0, none: 0 }
  for (const entry of entries) {
    if (entry.location === 'polish') balance.polish += 1
    else if (entry.location === 'foreign') balance.foreign += 1
    else balance.none += 1
  }
  return balance
}

// Widoki Kluby / Kraje klubów / Miasta urodzenia: grupa = klub, kraj klubu albo miasto urodzenia.
export type SquadGroupKind = 'club' | 'clubCountry' | 'birthCity'

export function squadGroupKey(kind: SquadGroupKind, entry: SquadEntry): string | null {
  if (kind === 'club') return entry.club?.id ?? null
  if (kind === 'clubCountry') return entry.country ? (entry.country.fifa ? `fifa:${entry.country.fifa}` : entry.country.name ? `name:${entry.country.name}` : null) : null
  return entry.city?.id ?? null
}
