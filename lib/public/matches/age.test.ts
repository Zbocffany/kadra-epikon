import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import {
  decodeMatchSummary,
  type MatchSummaryCardTuple,
  type MatchSummaryDataset,
  type MatchSummaryGoalTuple,
  type MatchSummaryLineupTuple,
  type MatchSummarySubTuple,
} from '@/lib/public/matches/summary'
import { matchFlow, type MatchFlow } from '@/lib/public/matches/results'
import type { PlayersDataset } from '@/lib/public/players/players'
import {
  AGE_BUCKETS,
  ageBucketOf,
  ageRecordHits,
  birthDateIndex,
  DAYS_PER_YEAR,
  formatAgeYears,
  formatGap,
  GAP_BUCKETS,
  gapBucketOf,
  gapSentence,
  matchAge,
  scorersAverage,
  type MatchAge,
} from '@/lib/public/matches/age'

// Osoby: p0…p19 — Polacy urodzeni 1 stycznia (2000 − numer), więc 1 stycznia 2020 mają 20 + numer lat; r0 — rywal.
const people: MatchSummaryDataset['people'] = [
  ...Array.from({ length: 20 }, (_, index): MatchSummaryDataset['people'][number] => [`p${index}`, 'Jan', `A${String(index).padStart(2, '0')}`, null]),
  ['r0', 'John', 'Smith', null],
]
const births = new Map<string, string | null>(Array.from({ length: 20 }, (_, index) => [`p${index}`, `${2000 - index}-01-01`]))

const lineup = (ids: readonly number[]): MatchSummaryLineupTuple[] => ids.map((id, index) => [id, index === 0 ? 1 : 3, index === 1 ? 1 : 0])
const sub = (minute: number, off: number, on: number): MatchSummarySubTuple => [minute, 0, 1, 0, 0, null, off, on]
// Gol: [minuta, doliczona, strona, rodzaj (0 gol, 1 karny, 2 samobójczy), strzelec, asystent, kolejność].
const goal = (minute: number, side: 1 | 2, kind: number, scorer: number): MatchSummaryGoalTuple => [minute, 0, side, kind, scorer, -1, 0]
// Kartka: [minuta, doliczona, strona, rodzaj (0 żółta, 1 druga żółta, 2 czerwona), zawodnik, na boisku, kolejność, wejście].
const card = (minute: number, side: 1 | 2, kind: number, player: number): MatchSummaryCardTuple => [minute, 0, side, kind, player, 0, 0, null, null]

const match = (idx: number, date = '2020-01-01'): PublicMatch =>
  ({
    idx, id: `m${idx}`, date, year: Number(date.slice(0, 4)), status: 'FINISHED', resultType: 'REGULAR_TIME', polandSide: 1, homeGoals: 1, awayGoals: 0,
    homeTeamName: 'Polska', awayTeamName: `Rywal ${idx}`, polandCoach: 'Trener A', competitionKey: 'FRIENDLY', stageKey: 'TOURNAMENT', editionYear: null,
  }) as PublicMatch

// `rival` — średni wiek 1. składu rywala w latach (pole 11 krotki, migracja 102; pominięte — zbiór w formacie 5).
type Row = { match: PublicMatch; lineup: MatchSummaryLineupTuple[]; subs?: MatchSummarySubTuple[]; goals?: MatchSummaryGoalTuple[]; cards?: MatchSummaryCardTuple[]; rival?: number | null }
function flowOf(row: Row): MatchFlow {
  const tuple: MatchSummaryDataset['matches'][number] = [row.match.idx, null, null, row.goals ?? [], [], row.cards ?? [], row.subs ?? [], [row.lineup.length, 11], null, row.lineup]
  if (row.rival !== undefined) tuple[10] = row.rival === null ? null : Math.round(row.rival * DAYS_PER_YEAR)
  const data: MatchSummaryDataset = { version: 1, people, countries: [], matches: [tuple] }
  return matchFlow(row.match, decodeMatchSummary(data).get(row.match.idx))!
}

const XI = Array.from({ length: 11 }, (_, index) => index)
const years = (days: number | null) => (days === null ? null : days / DAYS_PER_YEAR)

describe('wiek w meczu (matchAge)', () => {
  const m = match(0)
  const flow = flowOf({
    match: m,
    lineup: lineup(XI),
    subs: [sub(60, 2, 11), sub(75, 3, 12)],
    goals: [goal(10, 1, 0, 0), goal(20, 1, 2, 20), goal(30, 2, 0, 20), goal(40, 1, 1, 12)],
    cards: [card(5, 1, 0, 3), card(50, 1, 1, 4), card(55, 2, 2, 20)],
  })
  const age = matchAge(m, flow, births)

  it('1. skład: średni wiek, różnica wieku, kapitan; zmiennicy osobno', () => {
    expect(years(age.xi)).toBeCloseTo(25, 2)
    expect(years(age.spread)).toBeCloseTo(10, 2)
    expect(age.starters.map((item) => item.person.id)[0]).toBe('p10')
    expect(age.captain?.person.id).toBe('p1')
    expect(age.subs.map((item) => item.person.id)).toEqual(['p12', 'p11'])
    expect(age.subsUsed).toBe(2)
    expect(years(age.subsAvg)).toBeCloseTo(31.5, 2)
  })

  it('najmłodszy i najstarszy spośród wszystkich, którzy zagrali', () => {
    expect(age.youngest?.person.id).toBe('p0')
    expect(age.oldest?.person.id).toBe('p12')
    expect(age.oldest?.age.years).toBe(32)
  })

  it('gole Polaków bez samobójczych rywali; kartki tylko Polaków', () => {
    expect(age.goals.map((item) => item.aged.person.id)).toEqual(['p0', 'p12'])
    expect(years(scorersAverage(age))).toBeCloseTo(26, 2)
    expect(age.cards.map((item) => `${item.aged.person.id}:${item.card.kind}`)).toEqual(['p3:yellow', 'p4:second'])
  })

  it('brak dat urodzenia: od 9 w 1. składzie średnia z tych, którzy je mają; różnica i najmłodszy — brak', () => {
    const partial = new Map(births)
    partial.delete('p0')
    partial.delete('p1')
    const nine = matchAge(m, flow, partial)
    expect(years(nine.xi)).toBeCloseTo((22 + 23 + 24 + 25 + 26 + 27 + 28 + 29 + 30) / 9, 2)
    expect(nine.spread).toBeNull()
    expect(nine.youngest).toBeNull()
    expect(nine.oldest).toBeNull()
    partial.delete('p2')
    expect(matchAge(m, flow, partial).xi).toBeNull()
  })

  it('niepełny 1. skład — bez średniej; bez zmian — zmiennicy pusto', () => {
    const short = matchAge(m, flowOf({ match: m, lineup: lineup(XI.slice(0, 10)) }), births)
    expect(short.xi).toBeNull()
    expect(short.spread).toBeNull()
    expect(short.subsAvg).toBeNull()
    expect(short.subsUsed).toBe(0)
  })
})

describe('Polska a rywale (wiek rywala, różnica)', () => {
  const m = match(0)

  it('wiek rywala z krotki; różnica Polska − rywal (plus — Polska starsza)', () => {
    const age = matchAge(m, flowOf({ match: m, lineup: lineup(XI), rival: 27.5 }), births)
    expect(years(age.rival)).toBeCloseTo(27.5, 2)
    expect(years(age.gap)).toBeCloseTo(-2.5, 2)
    expect(formatGap(age.gap)).toBe('−2,5')
    expect(gapSentence(age.gap ?? 0)).toBe('Polska młodsza o 2,5 roku')
    expect(gapBucketOf(age.gap ?? 0).key).toBe('young2')
  })

  it('bez wieku rywala (format 5 albo null) albo bez średniej Polski — różnicy brak', () => {
    expect(matchAge(m, flowOf({ match: m, lineup: lineup(XI) }), births).rival).toBeNull()
    expect(matchAge(m, flowOf({ match: m, lineup: lineup(XI), rival: null }), births).gap).toBeNull()
    const short = matchAge(m, flowOf({ match: m, lineup: lineup(XI.slice(0, 10)), rival: 26 }), births)
    expect(years(short.rival)).toBeCloseTo(26, 2)
    expect(short.gap).toBeNull()
  })

  it('zapis różnicy: znak, jedno miejsce, zero bez znaku', () => {
    expect(formatGap(1.84 * DAYS_PER_YEAR)).toBe('+1,8')
    expect(formatGap(0.04 * DAYS_PER_YEAR)).toBe('0,0')
    expect(formatGap(-0.04 * DAYS_PER_YEAR)).toBe('0,0')
    expect(formatGap(null)).toBe('–')
    expect(gapSentence(0.6 * DAYS_PER_YEAR)).toBe('Polska starsza o 0,6 roku')
    expect(gapSentence(0)).toBe('Polska i rywal — ten sam średni wiek')
  })

  it('przedziały różnicy po zaokrągleniu do 0,1 roku (jak na ekranie); granice symetryczne', () => {
    expect(GAP_BUCKETS.map((item) => item.key)).toEqual(['young2', 'young1', 'even', 'old1', 'old2'])
    const key = (value: number) => gapBucketOf(value * DAYS_PER_YEAR).key
    expect(key(-2)).toBe('young2')
    expect(key(-1.97)).toBe('young2')
    expect(key(-1.94)).toBe('young1')
    expect(key(-1)).toBe('young1')
    expect(key(-0.96)).toBe('young1')
    expect(key(-0.94)).toBe('even')
    expect(key(0.94)).toBe('even')
    expect(key(0.96)).toBe('old1')
    expect(key(1.94)).toBe('old1')
    expect(key(1.96)).toBe('old2')
    expect(key(6.4)).toBe('old2')
  })
})

describe('przedziały wieku 1. składu', () => {
  it('co rok, końce połączone; granica należy do wyższego przedziału', () => {
    expect(AGE_BUCKETS.map((item) => item.label)).toEqual(['poniżej 25', '25–26', '26–27', '27–28', '28–29', '29 i więcej'])
    expect(ageBucketOf(24.99 * DAYS_PER_YEAR).key).toBe('lt25')
    expect(ageBucketOf(25 * DAYS_PER_YEAR).key).toBe('25')
    expect(ageBucketOf(28.999 * DAYS_PER_YEAR).key).toBe('28')
    expect(ageBucketOf(35 * DAYS_PER_YEAR).key).toBe('29plus')
  })
})

describe('rekordy wieku (ageRecordHits)', () => {
  const entries: Array<{ id: string; age: MatchAge }> = [
    // Lista od najnowszego meczu, jak w zakładce.
    { id: 'c', age: matchAge(match(2, '2022-01-01'), flowOf({ match: match(2, '2022-01-01'), lineup: lineup(XI.map((id) => id + 5)), goals: [goal(10, 1, 0, 5)], cards: [card(20, 1, 2, 6)] }), births) },
    { id: 'b', age: matchAge(match(1, '2021-01-01'), flowOf({ match: match(1, '2021-01-01'), lineup: lineup(XI), goals: [goal(10, 1, 0, 0), goal(20, 1, 0, 0)] }), births) },
    { id: 'a', age: matchAge(match(0), flowOf({ match: match(0), lineup: lineup(XI), goals: [goal(10, 1, 0, 0)], cards: [card(5, 1, 1, 9)] }), births) },
  ]
  const ageOf = (entry: { age: MatchAge }) => entry.age

  it('jedenastki: od najmłodszego składu, mecz raz', () => {
    expect(ageRecordHits('xiYoung', entries, ageOf).map((hit) => hit.entry.id)).toEqual(['a', 'b', 'c'])
    expect(ageRecordHits('xiOld', entries, ageOf)[0].entry.id).toBe('c')
  })

  it('osoby: każda raz, w meczu, w którym była najmłodsza / najstarsza', () => {
    const young = ageRecordHits('scorerYoung', entries, ageOf)
    expect(young.map((hit) => `${hit.aged?.person.id}@${hit.entry.id}`)).toEqual(['p0@a', 'p5@c'])
    const old = ageRecordHits('scorerOld', entries, ageOf)
    expect(old.map((hit) => `${hit.aged?.person.id}@${hit.entry.id}`)).toEqual(['p5@c', 'p0@b'])
  })

  it('rywal: najmłodszy i najstarszy 1. skład rywala; różnica — Polska młodsza / starsza o najwięcej (wartość bez znaku)', () => {
    // Polska: a — 25 l., b — 26 l. (rok później), c — 32 l.; rywal: 24, 29, 27 — różnica +1, −3, +5.
    const rivals: Array<{ id: string; age: MatchAge }> = [
      { id: 'c', age: matchAge(match(2, '2022-01-01'), flowOf({ match: match(2, '2022-01-01'), lineup: lineup(XI.map((id) => id + 5)), rival: 27 }), births) },
      { id: 'b', age: matchAge(match(1, '2021-01-01'), flowOf({ match: match(1, '2021-01-01'), lineup: lineup(XI), rival: 29 }), births) },
      { id: 'a', age: matchAge(match(0), flowOf({ match: match(0), lineup: lineup(XI), rival: 24 }), births) },
    ]
    expect(ageRecordHits('rivalYoung', rivals, ageOf).map((hit) => hit.entry.id)).toEqual(['a', 'c', 'b'])
    expect(ageRecordHits('rivalOld', rivals, ageOf)[0].entry.id).toBe('b')
    const younger = ageRecordHits('gapYoung', rivals, ageOf)
    expect(younger.map((hit) => hit.entry.id)).toEqual(['b'])
    expect(years(younger[0].days)).toBeCloseTo(3, 1)
    const older = ageRecordHits('gapOld', rivals, ageOf)
    expect(older.map((hit) => hit.entry.id)).toEqual(['c', 'a'])
    expect(years(older[0].days)).toBeCloseTo(5, 1)
  })

  it('czerwona — także za dwie żółte', () => {
    expect(ageRecordHits('redYoung', entries, ageOf).map((hit) => hit.aged?.person.id)).toEqual(['p6', 'p9'])
    expect(ageRecordHits('yellowYoung', entries, ageOf)).toEqual([])
  })
})

describe('daty urodzenia i zapis wieku', () => {
  it('indeks dat ze zbioru piłkarzy', () => {
    const dataset = { people: [['p0', 'Jan', 'A', null, '2000-05-06', null, null, null, [], [], 0, 0], ['p1', 'Jan', 'B', null, null, null, null, null, [], [], 0, 0]] } as unknown as PlayersDataset
    const index = birthDateIndex(dataset)
    expect(index.get('p0')).toBe('2000-05-06')
    expect(index.get('p1')).toBeNull()
    expect(birthDateIndex(dataset)).toBe(index)
  })

  it('lata z jednym miejscem po przecinku', () => {
    expect(formatAgeYears(26.94 * DAYS_PER_YEAR)).toBe('26,9')
    expect(formatAgeYears(null)).toBe('–')
  })
})
