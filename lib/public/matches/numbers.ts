// Numer meczu reprezentacji: chronologicznie wśród faktycznie rozegranych meczów publicznych (data, godzina, id).
// Walkower zostaje na listach, ale bez numeru (oznaczenie „W”) — numer ostatniego meczu = liczba rozegranych meczów.
// Wspólne dla kart Mecze i Kluby (wydzielone 2026-12-27 z PublicMatchesV2 — bez zmian w liczeniu).

import type { PublicMatch } from '@/lib/public/matches/catalog'

// Data i godzina meczu jako liczba (sortowanie): 202406161800.
function dateNumber(match: PublicMatch): number {
  return Number(`${match.date.replace(/-/g, '')}${(match.time ?? '00:00').slice(0, 5).replace(':', '')}`)
}

export function buildMatchNumbers(matches: readonly PublicMatch[]): Map<number, number> {
  const played = matches
    .filter((match) => match.status === 'FINISHED' && match.resultType !== 'WALKOVER')
    .sort((a, b) => dateNumber(a) - dateNumber(b) || a.id.localeCompare(b.id))
  return new Map(played.map((match, index) => [match.idx, index + 1]))
}
