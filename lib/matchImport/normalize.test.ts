import { describe, expect, it } from 'vitest'
import { foldText, levenshtein, phoneticKey, similarNames, withoutQualifier } from './normalize'

describe('normalize', () => {
  it('foldText: bez znaków diakrytycznych, także ł, đ, ß', () => {
    expect(foldText('Łódź-Widzew')).toBe('lodz widzew')
    expect(foldText('Sušić')).toBe(foldText('Susić'))
    expect(foldText('Đorđević')).toBe('djordjevic'.replace('dj', 'd').replace('dj', 'd'))
    expect(foldText('Zötzsche')).toBe('zotzsche')
    expect(foldText('Stanojkowiḱ')).toBe('stanojkowik')
  })

  it('phoneticKey: różne transkrypcje dają ten sam klucz', () => {
    expect(phoneticKey('Panczew')).toBe(phoneticKey('Pančev'))
    expect(phoneticKey('Błochin')).toBe(phoneticKey('Blokhin'))
    // „ch” jest dwuznaczne (ang. = pol. „cz”, pol. = „h”) — klucze różnią się o 1 literę, similarNames łączy
    expect(phoneticKey('Szewczyk')).not.toBe(phoneticKey('Shevchyk'))
    expect(similarNames('Szewczyk', 'Shevchyk')).toBe(true)
  })

  it('similarNames: jedna litera różnicy w kluczu', () => {
    expect(similarNames('Stanojkowiḱ', 'Stanojković')).toBe(true)
    expect(similarNames('Dziekanowski', 'Rijkaard')).toBe(false)
    expect(similarNames('Marcin', 'Michał')).toBe(false)
  })

  it('levenshtein i withoutQualifier', () => {
    expect(levenshtein('kot', 'kat')).toBe(1)
    expect(levenshtein('', 'abc')).toBe(3)
    expect(withoutQualifier('Duszniki (Wielkopolska)')).toBe('Duszniki')
  })
})
