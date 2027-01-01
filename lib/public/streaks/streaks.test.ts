import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import {
  currentStreak,
  findStreaks,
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
    const groups = groupStreaks(rivals, (item) => item.opponentSuccessorId, resultHit('wins'))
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
})
