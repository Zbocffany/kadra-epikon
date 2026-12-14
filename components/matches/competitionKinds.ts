// Rodzaje rozgrywek w karcie Mecze — jedne kategorie dla tabeli Wg rozgrywek → „MŚ i ME razem”, koła Wg rozgrywek
// i słupków „Rozgrywki” na wykresie lat / dekad / miesięcy (decyzje użytkownika 2026-12-14): turnieje finałowe MŚ i ME,
// eliminacje MŚ i ME, baraże (MŚ, ME i Ligi Narodów — osobno, nie w eliminacjach), Liga Narodów (bez baraży), inne
// rozgrywki (dojdą ze starszymi meczami — wszystkie fazy razem), towarzyskie. Kolejność: od turniejów, towarzyskie na
// końcu (bez stawki). Kolory `--kv-chart-comp-*` w globals.css (walidator palety, oba motywy).

import type { PublicMatch } from '@/lib/public/matches/catalog'

export type CompetitionKind = 'tournament' | 'qualifiers' | 'playoffs' | 'nations' | 'other' | 'friendly'
export const COMPETITION_KIND_ORDER: readonly CompetitionKind[] = ['tournament', 'qualifiers', 'playoffs', 'nations', 'other', 'friendly']

// label — wiersz tabeli, legenda i wycinek; full — dymek nazwy wiersza.
export const COMPETITION_KINDS: Record<CompetitionKind, { label: string; full: string; color: string }> = {
  tournament: { label: 'Turnieje finałowe', full: 'Turnieje finałowe MŚ i ME — wszystkie fazy', color: 'var(--kv-chart-comp-tournament)' },
  qualifiers: { label: 'Eliminacje', full: 'Eliminacje MŚ i ME (bez baraży)', color: 'var(--kv-chart-comp-qualifiers)' },
  playoffs: { label: 'Baraże', full: 'Baraże MŚ, ME i Ligi Narodów', color: 'var(--kv-chart-comp-playoffs)' },
  nations: { label: 'Liga Narodów', full: 'Liga Narodów UEFA (bez baraży)', color: 'var(--kv-chart-comp-nations)' },
  other: { label: 'Inne rozgrywki', full: 'Rozgrywki inne niż MŚ, ME i Liga Narodów — wszystkie fazy', color: 'var(--kv-chart-comp-other)' },
  friendly: { label: 'Towarzyskie', full: 'Mecze towarzyskie', color: 'var(--kv-chart-comp-friendly)' },
}

export function competitionKindOf(match: Pick<PublicMatch, 'competitionKey' | 'stageKey'>): CompetitionKind {
  const key = match.competitionKey
  if (key === 'FRIENDLY') return 'friendly'
  if (key === 'OTHER') return 'other'
  if (match.stageKey === 'PLAYOFFS') return 'playoffs'
  if (key === 'NATIONS_LEAGUE') return 'nations'
  return match.stageKey === 'TOURNAMENT' ? 'tournament' : 'qualifiers'
}
