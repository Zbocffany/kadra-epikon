import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { CountryRow } from '@/lib/public/countries/countries'
import { decodeMatchSummary, type MatchSummaryDataset, type MatchSummaryGoalTuple } from '@/lib/public/matches/summary'
import { matchFlow, type MatchFlow } from '@/lib/public/matches/results'
import type { PlayerRow, PublicPlayer } from '@/lib/public/players/players'
import { bestPairs, comparePairs, pairsByRow, playerPairs, rivalScorers, rivalTeamOf } from '@/lib/public/countries/players'

// Mecz Polski (Polska gospodarzem — strona 1, albo gościem — 2); rywal z dnia meczu: nazwa i kod FIFA.
function m(idx: number, date: string, home: number, away: number, rival: [string, string], side: 1 | 2 = 1): PublicMatch {
  return {
    idx,
    id: `m${idx}`,
    date,
    time: null,
    year: Number(date.slice(0, 4)),
    status: 'FINISHED',
    resultType: 'REGULAR_TIME',
    polandSide: side,
    homeGoals: home,
    awayGoals: away,
    homeShootoutGoals: null,
    awayShootoutGoals: null,
    finalScore: `${home}:${away}`,
    homeTeamName: side === 1 ? 'Polska' : rival[0],
    awayTeamName: side === 1 ? rival[0] : 'Polska',
    homeFifa: side === 1 ? 'POL' : rival[1],
    awayFifa: side === 1 ? rival[1] : 'POL',
    opponentCountryName: rival[0],
  } as PublicMatch
}

const USSR: [string, string] = ['ZSRR', 'URS']
const RUSSIA: [string, string] = ['Rosja', 'RUS']
const ENGLAND: [string, string] = ['Anglia', 'ENG']

const m1 = m(1, '1985-05-01', 1, 0, USSR)
const m2 = m(2, '1998-06-01', 2, 0, RUSSIA, 2)
const m3 = m(3, '2010-09-01', 1, 1, RUSSIA)
const m4 = m(4, '2012-10-01', 0, 2, ENGLAND)

const row = (key: string, name: string, matches: PublicMatch[]) => ({ key, name, fifa: null, predecessors: [], parts: [], matches, stats: { matches: matches.length } }) as unknown as CountryRow
const ROWS = [row('rus', 'Rosja', [m1, m2, m3]), row('eng', 'Anglia', [m4])]

function player(id: string, last: string, polish: boolean, rows: Array<[PublicMatch, number, number, boolean?]>): PublicPlayer {
  return {
    id,
    first_name: 'Jan',
    last_name: last,
    nickname: null,
    rows: rows.map(([match, goals, assists, played = true]) => ({ match, goals, assists, played, isPolandPlayer: polish }) as PlayerRow),
  } as PublicPlayer
}

describe('playerPairs', () => {
  it('łączy mecze zawodnika z wierszem rywala (dawne państwo u następcy), bez samej ławki', () => {
    const a = player('a', 'Alfa', true, [[m3, 1, 0], [m1, 2, 1], [m2, 0, 0, false], [m4, 0, 1]])
    const pairs = playerPairs([a], ROWS, true)
    const russia = pairs.find((pair) => pair.row.key === 'rus')!
    expect(russia.rows.map((item) => item.match.idx)).toEqual([1, 3])
    expect([russia.goals, russia.assists, russia.wins, russia.draws, russia.losses]).toEqual([3, 1, 1, 1, 0])
    expect(russia.teams.map((team) => team.name)).toEqual(['ZSRR', 'Rosja'])
    const england = pairs.find((pair) => pair.row.key === 'eng')!
    expect([england.goals, england.assists, england.losses]).toEqual([0, 1, 1])
  })

  it('zawodnicy rywala — bilans Polski, tylko występy drużyny przeciwnej', () => {
    const r = player('r', 'Rywal', false, [[m2, 2, 0], [m3, 1, 0]])
    const pl = player('p', 'Polak', true, [[m2, 0, 0]])
    const pairs = playerPairs([r, pl], ROWS, false)
    expect(pairs).toHaveLength(1)
    expect([pairs[0].goals, pairs[0].wins, pairs[0].draws, pairs[0].losses]).toEqual([3, 0, 1, 1])
    expect(rivalTeamOf(m2)).toEqual({ name: 'Rosja', fifa: 'RUS' })
  })

  it('wiersz miejsca (Miasta i stadiony → Zawodnicy): pary zawodnik i miasto, flagi rywali z dnia meczu', () => {
    // Te same mecze w dwóch miastach — wiersz to miejsce (nie rywal), drużyny rywali różne.
    const places = [
      { key: 'waw', name: 'Warszawa', matches: [m1, m4] },
      { key: 'mos', name: 'Moskwa', matches: [m2, m3] },
    ]
    const a = player('a', 'Alfa', true, [[m1, 1, 0], [m4, 0, 0], [m3, 2, 0]])
    const pairs = playerPairs([a], places, true)
    expect(pairs.map((pair) => [pair.key, pair.rows.length, pair.goals])).toEqual([['a|waw', 2, 1], ['a|mos', 1, 2]])
    expect(pairs[0].row.name).toBe('Warszawa')
    const r = player('r', 'Rywal', false, [[m1, 1, 0], [m4, 1, 0]])
    expect(playerPairs([r], places, false)[0].teams.map((team) => team.name)).toEqual(['ZSRR', 'Anglia'])
    expect(pairsByRow(pairs).get('mos')?.map((pair) => pair.player.id)).toEqual(['a'])
  })

  it('rekordy listy i pary według rywala', () => {
    const a = player('a', 'Alfa', true, [[m1, 2, 0], [m3, 0, 0], [m4, 2, 0]])
    const b = player('b', 'Beta', true, [[m1, 0, 0], [m2, 0, 0], [m3, 0, 0]])
    const pairs = playerPairs([a, b], ROWS, true)
    const goals = bestPairs(pairs, (pair) => pair.goals)!
    expect(goals.value).toBe(2)
    expect(goals.pairs.map((pair) => pair.key)).toEqual(['a|rus', 'a|eng'])
    expect(bestPairs(pairs, (pair) => pair.rows.length)?.pairs.map((pair) => pair.key)).toEqual(['b|rus'])
    expect(pairsByRow(pairs).get('rus')?.length).toBe(2)
  })

  it('sortowanie par: przy tych samych golach wyżej mniej meczów; Mecze — przy remisie więcej goli', () => {
    const a = player('a', 'Alfa', true, [[m1, 2, 0], [m3, 0, 0], [m4, 2, 0]])
    const b = player('b', 'Beta', true, [[m1, 0, 0], [m2, 0, 0], [m3, 0, 0]])
    const pairs = playerPairs([a, b], ROWS, true)
    expect([...pairs].sort(comparePairs('goals', 'desc')).map((pair) => pair.key)).toEqual(['a|eng', 'a|rus', 'b|rus'])
    expect([...pairs].sort(comparePairs('matches', 'desc')).map((pair) => pair.key)).toEqual(['b|rus', 'a|rus', 'a|eng'])
    expect([...pairs].sort(comparePairs('matches', 'asc')).map((pair) => pair.key)).toEqual(['a|eng', 'a|rus', 'b|rus'])
  })
})

describe('rivalScorers', () => {
  it('gole zawodników rywala bez samobójczych, od największej liczby', () => {
    const g = (minute: number, side: 1 | 2, scorer: number, kind = 0): MatchSummaryGoalTuple => [minute, 0, side, kind, scorer, -1, 0]
    const data: MatchSummaryDataset = {
      version: 1,
      people: [['r1', 'Jan', 'Smith', null], ['r2', 'Tom', 'Brown', null], ['p1', 'Robert', 'Lewandowski', null]],
      countries: [],
      matches: [
        [2, null, null, [g(10, 1, 0), g(20, 1, 0)], [], [], [], [11, 11], null, []],
        [4, null, null, [g(30, 2, 1), g(40, 2, 2, 2), g(50, 1, 2)], [], [], [], [11, 11], null, []],
      ],
    }
    const summaries = decodeMatchSummary(data)
    const flows = new Map<number, MatchFlow>()
    for (const match of [m2, m4]) {
      const flow = matchFlow(match, summaries.get(match.idx))
      if (flow) flows.set(match.idx, flow)
    }
    // m2: Polska gościem (strona 2) — gole gospodarza to gole Rosji; m4: Polska gospodarzem — gol strony 2 to Anglia,
    // samobójczy Polaka dla strony 2 (pominięty), gol strony 1 — Polski.
    expect(rivalScorers([m2, m4], flows).map((entry) => [entry.person.last_name, entry.goals])).toEqual([['Smith', 2], ['Brown', 1]])
  })
})
