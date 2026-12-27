'use client'

// Wykres „Ligi” karty Kluby (Polska → Skład → Wg lat / Wg dekad, forma „Wykres”; 2026-12-27, tabela 9 punktów
// zaakceptowana przez użytkownika) — ładowany dopiero po wybraniu formy. Słupek 100% na rok / dekadę: występy
// reprezentantów według kraju klubu w dniu meczu — Polska, Niemcy (z RFN), Włochy, Anglia, Francja i inne, od dołu
// w stałej kolejności i stałych kolorach (kolor zostaje przy lidze, gdy jej udział się zmienia). Rysuje wspólny
// ClubShareChart (od 2026-12-27 także Zawodnicy → Wg dekad): przerwa 2 px między odcinkami, legenda nad wykresem, liczby
// w dymku, kliknięcie — tabela z rozwiniętym rokiem / dekadą, Wg lat — znaczniki turniejów pod osią.

import ClubShareChart, { type ClubSharePart } from '@/components/clubs/ClubShareChart'
import type { TournamentMarks } from '@/components/matches/TournamentMarks'
import { LEAGUES, type LeagueCounts, type LeagueKey } from '@/lib/public/clubs/squad'
import { formatNumber, pluralPl } from '@/lib/public/format'

export type ClubLeaguesChartGroup = { start: number; matches: number; leagues: LeagueCounts }

export const LEAGUE_COLORS: Record<LeagueKey, string> = {
  POL: 'var(--kv-chart-league-pol)',
  GER: 'var(--kv-chart-league-ger)',
  ITA: 'var(--kv-chart-league-ita)',
  ENG: 'var(--kv-chart-league-eng)',
  FRA: 'var(--kv-chart-league-fra)',
  other: 'var(--kv-chart-league-other)',
}

const PARTS: readonly ClubSharePart[] = LEAGUES.map((league) => ({ key: league.key, label: league.label, title: league.title, color: LEAGUE_COLORS[league.key] }))

export default function ClubLeaguesChart({
  grouping,
  groups,
  onSelect,
  marks = null,
}: {
  grouping: 'year' | 'decade'
  groups: readonly ClubLeaguesChartGroup[]
  onSelect: (start: number) => void
  marks?: TournamentMarks | null
}) {
  const shareGroups = groups.map((group) => {
    const values = LEAGUES.map((league) => group.leagues[league.key])
    const total = values.reduce((sum, value) => sum + value, 0)
    return {
      start: group.start,
      values,
      caption: `${formatNumber(total)} ${pluralPl(total, 'występ', 'występy', 'występów')} w ${formatNumber(group.matches)} ${pluralPl(group.matches, 'meczu', 'meczach', 'meczach')}`,
    }
  })
  return (
    <ClubShareChart
      grouping={grouping}
      groups={shareGroups}
      parts={PARTS}
      title="Występy według ligi (kraj klubu, %)"
      ariaLabel="Występy reprezentantów według ligi (kraju klubu)"
      selectWhat={grouping === 'decade' ? 'mecze z tej dekady' : 'mecze z tego roku'}
      openWhat="mecze z tego okresu"
      emptyText="Brak meczów"
      onSelect={onSelect}
      marks={marks}
    />
  )
}
