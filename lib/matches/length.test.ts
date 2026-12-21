import { describe, expect, it } from 'vitest'
import { abandonedNote, hasExtraTime, matchRegularEnd } from '@/lib/matches/length'

describe('matchRegularEnd', () => {
  it('90 minut, z dogrywką 120 (także złoty gol i karne po dogrywce)', () => {
    expect(matchRegularEnd('REGULAR_TIME')).toBe(90)
    expect(matchRegularEnd('PENALTIES')).toBe(90)
    expect(matchRegularEnd(null)).toBe(90)
    expect(matchRegularEnd('EXTRA_TIME')).toBe(120)
    expect(matchRegularEnd('EXTRA_TIME_AND_PENALTIES')).toBe(120)
    expect(matchRegularEnd('GOLDEN_GOAL')).toBe(120)
    expect(hasExtraTime('GOLDEN_GOAL')).toBe(true)
    expect(hasExtraTime(undefined)).toBe(false)
  })

  it('mecz przerwany (wynik z boiska) — minuta przerwania, najwyżej pełny czas', () => {
    // Malta – Polska 1980: przerwany w 77. minucie.
    expect(matchRegularEnd('REGULAR_TIME', 77)).toBe(77)
    expect(matchRegularEnd('EXTRA_TIME', 100)).toBe(100)
    expect(matchRegularEnd('REGULAR_TIME', 100)).toBe(90)
    expect(matchRegularEnd('REGULAR_TIME', null)).toBe(90)
    expect(matchRegularEnd('REGULAR_TIME', 0)).toBe(90)
  })
})

describe('abandonedNote', () => {
  it('notka przy wyniku; walkower — zweryfikowany; bez minuty — null', () => {
    expect(abandonedNote(77, 'REGULAR_TIME')).toBe('Mecz przerwany w 77. minucie, zaliczono wynik z boiska')
    expect(abandonedNote(60, 'WALKOVER')).toBe('Mecz przerwany w 60. minucie, zweryfikowany jako walkower')
    expect(abandonedNote(null, 'REGULAR_TIME')).toBeNull()
    expect(abandonedNote(undefined)).toBeNull()
  })
})
