import PublicMatchesListView from '@/components/matches/PublicMatchesListView'
import PublicMatchesClient, { type PublicMatchesClientProps } from '@/components/matches/PublicMatchesClient'
import { getPublicDataset } from '@/lib/public/data/server'
import { decodeMatchCatalog, type MatchCatalogDataset } from '@/lib/public/matches/catalog'
import { buildDecades, matchesForPeriod, normalizePeriod } from '@/lib/public/matches/periods'
import { polandGlobalStats } from '@/lib/public/matches/stats'
import { decodeMatchYearStats, type MatchYearStatsDataset, type PublicMatchYearStats } from '@/lib/public/matches/yearStats'
import type { RawSearchParams } from '@/lib/pagination'

type PublicMatchesPageProps = {
  searchParams: RawSearchParams
  basePath: string
  detailBasePath: string
  title?: string
}

const PUBLIC_CONTENT_MAX_WIDTH_CLASS = 'max-w-[74rem]'

function parseSingleSearchParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function pickYears(stats: PublicMatchYearStats, years: ReadonlySet<string>): PublicMatchYearStats {
  const pick = (record: PublicMatchYearStats['coaches']) =>
    Object.fromEntries(Object.entries(record).filter(([year]) => years.has(year)))
  return { coaches: pick(stats.coaches), appearances: pick(stats.appearances), scorers: pick(stats.scorers) }
}

// Pierwszy widok (wybrany okres) jest renderowany na serwerze — szybki start bez ekranu wczytywania.
// Pełny katalog meczów i statystyki roczne przeglądarka pobiera jako wspólne zbiory danych
// (te same, z których korzystają inne karty), więc HTML nie rośnie z liczbą meczów.
export default async function PublicMatchesPage({
  searchParams,
  basePath,
  detailBasePath,
  title = 'Mecze reprezentacji Polski',
}: PublicMatchesPageProps) {
  let view: Omit<PublicMatchesClientProps, 'title' | 'basePath' | 'detailBasePath' | 'maxWidthClass'>
  try {
    const [catalogPayload, yearStatsPayload] = await Promise.all([
      getPublicDataset('match-catalog'),
      getPublicDataset('match-year-stats'),
    ])
    const catalog = JSON.parse(catalogPayload.json) as MatchCatalogDataset
    const matches = decodeMatchCatalog(catalog)
    const decades = buildDecades(matches)
    const initialPeriod = normalizePeriod(parseSingleSearchParam(searchParams.period), decades)
    const initialMatches = matchesForPeriod(matches, initialPeriod)
    const yearStats = decodeMatchYearStats(JSON.parse(yearStatsPayload.json) as MatchYearStatsDataset)
    view = {
      version: catalog.version,
      decades,
      initialPeriod,
      initialMatches,
      initialYearStats: pickYears(yearStats, new Set(initialMatches.map((match) => String(match.year)))),
      globalPolandStats: polandGlobalStats(matches),
    }
  } catch (err) {
    return (
      <PublicMatchesListView
        title={title}
        matches={[]}
        fetchError={err instanceof Error ? err.message : 'Unknown error'}
        detailBasePath={detailBasePath}
        maxWidthClass={PUBLIC_CONTENT_MAX_WIDTH_CLASS}
      />
    )
  }

  return (
    <PublicMatchesClient
      title={title}
      basePath={basePath}
      detailBasePath={detailBasePath}
      maxWidthClass={PUBLIC_CONTENT_MAX_WIDTH_CLASS}
      {...view}
    />
  )
}
