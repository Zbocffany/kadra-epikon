'use client'

import { useCallback, useMemo, useState } from 'react'
import PublicPlayersV2, { type PlayersDataStatus, type PlayersModeData } from '@/components/people/PublicPlayersV2'
import { decodeCoaches } from '@/lib/public/coaches/coaches'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'
import { decodePlayers, type PlayersMode } from '@/lib/public/players/players'
import { decodeBirthplaces } from '@/lib/public/venues/birthplaces'

// Zbiory z rejestru (lib/public/data/registry.ts): katalog meczów + piłkarze danego trybu.
// Polska jest pobierana od razu, Rywale dopiero po przełączeniu (albo najechaniu na przełącznik).
const POLAND_DATASETS = ['match-catalog', 'players-poland'] as const
const RIVALS_DATASETS = ['match-catalog', 'players-rivals'] as const
// Miasta urodzenia — dopiero po wybraniu mapy „Skąd pochodzą” (Ogólne, forma „Mapa”).
const BIRTH_DATASETS = ['player-birthplaces'] as const
// Trenerzy — dopiero po wybraniu widoku Ogólne → „Też trener” (mecze jako trener).
const COACH_DATASETS = ['match-catalog', 'coaches'] as const

function statusOf(data: unknown, error: string | null): PlayersDataStatus {
  return data ? 'ready' : error ? 'error' : 'loading'
}

export default function PublicPlayersTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const initialMode: PlayersMode = new URLSearchParams(initialSearch ?? '').get('playerMode') === 'rivals' ? 'rivals' : 'poland'
  const [rivalsRequested, setRivalsRequested] = useState(initialMode === 'rivals')
  const [birthsRequested, setBirthsRequested] = useState(new URLSearchParams(initialSearch ?? '').get('as') === 'map')
  // Adres z widokiem „Też trener” — pobieranie od razu (bez czekania na efekt po pierwszym renderze).
  const [coachesRequested, setCoachesRequested] = useState(() => {
    const params = new URLSearchParams(initialSearch ?? '')
    return (params.get('tab') ?? 'general') === 'general' && params.get('view') === 'alsoCoach'
  })

  const poland = usePublicDatasets(POLAND_DATASETS, version)
  const rivals = usePublicDatasets(RIVALS_DATASETS, version, rivalsRequested)
  const births = usePublicDatasets(BIRTH_DATASETS, version, birthsRequested)
  const coachData = usePublicDatasets(COACH_DATASETS, version, coachesRequested)
  const requestBirthplaces = useCallback(() => setBirthsRequested(true), [])
  const requestCoaches = useCallback(() => setCoachesRequested(true), [])
  const birthplaces = useMemo(() => (births.data ? decodeBirthplaces(births.data['player-birthplaces']) : null), [births.data])
  const coaches = useMemo(
    () => (coachData.data ? decodeCoaches(coachData.data.coaches, decodeMatchCatalog(coachData.data['match-catalog'])) : null),
    [coachData.data]
  )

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
      initialSearch={initialSearch ?? ''}
      basePath="/people"
    />
  )
}
