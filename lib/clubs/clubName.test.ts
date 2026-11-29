import { describe, expect, it } from 'vitest'
import { clubNameOn, clubOptionNames, type ClubNamePeriod } from '@/lib/clubs/clubName'

// Legia: CWKS w latach 1949–1956, wcześniej (od początku) WKS Legia.
const periods: ClubNamePeriod[] = [
  { name: 'WKS Legia', valid_from: null, valid_to: '1948-12-31' },
  { name: 'CWKS Warszawa', valid_from: '1949-01-01', valid_to: '1956-12-31' },
]

describe('nazwa klubu w danym dniu', () => {
  it('bierze okres obejmujący dzień (obie daty włącznie)', () => {
    expect(clubNameOn('Legia Warszawa', periods, '1949-01-01')).toBe('CWKS Warszawa')
    expect(clubNameOn('Legia Warszawa', periods, '1956-12-31')).toBe('CWKS Warszawa')
    expect(clubNameOn('Legia Warszawa', periods, '1930-05-01')).toBe('WKS Legia')
  })

  it('poza okresami i bez daty — obecna nazwa', () => {
    expect(clubNameOn('Legia Warszawa', periods, '1957-01-01')).toBe('Legia Warszawa')
    expect(clubNameOn('Legia Warszawa', periods, null)).toBe('Legia Warszawa')
    expect(clubNameOn('Wisła Kraków', [], '1960-01-01')).toBe('Wisła Kraków')
  })

  it('akceptuje datę z godziną', () => {
    expect(clubNameOn('Legia Warszawa', periods, '1950-06-01T00:00:00Z')).toBe('CWKS Warszawa')
  })
})

describe('etykieta klubu w formularzu meczu', () => {
  it('mecz w okresie dawnej nazwy: dawna nazwa + „dziś …”', () => {
    expect(clubOptionNames('Legia Warszawa', periods, '1955-05-01')).toEqual({
      name: 'CWKS Warszawa',
      todaySuffix: 'dziś Legia Warszawa',
      hint: 'inne nazwy: WKS Legia',
      searchText: 'Legia Warszawa | WKS Legia | CWKS Warszawa',
    })
  })

  it('mecz z obecną nazwą: dawne nazwy w podpowiedzi', () => {
    expect(clubOptionNames('Legia Warszawa', periods, '2010-05-01')).toMatchObject({
      name: 'Legia Warszawa',
      todaySuffix: null,
      hint: 'dawniej: WKS Legia, CWKS Warszawa',
    })
  })

  it('klub bez dawnych nazw: bez podpowiedzi', () => {
    expect(clubOptionNames('Raków', [], '2010-05-01')).toEqual({ name: 'Raków', todaySuffix: null, hint: null, searchText: 'Raków' })
  })
})
