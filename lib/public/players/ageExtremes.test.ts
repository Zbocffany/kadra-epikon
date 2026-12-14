import { describe, expect, it } from 'vitest'
import { buildMatchExtremes, countExtremes, extremeNeighbours, isExtreme } from '@/lib/public/players/ageExtremes'
import type { PlayerRow } from '@/lib/public/players/players'

// Wiersz występu — tylko pola używane przez najmłodszego / najstarszego.
const row = (idx: number, played = true) => ({ played, match: { idx } }) as unknown as PlayerRow

const people = [
  { person: 'A', birthDate: '1990-05-01', rows: [row(1), row(2), row(3)] },
  { person: 'B', birthDate: '1995-02-10', rows: [row(1), row(2)] },
  // C — na ławce w meczu 1 (nie liczy się), w meczu 2 ten sam dzień urodzenia co B.
  { person: 'C', birthDate: '1995-02-10', rows: [row(1, false), row(2)] },
  { person: 'D', birthDate: '1985-11-30', rows: [row(2), row(3)] },
  // E — bez daty urodzenia: mecz 4 pominięty.
  { person: 'E', birthDate: null, rows: [row(4)] },
  { person: 'F', birthDate: '2000-01-01', rows: [row(4)] },
  // G — jedyny zawodnik meczu 5 w danych: mecz pominięty.
  { person: 'G', birthDate: '1999-09-09', rows: [row(5)] },
]

describe('buildMatchExtremes', () => {
  const extremes = buildMatchExtremes(people)

  it('tylko mecze z co najmniej dwoma grającymi i datami urodzenia wszystkich', () => {
    expect([...extremes.keys()].sort()).toEqual([1, 2, 3])
    expect(extremes.get(1)?.players.map((item) => item.person)).toEqual(['A', 'B'])
  })

  it('najmłodszy i najstarszy — ten sam dzień urodzenia liczy się obu', () => {
    const match2 = extremes.get(2)!
    expect(isExtreme(match2, '1995-02-10', 'young')).toBe(true)
    expect(isExtreme(match2, '1985-11-30', 'old')).toBe(true)
    expect(isExtreme(match2, '1990-05-01', 'young')).toBe(false)
    expect(isExtreme(match2, '1990-05-01', 'old')).toBe(false)
  })

  it('liczy mecze zawodnika', () => {
    expect(countExtremes(people[0].rows, '1990-05-01', extremes)).toEqual({ young: 1, old: 1 })
    expect(countExtremes(people[1].rows, '1995-02-10', extremes)).toEqual({ young: 2, old: 0 })
    expect(countExtremes(people[2].rows, '1995-02-10', extremes)).toEqual({ young: 1, old: 0 })
    expect(countExtremes(people[3].rows, '1985-11-30', extremes)).toEqual({ young: 0, old: 2 })
    expect(countExtremes(people[5].rows, '2000-01-01', extremes)).toEqual({ young: 0, old: 0 })
    expect(countExtremes(people[4].rows, null, extremes)).toEqual({ young: 0, old: 0 })
  })

  it('sąsiedzi rekordu: ex aequo i drugi w kolejności', () => {
    const match2 = extremes.get(2)!
    expect(extremeNeighbours(match2, 'B', '1995-02-10', 'young')).toEqual({ tied: ['C'], next: { person: 'A', birthDate: '1990-05-01' } })
    expect(extremeNeighbours(match2, 'D', '1985-11-30', 'old')).toEqual({ tied: [], next: { person: 'A', birthDate: '1990-05-01' } })
  })
})
