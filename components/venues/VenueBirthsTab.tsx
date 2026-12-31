'use client'

// Karta Miasta i stadiony → zakładka Urodzeni (tylko tryb Miasta): miasta urodzenia reprezentantów Polski z co najmniej
// jednym występem w meczach objętych filtrami. Układ i tabela 9 punktów zaakceptowane przez użytkownika 2026-12-31
// (wcześniej, od 2026-12-30, ten sam szkielet bez zmian treści):
//
// - Pokaż: Wszystkie · Wg krajów (kraj z dnia urodzenia) · Wg województw (dzisiejsze; na końcu „Poza dzisiejszą Polską”)
//   · ☐ Polskie · ☐ Zagraniczne — zasada „Urodzeni w Polsce” (Polska w dniu urodzenia albo miasto dziś w Polsce), na
//   piłkarzach (to samo miasto bywa w obu). Bez „>1” / „>5” — jednostką jest piłkarz, nie mecz.
// - Wiersz miasta: flagi kraju z dnia urodzenia, miasto, w nawiasie lata gry jego piłkarzy w kadrze (telefon — bez lat).
//   Kolumny Piłkarze ▼ · Występy · Gole (w grupach przed nimi Miasta); dymki: 5 z największą liczbą występów, średnio
//   występów na piłkarza, 5 najlepszych strzelców.
// - Rozwinięcie miasta: piłkarze od największej liczby występów — nazwisko, rok urodzenia, lata w kadrze, występy, gole.
// - Szukaj: miasto albo nazwisko (wiersz miasta zostaje z pełnymi liczbami).
// - Mapa (ikonka, na start zawsze tabela): Wszystkie — kropki miast (`KvCityDotMap`, na start Polska), Wg województw —
//   mapa województw (`KvPolandMap`); belka „Na mapie: Piłkarze · Występy · Gole”. Wg krajów — bez mapy.
// Stan w adresie przy otwartej zakładce: `tab=births&view&sort&dir&show&loc&as=map&mshow&mregion`.

import { Fragment, useMemo, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { KvDivider, type KvStatsItem } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation, type KvPresentationOption } from '@/components/kadra-v2/KadraV2Presentation'
import { KvExpandChevron, KvExpansion, KvExpansionLink, kvGroupRowClass } from '@/components/kadra-v2/KadraV2Expand'
import { kvDecadesReason, kvDecadesRowsReason } from '@/components/kadra-v2/KadraV2Decades'
import { kvGridStyle, KvHeadCount, KvHeadGroup, KvMobileSort, type KvHeadColumn, type KvMobileSortOption, type KvSortDir } from '@/components/kadra-v2/KadraV2Table'
import type { CityDot, CityDotFrame } from '@/components/kadra-v2/KvCityDotMap'
import type { MapMetric, MapRegion, MapRow } from '@/components/kadra-v2/KvMapRegions'
import { PhoneSummary, VOIVODESHIP_WORDS } from '@/components/clubs/clubParts'
import { RIVAL_ROW_CLASS, RivalsTableFrame } from '@/components/countries/countryParts'
import { displayName, POLISH_COLLATOR, shortDisplayName } from '@/lib/public/people'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import {
  BIRTH_ABROAD_KEY,
  BIRTH_NO_VOIVODESHIP_KEY,
  buildBirthEntries,
  buildBirthplaceRows,
  filterBirthEntries,
  groupBirthplacesByCountry,
  groupBirthplacesByVoivodeship,
  type BirthCity,
  type BirthEntry,
  type BirthLocation,
  type BirthplaceRow,
  type BirthplaceStats,
} from '@/lib/public/venues/birthplaces'
import type { PublicPlayer } from '@/lib/public/players/players'
import { CITY_WORDS, COUNTRY_WORDS, VenueFlags } from '@/components/venues/venueParts'

export type BirthsData = { players: readonly PublicPlayer[]; cities: ReadonlyMap<string, BirthCity> }

export type BirthsView = 'all' | 'countries' | 'voivodeships'
// cities — liczba miast w grupie (tylko widoki z grupami).
type BirthKey = 'cities' | 'players' | 'appearances' | 'goals'
// „Na mapie”: miara kropki / koloru województwa.
type BirthMapShow = 'players' | 'appearances' | 'goals'
export type BirthsUi = {
  view: BirthsView
  sort: BirthKey | null
  dir: KvSortDir
  show: BirthKey | null
  // Polskie / Zagraniczne (w adresie loc=pl / loc=foreign).
  loc: BirthLocation | null
  // Mapa (Wszystkie, Wg województw) — forma niezapamiętywana; miara i ujęcie mapy miast (na start Polska).
  as: 'table' | 'map'
  mshow: BirthMapShow
  mregion: CityDotFrame
}

export const BIRTHS_VIEWS: readonly BirthsView[] = ['all', 'countries', 'voivodeships']
export const DEFAULT_BIRTHS_UI: BirthsUi = { view: 'all', sort: null, dir: 'desc', show: null, loc: null, as: 'table', mshow: 'players', mregion: 'poland' }
const BIRTH_KEYS: readonly BirthKey[] = ['cities', 'players', 'appearances', 'goals']
const MAP_SHOWS: readonly BirthMapShow[] = ['players', 'appearances', 'goals']
const asKey = (value: string | null): BirthKey | null => BIRTH_KEYS.find((key) => key === value) ?? null

export function parseBirthsUi(params: URLSearchParams): BirthsUi {
  const loc = params.get('loc')
  const mregion = params.get('mregion')
  return {
    view: BIRTHS_VIEWS.find((key) => key === params.get('view')) ?? 'all',
    sort: asKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asKey(params.get('show')),
    loc: loc === 'pl' ? 'polish' : loc === 'foreign' ? 'foreign' : null,
    as: params.get('as') === 'map' ? 'map' : 'table',
    mshow: MAP_SHOWS.find((key) => key === params.get('mshow')) ?? 'players',
    mregion: mregion === 'europe' || mregion === 'world' ? mregion : 'poland',
  }
}

export function writeBirthsUi(params: URLSearchParams, state: BirthsUi) {
  if (state.view !== 'all') params.set('view', state.view)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  if (state.show) params.set('show', state.show)
  if (state.loc) params.set('loc', state.loc === 'polish' ? 'pl' : 'foreign')
  if (state.as === 'map') {
    params.set('as', 'map')
    if (state.mshow !== 'players') params.set('mshow', state.mshow)
    if (state.mregion !== 'poland') params.set('mregion', state.mregion)
  }
}

// Klucz „Pokaż więcej” bez formy i ustawień mapy.
function listKeyOf(key: string): string {
  const [path, search = ''] = key.split('?')
  const params = new URLSearchParams(search)
  for (const name of ['as', 'mshow', 'mregion']) params.delete(name)
  const rest = params.toString()
  return rest ? `${path}?${rest}` : path
}

type BirthColumn = KvHeadColumn & { key: BirthKey; width: string }

const COL: Record<BirthKey, BirthColumn> = {
  cities: { key: 'cities', label: 'Miasta', title: 'Miasta urodzenia w grupie na liście (z uwzględnieniem wyszukiwarki)', width: '4.5rem', filters: 'applied' },
  players: { key: 'players', label: 'Piłkarze', title: 'Reprezentanci urodzeni w mieście (z co najmniej jednym występem); w dymku — najwięcej występów', width: '5rem', filters: 'applied' },
  appearances: { key: 'appearances', label: 'Występy', title: 'Występy w reprezentacji; w dymku — średnio na piłkarza', width: '5rem', filters: 'applied' },
  goals: { key: 'goals', label: 'Gole', title: 'Gole dla reprezentacji; w dymku — najlepsi strzelcy', width: '3.75rem', filters: 'applied' },
}
const STAT_GROUP = { label: 'Reprezentanci', columns: [COL.players, COL.appearances, COL.goals] }
const SORT_LABELS: Record<BirthsView, Record<BirthKey, string>> = {
  all: { cities: 'Miasta', players: 'Piłkarze', appearances: 'Występy', goals: 'Gole' },
  countries: { cities: 'Miasta (w kraju)', players: 'Piłkarze', appearances: 'Występy', goals: 'Gole' },
  voivodeships: { cities: 'Miasta (w województwie)', players: 'Piłkarze', appearances: 'Występy', goals: 'Gole' },
}
const MOBILE_COL = '3.75rem'
const PHONE_VARIABLE: BirthKey = 'appearances'
const APPEARANCE_WORDS = ['występ', 'występy', 'występów'] as const
const GOAL_WORDS = ['gol', 'gole', 'goli'] as const
const PLAYER_WORDS = ['piłkarz', 'piłkarzy', 'piłkarzy'] as const

const VIEW_OPTIONS: ReadonlyArray<{ key: BirthsView; label: string; title?: string }> = [
  { key: 'all', label: 'Wszystkie', title: 'Miasta urodzenia reprezentantów — po rozwinięciu piłkarze z miasta' },
  { key: 'countries', label: 'Wg krajów', title: 'Miasta urodzenia według kraju z dnia urodzenia (Lwów 1930 — Polska) — po rozwinięciu miasta z tego kraju' },
  { key: 'voivodeships', label: 'Wg województw', title: 'Miasta urodzenia według dzisiejszego województwa — po rozwinięciu miasta; na końcu miasta, które dziś nie leżą w Polsce' },
]
const VIEW_LABELS: Record<BirthsView, string> = { all: 'Wszystkie', countries: 'Wg krajów', voivodeships: 'Wg województw' }
const LOCATION_LABELS: Record<BirthLocation, string> = { polish: 'Polskie', foreign: 'Zagraniczne' }

const MAP_SHOW_OPTIONS: ReadonlyArray<{ key: BirthMapShow; label: string; title: string }> = [
  { key: 'players', label: 'Piłkarze', title: 'Reprezentanci urodzeni w miejscu (filtry, wyszukiwarka i pola jak w tabeli)' },
  { key: 'appearances', label: 'Występy', title: 'Występy w reprezentacji piłkarzy urodzonych w miejscu' },
  { key: 'goals', label: 'Gole', title: 'Gole dla reprezentacji piłkarzy urodzonych w miejscu' },
]
const MAP_SHOW_LABELS: Record<BirthMapShow, string> = { players: 'Piłkarze', appearances: 'Występy', goals: 'Gole' }

// Mapy — dopiero po wybraniu formy (granice krajów i d3).
const mapLoading = () => <KvPanelMessage>Wczytywanie mapy…</KvPanelMessage>
const KvCityDotMap = dynamic(() => import('@/components/kadra-v2/KvCityDotMap'), { ssr: false, loading: mapLoading })
const KvPolandMap = dynamic(() => import('@/components/kadra-v2/KvPolandMap'), { ssr: false, loading: mapLoading })

function valueOf(stats: BirthplaceStats, key: BirthKey | BirthMapShow): number {
  if (key === 'appearances') return stats.appearances
  if (key === 'goals') return stats.goals
  return stats.players
}

type Comparable = { key?: string; stats: BirthplaceStats; name: string; cities?: number }
function compareBirth(key: BirthKey, dir: KvSortDir) {
  const factor = dir === 'desc' ? 1 : -1
  const value = (item: Comparable) => (key === 'cities' ? item.cities ?? 1 : valueOf(item.stats, key))
  return (a: Comparable, b: Comparable) =>
    factor * (value(b) - value(a))
    || (key === 'players' ? b.stats.appearances - a.stats.appearances : b.stats.players - a.stats.players)
    || POLISH_COLLATOR.compare(a.name, b.name)
}

// Grupy bez obszaru („Poza dzisiejszą Polską”, „Bez województwa”) — zawsze na końcu.
const isOffGroup = (key: string) => key === BIRTH_ABROAD_KEY || key === BIRTH_NO_VOIVODESHIP_KEY

// Szukaj: miasto albo nazwisko piłkarza z miasta.
function rowMatches(row: BirthplaceRow, query: string): boolean {
  return !query || normalizeText(row.name).includes(query) || row.entries.some((entry) => normalizeText(displayName(entry.player)).includes(query))
}

function statsOfRows(rows: readonly BirthplaceRow[]): BirthplaceStats {
  return rows.reduce((acc, row) => ({ players: acc.players + row.stats.players, appearances: acc.appearances + row.stats.appearances, goals: acc.goals + row.stats.goals }), { players: 0, appearances: 0, goals: 0 })
}

const countText = (count: number, words: readonly [string, string, string]) => `${formatNumber(count)} ${pluralPl(count, ...words)}`
const averageText = (stats: BirthplaceStats) => (stats.players > 0 ? (stats.appearances / stats.players).toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '–')
const formatDate = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`
const statsText = (stats: BirthplaceStats) => `${countText(stats.players, PLAYER_WORDS)} · ${countText(stats.appearances, APPEARANCE_WORDS)} · ${countText(stats.goals, GOAL_WORDS)}`

// Dymek: kilku najlepszych w jednej liczbie (jedna osoba w linijce).
function topLines(head: string, items: ReadonlyArray<{ name: string; value: number }>, words: readonly [string, string, string], limit = 5): string | undefined {
  const best = items.filter((item) => item.value > 0).slice(0, limit)
  if (best.length === 0) return undefined
  return [head, ...best.map((item) => `   ${item.name} — ${countText(item.value, words)}`)].join('\n')
}

function valueTooltip(entries: readonly BirthEntry[], stats: BirthplaceStats, key: BirthKey): string | undefined {
  if (key === 'players') {
    const list = [...entries].sort((a, b) => b.appearances - a.appearances || b.goals - a.goals)
    return topLines('Najwięcej występów:', list.map((entry) => ({ name: shortDisplayName(entry.player), value: entry.appearances })), APPEARANCE_WORDS)
  }
  if (key === 'appearances') return `Średnio na piłkarza: ${averageText(stats)}`
  if (key === 'goals') {
    const list = [...entries].sort((a, b) => b.goals - a.goals || b.appearances - a.appearances)
    return topLines('Najwięcej goli:', list.map((entry) => ({ name: shortDisplayName(entry.player), value: entry.goals })), GOAL_WORDS)
  }
  return undefined
}

// Zawodnik w rozwinięciu: nazwisko (odnośnik), rok urodzenia, lata w kadrze, występy i gole; telefon — rok pod nazwiskiem.
function PlayerLine({ entry, basePath }: { entry: BirthEntry; basePath: string }) {
  const born = entry.player.birth_date
  const years = formatYearRange(entry.firstYear, entry.lastYear)
  return (
    <SmartPrefetchLink
      href={`${basePath}/${entry.player.id}`}
      className="kv-row grid grid-cols-[minmax(0,1fr)_3.5rem_6.5rem_6.5rem_5rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[minmax(0,1fr)_auto_auto] max-md:gap-2 max-md:px-2"
    >
      <span className="min-w-0">
        <span className="block truncate font-semibold">
          {displayName(entry.player)}
          {entry.player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
        </span>
        {born ? (
          <span className="block text-[12px] tabular-nums text-[var(--kv-text-muted)] md:hidden" data-tooltip={`Urodzony ${formatDate(born)} · w kadrze ${years}`}>
            ur. {born.slice(0, 4)}
          </span>
        ) : null}
      </span>
      <span className="text-right tabular-nums text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={born ? `Urodzony ${formatDate(born)}` : undefined}>
        {born ? born.slice(0, 4) : '–'}
      </span>
      <span className="text-right tabular-nums text-[var(--kv-text-muted)] max-md:hidden" data-tooltip="Lata w kadrze — pierwszy i ostatni występ (w zakresie filtrów)">{years}</span>
      <span className="text-right tabular-nums text-[var(--kv-text-muted)]">{countText(entry.appearances, APPEARANCE_WORDS)}</span>
      <span className="text-right tabular-nums text-[var(--kv-text-muted)]">{countText(entry.goals, GOAL_WORDS)}</span>
    </SmartPrefetchLink>
  )
}

// Mapa: kolejność piłkarzy według miary z belki „Na mapie” (Gole — od goli, inaczej od występów), kafelki liczb miejsca
// i lista piłkarzy w szczegółach.
const entryOrder = (show: BirthMapShow) => (a: BirthEntry, b: BirthEntry) =>
  (show === 'goals' ? b.goals - a.goals || b.appearances - a.appearances : b.appearances - a.appearances || b.goals - a.goals)

function mapTiles(stats: BirthplaceStats): MapRegion['tiles'] {
  return [
    ['Piłkarze', formatNumber(stats.players), null],
    ['Występy', formatNumber(stats.appearances), `Średnio na piłkarza: ${averageText(stats)}`],
    ['Gole', formatNumber(stats.goals), null],
  ]
}

function playerMapRows(list: readonly BirthEntry[], show: BirthMapShow, basePath: string): MapRow[] {
  return [...list].sort(entryOrder(show)).map((entry) => ({
    key: entry.player.id,
    name: displayName(entry.player),
    href: `${basePath}/${entry.player.id}`,
    sub: [entry.player.birth_date ? `ur. ${entry.player.birth_date.slice(0, 4)}` : null, `w kadrze ${formatYearRange(entry.firstYear, entry.lastYear)}`].filter(Boolean).join(' · '),
    values: [formatNumber(entry.appearances), formatNumber(entry.goals)] as const,
  }))
}

// Dzisiejszy kraj miasta (mapa: flaga i ujęcie Polska).
function todayCountryOf(row: BirthplaceRow): { name: string | null; fifa: string | null; inPoland: boolean } {
  const city = row.entries[0]?.city
  if (!city) return { name: null, fifa: null, inPoland: false }
  if (city.voivodeship) return { name: 'Polska', fifa: 'POL', inPoland: true }
  const player = row.entries[0].player
  const name = city.countryName ?? player.birth_country_current_name
  return { name, fifa: city.countryFifa ?? player.birth_country_current_fifa_code, inPoland: name === 'Polska' }
}

type BirthsTabProps = {
  active: boolean
  births: BirthsData | null
  birthsError: string | null
  // Mecze dozwolone przez filtry karty (indeks katalogu → 1).
  allowed: Uint8Array
  // Szukaj (znormalizowane): miasto albo nazwisko.
  query: string
  state: BirthsUi
  onChange: (patch: Partial<BirthsUi>, push?: boolean) => void
  resetKey: string
  // Komunikat zamiast treści, póki karta wczytuje katalog meczów.
  loading: ReactNode | null
  basePath: string
}

type BirthGroup = { key: string; name: string; fifa: string | null; flag: boolean; rows: BirthplaceRow[]; stats: BirthplaceStats; cities: number }

export function useVenueBirthsTab({ active, births, birthsError, allowed, query, state, onChange, resetKey, loading, basePath }: BirthsTabProps): {
  stats: [KvStatsItem, KvStatsItem, KvStatsItem]
  label: string
  isDefault: boolean
  content: ReactNode
  decadesReason: string
} {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [openRow, setOpenRow] = useState<string | null>(null)
  const listKey = listKeyOf(resetKey)
  const [page, setPage] = useState({ key: listKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === listKey ? page.count : KV_PAGE_SIZE

  const view = state.view
  const grouped = view !== 'all'
  const location = state.loc
  const mapAvailable = view !== 'countries'
  const mapOn = mapAvailable && state.as === 'map'
  const presentation: KvPresentation = mapOn ? 'map' : 'table'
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

  const allEntries = useMemo(() => (active && births ? buildBirthEntries(births.players, births.cities, allowed) : []), [active, births, allowed])
  const entries = useMemo(() => filterBirthEntries(allEntries, location), [allEntries, location])
  const rows = useMemo(() => {
    if (!active || grouped) return []
    return buildBirthplaceRows(entries).filter((row) => rowMatches(row, query)).sort(compareBirth(sortKey, sortDir))
  }, [active, grouped, entries, query, sortKey, sortDir])

  const groups = useMemo<BirthGroup[]>(() => {
    if (!active || !grouped) return []
    const source = view === 'countries'
      ? groupBirthplacesByCountry(entries).map((group) => ({ key: group.key, name: group.name, fifa: group.fifa, flag: true, rows: group.rows, stats: group.stats }))
      : groupBirthplacesByVoivodeship(entries).map((group) => ({ key: group.key, name: group.name, fifa: null, flag: false, rows: group.rows, stats: group.stats }))
    const compare = compareBirth(sortKey, sortDir)
    return source
      .map((group) => {
        const list = group.rows.filter((row) => rowMatches(row, query)).sort(compare)
        return { ...group, rows: list, stats: query ? statsOfRows(list) : group.stats, cities: list.length }
      })
      .filter((group) => group.rows.length > 0)
      .sort((a, b) => Number(isOffGroup(a.key)) - Number(isOffGroup(b.key)) || compare(a, b))
  }, [active, grouped, view, entries, query, sortKey, sortDir])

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

  // --- Mapa: te same wiersze co tabela (filtry, Polskie / Zagraniczne, wyszukiwarka) ---

  const mapShow = state.mshow
  const mapMetric: MapMetric = { label: MAP_SHOW_LABELS[mapShow], format: formatNumber, integer: true }

  const mapDots = useMemo<CityDot[]>(() => {
    if (!mapOn || view !== 'all') return []
    return rows.map((row): CityDot => {
      const today = todayCountryOf(row)
      const atBirth = row.flags.map((flag) => flag.name).filter((name) => name !== today.name)
      const city = row.entries[0].city
      return {
        key: row.key,
        name: row.name,
        fifa: today.fifa,
        value: valueOf(row.stats, mapShow),
        summary: statsText(row.stats),
        names: [...row.entries].sort(entryOrder(mapShow)).slice(0, 3).map((entry) => shortDisplayName(entry.player)),
        note: atBirth.length > 0 ? `W dniu urodzenia: ${row.flags.map((flag) => flag.name).join(', ')}${today.name ? ` (dziś ${today.name})` : ''}` : undefined,
        tiles: mapTiles(row.stats),
        rows: playerMapRows(row.entries, mapShow, basePath),
        links: [{ href: `/cities/${row.key}`, label: 'Strona miasta' }],
        lat: city.lat,
        lon: city.lon,
        inPoland: today.inPoland,
      }
    })
  }, [mapOn, view, rows, mapShow, basePath])

  const mapRegions = useMemo<MapRegion[]>(() => {
    if (!mapOn || view !== 'voivodeships') return []
    return groups.map((group): MapRegion => {
      const cityRows: MapRow[] = [...group.rows]
        .sort((a, b) => valueOf(b.stats, mapShow) - valueOf(a.stats, mapShow) || b.stats.appearances - a.stats.appearances || POLISH_COLLATOR.compare(a.name, b.name))
        .map((row) => ({
          key: row.key,
          name: row.name,
          href: `/cities/${row.key}`,
          sub: `${formatYearRange(row.fromYear, row.toYear)} · ${countText(row.stats.goals, GOAL_WORDS)}`,
          values: [formatNumber(row.stats.players), formatNumber(row.stats.appearances)] as const,
          children: [...row.entries].sort(entryOrder(mapShow)).map((entry) => ({
            key: entry.player.id,
            name: displayName(entry.player),
            href: `${basePath}/${entry.player.id}`,
            detail: `${countText(entry.appearances, APPEARANCE_WORDS)} · ${countText(entry.goals, GOAL_WORDS)}`,
          })),
        }))
      return {
        key: group.key,
        name: group.name,
        fifa: null,
        value: valueOf(group.stats, mapShow),
        summary: `${statsText(group.stats)} · ${countText(group.rows.length, CITY_WORDS)}`,
        names: cityRows.slice(0, 3).map((row) => row.name),
        tiles: mapTiles(group.stats),
        rows: cityRows,
      }
    })
  }, [mapOn, view, groups, mapShow, basePath])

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
  const nameMin = 16
  const desktop = `2.25rem minmax(${nameMin}rem,1fr) ${columnGroups.map((group) => groupWidth(group.columns)).join(' ')}`
  const mobileKeys: BirthKey[] = ['players', variableKey]
  const gridStyle: CSSProperties = kvGridStyle(desktop, `2rem minmax(0,1fr) calc(${MOBILE_COL} * 2 + 1px)`)
  const minRem = Math.ceil(2.25 + nameMin + columnGroups.flatMap((group) => group.columns).reduce((sum, column) => sum + rem(column.width), 0) + 0.75 * (columnGroups.length + 1) + 2)
  const headSort = (key: string) => changeSort(key as BirthKey)
  const regionCount = view === 'voivodeships' ? groups.filter((group) => !isOffGroup(group.key)).length : groups.length

  const header = (
    <>
      <span />
      {grouped
        ? <KvHeadCount count={regionCount} words={view === 'voivodeships' ? VOIVODESHIP_WORDS : COUNTRY_WORDS} />
        : <KvHeadCount count={rows.length} words={CITY_WORDS} />}
      {columnGroups.map((group, index) => (
        <KvHeadGroup key={index} label={group.label} columns={group.columns} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
      ))}
      <KvHeadGroup columns={mobileKeys.map((key) => ({ ...COL[key], width: MOBILE_COL }))} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
    </>
  )

  const valueCells = (stats: BirthplaceStats, cities: number | null, entriesOf: readonly BirthEntry[]) => {
    const cell = (column: BirthColumn, width: string, size: string) => (
      <span
        className={`shrink-0 text-center ${size} tabular-nums ${column.key === sortKey ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
        style={{ width }}
        data-tooltip={column.key === 'cities' ? undefined : valueTooltip(entriesOf, stats, column.key)}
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
    const years = formatYearRange(row.fromYear, row.toYear)
    return (
      <Fragment key={key}>
        <div role="button" tabIndex={0} aria-expanded={open} onClick={() => toggleRow(key)} onKeyDown={keyboard(() => toggleRow(key))} className={`${RIVAL_ROW_CLASS} ${nested ? 'md:pl-8' : ''}`} style={gridStyle}>
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{nested ? '' : index + 1}</span>
          <span className="flex min-w-0 items-center gap-2">
            <VenueFlags flags={row.flags} />
            <SmartPrefetchLink href={`/cities/${row.key}`} onClick={(event) => event.stopPropagation()} className="kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]">
              {row.name}
            </SmartPrefetchLink>
            <span
              className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden"
              data-tooltip="Lata gry w kadrze piłkarzy urodzonych w mieście — pierwszy i ostatni występ (w zakresie filtrów)"
            >
              ({years})
            </span>
            <KvExpandChevron open={open} />
          </span>
          {valueCells(row.stats, null, row.entries)}
        </div>
        {open ? (
          <KvExpansion
            items={row.entries}
            itemKey={(entry) => entry.player.id}
            renderItem={(entry) => <PlayerLine entry={entry} basePath={basePath} />}
            summary={<PhoneSummary items={[['Lata w kadrze', years], ...hidden(row.stats)]} />}
            footer={<KvExpansionLink href={`/cities/${row.key}`}>Strona miasta</KvExpansionLink>}
            emptyText="Brak reprezentantów pasujących do filtrów."
          />
        ) : null}
      </Fragment>
    )
  }

  const mobileSort = (
    <KvMobileSort
      options={keys.map((key): KvMobileSortOption<BirthKey> => ({ key, label: SORT_LABELS[view][key] }))}
      active={sortKey}
      dir={sortDir}
      onSelect={(key) => {
        if (key !== sortKey) changeSort(key)
      }}
      onToggleDir={() => changeSort(sortKey)}
    />
  )

  const where = location === 'polish' ? ' — urodzeni w Polsce' : location === 'foreign' ? ' — urodzeni za granicą' : ''

  function renderMap(): ReactNode {
    if (view === 'voivodeships') {
      return (
        <KvPolandMap
          regions={mapRegions}
          metric={mapMetric}
          title={`Miejsca urodzenia reprezentantów${where}`}
          subtitle="dzisiejsze województwa"
          listTitle="Województwa"
          regionWords={VOIVODESHIP_WORDS}
          rowHeader={['Miasto', 'Piłkarze', 'Występy']}
          listName="lista miast"
          offMapTitle="Poza mapą województw"
          offMapNote="Miasta, które dziś nie leżą w Polsce (albo bez wpisanego województwa) — liczone osobno"
          ariaLabel="Mapa województw — miejsca urodzenia reprezentantów Polski"
        />
      )
    }
    return (
      <KvCityDotMap
        cities={mapDots}
        metric={mapMetric}
        frame={state.mregion}
        onFrameChange={(mregion) => onChange({ mregion })}
        title={`Miasta urodzenia reprezentantów${where}`}
        listTitle="Miasta"
        regionWords={CITY_WORDS}
        rowHeader={['Zawodnik', 'Występy', 'Gole']}
        listName="piłkarze z miasta"
        itemOf="miasta"
        offMapTitle="Miasta bez współrzędnych"
        offMapNote="Miasto nie ma jeszcze współrzędnych w bazie — nie ma go na mapie, liczby są w tabeli"
        ariaLabel="Mapa miast urodzenia reprezentantów Polski"
      />
    )
  }

  let body: ReactNode
  if (!births) {
    body = loading ?? <KvPanelMessage>{birthsError ? `Nie udało się wczytać danych (${birthsError}). Odśwież stronę.` : 'Wczytywanie miejsc urodzenia…'}</KvPanelMessage>
  } else if (grouped ? groups.length === 0 : rows.length === 0) {
    body = <KvPanelMessage>Brak miast pasujących do filtrów.</KvPanelMessage>
  } else if (mapOn) {
    body = renderMap()
  } else if (grouped) {
    const list = groups.map((group, index) => {
      const isOpen = openGroups.has(group.key)
      const groupKey = `${view}:${group.key}`
      return (
        <Fragment key={groupKey}>
          <div role="button" tabIndex={0} aria-expanded={isOpen} onClick={() => toggleGroup(group.key)} onKeyDown={keyboard(() => toggleGroup(group.key))} className={`${RIVAL_ROW_CLASS} ${kvGroupRowClass(isOpen)}`} style={gridStyle}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{isOffGroup(group.key) ? '' : index + 1}</span>
            <span className="flex min-w-0 items-center gap-2">
              {group.flag ? <CountryFlag fifaCode={group.fifa} countryName={group.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" /> : null}
              <span className={`truncate text-[16px] font-bold ${isOffGroup(group.key) ? 'text-[var(--kv-text-muted)]' : ''}`}>{group.name}</span>
              <KvExpandChevron open={isOpen} />
            </span>
            {valueCells(group.stats, group.cities, group.rows.flatMap((row) => row.entries))}
          </div>
          {isOpen ? group.rows.map((row, rowIndex) => cityRow(row, rowIndex, `bg:${groupKey}`, true)) : null}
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
          onMore={() => setPage({ key: listKey, count: visibleCount + KV_PAGE_SIZE })}
        />
      </>
    )
  }

  const locationTitle = (text: string) => `${text} Działa też na mapie. Łączy się z każdym wyborem w „Pokaż”.`
  const toggles = [
    {
      key: 'polish',
      label: 'Polskie',
      title: locationTitle('Tylko piłkarze urodzeni w Polsce — w Polsce w dniu urodzenia albo w mieście, które dziś leży w Polsce (Lwów 1930, Bytom 1930).'),
      active: location === 'polish',
      onToggle: () => onChange({ loc: location === 'polish' ? null : 'polish' }),
    },
    {
      key: 'foreign',
      label: 'Zagraniczne',
      title: locationTitle('Tylko piłkarze urodzeni za granicą — poza Polską w dniu urodzenia i w mieście, które dziś nie leży w Polsce (Wilno 1956).'),
      active: location === 'foreign',
      onToggle: () => onChange({ loc: location === 'foreign' ? null : 'foreign' }),
    },
  ]
  const presentationOptions: KvPresentationOption[] = mapAvailable
    ? [{
        key: 'map',
        title: view === 'all'
          ? 'mapa miast urodzenia — pole kropki według liczby piłkarzy, występów albo goli (belka „Na mapie”), na start Polska'
          : 'mapa dzisiejszych województw — kolor według liczby piłkarzy, występów albo goli (belka „Na mapie”)',
      }]
    : []

  const content = (
    <>
      <KvViewBar<BirthsView>
        ariaLabel="Pokaż — miasta urodzenia"
        active={view}
        onChange={(next) => {
          if (next === view) return
          setOpenRow(null)
          // Nowy widok zaczyna się od tabeli (zasada serwisu 2026-12-16).
          onChange({ view: next, sort: null, dir: 'desc', show: null, as: 'table' })
        }}
        options={VIEW_OPTIONS}
        toggles={toggles}
        presentation={presentationOptions.length > 0 ? (
          // Mapa zaczyna się od Piłkarzy i ujęcia Polska (forma niezapamiętywana).
          <KvPresentationSwitch active={presentation} options={presentationOptions} onChange={(next) => onChange(next === 'map' ? { as: 'map', mshow: 'players', mregion: 'poland' } : { as: 'table' })} />
        ) : undefined}
      />
      {mapOn ? <KvViewBar<BirthMapShow> label="Na mapie" ariaLabel="Na mapie — co pokazuje" active={mapShow} onChange={(mshow) => onChange({ mshow })} options={MAP_SHOW_OPTIONS} /> : null}
      {body}
    </>
  )

  const viewLabel = [view !== 'all' || !location ? VIEW_LABELS[view] : null, location ? LOCATION_LABELS[location] : null].filter(Boolean).join(' · ')
  return {
    stats,
    label: [viewLabel, kvPresentationLabel(presentation)].filter(Boolean).join(' · '),
    isDefault: view === 'all' && !location && presentation === 'table',
    content,
    decadesReason: kvDecadesReason(presentation) ?? kvDecadesRowsReason(view === 'countries' ? 'kraje i miasta urodzenia' : view === 'voivodeships' ? 'województwa i miasta urodzenia' : 'miasta urodzenia'),
  }
}
