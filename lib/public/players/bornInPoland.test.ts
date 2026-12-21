import { describe, expect, it } from 'vitest'
import { birthPlaceLabel, isBornInPoland } from '@/lib/public/players/bornInPoland'

const person = (atBirth: string | null, today: string | null) => ({ birth_country_name: atBirth, birth_country_current_name: today })

describe('isBornInPoland', () => {
  it('liczy Polskę w dniu urodzenia albo dzisiejszą Polskę', () => {
    expect(isBornInPoland(person('Polska', 'Polska'))).toBe(true) // Klose, Opole 1978
    expect(isBornInPoland(person('Niemcy', 'Polska'))).toBe(true) // Wrocław 1930
    expect(isBornInPoland(person('Polska', 'Ukraina'))).toBe(true) // Lwów 1930
    expect(isBornInPoland(person('Polska', null))).toBe(true) // bez miasta, kraj wpisany ręcznie
  })
  it('pomija pozostałych', () => {
    expect(isBornInPoland(person('Niemcy', 'Niemcy'))).toBe(false)
    expect(isBornInPoland(person('ZSRR', 'Ukraina'))).toBe(false) // Lwów po 1939
    expect(isBornInPoland(person(null, null))).toBe(false)
  })
})

describe('birthPlaceLabel', () => {
  it('urodzony w Polsce i miasto dziś w Polsce — samo miasto', () => {
    expect(birthPlaceLabel(person('Polska', 'Polska'), { name: 'Opole' })).toBe('Opole')
  })
  it('inny kraj w dniu urodzenia albo dziś — kraj z dopiskiem „dziś”', () => {
    expect(birthPlaceLabel(person('Niemcy', 'Polska'), { name: 'Wrocław' })).toBe('Wrocław, Niemcy (dziś Polska)')
    expect(birthPlaceLabel(person('Polska', 'Ukraina'), { name: 'Lwów' })).toBe('Lwów, Polska (dziś Ukraina)')
  })
  it('bez miasta — sam kraj; bez niczego — null', () => {
    expect(birthPlaceLabel(person('Polska', null), null)).toBe('Polska')
    expect(birthPlaceLabel(person(null, null), null)).toBeNull()
  })
})
