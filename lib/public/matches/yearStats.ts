// Statystyki roczne karty Mecze (get_public_match_year_stats, migracja 063).

import { POLISH_COLLATOR } from '@/lib/public/people'

// [year, personId, name, count]
export type YearStatsTuple = [string, string, string, number]

export type MatchYearStatsDataset = {
  version: number
  coaches: YearStatsTuple[]
  topAppearances: YearStatsTuple[]
  topScorers: YearStatsTuple[]
}

export type YearStatEntry = { personId: string; name: string; value: number }

export type PublicMatchYearStats = {
  coaches: Record<string, YearStatEntry[]>
  appearances: Record<string, YearStatEntry[]>
  scorers: Record<string, YearStatEntry[]>
}

// Jak dotychczas: malejąco po liczbie, potem alfabetycznie; występy — 2 pierwszych, gole — 3.
function groupByYear(rows: YearStatsTuple[], limit?: number): Record<string, YearStatEntry[]> {
  const grouped: Record<string, YearStatEntry[]> = {}
  for (const [year, personId, name, value] of rows) (grouped[year] ??= []).push({ personId, name, value })
  for (const year of Object.keys(grouped)) {
    grouped[year].sort((a, b) => b.value - a.value || POLISH_COLLATOR.compare(a.name, b.name))
    if (limit) grouped[year] = grouped[year].slice(0, limit)
  }
  return grouped
}

const decoded = new WeakMap<MatchYearStatsDataset, PublicMatchYearStats>()

export function decodeMatchYearStats(dataset: MatchYearStatsDataset): PublicMatchYearStats {
  const cached = decoded.get(dataset)
  if (cached) return cached
  const result: PublicMatchYearStats = {
    coaches: groupByYear(dataset.coaches),
    appearances: groupByYear(dataset.topAppearances, 2),
    scorers: groupByYear(dataset.topScorers, 3),
  }
  decoded.set(dataset, result)
  return result
}
