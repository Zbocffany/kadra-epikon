import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { FlowGoal, MatchFlow } from '@/lib/public/matches/results'
import {
  currentStreak,
  findMinuteStreaks,
  findStreaks,
  goalHit,
  groupRecord,
  groupStreaks,
  rankStreaks,
  resultHit,
  streakInPeriod,
  streakSequence,
  topStreakKeys,
} from '@/lib/public/streaks/streaks'

// Mecz — tylko pola używane przez serie. Polska gospodarzem; `score` — gole Polski : gole rywala.
const match = (idx: number, score: string, extra: Partial<PublicMatch> = {}) => {
  const [home, away] = score.split(':').map(Number)
  return {
    idx,
    id: `m${idx}`,
    date: `${2000 + idx}-06-01`,
    year: 2000 + idx,
    status: 'FINISHED',
    isStatsMatch: true,
    resultType: 'REGULAR_TIME',
    polandSide: 1,
    homeGoals: home,
    awayGoals: away,
    walkoverWinnerSide: 0,
    polandCoach: 'Trener A',
    opponentSuccessorId: 'r1',
    opponentCountryId: 'r1',
    venueStadiumId: 's1',
    ...extra,
  } as PublicMatch
}

describe('serie wyników (2027-01-01)', () => {
  // W W D (karne) L W W W — zwycięstwa: 2, 3 (trwa); bez porażki: 3, 3 (trwa).
  const sequence = [
    match(0, '2:0'),
    match(1, '1:0', { polandCoach: 'Trener B' }),
    match(2, '1:1', { resultType: 'PENALTIES' }),
    match(3, '0:2'),
    match(4, '3:1'),
    match(5, '2:1'),
    match(6, '1:0'),
  ]

  it('znajduje serie, mecz przerywający i serię, która trwa; seria karnych = remis', () => {
    const wins = findStreaks(sequence, resultHit('wins'))
    expect(wins.map((streak) => [streak.first.idx, streak.length, streak.breaker?.idx ?? null, streak.live])).toEqual([
      [0, 2, 2, false],
      [4, 3, null, true],
    ])
    expect(wins[0].coaches).toEqual(['Trener A', 'Trener B'])
    expect([wins[1].scored, wins[1].conceded, wins[1].wins]).toEqual([6, 2, 3])
    const unbeaten = findStreaks(sequence, resultHit('unbeaten'))
    expect(unbeaten.map((streak) => [streak.length, streak.wins, streak.draws, streak.losses])).toEqual([
      [3, 2, 1, 0],
      [3, 3, 0, 0],
    ])
  })

  it('miejsca ex aequo (1, 1, 3) tylko dla serii od 2 meczów; obecna seria z miejscem', () => {
    const unbeaten = findStreaks(sequence, resultHit('unbeaten'))
    const ranks = rankStreaks(unbeaten)
    expect(unbeaten.map((streak) => ranks.get(streak.key))).toEqual([1, 1])
    const losses = findStreaks(sequence, resultHit('losses'))
    expect(rankStreaks(losses).size).toBe(0)
    const now = currentStreak(unbeaten, ranks, sequence)
    expect([now.streak?.length, now.rank, now.lastMatch?.idx]).toEqual([3, 1, 6])
  })

  it('bez trwającej serii — ostatni mecz spełniający warunek', () => {
    const losses = findStreaks(sequence, resultHit('losses'))
    const now = currentStreak(losses, rankStreaks(losses), sequence)
    expect([now.streak, now.rank, now.lastHit?.idx]).toEqual([null, null, 3])
    // Jeden mecz — seria trwa, bez miejsca (serią są co najmniej 2 mecze).
    const draws = findStreaks([...sequence, match(7, '0:0')], resultHit('draws'))
    const one = currentStreak(draws, rankStreaks(draws), [...sequence, match(7, '0:0')])
    expect([one.streak?.length, one.rank]).toEqual([1, null])
  })

  it('ciąg: mecze statystyczne bez walkowerów, po kolei; okres nie tnie serii', () => {
    const shuffled = [match(2, '1:0'), match(0, '1:0'), match(1, '3:0', { resultType: 'WALKOVER' }), match(3, '1:0', { isStatsMatch: false })]
    expect(streakSequence(shuffled).map((item) => item.idx)).toEqual([0, 2])
    const [streak] = findStreaks(sequence.slice(4), resultHit('wins'))
    expect([streakInPeriod(streak, 2006, null), streakInPeriod(streak, null, 2003), streakInPeriod(streak, 2005, 2005)]).toEqual([true, false, true])
  })

  it('grupy (rywale, stadiony): rekord — najdłuższa, przy równych najnowsza i „2 razy”; obecna seria grupy', () => {
    const rivals = [
      match(0, '1:0'),
      match(1, '2:0', { opponentSuccessorId: 'r2' }),
      match(2, '1:0'),
      match(3, '0:1'),
      match(4, '1:0'),
      match(5, '2:0'),
    ]
    const groups = groupStreaks(rivals, (item) => item.opponentSuccessorId, (list) => findStreaks(list, resultHit('wins')))
    const r1 = groups.find((group) => group.key === 'r1')!
    expect(r1.matches.map((item) => item.idx)).toEqual([0, 2, 3, 4, 5])
    const record = groupRecord(r1.streaks)!
    expect([record.best.first.idx, record.best.length, record.count, r1.current?.length]).toEqual([4, 2, 2, 2])
    // Rekord wśród serii z listy (np. w okresie).
    expect(groupRecord(r1.streaks, (streak) => streakInPeriod(streak, null, 2003))?.best.first.idx).toBe(0)
    const r2 = groups.find((group) => group.key === 'r2')!
    expect([groupRecord(r2.streaks), r2.current?.length]).toEqual([null, 1])
  })

  it('oś czasu: do limitu, bez dzielenia równych; najdłuższe zawsze', () => {
    // Długości 4, 3, 3, 2, 2, 2 (wygrane przedzielone porażką).
    const runs = [4, 3, 3, 2, 2, 2]
    const list: PublicMatch[] = []
    for (const length of runs) {
      for (let i = 0; i < length; i += 1) list.push(match(list.length, '1:0'))
      list.push(match(list.length, '0:1'))
    }
    const streaks = findStreaks(list, resultHit('wins'))
    const lengthsOf = (keys: Set<string>) => streaks.filter((streak) => keys.has(streak.key)).map((streak) => streak.length)
    expect(lengthsOf(topStreakKeys(streaks, 3))).toEqual([4, 3, 3])
    // Dwumeczowe nie mieszczą się w całości w limicie 5 — bez nich.
    expect(lengthsOf(topStreakKeys(streaks, 5))).toEqual([4, 3, 3])
    expect(lengthsOf(topStreakKeys(streaks, 6))).toEqual([4, 3, 3, 2, 2, 2])
    // Najdłuższa długość — zawsze, nawet ponad limit.
    expect(lengthsOf(topStreakKeys(streaks.filter((streak) => streak.length === 2), 1))).toEqual([2, 2, 2])
    expect(topStreakKeys([], 10).size).toBe(0)
  })

  it('gole: z golem, bez gola, bez straconego, ze straconym (wynik meczu)', () => {
    const list = [match(0, '2:0'), match(1, '1:1'), match(2, '0:0'), match(3, '0:2'), match(4, '3:1')]
    const lengths = (kind: Parameters<typeof goalHit>[0]) => findStreaks(list, goalHit(kind)).map((streak) => streak.length)
    expect(lengths('scored')).toEqual([2, 1])
    expect(lengths('blank')).toEqual([2])
    expect(lengths('clean')).toEqual([1, 1])
    expect(lengths('conceded')).toEqual([1, 2])
  })

  it('minuty: od gola do gola przez mecze, bez doliczonego czasu, dogrywka 120, niepewny mecz przerywa', () => {
    const goal = (minute: number, polish: boolean, extra = 0) => ({ minute, extra, polish, order: 0, kind: 'goal', scorer: null, assist: null }) as unknown as FlowGoal
    const flow = (goals: FlowGoal[], length = 90, complete = true) => ({ goals, length, complete }) as unknown as MatchFlow
    const list = [match(0, '1:1'), match(1, '0:0'), match(2, '1:2'), match(3, '0:0'), match(4, '0:0')]
    const flows = new Map<number, MatchFlow>([
      [0, flow([goal(10, true), goal(30, false)])],
      // Dogrywka: 120 minut.
      [1, flow([], 120)],
      // Gol rywala w 90+3 — liczy się 90′; gol Polski w 50′.
      [2, flow([goal(20, false), goal(50, true), goal(90, false, 3)])],
      [3, flow([])],
      // Mecz z niepewnym przebiegiem — przerywa serię.
      [4, flow([], 90, false)],
    ])
    const clean = findMinuteStreaks(list, flows, 'conceded')
    // 0–30 (30′), od 30′ meczu 0 przez dogrywkę do 20′ meczu 2 (60 + 120 + 20 = 200′), 20′–90′ (70′), mecz 3 — 90′ do
    // niepewnego meczu.
    expect(clean.map((streak) => [streak.size, streak.minutes?.from, streak.minutes?.to, streak.length, streak.live])).toEqual([
      [30, 0, 30, 1, false],
      [200, 30, 20, 3, false],
      [70, 20, 90, 1, false],
      [90, 0, 90, 1, false],
    ])
    expect(clean[1].minutes?.perMatch).toEqual([60, 120, 20])
    expect(clean[3].breaker?.idx).toBe(4)
    expect(rankStreaks(clean, 90).get(clean[1].key)).toBe(1)
    // Bez strzelonego: do 10′ meczu 0, potem do 50′ meczu 2 (80 + 120 + 50), po nim do końca; seria trwa tylko, gdy
    // doszła do ostatniego meczu — tu przerwał ją mecz niepewny.
    const blank = findMinuteStreaks(list.slice(0, 4), flows, 'scored')
    expect(blank.map((streak) => [streak.size, streak.live])).toEqual([[10, false], [250, false], [130, true]])
    expect(blank[1].minutes?.goal?.minute).toBe(50)
  })
})
