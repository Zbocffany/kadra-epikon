'use client'

// Rywale → Bramki (2026-12-29, tabela 9 punktów zaakceptowana przez użytkownika): bramki Polski z każdym rywalem. Moduł
// zakładki karty Rywale (PublicCountriesV2), zbudowany jak zakładki Klubów (ClubCardsTab): stan w adresie
// (`parseGoalsUi` / `writeGoalsUi`, zapisuje się tylko aktywna zakładka), pasek „Pokaż”, tabele, ramka, wykres i mapa.
// Filtry, szukaj i układ karty — PublicCountriesV2. Obliczenia — lib/public/countries/goals.ts.
//
// - Mecze jak w Ogólne (rozegrane, bez walkowerów, poprzednicy u następców); gole bez serii karnych, samobójczy — dla
//   drużyny, której go zaliczono. Przełączniki „>1” / „>5” — jak w Ogólne (mecze z rywalem).
// - Wszyscy — Mecze · Gole (+ · −) · Na mecz (+ · − · Razem — gole obu drużyn) · Czyste konta · Bez gola (odsetek
//   w dymku; uwaga użytkownika 2026-12-29); na start ▼ gole zdobyte. Wg konfederacji — grupy jak w Ogólne (sam skrót),
//   na początku kolumna Rywale, dalej te same kolumny.
// - Najwyższe wyniki — Mecze · Najwyższe zwycięstwo · Najwyższa porażka · Najwięcej goli w meczu (wynik od strony
//   Polski; „+1” — ten sam wynik w innym meczu, wszystkie w dymku); na start ▼ zwycięstwo.
// - Karne — tylko rywale z rzutem karnym w meczu, dogrywką albo serią: Karne Polski (Gole · Wszystkie · %) · Karne
//   rywala (to samo) · Dogrywki · Serie (W–P); na start ▼ wszystkie karne Polski.
// Rozwinięcie: Wszyscy / konfederacje — rodzaje goli obu drużyn (z gry, z karnego, samobójcze) i mecze od najnowszego
// (przy sortowaniu po kolumnie z odpowiednikiem w meczu — na górze mecze z największą wartością); Najwyższe wyniki —
// od najwyższego zwycięstwa do najwyższej porażki; Karne — mecze z karnym / dogrywką / serią, pod meczem karne po kolei.
// Ramka: Strzelone · Stracone · Czyste konta | Najwyższe zwycięstwo · porażka · najwięcej goli | Karne Polski · Karne
// rywali · Serie. Telefon: rywal, kolumna stała (Gole „31:15” / Zwycięstwo / Karne Polski „6/6”) i zmienna z „Według”.
// Wykres (Wszyscy, ikonka): „Atak i obrona” — 20 rywali z największą liczbą meczów, stracone na mecz w lewo, zdobyte
// w prawo, przerywane średnie listy. Mapa (Wszyscy): zdobyte albo stracone na mecz.

import { Fragment, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { MissedPenaltyIcon, PenaltyGoalIcon, SavedPenaltyIcon } from '@/components/icons'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation, type KvPresentationOption } from '@/components/kadra-v2/KadraV2Presentation'
import { KvDivider, type KvStatsItem } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvChartNameBar, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpansion, KvExpansionLink, kvGroupRowClass, KvMatchLine, kvOrderExpansion } from '@/components/kadra-v2/KadraV2Expand'
import { kvDecadesReason, kvDecadesRowsReason } from '@/components/kadra-v2/KadraV2Decades'
import {
  formatPointsPerMatch,
  KV_TONE_CLASS,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvSortDir,
} from '@/components/kadra-v2/KadraV2Table'
import type { WorldMapMetric, WorldMapRegion } from '@/components/kadra-v2/KvWorldMap'
import { keyboardToggle } from '@/components/matches/matchTableParts'
import { FormLoading, KvWorldMap, PhoneSummary } from '@/components/clubs/clubParts'
import type { RivalsBarLegend, RivalsBarRow } from '@/components/countries/RivalsBarsChart'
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
import { matchCompetitionLabel, matchCompetitionShort } from '@/lib/public/matches/editions'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { MatchFlow } from '@/lib/public/matches/results'
import { formatGoalMinute } from '@/lib/public/matches/summary'
import { POLISH_COLLATOR, shortDisplayName } from '@/lib/public/people'
import { formatNumber, formatYearRange, pluralPl } from '@/lib/public/format'
import { buildCountryRows, compareMatches, groupCountriesByFederation, type CountryRow } from '@/lib/public/countries/countries'
import {
  compareByResult,
  hasExtraTime,
  hasShootout,
  penaltyEvents,
  perMatch,
  polandScore,
  resultRecords,
  rivalGoalKinds,
  rivalGoalStats,
  rivalPenaltyStats,
  shootoutOutcome,
  type PenaltyEvent,
  type PenaltySide,
  type ResultRecord,
  type ResultRecords,
  type RivalGoalStats,
  type RivalPenaltyStats,
} from '@/lib/public/countries/goals'

// ---------------------------------------------------------------------------
// Stan w adresie
// ---------------------------------------------------------------------------

export type GoalsView = 'all' | 'federations' | 'records' | 'penalties'
export const GOALS_VIEWS: readonly GoalsView[] = ['all', 'federations', 'records', 'penalties']

// rivals — liczba rywali w grupie (tylko Wg konfederacji); totalPm — gole obu drużyn na mecz.
type StatsKey = 'rivals' | 'matches' | 'scored' | 'conceded' | 'scoredPm' | 'concededPm' | 'totalPm' | 'clean' | 'blank'
type RecordsKey = 'win' | 'loss' | 'total'
type PenaltiesKey = 'pScored' | 'pTaken' | 'pPct' | 'rScored' | 'rTaken' | 'rPct' | 'extraTime' | 'shootouts'
type SortKey = StatsKey | RecordsKey | PenaltiesKey
type MapShow = 'scoredPm' | 'concededPm'

const STATS_KEYS: readonly SortKey[] = ['matches', 'scored', 'conceded', 'scoredPm', 'concededPm', 'totalPm', 'clean', 'blank']
const FEDERATIONS_KEYS: readonly SortKey[] = ['rivals', ...STATS_KEYS]
const RECORDS_KEYS: readonly SortKey[] = ['matches', 'win', 'loss', 'total']
const PENALTIES_KEYS: readonly SortKey[] = ['pScored', 'pTaken', 'pPct', 'rScored', 'rTaken', 'rPct', 'extraTime', 'shootouts']
const ALL_KEYS: readonly SortKey[] = [...FEDERATIONS_KEYS, 'win', 'loss', 'total', ...PENALTIES_KEYS]
const MAP_SHOW_KEYS: readonly MapShow[] = ['scoredPm', 'concededPm']

export type GoalsUi = {
  view: GoalsView
  sort: SortKey | null
  dir: KvSortDir
  // Telefon: kolumna zmienna, gdy „Według” wskazuje kolumnę stałą — ostatnio wybrana.
  show: SortKey | null
  min: MinMatches
  as: KvPresentation
  mshow: MapShow | null
  mregion: 'europe' | 'world'
}

export const DEFAULT_GOALS_UI: GoalsUi = { view: 'all', sort: null, dir: 'desc', show: null, min: 'all', as: 'table', mshow: null, mregion: 'europe' }

const asSortKey = (value: string | null): SortKey | null => ALL_KEYS.find((key) => key === value) ?? null

export function parseGoalsUi(params: URLSearchParams): GoalsUi {
  const rawAs = params.get('as')
  return {
    view: GOALS_VIEWS.find((key) => key === params.get('view')) ?? 'all',
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    min: readMinMatches(params.get('min')),
    as: rawAs === 'chart' ? 'chart' : rawAs === 'map' ? 'map' : 'table',
    mshow: MAP_SHOW_KEYS.find((key) => key === params.get('mshow')) ?? null,
    mregion: params.get('mregion') === 'world' ? 'world' : 'europe',
  }
}

export function writeGoalsUi(params: URLSearchParams, state: GoalsUi) {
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
type GoalColumn = KvHeadColumn & { key: SortKey; width: string; summary?: string; phone?: string }
type ColumnGroup = { label: string; columns: GoalColumn[] }

const COL: Record<SortKey, GoalColumn> = {
  rivals: { key: 'rivals', label: 'Rywale', title: RIVALS_COLUMN_TITLE, width: '4.25rem', filters: 'applied' },
  matches: { key: 'matches', label: 'Mecze', title: 'Mecze Polski z rywalem (z dawnymi państwami, np. ZSRR w wierszu Rosji)', width: '4rem', filters: 'applied' },
  scored: { key: 'scored', label: '+', title: 'Gole zdobyte przez Polskę (bez serii karnych; samobójcze rywala — dla Polski)', width: '2.75rem', filters: 'applied', summary: 'Gole +' },
  conceded: { key: 'conceded', label: '−', title: 'Gole stracone przez Polskę (bez serii karnych; samobójcze Polaków — dla rywala)', width: '2.75rem', filters: 'applied', summary: 'Gole −' },
  scoredPm: { key: 'scoredPm', label: '+', title: 'Gole zdobyte przez Polskę na mecz', width: '3.5rem', filters: 'applied', summary: '+ na mecz', phone: '+/mecz' },
  concededPm: { key: 'concededPm', label: '−', title: 'Gole stracone przez Polskę na mecz', width: '3.5rem', filters: 'applied', summary: '− na mecz', phone: '−/mecz' },
  totalPm: { key: 'totalPm', label: 'Razem', title: 'Gole w meczu — obu drużyn razem, średnio na mecz (bez serii karnych)', width: '3.75rem', filters: 'applied', summary: 'Goli w meczu (razem)', phone: 'Goli/mecz' },
  clean: { key: 'clean', label: 'Czyste konta', title: 'Czyste konta — mecze bez straconego gola; w dymku odsetek', width: '5.25rem', filters: 'applied', phone: 'Cz. konta' },
  blank: { key: 'blank', label: 'Bez gola', title: 'Mecze bez gola Polski; w dymku odsetek', width: '4.5rem', filters: 'applied' },
  win: { key: 'win', label: 'Zwycięstwo', title: 'Najwyższe zwycięstwo Polski z rywalem — największa różnica bramek (przy tej samej — więcej goli Polski). Gole Polski pierwsze; „+1” — ten sam wynik także w innym meczu', width: '7rem', tone: 'win', filters: 'applied', summary: 'Najwyższe zwycięstwo', phone: 'Zwyc.' },
  loss: { key: 'loss', label: 'Porażka', title: 'Najwyższa porażka Polski z rywalem — największa różnica bramek (przy tej samej — więcej goli rywala). Gole Polski pierwsze; „+1” — ten sam wynik także w innym meczu', width: '7rem', tone: 'loss', filters: 'applied', summary: 'Najwyższa porażka' },
  total: { key: 'total', label: 'Najwięcej goli', title: 'Najwięcej goli obu drużyn w jednym meczu z rywalem; obok wynik (gole Polski pierwsze); „+1” — tyle samo goli także w innym meczu', width: '8.5rem', filters: 'applied', summary: 'Najwięcej goli w meczu', phone: 'Suma' },
  pScored: { key: 'pScored', label: 'Gole', title: 'Wykorzystane rzuty karne Polski w meczu (bez serii karnych)', width: '3.25rem', filters: 'applied', summary: 'Karne Polski — gole', phone: 'PL gole' },
  pTaken: { key: 'pTaken', label: 'Wszystkie', title: 'Wszystkie rzuty karne Polski w meczu — z obronionymi i chybionymi (bez serii karnych); w dymku niewykorzystane', width: '5rem', filters: 'applied', summary: 'Karne Polski', phone: 'Polska' },
  pPct: { key: 'pPct', label: '%', title: 'Skuteczność rzutów karnych Polski: wykorzystane / wszystkie', width: '3.25rem', filters: 'applied', summary: 'Karne Polski %', phone: 'PL %' },
  rScored: { key: 'rScored', label: 'Gole', title: 'Wykorzystane rzuty karne rywala w meczu (bez serii karnych)', width: '3.25rem', filters: 'applied', summary: 'Karne rywala — gole', phone: 'Ryw. gole' },
  rTaken: { key: 'rTaken', label: 'Wszystkie', title: 'Wszystkie rzuty karne rywala w meczu — z obronionymi i chybionymi (bez serii karnych); w dymku niewykorzystane', width: '5rem', filters: 'applied', summary: 'Karne rywala', phone: 'Rywal' },
  rPct: { key: 'rPct', label: '%', title: 'Skuteczność rzutów karnych rywala: wykorzystane / wszystkie', width: '3.25rem', filters: 'applied', summary: 'Karne rywala %', phone: 'Ryw. %' },
  extraTime: { key: 'extraTime', label: 'Dogrywki', title: 'Mecze z dogrywką (także rozstrzygnięte złotym golem)', width: '5.25rem', filters: 'applied', phone: 'Dogr.' },
  shootouts: { key: 'shootouts', label: 'Serie', title: 'Serie rzutów karnych: wygrane–przegrane przez Polskę', width: '4.25rem', filters: 'applied', summary: 'Serie karnych' },
}

// Wszyscy / Wg konfederacji (uwaga użytkownika 2026-12-29): czyste konta i bez gola bez kolumn % (odsetek w dymku),
// w „Na mecz” — Razem (gole obu drużyn); Wg konfederacji — na początku kolumna Rywale (zamiast dopisku przy nazwie).
const STATS_GROUPS: ColumnGroup[] = [
  { label: '', columns: [COL.matches] },
  { label: 'Gole', columns: [COL.scored, COL.conceded] },
  { label: 'Na mecz', columns: [COL.scoredPm, COL.concededPm, COL.totalPm] },
  { label: '', columns: [COL.clean, COL.blank] },
]
const GROUPS: Record<Layout, ColumnGroup[]> = {
  stats: STATS_GROUPS,
  federations: [{ label: '', columns: [COL.rivals] }, ...STATS_GROUPS],
  records: [
    { label: '', columns: [COL.matches] },
    { label: 'Najwyższe', columns: [COL.win, COL.loss] },
    { label: '', columns: [COL.total] },
  ],
  penalties: [
    { label: 'Karne Polski', columns: [COL.pScored, COL.pTaken, COL.pPct] },
    { label: 'Karne rywala', columns: [COL.rScored, COL.rTaken, COL.rPct] },
    { label: '', columns: [COL.extraTime, COL.shootouts] },
  ],
}

type Layout = 'stats' | 'federations' | 'records' | 'penalties'
const layoutOf = (view: GoalsView): Layout => (view === 'all' ? 'stats' : view)

// Sortowanie na start i telefon: kolumna stała (obejmuje też klucze `covers`) i zmienna na start.
type LayoutSpec = { keys: readonly SortKey[]; sort: SortKey; fixed: GoalColumn; covers: readonly SortKey[]; variable: SortKey; nameMin: number }
const STATS_SPEC: LayoutSpec = {
  keys: STATS_KEYS,
  sort: 'scored',
  fixed: { ...COL.scored, label: 'Gole', title: 'Gole Polski z rywalem: zdobyte:stracone (bez serii karnych)' },
  covers: ['scored', 'conceded'],
  variable: 'scoredPm',
  nameMin: 16,
}
const LAYOUTS: Record<Layout, LayoutSpec> = {
  stats: STATS_SPEC,
  // Nazwy grup są krótkie — nazwa od 12 rem, żeby z kolumną Rywale tabela mieściła się przy 1280 px.
  federations: { ...STATS_SPEC, keys: FEDERATIONS_KEYS, nameMin: 12 },
  records: { keys: RECORDS_KEYS, sort: 'win', fixed: { ...COL.win, label: 'Zwyc.' }, covers: ['win'], variable: 'loss', nameMin: 14 },
  penalties: {
    keys: PENALTIES_KEYS,
    sort: 'pTaken',
    fixed: { ...COL.pTaken, label: 'Polska', title: 'Rzuty karne Polski w meczu: wykorzystane/wszystkie (bez serii karnych)' },
    covers: ['pScored', 'pTaken'],
    variable: 'rTaken',
    nameMin: 14,
  },
}

const sortAllowed = (view: GoalsView, key: SortKey | null): key is SortKey => key !== null && LAYOUTS[layoutOf(view)].keys.includes(key)

// Telefon: „Według” — pełne nazwy.
const SORT_LABELS: Record<SortKey, string> = {
  rivals: 'Rywale (w konfederacji)',
  matches: 'Mecze',
  scored: '+ (gole zdobyte)',
  conceded: '− (gole stracone)',
  scoredPm: '+ na mecz (zdobyte)',
  concededPm: '− na mecz (stracone)',
  totalPm: 'Razem na mecz (gole obu drużyn)',
  clean: 'Czyste konta',
  blank: 'Bez gola',
  win: 'Najwyższe zwycięstwo',
  loss: 'Najwyższa porażka',
  total: 'Najwięcej goli w meczu',
  pScored: 'Karne Polski — gole',
  pTaken: 'Karne Polski — wszystkie',
  pPct: 'Karne Polski — %',
  rScored: 'Karne rywala — gole',
  rTaken: 'Karne rywala — wszystkie',
  rPct: 'Karne rywala — %',
  extraTime: 'Dogrywki',
  shootouts: 'Serie karnych',
}

const MOBILE_COL = '4.5rem'
const rem = (width: string) => Number.parseFloat(width)
const groupWidth = (columns: readonly GoalColumn[]) => `${columns.reduce((sum, column) => sum + rem(column.width), 0)}rem`

const VIEW_OPTIONS: ReadonlyArray<{ key: GoalsView; label: string; title?: string }> = [
  { key: 'all', label: 'Wszyscy' },
  {
    key: 'federations',
    label: 'Wg konfederacji',
    title: 'Rywale według konfederacji z dnia meczu — po rozwinięciu rywale z tej konfederacji. Rywal, który zmienił konfederację, jest w obu grupach, każda ze swoimi meczami',
  },
  { key: 'records', label: 'Najwyższe wyniki', title: 'Najwyższe zwycięstwo, najwyższa porażka i najwięcej goli w meczu z każdym rywalem — wynik od strony Polski' },
  { key: 'penalties', label: 'Karne', title: 'Rzuty karne w meczu (bez serii), dogrywki i serie karnych — rywale, z którymi Polska miała karnego, dogrywkę albo serię' },
]
const VIEW_LABELS: Record<GoalsView, string> = { all: 'Wszyscy', federations: 'Wg konfederacji', records: 'Najwyższe wyniki', penalties: 'Karne' }

const MAP_SHOW_OPTIONS: ReadonlyArray<{ key: MapShow; label: string; title: string }> = [
  { key: 'scoredPm', label: 'Zdobyte na mecz', title: 'Gole zdobyte przez Polskę na mecz z rywalem. Przy rywalu z jednym–dwoma meczami kolor skrajny — podstawa w dymku' },
  { key: 'concededPm', label: 'Stracone na mecz', title: 'Gole stracone przez Polskę na mecz z rywalem. Przy rywalu z jednym–dwoma meczami kolor skrajny — podstawa w dymku' },
]
const CHART_TITLE = '„Atak i obrona” — gole zdobyte i stracone na mecz z 20 rywalami z największą liczbą meczów (ta sama lista co tabela)'
const MAP_TITLE = 'gole na mecz z rywalami na mapie świata (Europa albo cały świat); zdobyte albo stracone wybierasz w pasku „Na mapie”'
const CHART_SIZE = 20
const CHART_LEGEND: readonly RivalsBarLegend[] = [
  { key: 'L', label: 'Stracone na mecz', color: 'var(--kv-chart-loss)' },
  { key: 'W', label: 'Zdobyte na mecz', color: 'var(--kv-chart-win)' },
]

const RivalsBarsChart = dynamic(() => import('@/components/countries/RivalsBarsChart'), {
  ssr: false,
  loading: () => <FormLoading text="Wczytywanie wykresu…" />,
})

// ---------------------------------------------------------------------------
// Wiersze i wartości
// ---------------------------------------------------------------------------

type GoalRow = CountryRow & { goals: RivalGoalStats; records: ResultRecords; penalties: RivalPenaltyStats | null }
// Wartości wiersza (rywal albo grupa konfederacji).
// rivals — liczba rywali grupy konfederacji (wiersz rywala — null).
type Cells = { goals: RivalGoalStats; records: ResultRecords | null; penalties: RivalPenaltyStats | null; rivals: number | null }

const GOAL_WORDS = ['gol', 'gole', 'goli'] as const
const pm = (value: number | null) => formatPointsPerMatch(value)
const scoreText = (score: readonly [number, number]) => `${score[0]}:${score[1]}`
const inMatches = (count: number) => `${formatNumber(count)} ${count === 1 ? 'meczu' : 'meczach'}`
const ofMatches = (value: number, total: number) => `${formatNumber(value)} z ${formatNumber(total)} ${pluralPl(total, 'meczu', 'meczów', 'meczów')}`

// Dopisek z odsetkiem meczów („ (46%)”); bez meczów z wynikiem — pusty.
function shareOf(value: number, goals: RivalGoalStats): string {
  const share = perMatch(value, goals)
  return share === null ? '' : ` (${percent(share)})`
}

function sideShare(side: PenaltySide): number | null {
  return side.taken > 0 ? side.scored / side.taken : null
}

function valueOf(cells: Cells, key: SortKey): number | null {
  const { goals, records, penalties } = cells
  switch (key) {
    case 'rivals': return cells.rivals ?? 1
    case 'matches': return goals.matches
    case 'scored': return goals.scored
    case 'conceded': return goals.conceded
    case 'scoredPm': return perMatch(goals.scored, goals)
    case 'concededPm': return perMatch(goals.conceded, goals)
    case 'totalPm': return perMatch(goals.scored + goals.conceded, goals)
    case 'clean': return goals.cleanSheets
    case 'blank': return goals.blanks
    case 'win':
    case 'loss':
    case 'total': return records?.[key]?.value ?? null
    default: break
  }
  if (!penalties) return null
  switch (key) {
    case 'pScored': return penalties.poland.scored
    case 'pTaken': return penalties.poland.taken
    case 'pPct': return sideShare(penalties.poland)
    case 'rScored': return penalties.rival.scored
    case 'rTaken': return penalties.rival.taken
    case 'rPct': return sideShare(penalties.rival)
    case 'extraTime': return penalties.extraTime
    default: return penalties.shootoutsWon + penalties.shootoutsLost > 0 ? (penalties.shootoutsWon + penalties.shootoutsLost) * 100 + penalties.shootoutsWon : null
  }
}

// Przy równej wartości — więcej meczów, potem nazwa.
function compareRows(key: SortKey, dir: KvSortDir) {
  return (a: { cells: Cells; name: string }, b: { cells: Cells; name: string }) =>
    compareNullable(valueOf(a.cells, key), valueOf(b.cells, key), dir)
    || b.cells.goals.matches - a.cells.goals.matches
    || POLISH_COLLATOR.compare(a.name, b.name)
}

// Mecz w dymku: „12.08.2009 · Polska – San Marino 10:0 · el. MŚ”.
function matchLine(match: PublicMatch): string {
  return `${formatDate(match.date)} · ${match.homeTeamName} – ${match.awayTeamName} ${match.finalScore ?? ''} · ${matchCompetitionLabel(match)}`
}

function listLines(matches: readonly PublicMatch[], limit = 8): string {
  const lines = matches.slice(0, limit).map(matchLine)
  if (matches.length > limit) lines.push(`i ${matches.length - limit} ${pluralPl(matches.length - limit, 'inny mecz', 'inne mecze', 'innych meczów')}`)
  return lines.join('\n')
}

const RECORD_HEADS: Record<'win' | 'loss' | 'total', string> = { win: 'Najwyższe zwycięstwo Polski', loss: 'Najwyższa porażka Polski', total: 'Najwięcej goli w meczu' }

function recordTooltip(key: 'win' | 'loss' | 'total', record: ResultRecord): string {
  const value = key === 'total' ? `${record.score[0] + record.score[1]} (${scoreText(record.score)})` : scoreText(record.score)
  const ties = record.matches.length > 1 ? ` — ${record.matches.length} ${pluralPl(record.matches.length, 'mecz', 'mecze', 'meczów')}${key === 'total' ? ' z tą liczbą goli' : ' z tym wynikiem'}` : ''
  return `${RECORD_HEADS[key]}: ${value}${ties}\n${listLines(record.matches)}`
}

function missesText(side: PenaltySide): string {
  const missed = side.taken - side.scored
  if (side.taken === 0) return 'Bez rzutów karnych'
  if (missed === 0) return `Wykorzystane wszystkie: ${side.scored} z ${side.taken}`
  const parts = [side.saved ? `${side.saved} ${pluralPl(side.saved, 'obroniony', 'obronione', 'obronionych')}` : null, side.missed ? `${side.missed} ${pluralPl(side.missed, 'chybiony', 'chybione', 'chybionych')}` : null]
  return `Wykorzystane ${side.scored} z ${side.taken}; niewykorzystane: ${parts.filter(Boolean).join(', ')}`
}

function cellText(cells: Cells, key: SortKey): ReactNode {
  const { goals, records, penalties } = cells
  switch (key) {
    case 'rivals': return cells.rivals === null ? '' : formatNumber(cells.rivals)
    case 'matches': return formatNumber(goals.matches)
    case 'scored': return formatNumber(goals.scored)
    case 'conceded': return formatNumber(goals.conceded)
    case 'scoredPm': return pm(perMatch(goals.scored, goals))
    case 'concededPm': return pm(perMatch(goals.conceded, goals))
    case 'totalPm': return pm(perMatch(goals.scored + goals.conceded, goals))
    case 'clean': return formatNumber(goals.cleanSheets)
    case 'blank': return formatNumber(goals.blanks)
    case 'win':
    case 'loss':
    case 'total': {
      const record = records?.[key]
      // Brak zwycięstwa / porażki — szara kreska (nie w kolorze kolumny).
      if (!record) return <span className="text-[var(--kv-text-subtle)]">–</span>
      const ties = record.matches.length - 1
      return (
        <>
          {key === 'total' ? String(record.score[0] + record.score[1]) : scoreText(record.score)}
          {key === 'total' ? <span className="ml-1 text-[13px] font-semibold text-[var(--kv-text-muted)] max-md:hidden">({scoreText(record.score)})</span> : null}
          {ties > 0 ? <span className="ml-1 text-[12px] font-semibold text-[var(--kv-text-subtle)]">+{ties}</span> : null}
        </>
      )
    }
    default: break
  }
  if (!penalties) return '–'
  switch (key) {
    case 'pScored': return formatNumber(penalties.poland.scored)
    case 'pTaken': return formatNumber(penalties.poland.taken)
    case 'rScored': return formatNumber(penalties.rival.scored)
    case 'rTaken': return formatNumber(penalties.rival.taken)
    case 'pPct':
    case 'rPct': {
      const share = sideShare(key === 'pPct' ? penalties.poland : penalties.rival)
      return share === null ? '–' : percent(share)
    }
    case 'extraTime': return formatNumber(penalties.extraTime)
    default: return penalties.shootoutsWon + penalties.shootoutsLost > 0 ? `${penalties.shootoutsWon}–${penalties.shootoutsLost}` : '–'
  }
}

// Telefon: kolumna stała w jednej komórce — Gole „31:15”, Karne „6/6” (rywala też „3/4”).
function phoneText(cells: Cells, key: SortKey, fixed: boolean): ReactNode {
  if (fixed && key === 'scored') return `${cells.goals.scored}:${cells.goals.conceded}`
  if ((key === 'pTaken' || key === 'rTaken') && cells.penalties) {
    const side = key === 'pTaken' ? cells.penalties.poland : cells.penalties.rival
    return `${side.scored}/${side.taken}`
  }
  return cellText(cells, key)
}

function cellTooltip(cells: Cells, key: SortKey): string | undefined {
  const { goals, records, penalties } = cells
  switch (key) {
    case 'scoredPm': return `${formatNumber(goals.scored)} ${pluralPl(goals.scored, ...GOAL_WORDS)} w ${inMatches(goals.scoredMatches)}`
    case 'concededPm': return `${formatNumber(goals.conceded)} ${pluralPl(goals.conceded, ...GOAL_WORDS)} straconych w ${inMatches(goals.scoredMatches)}`
    case 'totalPm': {
      const total = goals.scored + goals.conceded
      return `${formatNumber(total)} ${pluralPl(total, ...GOAL_WORDS)} obu drużyn w ${inMatches(goals.scoredMatches)} (${goals.scored}:${goals.conceded})`
    }
    case 'clean': return `Bez straconego gola: ${ofMatches(goals.cleanSheets, goals.scoredMatches)}${shareOf(goals.cleanSheets, goals)}`
    case 'blank': return `Bez gola Polski: ${ofMatches(goals.blanks, goals.scoredMatches)}${shareOf(goals.blanks, goals)}`
    case 'win':
    case 'loss':
    case 'total': {
      const record = records?.[key]
      return record ? recordTooltip(key, record) : undefined
    }
    default: break
  }
  if (!penalties) return undefined
  switch (key) {
    case 'pScored':
    case 'pTaken':
    case 'pPct': return `Karne Polski — ${missesText(penalties.poland)}`
    case 'rScored':
    case 'rTaken':
    case 'rPct': return `Karne rywala — ${missesText(penalties.rival)}`
    case 'shootouts': return penalties.shootoutsWon + penalties.shootoutsLost > 0 ? `Serie rzutów karnych: wygrane ${penalties.shootoutsWon}, przegrane ${penalties.shootoutsLost}` : undefined
    default: return undefined
  }
}

// Rozwinięcie: na górze mecze z największą wartością sortowanej kolumny (jeśli ma odpowiednik w meczu).
function matchValueOf(key: SortKey, flows: ReadonlyMap<number, MatchFlow> | null): ((match: PublicMatch) => number) | null {
  const score = (match: PublicMatch, index: 0 | 1) => polandScore(match)?.[index] ?? 0
  const penalties = (match: PublicMatch, polish: boolean, scoredOnly: boolean) => {
    const flow = flows?.get(match.idx)
    if (!flow) return 0
    const goals = flow.goals.filter((goal) => goal.kind === 'penalty' && goal.polish === polish).length
    return scoredOnly ? goals : goals + flow.misses.filter((miss) => miss.polish === polish).length
  }
  switch (key) {
    case 'scored':
    case 'scoredPm': return (match) => score(match, 0)
    case 'conceded':
    case 'concededPm': return (match) => score(match, 1)
    case 'totalPm': return (match) => score(match, 0) + score(match, 1)
    case 'clean': return (match) => (polandScore(match)?.[1] === 0 ? 1 : 0)
    case 'blank': return (match) => (polandScore(match)?.[0] === 0 ? 1 : 0)
    case 'pScored': return (match) => penalties(match, true, true)
    case 'pTaken': return (match) => penalties(match, true, false)
    case 'rScored': return (match) => penalties(match, false, true)
    case 'rTaken': return (match) => penalties(match, false, false)
    case 'extraTime': return (match) => (hasExtraTime(match) ? 1 : 0)
    case 'shootouts': return (match) => (hasShootout(match) ? 1 : 0)
    default: return null
  }
}

function kindsText(name: string, total: number, kinds: { play: number; penalty: number; own: number }): string {
  const parts = [
    kinds.play ? `${kinds.play} z gry` : null,
    kinds.penalty ? `${kinds.penalty} z karnego` : null,
    kinds.own ? `${kinds.own} ${pluralPl(kinds.own, 'samobójczy', 'samobójcze', 'samobójczych')}` : null,
  ].filter(Boolean)
  return parts.length > 0 ? `${name} ${total} — ${parts.join(', ')}` : `${name} ${total}`
}

// ---------------------------------------------------------------------------
// Rzuty karne w rozwinięciu
// ---------------------------------------------------------------------------

function PenaltyChip({ event }: { event: PenaltyEvent }) {
  const Icon = event.scored ? PenaltyGoalIcon : event.miss === 'saved' ? SavedPenaltyIcon : MissedPenaltyIcon
  const name = event.taker ? shortDisplayName(event.taker) : 'wykonawca nieznany'
  const what = event.scored ? 'wykorzystany' : event.miss === 'saved' ? `obroniony${event.keeper ? ` — ${shortDisplayName(event.keeper)}` : ''}` : 'chybiony'
  return (
    <span className="inline-flex items-center gap-1" data-tooltip={`Rzut karny ${what}`}>
      <Icon className="h-4 w-4 shrink-0" />
      <span className={event.scored ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}>{name}</span>
      <span className="tabular-nums text-[var(--kv-text-subtle)]">{formatGoalMinute(event)}</span>
      {event.keeper && !event.scored ? <span className="text-[var(--kv-text-subtle)] max-md:hidden">(obronił {shortDisplayName(event.keeper)})</span> : null}
    </span>
  )
}

function PenaltyDetails({ match, flow, rivalName }: { match: PublicMatch; flow: MatchFlow | null; rivalName: string }) {
  const events = flow ? penaltyEvents(flow) : []
  const shootout = shootoutOutcome(match)
  const own = match.polandSide === 1 ? match.homeShootoutGoals : match.awayShootoutGoals
  const other = match.polandSide === 1 ? match.awayShootoutGoals : match.homeShootoutGoals
  const sides: Array<[string, PenaltyEvent[]]> = [
    ['Polska', events.filter((event) => event.polish)],
    [rivalName, events.filter((event) => !event.polish)],
  ]
  const notes = [
    hasExtraTime(match) ? (match.resultType === 'GOLDEN_GOAL' ? 'Dogrywka (złoty gol)' : 'Dogrywka') : null,
    shootout && own !== null && other !== null ? `Seria karnych ${own}:${other} — ${shootout === 'W' ? 'wygrana' : 'przegrana'} Polski` : null,
  ].filter(Boolean)
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] py-1.5 pl-6 pr-4 text-[13px] max-md:px-2">
      {sides.map(([label, list]) => (list.length > 0 ? (
        <span key={label} className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-[var(--kv-text-muted)]">{label}:</span>
          {list.map((event) => <PenaltyChip key={event.key} event={event} />)}
        </span>
      ) : null))}
      {notes.map((note) => <span key={note} className="font-semibold text-[var(--kv-text-muted)]">{note}</span>)}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Moduł zakładki
// ---------------------------------------------------------------------------

export type GoalsDataStatus = 'loading' | 'ready' | 'error'
type GoalsTabStats = [KvStatsItem, KvStatsItem, KvStatsItem]

type GoalsTabProps = {
  active: boolean
  // Mecze z rywalami w zakresie filtrów karty (isCountryStatsMatch), chronologicznie dowolnie.
  matches: readonly PublicMatch[]
  // Przebiegi meczów (rodzaje goli, karne) — zbiór „podsumowanie meczu”, pobierany po otwarciu zakładki.
  flows: ReadonlyMap<number, MatchFlow> | null
  flowsStatus: GoalsDataStatus
  flowsError: string | null
  // Szukaj (znormalizowane): rywal, także dawne państwo.
  query: string
  filtered: boolean
  state: GoalsUi
  onChange: (patch: Partial<GoalsUi>, push?: boolean) => void
  resetKey: string
  // Komunikat zamiast treści, póki karta wczytuje katalog meczów (pasek „Pokaż” stoi od razu).
  loading: ReactNode | null
}

export function useRivalGoalsTab({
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
}: GoalsTabProps): { stats: GoalsTabStats; label: string; isDefault: boolean; content: ReactNode; decadesReason: string | undefined } {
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
  const penaltiesView = view === 'penalties'
  const flowsReady = flows !== null

  const decadesReason = kvDecadesReason(presentation) ?? kvDecadesRowsReason(view === 'federations' ? 'konfederacje i rywale' : 'rywale')

  // --- Sortowanie ---

  const requestedSort = sortAllowed(view, state.sort) ? state.sort : null
  const sortKey: SortKey = requestedSort ?? spec.sort
  const sortDir: KvSortDir = requestedSort ? state.dir : 'desc'
  const variableKey: SortKey = !spec.covers.includes(sortKey)
    ? sortKey
    : state.show && sortAllowed(view, state.show) && !spec.covers.includes(state.show) ? state.show : spec.variable

  function change(patch: Partial<GoalsUi>, push = false) {
    onChange(patch, push)
  }

  // Dwa stany: nowa kolumna — od największej wartości, kolejne kliknięcie — odwrócenie. Stan na start nie trafia do URL.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? 'desc' : sortDir === 'desc' ? 'asc' : 'desc'
    const show = spec.covers.includes(key) && variableKey !== spec.variable ? variableKey : null
    if (key === spec.sort && nextDir === 'desc') change({ sort: null, dir: 'desc', show })
    else change({ sort: key, dir: nextDir, show })
  }

  // --- Wiersze ---

  const baseRows = useMemo<GoalRow[]>(() => {
    if (!active || view === 'federations') return []
    return buildCountryRows(matches)
      .filter((row) => rowMatchesQuery(row, query) && passesMin(row.stats.matches, min))
      .map((row) => ({
        ...row,
        goals: rivalGoalStats(row.matches),
        records: resultRecords(row.matches),
        penalties: flows ? rivalPenaltyStats(row.matches, flows) : null,
      }))
  }, [active, view, matches, query, min, flows])

  const rows = useMemo(() => {
    const list = penaltiesView ? baseRows.filter((row) => row.penalties && row.penalties.matches.length > 0) : baseRows
    return list.map((row) => ({ row, name: row.name, cells: { ...row, rivals: null } as Cells })).sort(compareRows(sortKey, sortDir))
  }, [baseRows, penaltiesView, sortKey, sortDir])

  const groups = useMemo(() => {
    if (!active || view !== 'federations') return []
    return groupCountriesByFederation(matches)
      .map((group) => {
        const groupRows = group.rows
          .filter((row) => rowMatchesQuery(row, query) && passesMin(row.stats.matches, min))
          .map((row) => {
            const goalRow: GoalRow = { ...row, goals: rivalGoalStats(row.matches), records: resultRecords(row.matches), penalties: null }
            return { row: goalRow, name: row.name, cells: { ...goalRow, rivals: null } as Cells }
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
          cells: { goals: rivalGoalStats(list), records: null, penalties: null, rivals: groupRows.length } as Cells,
        }
      })
      .filter((group) => group.rows.length > 0)
      .sort(compareRows(sortKey, sortDir))
  }, [active, view, matches, query, min, sortKey, sortDir])

  // Mecze na liście (ramka): rywale z listy; Wg konfederacji — z grup.
  const listMatches = useMemo(() => {
    if (view === 'federations') return groups.flatMap((group) => group.matches)
    return rows.flatMap((item) => item.row.matches)
  }, [view, groups, rows])

  // --- Ramka ---

  const totals = useMemo(() => rivalGoalStats(listMatches), [listMatches])
  const listRecords = useMemo(() => (view === 'records' ? resultRecords([...listMatches].sort(compareMatches)) : null), [view, listMatches])
  const listPenalties = useMemo(() => (penaltiesView && flows ? rivalPenaltyStats(listMatches, flows) : null), [penaltiesView, flows, listMatches])

  function recordStat(key: 'win' | 'loss' | 'total', label: string): KvStatsItem {
    const record = listRecords?.[key] ?? null
    return {
      value: record ? (key === 'total' ? String(record.score[0] + record.score[1]) : scoreText(record.score)) : '–',
      label,
      title: record ? recordTooltip(key, record) : `${RECORD_HEADS[key]} z rywalami z listy`,
      filters: 'applied',
    }
  }

  function penaltyStat(side: PenaltySide | null, label: string, who: string): KvStatsItem {
    const share = side ? sideShare(side) : null
    return {
      value: side ? `${side.scored}/${side.taken}` : '–',
      label,
      title: side ? `Rzuty karne ${who} w meczach z rywalami z listy (bez serii karnych)${share === null ? '' : ` — skuteczność ${percent(share)}`}.\n${missesText(side)}` : `Rzuty karne ${who} (bez serii karnych)`,
      filters: 'applied',
    }
  }

  const stats: GoalsTabStats = view === 'records'
    ? [recordStat('win', 'Najw. zwycięstwo'), recordStat('loss', 'Najw. porażka'), recordStat('total', 'Najwięcej goli')]
    : penaltiesView
      ? [
          penaltyStat(listPenalties?.poland ?? null, 'Karne Polski', 'Polski'),
          penaltyStat(listPenalties?.rival ?? null, 'Karne rywali', 'rywali'),
          {
            value: listPenalties && listPenalties.shootoutsWon + listPenalties.shootoutsLost > 0 ? `${listPenalties.shootoutsWon}–${listPenalties.shootoutsLost}` : '–',
            label: 'Serie karnych',
            title: listPenalties
              ? `Serie rzutów karnych z rywalami z listy: wygrane ${listPenalties.shootoutsWon}, przegrane ${listPenalties.shootoutsLost}; mecze z dogrywką: ${listPenalties.extraTime}`
              : 'Serie rzutów karnych: wygrane–przegrane',
            filters: 'applied',
          },
        ]
      : [
          { value: formatNumber(totals.scored), label: 'Strzelone', title: `Gole Polski z rywalami z listy: ${pm(perMatch(totals.scored, totals))} na mecz (${matchesText(totals.scoredMatches)}; bez serii karnych)`, filters: 'applied' },
          { value: formatNumber(totals.conceded), label: 'Stracone', title: `Gole stracone przez Polskę z rywalami z listy: ${pm(perMatch(totals.conceded, totals))} na mecz (${matchesText(totals.scoredMatches)})`, filters: 'applied' },
          {
            value: formatNumber(totals.cleanSheets),
            label: 'Czyste konta',
            title: `Mecze bez straconego gola: ${ofMatches(totals.cleanSheets, totals.scoredMatches)}${totals.scoredMatches ? ` (${percent(totals.cleanSheets / totals.scoredMatches)})` : ''}`,
            filters: 'applied',
          },
        ]

  // --- Wykres i mapa (Wszyscy) ---

  const chartRows = useMemo<RivalsBarRow[]>(() => {
    if (!chartOn) return []
    return [...rows]
      .sort((a, b) => b.cells.goals.matches - a.cells.goals.matches || POLISH_COLLATOR.compare(a.name, b.name))
      .slice(0, CHART_SIZE)
      .map(({ row }) => {
        const { goals } = row
        const scored = perMatch(goals.scored, goals) ?? 0
        const conceded = perMatch(goals.conceded, goals) ?? 0
        const share = (value: number) => (goals.scoredMatches ? ` (${percent(value / goals.scoredMatches)})` : '')
        return {
          id: row.key,
          name: row.name,
          short: row.name.length > 13 && row.fifa ? row.fifa : row.name,
          segments: [conceded, scored],
          value: `${pm(scored)} : ${pm(conceded)}`,
          lines: [
            `${matchesText(goals.matches)} (${formatYearRange(row.stats.fromYear, row.stats.toYear)})${row.predecessors.length ? ` · w tym ${row.predecessors.join(', ')}` : ''}`,
            `Gole ${goals.scored}:${goals.conceded} — na mecz zdobyte ${pm(scored)}, stracone ${pm(conceded)}`,
            `Czyste konta ${goals.cleanSheets}${share(goals.cleanSheets)} · bez gola ${goals.blanks}${share(goals.blanks)}`,
          ],
        }
      })
  }, [chartOn, rows])

  const mapShow: MapShow = state.mshow ?? (sortKey === 'concededPm' ? 'concededPm' : 'scoredPm')
  const mapMetric: WorldMapMetric = { label: mapShow === 'scoredPm' ? 'Zdobyte na mecz' : 'Stracone na mecz', format: (value) => pm(value), integer: false, zeroCounts: true }
  const mapRegions = useMemo<WorldMapRegion[]>(() => {
    if (!mapOn) return []
    return rows.map(({ row }) => {
      const { goals, records } = row
      const scoredPm = perMatch(goals.scored, goals)
      const concededPm = perMatch(goals.conceded, goals)
      const shareText = (value: number) => (goals.scoredMatches ? `${formatNumber(value)} (${percent(value / goals.scoredMatches)})` : '–')
      const win = records.win
      return {
        key: row.key,
        name: row.name,
        fifa: row.fifa,
        value: mapShow === 'scoredPm' ? scoredPm : concededPm,
        basis: `${formatNumber(mapShow === 'scoredPm' ? goals.scored : goals.conceded)} ${pluralPl(mapShow === 'scoredPm' ? goals.scored : goals.conceded, ...GOAL_WORDS)} w ${inMatches(goals.scoredMatches)}`,
        summary: `${matchesText(goals.matches)} · ${formatYearRange(row.stats.fromYear, row.stats.toYear)}`,
        names: [],
        note: row.predecessors.length > 0 ? `W tym mecze z: ${row.predecessors.join(', ')}` : undefined,
        tiles: [
          ['Mecze', formatNumber(goals.matches), null],
          ['Gole', `${goals.scored}:${goals.conceded}`, 'Zdobyte : stracone (bez serii karnych)'],
          ['Na mecz', `${pm(scoredPm)} : ${pm(concededPm)}`, 'Zdobyte : stracone na mecz'],
          ['Czyste konta', shareText(goals.cleanSheets), 'Mecze bez straconego gola'],
          ['Bez gola', shareText(goals.blanks), 'Mecze bez gola Polski'],
          ['Najw. zwycięstwo', win ? scoreText(win.score) : '–', win ? listLines(win.matches, 4) : null],
        ],
        rows: [...row.matches].reverse().map((match) => ({
          key: match.id,
          name: `${match.homeTeamName} – ${match.awayTeamName}`,
          href: `/matches/${match.id}`,
          sub: [formatDate(match.date), match.venueCityName].filter(Boolean).join(' · '),
          values: [match.finalScore ?? '–', matchCompetitionShort(match)] as const,
        })),
      }
    })
  }, [mapOn, rows, mapShow])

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
      document.querySelector(`[data-goals-row="${id}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const scope = filtered ? 'wg filtrów' : 'wszystkie mecze'
  const emptyText = penaltiesView
    ? 'Brak rywali, z którymi Polska miała rzut karny w meczu, dogrywkę albo serię karnych (w zakresie filtrów).'
    : 'Brak rywali pasujących do filtrów.'
  const headSort = (key: string) => changeSort(key as SortKey)
  const columnGroups = GROUPS[layout]
  const allColumns = columnGroups.flatMap((group) => group.columns)
  const mobileColumns: GoalColumn[] = [{ ...spec.fixed, width: MOBILE_COL }, { ...COL[variableKey], label: COL[variableKey].phone ?? COL[variableKey].label, width: MOBILE_COL }]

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
    const tone = (column: GoalColumn, activeColumn: boolean) =>
      column.tone ? KV_TONE_CLASS[column.tone] : activeColumn ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'
    const cell = (column: GoalColumn, width: string, size: string, content: ReactNode) => (
      <span
        className={`shrink-0 whitespace-nowrap text-center ${size} tabular-nums ${column.key === sortKey ? 'font-bold' : 'font-semibold'} ${tone(column, column.key === sortKey)}`}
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
  function hiddenSummary(row: GoalRow): Array<[string, ReactNode]> {
    const shown = new Set<SortKey>([...spec.covers, variableKey, 'rivals'])
    const cells: Cells = { ...row, rivals: null }
    return [
      ['Okres', formatYearRange(row.stats.fromYear, row.stats.toYear)],
      ...allColumns
        .filter((column) => !shown.has(column.key))
        .map((column): [string, ReactNode] => [column.summary ?? column.label, phoneText(cells, column.key, false)]),
    ]
  }

  function kindsLine(row: GoalRow): ReactNode {
    const text = flowsReady
      ? (() => {
          const kinds = rivalGoalKinds(row.matches, flows)
          return [kindsText('Polska', row.goals.scored, kinds.poland), kindsText(row.name, row.goals.conceded, kinds.rival)]
        })()
      : null
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] text-[var(--kv-text-muted)] md:px-4">
        {text ? (
          text.map((line, index) => (
            <Fragment key={index}>
              {index > 0 ? <KvDivider className="h-4 self-center" /> : null}
              <span data-tooltip-info="Gole bez serii karnych; samobójcze — zawodnika drużyny przeciwnej, zaliczone tej drużynie">{line}</span>
            </Fragment>
          ))
        ) : (
          <span>{flowsStatus === 'error' ? `Nie udało się wczytać przebiegu meczów (${flowsError ?? 'błąd'}).` : 'Wczytywanie rodzajów goli…'}</span>
        )}
      </div>
    )
  }

  function renderExpansion(row: GoalRow) {
    const footer = <KvExpansionLink href={`/countries/${row.key}`}>Strona rywala</KvExpansionLink>
    const summary = <PhoneSummary items={hiddenSummary(row)} />
    const line = (match: PublicMatch) => <KvMatchLine match={match} score={<MatchScore match={match} />} cell={match.venueCityName ? <span className="truncate font-semibold text-[var(--kv-text-muted)] max-md:hidden">{match.venueCityName}</span> : null} />
    if (view === 'records') {
      return <KvExpansion key="records" items={[...row.matches].sort(compareByResult)} itemKey={(match) => match.id} renderItem={line} summary={summary} footer={footer} />
    }
    if (penaltiesView) {
      const items = kvOrderExpansion([...(row.penalties?.matches ?? [])].reverse(), matchValueOf(sortKey, flows))
      return (
        <KvExpansion
          key={`p:${sortKey}`}
          items={items}
          itemKey={(match) => match.id}
          renderItem={(match) => (
            <>
              {line(match)}
              <PenaltyDetails match={match} flow={flows?.get(match.idx) ?? null} rivalName={match.opponentCountryName ?? row.name} />
            </>
          )}
          summary={summary}
          footer={footer}
        />
      )
    }
    return (
      <KvExpansion
        key={sortKey}
        items={kvOrderExpansion([...row.matches].reverse(), matchValueOf(sortKey, flows))}
        itemKey={(match) => match.id}
        renderItem={line}
        top={kindsLine(row)}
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
    const rivalRow = (item: { row: GoalRow; cells: Cells }, index: number, keyPrefix: string, nested = false) => {
      const { row } = item
      const key = `${keyPrefix}:${row.key}`
      const open = openRow === key
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} data-goals-row={nested ? undefined : row.key} className={`${RIVAL_ROW_CLASS} ${nested ? 'md:pl-8' : ''}`} style={gridStyle}>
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

  function renderChart() {
    if (chartRows.length === 0) return <KvPanelMessage>{emptyText}</KvPanelMessage>
    const averages: [number, number] | null = totals.scoredMatches > 0 ? [totals.conceded / totals.scoredMatches, totals.scored / totals.scoredMatches] : null
    return (
      <RivalsBarsChart
        rows={chartRows}
        legend={CHART_LEGEND}
        title="Atak i obrona — gole Polski na mecz z rywalem"
        note={`${chartRows.length < CHART_SIZE ? 'Wszyscy rywale z listy' : `${CHART_SIZE} rywali z listy z największą liczbą meczów`} (filtry i przełączniki jak w tabeli) — z lewej gole stracone na mecz, z prawej zdobyte; przerywane linie — średnia całej listy.`}
        hint="rywal w tabeli"
        onSelect={selectChartRival}
        ariaLabel="Gole Polski na mecz z rywalami — zdobyte i stracone"
        valueWidth={[92, 12]}
        diverging={{
          averages,
          averageLabel: averages ? `Średnia listy: zdobyte ${pm(averages[1])}, stracone ${pm(averages[0])}` : 'Średnia listy',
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
        title="Gole Polski z rywalami"
        listTitle="Rywale"
        regionWords={RIVAL_WORDS}
        rowHeader={['Mecz', 'Wynik', 'Rozgrywki']}
        lastWidth="7rem"
        listName="lista meczów"
        offMapTitle="Rywale, których nie ma na mapie"
        offMapNote="Państwo bez następcy i bez kształtu na dzisiejszej mapie — liczone osobno"
        emptyNote={(fifa) => (fifa === 'POL' ? 'Polska — na mapie jej rywale' : `Polska nie grała z tym rywalem${filtered ? ' w zakresie filtrów' : ''}`)}
        ariaLabel="Mapa — gole Polski na mecz z rywalami"
      />
    )
  }

  function renderBody() {
    if (loading) return loading
    if (mapOn) return renderMap()
    if (chartOn) return renderChart()
    if (penaltiesView && !flowsReady) {
      return <KvPanelMessage>{flowsStatus === 'error' ? `Nie udało się wczytać przebiegu meczów (${flowsError ?? 'błąd'}). Odśwież stronę.` : 'Wczytywanie rzutów karnych…'}</KvPanelMessage>
    }
    return renderTable()
  }

  // --- Pasek „Pokaż” ---

  const minTitle = (count: string) => `Tylko rywale z więcej niż ${count} (z uwzględnieniem filtrów). Łączy się z każdym wyborem w „Pokaż”.`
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
      <KvViewBar<GoalsView>
        ariaLabel="Pokaż — bramki z rywalami"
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
      {chartOn ? <KvChartNameBar label="Atak i obrona" title="Gole Polski na mecz z rywalem: z prawej zdobyte, z lewej stracone; przerywane linie — średnia całej listy" /> : null}
      {renderBody()}
    </>
  ) : null

  return {
    stats,
    label: [viewLabel, kvPresentationLabel(presentation)].filter(Boolean).join(' · '),
    isDefault: view === 'all' && !toggleOn && presentation === 'table',
    content,
    decadesReason,
  }
}
