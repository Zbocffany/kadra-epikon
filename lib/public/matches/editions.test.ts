import { describe, expect, it } from 'vitest'
import {
  editionFullName,
  editionGenitiveName,
  editionPhase,
  editionPhaseLabel,
  editionShortName,
  rotationEditionKey,
  type EditionMatch,
} from '@/lib/public/matches/editions'

const match = (competitionKey: EditionMatch['competitionKey'], stageKey: EditionMatch['stageKey'], editionYear: number | null): EditionMatch => ({
  competitionKey,
  stageKey,
  editionYear,
})

describe('nazwy edycji', () => {
  it('skróty i pełne nazwy', () => {
    expect(editionShortName(match('EURO', 'QUALIFIERS', 2024))).toBe('ME 2024')
    expect(editionShortName(match('WORLD_CUP', 'TOURNAMENT', 2022))).toBe('MŚ 2022')
    expect(editionShortName(match('NATIONS_LEAGUE', 'TOURNAMENT', 2024))).toBe('LN 2024/25')
    expect(editionShortName(match('NATIONS_LEAGUE', 'TOURNAMENT', 2099))).toBe('LN 2099/00')
    expect(editionFullName(match('EURO', 'TOURNAMENT', 2020))).toBe('Mistrzostwa Europy 2020')
    expect(editionFullName(match('NATIONS_LEAGUE', 'TOURNAMENT', 2018))).toBe('Liga Narodów 2018/19')
    expect(editionGenitiveName(match('WORLD_CUP', 'QUALIFIERS', 2026))).toBe('Mistrzostw Świata 2026')
  })

  it('mecze bez edycji', () => {
    expect(editionShortName(match('FRIENDLY', 'TOURNAMENT', null))).toBeNull()
    expect(editionShortName(match('OTHER', 'TOURNAMENT', 1972))).toBeNull()
    expect(editionFullName(match('EURO', 'QUALIFIERS', null))).toBeNull()
  })
})

describe('fazy i granica rotacji', () => {
  it('eliminacje z barażami to jedna faza, turniej drugą; Liga Narodów jedną', () => {
    expect(editionPhase(match('EURO', 'QUALIFIERS', 2024))).toBe('QUALIFYING')
    expect(editionPhase(match('EURO', 'PLAYOFFS', 2024))).toBe('QUALIFYING')
    expect(editionPhase(match('EURO', 'TOURNAMENT', 2024))).toBe('FINALS')
    expect(editionPhase(match('NATIONS_LEAGUE', 'PLAYOFFS', 2024))).toBe('FINALS')
  })

  it('klucz rotacji', () => {
    expect(rotationEditionKey(match('EURO', 'QUALIFIERS', 2024))).toBe(rotationEditionKey(match('EURO', 'PLAYOFFS', 2024)))
    expect(rotationEditionKey(match('EURO', 'QUALIFIERS', 2024))).not.toBe(rotationEditionKey(match('EURO', 'TOURNAMENT', 2024)))
    expect(rotationEditionKey(match('EURO', 'TOURNAMENT', 2024))).not.toBe(rotationEditionKey(match('WORLD_CUP', 'TOURNAMENT', 2024)))
    expect(rotationEditionKey(match('FRIENDLY', 'TOURNAMENT', null))).toBeNull()
    expect(rotationEditionKey(match('OTHER', 'TOURNAMENT', null))).toBeNull()
  })

  it('opis fazy', () => {
    expect(editionPhaseLabel(match('EURO', 'PLAYOFFS', 2024))).toBe('ME 2024 / eliminacje')
    expect(editionPhaseLabel(match('WORLD_CUP', 'TOURNAMENT', 2022))).toBe('MŚ 2022 / turniej')
    expect(editionPhaseLabel(match('NATIONS_LEAGUE', 'TOURNAMENT', 2024))).toBe('LN 2024/25')
    expect(editionPhaseLabel(match('FRIENDLY', 'TOURNAMENT', null))).toBeNull()
  })
})
