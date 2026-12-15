import { describe, expect, it } from 'vitest'
import { numberGroups, numberInOrder } from '@/lib/public/numbering'

describe('numberInOrder', () => {
  it('ten sam moment = ten sam numer, następny pomija zajęte miejsca (1, 1, 3)', () => {
    const firsts: Array<[string, number]> = [['c', 5], ['a', 1], ['b', 1], ['d', 5], ['e', 9]]
    expect(Object.fromEntries(numberInOrder(firsts, (x, y) => x - y))).toEqual({ a: 1, b: 1, c: 3, d: 3, e: 5 })
  })

  it('pusta lista — pusta mapa', () => {
    expect(numberInOrder<string, number>([], (x, y) => x - y).size).toBe(0)
  })
})

describe('numberGroups', () => {
  it('jedenastka z numerem 1, kolejny debiutant — 12', () => {
    const eleven = Array.from({ length: 11 }, (_, index) => `p${index}`)
    expect(numberGroups([eleven, ['x'], [], ['y', 'z'], ['w']]).map((group) => [group.number, group.items.length])).toEqual([
      [1, 11],
      [12, 1],
      [13, 2],
      [15, 1],
    ])
  })
})
