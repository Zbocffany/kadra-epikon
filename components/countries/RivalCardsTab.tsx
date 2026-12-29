'use client'

// Rywale → Kartki (2026-12-29, tabela 9 punktów zaakceptowana przez użytkownika — wariant B: trzy widoki, czerwone kartki
// w kolumnach i w rozwinięciu, bez osobnego widoku; „Bez kartki” — w dymku): kartki Polski i rywala z każdym rywalem.
// Moduł zakładki karty Rywale (PublicCountriesV2), zbudowany jak RivalGoalsTab: stan w adresie (`parseCardsUi` /
// `writeCardsUi`, zapisuje się tylko aktywna zakładka), pasek „Pokaż”, tabele, ramka, wykres i mapa. Obliczenia —
// lib/public/countries/cards.ts.
//
// - Mecze od 31 maja 1970 r. (zasada wszystkich kart) z przebiegiem w zbiorze „podsumowanie meczu” — cała zakładka czeka
//   na ten zbiór (wspólny z Bramkami, pobierany raz). Kartki = żółte (z drugą żółtą) + bezpośrednie czerwone; czerwone =
//   druga żółta + bezpośrednia czerwona; tylko kartki zawodników. „>1” / „>5” — mecze od 1970 r.
// - Wszyscy — Mecze · Kartki (Polska · Rywal) · Na mecz (Polska · Rywal · Razem) · Czerwone (Polska · Rywal); w dymku
//   kartek żółte, czerwone i mecze bez kartki; na start ▼ kartki Polski. Wg konfederacji — grupy jak w Ogólne (sam
//   skrót), na początku kolumna Rywale.
// - Najwięcej kartek (2026-12-29, uwaga użytkownika: w wierszach mecze, nie rywale) — mecze z rywalami z listy: Data ·
//   mecz · wynik · Kartki (Razem · Polska · Rywal) · Czerwone (Polska · Rywal); na start ▼ Razem, przy tej samej
//   liczbie — więcej kartek razem, potem nowszy mecz. Rozwinięcie jak w Mecze → Kartki (kartki po kolei, sędzia, strona
//   meczu); telefon — jedna kolumna z „Według” (jak Mecze → Kartki; z wynikiem dwie się nie mieszczą); kolory dekad
//   działają (wiersze mają datę).
// Rozwinięcie rywala: na górze kartki obu drużyn (żółte, czerwone) i najczęściej ukarani; mecze od najnowszego (przy sortowaniu
// po kolumnie — na górze mecze z największą wartością), przy wyniku kartki „3:2” (czerwone osobno), pod meczem
// z czerwoną — kto, kiedy i jaka. Ramka: Kartki Polski · Kartki rywali · Czerwone „27:31” (bilans przy czerwonej
// w dymku) | najwięcej w meczu: razem · Polski · rywala. Telefon (rywale): kolumna stała Kartki „34:12”
// i zmienna z „Według”. Wykres (Wszyscy): „Kartki na mecz” — 20 rywali z największą liczbą meczów, Polska w lewo, rywal
// w prawo, przerywane średnie listy. Mapa (Wszyscy): kartki Polski albo rywala na mecz.

import { Fragment, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { RedCardIcon, SecondYellowCardIcon, YellowCardIcon } from '@/components/icons'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation, type KvPresentationOption } from '@/components/kadra-v2/KadraV2Presentation'
import { KvDivider, type KvStatsItem } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvChartNameBar, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpansion, KvExpansionLink, kvGroupRowClass, KvMatchLine, kvOrderExpansion } from '@/components/kadra-v2/KadraV2Expand'
import { KvDecadeLegend, kvDecadeAttr, kvDecadesReason, kvDecadesRowsReason, useKvDecades } from '@/components/kadra-v2/KadraV2Decades'
import {
  formatPointsPerMatch,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvSortDir,
} from '@/components/kadra-v2/KadraV2Table'
import type { WorldMapMetric, WorldMapRegion } from '@/components/kadra-v2/KvWorldMap'
import {
  dateValue,
  groupRem as matchGroupRem,
  groupWidth as matchGroupWidth,
  keyboardToggle,
  MatchLeadCells,
  MatchTable,
  MOBILE_DATE_COL,
  MOBILE_SCORE_COL,
  MOBILE_WIDE_COL,
  ROW_BASE,
  ValueCells,
} from '@/components/matches/matchTableParts'
import { MatchCardsDetails } from '@/components/matches/MatchCardsTab'
import { FormLoading, KvWorldMap, PhoneSummary } from '@/components/clubs/clubParts'
import type { RivalsBarLegend, RivalsBarRow } from '@/components/countries/RivalsBarsChart'
import type { GoalsDataStatus } from '@/components/countries/RivalGoalsTab'
import {
  compareNullable,
  FEDERATION_WORDS,
  FederationGroupName,
  matchesText,
  RIVALS_COLUMN_TITLE,
  MatchScore,
  passesMin,
  percent,
  periodOf,
  readMinMatches,
  RIVAL_ROW_CLASS,
  RIVAL_WORDS,
  RivalName,
  RivalsTableFrame,
  rowMatchesQuery,
  writeMinMatches,
  type MinMatches,
} from '@/components/countries/countryParts'
import { formatDate } from '@/lib/matches/display'
import { cardsCount, CARDS_SINCE_NOTE, NO_CARD_MATCHES_MESSAGE } from '@/lib/public/cards'
import { matchCompetitionLabel, matchCompetitionShort } from '@/lib/public/matches/editions'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { matchCards, type CardTally, type MatchCards } from '@/lib/public/matches/cards'
import { decadeOfYear } from '@/lib/public/decades'
import type { FlowCard, MatchFlow } from '@/lib/public/matches/results'
import { formatGoalMinute } from '@/lib/public/matches/summary'
import { POLISH_COLLATOR, shortDisplayName } from '@/lib/public/people'
import { formatNumber, formatYearRange, pluralPl } from '@/lib/public/format'
import { buildCountryRows, compareMatches, groupCountriesByFederation, type CountryRow } from '@/lib/public/countries/countries'
import {
  bookedPlayers,
  cardMatches,
  cardsOf,
  cardsPerMatch,
  mostCards,
  redCardOutcomes,
  redCards,
  rivalCardStats,
  type MostCards,
  type MostCardsKey,
  type MostCardsRecord,
  type OutcomeCount,
  type RivalCardStats,
} from '@/lib/public/countries/cards'

// ---------------------------------------------------------------------------
// Stan w adresie
// ---------------------------------------------------------------------------

export type CardsView = 'all' | 'federations' | 'most'
export const CARDS_VIEWS: readonly CardsView[] = ['all', 'federations', 'most']

// rivals — liczba rywali w grupie (tylko Wg konfederacji); p… — Polska, r… — rywal, t… — obie drużyny. Najwięcej
// kartek (wiersze — mecze): data i kartki meczu (m…).
type StatsKey = 'rivals' | 'matches' | 'pCards' | 'rCards' | 'pPm' | 'rPm' | 'tPm' | 'pReds' | 'rReds'
type MostKey = 'date' | 'mTotal' | 'mPoland' | 'mRival' | 'mPReds' | 'mRReds'
type SortKey = StatsKey | MostKey
type MapShow = 'pPm' | 'rPm'

const STATS_KEYS: readonly SortKey[] = ['matches', 'pCards', 'rCards', 'pPm', 'rPm', 'tPm', 'pReds', 'rReds']
const FEDERATIONS_KEYS: readonly SortKey[] = ['rivals', ...STATS_KEYS]
const MOST_KEYS: readonly SortKey[] = ['date', 'mTotal', 'mPoland', 'mRival', 'mPReds', 'mRReds']
const ALL_KEYS: readonly SortKey[] = [...FEDERATIONS_KEYS, ...MOST_KEYS]
const MAP_SHOW_KEYS: readonly MapShow[] = ['pPm', 'rPm']

export type CardsUi = {
  view: CardsView
  sort: SortKey | null
  dir: KvSortDir
  // Telefon: kolumna zmienna, gdy „Według” wskazuje kolumnę stałą — ostatnio wybrana.
  show: SortKey | null
  min: MinMatches
  as: KvPresentation
  mshow: MapShow | null
  mregion: 'europe' | 'world'
}

export const DEFAULT_CARDS_UI: CardsUi = { view: 'all', sort: null, dir: 'desc', show: null, min: 'all', as: 'table', mshow: null, mregion: 'europe' }

const asSortKey = (value: string | null): SortKey | null => ALL_KEYS.find((key) => key === value) ?? null

export function parseCardsUi(params: URLSearchParams): CardsUi {
  const rawAs = params.get('as')
  return {
    view: CARDS_VIEWS.find((key) => key === params.get('view')) ?? 'all',
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    min: readMinMatches(params.get('min')),
    as: rawAs === 'chart' ? 'chart' : rawAs === 'map' ? 'map' : 'table',
    mshow: MAP_SHOW_KEYS.find((key) => key === params.get('mshow')) ?? null,
    mregion: params.get('mregion') === 'world' ? 'world' : 'europe',
  }
}

export function writeCardsUi(params: URLSearchParams, state: CardsUi) {
  if (state.view !== 'all') params.set('view', state.view)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  writeMinMatches(params, state.min)
  if (state.show) params.set('show', state.show)
  if (state.as !== 'table') {
    params.set('as', state.as)
    if (state.as === 'map') {
      if (state.mshow) params.set('mshow', state.mshow)
      if (state.mregion !== 'europe') params.set('mregion', state.mregion)
    }
  }
}

// Klucz „Pokaż więcej” bez formy: po kliknięciu wykresu tabela pokazuje tyle wierszy, ile trzeba do otwartego rywala.
function listKeyOf(key: string): string {
  const [path, search = ''] = key.split('?')
  const params = new URLSearchParams(search)
  for (const name of ['as', 'mshow', 'mregion']) params.delete(name)
  const rest = params.toString()
  return rest ? `${path}?${rest}` : path
}

// ---------------------------------------------------------------------------
// Kolumny
// ---------------------------------------------------------------------------

// summary — nazwa w linijce nad meczami w rozwinięciu na telefonie; phone — napis w nagłówku kolumny na telefonie.
type CardColumn = KvHeadColumn & { key: SortKey; width: string; summary?: string; phone?: string }
type ColumnGroup = { label: string; columns: CardColumn[] }

const COL: Record<SortKey, CardColumn> = {
  rivals: { key: 'rivals', label: 'Rywale', title: RIVALS_COLUMN_TITLE, width: '4.25rem', filters: 'applied' },
  matches: { key: 'matches', label: 'Mecze', title: 'Mecze Polski z rywalem od 31 maja 1970 r. — od tego dnia są kartki (z dawnymi państwami, np. ZSRR w wierszu Rosji)', width: '4rem', filters: 'applied' },
  pCards: { key: 'pCards', label: 'Polska', title: 'Kartki Polaków (żółte — także drugie żółte — i bezpośrednie czerwone); w dymku żółte, czerwone i mecze bez kartki', width: '3.75rem', filters: 'applied', summary: 'Kartki Polski' },
  rCards: { key: 'rCards', label: 'Rywal', title: 'Kartki zawodników rywala (żółte — także drugie żółte — i bezpośrednie czerwone); w dymku żółte, czerwone i mecze bez kartki', width: '3.5rem', filters: 'applied', summary: 'Kartki rywala' },
  pPm: { key: 'pPm', label: 'Polska', title: 'Kartki Polski na mecz', width: '3.75rem', filters: 'applied', summary: 'Kartki Polski na mecz', phone: 'PL/mecz' },
  rPm: { key: 'rPm', label: 'Rywal', title: 'Kartki rywala na mecz', width: '3.5rem', filters: 'applied', summary: 'Kartki rywala na mecz', phone: 'Ryw./mecz' },
  tPm: { key: 'tPm', label: 'Razem', title: 'Kartki obu drużyn na mecz', width: '3.75rem', filters: 'applied', summary: 'Kartki w meczu (razem)', phone: 'Razem/m.' },
  pReds: { key: 'pReds', label: 'Polska', title: 'Czerwone kartki Polaków (druga żółta i bezpośrednia czerwona); kto i kiedy — w rozwinięciu', width: '3.75rem', filters: 'applied', summary: 'Czerwone Polski', phone: 'Czerw. PL' },
  rReds: { key: 'rReds', label: 'Rywal', title: 'Czerwone kartki rywala (druga żółta i bezpośrednia czerwona); kto i kiedy — w rozwinięciu', width: '3.5rem', filters: 'applied', summary: 'Czerwone rywala', phone: 'Czerw. ryw.' },
  date: { key: 'date', label: 'Data', title: 'Data meczu; ▼ — od najnowszego', width: '6.5rem' },
  mTotal: { key: 'mTotal', label: 'Razem', title: 'Kartki obu drużyn w meczu (żółte — także drugie żółte — i bezpośrednie czerwone); kto i kiedy — w dymku i w rozwinięciu. Przy tej samej liczbie — wyżej nowszy mecz', width: '3.75rem', phone: 'Razem' },
  mPoland: { key: 'mPoland', label: 'Polska', title: 'Kartki Polaków w meczu; przy tej samej liczbie — wyżej mecz z większą liczbą kartek razem', width: '3.75rem', phone: 'Polska' },
  mRival: { key: 'mRival', label: 'Rywal', title: 'Kartki rywala w meczu; przy tej samej liczbie — wyżej mecz z większą liczbą kartek razem', width: '3.5rem', phone: 'Rywal' },
  mPReds: { key: 'mPReds', label: 'Polska', title: 'Czerwone kartki Polaków w meczu (druga żółta i bezpośrednia czerwona)', width: '3.75rem', phone: 'Czerw. PL' },
  mRReds: { key: 'mRReds', label: 'Rywal', title: 'Czerwone kartki rywala w meczu (druga żółta i bezpośrednia czerwona)', width: '3.5rem', phone: 'Czerw. ryw.' },
}

const STATS_GROUPS: ColumnGroup[] = [
  { label: '', columns: [COL.matches] },
  { label: 'Kartki', columns: [COL.pCards, COL.rCards] },
  { label: 'Na mecz', columns: [COL.pPm, COL.rPm, COL.tPm] },
  { label: 'Czerwone', columns: [COL.pReds, COL.rReds] },
]

type Layout = 'stats' | 'federations' | 'most'
const layoutOf = (view: CardsView): Layout => (view === 'all' ? 'stats' : view)

const GROUPS: Record<Layout, ColumnGroup[]> = {
  stats: STATS_GROUPS,
  federations: [{ label: '', columns: [COL.rivals] }, ...STATS_GROUPS],
  // Najwięcej kartek — tabela meczów (renderMostTable), te grupy za datą, meczem i wynikiem.
  most: [
    { label: 'Kartki', columns: [COL.mTotal, COL.mPoland, COL.mRival] },
    { label: 'Czerwone', columns: [COL.mPReds, COL.mRReds] },
  ],
}

// Sortowanie na start i telefon: kolumna stała (obejmuje też klucze `covers`) i zmienna na start.
type LayoutSpec = { keys: readonly SortKey[]; sort: SortKey; fixed: CardColumn; covers: readonly SortKey[]; variable: SortKey; nameMin: number }
const STATS_SPEC: LayoutSpec = {
  keys: STATS_KEYS,
  sort: 'pCards',
  fixed: { ...COL.pCards, label: 'Kartki', title: 'Kartki z rywalem: Polska:rywal (żółte — także drugie żółte — i bezpośrednie czerwone)' },
  covers: ['pCards', 'rCards'],
  variable: 'pPm',
  nameMin: 16,
}
const LAYOUTS: Record<Layout, LayoutSpec> = {
  stats: STATS_SPEC,
  // Nazwy grup są krótkie — nazwa od 12 rem, żeby z kolumną Rywale tabela mieściła się przy 1280 px (jak w Bramkach).
  federations: { ...STATS_SPEC, keys: FEDERATIONS_KEYS, nameMin: 12 },
  // Wiersze — mecze: telefon ma jedną kolumnę (sortowana; przy Dacie — ostatnio wybrana albo Razem).
  most: { keys: MOST_KEYS, sort: 'mTotal', fixed: COL.mTotal, covers: [], variable: 'mTotal', nameMin: 0 },
}

const sortAllowed = (view: CardsView, key: SortKey | null): key is SortKey => key !== null && LAYOUTS[layoutOf(view)].keys.includes(key)

// Telefon: „Według” — pełne nazwy.
const SORT_LABELS: Record<SortKey, string> = {
  rivals: 'Rywale (w konfederacji)',
  matches: 'Mecze',
  pCards: 'Kartki Polski',
  rCards: 'Kartki rywala',
  pPm: 'Kartki Polski na mecz',
  rPm: 'Kartki rywala na mecz',
  tPm: 'Kartki obu drużyn na mecz',
  pReds: 'Czerwone Polski',
  rReds: 'Czerwone rywala',
  date: 'Data',
  mTotal: 'Kartki w meczu (razem)',
  mPoland: 'Kartki Polski w meczu',
  mRival: 'Kartki rywala w meczu',
  mPReds: 'Czerwone Polski w meczu',
  mRReds: 'Czerwone rywala w meczu',
}

const MOBILE_COL = '4.5rem'
// Najwięcej kartek: siatka wiersza meczu jak w Mecze → Kartki (pozycja, data, mecz, wynik) i kolumny kartek.
const MATCH_KARTKI: CardColumn[] = GROUPS.most[0].columns
const MATCH_REDS: CardColumn[] = GROUPS.most[1].columns
const MATCH_LEAD_TRACKS = [2.25, 6.5, 13, 9.5]
const MATCH_GRID = kvGridStyle(
  `2.25rem 6.5rem minmax(13rem,1fr) 9.5rem ${matchGroupWidth(MATCH_KARTKI)} ${matchGroupWidth(MATCH_REDS)}`,
  `${MOBILE_DATE_COL} minmax(0,1fr) ${MOBILE_SCORE_COL} ${MOBILE_WIDE_COL}`,
)
const MATCH_MIN_REM = Math.ceil([...MATCH_LEAD_TRACKS, matchGroupRem(MATCH_KARTKI), matchGroupRem(MATCH_REDS)].reduce((sum, width) => sum + width, 0) + 0.75 * 5 + 1.75)
const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const MATCH_DECADES = 'dekada, w której rozegrano mecz'
const rem = (width: string) => Number.parseFloat(width)
const groupWidth = (columns: readonly CardColumn[]) => `${columns.reduce((sum, column) => sum + rem(column.width), 0)}rem`

const VIEW_OPTIONS: ReadonlyArray<{ key: CardsView; label: string; title?: string }> = [
  { key: 'all', label: 'Wszyscy' },
  {
    key: 'federations',
    label: 'Wg konfederacji',
    title: 'Rywale według konfederacji z dnia meczu — po rozwinięciu rywale z tej konfederacji. Rywal, który zmienił konfederację, jest w obu grupach, każda ze swoimi meczami',
  },
  { key: 'most', label: 'Najwięcej kartek', title: 'Mecze z rywalami od największej liczby kartek (obu drużyn razem); sortowanie także po kartkach Polski, rywala i czerwonych' },
]
const VIEW_LABELS: Record<CardsView, string> = { all: 'Wszyscy', federations: 'Wg konfederacji', most: 'Najwięcej kartek' }

const MAP_SHOW_OPTIONS: ReadonlyArray<{ key: MapShow; label: string; title: string }> = [
  { key: 'pPm', label: 'Polska na mecz', title: 'Kartki Polaków na mecz z rywalem. Przy rywalu z jednym–dwoma meczami kolor skrajny — podstawa w dymku' },
  { key: 'rPm', label: 'Rywal na mecz', title: 'Kartki rywala na mecz z Polską. Przy rywalu z jednym–dwoma meczami kolor skrajny — podstawa w dymku' },
]
const CHART_TITLE = '„Kartki na mecz” — Polska i rywal, 20 rywali z największą liczbą meczów (ta sama lista co tabela)'
const MAP_TITLE = 'kartki na mecz z rywalami na mapie świata (Europa albo cały świat); Polski albo rywala wybierasz w pasku „Na mapie”'
const CHART_SIZE = 20
// Kolory Polski i rywala jak na wykresach Mecze → Kartki (CardsCharts: CARDS_POLAND_COLOR, CARDS_RIVAL_COLOR).
const CHART_LEGEND: readonly RivalsBarLegend[] = [
  { key: 'P', label: 'Polska na mecz', color: 'var(--kv-chart-mark)' },
  { key: 'R', label: 'Rywal na mecz', color: 'var(--kv-chart-draw)' },
]

const RivalsBarsChart = dynamic(() => import('@/components/countries/RivalsBarsChart'), {
  ssr: false,
  loading: () => <FormLoading text="Wczytywanie wykresu…" />,
})

// ---------------------------------------------------------------------------
// Wiersze i wartości
// ---------------------------------------------------------------------------

type Flows = ReadonlyMap<number, MatchFlow> | null
type CardRow = CountryRow & { cards: RivalCardStats; most: MostCards }
// Wartości wiersza (rywal albo grupa konfederacji); rivals — liczba rywali grupy (wiersz rywala — null).
type Cells = { cards: RivalCardStats; most: MostCards | null; rivals: number | null }

const CARD_WORDS = ['kartka', 'kartki', 'kartek'] as const
const CARD_KIND_WORDS: Record<FlowCard['kind'], string> = { yellow: 'żółta', second: 'druga żółta', red: 'czerwona' }
const pm = (value: number | null) => formatPointsPerMatch(value)
const cardsText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...CARD_WORDS)}`
const inMatches = (count: number) => `${formatNumber(count)} ${count === 1 ? 'meczu' : 'meczach'}`
const ofMatches = (value: number, total: number) => `${formatNumber(value)} z ${formatNumber(total)} ${pluralPl(total, 'meczu', 'meczów', 'meczów')}`
const shareText = (value: number, total: number) => (total > 0 ? ` (${percent(value / total)})` : '')
const outcomeText = (outcome: OutcomeCount) => `${outcome.W}-${outcome.D}-${outcome.L}`
const Subtle = ({ children }: { children: ReactNode }) => <span className="text-[var(--kv-text-subtle)]">{children}</span>

function tallyText(tally: CardTally): string {
  return `${formatNumber(tally.yellows)} ${pluralPl(tally.yellows, 'żółta', 'żółte', 'żółtych')}, ${formatNumber(tally.reds)} ${pluralPl(tally.reds, 'czerwona', 'czerwone', 'czerwonych')}`
}

function valueOf(cells: Cells, key: SortKey): number | null {
  const { cards } = cells
  switch (key) {
    case 'rivals': return cells.rivals ?? 1
    case 'matches': return cards.matches
    case 'pCards': return cards.poland.cards
    case 'rCards': return cards.rival.cards
    case 'pPm': return cardsPerMatch(cards.poland.cards, cards)
    case 'rPm': return cardsPerMatch(cards.rival.cards, cards)
    case 'tPm': return cardsPerMatch(cards.poland.cards + cards.rival.cards, cards)
    case 'pReds': return cards.poland.reds
    case 'rReds': return cards.rival.reds
    default: return null
  }
}

// Najwięcej kartek: wiersz meczu.
type MatchEntry = { match: PublicMatch; flow: MatchFlow; cards: MatchCards; number: number | null }

function entryValue(entry: MatchEntry, key: SortKey): number {
  const { cards } = entry
  switch (key) {
    case 'mPoland': return cards.poland.cards
    case 'mRival': return cards.rival.cards
    case 'mPReds': return cards.poland.reds
    case 'mRReds': return cards.rival.reds
    case 'date': return dateValue(entry.match)
    default: return cards.total
  }
}

// Przy tej samej liczbie — więcej kartek razem, potem nowszy mecz.
function compareEntries(key: SortKey, dir: KvSortDir) {
  const factor = dir === 'desc' ? 1 : -1
  return (a: MatchEntry, b: MatchEntry) =>
    factor * (entryValue(b, key) - entryValue(a, key))
    || (key === 'date' ? 0 : b.cards.total - a.cards.total)
    || dateValue(b.match) - dateValue(a.match)
}

// Przy równej wartości — więcej meczów, potem nazwa.
function compareRows(key: SortKey, dir: KvSortDir) {
  return (a: { cells: Cells; name: string }, b: { cells: Cells; name: string }) =>
    compareNullable(valueOf(a.cells, key), valueOf(b.cells, key), dir)
    || b.cells.cards.matches - a.cells.cards.matches
    || POLISH_COLLATOR.compare(a.name, b.name)
}

// Mecz w dymku: „10.09.2023 · Albania – Polska 2:0 · el. ME”.
function matchLine(match: PublicMatch): string {
  return `${formatDate(match.date)} · ${match.homeTeamName} – ${match.awayTeamName} ${match.finalScore ?? ''} · ${matchCompetitionLabel(match)}`
}

const MOST_HEADS: Record<MostCardsKey, string> = { total: 'Najwięcej kartek w meczu (obu drużyn)', poland: 'Najwięcej kartek Polski w meczu', rival: 'Najwięcej kartek rywala w meczu' }

function mostTooltip(key: MostCardsKey, record: MostCardsRecord, flows: Flows): string {
  const count = record.matches.length
  const ties = count > 1 ? ` — ${count} ${pluralPl(count, 'mecz', 'mecze', 'meczów')} z tą liczbą kartek` : ''
  const lines = record.matches.slice(0, 8).map((match) => {
    const cards = cardsOf(match, flows)
    return `${matchLine(match)} — kartki ${cards.poland.cards}:${cards.rival.cards}`
  })
  if (count > 8) lines.push(`i ${count - 8} ${pluralPl(count - 8, 'inny mecz', 'inne mecze', 'innych meczów')}`)
  return `${MOST_HEADS[key]}: ${record.value}${ties}\n${lines.join('\n')}`
}

function cellText(cells: Cells, key: SortKey): ReactNode {
  const { cards } = cells
  const count = (value: number) => (value > 0 ? formatNumber(value) : <Subtle>0</Subtle>)
  switch (key) {
    case 'rivals': return cells.rivals === null ? '' : formatNumber(cells.rivals)
    case 'matches': return formatNumber(cards.matches)
    case 'pCards': return count(cards.poland.cards)
    case 'rCards': return count(cards.rival.cards)
    case 'pPm': return pm(cardsPerMatch(cards.poland.cards, cards))
    case 'rPm': return pm(cardsPerMatch(cards.rival.cards, cards))
    case 'tPm': return pm(cardsPerMatch(cards.poland.cards + cards.rival.cards, cards))
    case 'pReds': return count(cards.poland.reds)
    case 'rReds': return count(cards.rival.reds)
    default: return null
  }
}

// Telefon: kolumna stała Kartki w jednej komórce — „34:12”.
function phoneText(cells: Cells, key: SortKey, fixed: boolean): ReactNode {
  if (fixed && key === 'pCards') return `${cells.cards.poland.cards}:${cells.cards.rival.cards}`
  return cellText(cells, key)
}

function cellTooltip(cells: Cells, key: SortKey): string | undefined {
  const { cards } = cells
  switch (key) {
    case 'pCards': return `Kartki Polaków: ${tallyText(cards.poland)} (druga żółta liczy się do żółtych i do czerwonych)\nBez kartki Polski: ${ofMatches(cards.polandClean, cards.matches)}${shareText(cards.polandClean, cards.matches)}`
    case 'rCards': return `Kartki rywala: ${tallyText(cards.rival)} (druga żółta liczy się do żółtych i do czerwonych)\nBez kartki rywala: ${ofMatches(cards.rivalClean, cards.matches)}${shareText(cards.rivalClean, cards.matches)}`
    case 'pPm': return `${cardsText(cards.poland.cards)} Polaków w ${inMatches(cards.matches)}`
    case 'rPm': return `${cardsText(cards.rival.cards)} rywala w ${inMatches(cards.matches)}`
    case 'tPm': return `${cardsText(cards.poland.cards + cards.rival.cards)} obu drużyn w ${inMatches(cards.matches)} (${cards.poland.cards}:${cards.rival.cards})`
    case 'pReds': return cards.poland.reds > 0 ? `Czerwone kartki Polaków: ${cards.poland.reds} w ${inMatches(cards.polandRedMatches)}` : undefined
    case 'rReds': return cards.rival.reds > 0 ? `Czerwone kartki rywala: ${cards.rival.reds} w ${inMatches(cards.rivalRedMatches)}` : undefined
    default: return undefined
  }
}

// Rozwinięcie: na górze mecze z największą wartością sortowanej kolumny (Mecze — od najnowszego).
function matchValueOf(key: SortKey, flows: Flows): ((match: PublicMatch) => number) | null {
  const of = (match: PublicMatch) => cardsOf(match, flows)
  switch (key) {
    case 'pCards':
    case 'pPm': return (match) => of(match).poland.cards
    case 'rCards':
    case 'rPm': return (match) => of(match).rival.cards
    case 'tPm': return (match) => of(match).total
    case 'pReds': return (match) => of(match).poland.reds
    case 'rReds': return (match) => of(match).rival.reds
    default: return null
  }
}

// ---------------------------------------------------------------------------
// Kartki w rozwinięciu
// ---------------------------------------------------------------------------

function cardTip(card: FlowCard): string {
  const minute = card.minute !== null ? `${formatGoalMinute(card)} ` : ''
  return `${minute}${card.player ? shortDisplayName(card.player) : 'zawodnik nieznany'} — ${CARD_KIND_WORDS[card.kind]}`
}

// Dymek kartek meczu: „Kartki Polska 5 : 1 Szwecja”, potem ukarani po kolei — każda kartka w osobnej linijce (dymek
// danych nie łamie wierszy; 13 kartek w jednej linijce wychodziło poza ekran). `only` — jedna drużyna / czerwone.
function matchCardsTip(flow: MatchFlow, rivalName: string, only?: { polish?: boolean; reds?: boolean }): string {
  const list = only?.reds ? redCards(flow) : flow.cards
  const poland = list.filter((card) => card.polish)
  const rival = list.filter((card) => !card.polish)
  const what = only?.reds ? 'Czerwone kartki' : 'Kartki'
  const side = (label: string, cards: FlowCard[]) => (cards.length ? [`${label}:`, ...cards.map((card) => `   ${cardTip(card)}`)] : [])
  return [
    `${what} Polska ${poland.length} : ${rival.length} ${rivalName}`,
    ...(only?.polish !== false ? side('Polska', poland) : []),
    ...(only?.polish !== true ? side(rivalName, rival) : []),
  ].join('\n')
}

// Rywal meczu (nazwa z dnia meczu).
function rivalNameOf(match: PublicMatch): string {
  return match.opponentCountryName ?? (match.polandSide === 1 ? match.awayTeamName : match.homeTeamName)
}

// Kartki meczu przy wyniku: „▮ 3:2” (Polska:rywal), czerwone osobno „▮ 1:0” (komputer); w dymku ukarani po kolei.
function MatchCardsCell({ flow, rivalName }: { flow: MatchFlow | null; rivalName: string }) {
  if (!flow) return null
  const tally = { poland: flow.cards.filter((card) => card.polish), rival: flow.cards.filter((card) => !card.polish) }
  const reds = (list: FlowCard[]) => list.filter((card) => card.kind !== 'yellow').length
  const tip = matchCardsTip(flow, rivalName)
  const polandReds = reds(tally.poland)
  const rivalReds = reds(tally.rival)
  return (
    <span className="inline-flex items-center gap-1.5" data-tooltip={tip}>
      <span className="inline-flex items-center gap-0.5">
        <YellowCardIcon className="h-4 w-4 shrink-0" />
        {tally.poland.length}:{tally.rival.length}
      </span>
      {polandReds + rivalReds > 0 ? (
        <span className="inline-flex items-center gap-0.5 max-md:hidden">
          <RedCardIcon className="h-4 w-4 shrink-0" />
          {polandReds}:{rivalReds}
        </span>
      ) : null}
    </span>
  )
}

// Pod meczem z czerwoną kartką: kto, kiedy i jaka (druga żółta albo bezpośrednia czerwona).
function RedCardsLine({ flow, rivalName }: { flow: MatchFlow | null; rivalName: string }) {
  const reds = flow ? redCards(flow) : []
  if (reds.length === 0) return null
  const sides: Array<[string, FlowCard[]]> = [
    ['Polska', reds.filter((card) => card.polish)],
    [rivalName, reds.filter((card) => !card.polish)],
  ]
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] py-1.5 pl-6 pr-4 text-[13px] max-md:px-2">
      {sides.map(([label, list]) => (list.length > 0 ? (
        <span key={label} className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-[var(--kv-text-muted)]">{label}:</span>
          {list.map((card, index) => {
            const Icon = card.kind === 'second' ? SecondYellowCardIcon : RedCardIcon
            return (
              <span key={index} className="inline-flex items-center gap-1">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="text-[var(--kv-text)]">{card.player ? shortDisplayName(card.player) : 'zawodnik nieznany'}</span>
                {card.minute !== null ? <span className="tabular-nums text-[var(--kv-text-subtle)]">{formatGoalMinute(card)}</span> : null}
                <span className="text-[var(--kv-text-subtle)]">({card.kind === 'second' ? 'druga żółta' : 'czerwona'})</span>
              </span>
            )
          })}
        </span>
      ) : null))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Moduł zakładki
// ---------------------------------------------------------------------------

type CardsTabStats = [KvStatsItem, KvStatsItem, KvStatsItem]

type CardsTabProps = {
  active: boolean
  // Mecze z rywalami w zakresie filtrów karty (isCountryStatsMatch), chronologicznie dowolnie.
  matches: readonly PublicMatch[]
  // Przebiegi meczów (kartki) — zbiór „podsumowanie meczu”, pobierany po otwarciu zakładki.
  flows: ReadonlyMap<number, MatchFlow> | null
  flowsStatus: GoalsDataStatus
  flowsError: string | null
  // Szukaj (znormalizowane): rywal, także dawne państwo.
  query: string
  filtered: boolean
  state: CardsUi
  onChange: (patch: Partial<CardsUi>, push?: boolean) => void
  resetKey: string
  // Komunikat zamiast treści, póki karta wczytuje katalog meczów (pasek „Pokaż” stoi od razu).
  loading: ReactNode | null
  // Numery meczów reprezentacji (cały katalog, `buildMatchNumbers`) — Najwięcej kartek; null — bez numerów.
  numbers: ReadonlyMap<number, number> | null
}

export function useRivalCardsTab({
  active,
  matches,
  flows,
  flowsStatus,
  flowsError,
  query,
  filtered,
  state,
  onChange,
  resetKey,
  loading,
  numbers,
}: CardsTabProps): { stats: CardsTabStats; label: string; isDefault: boolean; content: ReactNode; decadesReason: string | undefined; decadesMeaning: string | undefined } {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [openRow, setOpenRow] = useState<string | null>(null)
  const listKey = listKeyOf(resetKey)
  const [page, setPage] = useState({ key: listKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === listKey ? page.count : KV_PAGE_SIZE

  const view = state.view
  const layout = layoutOf(view)
  const spec = LAYOUTS[layout]
  const min = state.min
  const presentation: KvPresentation = view === 'all' && (state.as === 'chart' || state.as === 'map') ? state.as : 'table'
  const chartOn = presentation === 'chart'
  const mapOn = presentation === 'map'
  const flowsReady = flows !== null

  // Kolory dekad — tylko Najwięcej kartek (wiersze — mecze z datą).
  const decadesSetting = useKvDecades()
  const decadesReason = kvDecadesReason(presentation)
    ?? (view === 'most' ? undefined : kvDecadesRowsReason(view === 'federations' ? 'konfederacje i rywale' : 'rywale'))
  const decadesOn = decadesSetting && !decadesReason

  // --- Sortowanie ---

  const requestedSort = sortAllowed(view, state.sort) ? state.sort : null
  const sortKey: SortKey = requestedSort ?? spec.sort
  const sortDir: KvSortDir = requestedSort ? state.dir : 'desc'
  const variableKey: SortKey = view === 'most'
    ? (sortKey !== 'date' ? sortKey : state.show && sortAllowed(view, state.show) && state.show !== 'date' ? state.show : spec.variable)
    : !spec.covers.includes(sortKey)
      ? sortKey
      : state.show && sortAllowed(view, state.show) && !spec.covers.includes(state.show) ? state.show : spec.variable

  function change(patch: Partial<CardsUi>, push = false) {
    onChange(patch, push)
  }

  // Dwa stany: nowa kolumna — od największej wartości, kolejne kliknięcie — odwrócenie. Stan na start nie trafia do URL.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? 'desc' : sortDir === 'desc' ? 'asc' : 'desc'
    // Telefon: kolumna zostaje przy sortowaniu po kolumnie bez miejsca (kolumna stała, w Najwięcej kartek — Data).
    const keeps = view === 'most' ? key === 'date' : spec.covers.includes(key)
    const show = keeps && variableKey !== spec.variable ? variableKey : null
    if (key === spec.sort && nextDir === 'desc') change({ sort: null, dir: 'desc', show })
    else change({ sort: key, dir: nextDir, show })
  }

  // --- Wiersze (mecze od 1970 r. z przebiegiem) ---

  const cardList = useMemo(() => (active ? cardMatches(matches, flows) : []), [active, matches, flows])
  const anyCardMatch = useMemo(() => matches.some((match) => cardsCount(match.date)), [matches])

  const rows = useMemo(() => {
    if (!active || view === 'federations') return []
    return buildCountryRows(cardList)
      .filter((row) => rowMatchesQuery(row, query) && passesMin(row.stats.matches, min))
      .map((row) => {
        const cardRow: CardRow = { ...row, cards: rivalCardStats(row.matches, flows), most: mostCards(row.matches, flows) }
        return { row: cardRow, name: row.name, cells: { ...cardRow, rivals: null } as Cells }
      })
      // Najwięcej kartek: rywale tylko jako źródło meczów (kolejność — mecze, `matchEntries`).
      .sort(view === 'most' ? compareRows('matches', 'desc') : compareRows(sortKey, sortDir))
  }, [active, view, cardList, flows, query, min, sortKey, sortDir])

  // Najwięcej kartek: mecze rywali z listy (szukaj, „>1” / „>5”) w kolejności sortowania.
  const matchEntries = useMemo<MatchEntry[]>(() => {
    if (view !== 'most' || !flows) return []
    const list: MatchEntry[] = []
    for (const item of rows) {
      for (const match of item.row.matches) {
        const flow = flows.get(match.idx)
        if (flow) list.push({ match, flow, cards: matchCards(flow), number: numbers?.get(match.idx) ?? null })
      }
    }
    return list.sort(compareEntries(sortKey, sortDir))
  }, [view, rows, flows, numbers, sortKey, sortDir])

  const groups = useMemo(() => {
    if (!active || view !== 'federations') return []
    return groupCountriesByFederation(cardList)
      .map((group) => {
        const groupRows = group.rows
          .filter((row) => rowMatchesQuery(row, query) && passesMin(row.stats.matches, min))
          .map((row) => {
            const cardRow: CardRow = { ...row, cards: rivalCardStats(row.matches, flows), most: mostCards(row.matches, flows) }
            return { row: cardRow, name: row.name, cells: { ...cardRow, rivals: null } as Cells }
          })
          .sort(compareRows(sortKey, sortDir))
        const list = groupRows.flatMap((item) => item.row.matches).sort(compareMatches)
        return {
          key: group.key,
          label: group.label,
          region: group.region,
          name: group.label,
          rows: groupRows,
          matches: list,
          first: list[0],
          last: list[list.length - 1],
          cells: { cards: rivalCardStats(list, flows), most: null, rivals: groupRows.length } as Cells,
        }
      })
      .filter((group) => group.rows.length > 0)
      .sort(compareRows(sortKey, sortDir))
  }, [active, view, cardList, flows, query, min, sortKey, sortDir])

  // Mecze na liście (ramka): rywale z listy; Wg konfederacji — z grup. Chronologicznie (rekordy: ex aequo od najnowszego).
  const listMatches = useMemo(() => {
    const list = view === 'federations' ? groups.flatMap((group) => group.matches) : rows.flatMap((item) => item.row.matches)
    return list.sort(compareMatches)
  }, [view, groups, rows])

  // --- Ramka ---

  const totals = useMemo(() => rivalCardStats(listMatches, flows), [listMatches, flows])
  const listMost = useMemo(() => (view === 'most' ? mostCards(listMatches, flows) : null), [view, listMatches, flows])
  const outcomes = useMemo(() => (view !== 'most' && flowsReady ? redCardOutcomes(listMatches, flows) : null), [view, flowsReady, listMatches, flows])

  function mostStat(key: MostCardsKey, label: string): KvStatsItem {
    const record = listMost?.[key] ?? null
    return {
      value: record ? formatNumber(record.value) : '–',
      label,
      title: record ? mostTooltip(key, record, flows) : `${MOST_HEADS[key]} z rywalami z listy`,
      filters: 'applied',
    }
  }

  function sideStat(tally: CardTally, clean: number, label: string, who: string): KvStatsItem {
    return {
      value: flowsReady ? formatNumber(tally.cards) : '–',
      label,
      title: flowsReady
        ? `Kartki ${who} w meczach z rywalami z listy: ${pm(cardsPerMatch(tally.cards, totals))} na mecz (${matchesText(totals.matches)}); ${tallyText(tally)}.\nBez kartki ${who}: ${ofMatches(clean, totals.matches)}${shareText(clean, totals.matches)}.\n${CARDS_SINCE_NOTE}`
        : `Kartki ${who} — ${CARDS_SINCE_NOTE}`,
      filters: 'applied',
    }
  }

  const stats: CardsTabStats = view === 'most'
    ? [mostStat('total', 'Najwięcej w meczu'), mostStat('poland', 'Najwięcej Polski'), mostStat('rival', 'Najwięcej rywala')]
    : [
        sideStat(totals.poland, totals.polandClean, 'Kartki Polski', 'Polski'),
        sideStat(totals.rival, totals.rivalClean, 'Kartki rywali', 'rywali'),
        {
          value: flowsReady ? `${totals.poland.reds}:${totals.rival.reds}` : '–',
          label: 'Czerwone',
          title: outcomes
            ? `Czerwone kartki (druga żółta i bezpośrednia czerwona): Polska ${totals.poland.reds}, rywale ${totals.rival.reds}.\nBilans Polski (zwycięstwa-remisy-porażki), gdy czerwoną dostał Polak: ${outcomeText(outcomes.poland)} (${matchesText(totals.polandRedMatches)}); gdy rywal: ${outcomeText(outcomes.rival)} (${matchesText(totals.rivalRedMatches)}).`
            : 'Czerwone kartki: Polska:rywale',
          filters: 'applied',
        },
      ]

  // --- Wykres i mapa (Wszyscy) ---

  const chartRows = useMemo<RivalsBarRow[]>(() => {
    if (!chartOn) return []
    return [...rows]
      .sort((a, b) => b.cells.cards.matches - a.cells.cards.matches || POLISH_COLLATOR.compare(a.name, b.name))
      .slice(0, CHART_SIZE)
      .map(({ row }) => {
        const { cards } = row
        const polandPm = cardsPerMatch(cards.poland.cards, cards) ?? 0
        const rivalPm = cardsPerMatch(cards.rival.cards, cards) ?? 0
        return {
          id: row.key,
          name: row.name,
          short: row.name.length > 13 && row.fifa ? row.fifa : row.name,
          segments: [polandPm, rivalPm],
          value: `${pm(polandPm)} : ${pm(rivalPm)}`,
          lines: [
            `${matchesText(cards.matches)} (${formatYearRange(row.stats.fromYear, row.stats.toYear)})${row.predecessors.length ? ` · w tym ${row.predecessors.join(', ')}` : ''}`,
            `Kartki ${cards.poland.cards}:${cards.rival.cards} — na mecz Polska ${pm(polandPm)}, rywal ${pm(rivalPm)}`,
            `Czerwone ${cards.poland.reds}:${cards.rival.reds} · bez kartki Polski ${cards.polandClean}${shareText(cards.polandClean, cards.matches)}`,
          ],
        }
      })
  }, [chartOn, rows])

  const mapShow: MapShow = state.mshow ?? (sortKey === 'rPm' ? 'rPm' : 'pPm')
  const mapMetric: WorldMapMetric = { label: mapShow === 'pPm' ? 'Kartki Polski na mecz' : 'Kartki rywala na mecz', format: (value) => pm(value), integer: false, zeroCounts: true }
  const mapRegions = useMemo<WorldMapRegion[]>(() => {
    if (!mapOn) return []
    return rows.map(({ row }) => {
      const { cards, most } = row
      const side = mapShow === 'pPm' ? cards.poland : cards.rival
      const total = most.total
      return {
        key: row.key,
        name: row.name,
        fifa: row.fifa,
        value: cardsPerMatch(side.cards, cards),
        basis: `${cardsText(side.cards)} w ${inMatches(cards.matches)}`,
        summary: `${matchesText(cards.matches)} · ${formatYearRange(row.stats.fromYear, row.stats.toYear)}`,
        names: [],
        note: row.predecessors.length > 0 ? `W tym mecze z: ${row.predecessors.join(', ')}` : undefined,
        tiles: [
          ['Mecze', formatNumber(cards.matches), CARDS_SINCE_NOTE],
          ['Kartki', `${cards.poland.cards}:${cards.rival.cards}`, 'Polska : rywal'],
          ['Na mecz', `${pm(cardsPerMatch(cards.poland.cards, cards))} : ${pm(cardsPerMatch(cards.rival.cards, cards))}`, 'Polska : rywal na mecz'],
          ['Czerwone', `${cards.poland.reds}:${cards.rival.reds}`, 'Polska : rywal'],
          ['Bez kartki Polski', `${formatNumber(cards.polandClean)}${shareText(cards.polandClean, cards.matches)}`, 'Mecze bez kartki Polaka'],
          ['Najwięcej w meczu', total ? formatNumber(total.value) : '–', total ? mostTooltip('total', total, flows) : null],
        ],
        rows: [...row.matches].reverse().map((match) => {
          const matchCardsNow = cardsOf(match, flows)
          return {
            key: match.id,
            name: `${match.homeTeamName} – ${match.awayTeamName}`,
            href: `/matches/${match.id}`,
            sub: [formatDate(match.date), matchCompetitionShort(match)].filter(Boolean).join(' · '),
            values: [match.finalScore ?? '–', `${matchCardsNow.poland.cards}:${matchCardsNow.rival.cards}`] as const,
          }
        }),
      }
    })
  }, [mapOn, rows, mapShow, flows])

  // „Na mapie”: miara ustawia też sortowanie tabeli (po powrocie do tabeli lista ułożona według niej).
  function selectMapShow(key: MapShow) {
    change({ mshow: key, sort: key, dir: 'desc', show: null })
  }

  // Kliknięcie na wykresie → tabela z rozwiniętym wierszem, przewiniętym na środek. Wstecz — wykres.
  function selectChartRival(id: string) {
    const index = rows.findIndex((item) => item.row.key === id)
    if (index < 0) return
    change({ as: 'table' }, true)
    if (index >= visibleCount) setPage({ key: listKey, count: Math.ceil((index + 1) / KV_PAGE_SIZE) * KV_PAGE_SIZE })
    setOpenRow(`c:${id}`)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-cards-row="${id}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const scope = filtered ? 'wg filtrów' : 'wszystkie mecze'
  const emptyText = anyCardMatch ? 'Brak rywali pasujących do filtrów.' : NO_CARD_MATCHES_MESSAGE
  const headSort = (key: string) => changeSort(key as SortKey)
  const columnGroups = GROUPS[layout]
  const allColumns = columnGroups.flatMap((group) => group.columns)
  const mobileColumns: CardColumn[] = [{ ...spec.fixed, width: MOBILE_COL }, { ...COL[variableKey], label: COL[variableKey].phone ?? COL[variableKey].label, width: MOBILE_COL }]

  const toggle = (key: string) => setOpenRow((current) => (current === key ? null : key))
  function toggleGroup(key: string) {
    setOpenGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }
  const expandableRowProps = (key: string) =>
    ({ role: 'button', tabIndex: 0, 'aria-expanded': openRow === key, onClick: () => toggle(key), onKeyDown: keyboardToggle(() => toggle(key)) }) as const

  function mobileSort() {
    const options: KvMobileSortOption<SortKey>[] = spec.keys.map((key) => ({ key, label: SORT_LABELS[key] }))
    return (
      <KvMobileSort
        options={options}
        active={sortKey}
        dir={sortDir}
        onSelect={(key) => {
          if (key !== sortKey) changeSort(key)
        }}
        onToggleDir={() => changeSort(sortKey)}
      />
    )
  }

  function valueCells(cells: Cells) {
    const cell = (column: CardColumn, width: string, size: string, content: ReactNode) => (
      <span
        className={`shrink-0 whitespace-nowrap text-center ${size} tabular-nums ${column.key === sortKey ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
        style={{ width }}
        data-tooltip={cellTooltip(cells, column.key)}
      >
        {content}
      </span>
    )
    return (
      <>
        {columnGroups.map((group, groupIndex) => (
          <div key={groupIndex} className="flex max-md:hidden">
            {group.columns.map((column, index) => (
              <Fragment key={column.key}>
                {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
                {cell(column, column.width, 'text-[17px]', cellText(cells, column.key))}
              </Fragment>
            ))}
          </div>
        ))}
        <div className="flex md:hidden">
          {mobileColumns.map((column, index) => (
            <Fragment key={index}>
              {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
              {cell(column, MOBILE_COL, 'text-[16px]', phoneText(cells, column.key, index === 0))}
            </Fragment>
          ))}
        </div>
      </>
    )
  }

  // Telefon: nad meczami okres i liczby z kolumn, które się nie mieszczą (Rywale — tylko w wierszu grupy, tu pomijane).
  function hiddenSummary(row: CardRow): Array<[string, ReactNode]> {
    const shown = new Set<SortKey>([...spec.covers, variableKey, 'rivals'])
    const cells: Cells = { ...row, rivals: null }
    return [
      ['Okres', formatYearRange(row.stats.fromYear, row.stats.toYear)],
      ...allColumns
        .filter((column) => !shown.has(column.key))
        .map((column): [string, ReactNode] => [column.summary ?? column.label, phoneText(cells, column.key, false)]),
    ]
  }

  // Na górze rozwinięcia: kartki obu drużyn i najczęściej ukarani (więcej niż jedna kartka z tym rywalem).
  function cardsLine(row: CardRow): ReactNode {
    const side = (name: string, tally: CardTally, polish: boolean) => {
      const often = bookedPlayers(row.matches, flows, polish).filter((entry) => entry.cards > 1).slice(0, 3)
      const head = `${name} ${cardsText(tally.cards)}${tally.cards ? ` — ${tallyText(tally)}` : ''}`
      return often.length > 0 ? `${head} · najczęściej: ${often.map((entry) => `${shortDisplayName(entry.player)} ${entry.cards}`).join(', ')}` : head
    }
    const lines = [side('Polska', row.cards.poland, true), side(row.name, row.cards.rival, false)]
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] text-[var(--kv-text-muted)] md:px-4">
        {lines.map((line, index) => (
          <Fragment key={index}>
            {index > 0 ? <KvDivider className="h-4 self-center" /> : null}
            <span data-tooltip-info="Kartki zawodników; druga żółta liczy się do żółtych i do czerwonych; najczęściej — zawodnicy z więcej niż jedną kartką w meczach z tym rywalem">{line}</span>
          </Fragment>
        ))}
      </div>
    )
  }

  function renderExpansion(row: CardRow) {
    const footer = <KvExpansionLink href={`/countries/${row.key}`}>Strona rywala</KvExpansionLink>
    const summary = <PhoneSummary items={hiddenSummary(row)} />
    const items = kvOrderExpansion([...row.matches].reverse(), matchValueOf(sortKey, flows))
    return (
      <KvExpansion
        key={`${view}:${sortKey}`}
        items={items}
        itemKey={(match) => match.id}
        renderItem={(match) => {
          const flow = flows?.get(match.idx) ?? null
          const rivalName = rivalNameOf(match)
          return (
            <>
              <KvMatchLine match={match} score={<MatchScore match={match} />} cell={<MatchCardsCell flow={flow} rivalName={rivalName} />} />
              <RedCardsLine flow={flow} rivalName={rivalName} />
            </>
          )
        }}
        top={cardsLine(row)}
        summary={summary}
        footer={footer}
      />
    )
  }

  function renderTable() {
    const grouped = view === 'federations'
    if (grouped ? groups.length === 0 : rows.length === 0) return <KvPanelMessage>{emptyText}</KvPanelMessage>
    const nameMin = spec.nameMin
    const desktop = `2.25rem minmax(${nameMin}rem,1fr) ${columnGroups.map((group) => groupWidth(group.columns)).join(' ')}`
    const gridStyle: CSSProperties = kvGridStyle(desktop, `2rem minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_COL} + 1px)`)
    const minRem = Math.ceil(2.25 + nameMin + allColumns.reduce((sum, column) => sum + rem(column.width), 0) + 0.75 * (columnGroups.length + 1) + 2)
    const header = (
      <>
        <span />
        {grouped ? (
          <KvHeadCount count={groups.filter((group) => group.key !== 'none').length} words={FEDERATION_WORDS}>
            {groups.some((group) => group.key === 'none') ? ' + bez konfederacji' : null}
          </KvHeadCount>
        ) : <KvHeadCount count={rows.length} words={RIVAL_WORDS} />}
        {columnGroups.map((group, index) => (
          <KvHeadGroup key={index} label={group.label} columns={group.columns} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ))}
        <KvHeadGroup columns={mobileColumns} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
      </>
    )
    const rivalRow = (item: { row: CardRow; cells: Cells }, index: number, keyPrefix: string, nested = false) => {
      const { row } = item
      const key = `${keyPrefix}:${row.key}`
      const open = openRow === key
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} data-cards-row={nested ? undefined : row.key} className={`${RIVAL_ROW_CLASS} ${nested ? 'md:pl-8' : ''}`} style={gridStyle}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{nested ? '' : index + 1}</span>
            <RivalName row={row} open={open} period={periodOf(row, scope)} />
            {valueCells(item.cells)}
          </div>
          {open ? renderExpansion(row) : null}
        </Fragment>
      )
    }
    const onMore = () => setPage({ key: listKey, count: visibleCount + KV_PAGE_SIZE })
    if (grouped) {
      const body = groups.map((group, index) => {
        const isOpen = openGroups.has(group.key)
        return (
          <Fragment key={group.key}>
            <div
              role="button"
              tabIndex={0}
              aria-expanded={isOpen}
              onClick={() => toggleGroup(group.key)}
              onKeyDown={keyboardToggle(() => toggleGroup(group.key))}
              className={`${RIVAL_ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
              style={gridStyle}
            >
              <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
              <FederationGroupName group={group} open={isOpen} scope={scope} />
              {valueCells(group.cells)}
            </div>
            {isOpen ? group.rows.map((item, rowIndex) => rivalRow(item, rowIndex, `fg:${group.key}`, true)) : null}
          </Fragment>
        )
      })
      return (
        <>
          {mobileSort()}
          <RivalsTableFrame gridStyle={gridStyle} minRem={minRem} header={header} rows={body} remaining={0} onMore={onMore} />
        </>
      )
    }
    const visible = rows.slice(0, visibleCount)
    return (
      <>
        {mobileSort()}
        <RivalsTableFrame
          gridStyle={gridStyle}
          minRem={minRem}
          header={header}
          rows={visible.map((item, index) => rivalRow(item, index, 'c'))}
          remaining={rows.length - visible.length}
          onMore={onMore}
        />
      </>
    )
  }

  // Najwięcej kartek: tabela meczów (jak Mecze → Kartki → Wszystkie), rozwinięcie — kartki po kolei i sędzia.
  function renderMostTable() {
    if (matchEntries.length === 0) return <KvPanelMessage>{anyCardMatch ? 'Brak meczów pasujących do filtrów.' : NO_CARD_MATCHES_MESSAGE}</KvPanelMessage>
    const visible = matchEntries.slice(0, visibleCount)
    const phoneColumn: CardColumn = { ...COL[variableKey], label: COL[variableKey].phone ?? COL[variableKey].label, width: MOBILE_WIDE_COL }
    const header = (
      <>
        <span className="max-md:hidden" />
        <KvHeadGroup columns={[COL.date]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />
        <span className="@container min-w-0 self-end pb-0.5" data-tooltip-info={CARDS_SINCE_NOTE}>
          <KvHeadCount count={matchEntries.length} words={MATCH_WORDS} className="hidden truncate text-[12px] @min-[3.75rem]:block" />
          <span className="block truncate text-[12px] font-semibold text-[var(--kv-text-muted)] @min-[3.75rem]:hidden">{formatNumber(matchEntries.length)}</span>
        </span>
        <KvHeadGroup columns={[{ key: 'score', label: 'Wynik', title: 'Wynik meczu (ramka: zielona — zwycięstwo Polski, czerwona — porażka)', sortable: false }]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        <KvHeadGroup label="Kartki" columns={MATCH_KARTKI} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup label="Czerwone" columns={MATCH_REDS} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[phoneColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
      </>
    )
    const count = (value: number) => (value > 0 ? formatNumber(value) : <Subtle>0</Subtle>)
    const valueOfEntry = (entry: MatchEntry, key: SortKey): ReactNode => {
      const { cards, flow } = entry
      const rivalName = rivalNameOf(entry.match)
      switch (key) {
        case 'mPoland': return <span data-tooltip={cards.poland.cards ? matchCardsTip(flow, rivalName, { polish: true }) : undefined}>{count(cards.poland.cards)}</span>
        case 'mRival': return <span data-tooltip={cards.rival.cards ? matchCardsTip(flow, rivalName, { polish: false }) : undefined}>{count(cards.rival.cards)}</span>
        case 'mPReds': return <span data-tooltip={cards.poland.reds ? matchCardsTip(flow, rivalName, { polish: true, reds: true }) : undefined}>{count(cards.poland.reds)}</span>
        case 'mRReds': return <span data-tooltip={cards.rival.reds ? matchCardsTip(flow, rivalName, { polish: false, reds: true }) : undefined}>{count(cards.rival.reds)}</span>
        default: return <span data-tooltip={cards.total ? matchCardsTip(flow, rivalName) : undefined}>{count(cards.total)}</span>
      }
    }
    const rowsOut = visible.map((entry, index) => {
      const { match, flow } = entry
      const key = `m:${match.id}`
      const isOpen = openRow === key
      const toggleRow = () => toggle(key)
      return (
        <Fragment key={key}>
          <div
            role="button"
            tabIndex={0}
            aria-expanded={isOpen}
            aria-label={`${match.homeTeamName} – ${match.awayTeamName}, ${formatDate(match.date)}: ${isOpen ? 'zwiń' : 'rozwiń'} kartki meczu`}
            onClick={toggleRow}
            onKeyDown={keyboardToggle(toggleRow)}
            className={`${ROW_BASE} cursor-pointer pl-1 md:pl-2 ${kvGroupRowClass(isOpen)}`}
            style={MATCH_GRID}
            {...kvDecadeAttr(decadesOn && !isOpen, decadeOfYear(match.year))}
          >
            <MatchLeadCells match={match} index={index} number={entry.number} expandable open={isOpen} />
            <ValueCells columns={MATCH_KARTKI} values={MATCH_KARTKI.map((column) => valueOfEntry(entry, column.key))} activeKey={sortKey} className="max-md:hidden" />
            <ValueCells columns={MATCH_REDS} values={MATCH_REDS.map((column) => valueOfEntry(entry, column.key))} activeKey={sortKey} className="max-md:hidden" />
            <span className="flex items-center justify-center text-center text-[16px] font-semibold tabular-nums md:hidden">{valueOfEntry(entry, variableKey)}</span>
          </div>
          {isOpen ? <MatchCardsDetails match={match} flow={flow} href={`/matches/${match.id}`} nested={false} /> : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort()}
        {decadesOn ? <KvDecadeLegend meaning={MATCH_DECADES} /> : null}
        <MatchTable
          gridStyle={MATCH_GRID}
          minRem={MATCH_MIN_REM}
          header={header}
          rows={rowsOut}
          remaining={matchEntries.length - visible.length}
          onMore={() => setPage({ key: listKey, count: visibleCount + KV_PAGE_SIZE })}
        />
      </>
    )
  }

  function renderChart() {
    if (chartRows.length === 0) return <KvPanelMessage>{emptyText}</KvPanelMessage>
    const averages: [number, number] | null = totals.matches > 0 ? [totals.poland.cards / totals.matches, totals.rival.cards / totals.matches] : null
    return (
      <RivalsBarsChart
        rows={chartRows}
        legend={CHART_LEGEND}
        title="Kartki na mecz — Polska i rywal"
        note={`${chartRows.length < CHART_SIZE ? 'Wszyscy rywale z listy' : `${CHART_SIZE} rywali z listy z największą liczbą meczów`} (mecze od 31 maja 1970 r.; filtry i przełączniki jak w tabeli) — z lewej kartki Polski na mecz, z prawej rywala; przerywane linie — średnia całej listy.`}
        hint="rywal w tabeli"
        onSelect={selectChartRival}
        ariaLabel="Kartki na mecz w meczach Polski z rywalami — Polska i rywal"
        valueWidth={[92, 12]}
        diverging={{
          averages,
          averageLabel: averages ? `Średnia listy: Polska ${pm(averages[0])}, rywal ${pm(averages[1])}` : 'Średnia listy',
        }}
      />
    )
  }

  function renderMap() {
    if (rows.length === 0) return <KvPanelMessage>{emptyText}</KvPanelMessage>
    return (
      <KvWorldMap
        regions={mapRegions}
        metric={mapMetric}
        frame={state.mregion}
        onFrameChange={(mregion) => change({ mregion })}
        title="Rywale"
        listTitle="Rywale"
        regionWords={RIVAL_WORDS}
        rowHeader={['Mecz', 'Wynik', 'Kartki']}
        lastWidth="5rem"
        listName="lista meczów"
        offMapTitle="Rywale, których nie ma na mapie"
        offMapNote="Państwo bez następcy i bez kształtu na dzisiejszej mapie — liczone osobno"
        emptyNote={(fifa) => (fifa === 'POL' ? 'Polska — na mapie jej rywale' : `Polska nie grała z tym rywalem od 1970 r.${filtered ? ' w zakresie filtrów' : ''}`)}
        ariaLabel="Mapa — kartki na mecz w meczach Polski z rywalami"
      />
    )
  }

  function renderBody() {
    if (loading) return loading
    if (!flowsReady) {
      return <KvPanelMessage>{flowsStatus === 'error' ? `Nie udało się wczytać przebiegu meczów (${flowsError ?? 'błąd'}). Odśwież stronę.` : 'Wczytywanie kartek…'}</KvPanelMessage>
    }
    if (mapOn) return renderMap()
    if (chartOn) return renderChart()
    return view === 'most' ? renderMostTable() : renderTable()
  }

  // --- Pasek „Pokaż” ---

  const minTitle = (count: string) => `Tylko rywale z więcej niż ${count} od 31 maja 1970 r. (z uwzględnieniem filtrów). Łączy się z każdym wyborem w „Pokaż”.`
  const toggles = [
    { key: 'gt1', label: '>1', title: minTitle('jednym meczem'), active: min === 'gt1', onToggle: () => change({ min: min === 'gt1' ? 'all' : 'gt1' }) },
    { key: 'gt5', label: '>5', title: minTitle('pięcioma meczami'), active: min === 'gt5', onToggle: () => change({ min: min === 'gt5' ? 'all' : 'gt5' }) },
  ]
  const presentationOptions: KvPresentationOption[] = view === 'all'
    ? [{ key: 'chart', title: CHART_TITLE }, { key: 'map', title: MAP_TITLE }]
    : []
  const toggleOn = min !== 'all'
  const viewLabel = [view !== 'all' || !toggleOn ? VIEW_LABELS[view] : null, toggleOn ? (min === 'gt5' ? '>5' : '>1') : null].filter(Boolean).join(' · ')

  const content = active ? (
    <>
      <KvViewBar<CardsView>
        ariaLabel="Pokaż — kartki z rywalami"
        active={view}
        onChange={(next) => {
          if (next === view) return
          setOpenRow(null)
          setOpenGroups(new Set())
          // Nowy widok zaczyna się od tabeli (zasada serwisu 2026-12-16).
          change({ view: next, sort: null, dir: 'desc', show: null, as: 'table', mshow: null })
        }}
        options={VIEW_OPTIONS}
        toggles={toggles}
        presentation={presentationOptions.length > 0 ? (
          <KvPresentationSwitch active={presentation} options={presentationOptions} onChange={(next) => change({ as: next === 'map' ? 'map' : next === 'chart' ? 'chart' : 'table', mshow: null })} />
        ) : undefined}
      />
      {mapOn ? <KvViewBar<MapShow> label="Na mapie" ariaLabel="Pokaż na mapie" active={mapShow} onChange={selectMapShow} options={MAP_SHOW_OPTIONS} /> : null}
      {chartOn ? <KvChartNameBar label="Kartki na mecz" title="Kartki na mecz z rywalem: z lewej Polska, z prawej rywal; przerywane linie — średnia całej listy" /> : null}
      {renderBody()}
    </>
  ) : null

  return {
    stats,
    label: [viewLabel, kvPresentationLabel(presentation)].filter(Boolean).join(' · '),
    isDefault: view === 'all' && !toggleOn && presentation === 'table',
    content,
    decadesReason,
    decadesMeaning: view === 'most' ? MATCH_DECADES : undefined,
  }
}
