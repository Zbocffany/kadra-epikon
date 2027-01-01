'use client'

import { useMemo } from 'react'
import PublicStreaksV2, { type StreaksData } from '@/components/streaks/PublicStreaksV2'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'

// Zbiory z rejestru (lib/public/data/registry.ts): Drużynowe → Wyniki liczy się z samego katalogu meczów.
const DATASETS = ['match-catalog'] as const

export default function PublicStreaksTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const { data, error } = usePublicDatasets(DATASETS, version)
  const decoded = useMemo<StreaksData | null>(() => (data ? { matches: decodeMatchCatalog(data['match-catalog']) } : null), [data])
  // Szkielet karty od razu (ten sam układ co po wczytaniu) — komunikat „Wczytywanie…” pojawia się w panelu treści.
  return <PublicStreaksV2 data={decoded} error={error} initialSearch={initialSearch ?? ''} />
}
