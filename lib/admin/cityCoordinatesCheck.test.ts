import { describe, expect, it } from 'vitest'
import { buildCityCoordinatesCheck } from './cityCoordinatesCheck'

describe('buildCityCoordinatesCheck', () => {
  it('miasto raz na listę; liczba meczów i ostatni mecz; najpierw najwięcej', () => {
    const rows = buildCityCoordinatesCheck(
      [
        { cityId: 'a', cityName: 'Abc', date: '1999-05-01' },
        { cityId: 'b', cityName: 'Bcd', date: '2001-03-02' },
        { cityId: 'b', cityName: 'Bcd', date: '2004-10-09' },
      ],
      [],
    )
    expect(rows).toEqual([
      { list: 'matches', cityId: 'b', cityName: 'Bcd', detail: '2 mecze, ostatni 09.10.2004' },
      { list: 'matches', cityId: 'a', cityName: 'Abc', detail: '1 mecz — 01.05.1999' },
    ])
  })

  it('urodzeni: osoba raz (kilka meczów), nazwiska alfabetycznie, ponad cztery — „i N innych”', () => {
    const people = ['Ewa', 'Adam', 'Celina', 'Bogdan', 'Darek', 'Filip']
    const births = [
      ...people.map((name, index) => ({ cityId: 'w', cityName: 'Wieś', personId: `p${index}`, personName: name })),
      { cityId: 'w', cityName: 'Wieś', personId: 'p0', personName: 'Ewa' },
      { cityId: 'm', cityName: 'Miasto', personId: 'q', personName: 'Jan' },
    ]
    expect(buildCityCoordinatesCheck([], births)).toEqual([
      { list: 'births', cityId: 'w', cityName: 'Wieś', detail: 'Adam, Bogdan, Celina, Darek i 2 innych' },
      { list: 'births', cityId: 'm', cityName: 'Miasto', detail: 'Jan' },
    ])
  })
})
