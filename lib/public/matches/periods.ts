// Okresy karty Mecze (dekady + „Najbliższe”) — wspólne dla serwera (pierwszy widok) i przeglądarki.

import type { PublicMatch } from '@/lib/public/matches/catalog'

export type DecadeFilter = { startYear: number; endYear: number }

export const UPCOMING_PERIOD = 'upcoming'

function decadeStartForYear(year: number): number {
  return Math.floor((year - 1) / 10) * 10 + 1
}

// Dekady od najnowszej (np. 2021–2030, 2011–2020, …).
export function buildDecades(matches: readonly PublicMatch[]): DecadeFilter[] {
  let minYear = Infinity
  let maxYear = -Infinity
  for (const match of matches) {
    if (match.year < minYear) minYear = match.year
    if (match.year > maxYear) maxYear = match.year
  }
  if (!Number.isFinite(minYear)) return []
  const decades: DecadeFilter[] = []
  for (let start = decadeStartForYear(maxYear); start >= decadeStartForYear(minYear); start -= 10) {
    decades.push({ startYear: start, endYear: start + 9 })
  }
  return decades
}

// Bez parametru (lub z nieznanym) otwiera się najnowsza dekada.
export function normalizePeriod(period: string | null | undefined, decades: readonly DecadeFilter[]): string {
  if (period === UPCOMING_PERIOD) return UPCOMING_PERIOD
  if (period && decades.some((decade) => String(decade.startYear) === period)) return period
  return decades[0] ? String(decades[0].startYear) : UPCOMING_PERIOD
}

// Kolejność listy: od najnowszych (data, godzina, id — jak dotychczasowe zapytanie listy meczów).
function newestFirst(a: PublicMatch, b: PublicMatch): number {
  return b.date.localeCompare(a.date) || (b.time ?? '99').localeCompare(a.time ?? '99') || b.id.localeCompare(a.id)
}

export function matchesForPeriod(matches: readonly PublicMatch[], period: string): PublicMatch[] {
  if (period === UPCOMING_PERIOD) return matches.filter((match) => match.status === 'SCHEDULED').sort(newestFirst)
  const startYear = Number(period)
  if (!Number.isFinite(startYear)) return []
  return matches.filter((match) => match.year >= startYear && match.year <= startYear + 9).sort(newestFirst)
}
