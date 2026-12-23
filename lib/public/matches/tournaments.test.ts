import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { tournamentOf, tournamentYears } from '@/lib/public/matches/tournaments'

const match = (idx: number, date: string, fields: Partial<PublicMatch> = {}): PublicMatch =>
  ({
    idx, id: `m${idx}`, date, year: Number(date.slice(0, 4)), status: 'FINISHED', resultType: 'REGULAR_TIME', polandSide: 1,
    homeGoals: 1, awayGoals: 0, finalScore: '1:0', isStatsMatch: true, homeTeamName: 'Polska', awayTeamName: `Rywal ${idx}`,
    competitionName: 'Towarzyski', competitionKey: 'FRIENDLY', stageKey: 'TOURNAMENT', editionYear: null, ...fields,
  }) as PublicMatch

const worldCup = (idx: number, date: string, fields: Partial<PublicMatch> = {}) =>
  match(idx, date, { competitionName: 'Mistrzostwa Świata', competitionKey: 'WORLD_CUP', stageKey: 'TOURNAMENT', editionYear: Number(date.slice(0, 4)), ...fields })

describe('znaczniki turniejów', () => {
  it('turniej finałowy MŚ / ME i IO; bez eliminacji, baraży, Ligi Narodów i towarzyskich', () => {
    expect(tournamentOf(worldCup(1, '2018-06-19'))).toEqual({ kind: 'WORLD_CUP', name: 'MŚ 2018' })
    expect(tournamentOf(worldCup(2, '2017-10-08', { stageKey: 'QUALIFIERS' }))).toBeNull()
    expect(tournamentOf(worldCup(3, '2021-11-24', { stageKey: 'PLAYOFFS', editionYear: 2022 }))).toBeNull()
    expect(tournamentOf(match(4, '2024-09-05', { competitionName: 'Liga Narodów', competitionKey: 'NATIONS_LEAGUE', editionYear: 2024 }))).toBeNull()
    expect(tournamentOf(match(5, '2024-06-03'))).toBeNull()
    expect(tournamentOf(match(6, '1972-09-10', { competitionName: 'Igrzyska Olimpijskie', competitionKey: 'OTHER' }))).toEqual({ kind: 'OLYMPICS', name: 'IO 1972' })
  })

  it('Euro 2020 w roku meczów (2021) pod nazwą edycji; bilans i kolejność MŚ, ME, IO', () => {
    const euro = (idx: number, date: string, home: number, away: number) =>
      match(idx, date, { competitionName: 'Mistrzostwa Europy', competitionKey: 'EURO', stageKey: 'TOURNAMENT', editionYear: 2020, homeGoals: home, awayGoals: away, finalScore: `${home}:${away}` })
    const marks = tournamentYears([
      euro(1, '2021-06-14', 1, 2),
      euro(2, '2021-06-19', 1, 1),
      euro(3, '2021-06-23', 2, 3),
      worldCup(4, '2018-06-19', { homeGoals: 1, awayGoals: 2, finalScore: '1:2' }),
      worldCup(5, '2018-06-28', { homeGoals: 1, awayGoals: 0, finalScore: '1:0' }),
      worldCup(6, '2017-10-08', { stageKey: 'QUALIFIERS' }),
      match(7, '2021-09-02'),
    ])
    expect([...marks.keys()].sort()).toEqual([2018, 2021])
    expect(marks.get(2021)?.lines).toEqual(['ME 2020 — turniej finałowy: 3 mecze (0-1-2)'])
    expect(marks.get(2018)?.lines).toEqual(['MŚ 2018 — turniej finałowy: 2 mecze (1-0-1)'])
  })

  it('pomija mecze zaplanowane, bez wyniku, bez Polski i nieliczone do statystyk', () => {
    const marks = tournamentYears([
      worldCup(1, '2026-06-14', { status: 'SCHEDULED', finalScore: null }),
      worldCup(2, '2026-06-18', { polandSide: 0 }),
      worldCup(3, '2026-06-22', { isStatsMatch: false }),
    ])
    expect(marks.size).toBe(0)
  })
})
