'use client'

import { useCallback, useMemo, useState } from 'react'
import PublicCountriesV2, { type CountriesData } from '@/components/countries/PublicCountriesV2'
import type { GoalsDataStatus } from '@/components/countries/RivalGoalsTab'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'
import { decodeMatchSummary } from '@/lib/public/matches/summary'

// Zbiory z rejestru (lib/public/data/registry.ts): karta Rywale potrzebuje katalogu meczów.
const DATASETS = ['match-catalog'] as const
// Przebieg meczów (rodzaje goli, rzuty karne) — dopiero po otwarciu zakładki Bramki (albo adres z nią).
const SUMMARY_DATASETS = ['match-summary'] as const

function statusOf(data: unknown, error: string | null): GoalsDataStatus {
  return data ? 'ready' : error ? 'error' : 'loading'
}

export default function PublicCountriesTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const { data, error } = usePublicDatasets(DATASETS, version)
  const decoded = useMemo<CountriesData | null>(() => (data ? { matches: decodeMatchCatalog(data['match-catalog']) } : null), [data])

  const [summariesRequested, setSummariesRequested] = useState(() => ['goals', 'cards'].includes(new URLSearchParams(initialSearch ?? '').get('tab') ?? ''))
  const summaryData = usePublicDatasets(SUMMARY_DATASETS, version, summariesRequested)
  const requestSummaries = useCallback(() => setSummariesRequested(true), [])
  // Numery meczów jak w katalogu (ta sama wersja danych).
  const summaries = useMemo(() => (summaryData.data ? decodeMatchSummary(summaryData.data['match-summary']) : null), [summaryData.data])

  // Szkielet karty od razu (ten sam układ co po wczytaniu) — komunikat „Wczytywanie…” pojawia się w panelu treści.
  return (
    <PublicCountriesV2
      data={decoded}
      error={error}
      initialSearch={initialSearch ?? ''}
      summaries={summaries}
      summariesStatus={summariesRequested ? statusOf(summaries, summaryData.error) : 'loading'}
      summariesError={summaryData.error}
      onSummariesNeeded={requestSummaries}
    />
  )
}
