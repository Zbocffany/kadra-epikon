'use client'

import { useMemo } from 'react'
import PublicRefereesV2, { type RefereesData } from '@/components/people/PublicRefereesV2'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'
import { decodeReferees } from '@/lib/public/referees/referees'

// Zbiory z rejestru (lib/public/data/registry.ts): katalog meczów + sędziowie.
const DATASETS = ['match-catalog', 'referees'] as const

export default function PublicRefereesTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const { data, error } = usePublicDatasets(DATASETS, version)

  const decoded = useMemo<RefereesData | null>(() => {
    if (!data) return null
    const matches = decodeMatchCatalog(data['match-catalog'])
    return { matches, referees: decodeReferees(data.referees, matches) }
  }, [data])

  // Szkielet karty od razu (ten sam układ co po wczytaniu) — komunikat „Wczytywanie…” pojawia się w panelu treści.
  return <PublicRefereesV2 data={decoded} error={error} initialSearch={initialSearch ?? ''} basePath="/people" />
}
