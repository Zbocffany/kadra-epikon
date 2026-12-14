// Piłkarze → Występy → Rozpiętość (Polska, 2026-12-14): jaka część meczów kadry od debiutu do ostatniego meczu
// zawodnika (oba włącznie) to jego występy na boisku. Tylko od 3 występów (decyzja użytkownika) — przy 1–2 meczach
// procent wynika z samych końców okresu (pierwszy i ostatni mecz zawsze są zagrane). Mecze kadry — jak „Opuszczone”
// w Powrotach: rozegrane, bez walkowerów, w zakresie filtrów (daty rosnąco). Liczone w meczach, nie w czasie, więc
// wojna (kadra nie grała) niczego nie zniekształca.

export const TEAM_SHARE_MIN_APPS = 3

export type TeamShare = { teamMatches: number; share: number }

// Ile dat leży między `from` a `to` (oba włącznie); `dates` rosnąco.
export function countWithin(dates: readonly string[], from: string, to: string): number {
  const bound = (value: string, inclusive: boolean) => {
    let low = 0
    let high = dates.length
    while (low < high) {
      const mid = (low + high) >> 1
      if (inclusive ? dates[mid] <= value : dates[mid] < value) low = mid + 1
      else high = mid
    }
    return low
  }
  return Math.max(0, bound(to, true) - bound(from, false))
}

// apps — występy w zakresie filtrów; first / last — daty pierwszego i ostatniego z nich.
export function teamShare(apps: number, first: string | null, last: string | null, scopeDates: readonly string[]): TeamShare | null {
  if (apps < TEAM_SHARE_MIN_APPS || first === null || last === null) return null
  const teamMatches = countWithin(scopeDates, first, last)
  if (teamMatches === 0) return null
  return { teamMatches, share: Math.min(1, apps / teamMatches) }
}
