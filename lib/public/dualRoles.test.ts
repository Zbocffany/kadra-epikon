import { describe, expect, it } from 'vitest'
import { alsoCoachCountries, alsoPlayerCountries, dualTally } from '@/lib/public/dualRoles'
import type { PublicPersonBase } from '@/lib/public/people'

const person = (patch: Partial<PublicPersonBase>): PublicPersonBase => ({
  id: 'x',
  first_name: 'Jan',
  last_name: 'Kowalski',
  nickname: null,
  birth_date: null,
  death_date: null,
  birth_country_name: null,
  birth_country_fifa_code: null,
  birth_country_current_name: null,
  birth_country_current_fifa_code: null,
  represented_country_names: [],
  represented_country_fifa_codes: [],
  coached_country_names: [],
  coached_country_fifa_codes: [],
  roles: [],
  ...patch,
})

const played = (idx: number, outcome: 'W' | 'D' | 'L' | null, goals = 0, isPlayed = true) => ({ match: { idx }, outcome, goals, played: isPlayed })
const coached = (idx: number, outcome: 'W' | 'D' | 'L' | null) => ({ match: { idx }, outcome })

describe('dualRoles — kraje po tej samej stronie', () => {
  it('piłkarz Polski, który prowadził Polskę: T tylko w trybie Polska', () => {
    const urban = person({ roles: ['PLAYER', 'COACH'], coached_country_names: ['Polska'], coached_country_fifa_codes: ['POL'] })
    expect(alsoCoachCountries(urban, 'poland')).toEqual([{ name: 'Polska', fifa: 'POL' }])
    expect(alsoCoachCountries(urban, 'rivals')).toEqual([])
  })

  it('rywal, który prowadził rywala Polski: T w trybie Rywale, z krajami', () => {
    const coach = person({ roles: ['PLAYER', 'COACH'], coached_country_names: ['Francja'], coached_country_fifa_codes: ['FRA'] })
    expect(alsoCoachCountries(coach, 'rivals')).toEqual([{ name: 'Francja', fifa: 'FRA' }])
    expect(alsoCoachCountries(coach, 'poland')).toEqual([])
  })

  it('bez roli w danych — bez znaczka, nawet z krajem', () => {
    const coachOnly = person({ roles: ['COACH'], represented_country_names: ['Holandia'], represented_country_fifa_codes: ['NED'] })
    expect(alsoPlayerCountries(coachOnly, 'rivals')).toEqual([])
    const player = person({ roles: ['PLAYER', 'COACH'], represented_country_names: ['Polska'], represented_country_fifa_codes: [null] })
    // Brak kodu FIFA — rozpoznanie po nazwie.
    expect(alsoPlayerCountries(player, 'poland')).toEqual([{ name: 'Polska', fifa: null }])
  })
})

describe('dualRoles — liczby', () => {
  it('piłkarz: tylko zagrane mecze; trener: każdy; łącznie każdy mecz raz', () => {
    const tally = dualTally(
      [played(1, 'W', 2), played(2, 'D', 0), played(3, 'L', 1, false), played(4, 'L', 1)],
      [coached(4, 'L'), coached(5, 'W'), coached(6, 'W')],
    )
    expect(tally.player).toMatchObject({ matches: 3, goals: 3, wins: 1, draws: 1, losses: 1 })
    expect(tally.player.pointsPerMatch).toBeCloseTo(4 / 3)
    expect(tally.coach).toMatchObject({ matches: 3, goals: 0, wins: 2, draws: 0, losses: 1 })
    expect(tally.coach.pointsPerMatch).toBeCloseTo(2)
    // Mecz 4 — zagrał i prowadził: jeden mecz łącznie.
    expect(tally.total).toMatchObject({ matches: 5, goals: 3, wins: 3, draws: 1, losses: 1 })
    expect(tally.total.pointsPerMatch).toBeCloseTo(10 / 5)
  })

  it('brak meczów w roli — Pkt/mecz null', () => {
    const tally = dualTally([played(1, 'W')], [])
    expect(tally.coach).toMatchObject({ matches: 0, pointsPerMatch: null })
    expect(tally.total.matches).toBe(1)
  })
})
