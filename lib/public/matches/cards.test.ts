import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import {
  decodeMatchSummary,
  type MatchSummaryCardTuple,
  type MatchSummaryDataset,
  type MatchSummaryGoalTuple,
  type MatchSummarySubTuple,
} from '@/lib/public/matches/summary'
import { matchFlow } from '@/lib/public/matches/results'
import {
  addExposure,
  AFTER_ENTRY_BUCKETS,
  cardCountOf,
  cardRecordValue,
  emptyExposure,
  exposureTotals,
  fullStrength,
  matchCards,
  matchAfterEntry,
  matchExposure,
  matchLineupCards,
  matchStrength,
  per90,
  pointsChange,
  sameMinuteComparison,
  substituteCards,
} from '@/lib/public/matches/cards'

const match = (home: number, away: number, extra: Partial<PublicMatch> = {}) =>
  ({ idx: 0, id: 'm0', date: '2020-01-01', status: 'FINISHED', resultType: 'REGULAR_TIME', polandSide: 1, homeGoals: home, awayGoals: away, ...extra }) as PublicMatch

// Gol: [minuta, doliczona, strona, rodzaj, strzelec, asystent, kolejność].
const g = (minute: number, side: 1 | 2, order = 0): MatchSummaryGoalTuple => [minute, 0, side, 0, -1, -1, order]
// Kartka: [minuta, doliczona, strona, rodzaj (0 żółta, 1 druga żółta, 2 czerwona), zawodnik, na boisku (0 wyjściowy,
// 1 zmiennik, 2 poza boiskiem), kolejność, minuta i doliczona minuta wejścia zmiennika]; `extra` — doliczona kartki.
const c = (minute: number | null, side: 1 | 2, kind = 0, onPitch = 0, order = 0, player = 0, entered: number | null = null, extra = 0, enteredExtra = 0): MatchSummaryCardTuple =>
  [minute, extra, side, kind, player, onPitch, order, entered, entered === null ? null : enteredExtra]
// Zmiana: [minuta, doliczona, strona, kto zszedł (0 wyjściowy, 1 zmiennik), kolejność, minuta zejścia wchodzącego].
const s = (minute: number, side: 1 | 2, offRole = 0, exit: number | null = null): MatchSummarySubTuple => [minute, 0, side, offRole, 0, exit]

type Parts = { goals?: MatchSummaryGoalTuple[]; cards?: MatchSummaryCardTuple[]; subs?: MatchSummarySubTuple[]; starters?: [number, number] }
const flowOf = (home: number, away: number, parts: Parts, extra: Partial<PublicMatch> = {}) => {
  const data: MatchSummaryDataset = {
    version: 1,
    people: [['p1', 'Grzegorz', 'Krychowiak', null], ['r1', 'John', 'Smith', null]],
    countries: [],
    matches: [[0, null, null, parts.goals ?? [], [], parts.cards ?? [], parts.subs ?? [], parts.starters ?? [11, 11], null, []]],
  }
  return matchFlow(match(home, away, extra), decodeMatchSummary(data).get(0))!
}

describe('matchCards', () => {
  it('kartki = żółte (z drugą żółtą) + czerwone; strona z perspektywy Polski (Polska gościem)', () => {
    const flow = flowOf(0, 0, { cards: [c(10, 1), c(20, 1, 0), c(55, 1, 1), c(30, 2, 2), c(40, 2)] }, { polandSide: 2 })
    const cards = matchCards(flow)
    expect(cards.rival).toEqual({ cards: 3, yellows: 3, reds: 1 })
    expect(cards.poland).toEqual({ cards: 2, yellows: 1, reds: 1 })
    expect([cardCountOf(flow, 'poland'), cardCountOf(flow, 'rival'), cardCountOf(flow, 'both')]).toEqual([2, 3, 5])
  })
})

describe('matchStrength', () => {
  it('osłabienie: minuty od czerwonej do 90., gole w osłabieniu; gol w tej samej minucie przed kartką — jeszcze 11 na 11', () => {
    const flow = flowOf(1, 2, { goals: [g(20, 1, 1), g(60, 2, 2), g(75, 2, 4)], cards: [c(60, 1, 2, 0, 3)] })
    const strength = matchStrength(flow)!
    expect(strength.short).toEqual({ minutes: 30, scored: 0, conceded: 1 })
    expect(strength.advantage.minutes).toBe(0)
    expect(strength.shortStart?.state).toBe('draw')
    expect([strength.shortStart?.scoreFor, strength.shortStart?.scoreAgainst]).toEqual([1, 1])
    expect(strength.advantageStart).toBeNull()
  })

  it('mecz przerwany (098): osłabienie i 11 na 11 tylko do minuty przerwania', () => {
    const flow = flowOf(0, 2, { goals: [g(57, 2, 1), g(77, 2, 2)], cards: [c(60, 1, 2, 0, 3)] }, { abandonedMinute: 77 })
    expect(matchStrength(flow)?.short).toEqual({ minutes: 17, scored: 0, conceded: 1 })
    expect(fullStrength(flowOf(0, 2, { goals: [g(57, 2), g(77, 2)] }, { abandonedMinute: 77 })).minutes).toBe(77)
  })

  it('przewaga, potem 10 na 10 (czerwona Polaka tylko wyrównuje — nie osłabienie); dogrywka — do 120. minuty', () => {
    const flow = flowOf(2, 0, { goals: [g(40, 1, 2), g(100, 1, 5)], cards: [c(30, 2, 1, 0, 1), c(70, 1, 2, 1, 3)] }, { resultType: 'EXTRA_TIME' })
    const strength = matchStrength(flow)!
    expect(strength.advantage).toEqual({ minutes: 40, scored: 1, conceded: 0 })
    expect(strength.even).toEqual({ minutes: 50, scored: 1, conceded: 0 })
    expect(strength.short.minutes).toBe(0)
    expect(strength.advantageStart?.state).toBe('draw')
    expect(strength.shortStart).toBeNull()
    expect(strength.polishReds).toHaveLength(1)
  })

  it('osłabienie zaczyna się od kartki, po której Polska ma mniej zawodników — druga czerwona Polaka po wyrównaniu', () => {
    const flow = flowOf(1, 1, { goals: [g(10, 1, 1), g(80, 2, 9)], cards: [c(20, 2, 2, 0, 2), c(40, 1, 1, 0, 3), c(60, 1, 2, 0, 5)] })
    const strength = matchStrength(flow)!
    expect(strength.advantageStart?.card.minute).toBe(20)
    expect(strength.shortStart?.card.minute).toBe(60)
    expect(strength.shortStart?.state).toBe('lead')
    expect(strength.short).toEqual({ minutes: 30, scored: 0, conceded: 1 })
  })

  it('czerwona dla zawodnika poza boiskiem nie osłabia; mecz bez czerwonej — null', () => {
    expect(matchStrength(flowOf(0, 0, { cards: [c(80, 1, 2, 2)] }))).toBeNull()
    expect(matchStrength(flowOf(0, 0, { cards: [c(80, 1)] }))).toBeNull()
  })
})

describe('pointsChange', () => {
  it('wynik końcowy wobec wyniku w chwili kartki: prowadzenie → remis −2, remis → zwycięstwo +2, karne = remis', () => {
    const lost = flowOf(1, 1, { goals: [g(10, 1, 1), g(80, 2, 9)], cards: [c(60, 1, 2, 0, 5)] })
    expect(pointsChange(lost, matchStrength(lost)!.shortStart!)).toBe(-2)
    const won = flowOf(1, 0, { goals: [g(70, 1, 9)], cards: [c(50, 2, 2, 0, 5)] })
    expect(pointsChange(won, matchStrength(won)!.advantageStart!)).toBe(2)
    const shootout = flowOf(0, 0, { cards: [c(50, 1, 2, 0, 5)] }, { resultType: 'EXTRA_TIME_AND_PENALTIES' })
    expect(pointsChange(shootout, matchStrength(shootout)!.shortStart!)).toBe(0)
  })

  it('przebieg niepewny (brak gola w danych) — null', () => {
    const flow = flowOf(2, 0, { goals: [g(10, 1, 1)], cards: [c(60, 1, 2, 0, 5)] })
    expect(pointsChange(flow, matchStrength(flow)!.shortStart!)).toBeNull()
  })
})

describe('fullStrength', () => {
  it('11 na 11 — do pierwszej czerwonej, która osłabiła drużynę; gole przed nią; bez czerwonej — cały mecz', () => {
    const flow = flowOf(2, 1, { goals: [g(10, 1, 1), g(55, 2, 3), g(70, 1, 9)], cards: [c(30, 1, 2, 2, 2), c(60, 2, 1, 0, 5)] })
    expect(fullStrength(flow)).toEqual({ minutes: 60, scored: 1, conceded: 1 })
    expect(fullStrength(flowOf(1, 0, { goals: [g(88, 1, 1)] }, { resultType: 'EXTRA_TIME' }))).toEqual({ minutes: 120, scored: 1, conceded: 0 })
    expect(fullStrength(flowOf(0, 0, { cards: [c(90, 2, 2, 0, 5, 0, null, 3)] })).minutes).toBe(90)
  })
})

describe('matchExposure', () => {
  it('minuty wyjściowych i zmienników w przedziałach; kartka zmiennika w końcówce; czerwona skraca minuty', () => {
    const flow = flowOf(0, 0, { subs: [s(60, 1), s(80, 1)], cards: [c(85, 1, 0, 1), c(30, 1), c(88, 1, 2, 0), c(null, 1, 0, 0)] })
    const exposure = matchExposure(flow, true)!
    // 11 × 90 minut − 30 (zmiana w 60.) − 10 (zmiana w 80.) − 2 (czerwona w 88.).
    expect(exposureTotals(exposure.starters)).toEqual({ cards: 3, minutes: 990 - 30 - 10 - 2 })
    expect(exposureTotals(exposure.subs)).toEqual({ cards: 1, minutes: 30 + 10 })
    expect(exposure.subs.minutes).toEqual([0, 0, 0, 0, 15, 25, 0])
    expect(exposure.subs.cards).toEqual([0, 0, 0, 0, 0, 1, 0])
    expect(exposure.starters.noMinute).toBe(1)
    // Rywal: niepełny wyjściowy skład w danych — poza porównaniem.
    expect(matchExposure(flowOf(0, 0, { starters: [11, 9] }), false)).toBeNull()
  })

  it('kartki na 90 minut i porównanie w tych samych minutach', () => {
    const total = emptyExposure()
    addExposure(total, matchExposure(flowOf(0, 0, { subs: [s(60, 1)], cards: [c(70, 1, 0, 0), c(80, 1, 0, 1)] }), true)!)
    expect(per90(1, 90)).toBe(1)
    expect(per90(1, 0)).toBeNull()
    const comparison = sameMinuteComparison(total)
    // Przedział 61–75: wyjściowi 1 kartka na 150 minut, zmiennik 15 minut → 0,1 oczekiwanej; 76–90: 0 kartek wyjściowych.
    expect(comparison.actual).toBe(1)
    expect(comparison.expected).toBeCloseTo(0.1)
  })
})

describe('matchAfterEntry', () => {
  it('minuty zmienników od wejścia w przedziałach; zejście skraca minuty; kartka bez minuty wejścia poza przedziałami', () => {
    const flow = flowOf(0, 0, {
      subs: [s(60, 1), s(80, 1, 0, 85), s(55, 2)],
      cards: [c(64, 1, 0, 1, 1, 0, 60), c(null, 1, 0, 1, 2, 0, 80), c(70, 2, 0, 1, 3, 1, 55)],
    })
    const poland = matchAfterEntry(flow, true)!
    expect(AFTER_ENTRY_BUCKETS.map((bucket) => bucket.label)).toEqual([
      '0–5 min', '6–10 min', '11–15 min', '16–20 min', '21–25 min', '26–30 min', '31–35 min', '36–40 min', '41–45 min', 'Ponad 45 min',
    ])
    // Wejście w 60. → 30 minut: 0–5,5 (5,5), potem po 5 minut, 25,5–30 (4,5); wejście w 80., zejście w 85. → 5 minut
    // w pierwszym przedziale.
    expect(poland.minutes).toEqual([10.5, 5, 5, 5, 5, 4.5, 0, 0, 0, 0])
    expect(poland.cards).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(poland.noMinute).toBe(1)
    expect(matchAfterEntry(flow, false)!.cards).toEqual([0, 0, 1, 0, 0, 0, 0, 0, 0, 0])
    expect(substituteCards(flow).map((item) => [item.card.polish, item.after])).toEqual([[true, 4], [false, 15]])
    // Niepełny wyjściowy skład w danych — poza porównaniem (jak `matchExposure`).
    expect(matchAfterEntry(flowOf(0, 0, { starters: [11, 9] }), false)).toBeNull()
  })
})

describe('matchLineupCards', () => {
  it('pierwszy skład i zmiennicy: występy, występy z kartką (druga żółta — ten sam występ), kartki i minuty gry', () => {
    const flow = flowOf(0, 0, { subs: [s(60, 1), s(80, 1)], cards: [c(30, 1, 0, 0, 1, 0), c(70, 1, 1, 0, 2, 0), c(84, 1, 0, 1, 3, 1, 80)] })
    // 11 × 90 minut − 30 (zmiana w 60.) − 10 (zmiana w 80.) − 20 (druga żółta w 70.).
    expect(matchLineupCards(flow, true)).toEqual({
      starters: { appearances: 11, booked: 1, cards: 2, minutes: 930 },
      subs: { appearances: 2, booked: 1, cards: 1, minutes: 40 },
    })
    expect(matchLineupCards(flow, false)).toEqual({
      starters: { appearances: 11, booked: 0, cards: 0, minutes: 990 },
      subs: { appearances: 0, booked: 0, cards: 0, minutes: 0 },
    })
    expect(matchLineupCards(flowOf(0, 0, { starters: [11, 10] }), false)).toBeNull()
  })
})

describe('cardRecordValue', () => {
  it('najszybsza kartka Polski, najszybsza czerwona rywala, najdłużej w osłabieniu', () => {
    const flow = flowOf(0, 1, { goals: [g(70, 2, 5)], cards: [c(12, 1, 0, 0, 1, 0), c(50, 1, 2, 0, 3, 0), c(65, 2, 2, 0, 4, 1)] })
    expect(cardRecordValue('fastestPoland', flow)).toMatchObject({ text: "12'", value: -1200 })
    expect(cardRecordValue('fastestRedRival', flow)?.text).toBe("65'")
    // Osłabienie 50.–65. (potem 10 na 10).
    expect(cardRecordValue('longestShort', flow)).toMatchObject({ value: 15, text: '15 min' })
    expect(cardRecordValue('total', flow)).toMatchObject({ value: 3, detail: 'Polska 2, rywal 1' })
    expect(cardRecordValue('rival', flowOf(0, 0, {}))).toBeNull()
  })

  it('najwięcej czerwonych Polaków — przy tej samej liczbie więcej kartek Polski; w dopisku ukarani', () => {
    const flow = flowOf(0, 1, { cards: [c(12, 1, 0), c(50, 1, 2), c(65, 2, 2, 0, 0, 1)] })
    expect(cardRecordValue('redsPoland', flow)).toMatchObject({ value: 102, text: '1', detail: 'G. Krychowiak' })
    expect(cardRecordValue('redsPoland', flowOf(0, 0, { cards: [c(65, 2, 2, 0, 0, 1)] }))).toBeNull()
  })

  it('najszybsza kartka zmiennika Polski — najmniej minut od wejścia, nie najwcześniejsza minuta meczu', () => {
    const flow = flowOf(0, 0, { cards: [c(64, 1, 0, 1, 1, 0, 60), c(88, 1, 0, 1, 2, 0, 86), c(47, 2, 0, 1, 3, 1, 46)] })
    expect(cardRecordValue('fastestSub', flow)).toMatchObject({ value: -2, text: '2 min', detail: "G. Krychowiak (żółta) — wszedł 86', kartka 88'" })
    expect(cardRecordValue('fastestSub', flowOf(0, 0, { cards: [c(47, 2, 0, 1, 3, 1, 46)] }))).toBeNull()
    // Wejście i kartka w tej samej minucie meczu (90+1 i 90+4) — czas z doliczonych minut, nie 0.
    const stoppage = flowOf(0, 0, { cards: [c(90, 1, 0, 1, 1, 0, 90, 4, 1)] })
    expect(cardRecordValue('fastestSub', stoppage)).toMatchObject({ text: '3 min', detail: "G. Krychowiak (żółta) — wszedł 90+1', kartka 90+4'" })
  })
})
