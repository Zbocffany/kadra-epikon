'use client'

import { useCallback, useMemo, useState } from 'react'
import PublicPlayersV2, { type PlayersDataStatus, type PlayersModeData } from '@/components/people/PublicPlayersV2'
import { decodeCoaches } from '@/lib/public/coaches/coaches'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'
import { decodeMatchSummary } from '@/lib/public/matches/summary'
import { decodePlayers, type PlayersMode } from '@/lib/public/players/players'
import { decodeBirthplaces } from '@/lib/public/venues/birthplaces'

// Zbiory z rejestru (lib/public/data/registry.ts): katalog meczów + piłkarze danego trybu.
// Polska jest pobierana od razu, Rywale dopiero po przełączeniu (albo najechaniu na przełącznik).
const POLAND_DATASETS = ['match-catalog', 'players-poland'] as const
const RIVALS_DATASETS = ['match-catalog', 'players-rivals'] as const
// Miasta urodzenia — dopiero po wybraniu mapy „Skąd pochodzą” (Ogólne, forma „Mapa”) albo widoku Rywale → Ogólne →
// „Urodzeni w Polsce” (miejsce urodzenia; od migracji 097 zbiór ma też tych rywali).
const BIRTH_DATASETS = ['player-birthplaces'] as const
// Trenerzy — dopiero po wybraniu widoku Ogólne → „Też trener” (mecze jako trener).
const COACH_DATASETS = ['match-catalog', 'coaches'] as const
// Przebieg meczów (strzelec, asystent i minuta goli) — dopiero po wybraniu widoku Gole → „Duety” (Polska) albo
// „2+ w meczu” → Gole → Mecze (Minuty do N. gola).
const SUMMARY_DATASETS = ['match-summary'] as const

function statusOf(data: unknown, error: string | null): PlayersDataStatus {
  return data ? 'ready' : error ? 'error' : 'loading'
}

export default function PublicPlayersTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const initialMode: PlayersMode = new URLSearchParams(initialSearch ?? '').get('playerMode') === 'rivals' ? 'rivals' : 'poland'
  const [rivalsRequested, setRivalsRequested] = useState(initialMode === 'rivals')
  // Adres z mapą albo z widokiem Rywale → Ogólne → „Urodzeni w Polsce” — pobieranie od razu.
  const [birthsRequested, setBirthsRequested] = useState(() => {
    const params = new URLSearchParams(initialSearch ?? '')
    return params.get('as') === 'map'
      || (initialMode === 'rivals' && (params.get('tab') ?? 'general') === 'general' && params.get('view') === 'bornPoland')
  })
  // Adres z widokiem „Też trener” — pobieranie od razu (bez czekania na efekt po pierwszym renderze).
  const [coachesRequested, setCoachesRequested] = useState(() => {
    const params = new URLSearchParams(initialSearch ?? '')
    return (params.get('tab') ?? 'general') === 'general' && params.get('view') === 'alsoCoach'
  })
  // Adres z Duetami albo z „2+ w meczu” → Gole → Mecze (Minuty do N. gola) — pobieranie od razu.
  const [summariesRequested, setSummariesRequested] = useState(() => {
    const params = new URLSearchParams(initialSearch ?? '')
    if (params.get('tab') !== 'goals') return false
    return (initialMode === 'poland' && params.get('view') === 'duets') || (params.get('view') === 'goals2' && params.get('mg') !== 'player')
  })

  const poland = usePublicDatasets(POLAND_DATASETS, version)
  const rivals = usePublicDatasets(RIVALS_DATASETS, version, rivalsRequested)
  const births = usePublicDatasets(BIRTH_DATASETS, version, birthsRequested)
  const coachData = usePublicDatasets(COACH_DATASETS, version, coachesRequested)
  const summaryData = usePublicDatasets(SUMMARY_DATASETS, version, summariesRequested)
  const requestBirthplaces = useCallback(() => setBirthsRequested(true), [])
  const requestCoaches = useCallback(() => setCoachesRequested(true), [])
  const requestSummaries = useCallback(() => setSummariesRequested(true), [])
  const birthplaces = useMemo(() => (births.data ? decodeBirthplaces(births.data['player-birthplaces']) : null), [births.data])
  const coaches = useMemo(
    () => (coachData.data ? decodeCoaches(coachData.data.coaches, decodeMatchCatalog(coachData.data['match-catalog'])) : null),
    [coachData.data]
  )
  // Numery meczów jak w katalogu Polski (ta sama wersja danych).
  const summaries = useMemo(() => (summaryData.data ? decodeMatchSummary(summaryData.data['match-summary']) : null), [summaryData.data])

  const requestMode = useCallback((mode: PlayersMode) => {
    if (mode === 'rivals') setRivalsRequested(true)
  }, [])

  const polandData = useMemo<PlayersModeData | null>(() => {
    if (!poland.data) return null
    const matches = decodeMatchCatalog(poland.data['match-catalog'])
    return { matches, players: decodePlayers(poland.data['players-poland'], matches) }
  }, [poland.data])

  const rivalsData = useMemo<PlayersModeData | null>(() => {
    if (!rivals.data) return null
    const matches = decodeMatchCatalog(rivals.data['match-catalog'])
    return { matches, players: decodePlayers(rivals.data['players-rivals'], matches) }
  }, [rivals.data])

  // Szkielet karty od razu (ten sam układ co po wczytaniu) — komunikat „Wczytywanie…” pojawia się w panelu treści.
  return (
    <PublicPlayersV2
      data={{ poland: polandData, rivals: rivalsData }}
      dataStatus={{
        poland: statusOf(polandData, poland.error),
        rivals: rivalsRequested ? statusOf(rivalsData, rivals.error) : 'loading',
      }}
      onModeNeeded={requestMode}
      birthplaces={birthplaces}
      birthplacesStatus={birthsRequested ? statusOf(birthplaces, births.error) : 'loading'}
      onBirthplacesNeeded={requestBirthplaces}
      coaches={coaches}
      coachesStatus={coachesRequested ? statusOf(coaches, coachData.error) : 'loading'}
      onCoachesNeeded={requestCoaches}
      summaries={summaries}
      summariesStatus={summariesRequested ? statusOf(summaries, summaryData.error) : 'loading'}
      onSummariesNeeded={requestSummaries}
      initialSearch={initialSearch ?? ''}
      basePath="/people"
    />
  )
}
