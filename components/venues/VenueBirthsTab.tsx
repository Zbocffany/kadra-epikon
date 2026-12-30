'use client'

// Karta Miasta i stadiony → zakładka Urodzeni (tylko tryb Miasta): miasta urodzenia reprezentantów Polski z co najmniej
// jednym występem w meczach objętych filtrami. Od 2026-12-30 na szkielecie kart Rywale / Kluby (KvHeadGroup, KvHeadCount,
// KvMobileSort, KvExpansion, kvGroupRowClass — uwaga użytkownika „dostosowanie do nowego designu i mechanizmów”); treść
// bez zmian: Piłkarze · Występy · Gole, Wszystkie / Wg krajów (kraj z dnia urodzenia). Własna tabela 9 punktów — później.
// Stan w adresie przy otwartej zakładce: `tab=births&view=countries&sort&dir&show`.

import { Fragment, useMemo, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { KvDivider, type KvStatsItem } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron, KvExpansion, KvExpansionLink, kvGroupRowClass } from '@/components/kadra-v2/KadraV2Expand'
import { kvDecadesRowsReason } from '@/components/kadra-v2/KadraV2Decades'
import { kvGridStyle, KvHeadCount, KvHeadGroup, KvMobileSort, type KvHeadColumn, type KvMobileSortOption, type KvSortDir } from '@/components/kadra-v2/KadraV2Table'
import { PhoneSummary } from '@/components/clubs/clubParts'
import { RIVAL_ROW_CLASS, RivalsTableFrame } from '@/components/countries/countryParts'
import { displayName, POLISH_COLLATOR } from '@/lib/public/people'
import { formatNumber, normalizeText, pluralPl } from '@/lib/public/format'
import { buildBirthEntries, buildBirthplaceRows, groupBirthplacesByCountry, type BirthCity, type BirthEntry, type BirthplaceRow, type BirthplaceStats } from '@/lib/public/venues/birthplaces'
import type { PublicPlayer } from '@/lib/public/players/players'
import { VenueFlags } from '@/components/venues/venueParts'

export type BirthsData = { players: readonly PublicPlayer[]; cities: ReadonlyMap<string, BirthCity> }

export type BirthsView = 'all' | 'countries'
// cities — liczba miast w grupie (tylko Wg krajów).
type BirthKey = 'cities' | 'players' | 'appearances' | 'goals'
export type BirthsUi = { view: BirthsView; sort: BirthKey | null; dir: KvSortDir; show: BirthKey | null }

export const BIRTHS_VIEWS: readonly BirthsView[] = ['all', 'countries']
export const DEFAULT_BIRTHS_UI: BirthsUi = { view: 'all', sort: null, dir: 'desc', show: null }
const BIRTH_KEYS: readonly BirthKey[] = ['cities', 'players', 'appearances', 'goals']
const asKey = (value: string | null): BirthKey | null => BIRTH_KEYS.find((key) => key === value) ?? null

export function parseBirthsUi(params: URLSearchParams): BirthsUi {
  return {
    view: BIRTHS_VIEWS.find((key) => key === params.get('view')) ?? 'all',
    sort: asKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asKey(params.get('show')),
  }
}

export function writeBirthsUi(params: URLSearchParams, state: BirthsUi) {
  if (state.view !== 'all') params.set('view', state.view)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  if (state.show) params.set('show', state.show)
}

type BirthColumn = KvHeadColumn & { key: BirthKey; width: string }

const COL: Record<BirthKey, BirthColumn> = {
  cities: { key: 'cities', label: 'Miasta', title: 'Miasta urodzenia z tego kraju na liście (z uwzględnieniem wyszukiwarki)', width: '4.5rem', filters: 'applied' },
  players: { key: 'players', label: 'Piłkarze', title: 'Reprezentanci urodzeni w mieście (z co najmniej jednym występem)', width: '5rem', filters: 'applied' },
  appearances: { key: 'appearances', label: 'Występy', title: 'Występy w reprezentacji', width: '5rem', filters: 'applied' },
  goals: { key: 'goals', label: 'Gole', title: 'Gole dla reprezentacji', width: '3.75rem', filters: 'applied' },
}
const STAT_GROUP = { label: 'Reprezentanci', columns: [COL.players, COL.appearances, COL.goals] }
const SORT_LABELS: Record<BirthKey, string> = {
  cities: 'Miasta (w kraju)',
  players: 'Piłkarze',
  appearances: 'Występy',
  goals: 'Gole',
}
const MOBILE_COL = '3.75rem'
const PHONE_VARIABLE: BirthKey = 'appearances'
const CITY_WORDS = ['miasto', 'miasta', 'miast'] as const
const COUNTRY_WORDS = ['kraj', 'kraje', 'krajów'] as const

const VIEW_OPTIONS: ReadonlyArray<{ key: BirthsView; label: string; title?: string }> = [
  { key: 'all', label: 'Wszystkie' },
  { key: 'countries', label: 'Wg krajów', title: 'Miasta urodzenia według kraju z dnia urodzenia (Lwów 1930 — Polska) — po rozwinięciu miasta z tego kraju' },
]

function valueOf(stats: BirthplaceStats, key: BirthKey): number {
  if (key === 'appearances') return stats.appearances
  if (key === 'goals') return stats.goals
  return stats.players
}

type Comparable = { stats: BirthplaceStats; name: string; cities?: number }
function compareBirth(key: BirthKey, dir: KvSortDir) {
  const factor = dir === 'desc' ? 1 : -1
  const value = (item: Comparable) => (key === 'cities' ? item.cities ?? 1 : valueOf(item.stats, key))
  return (a: Comparable, b: Comparable) =>
    factor * (value(b) - value(a))
    || (key === 'players' ? b.stats.appearances - a.stats.appearances : b.stats.players - a.stats.players)
    || POLISH_COLLATOR.compare(a.name, b.name)
}

function cityMatches(row: BirthplaceRow, query: string): boolean {
  return !query || normalizeText(row.name).includes(query)
}

function statsOfRows(rows: readonly BirthplaceRow[]): BirthplaceStats {
  return rows.reduce((acc, row) => ({ players: acc.players + row.stats.players, appearances: acc.appearances + row.stats.appearances, goals: acc.goals + row.stats.goals }), { players: 0, appearances: 0, goals: 0 })
}

// Zawodnik w rozwinięciu: nazwisko (odnośnik), występy i gole.
function PlayerLine({ entry, basePath }: { entry: BirthEntry; basePath: string }) {
  return (
    <SmartPrefetchLink
      href={`${basePath}/${entry.player.id}`}
      className="kv-row grid grid-cols-[minmax(0,1fr)_6.5rem_5rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[minmax(0,1fr)_auto_auto] max-md:gap-2 max-md:px-2"
    >
      <span className="truncate font-semibold">
        {displayName(entry.player)}
        {entry.player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
      </span>
      <span className="text-right tabular-nums text-[var(--kv-text-muted)]">{formatNumber(entry.appearances)} {pluralPl(entry.appearances, 'występ', 'występy', 'występów')}</span>
      <span className="text-right tabular-nums text-[var(--kv-text-muted)]">{formatNumber(entry.goals)} {pluralPl(entry.goals, 'gol', 'gole', 'goli')}</span>
    </SmartPrefetchLink>
  )
}

type BirthsTabProps = {
  active: boolean
  births: BirthsData | null
  birthsError: string | null
  // Mecze dozwolone przez filtry karty (indeks katalogu → 1).
  allowed: Uint8Array
  // Szukaj (znormalizowane): miasto.
  query: string
  state: BirthsUi
  onChange: (patch: Partial<BirthsUi>, push?: boolean) => void
  resetKey: string
  // Komunikat zamiast treści, póki karta wczytuje katalog meczów.
  loading: ReactNode | null
  basePath: string
}

export function useVenueBirthsTab({ active, births, birthsError, allowed, query, state, onChange, resetKey, loading, basePath }: BirthsTabProps): {
  stats: [KvStatsItem, KvStatsItem, KvStatsItem]
  label: string
  isDefault: boolean
  content: ReactNode
  decadesReason: string
} {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [page, setPage] = useState({ key: resetKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === resetKey ? page.count : KV_PAGE_SIZE

  const view = state.view
  const grouped = view === 'countries'
  const keys: readonly BirthKey[] = grouped ? BIRTH_KEYS : BIRTH_KEYS.filter((key) => key !== 'cities')
  const sortKey: BirthKey = state.sort && keys.includes(state.sort) ? state.sort : 'players'
  const sortDir: KvSortDir = state.sort && keys.includes(state.sort) ? state.dir : 'desc'
  const variableKey: BirthKey = sortKey !== 'players' && sortKey !== 'cities' ? sortKey : state.show && state.show !== 'players' && state.show !== 'cities' ? state.show : PHONE_VARIABLE

  function changeSort(key: BirthKey) {
    const dir: KvSortDir = sortKey !== key ? 'desc' : sortDir === 'desc' ? 'asc' : 'desc'
    const show = key === 'players' && variableKey !== PHONE_VARIABLE ? variableKey : null
    if (key === 'players' && dir === 'desc') onChange({ sort: null, dir: 'desc', show })
    else onChange({ sort: key, dir, show })
  }

  const entries = useMemo(() => (active && births ? buildBirthEntries(births.players, births.cities, allowed) : []), [active, births, allowed])
  const rows = useMemo(() => {
    if (!active || grouped) return []
    return buildBirthplaceRows(entries).filter((row) => cityMatches(row, query)).sort(compareBirth(sortKey, sortDir))
  }, [active, grouped, entries, query, sortKey, sortDir])

  const groups = useMemo(() => {
    if (!active || !grouped) return []
    return groupBirthplacesByCountry(entries)
      .map((group) => {
        const list = group.rows.filter((row) => cityMatches(row, query)).sort(compareBirth(sortKey, sortDir))
        return { ...group, rows: list, stats: query ? statsOfRows(list) : group.stats, cities: list.length }
      })
      .filter((group) => group.rows.length > 0)
      .sort(compareBirth(sortKey, sortDir))
  }, [active, grouped, entries, query, sortKey, sortDir])

  const summary = useMemo(() => {
    const list = grouped ? groups.flatMap((group) => group.rows) : rows
    const countries = new Set<string>()
    let players = 0
    for (const row of list) {
      players += row.stats.players
      for (const entry of row.entries) if (entry.country) countries.add(entry.country.name)
    }
    return { cities: new Set(list.map((row) => row.key)).size, countries: countries.size, players }
  }, [grouped, groups, rows])

  const stats: [KvStatsItem, KvStatsItem, KvStatsItem] = [
    { value: formatNumber(summary.cities), label: 'Miasta', title: 'Miasta urodzenia reprezentantów na liście', filters: 'applied' },
    { value: formatNumber(summary.countries), label: 'Kraje', title: 'Kraje urodzenia (z dnia urodzenia)', filters: 'applied' },
    { value: formatNumber(summary.players), label: 'Piłkarze', title: 'Reprezentanci z co najmniej jednym występem', filters: 'applied' },
  ]

  if (!active) return { stats, label: '', isDefault: true, content: null, decadesReason: '' }

  // --- Render ---

  const toggleRow = (key: string) => setOpenRow((current) => (current === key ? null : key))
  const toggleGroup = (key: string) =>
    setOpenGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  const keyboard = (action: () => void) => (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      action()
    }
  }

  const columnGroups = grouped ? [{ label: '', columns: [COL.cities] }, STAT_GROUP] : [STAT_GROUP]
  const rem = (width: string) => Number.parseFloat(width)
  const groupWidth = (columns: readonly BirthColumn[]) => `${columns.reduce((sum, column) => sum + rem(column.width), 0)}rem`
  const nameMin = 14
  const desktop = `2.25rem minmax(${nameMin}rem,1fr) ${columnGroups.map((group) => groupWidth(group.columns)).join(' ')}`
  const mobileKeys: BirthKey[] = ['players', variableKey]
  const gridStyle: CSSProperties = kvGridStyle(desktop, `2rem minmax(0,1fr) calc(${MOBILE_COL} * 2 + 1px)`)
  const minRem = Math.ceil(2.25 + nameMin + columnGroups.flatMap((group) => group.columns).reduce((sum, column) => sum + rem(column.width), 0) + 0.75 * (columnGroups.length + 1) + 2)
  const headSort = (key: string) => changeSort(key as BirthKey)

  const header = (
    <>
      <span />
      {grouped ? <KvHeadCount count={groups.length} words={COUNTRY_WORDS} /> : <KvHeadCount count={rows.length} words={CITY_WORDS} />}
      {columnGroups.map((group, index) => (
        <KvHeadGroup key={index} label={group.label} columns={group.columns} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
      ))}
      <KvHeadGroup columns={mobileKeys.map((key) => ({ ...COL[key], width: MOBILE_COL }))} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
    </>
  )

  const valueCells = (stats: BirthplaceStats, cities: number | null) => {
    const cell = (column: BirthColumn, width: string, size: string) => (
      <span
        className={`shrink-0 text-center ${size} tabular-nums ${column.key === sortKey ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
        style={{ width }}
      >
        {column.key === 'cities' ? (cities === null ? '' : formatNumber(cities)) : formatNumber(valueOf(stats, column.key))}
      </span>
    )
    return (
      <>
        {columnGroups.map((group, groupIndex) => (
          <div key={groupIndex} className="flex max-md:hidden">
            {group.columns.map((column, index) => (
              <Fragment key={column.key}>
                {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
                {cell(column, column.width, 'text-[17px]')}
              </Fragment>
            ))}
          </div>
        ))}
        <div className="flex md:hidden">
          {mobileKeys.map((key, index) => (
            <Fragment key={key}>
              {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
              {cell(COL[key], MOBILE_COL, 'text-[16px]')}
            </Fragment>
          ))}
        </div>
      </>
    )
  }

  const hidden = (stats: BirthplaceStats): Array<[string, ReactNode]> =>
    (['players', 'appearances', 'goals'] as const).filter((key) => !mobileKeys.includes(key)).map((key) => [COL[key].label, formatNumber(valueOf(stats, key))])

  const cityRow = (row: BirthplaceRow, index: number, prefix: string, nested = false) => {
    const key = `${prefix}:${row.key}`
    const open = openRow === key
    return (
      <Fragment key={key}>
        <div role="button" tabIndex={0} aria-expanded={open} onClick={() => toggleRow(key)} onKeyDown={keyboard(() => toggleRow(key))} className={`${RIVAL_ROW_CLASS} ${nested ? 'md:pl-8' : ''}`} style={gridStyle}>
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{nested ? '' : index + 1}</span>
          <span className="flex min-w-0 items-center gap-2">
            <VenueFlags flags={row.flags} />
            <SmartPrefetchLink href={`/cities/${row.key}`} onClick={(event) => event.stopPropagation()} className="kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]">
              {row.name}
            </SmartPrefetchLink>
            <KvExpandChevron open={open} />
          </span>
          {valueCells(row.stats, null)}
        </div>
        {open ? (
          <KvExpansion
            items={row.entries}
            itemKey={(entry) => entry.player.id}
            renderItem={(entry) => <PlayerLine entry={entry} basePath={basePath} />}
            summary={<PhoneSummary items={hidden(row.stats)} />}
            footer={<KvExpansionLink href={`/cities/${row.key}`}>Strona miasta</KvExpansionLink>}
            emptyText="Brak reprezentantów pasujących do filtrów."
          />
        ) : null}
      </Fragment>
    )
  }

  const mobileSort = (
    <KvMobileSort
      options={keys.map((key): KvMobileSortOption<BirthKey> => ({ key, label: SORT_LABELS[key] }))}
      active={sortKey}
      dir={sortDir}
      onSelect={(key) => {
        if (key !== sortKey) changeSort(key)
      }}
      onToggleDir={() => changeSort(sortKey)}
    />
  )

  let body: ReactNode
  if (!births) {
    body = loading ?? <KvPanelMessage>{birthsError ? `Nie udało się wczytać danych (${birthsError}). Odśwież stronę.` : 'Wczytywanie miejsc urodzenia…'}</KvPanelMessage>
  } else if (grouped ? groups.length === 0 : rows.length === 0) {
    body = <KvPanelMessage>Brak miast pasujących do filtrów.</KvPanelMessage>
  } else if (grouped) {
    const list = groups.map((group, index) => {
      const isOpen = openGroups.has(group.key)
      return (
        <Fragment key={group.key}>
          <div role="button" tabIndex={0} aria-expanded={isOpen} onClick={() => toggleGroup(group.key)} onKeyDown={keyboard(() => toggleGroup(group.key))} className={`${RIVAL_ROW_CLASS} ${kvGroupRowClass(isOpen)}`} style={gridStyle}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
            <span className="flex min-w-0 items-center gap-2">
              <CountryFlag fifaCode={group.fifa} countryName={group.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
              <span className="truncate text-[16px] font-bold">{group.name}</span>
              <KvExpandChevron open={isOpen} />
            </span>
            {valueCells(group.stats, group.cities)}
          </div>
          {isOpen ? group.rows.map((row, rowIndex) => cityRow(row, rowIndex, `bg:${group.key}`, true)) : null}
        </Fragment>
      )
    })
    body = (
      <>
        {mobileSort}
        <RivalsTableFrame gridStyle={gridStyle} minRem={minRem} header={header} rows={list} remaining={0} onMore={() => {}} />
      </>
    )
  } else {
    const visible = rows.slice(0, visibleCount)
    body = (
      <>
        {mobileSort}
        <RivalsTableFrame
          gridStyle={gridStyle}
          minRem={minRem}
          header={header}
          rows={visible.map((row, index) => cityRow(row, index, 'b'))}
          remaining={rows.length - visible.length}
          onMore={() => setPage({ key: resetKey, count: visibleCount + KV_PAGE_SIZE })}
        />
      </>
    )
  }

  const content = (
    <>
      <KvViewBar<BirthsView>
        ariaLabel="Pokaż — miasta urodzenia"
        active={view}
        onChange={(next) => {
          setOpenRow(null)
          onChange({ view: next, sort: null, dir: 'desc', show: null })
        }}
        options={VIEW_OPTIONS}
      />
      {body}
    </>
  )

  return {
    stats,
    label: VIEW_OPTIONS.find((option) => option.key === view)?.label ?? 'Wszystkie',
    isDefault: view === 'all',
    content,
    decadesReason: kvDecadesRowsReason(grouped ? 'kraje i miasta urodzenia' : 'miasta urodzenia'),
  }
}
