import { describe, expect, it } from 'vitest'
import { competitionKindOf } from '@/components/matches/competitionKinds'
import type { CompetitionKey, StageKey } from '@/lib/public/matches/competition'

const kind = (competitionKey: CompetitionKey, stageKey: StageKey) => competitionKindOf({ competitionKey, stageKey })

describe('competitionKindOf', () => {
  it('dzieli MŚ i ME na turnieje finałowe, eliminacje i baraże', () => {
    expect(kind('WORLD_CUP', 'TOURNAMENT')).toBe('tournament')
    expect(kind('EURO', 'TOURNAMENT')).toBe('tournament')
    expect(kind('WORLD_CUP', 'QUALIFIERS')).toBe('qualifiers')
    expect(kind('EURO', 'QUALIFIERS')).toBe('qualifiers')
    expect(kind('WORLD_CUP', 'PLAYOFFS')).toBe('playoffs')
    expect(kind('EURO', 'PLAYOFFS')).toBe('playoffs')
  })

  it('baraże Ligi Narodów są barażami, reszta Ligi — Ligą Narodów', () => {
    expect(kind('NATIONS_LEAGUE', 'PLAYOFFS')).toBe('playoffs')
    expect(kind('NATIONS_LEAGUE', 'TOURNAMENT')).toBe('nations')
  })

  it('towarzyskie i inne rozgrywki — niezależnie od fazy', () => {
    expect(kind('FRIENDLY', 'TOURNAMENT')).toBe('friendly')
    expect(kind('OTHER', 'QUALIFIERS')).toBe('other')
    expect(kind('OTHER', 'PLAYOFFS')).toBe('other')
  })
})
