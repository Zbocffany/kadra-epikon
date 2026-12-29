import { describe, expect, it } from 'vitest'
import type { PublicMatch, PublicResultType } from '@/lib/public/matches/catalog'
import { decodeMatchSummary, type MatchSummaryDataset, type MatchSummaryGoalTuple, type MatchSummaryMissTuple } from '@/lib/public/matches/summary'
import { matchFlow, type MatchFlow } from '@/lib/public/matches/results'
import {
  compareByResult,
  penaltyEvents,
  perMatch,
  polandScore,
  resultRecords,
  rivalGoalKinds,
  rivalGoalStats,
  rivalPenaltyStats,
  shootoutOutcome,
} from '@/lib/public/countries/goals'

type MatchOptions = { side?: 1 | 2; result?: PublicResultType; shootout?: [number, number] }

// Mecz Polski: wynik jako gospodarz-gość, Polska gospodarzem (strona 1) albo gościem (strona 2).
function m(idx: number, date: string, home: number | null, away: number | null, options: MatchOptions = {}): PublicMatch {
  return {
    idx,
    id: `m${idx}`,
    date,
    year: Number(date.slice(0, 4)),
    status: 'FINISHED',
    resultType: options.result ?? 'REGULAR_TIME',
    polandSide: options.side ?? 1,
    homeGoals: home,
    awayGoals: away,
    homeShootoutGoals: options.shootout?.[0] ?? null,
    awayShootoutGoals: options.shootout?.[1] ?? null,
    finalScore: home === null || away === null ? null : `${home}:${away}`,
  } as PublicMatch
}

// Gol: [minuta, doliczona, strona, rodzaj (0 gol, 1 karny, 2 samobójczy), strzelec, asystent, kolejność].
const g = (minute: number, side: 1 | 2, scorer: number, kind = 0, order = 0): MatchSummaryGoalTuple => [minute, 0, side, kind, scorer, -1, order]
// Niewykorzystany karny: [minuta, doliczona, strona wykonawcy, rodzaj (0 obroniony, 1 chybiony), wykonawca, bramkarz, kolejność].
const miss = (minute: number, side: 1 | 2, taker: number, kind: 0 | 1, keeper = -1, order = 0): MatchSummaryMissTuple => [minute, 0, side, kind, taker, keeper, order]

const PEOPLE: MatchSummaryDataset['people'] = [
  ['p1', 'Robert', 'Lewandowski', null],
  ['p2', 'Piotr', 'Zieliński', null],
  ['r1', 'John', 'Smith', null],
  ['k1', 'Jan', 'Bramkarz', null],
]

function flowsOf(entries: Array<[PublicMatch, MatchSummaryGoalTuple[], MatchSummaryMissTuple[]]>): Map<number, MatchFlow> {
  const data: MatchSummaryDataset = {
    version: 1,
    people: PEOPLE,
    countries: [],
    matches: entries.map(([match, goals, misses]) => [match.idx, null, null, goals, misses, [], [], [11, 11], null, []]),
  }
  const summaries = decodeMatchSummary(data)
  const flows = new Map<number, MatchFlow>()
  for (const [match] of entries) {
    const flow = matchFlow(match, summaries.get(match.idx))
    if (flow) flows.set(match.idx, flow)
  }
  return flows
}

describe('Rywale → Bramki: bramki z rywalem', () => {
  const matches = [
    m(0, '2000-01-01', 2, 0),
    // Polska gościem: 1:3 = Polska 3, rywal 1.
    m(1, '2001-01-01', 1, 3, { side: 2 }),
    m(2, '2002-01-01', 0, 0),
    m(3, '2003-01-01', 0, 2),
    // Bez wyniku w danych — liczy się do meczów, nie do średnich.
    m(4, '2004-01-01', null, null),
  ]

  it('wynik od strony Polski', () => {
    expect(matches.map(polandScore)).toEqual([[2, 0], [3, 1], [0, 0], [0, 2], null])
  })

  it('zdobyte, stracone, czyste konta i mecze bez gola; średnie z meczów z wynikiem', () => {
    const stats = rivalGoalStats(matches)
    expect(stats).toEqual({ matches: 5, scoredMatches: 4, scored: 5, conceded: 3, cleanSheets: 2, blanks: 2 })
    expect(perMatch(stats.scored, stats)).toBe(1.25)
    expect(perMatch(stats.cleanSheets, stats)).toBe(0.5)
    expect(perMatch(1, rivalGoalStats([]))).toBeNull()
  })

  it('rodzaje goli obu drużyn — samobójczy dla drużyny, której go zaliczono', () => {
    const match = m(10, '2010-01-01', 3, 2)
    const flows = flowsOf([[match, [g(5, 1, 0), g(10, 1, 1, 1), g(20, 2, 2), g(30, 1, 2, 2), g(40, 2, 0, 2)], []]])
    expect(rivalGoalKinds([match, m(11, '2011-01-01', 1, 0)], flows)).toEqual({
      poland: { play: 1, penalty: 1, own: 1 },
      rival: { play: 1, penalty: 0, own: 1 },
    })
  })
})

describe('Rywale → Bramki: najwyższe wyniki', () => {
  it('najwyższe zwycięstwo, porażka i najwięcej goli; ex aequo od najnowszego', () => {
    const matches = [
      m(0, '1990-01-01', 3, 0),
      m(1, '1995-01-01', 0, 3, { side: 2 }),
      m(2, '1998-01-01', 4, 1),
      m(3, '2000-01-01', 1, 4),
      m(4, '2005-01-01', 2, 2),
      m(5, '2010-01-01', 0, 3),
    ]
    const records = resultRecords(matches)
    // 4:1 (różnica 3, więcej goli) przed 3:0; 3:0 dwa razy (1990 i 1995 — Polska gościem).
    expect(records.win?.score).toEqual([4, 1])
    expect(records.win?.matches.map((match) => match.idx)).toEqual([2])
    // 1:4 (więcej straconych) przed 0:3.
    expect(records.loss?.score).toEqual([1, 4])
    // Najwięcej goli: 5 w dwóch meczach (4:1, 1:4) — od najnowszego.
    expect(records.total?.matches.map((match) => match.idx)).toEqual([3, 2])
    expect(resultRecords([m(9, '2020-01-01', 3, 0), m(8, '2021-01-01', 0, 3, { side: 2 })]).win?.matches.map((match) => match.idx)).toEqual([8, 9])
  })

  it('bez zwycięstwa i bez porażki — brak; 0:0 nie jest „najwięcej goli”', () => {
    expect(resultRecords([m(0, '2000-01-01', 0, 0)])).toEqual({ win: null, loss: null, total: null })
  })

  it('kolejność rozwinięcia: od najwyższego zwycięstwa do najwyższej porażki', () => {
    const matches = [m(0, '2000-01-01', 1, 1), m(1, '2001-01-01', 3, 0), m(2, '2002-01-01', 0, 3), m(3, '2003-01-01', 4, 1), m(4, '2004-01-01', 1, 4), m(5, '2005-01-01', 0, 0), m(6, '2006-01-01', null, null)]
    expect([...matches].sort(compareByResult).map((match) => match.finalScore ?? '–')).toEqual(['4:1', '3:0', '1:1', '0:0', '0:3', '1:4', '–'])
  })
})

describe('Rywale → Bramki: karne, dogrywki, serie', () => {
  it('karne obu drużyn (obronione i chybione), dogrywki i serie od strony Polski', () => {
    const penalties = m(0, '2000-01-01', 2, 1)
    const shootoutWon = m(1, '2016-06-25', 1, 1, { side: 2, result: 'EXTRA_TIME_AND_PENALTIES', shootout: [4, 5] })
    const shootoutLost = m(2, '2016-06-30', 1, 1, { result: 'EXTRA_TIME_AND_PENALTIES', shootout: [3, 5] })
    const golden = m(3, '2001-01-01', 2, 1, { result: 'GOLDEN_GOAL' })
    const plain = m(4, '2002-01-01', 1, 0)
    const flows = flowsOf([
      [penalties, [g(10, 1, 0, 1), g(50, 2, 2, 1), g(70, 1, 1)], [miss(30, 1, 1, 0, 3), miss(80, 2, 2, 1)]],
      [shootoutWon, [g(10, 1, 2), g(60, 2, 0)], []],
      [shootoutLost, [g(10, 1, 0), g(60, 2, 2)], []],
      [golden, [g(10, 1, 0), g(20, 2, 2), g(100, 1, 1)], []],
      [plain, [g(10, 1, 0)], []],
    ])
    const stats = rivalPenaltyStats([penalties, shootoutWon, shootoutLost, golden, plain], flows)
    expect(stats.poland).toEqual({ scored: 1, taken: 2, saved: 1, missed: 0 })
    expect(stats.rival).toEqual({ scored: 1, taken: 2, saved: 0, missed: 1 })
    expect(stats.extraTime).toBe(3)
    expect([stats.shootoutsWon, stats.shootoutsLost]).toEqual([1, 1])
    expect(stats.matches.map((match) => match.idx)).toEqual([0, 1, 2, 3])
    expect([shootoutWon, shootoutLost, plain].map(shootoutOutcome)).toEqual(['W', 'L', null])
  })

  it('karne meczu po kolei: wykonawca, minuta, obroniony z bramkarzem', () => {
    const match = m(0, '2000-01-01', 1, 1)
    const flows = flowsOf([[match, [g(50, 2, 2, 1, 2), g(10, 1, 0, 1, 1)], [miss(50, 1, 1, 0, 3, 3)]]])
    const events = penaltyEvents(flows.get(0) as MatchFlow)
    expect(events.map((event) => `${event.minute} ${event.taker?.last_name} ${event.polish ? 'PL' : 'R'} ${event.scored ? '✓' : `✗ ${event.miss}`}${event.keeper ? ` ${event.keeper.last_name}` : ''}`)).toEqual([
      '10 Lewandowski PL ✓',
      '50 Smith R ✓',
      '50 Zieliński PL ✗ saved Bramkarz',
    ])
  })
})
