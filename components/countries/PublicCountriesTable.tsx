'use client'

import { useMemo } from 'react'
import PublicCountriesV2, { type CountriesData } from '@/components/countries/PublicCountriesV2'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'

// Zbiory z rejestru (lib/public/data/registry.ts): zakładka Mecze potrzebuje tylko katalogu meczów.
const DATASETS = ['match-catalog'] as const

export default function PublicCountriesTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const { data, error } = usePublicDatasets(DATASETS, version)
  const decoded = useMemo<CountriesData | null>(() => (data ? { matches: decodeMatchCatalog(data['match-catalog']) } : null), [data])

  // Szkielet karty od razu (ten sam układ co po wczytaniu) — komunikat „Wczytywanie…” pojawia się w panelu treści.
  return <PublicCountriesV2 data={decoded} error={error} initialSearch={initialSearch ?? ''} />
}
