'use client'

import { useCallback, useMemo, useState } from 'react'
import PublicVenuesV2, { type BirthsData, type VenuesData, type VenuesPlayers, type VenuesPlayersKind } from '@/components/venues/PublicVenuesV2'
import type { GoalsDataStatus } from '@/components/countries/RivalGoalsTab'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'
import { decodeMatchSummary } from '@/lib/public/matches/summary'
import { decodePlayers } from '@/lib/public/players/players'
import { decodePlayerClubs } from '@/lib/public/clubs/clubs'
import { decodeBirthplaces } from '@/lib/public/venues/birthplaces'
import type { VenueKind } from '@/lib/public/venues/venues'

// Zbiory z rejestru (lib/public/data/registry.ts): zakładka Mecze potrzebuje tylko katalogu meczów;
// Urodzeni dociąga piłkarzy Polski i miasta urodzenia dopiero po wejściu na zakładkę.
const MATCH_DATASETS = ['match-catalog'] as const
const BIRTH_DATASETS = ['match-catalog', 'players-poland', 'player-birthplaces'] as const
// Zawodnicy (2026-12-31): przebieg meczów (strzelcy rywali — tylko Wszyscy), piłkarze Polski (Wszyscy, Polacy), piłkarze
// rywali (ich widok i „Na boisku: Rywale”), kluby Polaków (Jedenastka Polaków) — każdy dopiero po otwarciu zakładki /
// widoku. Jedenastka tylko w Stadionach.
const SUMMARY_DATASETS = ['match-summary'] as const
const POLAND_DATASETS = ['players-poland'] as const
const RIVALS_DATASETS = ['players-rivals'] as const
const CLUBS_DATASETS = ['player-clubs-poland'] as const

function statusOf(data: unknown, error: string | null): GoalsDataStatus {
  return data ? 'ready' : error ? 'error' : 'loading'
}

export default function PublicVenuesTable({ mode, version, initialSearch }: { mode: VenueKind; version: number; initialSearch?: string }) {
  const initial = new URLSearchParams(initialSearch ?? '')
  const initialTab = initial.get('tab') ?? ''
  const initialBirths = mode === 'cities' && initialTab === 'births'
  const [birthsRequested, setBirthsRequested] = useState(initialBirths)

  const base = usePublicDatasets(MATCH_DATASETS, version)
  const birth = usePublicDatasets(BIRTH_DATASETS, version, birthsRequested)

  const requestBirths = useCallback(() => setBirthsRequested(true), [])

  const data = useMemo<VenuesData | null>(() => (base.data ? { matches: decodeMatchCatalog(base.data['match-catalog']) } : null), [base.data])

  const births = useMemo<BirthsData | null>(() => {
    if (!birth.data) return null
    const matches = decodeMatchCatalog(birth.data['match-catalog'])
    return { players: decodePlayers(birth.data['players-poland'], matches), cities: decodeBirthplaces(birth.data['player-birthplaces']) }
  }, [birth.data])

  // Zawodnicy: adres z zakładką — zbiory od razu (Wszyscy — przebieg meczów i piłkarze Polski).
  const initialView = initialTab === 'players' ? initial.get('view') ?? 'all' : null
  const [summariesRequested, setSummariesRequested] = useState(initialView === 'all')
  const summaryData = usePublicDatasets(SUMMARY_DATASETS, version, summariesRequested)
  const requestSummaries = useCallback(() => setSummariesRequested(true), [])
  const summaries = useMemo(() => (summaryData.data ? decodeMatchSummary(summaryData.data['match-summary']) : null), [summaryData.data])

  const initialEleven = mode === 'stadiums' && initialView === 'all' && initial.get('as') === 'eleven'
  const initialRivalEleven = initialEleven && initial.get('eteam') === 'rival'
  const [requested, setRequested] = useState<Record<VenuesPlayersKind, boolean>>(() => ({
    poland: initialView === 'all' || initialView === 'poland',
    rivals: initialView === 'rivals' || initialRivalEleven,
    clubs: initialEleven && !initialRivalEleven,
  }))
  const requestPlayers = useCallback((kind: VenuesPlayersKind) => {
    setRequested((current) => (current[kind] ? current : { ...current, [kind]: true }))
  }, [])
  const polandData = usePublicDatasets(POLAND_DATASETS, version, requested.poland)
  const rivalsData = usePublicDatasets(RIVALS_DATASETS, version, requested.rivals)
  const clubsData = usePublicDatasets(CLUBS_DATASETS, version, requested.clubs)
  // Występy w meczach z katalogu karty (ta sama wersja danych — numery meczów się zgadzają).
  const catalog = data?.matches ?? null
  const polandPlayers = useMemo(() => (polandData.data && catalog ? decodePlayers(polandData.data['players-poland'], catalog) : null), [polandData.data, catalog])
  const rivalPlayers = useMemo(() => (rivalsData.data && catalog ? decodePlayers(rivalsData.data['players-rivals'], catalog) : null), [rivalsData.data, catalog])
  const clubs = useMemo(() => (clubsData.data ? decodePlayerClubs(clubsData.data['player-clubs-poland']) : null), [clubsData.data])
  const players = useMemo<VenuesPlayers>(() => ({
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
    <PublicVenuesV2
      initialMode={mode}
      data={data}
      error={base.error}
      births={births}
      birthsError={birth.error}
      onBirthsNeeded={requestBirths}
      summaries={summaries}
      summariesStatus={summariesRequested ? statusOf(summaries, summaryData.error) : 'loading'}
      summariesError={summaryData.error}
      onSummariesNeeded={requestSummaries}
      players={players}
      onPlayersNeeded={requestPlayers}
      initialSearch={initialSearch ?? ''}
      basePath="/people"
    />
  )
}
