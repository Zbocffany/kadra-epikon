import { describe, expect, it } from 'vitest'
import { fastestToGoals, isFastestTarget } from '@/lib/public/players/fastestGoals'

// Wiersz występu — tylko pola używane przez „Najszybciej”.
type Row = { played: boolean; goals: number; minutes: number; goalMinutes: number[] | null; match: { date: string } }
const row = (date: string, goals: number, minutes = 90, goalMinutes: number[] | null = [], played = true): Row => ({
  played,
  goals,
  minutes,
  goalMinutes,
  match: { date },
})

describe('fastestToGoals', () => {
  it('liczy występy do meczu z N-tym golem włącznie i minuty do chwili gola', () => {
    const rows = [
      row('2020-03-01', 1, 90, [30]),
      row('2020-01-01', 0, 45),
      row('2020-05-01', 2, 60, [10, 55]),
    ]
    // Kolejność chronologiczna: 0 goli (45 min), 1 gol (90 min), 2 gole.
    expect(fastestToGoals(rows, 1)).toMatchObject({ matches: 2, minutes: 45 + 30, goalInMatch: 1 })
    expect(fastestToGoals(rows, 2)).toMatchObject({ matches: 3, minutes: 45 + 90 + 10, goalInMatch: 1 })
    expect(fastestToGoals(rows, 3)).toMatchObject({ matches: 3, minutes: 45 + 90 + 55, minuteInMatch: 55, goalInMatch: 2 })
    expect(fastestToGoals(rows, 3)?.row.match.date).toBe('2020-05-01')
  })

  it('za mało goli — null', () => {
    expect(fastestToGoals([row('2020-01-01', 2, 90, [1, 2])], 3)).toBeNull()
    expect(fastestToGoals([], 1)).toBeNull()
  })

  it('pomija mecze bez wejścia na boisko', () => {
    const rows = [row('2020-01-01', 0, 0, [], false), row('2020-02-01', 1, 90, [5])]
    expect(fastestToGoals(rows, 1)).toMatchObject({ matches: 1, minutes: 5 })
  })

  it('minuta gola nie większa niż minuty w meczu; bez minut goli w danych — null', () => {
    expect(fastestToGoals([row('2020-01-01', 1, 20, [25])], 1)?.minutes).toBe(20)
    expect(fastestToGoals([row('2020-01-01', 1, 90, null)], 1)).toMatchObject({ matches: 1, minutes: null, minuteInMatch: null })
    // Lista krótsza niż liczba goli (niespójne dane) — też null zamiast zgadywania.
    expect(fastestToGoals([row('2020-01-01', 2, 90, [10])], 2)?.minutes).toBeNull()
  })
})

describe('isFastestTarget', () => {
  it('tylko progi z przycisków', () => {
    expect(isFastestTarget(10)).toBe(true)
    expect(isFastestTarget(50)).toBe(true)
    expect(isFastestTarget(15)).toBe(false)
  })
})
