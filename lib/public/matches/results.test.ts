import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { decodeMatchSummary, formatGoalMinute, type MatchSummaryDataset, type MatchSummaryGoalTuple, type MatchSummaryMissTuple } from '@/lib/public/matches/summary'
import { firstGoalSide, flowBalance, isSwing, lateGained, matchFlow, matchFlows } from '@/lib/public/matches/results'

// Mecz — tylko pola używane przez przebieg. `polandSide` 1 = Polska gospodarzem.
const match = (idx: number, home: number, away: number, extra: Partial<PublicMatch> = {}) =>
  ({
    idx,
    id: `m${idx}`,
    date: '2020-01-01',
    status: 'FINISHED',
    resultType: 'REGULAR_TIME',
    polandSide: 1,
    homeGoals: home,
    awayGoals: away,
    ...extra,
  }) as PublicMatch

// Gol: [minuta, doliczona, strona (1 gospodarz, 2 gość), rodzaj, strzelec, asystent, kolejność].
const g = (minute: number, side: 1 | 2, extra = 0, kind = 0, scorer = 0, assist = -1): MatchSummaryGoalTuple => [minute, extra, side, kind, scorer, assist, 0]

// Mecz: [idx, do przerwy gospodarz, gość, gole, niewykorzystane karne (domyślnie brak)].
type MatchRow = [number, number | null, number | null, MatchSummaryGoalTuple[], MatchSummaryMissTuple[]?]
const dataset = (matches: MatchRow[]): MatchSummaryDataset => ({
  version: 1,
  people: [['p1', 'Robert', 'Lewandowski', null], ['p2', 'Piotr', 'Zieliński', null], ['k1', 'Gianluigi', 'Buffon', null]],
  countries: [],
  matches: matches.map(([idx, htHome, htAway, goals, misses]): MatchSummaryDataset['matches'][number] => [idx, htHome, htAway, goals, misses ?? [], [], [], [11, 11], null, []]),
})

describe('decodeMatchSummary', () => {
  it('gole po kolei ze strzelcem i rodzajem; dekodowanie raz na obiekt zbioru', () => {
    const data = dataset([[0, 1, 0, [g(12, 1, 0, 1, 0), g(80, 2, 0, 2, -1)]]])
    const decoded = decodeMatchSummary(data)
    expect(decoded.get(0)?.goals.map((goal) => [goal.kind, goal.scorer?.last_name ?? null])).toEqual([['penalty', 'Lewandowski'], ['own', null]])
    expect(decodeMatchSummary(data)).toBe(decoded)
    expect(decoded.get(0)?.goals.map((goal) => goal.assist)).toEqual([null, null])
    expect(formatGoalMinute({ minute: 45, extra: 2 })).toBe("45+2'")
    expect(formatGoalMinute({ minute: null, extra: 0 })).toBe('–')
  })
})

describe('decodeMatchSummary — format 2 (094)', () => {
  it('asystent przy golu; niewykorzystane karne z wykonawcą i bramkarzem; przebieg z karnymi Polski i rywala', () => {
    const data = dataset([[0, 1, 0, [g(30, 1, 0, 0, 0, 1)], [[20, 0, 2, 0, 1, 2, 0], [70, 0, 1, 1, 0, -1, 0]]]])
    const summary = decodeMatchSummary(data).get(0)!
    expect(summary.goals[0].assist?.last_name).toBe('Zieliński')
    expect(summary.misses.map((miss) => [miss.minute, miss.kind, miss.taker?.last_name ?? null, miss.keeper?.last_name ?? null])).toEqual([
      [20, 'saved', 'Zieliński', 'Buffon'],
      [70, 'missed', 'Lewandowski', null],
    ])
    // Polska gościem: karny obroniony (strona 2) — Polski, chybiony (strona 1) — rywala.
    const flow = matchFlow(match(0, 1, 0, { polandSide: 2 }), summary)!
    expect(flow.misses.map((miss) => miss.polish)).toEqual([true, false])
  })
})

describe('matchFlow', () => {
  it('odwrócony mecz: 0:2 → 3:2 (Polska gościem), do przerwy z bazy', () => {
    const summary = decodeMatchSummary(dataset([[0, 2, 0, [g(10, 1), g(30, 1), g(50, 2), g(70, 2), g(88, 2)]]])).get(0)
    const flow = matchFlow(match(0, 2, 3, { polandSide: 2 }), summary)!
    expect(flow.complete).toBe(true)
    expect([flow.htFor, flow.htAgainst, flow.htState]).toEqual([0, 2, 'trail'])
    expect(flow.firstGoal?.polish).toBe(false)
    expect([flow.maxLead, flow.maxDeficit]).toEqual([1, 2])
    expect([flow.outcome, flow.comeback, flow.blown]).toEqual(['W', true, false])
    expect(flow.late?.effect).toBe('win')
    expect(flow.late?.goal.minute).toBe(88)
    // 0:1, 0:2 (strata) → 1:2 → 2:2 (remis) → 3:2 (prowadzenie): trzy zwroty.
    expect([flow.turns, isSwing(flow)]).toEqual([3, true])
  })

  it('roztrwonione prowadzenie: 2:0 → 2:2, wyrównanie w doliczonym czasie', () => {
    const summary = decodeMatchSummary(dataset([[0, null, null, [g(5, 1), g(40, 1), g(45, 2, 1), g(90, 2, 4)]]])).get(0)
    const flow = matchFlow(match(0, 2, 2), summary)!
    // Do przerwy bez wpisu w bazie — z goli do 45. minuty (z 45+1).
    expect([flow.htFor, flow.htAgainst, flow.htState]).toEqual([2, 1, 'lead'])
    expect([flow.maxLead, flow.maxDeficit, flow.blown, flow.comeback]).toEqual([2, 0, true, false])
    expect(flow.late?.effect).toBe('lostWin')
  })

  it('końcówka: liczy się ostatnia zmiana wyniku, nie ostatni gol', () => {
    const summary = decodeMatchSummary(dataset([[0, 0, 1, [g(20, 2), g(70, 1), g(86, 1), g(90, 1, 2)]]])).get(0)
    const flow = matchFlow(match(0, 3, 1), summary)!
    expect(flow.late?.effect).toBe('win')
    expect(flow.late?.goal.minute).toBe(86)
    // Zmiana przed 85. minutą — bez końcówki.
    const early = decodeMatchSummary(dataset([[0, 0, 0, [g(80, 1), g(89, 1)]]])).get(0)
    expect(matchFlow(match(0, 2, 0), early)?.late).toBeNull()
  })

  it('remis uratowany i porażka w końcówce', () => {
    const saved = decodeMatchSummary(dataset([[0, 0, 0, [g(60, 2), g(90, 1, 3)]]])).get(0)
    expect(matchFlow(match(0, 1, 1), saved)?.late?.effect).toBe('draw')
    const lost = decodeMatchSummary(dataset([[0, 0, 0, [g(87, 2)]]])).get(0)
    const flow = matchFlow(match(0, 0, 1), lost)!
    expect(flow.late?.effect).toBe('loss')
    expect(flow.comeback).toBe(false)
  })

  it('karne = remis; mecz bez goli; niepełne dane — bez przebiegu', () => {
    const shootout = decodeMatchSummary(dataset([[0, 0, 1, [g(30, 2), g(80, 1)]]])).get(0)
    const flow = matchFlow(match(0, 1, 1, { resultType: 'EXTRA_TIME_AND_PENALTIES' }), shootout)!
    expect([flow.outcome, flow.comeback]).toEqual(['D', true])
    const goalless = matchFlow(match(0, 0, 0), decodeMatchSummary(dataset([[0, 0, 0, []]])).get(0))!
    expect([goalless.firstGoal, goalless.maxLead, goalless.htState]).toEqual([null, 0, 'draw'])
    // W danych jeden gol, w wyniku dwa — przebieg niepewny, do przerwy z bazy zostaje.
    const partial = matchFlow(match(0, 2, 0), decodeMatchSummary(dataset([[0, 1, 0, [g(10, 1)]]])).get(0))!
    expect([partial.complete, partial.firstGoal, partial.maxLead, partial.comeback, partial.late, partial.htState]).toEqual([false, null, null, false, null, 'lead'])
  })

  it('zwroty: tylko gole, które zmieniły prowadzenie / remis / stratę; huśtawka od dwóch', () => {
    const turnsOf = (home: number, away: number, goals: MatchSummaryGoalTuple[]) =>
      matchFlow(match(0, home, away), decodeMatchSummary(dataset([[0, null, null, goals]])).get(0))!
    // 0:0 — 0; 1:0, 2:0, 2:1 — wciąż 1 (bez huśtawki).
    expect(turnsOf(0, 0, []).turns).toBe(0)
    const steady = turnsOf(2, 1, [g(10, 1), g(20, 1), g(30, 2)])
    expect([steady.turns, isSwing(steady)]).toEqual([1, false])
    // 1:0, 1:1, 2:1, 2:2, 3:2, 3:3 — sześć zwrotów.
    expect(turnsOf(3, 3, [g(10, 1), g(20, 2), g(30, 1), g(40, 2), g(50, 1), g(60, 2)]).turns).toBe(6)
    // Niepełny przebieg — bez zwrotów.
    expect(turnsOf(2, 0, [g(10, 1)]).turns).toBeNull()
  })

  it('długość meczu: 90, dogrywka 120, złoty gol — minuta gola, mecz przerwany — minuta przerwania (098)', () => {
    const summary = decodeMatchSummary(dataset([[0, 0, 0, [g(57, 2), g(77, 2)]], [1, 0, 0, [g(30, 1), g(103, 1)]]]))
    expect(matchFlow(match(0, 0, 2, { polandSide: 2 }), summary.get(0))?.length).toBe(90)
    // Malta – Polska 0:2 (1980): przerwany w 77. minucie — przebieg do 77. minuty, wynik bez zmian.
    const malta = matchFlow(match(0, 0, 2, { polandSide: 2, abandonedMinute: 77 }), summary.get(0))!
    expect([malta.length, malta.outcome, malta.complete]).toEqual([77, 'W', true])
    expect(matchFlow(match(1, 2, 0, { resultType: 'EXTRA_TIME' }), summary.get(1))?.length).toBe(120)
    expect(matchFlow(match(1, 2, 0, { resultType: 'GOLDEN_GOAL' }), summary.get(1))?.length).toBe(103)
    expect(matchFlow(match(1, 2, 0, { resultType: 'EXTRA_TIME', abandonedMinute: 100 }), summary.get(1))?.length).toBe(100)
  })

  it('walkower, mecz bez Polski i brak podsumowania — bez przebiegu', () => {
    const summaries = decodeMatchSummary(dataset([[0, 0, 0, []], [1, 0, 0, []]]))
    expect(matchFlow(match(0, 3, 0, { resultType: 'WALKOVER' }), summaries.get(0))).toBeNull()
    expect(matchFlow(match(1, 0, 0, { polandSide: 0 }), summaries.get(1))).toBeNull()
    const flows = matchFlows([match(0, 0, 0), match(2, 1, 0)], summaries)
    expect([...flows.keys()]).toEqual([0])
  })
})

describe('firstGoalSide, lateGained, flowBalance', () => {
  it('pierwszy gol: Polska (także samobójczy rywala), rywal, bez goli; niepełny przebieg — brak', () => {
    const data = decodeMatchSummary(dataset([
      [0, null, null, [g(20, 2, 0, 2, -1)]],
      [1, null, null, [g(20, 2)]],
      [2, null, null, []],
      [3, null, null, [g(20, 1)]],
    ]))
    // Mecz 0: samobójczy zawodnika gospodarzy liczony gościom — Polska gościem.
    expect(firstGoalSide(matchFlow(match(0, 0, 1, { polandSide: 2 }), data.get(0))!)).toBe('poland')
    expect(firstGoalSide(matchFlow(match(1, 0, 1), data.get(1))!)).toBe('rival')
    expect(firstGoalSide(matchFlow(match(2, 0, 0), data.get(2))!)).toBe('none')
    // Wynik 2:0, a w danych jeden gol — przebieg niepewny.
    expect(firstGoalSide(matchFlow(match(3, 2, 0), data.get(3))!)).toBeNull()
  })

  it('końcówka: zyskane zwycięstwo i remis, stracone — remis zamiast zwycięstwa i porażka; bilans z karnymi jako remis', () => {
    expect([lateGained('win'), lateGained('draw'), lateGained('lostWin'), lateGained('loss')]).toEqual([true, true, false, false])
    const data = decodeMatchSummary(dataset([[0, 0, 0, []], [1, 0, 0, [g(10, 1)]], [2, 0, 0, [g(10, 2)]]]))
    const flows = [
      matchFlow(match(0, 0, 0, { resultType: 'PENALTIES' }), data.get(0))!,
      matchFlow(match(1, 1, 0), data.get(1))!,
      matchFlow(match(2, 0, 1), data.get(2))!,
    ]
    expect(flowBalance(flows)).toEqual({ matches: 3, wins: 1, draws: 1, losses: 1 })
  })
})
