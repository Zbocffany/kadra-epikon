'use client'

// Karta Sędziowie (Kadra V2) na wspólnym szkielecie KvCardLayout — układ jak Piłkarze, Mecze i Trenerzy.
// Zakładki: Ogólne (bilans Polski w meczach sędziego) i Wiek (każdy mecz osobno: wiek sędziego w dniu meczu).

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import ClockIcon from '@/components/icons/ClockIcon'
import { PersonIcon, PitchIcon } from '@/components/kadra-v2/KadraV2Icons'
import { type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvPanelMessage } from '@/components/kadra-v2/KadraV2Layout'
import { activeFilterChips, FilterPanelSection, FilterSelect, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import {
  KV_BALANCE_COLUMNS,
  KV_GOAL_COLUMNS,
  KvDiffValue,
  KvExpandedRows,
  KvPosition,
  KvScoreWithFlags,
  KvSortButton,
  KvSortHeaderGroup,
  KvStatCells,
  KvStaticHeader,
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
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { refereeStats, type PublicReferee, type RefereeRow, type RefereeStats } from '@/lib/public/referees/referees'
import { ageOn, displayName, formatAge, POLISH_COLLATOR } from '@/lib/public/people'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

type Tab = 'general' | 'age'
type SortKey = 'matches' | 'wins' | 'draws' | 'losses' | 'scored' | 'conceded' | 'diff' | 'date' | 'age'
type SortSpec = { readonly keys: readonly SortKey[]; readonly key: SortKey; readonly dir: KvSortDir }

const SORT_KEYS: readonly SortKey[] = ['matches', 'wins', 'draws', 'losses', 'scored', 'conceded', 'diff', 'date', 'age']
// Sortowanie dostępne na zakładce i stan domyślny (nie trafia do URL).
const SORT_SPECS: Readonly<Record<Tab, SortSpec>> = {
  general: { keys: ['matches', 'wins', 'draws', 'losses', 'scored', 'conceded', 'diff'], key: 'matches', dir: 'desc' },
  age: { keys: ['date', 'age'], key: 'age', dir: 'asc' },
}

// Pierwsze kliknięcie: wiek od najmłodszego, reszta od największej wartości (data — od najnowszej).
function firstDirOf(key: SortKey): KvSortDir {
  return key === 'age' ? 'asc' : 'desc'
}

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium) — wspólne dla kart V2 — plus kraj sędziego.
type UiState = MatchFilterState & {
  tab: Tab
  q: string
  country: string | null
  sort: SortKey | null
  dir: KvSortDir
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const tab: Tab = params.get('tab') === 'age' ? 'age' : 'general'
  const rawSort = params.get('sort')
  return {
    ...readMatchFilters(params),
    tab,
    q: params.get('q') ?? '',
    country: params.get('country') || null,
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: params.get('dir') === 'asc' ? 'asc' : params.get('dir') === 'desc' ? 'desc' : SORT_SPECS[tab].dir,
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.tab !== 'general') params.set('tab', state.tab)
  if (state.q.trim()) params.set('q', state.q.trim())
  if (state.country) params.set('country', state.country)
  writeMatchFilters(params, state)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Kolumny i drobne elementy
// ---------------------------------------------------------------------------

const AGE_COLUMNS: KvColumn[] = [{ key: 'age', label: 'w dniu meczu', title: 'Wiek sędziego w dniu meczu', width: '8rem' }]

type Flag = { name: string; fifa: string | null }

function flagsOf(referee: PublicReferee): Flag[] {
  return referee.represented_country_names.map((name, index) => ({ name, fifa: referee.represented_country_fifa_codes[index] ?? null }))
}

function matchesQuery(referee: PublicReferee, query: string): boolean {
  return !query || normalizeText(displayName(referee)).includes(query) || normalizeText(referee.nickname ?? '').includes(query)
}

function RefereeName({ referee, basePath, currentAge }: { referee: PublicReferee; basePath: string; currentAge?: number | null }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <SmartPrefetchLink
        href={`${basePath}/${referee.id}`}
        onClick={(event) => event.stopPropagation()}
        className="truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
      >
        {displayName(referee)}
        {referee.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
      </SmartPrefetchLink>
      {currentAge !== undefined && currentAge !== null ? (
        <span className="shrink-0 text-[13px] font-semibold text-[var(--kv-text-muted)]" data-tooltip="Wiek dziś">({currentAge} l.)</span>
      ) : null}
      {flagsOf(referee).map((flag) => (
        <CountryFlag key={flag.name} fifaCode={flag.fifa} countryName={flag.name} glossy className="h-[14px] w-[21px] shrink-0" />
      ))}
    </span>
  )
}

// Mecze sędziego (po rozwinięciu wiersza): od najnowszego; ramka wyniku z perspektywy Polski.
function RefereeMatchesList({ rows }: { rows: readonly RefereeRow[] }) {
  return (
    <>
      {[...rows].reverse().map((row) => {
        const { match } = row
        const competition = getCompetitionDisplay(match.competitionName)
        const showLevel = shouldShowMatchLevel(match.competitionName, match.levelName)
        return (
          <SmartPrefetchLink
            key={match.id}
            href={`/matches/${match.id}`}
            className="kv-row grid grid-cols-[6.5rem_minmax(0,1fr)_10rem_minmax(0,9rem)_minmax(0,9rem)] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-lg:grid-cols-[6rem_minmax(0,1fr)_10rem]"
          >
            <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
            <span className="truncate font-semibold">{match.homeTeamName} – {match.awayTeamName}</span>
            <span className="flex justify-center"><KvScoreWithFlags match={match} outcome={row.outcome} /></span>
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
// Wiersze list
// ---------------------------------------------------------------------------

type RefereeEntry = { referee: PublicReferee; filteredRows: RefereeRow[]; stats: RefereeStats }
type AgeEntry = { referee: PublicReferee; row: RefereeRow }

function generalValue(entry: RefereeEntry, key: SortKey): number {
  switch (key) {
    case 'wins': return entry.stats.wins
    case 'draws': return entry.stats.draws
    case 'losses': return entry.stats.losses
    case 'scored': return entry.stats.scored
    case 'conceded': return entry.stats.conceded
    case 'diff': return entry.stats.scored - entry.stats.conceded
    default: return entry.stats.matches
  }
}

// Brak wartości (np. daty urodzenia) zawsze na końcu, niezależnie od kierunku.
function compareNullable(a: number | null, b: number | null, dir: KvSortDir): number {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return dir === 'asc' ? a - b : b - a
}

// Dokładne daty pierwszego i ostatniego meczu (dymek przy okresie w latach); wiersze chronologicznie.
function datesRange(rows: readonly RefereeRow[]): string {
  const first = rows[0].match
  const last = rows[rows.length - 1].match
  return first.idx === last.idx ? formatDate(first.date) : `${formatDate(first.date)} – ${formatDate(last.date)}`
}

function dateValue(match: PublicMatch): number {
  return Number(match.date.replace(/-/g, ''))
}

// Kraj sędziego w meczu doliczany do następcy, jak na karcie Kraje (084): RFN → Niemcy, Czechosłowacja → Czechy;
// NRD i Słowacja osobno. Bez kraju w meczu — kraje osoby.
function rowCountryNames(referee: PublicReferee, row: RefereeRow): string[] {
  return row.countryGroup ? [row.countryGroup.name] : referee.represented_country_names
}

// Ramka statystyk: sędziowie, ich kraje (grupy następców, z meczów na liście) i mecze na liście.
function summarize(entries: Iterable<{ referee: PublicReferee; rows: readonly RefereeRow[] }>) {
  const ids = new Set<string>()
  const countries = new Set<string>()
  let matches = 0
  for (const { referee, rows } of entries) {
    ids.add(referee.id)
    matches += rows.length
    for (const row of rows) for (const name of rowCountryNames(referee, row)) countries.add(name)
  }
  return { referees: ids.size, countries: countries.size, matches }
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

export type RefereesData = { referees: readonly PublicReferee[]; matches: readonly PublicMatch[] }

const NO_REFEREES: readonly PublicReferee[] = []
const NO_MATCHES: readonly PublicMatch[] = []

export default function PublicRefereesV2({
  data,
  error,
  initialSearch,
  basePath = '/people',
}: {
  data: RefereesData | null
  error: string | null
  initialSearch: string
  basePath?: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch))
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [visibleCount, setVisibleCount] = useState(KV_PAGE_SIZE)
  // Dzisiejsza data (wiek dziś przy nazwisku) — liczona raz, tylko w przeglądarce (dane i tak przychodzą z API).
  const [today] = useState(() => new Date().toISOString().slice(0, 10))

  useEffect(() => {
    const onPopState = () => setUi(parseUiState(window.location.search))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  function update(patch: Partial<UiState>, push = false) {
    const next = { ...ui, ...patch }
    const url = `${window.location.pathname}${buildSearch(next)}`
    if (push) window.history.pushState(null, '', url)
    else window.history.replaceState(null, '', url)
    setUi(next)
    setVisibleCount(KV_PAGE_SIZE)
  }

  const referees = data?.referees ?? NO_REFEREES
  const catalog = data?.matches ?? NO_MATCHES

  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp]
  )

  const refereeMatches = useMemo(() => {
    const byIdx = new Map<number, PublicMatch>()
    for (const referee of referees) for (const row of referee.rows) byIdx.set(row.match.idx, row.match)
    return [...byIdx.values()]
  }, [referees])

  const filterOptions = useMemo(() => buildMatchFilterOptions(refereeMatches, filters, 'poland'), [refereeMatches, filters])
  const allowed = useMemo(() => allowedMatches(catalog, filters, 'poland'), [catalog, filters])

  // Kraje sędziów do filtra — następcy jak na karcie Kraje, z krajami doliczonymi w nawiasie:
  // „Niemcy (w tym RFN)”, „Rosja (w tym ZSRR)”; NRD i Słowacja osobno. Alfabetycznie.
  const countryOptions = useMemo(() => {
    const members = new Map<string, Set<string>>()
    for (const referee of referees) {
      for (const row of referee.rows) {
        for (const name of rowCountryNames(referee, row)) {
          const set = members.get(name) ?? new Set<string>()
          if (row.country && row.country.name !== name) set.add(row.country.name)
          members.set(name, set)
        }
      }
    }
    return [...members.entries()]
      .sort(([a], [b]) => POLISH_COLLATOR.compare(a, b))
      .map(([name, parts]) => ({
        id: name,
        name: parts.size ? `${name} (w tym ${[...parts].sort((a, b) => POLISH_COLLATOR.compare(a, b)).join(', ')})` : name,
      }))
  }, [referees])

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(refereeMatches, level, id))
  }

  const query = normalizeText(ui.q.trim())
  const country = ui.country

  // Sędziowie po wyszukiwarce i kraju; mecze po filtrach meczów.
  const filtered = useMemo(() => {
    const result: Array<{ referee: PublicReferee; rows: RefereeRow[] }> = []
    for (const referee of referees) {
      if (!matchesQuery(referee, query)) continue
      // Kraj — mecze, w których sędzia reprezentował ten kraj albo jego poprzednika (RFN pod „Niemcy”; Habermann
      // w 1989 pod „NRD”).
      const rows = referee.rows.filter(
        (row) => allowed[row.match.idx] === 1 && (!country || rowCountryNames(referee, row).includes(country))
      )
      if (rows.length > 0) result.push({ referee, rows })
    }
    return result
  }, [referees, query, country, allowed])

  // --- Sortowanie zakładki ---

  const activeTab = ui.tab
  const defaultSortKey: SortKey = SORT_SPECS[activeTab].key
  const defaultSortDir: KvSortDir = SORT_SPECS[activeTab].dir
  const requestedSort: SortKey | null = ui.sort && SORT_SPECS[activeTab].keys.includes(ui.sort) ? ui.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSortKey
  const sortDir: KvSortDir = requestedSort ? ui.dir : defaultSortDir

  // Dwa stany: nowa kolumna = jej pierwszy kierunek, kolejne kliknięcia = odwrócenie. Stan domyślny nie trafia do URL.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? firstDirOf(key) : sortDir === 'desc' ? 'asc' : 'desc'
    if (key === defaultSortKey && nextDir === defaultSortDir) update({ sort: null, dir: defaultSortDir })
    else update({ sort: key, dir: nextDir })
  }

  // --- Ogólne: bilans Polski w meczach sędziego ---

  const entries = useMemo<RefereeEntry[]>(() => {
    if (activeTab !== 'general') return []
    return filtered
      .map(({ referee, rows }) => ({ referee, filteredRows: rows, stats: refereeStats(rows) }))
      .sort((a, b) =>
        compareNullable(generalValue(a, sortKey), generalValue(b, sortKey), sortDir)
        || b.stats.matches - a.stats.matches
        || POLISH_COLLATOR.compare(displayName(a.referee), displayName(b.referee))
      )
  }, [activeTab, filtered, sortKey, sortDir])

  // --- Wiek: każdy mecz osobno ---

  const ageEntries = useMemo<AgeEntry[]>(() => {
    if (activeTab !== 'age') return []
    const list: AgeEntry[] = []
    for (const { referee, rows } of filtered) for (const row of rows) list.push({ referee, row })
    return list.sort((a, b) =>
      (sortKey === 'date'
        ? compareNullable(dateValue(a.row.match), dateValue(b.row.match), sortDir)
        : compareNullable(a.row.age?.totalDays ?? null, b.row.age?.totalDays ?? null, sortDir))
      || b.row.match.date.localeCompare(a.row.match.date)
      || POLISH_COLLATOR.compare(displayName(a.referee), displayName(b.referee))
    )
  }, [activeTab, filtered, sortKey, sortDir])

  const summary = useMemo(
    () => summarize(filtered),
    [filtered]
  )

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0) + (ui.country ? 1 : 0)

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  function headerGroup(label: string, columns: KvColumn[]) {
    return <KvSortHeaderGroup label={label} columns={columns} activeKey={sortKey} dir={sortDir} onSort={(key) => changeSort(key as SortKey)} />
  }

  function countLabel(count: number, one: string, few: string, many: string) {
    return (
      <span className="self-center text-[13px] font-semibold text-[var(--kv-text-muted)]">
        {formatNumber(count)} {pluralPl(count, one, few, many)}
      </span>
    )
  }

  function table(grid: string, minWidth: string, header: ReactNode, rows: ReactNode, remaining: number) {
    return (
      <KvTable gridTemplate={grid} minWidth={minWidth} header={header} remaining={remaining} onShowMore={() => setVisibleCount((count) => count + KV_PAGE_SIZE)}>
        {rows}
      </KvTable>
    )
  }

  function toggle(id: string) {
    setExpandedId((current) => (current === id ? null : id))
  }

  function renderGeneral() {
    if (entries.length === 0) return <KvPanelMessage>Brak sędziów pasujących do filtrów.</KvPanelMessage>
    // Lp | Sędzia | Okres | Bilans Polski | Bramki Polski
    const grid = '2.25rem minmax(14rem,1fr) 6rem auto auto'
    const visible = entries.slice(0, visibleCount)
    const header = (
      <>
        <span />
        {countLabel(entries.length, 'sędzia', 'sędziów', 'sędziów')}
        <KvStaticHeader label="Okres" title="Lata pierwszego i ostatniego meczu Polski sędziowanego przez sędziego" filters="applied" />
        {headerGroup('Bilans Polski', KV_BALANCE_COLUMNS)}
        {headerGroup('Bramki Polski', KV_GOAL_COLUMNS)}
      </>
    )
    const rows = visible.map((entry, index) => {
      const { referee, stats } = entry
      const isExpanded = expandedId === referee.id
      const currentAge = referee.death_date ? null : ageOn(referee.birth_date, today)?.years ?? null
      return (
        <Fragment key={referee.id}>
          <div
            role="button"
            tabIndex={0}
            aria-expanded={isExpanded}
            onClick={() => toggle(referee.id)}
            onKeyDown={(event: KeyboardEvent) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                toggle(referee.id)
              }
            }}
            className="kv-row grid min-h-[44px] cursor-pointer items-center gap-x-3 py-1.5 pl-3 pr-4"
            style={{ gridTemplateColumns: grid }}
          >
            <KvPosition index={index} />
            <RefereeName referee={referee} basePath={basePath} currentAge={currentAge} />
            <span className="whitespace-nowrap text-center text-[15px] font-bold tabular-nums" data-tooltip={datesRange(entry.filteredRows)}>
              {formatYearRange(entry.filteredRows[0].match.year, entry.filteredRows[entry.filteredRows.length - 1].match.year)}
            </span>
            <KvStatCells columns={KV_BALANCE_COLUMNS} activeKey={sortKey} values={[stats.matches, stats.wins, stats.draws, stats.losses]} />
            <KvStatCells columns={KV_GOAL_COLUMNS} activeKey={sortKey} values={[stats.scored, stats.conceded, <KvDiffValue key="diff" value={stats.scored - stats.conceded} />]} />
          </div>
          {isExpanded ? (
            <KvExpandedRows>
              <RefereeMatchesList rows={entry.filteredRows} />
            </KvExpandedRows>
          ) : null}
        </Fragment>
      )
    })
    return table(grid, '46rem', header, rows, entries.length - visible.length)
  }

  function renderAge() {
    if (ageEntries.length === 0) return <KvPanelMessage>Brak meczów pasujących do filtrów.</KvPanelMessage>
    // Lp | Sędzia | Data | Mecz | Wiek
    const grid = '2.25rem minmax(14rem,1fr) 6.5rem 10rem auto'
    const visible = ageEntries.slice(0, visibleCount)
    const header = (
      <>
        <span />
        {countLabel(ageEntries.length, 'mecz', 'mecze', 'meczów')}
        <KvSortButton label="Data" title="Data meczu" active={sortKey === 'date'} dir={sortDir} onClick={() => changeSort('date')} className="justify-self-start" />
        <span className="self-center text-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Mecz</span>
        {headerGroup('Wiek', AGE_COLUMNS)}
      </>
    )
    const rows = visible.map(({ referee, row }, index) => (
      <div
        key={`${referee.id}:${row.match.id}`}
        className="kv-row grid min-h-[44px] items-center gap-x-3 py-1.5 pl-3 pr-4"
        style={{ gridTemplateColumns: grid }}
      >
        <KvPosition index={index} />
        <RefereeName referee={referee} basePath={basePath} />
        <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(row.match.date)}</span>
        <SmartPrefetchLink
          href={`/matches/${row.match.id}`}
          className="flex justify-center"
          data-tooltip={`${row.match.homeTeamName} – ${row.match.awayTeamName}`}
        >
          <KvScoreWithFlags match={row.match} outcome={row.outcome} />
        </SmartPrefetchLink>
        <KvStatCells
          columns={AGE_COLUMNS}
          activeKey={sortKey}
          values={[row.age ? <span key="age" className="whitespace-nowrap text-[15px]">{formatAge(row.age)}</span> : <span key="age" data-tooltip="Brak daty urodzenia">–</span>]}
        />
      </div>
    ))
    return table(grid, '46rem', header, rows, ageEntries.length - visible.length)
  }

  const tabs: KvTab<Tab>[] = [
    { key: 'general', label: 'Ogólne', icon: (cls) => <PitchIcon className={cls} /> },
    { key: 'age', label: 'Wiek', icon: (cls) => <ClockIcon className={cls} /> },
  ]

  return (
    <KvCardLayout
      title="Sędziowie"
      shortTitle="Sędziowie"
      activeFilters={[...activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) }), ...(ui.country ? [{ key: 'country', label: `Sędzia: ${countryOptions.find((option) => option.id === ui.country)?.name ?? 'kraj'}`, onRemove: () => update({ country: null }) }] : [])]}
      statsIcon={<PersonIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={[
        { value: formatNumber(summary.referees), label: 'Sędziowie', title: 'Sędziowie z co najmniej jednym meczem na liście', filters: 'applied' },
        { value: formatNumber(summary.countries), label: 'Kraje', title: 'Kraje reprezentowane przez sędziów na liście', filters: 'applied' },
        { value: formatNumber(summary.matches), label: 'Mecze', title: 'Mecze Polski sędziowane przez sędziów na liście', filters: 'applied' },
      ]}
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: nazwisko…" ariaLabel="Szukaj sędziego" />

          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '', country: null })} />

          <MatchFiltersPanel
            state={filters}
            options={filterOptions}
            onChange={(patch) => update(patch)}
            onVenueSelect={selectVenue}
            extraSections={
              <FilterPanelSection
                id="referee-country"
                title="Kraj sędziego"
                summary={countryOptions.find((option) => option.id === ui.country)?.name ?? ''}
                active={Boolean(ui.country)}
                onClear={() => update({ country: null })}
                primary={
                  <FilterSelect ariaLabel="Kraj sędziego" value={ui.country} onChange={(value) => update({ country: value })} placeholder="Wszystkie kraje" options={countryOptions} />
                }
              />
            }
          />
        </>
      }
      tabs={tabs}
      activeTab={activeTab}
      tabsAriaLabel="Zakładki karty sędziów"
      activeFilterCount={activeFilterCount}
      onTabChange={(tab) => {
        setExpandedId(null)
        update({ tab, sort: null, dir: SORT_SPECS[tab].dir }, true)
      }}
    >
      {!data ? (
        <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie sędziów…'}</KvPanelMessage>
      ) : activeTab === 'age' ? (
        renderAge()
      ) : (
        renderGeneral()
      )}
    </KvCardLayout>
  )
}
