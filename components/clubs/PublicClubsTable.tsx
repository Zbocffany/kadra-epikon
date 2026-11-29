'use client'

import { useCallback, useMemo, useState } from 'react'
import PublicClubsV2, { type ClubsDataStatus, type ClubsMode, type ClubsModeData } from '@/components/clubs/PublicClubsV2'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'
import { decodePlayers } from '@/lib/public/players/players'
import { decodePlayerClubs } from '@/lib/public/clubs/clubs'

// Zbiory z rejestru (lib/public/data/registry.ts): katalog meczów + piłkarze trybu + klub zawodnika w meczu.
// Polska jest pobierana od razu, Rywale dopiero po przełączeniu (albo najechaniu na przełącznik).
const POLAND_DATASETS = ['match-catalog', 'players-poland', 'player-clubs-poland'] as const
const RIVALS_DATASETS = ['match-catalog', 'players-rivals', 'player-clubs-rivals'] as const

function statusOf(data: unknown, error: string | null): ClubsDataStatus {
  return data ? 'ready' : error ? 'error' : 'loading'
}

export default function PublicClubsTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const initialMode: ClubsMode = new URLSearchParams(initialSearch ?? '').get('clubMode') === 'rivals' ? 'rivals' : 'poland'
  const [rivalsRequested, setRivalsRequested] = useState(initialMode === 'rivals')

  const poland = usePublicDatasets(POLAND_DATASETS, version)
  const rivals = usePublicDatasets(RIVALS_DATASETS, version, rivalsRequested)

  const requestMode = useCallback((mode: ClubsMode) => {
    if (mode === 'rivals') setRivalsRequested(true)
  }, [])

  const polandData = useMemo<ClubsModeData | null>(() => {
    if (!poland.data) return null
    const matches = decodeMatchCatalog(poland.data['match-catalog'])
    return { matches, players: decodePlayers(poland.data['players-poland'], matches), clubs: decodePlayerClubs(poland.data['player-clubs-poland']) }
  }, [poland.data])

  const rivalsData = useMemo<ClubsModeData | null>(() => {
    if (!rivals.data) return null
    const matches = decodeMatchCatalog(rivals.data['match-catalog'])
    return { matches, players: decodePlayers(rivals.data['players-rivals'], matches), clubs: decodePlayerClubs(rivals.data['player-clubs-rivals']) }
  }, [rivals.data])

  // Szkielet karty od razu (ten sam układ co po wczytaniu) — komunikat „Wczytywanie…” pojawia się w panelu treści.
  return (
    <PublicClubsV2
      data={{ poland: polandData, rivals: rivalsData }}
      dataStatus={{
        poland: statusOf(polandData, poland.error),
        rivals: rivalsRequested ? statusOf(rivalsData, rivals.error) : 'loading',
      }}
      onModeNeeded={requestMode}
      initialSearch={initialSearch ?? ''}
      basePath="/people"
    />
  )
}
