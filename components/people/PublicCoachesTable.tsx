'use client'

import { useMemo } from 'react'
import PublicCoachesV2, { type CoachesData } from '@/components/people/PublicCoachesV2'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeCoaches } from '@/lib/public/coaches/coaches'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'

// Zbiory z rejestru (lib/public/data/registry.ts): katalog meczów + trenerzy (Polska i rywale w jednym, mały zbiór).
const DATASETS = ['match-catalog', 'coaches'] as const

export default function PublicCoachesTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const { data, error } = usePublicDatasets(DATASETS, version)

  const decoded = useMemo<CoachesData | null>(() => {
    if (!data) return null
    const matches = decodeMatchCatalog(data['match-catalog'])
    return { matches, coaches: decodeCoaches(data.coaches, matches) }
  }, [data])

  // Szkielet karty od razu (ten sam układ co po wczytaniu) — komunikat „Wczytywanie…” pojawia się w panelu treści.
  return <PublicCoachesV2 data={decoded} error={error} initialSearch={initialSearch ?? ''} basePath="/people" />
}
