import { describe, expect, it } from 'vitest'
import { UNKNOWN_CLUB_ID } from '@/lib/constants/pseudoClub'
import type { PublicClub } from '@/lib/public/clubs/clubs'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { PublicPlayer } from '@/lib/public/players/players'
import type { BirthCity } from '@/lib/public/venues/birthplaces'
import { buildSquadIndex, squadBalance, squadBreakers, squadGroupKey, squadHit } from '@/lib/public/streaks/squad'
import { findStreaks } from '@/lib/public/streaks/streaks'

const match = (idx: number) => ({ idx, id: `m${idx}`, date: `${2000 + idx}-06-01`, year: 2000 + idx, matchTime: null }) as unknown as PublicMatch

const club = (id: string, fifa: string): PublicClub => ({
  idx: 0,
  id,
  name: id,
  fifa,
  countryName: fifa === 'POL' ? 'Polska' : 'Niemcy',
  federation: null,
  cityName: null,
  voivodeship: null,
  periods: [],
  countryPeriods: [],
  searchNames: [id],
})

const matches = [0, 1, 2, 3].map(match)
const player = (id: string, played: number[], bench: number[] = []) =>
  ({
    id,
    first_name: id,
    last_name: id,
    birth_country_name: 'Polska',
    birth_country_current_name: 'Polska',
    rows: [
      ...played.map((idx) => ({ match: matches[idx], isPolandPlayer: true, played: true })),
      ...bench.map((idx) => ({ match: matches[idx], isPolandPlayer: true, played: false })),
    ],
  }) as unknown as PublicPlayer

describe('Serie → Skład', () => {
  // A (Legia) gra w 0–3; B (Bayern) debiutuje w 2 (w 1 tylko na ławce — to nie debiut); C bez klubu w 3.
  const legia = club('legia', 'POL')
  const bayern = club('bayern', 'GER')
  const players = [player('A', [0, 1, 2, 3]), player('B', [2, 3], [1]), player('C', [3])]
  const clubOf = (personId: string) => (personId === 'A' ? legia : personId === 'B' ? bayern : { ...legia, id: UNKNOWN_CLUB_ID })
  const city = { id: 'waw', name: 'Warszawa' } as BirthCity
  const squad = buildSquadIndex(players, { clubOf }, new Map([['A', city]]))

  it('skład: tylko ci, którzy zagrali; debiut = pierwszy mecz na boisku; bez klubu — bez kraju', () => {
    expect(squad.get(1)?.map((entry) => entry.player.id)).toEqual(['A'])
    expect(squad.get(0)?.[0].debut).toBe(true)
    expect(squad.get(2)?.find((entry) => entry.player.id === 'B')?.debut).toBe(true)
    const noClub = squad.get(3)?.find((entry) => entry.player.id === 'C')
    expect([noClub?.club, noClub?.location, noClub?.debut]).toEqual([null, null, true])
    expect(squadBalance(squad.get(3) ?? [])).toEqual({ polish: 1, foreign: 1, none: 1 })
  })

  it('rodzaje serii i przerywający', () => {
    const lengths = (kind: Parameters<typeof squadHit>[0]) => findStreaks(matches, squadHit(kind, squad)).map((streak) => streak.length)
    expect(lengths('debut')).toEqual([1, 2])
    expect(lengths('noDebut')).toEqual([1])
    expect(lengths('polishClub')).toEqual([4])
    expect(lengths('foreignClub')).toEqual([2])
    expect(lengths('onlyPolish')).toEqual([2])
    expect(lengths('onlyForeign')).toEqual([])
    expect(squadBreakers('onlyPolish', squad.get(2) ?? []).map((entry) => entry.player.id)).toEqual(['B'])
    expect(squadBreakers('noDebut', squad.get(2) ?? []).map((entry) => entry.player.id)).toEqual(['B'])
    const entry = squad.get(2)?.[0]
    expect(entry && [squadGroupKey('club', entry), squadGroupKey('clubCountry', entry), squadGroupKey('birthCity', entry)]).toEqual(['legia', 'fifa:POL', 'waw'])
  })
})
