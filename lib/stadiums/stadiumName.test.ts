import { describe, expect, it } from 'vitest'
import {
  stadiumFormerNames,
  stadiumNamesOn,
  stadiumNeedsShortName,
  stadiumOptionNames,
  type StadiumNamePeriod,
} from '@/lib/stadiums/stadiumName'

// Puskas Ferenc Stadion: do 2002 r. Népstadion (z krótką „Népstadion”), wcześniej jeszcze inna nazwa.
const puskas = { name: 'Puskas Ferenc Stadion', shortName: 'Puskas Ferenc' }
const periods: StadiumNamePeriod[] = [
  { name: 'Nepstadion', short_name: null, valid_from: '1953-08-20', valid_to: '2002-04-30', note: null },
  { name: 'Stadion Ludowy', short_name: 'Ludowy', valid_from: null, valid_to: '1953-08-19', note: null },
]

describe('nazwa stadionu w danym dniu', () => {
  it('bierze okres obejmujący dzień (obie daty włącznie)', () => {
    expect(stadiumNamesOn(puskas, periods, '1977-04-13').name).toBe('Nepstadion')
    expect(stadiumNamesOn(puskas, periods, '2002-04-30').name).toBe('Nepstadion')
    expect(stadiumNamesOn(puskas, periods, '1950-01-01')).toEqual({ name: 'Stadion Ludowy', shortName: 'Ludowy', note: null })
  })

  it('poza okresami i bez daty — obecna nazwa i obecna krótka', () => {
    expect(stadiumNamesOn(puskas, periods, '2003-10-11')).toEqual({ name: 'Puskas Ferenc Stadion', shortName: 'Puskas Ferenc', note: null })
    expect(stadiumNamesOn(puskas, periods, null).name).toBe('Puskas Ferenc Stadion')
  })

  it('dawna nazwa bez krótkiej — jej pełna nazwa, nigdy dzisiejsza krótka', () => {
    expect(stadiumNamesOn(puskas, periods, '1977-04-13').shortName).toBe('Nepstadion')
  })

  it('bez krótkiej nazwy — pełna; uwaga o obiekcie z okresu', () => {
    const wembley = [{ name: 'Wembley', short_name: null, valid_from: null, valid_to: '2000-10-07', note: 'stary stadion, rozebrany w 2003 r.' }]
    expect(stadiumNamesOn({ name: 'Wembley', shortName: null }, wembley, '1989-06-03')).toEqual({ name: 'Wembley', shortName: 'Wembley', note: 'stary stadion, rozebrany w 2003 r.' })
    expect(stadiumNamesOn({ name: 'Wembley', shortName: null }, wembley, '2021-03-31').note).toBeNull()
  })
})

describe('dawne nazwy i krótka nazwa', () => {
  it('od najstarszej, bez obecnej i bez powtórzeń', () => {
    expect(stadiumFormerNames('Puskas Ferenc Stadion', periods)).toEqual(['Stadion Ludowy', 'Nepstadion'])
    expect(stadiumFormerNames('Wembley', [{ name: 'Wembley', short_name: null, valid_from: null, valid_to: '2000-10-07', note: 'stary' }])).toEqual([])
  })

  it('krótka nazwa wymagana powyżej 30 znaków', () => {
    expect(stadiumNeedsShortName('Stadion im. Zdzisława Krzyszkowiaka')).toBe(true)
    expect(stadiumNeedsShortName('Stadion Miejski w Kielcach')).toBe(false)
    expect(stadiumNeedsShortName('a'.repeat(30))).toBe(false)
  })
})

describe('etykieta stadionu w formularzu meczu', () => {
  it('mecz w okresie dawnej nazwy: dawna nazwa + „dziś …”, pozostałe w podpowiedzi', () => {
    expect(stadiumOptionNames('Puskas Ferenc Stadion', periods, '1977-04-13')).toEqual({
      name: 'Nepstadion',
      todaySuffix: 'dziś Puskas Ferenc Stadion',
      hint: 'inne nazwy: Stadion Ludowy',
      searchText: 'Puskas Ferenc Stadion | Nepstadion | Stadion Ludowy',
    })
  })

  it('mecz pod obecną nazwą albo bez daty: obecna + „dawniej …”', () => {
    expect(stadiumOptionNames('Puskas Ferenc Stadion', periods, null)).toMatchObject({
      name: 'Puskas Ferenc Stadion',
      todaySuffix: null,
      hint: 'dawniej: Stadion Ludowy, Nepstadion',
    })
    expect(stadiumOptionNames('Stadion Narodowy', [], '2020-01-01')).toMatchObject({ name: 'Stadion Narodowy', hint: null })
  })
})
