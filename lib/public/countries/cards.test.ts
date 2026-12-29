import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { decodeMatchSummary, type MatchSummaryCardTuple, type MatchSummaryDataset } from '@/lib/public/matches/summary'
import { matchFlow, type MatchFlow } from '@/lib/public/matches/results'
import {
  bookedPlayers,
  cardMatches,
  cardsPerMatch,
  mostCards,
  redCardOutcomes,
  redCards,
  rivalCardStats,
} from '@/lib/public/countries/cards'

// Mecz Polski (Polska gospodarzem — strona 1).
function m(idx: number, date: string, home: number, away: number): PublicMatch {
  return {
    idx,
    id: `m${idx}`,
    date,
    year: Number(date.slice(0, 4)),
    status: 'FINISHED',
    resultType: 'REGULAR_TIME',
    polandSide: 1,
    homeGoals: home,
    awayGoals: away,
    homeShootoutGoals: null,
    awayShootoutGoals: null,
    finalScore: `${home}:${away}`,
  } as PublicMatch
}

// Kartka: [minuta, doliczona, strona, rodzaj (0 żółta, 1 druga żółta, 2 czerwona), zawodnik, na boisku, kolejność].
const card = (minute: number, side: 1 | 2, player: number, kind: 0 | 1 | 2 = 0, order = 0): MatchSummaryCardTuple => [minute, 0, side, kind, player, 0, order, null, null]

const PEOPLE: MatchSummaryDataset['people'] = [
  ['p1', 'Tomasz', 'Hajto', null],
  ['p2', 'Jacek', 'Bąk', null],
  ['r1', 'John', 'Smith', null],
]

function flowsOf(entries: Array<[PublicMatch, MatchSummaryCardTuple[]]>): Map<number, MatchFlow> {
  const data: MatchSummaryDataset = {
    version: 1,
    people: PEOPLE,
    countries: [],
    matches: entries.map(([match, cards]) => [match.idx, null, null, [], [], cards, [], [11, 11], null, []]),
  }
  const summaries = decodeMatchSummary(data)
  const flows = new Map<number, MatchFlow>()
  for (const [match] of entries) {
    const flow = matchFlow(match, summaries.get(match.idx))
    if (flow) flows.set(match.idx, flow)
  }
  return flows
}

describe('Rywale → Kartki', () => {
  const old = m(0, '1966-05-01', 1, 0)
  const a = m(1, '1998-01-01', 2, 1)
  const b = m(2, '2001-01-01', 0, 1)
  const c = m(3, '2005-01-01', 1, 1)
  const noFlow = m(4, '2010-01-01', 3, 0)
  const flows = flowsOf([
    [old, []],
    // Hajto: żółta i druga żółta (czerwona), Bąk żółta; rywal — dwie żółte.
    [a, [card(20, 1, 0), card(30, 2, 2), card(60, 1, 0, 1), card(70, 1, 1), card(80, 2, 2)]],
    // Bez kartki Polski; rywal — bezpośrednia czerwona.
    [b, [card(50, 2, 2, 2)]],
    // Hajto żółta, rywal żółta.
    [c, [card(10, 1, 0), card(15, 2, 2)]],
  ])

  it('mecze z kartkami: od 31 maja 1970 r. i z przebiegiem', () => {
    expect(cardMatches([old, a, b, c, noFlow], flows).map((match) => match.idx)).toEqual([1, 2, 3])
    expect(cardMatches([a], null)).toEqual([])
  })

  it('kartki obu drużyn, mecze bez kartki i z czerwoną; druga żółta to żółta i czerwona', () => {
    const stats = rivalCardStats(cardMatches([old, a, b, c, noFlow], flows), flows)
    expect(stats).toEqual({
      matches: 3,
      poland: { cards: 4, yellows: 4, reds: 1 },
      rival: { cards: 4, yellows: 3, reds: 1 },
      polandClean: 1,
      rivalClean: 0,
      polandRedMatches: 1,
      rivalRedMatches: 1,
      redMatches: 2,
    })
    expect(cardsPerMatch(stats.poland.cards, stats)).toBeCloseTo(4 / 3)
    expect(cardsPerMatch(1, { matches: 0 })).toBeNull()
  })

  it('najwięcej kartek w meczu: razem, Polski, rywala; ex aequo od najnowszego, zero to brak', () => {
    const records = mostCards([a, b, c], flows)
    expect([records.total?.value, records.total?.matches.map((match) => match.idx)]).toEqual([5, [1]])
    expect([records.poland?.value, records.poland?.matches.map((match) => match.idx)]).toEqual([3, [1]])
    // Rywal: 2 kartki w meczu a; po 1 w b i c.
    expect([records.rival?.value, records.rival?.matches.map((match) => match.idx)]).toEqual([2, [1]])
    const ties = mostCards([b, c], flows)
    expect(ties.rival?.matches.map((match) => match.idx)).toEqual([3, 2])
    expect(mostCards([b], flows).poland).toBeNull()
  })

  it('ukarani zawodnicy od największej liczby kartek; czerwone kartki i bilans przy czerwonej', () => {
    const polish = bookedPlayers([a, b, c], flows, true)
    expect(polish.map((entry) => [entry.player.last_name, entry.cards, entry.reds])).toEqual([['Hajto', 3, 1], ['Bąk', 1, 0]])
    expect(bookedPlayers([a, b, c], flows, false).map((entry) => [entry.player.last_name, entry.cards, entry.reds])).toEqual([['Smith', 4, 1]])
    expect(redCards(flows.get(a.idx)!).map((entry) => [entry.player?.last_name, entry.kind])).toEqual([['Hajto', 'second']])
    // Czerwona Polaka w wygranym 2:1, czerwona rywala w przegranym 0:1.
    expect(redCardOutcomes([a, b, c], flows)).toEqual({ poland: { W: 1, D: 0, L: 0 }, rival: { W: 0, D: 0, L: 1 } })
  })
})
