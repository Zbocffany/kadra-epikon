import { describe, expect, it } from 'vitest'
import { isInMatchScope, isPublicMatch, isPublicStatsMatch, onlyPublicMatches } from '@/lib/matches/visibility'

describe('reguła widoczności meczów (jak SQL is_public_match / is_public_stats_match)', () => {
  it('publicznie: COMPLETE / VERIFIED albo zaplanowany', () => {
    expect(isPublicMatch('VERIFIED', 'FINISHED')).toBe(true)
    expect(isPublicMatch('COMPLETE', 'FINISHED')).toBe(true)
    expect(isPublicMatch('PARTIAL', 'FINISHED')).toBe(false)
    expect(isPublicMatch('DRAFT', 'FINISHED')).toBe(false)
    expect(isPublicMatch('DRAFT', 'SCHEDULED')).toBe(true)
    expect(isPublicMatch(null, null)).toBe(false)
  })

  it('statystyki: COMPLETE / VERIFIED i nie zaplanowany', () => {
    expect(isPublicStatsMatch('VERIFIED', 'FINISHED')).toBe(true)
    expect(isPublicStatsMatch('VERIFIED', 'SCHEDULED')).toBe(false)
    expect(isPublicStatsMatch('DRAFT', 'SCHEDULED')).toBe(false)
    expect(isPublicStatsMatch('PARTIAL', 'FINISHED')).toBe(false)
  })

  it('zakres: admin widzi wszystko, wersja publiczna tylko mecze statystyk', () => {
    expect(isInMatchScope({}, 'DRAFT', 'FINISHED')).toBe(true)
    expect(isInMatchScope({ publicOnly: true }, 'DRAFT', 'FINISHED')).toBe(false)
    expect(isInMatchScope({ publicOnly: true }, 'COMPLETE', 'FINISHED')).toBe(true)
  })

  it('filtruje listy meczów', () => {
    const rows = [
      { id: 'a', editorial_status: 'VERIFIED', match_status: 'FINISHED' },
      { id: 'b', editorial_status: 'PARTIAL', match_status: 'FINISHED' },
      { id: 'c', editorial_status: 'DRAFT', match_status: 'SCHEDULED' },
    ]
    expect(onlyPublicMatches(rows).map((row) => row.id)).toEqual(['a', 'c'])
  })
})
