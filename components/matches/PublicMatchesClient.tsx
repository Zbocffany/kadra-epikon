'use client'

import { useEffect, useMemo, useState } from 'react'
import PublicMatchesListView from '@/components/matches/PublicMatchesListView'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeMatchCatalog, type PublicMatch } from '@/lib/public/matches/catalog'
import { buildDecades, matchesForPeriod, normalizePeriod, UPCOMING_PERIOD, type DecadeFilter } from '@/lib/public/matches/periods'
import { polandGlobalStats, type PolandResultStats } from '@/lib/public/matches/stats'
import { decodeMatchYearStats, type PublicMatchYearStats } from '@/lib/public/matches/yearStats'

// Te same zbiory co PAGE_DATASETS['/matches'] w rejestrze (menu pobiera je z wyprzedzeniem).
const MATCH_DATASETS = ['match-catalog', 'match-year-stats'] as const

export type PublicMatchesClientProps = {
  title: string
  basePath: string
  detailBasePath: string
  maxWidthClass: string
  // Wersja danych, z której serwer zbudował pierwszy widok.
  version: number
  decades: DecadeFilter[]
  initialPeriod: string
  initialMatches: PublicMatch[]
  initialYearStats: PublicMatchYearStats
  globalPolandStats: PolandResultStats
}

export default function PublicMatchesClient({
  title,
  basePath,
  detailBasePath,
  maxWidthClass,
  version,
  decades: serverDecades,
  initialPeriod,
  initialMatches,
  initialYearStats,
  globalPolandStats: serverGlobalStats,
}: PublicMatchesClientProps) {
  // Pełny katalog i statystyki roczne: przełączanie dekad bez serwera, dane wspólne z innymi kartami.
  const { data } = usePublicDatasets(MATCH_DATASETS, version)
  const allMatches = useMemo(() => (data ? decodeMatchCatalog(data['match-catalog']) : null), [data])
  const yearStats = useMemo(() => (data ? decodeMatchYearStats(data['match-year-stats']) : initialYearStats), [data, initialYearStats])
  const decades = useMemo(() => (allMatches ? buildDecades(allMatches) : serverDecades), [allMatches, serverDecades])
  const globalStats = useMemo(() => (allMatches ? polandGlobalStats(allMatches) : serverGlobalStats), [allMatches, serverGlobalStats])

  const [selectedPeriod, setSelectedPeriod] = useState(initialPeriod)

  useEffect(() => {
    const onPopState = () => {
      setSelectedPeriod(normalizePeriod(new URLSearchParams(window.location.search).get('period'), decades))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [decades])

  function switchPeriod(period: string) {
    if (period === selectedPeriod) return
    setSelectedPeriod(period)
    window.history.pushState(null, '', `${basePath}?period=${period}`)
  }

  // Zanim przyjdzie pełny katalog, dostępny jest tylko okres wyrenderowany na serwerze.
  const visibleMatches = useMemo(() => {
    if (allMatches) return matchesForPeriod(allMatches, selectedPeriod)
    return selectedPeriod === initialPeriod ? initialMatches : null
  }, [allMatches, selectedPeriod, initialPeriod, initialMatches])

  const currentListHref = `${basePath}?period=${selectedPeriod}`

  return (
    <div>
      <PublicMatchesListView
        title={title}
        matches={visibleMatches}
        fetchError={null}
        detailBasePath={detailBasePath}
        maxWidthClass={maxWidthClass}
        displayMode={selectedPeriod === UPCOMING_PERIOD ? 'upcoming' : 'history'}
        buildMatchHref={(match) => `${detailBasePath}/${match.id}?from=${encodeURIComponent(currentListHref)}`}
        yearStats={yearStats}
        globalPolandStatsOverride={globalStats}
        leftFilters={[
          {
            key: UPCOMING_PERIOD,
            label: 'Najbliższe',
            isActive: selectedPeriod === UPCOMING_PERIOD,
            onClick: () => switchPeriod(UPCOMING_PERIOD),
          },
          ...decades.map((decade) => ({
            key: String(decade.startYear),
            label: `${decade.startYear} – ${decade.endYear}`,
            isActive: selectedPeriod === String(decade.startYear),
            onClick: () => switchPeriod(String(decade.startYear)),
          })),
        ]}
      />
    </div>
  )
}
