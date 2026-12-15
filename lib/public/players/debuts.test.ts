import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { PlayerRow } from '@/lib/public/players/players'
import { groupByEntry, numberDebuts } from '@/lib/public/players/debuts'

const match = (idx: number, date: string) => ({ idx, id: `m${idx}`, date }) as PublicMatch

type Debut = { name: string; row: PlayerRow }

// Debiut: `start` — 1. skład; liczba — minuta wejścia z ławki; null — z ławki bez minuty w danych.
const debut = (name: string, m: PublicMatch, entry: 'start' | number | null): Debut => ({
  name,
  row: {
    match: m,
    isStarting: entry === 'start',
    played: true,
    subOn: typeof entry === 'number' ? { minute: entry, extra: 0 } : null,
  } as PlayerRow,
})

const byName = (a: Debut, b: Debut) => a.name.localeCompare(b.name)
const rowOf = (item: Debut) => item.row

describe('numberDebuts', () => {
  it('1. skład — jeden numer; następny debiutant dostaje numer równy swojej pozycji', () => {
    const first = match(0, '1921-12-18')
    const eleven = Array.from({ length: 11 }, (_, index) => debut(`p${String(index).padStart(2, '0')}`, first, 'start'))
    const next = debut('n', match(1, '1922-05-14'), 'start')
    const numbers = numberDebuts([next, ...eleven], rowOf, byName).map(({ item, number }) => [item.name, number])
    expect(numbers.filter(([, number]) => number === 1)).toHaveLength(11)
    expect(numbers[numbers.length - 1]).toEqual(['n', 12])
  })

  it('z ławki: według minuty wejścia, ta sama minuta — ten sam numer; przy wspólnym numerze alfabetycznie', () => {
    const m = match(0, '2026-05-31')
    const list = [debut('Wójcik', m, 46), debut('Żukowski', m, 46), debut('Potulski', m, 'start'), debut('Abramowicz', m, 81), debut('Kowal', m, 60)]
    expect(numberDebuts(list, rowOf, byName).map(({ item, number }) => [number, item.name])).toEqual([
      [1, 'Potulski'],
      [2, 'Wójcik'],
      [2, 'Żukowski'],
      [4, 'Kowal'],
      [5, 'Abramowicz'],
    ])
  })

  it('wyjątek: choć jeden nowy z ławki bez minuty — wszyscy nowi z ławki tego meczu wspólnie, po 1. składzie', () => {
    const m = match(0, '1990-01-01')
    const list = [debut('C', m, 70), debut('B', m, null), debut('A', m, 'start'), debut('D', m, 46)]
    expect(numberDebuts(list, rowOf, byName).map(({ item, number }) => [number, item.name])).toEqual([
      [1, 'A'],
      [2, 'B'],
      [2, 'C'],
      [2, 'D'],
    ])
  })
})

describe('groupByEntry', () => {
  it('grupy w kolejności wejścia, kolejność w grupie jak na wejściu', () => {
    const m = match(0, '2000-01-01')
    const groups = groupByEntry([debut('b', m, 46), debut('a', m, 'start'), debut('c', m, 46), debut('d', m, 'start')], rowOf)
    expect(groups.map((group) => group.map((item) => item.name))).toEqual([['a', 'd'], ['b', 'c']])
  })
})
