'use client'

// Karta Kluby (Kadra V2) na wspólnym szkielecie KvCardLayout.
// Przełącznik pod tytułem: Polska (kluby reprezentantów Polski) / Rywale (kluby zawodników rywali).
// Zakładka Ogólne: Zawodnicy, Mecze, Występy, Gole — z meczów objętych filtrami; klub z dnia meczu (zbiór player-clubs),
// występy i gole z faktów piłkarzy (te same co na karcie Piłkarze). Dawne nazwy z meczów na liście — „w tym …”.
// Widok: Wszystkie / Wg krajów (kraj klubu). „Konfederacja rywala” działa jak na każdej karcie — rywal Polski w meczu.

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { ShirtIcon } from '@/components/kadra-v2/KadraV2Icons'
import { KvChevronCircle, type KvStatsItem, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvModeSwitch, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { activeFilterChips, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import { KvExpandedRows, KvPosition, KvSortHeaderGroup, KvStatCells, KvTable, type KvColumn, type KvSortDir } from '@/components/kadra-v2/KadraV2Table'
import {
  allowedMatches,
  buildMatchFilterOptions,
  cascadeVenueSelection,
  countActiveMatchFilters,
  EMPTY_MATCH_FILTERS,
  readMatchFilters,
  writeMatchFilters,
  type MatchFilterState,
  type Perspective,
} from '@/lib/public/filters/matchFilters'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { PublicPlayer } from '@/lib/public/players/players'
import { displayName, POLISH_COLLATOR } from '@/lib/public/people'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import { buildClubRows, groupClubsByCountry, sumClubStats, type ClubRow, type ClubStats, type PlayerClubs } from '@/lib/public/clubs/clubs'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

export type ClubsMode = 'poland' | 'rivals'
type Tab = 'general'
type View = 'all' | 'countries'
type SortKey = 'players' | 'matches' | 'appearances' | 'goals'

const SORT_KEYS: readonly SortKey[] = ['players', 'matches', 'appearances', 'goals']
const DEFAULT_SORT: SortKey = 'appearances'
const CLUBS_PATH = '/clubs'

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp) — wspólne dla kart V2.
type UiState = MatchFilterState & {
  mode: ClubsMode
  tab: Tab
  view: View
  q: string
  sort: SortKey | null
  dir: KvSortDir
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const mode: ClubsMode = params.get('clubMode') === 'rivals' ? 'rivals' : 'poland'
  const rawSort = params.get('sort')
  return {
    ...readMatchFilters(params),
    mode,
    tab: 'general',
    view: params.get('view') === 'countries' ? 'countries' : 'all',
    q: params.get('q') ?? '',
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.mode === 'rivals') params.set('clubMode', 'rivals')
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
// Kolumny i sortowanie
// ---------------------------------------------------------------------------

function statColumns(mode: ClubsMode): KvColumn[] {
  const who = mode === 'poland' ? 'Reprezentanci Polski' : 'Zawodnicy rywali Polski'
  return [
    { key: 'players', label: 'Zawodnicy', title: `${who} z klubu (z co najmniej jednym występem)`, width: '5.75rem', filters: 'applied' },
    { key: 'matches', label: 'Mecze', title: 'Mecze, w których zagrał co najmniej jeden zawodnik klubu', width: '4.5rem', filters: 'applied' },
    { key: 'appearances', label: 'Występy', title: 'Występy zawodników klubu', width: '5.25rem', filters: 'applied' },
    { key: 'goals', label: 'Gole', title: 'Gole zawodników klubu', width: '4rem', filters: 'applied' },
  ]
}

function statValue(stats: ClubStats, key: SortKey): number {
  if (key === 'players') return stats.players
  if (key === 'matches') return stats.matches
  if (key === 'goals') return stats.goals
  return stats.appearances
}

function sortRows(rows: ClubRow[], key: SortKey, dir: KvSortDir): ClubRow[] {
  const factor = dir === 'desc' ? 1 : -1
  return rows.sort((a, b) =>
    factor * (statValue(b.stats, key) - statValue(a.stats, key))
    || b.stats.appearances - a.stats.appearances
    || POLISH_COLLATOR.compare(a.club.name, b.club.name)
  )
}

// Wyszukiwanie po obecnej i dawnych nazwach (np. „CWKS” znajduje Legię).
function rowMatchesQuery(row: ClubRow, query: string): boolean {
  return !query || row.club.searchNames.some((name) => normalizeText(name).includes(query))
}

function clubWord(count: number): string {
  return pluralPl(count, 'klub', 'kluby', 'klubów')
}

// Zawodnicy klubu (po rozwinięciu wiersza): od największej liczby występów.
function ClubPlayersList({ row, basePath }: { row: ClubRow; basePath: string }) {
  return (
    <>
      {row.players.map((entry) => (
        <SmartPrefetchLink
          key={entry.player.id}
          href={`${basePath}/${entry.player.id}`}
          className="kv-row grid grid-cols-[minmax(0,1fr)_6rem_6rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px]"
        >
          <span className="truncate font-semibold">
            {displayName(entry.player)}
            {entry.player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
          </span>
          <span className="text-right tabular-nums text-[var(--kv-text-muted)]">{formatNumber(entry.appearances)} {pluralPl(entry.appearances, 'występ', 'występy', 'występów')}</span>
          <span className="text-right tabular-nums text-[var(--kv-text-muted)]">{formatNumber(entry.goals)} {pluralPl(entry.goals, 'gol', 'gole', 'goli')}</span>
        </SmartPrefetchLink>
      ))}
    </>
  )
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

export type ClubsModeData = { matches: readonly PublicMatch[]; players: readonly PublicPlayer[]; clubs: PlayerClubs }
export type ClubsDataStatus = 'ready' | 'loading' | 'error'

const NO_MATCHES: readonly PublicMatch[] = []
const NO_PLAYERS: readonly PublicPlayer[] = []

export default function PublicClubsV2({
  data,
  dataStatus,
  onModeNeeded,
  initialSearch,
  basePath = '/people',
}: {
  data: Record<ClubsMode, ClubsModeData | null>
  dataStatus: Record<ClubsMode, ClubsDataStatus>
  // Dane trybu Rywale pobierane dopiero po przełączeniu (albo najechaniu na przełącznik).
  onModeNeeded: (mode: ClubsMode) => void
  initialSearch: string
  basePath?: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch))
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [visibleCount, setVisibleCount] = useState(KV_PAGE_SIZE)

  useEffect(() => {
    onModeNeeded(ui.mode)
  }, [ui.mode, onModeNeeded])

  useEffect(() => {
    const onPopState = () => setUi(parseUiState(window.location.search))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  function update(patch: Partial<UiState>, push = false) {
    const next = { ...ui, ...patch }
    const url = `${CLUBS_PATH}${buildSearch(next)}`
    if (push) window.history.pushState(null, '', url)
    else window.history.replaceState(null, '', url)
    setUi(next)
    setVisibleCount(KV_PAGE_SIZE)
  }

  const modeData = data[ui.mode]
  const catalog = modeData?.matches ?? NO_MATCHES
  const players = modeData?.players ?? NO_PLAYERS
  const perspective: Perspective = ui.mode === 'poland' ? 'poland' : 'opponent'
  const statsMatches = useMemo(() => catalog.filter((match) => match.isStatsMatch && match.polandSide !== 0 && match.resultType !== 'WALKOVER'), [catalog])

  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp]
  )
  const filterOptions = useMemo(() => buildMatchFilterOptions(statsMatches, filters, perspective), [statsMatches, filters, perspective])
  const allowed = useMemo(() => allowedMatches(catalog, filters, perspective), [catalog, filters, perspective])

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(statsMatches, level, id))
  }

  const query = normalizeText(ui.q.trim())

  // --- Sortowanie ---

  const sortKey: SortKey = ui.sort ?? DEFAULT_SORT
  const sortDir: KvSortDir = ui.sort ? ui.dir : 'desc'

  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? 'desc' : sortDir === 'desc' ? 'asc' : 'desc'
    if (key === DEFAULT_SORT && nextDir === 'desc') update({ sort: null, dir: 'desc' })
    else update({ sort: key, dir: nextDir })
  }

  // --- Wiersze ---

  const allRows = useMemo(
    () => (modeData ? buildClubRows(players, modeData.clubs, allowed).filter((row) => rowMatchesQuery(row, query)) : []),
    [modeData, players, allowed, query]
  )

  const clubRows = useMemo(() => (ui.view === 'all' ? sortRows([...allRows], sortKey, sortDir) : []), [ui.view, allRows, sortKey, sortDir])

  const countryGroups = useMemo(() => {
    if (ui.view !== 'countries') return []
    const factor = sortDir === 'desc' ? 1 : -1
    return groupClubsByCountry(allRows)
      .map((group) => ({ ...group, rows: sortRows([...group.rows], sortKey, sortDir) }))
      .sort((a, b) => factor * (statValue(b.stats, sortKey) - statValue(a.stats, sortKey)) || POLISH_COLLATOR.compare(a.name, b.name))
  }, [ui.view, allRows, sortKey, sortDir])

  // --- Ramka statystyk ---

  const summary = useMemo(() => {
    const countries = new Set(allRows.map((row) => row.club.fifa ?? row.club.countryName ?? 'none'))
    return { clubs: allRows.length, countries: countries.size, players: sumClubStats(allRows).players }
  }, [allRows])

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0)

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const columns = statColumns(ui.mode)
  // Lp | Klub | Statystyki | (rozwijanie belek krajów)
  const grid = '2.25rem minmax(16rem,1fr) auto 1.75rem'

  function statCells(stats: ClubStats) {
    return <KvStatCells columns={columns} activeKey={sortKey} values={[stats.players, stats.matches, stats.appearances, stats.goals]} />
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

  function clubName(row: ClubRow) {
    return (
      <span className="flex min-w-0 items-center gap-2">
        <CountryFlag fifaCode={row.club.fifa} countryName={row.club.countryName ?? 'Kraj nieznany'} glossy className="h-[16px] w-[24px] shrink-0" />
        <SmartPrefetchLink href={`/clubs/${row.club.id}`} onClick={(event) => event.stopPropagation()} className="truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]">
          {row.club.name}
        </SmartPrefetchLink>
        {/* Dopisek zamiast listy „w tym …” (nie mieściła się; decyzja 2026-12-23, jak w karcie Stadiony) — nazwy z latami w dymku. */}
        {row.formerNameYears.length > 0 ? (
          <span
            className="shrink-0 whitespace-nowrap text-[13px] font-semibold text-[var(--kv-text-muted)]"
            data-tooltip={`Dawne nazwy w meczach na liście: ${row.formerNameYears.map((entry) => `${entry.name} (${formatYearRange(entry.fromYear, entry.toYear)})`).join(', ')}`}
          >
            {row.formerNameYears.length} {pluralPl(row.formerNameYears.length, 'dawna nazwa', 'dawne nazwy', 'dawnych nazw')}
          </span>
        ) : null}
      </span>
    )
  }

  function clubRow(row: ClubRow, index: number, keyPrefix: string) {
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
          {clubName(row)}
          {statCells(row.stats)}
          <span aria-hidden />
        </div>
        {isExpanded ? <KvExpandedRows><ClubPlayersList row={row} basePath={basePath} /></KvExpandedRows> : null}
      </Fragment>
    )
  }

  function groupBar(key: string, label: ReactNode, stats: ClubStats, content: ReactNode) {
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

  function renderGeneralTab() {
    const status = dataStatus[ui.mode]
    if (!modeData) {
      return <KvPanelMessage>{status === 'error' ? 'Nie udało się wczytać danych. Odśwież stronę.' : 'Wczytywanie klubów…'}</KvPanelMessage>
    }
    const header = (
      <>
        <span />
        <span className="self-center text-[13px] font-semibold text-[var(--kv-text-muted)]">
          {ui.view === 'all'
            ? `${formatNumber(clubRows.length)} ${clubWord(clubRows.length)}`
            : `${formatNumber(countryGroups.length)} ${pluralPl(countryGroups.length, 'kraj', 'kraje', 'krajów')}`}
        </span>
        <KvSortHeaderGroup
          label={ui.mode === 'poland' ? 'Reprezentanci Polski' : 'Zawodnicy rywali'}
          columns={columns}
          activeKey={sortKey}
          dir={sortDir}
          onSort={(key) => changeSort(key as SortKey)}
        />
        <span />
      </>
    )
    const table = (rows: ReactNode, remaining: number) => (
      <KvTable gridTemplate={grid} minWidth="44rem" header={header} remaining={remaining} onShowMore={() => setVisibleCount((count) => count + KV_PAGE_SIZE)}>
        {rows}
      </KvTable>
    )
    if (ui.view === 'countries') {
      if (countryGroups.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
      return table(
        countryGroups.map((group) =>
          groupBar(
            `cg:${group.key}`,
            <span className="flex min-w-0 items-center gap-2">
              <CountryFlag fifaCode={group.fifa} countryName={group.name} glossy className="h-[18px] w-[27px] shrink-0" />
              <span className="truncate font-barlow text-[19px] font-bold">{group.name}</span>
              <span className="shrink-0 text-[13px] text-[var(--kv-text-muted)]">{formatNumber(group.rows.length)} {clubWord(group.rows.length)}</span>
            </span>,
            group.stats,
            group.rows.map((row, index) => clubRow(row, index, `cg:${group.key}`))
          )
        ),
        0
      )
    }
    if (clubRows.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
    const visible = clubRows.slice(0, visibleCount)
    return table(visible.map((row, index) => clubRow(row, index, 'c')), clubRows.length - visible.length)
  }

  const tabs: KvTab<Tab>[] = [{ key: 'general', label: 'Ogólne', icon: (cls) => <ShirtIcon className={cls} /> }]

  const stats: [KvStatsItem, KvStatsItem, KvStatsItem] = [
    { value: formatNumber(summary.clubs), label: 'Kluby', title: ui.mode === 'poland' ? 'Kluby reprezentantów Polski (klub z dnia meczu)' : 'Kluby zawodników rywali Polski (klub z dnia meczu)', filters: 'applied' },
    { value: formatNumber(summary.countries), label: 'Kraje', title: 'Kraje klubów na liście', filters: 'applied' },
    { value: formatNumber(summary.players), label: 'Zawodnicy', title: 'Zawodnicy z co najmniej jednym występem (bez powtórzeń)', filters: 'applied' },
  ]

  return (
    <KvCardLayout
      title="Kluby"
      shortTitle="Kluby"
      view={{ label: ui.view === 'countries' ? 'Wg krajów' : 'Wszystkie', isDefault: ui.view !== 'countries' }}
      activeFilters={activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) })}
      modeLabel={ui.mode === 'rivals' ? 'Rywale' : 'Polska'}
      modeSwitch={
        <KvModeSwitch
          ariaLabel="Polska / Rywale"
          active={ui.mode}
          onIntent={onModeNeeded}
          onChange={(mode) => {
            setExpandedKey(null)
            setOpenGroups(new Set())
            update({ mode, sort: null, dir: 'desc' }, true)
          }}
          options={[
            { key: 'poland', label: 'Polska', title: 'Kluby reprezentantów Polski' },
            { key: 'rivals', label: 'Rywale', title: 'Kluby zawodników, którzy grali przeciw Polsce' },
          ]}
        />
      }
      statsIcon={<ShirtIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={stats}
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: klub…" ariaLabel="Szukaj klubu" />
          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })} />
          <MatchFiltersPanel state={filters} options={filterOptions} onChange={(patch) => update(patch)} onVenueSelect={selectVenue} opponentTitle={ui.mode === 'rivals' ? 'Reprezentacja' : 'Rywal'} />
        </>
      }
      tabs={tabs}
      activeTab={ui.tab}
      tabsAriaLabel="Zakładki karty klubów"
      activeFilterCount={activeFilterCount}
      onTabChange={() => undefined}
    >
      <KvViewBar
        ariaLabel="Pokaż — lista klubów"
        active={ui.view}
        onChange={(view) => {
          setExpandedKey(null)
          update({ view })
        }}
        options={[
          { key: 'all', label: 'Wszystkie' },
          { key: 'countries', label: 'Wg krajów' },
        ]}
      />
      {renderGeneralTab()}
    </KvCardLayout>
  )
}
