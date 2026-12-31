'use client'

import { useCallback, useMemo, useState } from 'react'
import PublicCountriesV2, { type CountriesData, type CountriesPlayers, type CountriesPlayersKind } from '@/components/countries/PublicCountriesV2'
import type { GoalsDataStatus } from '@/components/countries/RivalGoalsTab'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'
import { decodeMatchSummary } from '@/lib/public/matches/summary'
import { decodePlayers } from '@/lib/public/players/players'
import { decodePlayerClubs } from '@/lib/public/clubs/clubs'

// Zbiory z rejestru (lib/public/data/registry.ts): karta Rywale potrzebuje katalogu meczów.
const DATASETS = ['match-catalog'] as const
// Przebieg meczów (rodzaje goli, rzuty karne, kartki, strzelcy) — dopiero po otwarciu zakładki Bramki, Kartki albo
// Zawodnicy → Wszyscy (albo adres z nią).
const SUMMARY_DATASETS = ['match-summary'] as const
// Zakładka Zawodnicy: piłkarze Polski (Wszyscy, Polacy), piłkarze rywali (tylko ich widok), kluby Polaków (Jedenastka).
const POLAND_DATASETS = ['players-poland'] as const
const RIVALS_DATASETS = ['players-rivals'] as const
const CLUBS_DATASETS = ['player-clubs-poland'] as const

function statusOf(data: unknown, error: string | null): GoalsDataStatus {
  return data ? 'ready' : error ? 'error' : 'loading'
}

export default function PublicCountriesTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const { data, error } = usePublicDatasets(DATASETS, version)
  const decoded = useMemo<CountriesData | null>(() => (data ? { matches: decodeMatchCatalog(data['match-catalog']) } : null), [data])

  const initial = new URLSearchParams(initialSearch ?? '')
  const initialTab = initial.get('tab') ?? ''
  const [summariesRequested, setSummariesRequested] = useState(() => ['goals', 'cards'].includes(initialTab) || (initialTab === 'players' && !initial.get('view')))
  const summaryData = usePublicDatasets(SUMMARY_DATASETS, version, summariesRequested)
  const requestSummaries = useCallback(() => setSummariesRequested(true), [])
  // Numery meczów jak w katalogu (ta sama wersja danych).
  const summaries = useMemo(() => (summaryData.data ? decodeMatchSummary(summaryData.data['match-summary']) : null), [summaryData.data])

  // Zawodnicy: zbiory pobierane po otwarciu zakładki / widoku (adres z nimi — od razu).
  const initialView = initialTab === 'players' ? initial.get('view') ?? 'all' : null
  const initialEleven = initialView === 'all' && initial.get('as') === 'eleven'
  const initialRivalEleven = initialEleven && initial.get('eteam') === 'rival'
  const [requested, setRequested] = useState<Record<CountriesPlayersKind, boolean>>(() => ({
    poland: initialView === 'all' || initialView === 'poland',
    rivals: initialView === 'rivals' || initialRivalEleven,
    clubs: initialEleven && !initialRivalEleven,
  }))
  const requestPlayers = useCallback((kind: CountriesPlayersKind) => {
    setRequested((current) => (current[kind] ? current : { ...current, [kind]: true }))
  }, [])
  const polandData = usePublicDatasets(POLAND_DATASETS, version, requested.poland)
  const rivalsData = usePublicDatasets(RIVALS_DATASETS, version, requested.rivals)
  const clubsData = usePublicDatasets(CLUBS_DATASETS, version, requested.clubs)
  // Występy w meczach z katalogu karty (ta sama wersja danych — numery meczów się zgadzają).
  const catalog = decoded?.matches ?? null
  const polandPlayers = useMemo(() => (polandData.data && catalog ? decodePlayers(polandData.data['players-poland'], catalog) : null), [polandData.data, catalog])
  const rivalPlayers = useMemo(() => (rivalsData.data && catalog ? decodePlayers(rivalsData.data['players-rivals'], catalog) : null), [rivalsData.data, catalog])
  const clubs = useMemo(() => (clubsData.data ? decodePlayerClubs(clubsData.data['player-clubs-poland']) : null), [clubsData.data])
  const players = useMemo<CountriesPlayers>(() => ({
    poland: polandPlayers,
    rivals: rivalPlayers,
    clubs,
    status: {
      poland: requested.poland ? statusOf(polandPlayers, polandData.error) : 'loading',
      rivals: requested.rivals ? statusOf(rivalPlayers, rivalsData.error) : 'loading',
      clubs: requested.clubs ? statusOf(clubs, clubsData.error) : 'loading',
    },
    error: { poland: polandData.error, rivals: rivalsData.error, clubs: clubsData.error },
  }), [polandPlayers, rivalPlayers, clubs, requested, polandData.error, rivalsData.error, clubsData.error])

  // Szkielet karty od razu (ten sam układ co po wczytaniu) — komunikat „Wczytywanie…” pojawia się w panelu treści.
  return (
    <PublicCountriesV2
      data={decoded}
      error={error}
      initialSearch={initialSearch ?? ''}
      summaries={summaries}
      summariesStatus={summariesRequested ? statusOf(summaries, summaryData.error) : 'loading'}
      summariesError={summaryData.error}
      onSummariesNeeded={requestSummaries}
      players={players}
      onPlayersNeeded={requestPlayers}
    />
  )
}
