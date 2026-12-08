'use client'

// Karta Kraje (Kadra V2) na wspólnym szkielecie KvCardLayout — rywale Polski.
// Zakładka Mecze: bilans i bramki Polski z każdym rywalem + punkty na mecz. Poprzednicy doliczani do następcy
// (ZSRR w wierszu Rosji); po rozwinięciu wiersza widać części osobno i mecze.
// Widok: Wszystkie / Wg konfederacji (konfederacja rywala z dnia meczu — ta sama co w filtrze „Konfederacja rywala”).

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { GlobeIcon, PitchIcon } from '@/components/kadra-v2/KadraV2Icons'
import { KvChevronCircle, type KvStatsItem, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { activeFilterChips, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import {
  formatPointsPerMatch,
  KV_BALANCE_COLUMNS,
  KV_GOAL_COLUMNS,
  KV_POINTS_COLUMNS,
  KvDiffValue,
  KvExpandedRows,
  KvPosition,
  KvScoreWithFlags,
  KvSortHeaderGroup,
  KvStatCells,
  KvTable,
  type KvColumn,
  type KvSortDir,
} from '@/components/kadra-v2/KadraV2Table'
import { formatDate, getCompetitionDisplay, getCompetitionLevelTooltip, shouldShowMatchLevel } from '@/lib/matches/display'
import {
  allowedMatches,
  buildMatchFilterOptions,
  cascadeVenueSelection,
  countActiveMatchFilters,
  EMPTY_MATCH_FILTERS,
  readMatchFilters,
  writeMatchFilters,
  type MatchFilterState,
} from '@/lib/public/filters/matchFilters'
import { outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { POLISH_COLLATOR } from '@/lib/public/people'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import {
  buildCountryRows,
  countryStats,
  groupCountriesByFederation,
  isCountryStatsMatch,
  type CountryPart,
  type CountryRow,
  type CountryStats,
} from '@/lib/public/countries/countries'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

type Tab = 'matches'
type View = 'all' | 'federations'
type SortKey = 'matches' | 'wins' | 'draws' | 'losses' | 'scored' | 'conceded' | 'diff' | 'ppm'

const SORT_KEYS: readonly SortKey[] = ['matches', 'wins', 'draws', 'losses', 'scored', 'conceded', 'diff', 'ppm']
const DEFAULT_SORT: SortKey = 'matches'
const COUNTRIES_PATH = '/countries'

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium, conf) — wspólne dla kart V2.
type UiState = MatchFilterState & {
  tab: Tab
  view: View
  q: string
  sort: SortKey | null
  dir: KvSortDir
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const rawSort = params.get('sort')
  return {
    ...readMatchFilters(params),
    tab: 'matches',
    view: params.get('view') === 'federations' ? 'federations' : 'all',
    q: params.get('q') ?? '',
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.view !== 'all') params.set('view', state.view)
  if (state.q.trim()) params.set('q', state.q.trim())
  writeMatchFilters(params, state)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Wartości do sortowania
// ---------------------------------------------------------------------------

function statValue(stats: CountryStats, key: SortKey): number | null {
  switch (key) {
    case 'wins': return stats.wins
    case 'draws': return stats.draws
    case 'losses': return stats.losses
    case 'scored': return stats.scored
    case 'conceded': return stats.conceded
    case 'diff': return stats.scored - stats.conceded
    case 'ppm': return stats.pointsPerMatch
    default: return stats.matches
  }
}

// Brak wartości zawsze na końcu, niezależnie od kierunku.
function compareNullable(a: number | null, b: number | null, dir: KvSortDir): number {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return dir === 'asc' ? a - b : b - a
}

function sortRows(rows: CountryRow[], key: SortKey, dir: KvSortDir): CountryRow[] {
  return rows.sort((a, b) =>
    compareNullable(statValue(a.stats, key), statValue(b.stats, key), dir)
    || b.stats.matches - a.stats.matches
    || POLISH_COLLATOR.compare(a.name, b.name)
  )
}

// Wyszukiwanie po nazwie następcy i poprzedników (np. „ZSRR” znajduje wiersz Rosji).
function rowMatchesQuery(row: CountryRow, query: string): boolean {
  return !query || normalizeText(row.name).includes(query) || row.predecessors.some((name) => normalizeText(name).includes(query))
}

function countryWord(count: number): string {
  return pluralPl(count, 'kraj', 'kraje', 'krajów')
}

// Mecze z rywalem (po rozwinięciu wiersza): od najnowszego; ramka wyniku z perspektywy Polski.
function CountryMatchesList({ matches }: { matches: readonly PublicMatch[] }) {
  return (
    <>
      {[...matches].reverse().map((match) => {
        const competition = getCompetitionDisplay(match.competitionName)
        const showLevel = shouldShowMatchLevel(match.competitionName, match.levelName)
        return (
          <SmartPrefetchLink
            key={match.id}
            href={`/matches/${match.id}`}
            className="kv-row grid grid-cols-[6.5rem_minmax(0,1fr)_10rem_minmax(0,9rem)_minmax(0,10rem)] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-lg:grid-cols-[6rem_minmax(0,1fr)_10rem]"
          >
            <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
            <span className="truncate font-semibold">{match.homeTeamName} – {match.awayTeamName}</span>
            <span className="flex justify-center"><KvScoreWithFlags match={match} outcome={outcomeForSide(match, match.polandSide)} /></span>
            <span className="truncate text-[12px] font-semibold text-[var(--kv-text-muted)] max-lg:hidden" data-tooltip={getCompetitionLevelTooltip(match.competitionName, match.levelName)}>
              {competition.label}{showLevel ? ` / ${match.levelName}` : ''}
            </span>
            <span className="truncate text-right text-[12px] text-[var(--kv-text-muted)] max-lg:hidden">{match.venueCityName ?? ''}</span>
          </SmartPrefetchLink>
        )
      })}
    </>
  )
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

export type CountriesData = { matches: readonly PublicMatch[] }

const NO_MATCHES: readonly PublicMatch[] = []

export default function PublicCountriesV2({
  data,
  error,
  initialSearch,
}: {
  data: CountriesData | null
  error: string | null
  initialSearch: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch))
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [visibleCount, setVisibleCount] = useState(KV_PAGE_SIZE)

  useEffect(() => {
    const onPopState = () => setUi(parseUiState(window.location.search))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  function update(patch: Partial<UiState>, push = false) {
    const next = { ...ui, ...patch }
    const url = `${COUNTRIES_PATH}${buildSearch(next)}`
    if (push) window.history.pushState(null, '', url)
    else window.history.replaceState(null, '', url)
    setUi(next)
    setVisibleCount(KV_PAGE_SIZE)
  }

  const catalog = data?.matches ?? NO_MATCHES
  const countryMatches = useMemo(() => catalog.filter(isCountryStatsMatch), [catalog])

  // Rywal nie dotyczy tej karty (lista to rywale) — filtr wyszarzony i pominięty.
  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp: null }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf]
  )
  const filterOptions = useMemo(() => buildMatchFilterOptions(countryMatches, filters, 'poland'), [countryMatches, filters])
  const allowed = useMemo(() => allowedMatches(catalog, filters, 'poland'), [catalog, filters])

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(countryMatches, level, id))
  }

  const query = normalizeText(ui.q.trim())

  // --- Sortowanie ---

  const sortKey: SortKey = ui.sort ?? DEFAULT_SORT
  const sortDir: KvSortDir = ui.sort ? ui.dir : 'desc'

  // Dwa stany: nowa kolumna = od największej wartości, kolejne kliknięcia = odwrócenie. Stan domyślny nie trafia do URL.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? 'desc' : sortDir === 'desc' ? 'asc' : 'desc'
    if (key === DEFAULT_SORT && nextDir === 'desc') update({ sort: null, dir: 'desc' })
    else update({ sort: key, dir: nextDir })
  }

  // --- Wiersze z meczów objętych filtrami ---

  const filteredMatches = useMemo(() => countryMatches.filter((match) => allowed[match.idx] === 1), [countryMatches, allowed])

  const countryRows = useMemo(() => {
    if (ui.view !== 'all') return []
    return sortRows(buildCountryRows(filteredMatches).filter((row) => rowMatchesQuery(row, query)), sortKey, sortDir)
  }, [ui.view, filteredMatches, query, sortKey, sortDir])

  const federationGroups = useMemo(() => {
    if (ui.view !== 'federations') return []
    return groupCountriesByFederation(filteredMatches)
      .map((group) => {
        const rows = sortRows(group.rows.filter((row) => rowMatchesQuery(row, query)), sortKey, sortDir)
        return { ...group, rows, stats: query ? countryStats(rows.flatMap((row) => row.matches)) : group.stats }
      })
      .filter((group) => group.rows.length > 0)
      .sort((a, b) => compareNullable(statValue(a.stats, sortKey), statValue(b.stats, sortKey), sortDir))
  }, [ui.view, filteredMatches, query, sortKey, sortDir])

  // --- Ramka statystyk ---

  const summary = useMemo(() => {
    const rows = ui.view === 'all' ? countryRows : federationGroups.flatMap((group) => group.rows)
    const countries = new Set<string>()
    const federations = new Set<string>()
    const matchIds = new Set<string>()
    for (const row of rows) {
      countries.add(row.key)
      for (const match of row.matches) {
        matchIds.add(match.id)
        if (match.opponentFederation) federations.add(match.opponentFederation)
      }
    }
    return { countries: countries.size, federations: federations.size, matches: matchIds.size }
  }, [ui.view, countryRows, federationGroups])

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0)

  // -------------------------------------------------------------------------
  // Render: wspólne fragmenty
  // -------------------------------------------------------------------------

  function headerGroup(label: string, columns: KvColumn[]) {
    return <KvSortHeaderGroup label={label} columns={columns} activeKey={sortKey} dir={sortDir} onSort={(key) => changeSort(key as SortKey)} />
  }

  function toggleRow(key: string) {
    setExpandedKey((current) => (current === key ? null : key))
  }

  function toggleGroup(key: string) {
    setOpenGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  // Lp | Kraj | Bilans Polski | Bramki Polski | Punkty | (rozwijanie belek konfederacji)
  const grid = '2.25rem minmax(16rem,1fr) auto auto auto 1.75rem'

  function statCells(stats: CountryStats) {
    return (
      <>
        <KvStatCells columns={KV_BALANCE_COLUMNS} activeKey={sortKey} values={[stats.matches, stats.wins, stats.draws, stats.losses]} />
        <KvStatCells columns={KV_GOAL_COLUMNS} activeKey={sortKey} values={[stats.scored, stats.conceded, <KvDiffValue key="diff" value={stats.scored - stats.conceded} />]} />
        <KvStatCells columns={KV_POINTS_COLUMNS} activeKey={sortKey} values={[formatPointsPerMatch(stats.pointsPerMatch)]} />
      </>
    )
  }

  function countryName(row: CountryRow) {
    return (
      <span className="flex min-w-0 items-center gap-2">
        <CountryFlag fifaCode={row.fifa} countryName={row.name} glossy className="h-[16px] w-[24px] shrink-0" />
        <SmartPrefetchLink href={`/countries/${row.key}`} onClick={(event) => event.stopPropagation()} className="truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]">
          {row.name}
        </SmartPrefetchLink>
        {row.predecessors.length > 0 ? (
          <span
            className="min-w-0 truncate text-[13px] font-semibold text-[var(--kv-text-muted)]"
            data-tooltip={`Doliczeni poprzednicy: ${row.predecessors.join(', ')}
Następca: ${row.name}`}
          >
            w tym {row.predecessors.join(', ')}
          </span>
        ) : null}
      </span>
    )
  }

  // Część wiersza (poprzednik albo okres następcy) — w tych samych kolumnach co wiersz.
  function partRow(part: CountryPart) {
    return (
      <div
        key={`part:${part.key}`}
        className="grid min-h-[40px] items-center gap-x-3 border-t border-[var(--kv-row-border)] py-1 pl-3 pr-4"
        style={{ gridTemplateColumns: grid, backgroundColor: 'var(--kv-row-bg)', backgroundImage: 'linear-gradient(var(--kv-marked-shade), var(--kv-marked-shade))' }}
      >
        <span />
        <span className="flex min-w-0 items-center gap-2 pl-5">
          <CountryFlag fifaCode={part.fifa} countryName={part.name} glossy className="h-[14px] w-[21px] shrink-0" />
          <span className="truncate text-[15px] font-bold">{part.name}</span>
          <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[var(--kv-text-muted)]">{formatYearRange(part.stats.fromYear, part.stats.toYear)}</span>
        </span>
        {statCells(part.stats)}
        <span aria-hidden />
      </div>
    )
  }

  function expandedContent(row: CountryRow): ReactNode {
    if (row.parts.length <= 1) return <KvExpandedRows><CountryMatchesList matches={row.matches} /></KvExpandedRows>
    // Od najnowszej części (jak mecze w środku — od najnowszego).
    return [...row.parts].reverse().map((part) => (
      <Fragment key={part.key}>
        {partRow(part)}
        <KvExpandedRows><CountryMatchesList matches={part.matches} /></KvExpandedRows>
      </Fragment>
    ))
  }

  function countryRow(row: CountryRow, index: number, keyPrefix: string) {
    const key = `${keyPrefix}:${row.key}`
    const isExpanded = expandedKey === key
    return (
      <Fragment key={key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isExpanded}
          onClick={() => toggleRow(key)}
          onKeyDown={(event: KeyboardEvent) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              toggleRow(key)
            }
          }}
          className="kv-row grid min-h-[44px] cursor-pointer items-center gap-x-3 py-1.5 pl-3 pr-4"
          style={{ gridTemplateColumns: grid }}
        >
          <KvPosition index={index} />
          {countryName(row)}
          {statCells(row.stats)}
          <span aria-hidden />
        </div>
        {isExpanded ? expandedContent(row) : null}
      </Fragment>
    )
  }

  function groupBar(key: string, label: ReactNode, stats: CountryStats, content: ReactNode) {
    const isOpen = openGroups.has(key)
    return (
      <details key={key} open={isOpen} className="group">
        <summary
          onClick={(event) => {
            event.preventDefault()
            toggleGroup(key)
          }}
          className="kv-bar grid min-h-[48px] cursor-pointer list-none items-center gap-x-3 rounded-none py-1.5 pl-3 pr-4 marker:content-none"
          style={{ gridTemplateColumns: grid }}
        >
          <span />
          {label}
          {statCells(stats)}
          <KvChevronCircle />
        </summary>
        {isOpen ? content : null}
      </details>
    )
  }

  function table(header: ReactNode, rows: ReactNode, remaining: number) {
    return (
      <KvTable gridTemplate={grid} minWidth="52rem" header={header} remaining={remaining} onShowMore={() => setVisibleCount((count) => count + KV_PAGE_SIZE)}>
        {rows}
      </KvTable>
    )
  }

  // -------------------------------------------------------------------------
  // Render: zakładka Mecze
  // -------------------------------------------------------------------------

  function renderMatchesTab() {
    const header = (
      <>
        <span />
        <span className="self-center text-[13px] font-semibold text-[var(--kv-text-muted)]">
          {ui.view === 'all'
            ? `${formatNumber(countryRows.length)} ${countryWord(countryRows.length)}`
            : `${formatNumber(federationGroups.length)} ${pluralPl(federationGroups.length, 'konfederacja', 'konfederacje', 'konfederacji')}`}
        </span>
        {headerGroup('Bilans Polski', KV_BALANCE_COLUMNS)}
        {headerGroup('Bramki Polski', KV_GOAL_COLUMNS)}
        {headerGroup('Punkty', KV_POINTS_COLUMNS)}
        <span />
      </>
    )
    if (ui.view === 'federations') {
      if (federationGroups.length === 0) return <KvPanelMessage>Brak rywali pasujących do filtrów.</KvPanelMessage>
      const rows = federationGroups.map((group) =>
        groupBar(
          `fg:${group.key}`,
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="shrink-0 font-barlow text-[19px] font-bold">{group.label}</span>
            {group.region ? <span className="min-w-0 truncate text-[13px] font-semibold text-[var(--kv-text-muted)]">{group.region}</span> : null}
            <span className="shrink-0 text-[13px] text-[var(--kv-text-muted)]">· {formatNumber(group.rows.length)} {countryWord(group.rows.length)}</span>
          </span>,
          group.stats,
          group.rows.map((row, index) => countryRow(row, index, `fg:${group.key}`))
        )
      )
      return table(header, rows, 0)
    }
    if (countryRows.length === 0) return <KvPanelMessage>Brak rywali pasujących do filtrów.</KvPanelMessage>
    const visible = countryRows.slice(0, visibleCount)
    return table(header, visible.map((row, index) => countryRow(row, index, 'c')), countryRows.length - visible.length)
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const tabs: KvTab<Tab>[] = [{ key: 'matches', label: 'Mecze', icon: (cls) => <PitchIcon className={cls} /> }]

  const stats: [KvStatsItem, KvStatsItem, KvStatsItem] = [
    { value: formatNumber(summary.countries), label: 'Kraje', title: 'Rywale Polski na liście (poprzednicy doliczeni do następców, np. ZSRR do Rosji)', filters: 'applied' },
    { value: formatNumber(summary.federations), label: 'Konfederacje', title: 'Konfederacje rywali (przynależność w dniu meczu)', filters: 'applied' },
    { value: formatNumber(summary.matches), label: 'Mecze', title: 'Rozegrane mecze na liście (bez walkowerów)', filters: 'applied' },
  ]

  return (
    <KvCardLayout
      title="Kraje"
      shortTitle="Kraje"
      view={{ label: ui.view === 'federations' ? 'Wg konfederacji' : 'Wszystkie', isDefault: ui.view !== 'federations' }}
      activeFilters={activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) })}
      statsIcon={<GlobeIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={stats}
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: kraj…" ariaLabel="Szukaj kraju" />
          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })} />
          <MatchFiltersPanel state={filters} options={filterOptions} onChange={(patch) => update(patch)} onVenueSelect={selectVenue} disabled={{ opp: 'Lista na tej karcie to rywale Polski — wybór rywala nie ma tu zastosowania' }} />
        </>
      }
      tabs={tabs}
      activeTab={ui.tab}
      tabsAriaLabel="Zakładki karty krajów"
      activeFilterCount={activeFilterCount}
      onTabChange={() => undefined}
    >
      <KvViewBar
        ariaLabel="Pokaż — lista krajów"
        active={ui.view}
        onChange={(view) => {
          setExpandedKey(null)
          update({ view })
        }}
        options={[
          { key: 'all', label: 'Wszystkie' },
          { key: 'federations', label: 'Wg konfederacji' },
        ]}
      />
      {!data ? (
        <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie krajów…'}</KvPanelMessage>
      ) : (
        renderMatchesTab()
      )}
    </KvCardLayout>
  )
}
