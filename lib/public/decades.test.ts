import { describe, expect, it } from 'vitest'
import { careerDecade, careerDecades, DECADES, decadeOfYear, decadeRange } from './decades'

describe('decades', () => {
  it('lists the scale from 1921 to 2021', () => {
    expect(DECADES[0]).toBe(1921)
    expect(DECADES[DECADES.length - 1]).toBe(2021)
    expect(DECADES).toHaveLength(11)
  })

  it('uses the decades of the Wg dekad views and clamps to the scale', () => {
    expect(decadeOfYear(1921)).toBe(1921)
    expect(decadeOfYear(1930)).toBe(1921)
    expect(decadeOfYear(1980)).toBe(1971)
    expect(decadeOfYear(1981)).toBe(1981)
    expect(decadeOfYear(1915)).toBe(1921)
    expect(decadeOfYear(2034)).toBe(2021)
  })

  it('picks the decade with most matches', () => {
    // Lato: debiut 1971, ostatni mecz 1984 — większość w dekadzie 1971–1980.
    expect(careerDecade([1971, 1972, 1974, 1974, 1978, 1980, 1984])).toBe(1971)
    expect(careerDecade([2019, 2021, 2022])).toBe(2021)
  })

  it('returns null without matches', () => {
    expect(careerDecade([])).toBeNull()
  })

  it('breaks a tie by the middle match of the career', () => {
    // Po 3 mecze w 1971–1980 i 1981–1990; środek kariery 1979 (średnia 1973 i 1985) — bliżej 1971–1980 (środek 1975,5).
    expect(careerDecade([1971, 1972, 1973, 1985, 1986, 1987])).toBe(1971)
    // Środek kariery 1981 — bliżej 1981–1990 (środek 1985,5).
    expect(careerDecade([1979, 1980, 1980, 1982, 1983, 1984])).toBe(1981)
    // Środek 1980,5 — równo od obu dekad (środki 1975,5 i 1985,5), więc późniejsza.
    expect(careerDecade([1979, 1980, 1981, 1982])).toBe(1981)
  })

  it('breaks a tie between distant decades by the middle match', () => {
    // Po 3 mecze w 1971–1980 i 1991–2000, jeden w 1981–1990: środkowy mecz 1986 — bliżej 1991–2000 (9,5 wobec 10,5).
    expect(careerDecade([1975, 1976, 1977, 1986, 1993, 1994, 1995])).toBe(1991)
    // Środkowy mecz 1985 — bliżej 1971–1980.
    expect(careerDecade([1975, 1976, 1977, 1985, 1993, 1994, 1995])).toBe(1971)
  })

  it('maps people to decades', () => {
    const people = [
      { id: 'a', years: [1951, 1952] },
      { id: 'b', years: [] as number[] },
      { id: 'c', years: [2005] },
    ]
    const map = careerDecades(people, (p) => p.id, (p) => p.years)
    expect([...map]).toEqual([['a', 1951], ['c', 2001]])
  })

  it('formats a decade range', () => {
    expect(decadeRange(1971)).toBe('1971–1980')
  })
})
