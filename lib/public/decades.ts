// Dekady — kolor wierszy „Oznacz dekady kolorem” (pomysł i decyzje użytkownika 2026-12-17). Kolor dostaje każdy wiersz,
// który ma „kiedy” (zasada użytkownika 2026-12-18): mecz — dekada meczu, rok i dekada — ich dekada, osoba — dekada,
// w której rozegrała najwięcej meczów (piłkarz — zagrane mecze, trener — prowadzone, sędzia — sędziowane), ze wszystkich
// jej meczów, bez filtrów — kolor jest stałą cechą osoby, ten sam w każdej zakładce i przy każdym filtrze. Remis — dekada
// bliższa środkowemu meczowi kariery (przy równej odległości — późniejsza).
// Dekady jak w widokach Wg dekad (Mecze, Debiuty): 1921–1930, 1931–1940 … (`decadeStartForYear`), klucz = pierwszy rok.
// Skala (sepia: im starsza dekada, tym mocniejsza; 2021–2030 bez koloru) — tokeny `--kv-decade-*` w app/globals.css;
// przełącznik, legenda i atrybut wiersza — components/kadra-v2/KadraV2Decades.tsx.

import { decadeStartForYear } from '@/lib/public/matches/periods'

export const FIRST_DECADE = 1921
export const LAST_DECADE = 2021

// Dekady skali (1921 … 2021). Mecz po 2030 r. trafia do ostatniej klasy (wtedy dopisać krok skali w globals.css).
export const DECADES: readonly number[] = Array.from({ length: (LAST_DECADE - FIRST_DECADE) / 10 + 1 }, (_, i) => FIRST_DECADE + i * 10)

export function decadeOfYear(year: number): number {
  return Math.min(LAST_DECADE, Math.max(FIRST_DECADE, decadeStartForYear(year)))
}

// Dekada z największą liczbą meczów (lata meczów w dowolnej kolejności); brak meczów — null.
export function careerDecade(years: Iterable<number>): number | null {
  const sorted = [...years].sort((a, b) => a - b)
  if (sorted.length === 0) return null
  const counts = new Map<number, number>()
  for (const year of sorted) {
    const decade = decadeOfYear(year)
    counts.set(decade, (counts.get(decade) ?? 0) + 1)
  }
  const best = Math.max(...counts.values())
  const tied = [...counts].filter(([, count]) => count === best).map(([decade]) => decade)
  if (tied.length === 1) return tied[0]
  // Remis: środek dekady najbliżej roku środkowego meczu (przy parzystej liczbie — średnia dwóch środkowych).
  const mid = sorted.length % 2 === 1
    ? sorted[(sorted.length - 1) / 2]
    : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
  let chosen = tied[0]
  for (const decade of tied) {
    const distance = Math.abs(decade + 4.5 - mid)
    const chosenDistance = Math.abs(chosen + 4.5 - mid)
    if (distance < chosenDistance || (distance === chosenDistance && decade > chosen)) chosen = decade
  }
  return chosen
}

// Osoba → dekada (osoby bez meczów pominięte).
export function careerDecades<T>(items: Iterable<T>, id: (item: T) => string, years: (item: T) => Iterable<number>): Map<string, number> {
  const result = new Map<string, number>()
  for (const item of items) {
    const decade = careerDecade(years(item))
    if (decade !== null) result.set(id(item), decade)
  }
  return result
}

// „1971–1980”
export function decadeRange(decade: number): string {
  return `${decade}–${decade + 9}`
}
