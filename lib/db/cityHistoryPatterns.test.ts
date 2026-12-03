import { describe, expect, it } from 'vitest'
import { groupCityHistoryPatterns } from './cityHistoryPatterns'

const CS = 'cs'
const SK = 'sk'
const CZ = 'cz'

describe('groupCityHistoryPatterns', () => {
  const names = new Map([
    ['koszyce', 'Koszyce'],
    ['bratyslawa', 'Bratysława'],
    ['zylina', 'Żylina'],
    ['nitra', 'Nitra'],
    ['praga', 'Praga'],
  ])
  const slovak = (city: string) => [
    // celowo w odwrotnej kolejności — funkcja układa chronologicznie
    { city_id: city, country_id: SK, valid_from: '1993-01-01', valid_to: null },
    { city_id: city, country_id: CS, valid_from: null, valid_to: '1992-12-31' },
  ]

  it('łączy miasta o tym samym ciągu okresów i liczy je', () => {
    const rows = [
      ...slovak('koszyce'),
      ...slovak('bratyslawa'),
      ...slovak('zylina'),
      ...slovak('nitra'),
      { city_id: 'praga', country_id: CS, valid_from: null, valid_to: '1992-12-31' },
      { city_id: 'praga', country_id: CZ, valid_from: '1993-01-01', valid_to: null },
    ]
    const patterns = groupCityHistoryPatterns(rows, names)

    expect(patterns).toHaveLength(2)
    expect(patterns[0].cityCount).toBe(4)
    expect(patterns[0].currentCountryId).toBe(SK)
    expect(patterns[0].periods).toEqual([
      { country_id: CS, valid_from: null, valid_to: '1992-12-31' },
      { country_id: SK, valid_from: '1993-01-01', valid_to: null },
    ])
    // przykłady alfabetycznie (polskie litery), najwyżej 3
    expect(patterns[0].examples).toEqual(['Bratysława', 'Koszyce', 'Nitra'])
    expect(patterns[1]).toMatchObject({ cityCount: 1, currentCountryId: CZ, examples: ['Praga'] })
  })

  it('inna data choćby o jeden dzień to osobny ciąg', () => {
    const rows = [
      ...slovak('koszyce'),
      { city_id: 'nitra', country_id: CS, valid_from: null, valid_to: '1992-12-30' },
      { city_id: 'nitra', country_id: SK, valid_from: '1992-12-31', valid_to: null },
    ]
    expect(groupCityHistoryPatterns(rows, names)).toHaveLength(2)
  })

  it('kraj dzisiejszy to kraj okresu otwartego', () => {
    const rows = [
      { city_id: 'x', country_id: 'de', valid_from: null, valid_to: '1945-01-01' },
      { city_id: 'x', country_id: 'pl', valid_from: '1945-01-01', valid_to: null },
    ]
    expect(groupCityHistoryPatterns(rows, new Map())[0]).toMatchObject({ currentCountryId: 'pl', examples: [] })
  })
})
