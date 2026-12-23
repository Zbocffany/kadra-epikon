import { describe, expect, it } from 'vitest'
import type { Side } from '@/lib/public/matches/catalog'
import type { GoalKind, MatchSummary, SummaryGoal, SummaryPerson } from '@/lib/public/matches/summary'
import { buildDuets, buildPairs, pitchSpell, type PitchPlayer } from '@/lib/public/players/duets'

const person = (id: string): SummaryPerson => ({ id, first_name: null, last_name: id, nickname: null })
const LEW = person('lew')
const GRO = person('gro')
const ZIE = person('zie')
const MIL = person('mil')

type M = { idx: number; date: string; polandSide: Side }
const match = (idx: number, date: string, polandSide: Side = 1): M => ({ idx, date, polandSide })
const goal = (minute: number | null, scorer: SummaryPerson | null, assist: SummaryPerson | null, kind: GoalKind = 'goal', side: Side = 1): SummaryGoal =>
  ({ minute, extra: 0, side, kind, scorer, assist, order: 0 })
const summary = (goals: SummaryGoal[]): MatchSummary =>
  ({ htHome: null, htAway: null, goals, misses: [], cards: [], subs: [], starters: [11, 11], referee: null, lineup: [], rivalXi: null })

describe('buildDuets', () => {
  const matches = [match(0, '2020-01-01'), match(1, '2019-06-01', 2), match(2, '2021-03-01')]
  const summaries = new Map<number, MatchSummary>([
    // Polska gospodarzem: dwa gole Lewandowskiego po podaniu Grosickiego, karny Lewandowskiego, gol rywala z „asystą”.
    [0, summary([goal(70, LEW, GRO), goal(10, LEW, GRO), goal(80, LEW, null, 'penalty'), goal(50, MIL, ZIE, 'goal', 2)])],
    // Polska gościem: Lewandowski po podaniu Zielińskiego, Grosicki bez asysty, samobój rywala (dla Polski).
    [1, summary([goal(5, LEW, ZIE, 'goal', 2), goal(20, GRO, null, 'goal', 2), goal(30, MIL, null, 'own', 2)])],
    // Odwrócona para: Grosicki po podaniu Lewandowskiego.
    [2, summary([goal(15, GRO, LEW)])],
  ])
  const all = () => true

  it('para w kolejności, tylko zwykłe gole Polski; mecze i gole duetu', () => {
    const duets = buildDuets(matches, summaries, all)
    const keys = duets.map((duet) => duet.key).sort()
    expect(keys).toEqual(['gro>lew', 'lew>gro', 'lew>zie'])
    const lewGro = duets.find((duet) => duet.key === 'lew>gro')!
    expect(lewGro).toMatchObject({ matches: 1, scorerGoals: 3, assistTotal: 2 })
    expect(lewGro.goals.map(({ goal: g }) => g.minute)).toEqual([10, 70])
  })

  it('% goli strzelca bez karnych, % asyst asystenta ze wszystkich jego asyst', () => {
    const duets = buildDuets(matches, summaries, all)
    const lewGro = duets.find((duet) => duet.key === 'lew>gro')!
    // Lewandowski: 3 gole bez karnych (10, 70, 5) — 2 po podaniu Grosickiego.
    expect(lewGro.goalShare).toBeCloseTo(2 / 3)
    // Grosicki: 2 asysty, obie do Lewandowskiego.
    expect(lewGro.assistShare).toBe(1)
    const groLew = duets.find((duet) => duet.key === 'gro>lew')!
    // Grosicki: 2 gole (bez asysty i po podaniu Lewandowskiego); Lewandowski: 1 asysta.
    expect(groLew).toMatchObject({ scorerGoals: 2, assistTotal: 1, goalShare: 0.5, assistShare: 1 })
  })

  it('gole chronologicznie: najpierw starszy mecz', () => {
    const duets = buildDuets([match(0, '2020-01-01'), match(1, '2018-01-01')], new Map([
      [0, summary([goal(30, LEW, GRO)])],
      [1, summary([goal(60, LEW, GRO)])],
    ]), all)
    expect(duets[0].goals.map(({ match: m }) => m.date)).toEqual(['2018-01-01', '2020-01-01'])
    expect(duets[0].matches).toBe(2)
  })

  it('zakres meczów: mianowniki też tylko z meczów w zakresie', () => {
    const duets = buildDuets(matches, summaries, (m) => m.idx !== 0)
    expect(duets.map((duet) => duet.key).sort()).toEqual(['gro>lew', 'lew>zie'])
    const lewZie = duets.find((duet) => duet.key === 'lew>zie')!
    expect(lewZie).toMatchObject({ scorerGoals: 1, assistTotal: 1, goalShare: 1, assistShare: 1 })
  })

  it('bez podsumowania meczu i asystent = strzelec (błąd danych) — pomijane', () => {
    const duets = buildDuets([match(0, '2020-01-01'), match(5, '2020-02-01')], new Map([[0, summary([goal(10, LEW, LEW)])]]), all)
    expect(duets).toEqual([])
  })
})

describe('pitchSpell', () => {
  const row = (isStarting: boolean | null, minutes: number, subOn: { minute: number; extra: number } | null = null, resultType: string | null = 'REGULAR_TIME', abandonedMinute: number | null = null) =>
    ({ played: true, isStarting, minutes, subOn, match: { resultType, abandonedMinute } })

  it('1. skład: od początku; cały mecz — do końca, zmieniony — do minuty zejścia (z doliczoną)', () => {
    expect(pitchSpell(row(true, 90))).toEqual({ enterMinute: 0, enterKey: 0, exitMinute: Infinity, exitKey: Infinity })
    expect(pitchSpell(row(true, 60))).toEqual({ enterMinute: 0, enterKey: 0, exitMinute: 60, exitKey: 6099 })
    // Dogrywka: 90 minut to jeszcze nie koniec.
    expect(pitchSpell(row(true, 90, null, 'EXTRA_TIME'))?.exitMinute).toBe(90)
    expect(pitchSpell(row(true, 120, null, 'EXTRA_TIME'))?.exitMinute).toBe(Infinity)
  })

  it('mecz przerwany (098): grał do przerwania — do końca meczu, zmieniony wcześniej — do minuty zejścia', () => {
    // Malta – Polska 1980, przerwany w 77. minucie: 77 minut z 1. składu = cały mecz.
    expect(pitchSpell(row(true, 77, null, 'REGULAR_TIME', 77))?.exitMinute).toBe(Infinity)
    expect(pitchSpell(row(true, 51, null, 'REGULAR_TIME', 77))?.exitMinute).toBe(51)
    expect(pitchSpell(row(false, 4, { minute: 74, extra: 0 }, 'REGULAR_TIME', 77))?.exitMinute).toBe(Infinity)
  })

  it('zmiennik: od minuty wejścia (minuty gry liczone od m − 1)', () => {
    expect(pitchSpell(row(false, 31, { minute: 60, extra: 0 }))).toEqual({ enterMinute: 60, enterKey: 6000, exitMinute: Infinity, exitKey: Infinity })
    expect(pitchSpell(row(false, 6, { minute: 45, extra: 2 }))).toEqual({ enterMinute: 45, enterKey: 4502, exitMinute: 50, exitKey: 5099 })
  })

  it('bez występu albo bez minuty wejścia — null', () => {
    expect(pitchSpell({ ...row(true, 0), played: false })).toBeNull()
    expect(pitchSpell(row(false, 20))).toBeNull()
    expect(pitchSpell(row(null, 90))).toBeNull()
  })
})

describe('buildPairs', () => {
  const full = { enterMinute: 0, enterKey: 0, exitMinute: Infinity, exitKey: Infinity }
  const off = (minute: number) => ({ enterMinute: 0, enterKey: 0, exitMinute: minute, exitKey: minute * 100 + 99 })
  const on = (minute: number) => ({ enterMinute: minute, enterKey: minute * 100, exitMinute: Infinity, exitKey: Infinity })
  const pitch = (entries: Array<[SummaryPerson, ReturnType<typeof off>]>): PitchPlayer[] => entries.map(([p, spell]) => ({ id: p.id, spell }))
  const all = () => true

  it('obie strony razem; mecze razem na boisku i gole Polski w tym czasie (także karne i samobóje)', () => {
    const matches = [match(0, '2020-01-01'), match(1, '2020-02-01'), match(2, '2020-03-01')]
    const summaries = new Map<number, MatchSummary>([
      // Razem cały mecz: Lewandowski po podaniu Grosickiego, karny, samobój rywala, gol rywala (nie liczy się).
      [0, summary([goal(10, LEW, GRO), goal(20, LEW, null, 'penalty'), goal(30, MIL, null, 'own'), goal(40, MIL, ZIE, 'goal', 2)])],
      // Grosicki po podaniu Lewandowskiego; Grosicki zszedł w 60. — gol Zielińskiego w 70. bez niego.
      [1, summary([goal(15, GRO, LEW), goal(70, ZIE, null)])],
      // Razem, bez goli.
      [2, summary([])],
    ])
    const onPitch = new Map<number, PitchPlayer[]>([
      [0, pitch([[LEW, full], [GRO, full], [ZIE, full]])],
      [1, pitch([[LEW, full], [GRO, off(60)], [ZIE, full]])],
      [2, pitch([[LEW, full], [GRO, full]])],
    ])
    const pairs = buildPairs(matches, summaries, onPitch, all)
    expect(pairs).toHaveLength(1)
    const pair = pairs[0]
    expect(pair.key).toBe('gro+lew')
    // Pierwszy: więcej goli pary; przy równej liczbie — strzelec pierwszego gola (Lewandowski).
    expect([pair.first.id, pair.second.id, pair.firstGoals, pair.secondGoals]).toEqual(['lew', 'gro', 1, 1])
    expect(pair).toMatchObject({ matches: 3, teamGoals: 3 + 1 })
    expect(pair.share).toBeCloseTo(2 / 4)
    expect(pair.perMatch).toBeCloseTo(2 / 3)
  })

  it('zmiennik, który wszedł w minucie zejścia partnera, nie grał z nim', () => {
    const summaries = new Map<number, MatchSummary>([
      [0, summary([goal(10, LEW, GRO)])],
      [1, summary([goal(60, ZIE, null)])],
    ])
    const onPitch = new Map<number, PitchPlayer[]>([
      [0, pitch([[LEW, full], [GRO, full]])],
      [1, pitch([[LEW, off(60)], [GRO, on(60)]])],
    ])
    const [pair] = buildPairs([match(0, '2020-01-01'), match(1, '2020-02-01')], summaries, onPitch, all)
    expect(pair).toMatchObject({ matches: 1, teamGoals: 1 })
  })

  it('gol pary bez odtworzonego czasu gry — mecz i gol i tak się liczą; zakres meczów', () => {
    const summaries = new Map<number, MatchSummary>([
      [0, summary([goal(10, LEW, GRO), goal(20, ZIE, null)])],
      [1, summary([goal(10, LEW, GRO)])],
    ])
    const onPitch = new Map<number, PitchPlayer[]>([[1, pitch([[LEW, full], [GRO, full]])]])
    const both = buildPairs([match(0, '2020-01-01'), match(1, '2020-02-01')], summaries, onPitch, all)
    expect(both[0]).toMatchObject({ matches: 2, teamGoals: 2 })
    expect(both[0].goals.map(({ match: m }) => m.idx)).toEqual([0, 1])
    const scoped = buildPairs([match(0, '2020-01-01'), match(1, '2020-02-01')], summaries, onPitch, (m) => m.idx === 1)
    expect(scoped[0]).toMatchObject({ matches: 1, teamGoals: 1 })
  })
})
