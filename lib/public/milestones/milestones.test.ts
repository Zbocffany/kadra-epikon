import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { MatchSummary, SummaryCard } from '@/lib/public/matches/summary'
import type { PlayersDataset, PublicPlayer } from '@/lib/public/players/players'
import {
  countMilestones,
  countNewGroups,
  decodeTeamGoals,
  forecastMilestone,
  forecastWindowStart,
  isMilestoneMatch,
  listedNumbers,
  polandCardsOf,
  teamGoalScorer,
  teamGoalScorers,
} from '@/lib/public/milestones/milestones'

// Mecz — tylko pola używane przez okrągłe liczby. Polska gospodarzem; `goals` — gole Polski.
const match = (idx: number, goals = 1, extra: Partial<PublicMatch> = {}) =>
  ({
    idx,
    id: `m${idx}`,
    date: `2020-01-${String(idx + 1).padStart(2, '0')}`,
    status: 'FINISHED',
    isStatsMatch: true,
    resultType: 'REGULAR_TIME',
    polandSide: 1,
    homeGoals: goals,
    awayGoals: 0,
    ...extra,
  }) as PublicMatch

describe('listedNumbers', () => {
  it('pierwszy numer i podzielne przez krok w przedziale (before, after]', () => {
    expect(listedNumbers(0, 25, 10)).toEqual([1, 10, 20])
    expect(listedNumbers(1, 25, 10)).toEqual([10, 20])
    expect(listedNumbers(9, 10, 10)).toEqual([10])
    expect(listedNumbers(10, 19, 10)).toEqual([])
  })
})

describe('countMilestones', () => {
  it('pierwsza i co krok: numer, mecz, suma i ostatnia', () => {
    const matches = [0, 1, 2, 3, 4, 5, 6].map((idx) => match(idx))
    const { milestones, total, last } = countMilestones(matches, (m) => m, () => 1, 3)
    expect(milestones.map((m) => [m.n, m.match.idx, m.inMatch])).toEqual([[1, 0, 1], [3, 2, 1], [6, 5, 1]])
    expect(total).toBe(7)
    expect([last?.n, last?.match.idx]).toEqual([7, 6])
  })

  it('kilka liczb w jednym meczu; która jednostka w meczu', () => {
    const matches = [match(0, 4), match(1, 0), match(2, 7)]
    const { milestones, total, last } = countMilestones(matches, (m) => m, (m) => m.homeGoals ?? 0, 5)
    // 1–4 w pierwszym meczu, 5–11 w trzecim: 5. gol to 1. gol meczu, 10. — 6. gol meczu, ostatni (11.) — 7. gol meczu.
    expect(milestones.map((m) => [m.n, m.match.idx, m.inMatch])).toEqual([[1, 0, 1], [5, 2, 1], [10, 2, 6]])
    expect(total).toBe(11)
    expect([last?.n, last?.match.idx, last?.inMatch]).toEqual([11, 2, 7])
  })

  it('bez jednostek — bez listy i bez ostatniej', () => {
    const { milestones, total, last } = countMilestones([match(0, 0)], (m) => m, () => 0, 10)
    expect([milestones, total, last]).toEqual([[], 0, null])
  })
})

describe('countNewGroups', () => {
  it('liczy tylko pierwsze pojawienie się klucza; mecz bez kandydatów się nie liczy', () => {
    const keys = ['A', 'B', 'A', null, 'C', 'B', 'D']
    const matches = keys.map((_, idx) => match(idx))
    const { milestones, total, last } = countNewGroups(matches, (m) => (keys[m.idx] ? [[{ key: keys[m.idx]!, item: keys[m.idx] }]] : []), 2)
    expect(milestones.map((m) => [m.places, m.group.items, m.group.match.idx])).toEqual([[[1], ['A'], 0], [[2], ['B'], 1], [[4], ['D'], 6]])
    expect(total).toBe(4)
    expect([last?.places, last?.group.items]).toEqual([[4], ['D']])
  })

  it('kilku nowych w jednej turze — grupa ex aequo (numer = pierwsze miejsce); miejsca z listy w grupie wskazują całą grupę', () => {
    // Mecz 0: A, B, C (numery 1–3); mecz 1: B (już był), D, E (4–5); mecz 2 w dwóch turach: F, potem G (6, 7).
    const rounds: Record<number, string[][]> = { 0: [['A', 'B', 'C']], 1: [['B', 'D', 'E']], 2: [['F'], ['G', 'F']] }
    const matches = [0, 1, 2].map((idx) => match(idx))
    const { milestones, total, last } = countNewGroups(matches, (m) => rounds[m.idx].map((round) => round.map((key) => ({ key, item: key }))), 2)
    expect(milestones.map((m) => [m.places, m.group.from, m.group.to, m.group.items])).toEqual([
      [[1, 2], 1, 3, ['A', 'B', 'C']],
      [[4], 4, 5, ['D', 'E']],
      [[6], 6, 6, ['F']],
    ])
    expect(total).toBe(7)
    expect([last?.places, last?.group.items]).toEqual([[7], ['G']])
  })

  it('tury zależne od tego, kto jest nowy (isNew)', () => {
    const matches = [0, 1].map((idx) => match(idx))
    const keys: Record<number, string[]> = { 0: ['A'], 1: ['A', 'B'] }
    const seenInRounds: string[][] = []
    countNewGroups(matches, (m, isNew) => {
      seenInRounds.push(keys[m.idx].filter(isNew))
      return [keys[m.idx].map((key) => ({ key, item: key }))]
    }, 10)
    expect(seenInRounds).toEqual([['A'], ['B']])
  })
})

describe('isMilestoneMatch', () => {
  it('rozegrany mecz Polski liczony do statystyk', () => {
    expect(isMilestoneMatch(match(0))).toBe(true)
    expect(isMilestoneMatch(match(0, 3, { resultType: 'WALKOVER' }))).toBe(false)
    expect(isMilestoneMatch(match(0, 1, { isStatsMatch: false }))).toBe(false)
    expect(isMilestoneMatch(match(0, 1, { polandSide: 0 }))).toBe(false)
    expect(isMilestoneMatch(match(0, 1, { status: 'SCHEDULED' }))).toBe(false)
  })
})

describe('decodeTeamGoals / teamGoalScorer', () => {
  const person = (id: string) => [id, null, id, null, null, null, null, null, [], [], 1, 1]
  const dataset = {
    version: 1,
    countries: [],
    people: [person('a'), person('b')],
    facts: [],
    teamGoals: [[0, 1, -1, 0], [1, -2], [2, 0]],
  } as unknown as PlayersDataset
  // Zdekodowani piłkarze są posortowani inaczej niż numery osób w zbiorze — dopasowanie po id.
  const players = [{ id: 'b' }, { id: 'a' }] as unknown as PublicPlayer[]

  it('numer osoby → zawodnik, -1 samobójczy, -2 brak', () => {
    const goals = decodeTeamGoals(dataset, players)
    expect(goals?.get(0)?.map((scorer) => (scorer === 'own' || scorer === null ? scorer : scorer.id))).toEqual(['b', 'own', 'a'])
    expect(goals?.get(1)).toEqual([null])
  })

  it('strzelec k-tego gola; inna liczba goli niż w wyniku — brak', () => {
    const goals = decodeTeamGoals(dataset, players)
    expect((teamGoalScorer(goals, match(0, 3), 3, 3) as PublicPlayer).id).toBe('a')
    expect(teamGoalScorer(goals, match(0, 3), 2, 3)).toBe('own')
    expect(teamGoalScorer(goals, match(2, 2), 1, 2)).toBeNull()
    expect(teamGoalScorer(goals, match(5, 1), 1, 1)).toBeNull()
  })

  it('wszyscy strzelcy meczu po kolei; inna liczba goli niż w wyniku — brak', () => {
    const goals = decodeTeamGoals(dataset, players)
    expect(teamGoalScorers(goals, match(0, 3), 3)?.map((scorer) => (scorer === 'own' || scorer === null ? scorer : scorer.id))).toEqual(['b', 'own', 'a'])
    expect(teamGoalScorers(goals, match(0, 2), 2)).toBeNull()
  })

  it('zbiór bez danych (przed migracją 089) — null', () => {
    expect(decodeTeamGoals({ ...dataset, teamGoals: [] }, players)).toBeNull()
    expect(teamGoalScorer(null, match(0, 3), 1, 3)).toBeNull()
  })
})

describe('forecastMilestone', () => {
  it('okno: ta sama data pięć lat wcześniej', () => {
    expect(forecastWindowStart('2026-11-17')).toBe('2021-11-17')
  })

  it('rok kolejnej okrągłej liczby w tempie z okna (od daty ostatniego meczu)', () => {
    // 524 mecze, 56 w pięciu latach (11,2 rocznie): 76 do 600. — 6,8 roku od 17.11.2026.
    expect(forecastMilestone(524, 56, 600, '2026-11-17')).toEqual({ year: 2033, recent: 56, perYear: 11.2 })
  })

  it('brak do okrągłej liczby po ostatnim meczu roku — rok następny, nie bieżący', () => {
    // 399 sędziów, 32 nowych w pięciu latach: 400. za ok. 2 miesiące od 17.11.2026.
    expect(forecastMilestone(399, 32, 400, '2026-11-17').year).toBe(2027)
  })

  it('bez nowych w oknie — bez prognozy', () => {
    expect(forecastMilestone(87, 0, 90, '2026-11-17')).toEqual({ year: null, recent: 0, perYear: 0 })
  })
})

describe('polandCardsOf', () => {
  const card = (minute: number, side: 1 | 2, kind: SummaryCard['kind'], id: string): SummaryCard =>
    ({ minute, extra: 0, side, kind, player: { id, first_name: null, last_name: id, nickname: null }, onPitch: 'starter', order: 0, entered: null, enteredExtra: 0 })
  const summary = (cards: SummaryCard[]) =>
    ({ htHome: null, htAway: null, goals: [], misses: [], cards, subs: [], starters: [11, 11], referee: null, lineup: [], rivalXi: null }) as MatchSummary
  // Polska gospodarzem: żółta A, żółta rywala, druga żółta A, czerwona B.
  const cards = summary([card(10, 1, 'yellow', 'A'), card(20, 2, 'yellow', 'R'), card(60, 1, 'second', 'A'), card(80, 1, 'red', 'B')])
  const ids = (list: SummaryCard[]) => list.map((item) => `${item.player?.id}${item.minute}`)

  it('żółte = żółta + druga żółta, czerwone = druga żółta + czerwona; tylko Polska, po kolei', () => {
    expect(ids(polandCardsOf(match(0), cards, 'yellow'))).toEqual(['A10', 'A60'])
    expect(ids(polandCardsOf(match(0), cards, 'red'))).toEqual(['A60', 'B80'])
    // Polska gościem — kartki drugiej strony.
    expect(ids(polandCardsOf(match(0, 1, { polandSide: 2 }), cards, 'yellow'))).toEqual(['R20'])
  })

  it('przed 31 maja 1970 r. i bez podsumowania — brak kartek', () => {
    expect(polandCardsOf(match(0, 1, { date: '1970-05-30' }), cards, 'yellow')).toEqual([])
    expect(polandCardsOf(match(0, 1, { date: '1970-05-31' }), cards, 'red')).toHaveLength(2)
    expect(polandCardsOf(match(0), undefined, 'yellow')).toEqual([])
  })
})
