'use client'

import { useCallback, useMemo, useState } from 'react'
import PublicVenuesV2, { type BirthsData, type VenuesData } from '@/components/venues/PublicVenuesV2'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'
import { decodePlayers } from '@/lib/public/players/players'
import { decodeBirthplaces } from '@/lib/public/venues/birthplaces'
import type { VenueKind } from '@/lib/public/venues/venues'

// Zbiory z rejestru (lib/public/data/registry.ts): zakładka Mecze potrzebuje tylko katalogu meczów;
// Urodzeni dociąga piłkarzy Polski i miasta urodzenia dopiero po wejściu na zakładkę.
const MATCH_DATASETS = ['match-catalog'] as const
const BIRTH_DATASETS = ['match-catalog', 'players-poland', 'player-birthplaces'] as const

export default function PublicVenuesTable({ mode, version, initialSearch }: { mode: VenueKind; version: number; initialSearch?: string }) {
  const initialBirths = mode === 'cities' && new URLSearchParams(initialSearch ?? '').get('tab') === 'births'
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

  // Szkielet karty od razu (ten sam układ co po wczytaniu) — komunikat „Wczytywanie…” pojawia się w panelu treści.
  return (
    <PublicVenuesV2
      initialMode={mode}
      data={data}
      error={base.error}
      births={births}
      birthsError={birth.error}
      onBirthsNeeded={requestBirths}
      initialSearch={initialSearch ?? ''}
      basePath="/people"
    />
  )
}
