'use client'

import { useCallback, useMemo, useState } from 'react'
import PublicRefereesV2, { type RefereesData } from '@/components/people/PublicRefereesV2'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'
import { decodePlayers } from '@/lib/public/players/players'
import { decodeReferees } from '@/lib/public/referees/referees'

// Zbiory z rejestru (lib/public/data/registry.ts): katalog meczów + sędziowie.
const DATASETS = ['match-catalog', 'referees'] as const
// Kartki i karne: piłkarze Polski i rywali (kartki i karne w każdym meczu) — pobierani dopiero po wejściu na zakładkę.
const PLAYER_DATASETS = ['players-poland', 'players-rivals'] as const

export default function PublicRefereesTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const { data, error } = usePublicDatasets(DATASETS, version)
  // Adres z zakładką Kartki i karne — pobieranie od razu (bez czekania na efekt po pierwszym renderze).
  const [playersRequested, setPlayersRequested] = useState(() => new URLSearchParams(initialSearch ?? '').get('tab') === 'cards')
  const playersData = usePublicDatasets(PLAYER_DATASETS, version, playersRequested)
  const requestPlayers = useCallback(() => setPlayersRequested(true), [])

  const decoded = useMemo<RefereesData | null>(() => {
    if (!data) return null
    const matches = decodeMatchCatalog(data['match-catalog'])
    return { matches, referees: decodeReferees(data.referees, matches) }
  }, [data])

  const players = useMemo(
    () => (decoded && playersData.data
      ? { poland: decodePlayers(playersData.data['players-poland'], decoded.matches), rivals: decodePlayers(playersData.data['players-rivals'], decoded.matches) }
      : null),
    [decoded, playersData.data]
  )

  // Szkielet karty od razu (ten sam układ co po wczytaniu) — komunikat „Wczytywanie…” pojawia się w panelu treści.
  return (
    <PublicRefereesV2
      data={decoded}
      error={error}
      players={players}
      playersError={playersData.error}
      onPlayersNeeded={requestPlayers}
      initialSearch={initialSearch ?? ''}
      basePath="/people"
    />
  )
}
