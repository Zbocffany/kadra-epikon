'use client'

// Kluby → Kartki (2026-12-28, tabela 9 punktów zaakceptowana przez użytkownika; bez widoku „Bez kartki”; „>1” — mecze,
// zmiana użytkownika tego samego dnia): kartki zawodników przy występach w kadrze według klubu z dnia meczu. Polska i Rywale. Moduł zakładki karty
// Kluby (PublicClubsV2), zbudowany jak ClubAgeTab: stan w adresie (`parseCardsUi` / `writeCardsUi`, zapisuje się tylko
// aktywna zakładka), pasek „Pokaż”, belki, tabele, ramka i wykresy. Filtry, szukaj i układ karty — PublicClubsV2. Dane —
// lib/public/clubs/cards.ts.
//
// - Tylko mecze od 31 maja 1970 r. (zasada, nie przełącznik — CARDS_SINCE_NOTE w dymkach ramki). Klub z dnia meczu.
//   Przełączniki: Polska — Polskie / Zagraniczne (kraj klubu w dniu meczu; wykluczają się), Rywale — Polskie; na
//   wykresach ich nie ma. „>1” — kluby z więcej niż jednym meczem (mecz z występem zawodnika klubu; decyzja użytkownika
//   2026-12-28 — wcześniej tego dnia zawodnicy; w latach / dekadach — w tym okresie). Szukaj — nazwa klubu, także dawna.
// - Wszystkie — klub · W kadrze: Zawodnicy · Występy · Kartki: Żółte · Na występ · Żółta/min · Czerwone: Razem ·
//   Bezpośr. · 2. żółta (kolumny Piłkarze → Kartki; na start ▼ Żółte). Żółte — z drugą żółtą; Na występ — kartki (żółte
//   i bezpośrednie czerwone) ÷ występy; Żółta/min — co ile minut żółta („nigdy” — bez żółtej; pierwsze kliknięcie —
//   najczęściej). Wg krajów (dzisiejszy kraj klubu) — Kluby zamiast Zawodników (tabela mieści się na ekranie 1280 px).
// - Wg lat / Wg dekad — W kadrze: Występy · Kartki: Żółte · Czerwone · Kartki na występ: Wszyscy · Kluby polskie ·
//   Zagraniczne; Rywale — Własny kraj · Spoza kraju. Kluby w rozwinięciu z liczbami z tego okresu.
// - Rozwinięcie klubu — ukarani zawodnicy od najwięcej kartek: lata, występy, ikony kartek (jak w Piłkarzach); pod nimi
//   „Bez kartki: N zawodników”; u rywali flaga reprezentacji; „Strona klubu →”.
// Ramka: Żółte · Czerwone · Na występ (w dymku — kluby polskie / zagraniczne; Rywale — własny kraj / spoza kraju).
// Telefon: klub, kolumna stała Występy i zmienna z „Według” (na start Żółte; w latach i dekadach — Na występ).
// Wykresy (ikonka; nowy widok zaczyna się od tabeli): Wg lat / Wg dekad — dwie linie kartek na występ (kluby polskie /
// zagraniczne; Rywale: własny kraj / spoza kraju), Wg lat z ☑ Wygładź i znacznikami turniejów; Wszystkie / Wg krajów —
// ClubCardsRateChart (20 klubów / krajów z największą liczbą występów, poziome słupki kartek na występ, przerywana
// średnia listy). Kliknięcie — tabela z tym okresem / klubem / krajem. Bez mapy.

import { Fragment, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { RedCardIcon, SecondYellowCardIcon, YellowCardIcon } from '@/components/icons'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import { KvDivider, type KvStatsItem } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron, KvExpansion, KvExpansionLink, kvGroupRowClass } from '@/components/kadra-v2/KadraV2Expand'
import { KvDecadeLegend, kvDecadeAttr, kvDecadesReason, kvDecadesRowsReason, kvPersonDecades } from '@/components/kadra-v2/KadraV2Decades'
import {
  KV_HEAD_HEIGHT,
  KV_ORDER_DATE,
  KV_RESPONSIVE_GRID,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvOrderLabels,
  type KvSortDir,
} from '@/components/kadra-v2/KadraV2Table'
import { keyboardToggle } from '@/components/matches/matchTableParts'
import type { CardsChartSeries, CardsChartSlot } from '@/components/matches/CardsCharts'
import type { CardRateRow } from '@/components/clubs/ClubCardsRateChart'
import { CLUB_WORDS, ClubNameCell, clubPlaceTooltip, countText, COUNTRY_WORDS, datesText, FormLoading, otherCountriesText, PhoneSummary } from '@/components/clubs/clubParts'
import type { ClubsDataStatus, ClubsModeData } from '@/components/clubs/PublicClubsV2'
import { formatDate } from '@/lib/matches/display'
import { anyCardMatch, CARDS_SINCE_NOTE, NO_CARD_MATCHES_MESSAGE } from '@/lib/public/cards'
import { clubAppearanceYears, NO_CLUB_GROUP, type ClubLocation } from '@/lib/public/clubs/clubs'
import {
  buildCardRows,
  cardRate,
  cardsOf,
  groupCardsByCountry,
  groupCardsByPeriod,
  minutesPerYellow,
  narrowCardPeriod,
  partRate,
  sumCardStats,
  type CardCountryGroup,
  type CardMode,
  type CardPart,
  type CardPeriodGroup,
  type CardRed,
  type CardStats,
  type ClubCardEntry,
  type ClubCardRow,
} from '@/lib/public/clubs/cards'
import { careerDecade, decadeOfYear } from '@/lib/public/decades'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { TournamentMarks } from '@/lib/public/matches/tournaments'
import { pooledSums, SMOOTH_LABEL, SMOOTH_RADIUS, SMOOTH_TITLE_SUFFIX, smoothToggleTitle, smoothYears } from '@/lib/public/smoothing'
import { displayName, POLISH_COLLATOR, shortDisplayName } from '@/lib/public/people'

// ---------------------------------------------------------------------------
// Stan w adresie
// ---------------------------------------------------------------------------

export type CardsView = 'all' | 'countries' | 'years' | 'decades'
export const CARDS_VIEWS: readonly CardsView[] = ['all', 'countries', 'years', 'decades']
// rate — kartki na występ; perYellow — co ile minut żółta; a / b — kartki na występ części podziału (Polska: kluby
// polskie / zagraniczne; Rywale: własny kraj / spoza kraju).
type StatKey = 'clubs' | 'players' | 'appearances' | 'yellow' | 'rate' | 'perYellow' | 'red' | 'redDirect' | 'redSecond' | 'a' | 'b'
// period — rok / dekada (Wg lat / Wg dekad).
type SortKey = 'period' | StatKey
const STAT_KEYS: readonly StatKey[] = ['clubs', 'players', 'appearances', 'yellow', 'rate', 'perYellow', 'red', 'redDirect', 'redSecond', 'a', 'b']
const SORT_KEYS: readonly SortKey[] = ['period', ...STAT_KEYS]
const RATE_KEYS: readonly StatKey[] = ['rate', 'a', 'b']

export type CardsUi = {
  view: CardsView
  sort: SortKey | null
  dir: KvSortDir
  // Telefon: statystyka w kolumnie zmiennej, gdy „Według” wskazuje kolumnę stałą albo rok (ostatnio wybrana).
  show: SortKey | null
  // „>1” — więcej niż jeden mecz (z występem zawodnika klubu).
  gt1: boolean
  loc: 'all' | ClubLocation
  as: 'table' | 'chart'
  // ☑ Wygładź na wykresie Wg lat (copilot-instructions §28).
  smooth: boolean
}

export const DEFAULT_CARDS_UI: CardsUi = { view: 'all', sort: null, dir: 'desc', show: null, gt1: false, loc: 'all', as: 'table', smooth: false }

function asSortKey(value: string | null): SortKey | null {
  return value && (SORT_KEYS as readonly string[]).includes(value) ? (value as SortKey) : null
}

const isPeriodView = (view: CardsView): view is 'years' | 'decades' => view === 'years' || view === 'decades'

export function parseCardsUi(params: URLSearchParams): CardsUi {
  const rawView = params.get('view')
  const loc = params.get('loc')
  return {
    view: CARDS_VIEWS.find((view) => view === rawView) ?? 'all',
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    gt1: params.get('min') === '1',
    loc: loc === 'pl' ? 'polish' : loc === 'foreign' ? 'foreign' : 'all',
    as: params.get('as') === 'chart' ? 'chart' : 'table',
    smooth: params.get('smooth') === '1',
  }
}

export function writeCardsUi(params: URLSearchParams, state: CardsUi) {
  if (state.view !== 'all') params.set('view', state.view)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  if (state.show) params.set('show', state.show)
  if (state.gt1) params.set('min', '1')
  // Polskie / Zagraniczne zostają w adresie także na wykresie (nie działają na nim, wracają z tabelą) — jak w Wieku.
  if (state.loc !== 'all') params.set('loc', state.loc === 'polish' ? 'pl' : 'foreign')
  if (state.as === 'chart') {
    params.set('as', 'chart')
    if (state.smooth && state.view === 'years') params.set('smooth', '1')
  }
}

// ---------------------------------------------------------------------------
// Podział: Polska — kluby polskie / zagraniczne; Rywale — klub z kraju reprezentacji zawodnika / spoza kraju
// ---------------------------------------------------------------------------

type Parts = {
  // Nagłówki kolumn, ramka, telefon, „Według”, dymki i legenda wykresu.
  a: string
  b: string
  aPhone: string
  bPhone: string
  aSort: string
  bSort: string
  aTitle: string
  bTitle: string
  aLine: string
  bLine: string
}

const RATE_NOTE = 'kartki (żółte z drugą żółtą i bezpośrednie czerwone) ÷ występy'

const POLAND_PARTS: Parts = {
  a: 'Kluby polskie',
  b: 'Zagraniczne',
  aPhone: 'Kl. pol.',
  bPhone: 'Zagr.',
  aSort: 'Kartki na występ — kluby polskie',
  bSort: 'Kartki na występ — kluby zagraniczne',
  aTitle: `Kartki na występ zawodników klubów polskich (kraj klubu w dniu meczu): ${RATE_NOTE}`,
  bTitle: `Kartki na występ zawodników klubów zagranicznych (kraj klubu w dniu meczu): ${RATE_NOTE}`,
  aLine: 'Kluby polskie',
  bLine: 'Kluby zagraniczne',
}

const RIVAL_PARTS: Parts = {
  a: 'Własny kraj',
  b: 'Spoza kraju',
  aPhone: 'Wł. kraj',
  bPhone: 'Spoza',
  aSort: 'Kartki na występ — własny kraj',
  bSort: 'Kartki na występ — spoza kraju',
  aTitle: `Kartki na występ zawodników z klubów z kraju ich reprezentacji (np. Niemiec z klubu niemieckiego): ${RATE_NOTE}`,
  bTitle: `Kartki na występ zawodników z klubów spoza kraju ich reprezentacji (np. Niemiec z klubu angielskiego): ${RATE_NOTE}`,
  aLine: 'Z klubów z własnego kraju',
  bLine: 'Z klubów spoza kraju',
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: kreski w belce i w wierszach stoją w tych samych miejscach)
// ---------------------------------------------------------------------------

type Column = KvHeadColumn & { key: StatKey; width: string }
type Section = { label?: string; columns: Column[] }

// Grupy belki: W kadrze · Kartki · Czerwone; w latach i dekadach — W kadrze · Kartki · Kartki na występ.
function sectionsOf(view: CardsView, mode: CardMode, parts: Parts): Section[] {
  const poland = mode === 'poland'
  const appearances: Column = {
    key: 'appearances',
    label: 'Występy',
    title: `Występy ${poland ? 'reprezentantów Polski' : 'zawodników rywali w meczach z Polską'} jako graczy klubu (klub z dnia meczu; zawodnik z trzema meczami to trzy występy), od 31 maja 1970 r.`,
    width: '4.5rem',
    filters: 'applied',
  }
  const yellow: Column = { key: 'yellow', label: 'Żółte', title: 'Żółte kartki — wszystkie, także druga żółta (jak w Piłkarzach)', width: '3.75rem', filters: 'applied' }
  if (isPeriodView(view)) {
    return [
      { label: 'W kadrze', columns: [appearances] },
      { label: 'Kartki', columns: [yellow, { key: 'red', label: 'Czerwone', title: 'Czerwone kartki — bezpośrednie i za drugą żółtą (kto i kiedy — w dymku liczby)', width: '5rem', filters: 'applied' }] },
      {
        label: 'Kartki na występ',
        columns: [
          { key: 'rate', label: 'Wszyscy', title: `Kartki na występ wszystkich zawodników: ${RATE_NOTE}`, width: '4.75rem', filters: 'applied' },
          { key: 'a', label: parts.a, title: parts.aTitle, width: '6.5rem', filters: 'applied' },
          { key: 'b', label: parts.b, title: parts.bTitle, width: '6rem', filters: 'applied' },
        ],
      },
    ]
  }
  const first: Column = view === 'countries'
    ? { key: 'clubs', label: 'Kluby', title: 'Kluby z tego kraju na liście (z uwzględnieniem przełączników, „>1” i wyszukiwarki); zawodnicy — w dymku Występów', width: '4.25rem', filters: 'applied' }
    : { key: 'players', label: 'Zawodnicy', title: `${poland ? 'Reprezentanci Polski' : 'Zawodnicy rywali Polski'} z klubu — z co najmniej jednym występem od 1970 r. (bez powtórzeń; klub z dnia meczu); ukarani — w dymku liczby`, width: '5.25rem', filters: 'applied' }
  return [
    { label: 'W kadrze', columns: [first, appearances] },
    {
      label: 'Kartki',
      columns: [
        yellow,
        { key: 'rate', label: 'Na występ', title: `Kartki na występ: ${RATE_NOTE}`, width: '5.25rem', filters: 'applied' },
        { key: 'perYellow', label: 'Żółta/min', title: 'Co ile rozegranych minut żółta kartka (minuty ÷ żółte); „nigdy” — bez żółtej kartki', width: '5.25rem', filters: 'applied' },
      ],
    },
    {
      label: 'Czerwone',
      columns: [
        { key: 'red', label: 'Razem', title: 'Czerwone kartki — bezpośrednie i za drugą żółtą (kto i kiedy — w dymku liczby)', width: '4rem', filters: 'applied' },
        { key: 'redDirect', label: 'Bezpośr.', title: 'Czerwone kartki bezpośrednie', width: '4.75rem', filters: 'applied' },
        { key: 'redSecond', label: '2. żółta', title: 'Czerwone kartki za drugą żółtą', width: '4.5rem', filters: 'applied' },
      ],
    },
  ]
}

const MOBILE_COL = '4.25rem'
// Nazwa klubu: Wszystkie i Wg krajów — 12rem (osiem kolumn mieści się na ekranie 1280 px); w latach i dekadach wiersz
// to rok, a kluby są w rozwinięciu — 11rem.
const nameMinOf = (view: CardsView) => (isPeriodView(view) ? 11 : 12)

function phoneLabels(parts: Parts): Record<StatKey, string> {
  return { clubs: 'Kluby', players: 'Zawodnicy', appearances: 'Występy', yellow: 'Żółte', rate: 'Na wyst.', perYellow: 'Żółta/min', red: 'Czerw.', redDirect: 'Bezpośr.', redSecond: '2. żółta', a: parts.aPhone, b: parts.bPhone }
}
// „Według” (telefon) i liczby nad rozwinięciem — pełne nazwy.
function sortLabels(parts: Parts): Record<StatKey, string> {
  return {
    clubs: 'Kluby',
    players: 'Zawodnicy',
    appearances: 'Występy',
    yellow: 'Żółte',
    rate: 'Kartki na występ',
    perYellow: 'Żółta/min (co ile minut żółta)',
    red: 'Czerwone',
    redDirect: 'Czerwone bezpośrednie',
    redSecond: 'Czerwone za drugą żółtą',
    a: parts.aSort,
    b: parts.bSort,
  }
}
// Żółta/min: więcej minut = rzadziej; pierwsze kliknięcie — rosnąco („najczęściej”, jak w Piłkarzach).
const FREQUENCY_ORDER: KvOrderLabels = { desc: 'najrzadziej', asc: 'najczęściej' }
const firstDirOf = (key: SortKey): KvSortDir => (key === 'perYellow' ? 'asc' : 'desc')
const ROW_CLASS = `kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4`

// ---------------------------------------------------------------------------
// Liczby
// ---------------------------------------------------------------------------

const APPEARANCE_WORDS = ['występ', 'występy', 'występów'] as const
const PLAYER_WORDS = ['zawodnik', 'zawodnicy', 'zawodników'] as const
const CARD_WORDS = ['kartka', 'kartki', 'kartek'] as const
const NEVER = Number.POSITIVE_INFINITY

const rateText = (value: number | null) => (value === null ? '–' : value.toFixed(2).replace('.', ','))
const inAppearances = (n: number) => `${formatNumber(n)} ${n === 1 ? 'występie' : 'występach'}`

// „66 kartek w 852 występach — średnio co 13 występów”; bez kartki — „Bez kartki w 42 występach”.
function rateSentence(cards: number, appearances: number): string {
  if (appearances === 0) return `${countText(cards, CARD_WORDS)} — bez występu (kartka na ławce)`
  if (cards === 0) return `Bez kartki w ${inAppearances(appearances)}`
  const every = Math.round(appearances / cards)
  const often = every <= 1 ? 'średnio w każdym występie' : `średnio co ${countText(every, APPEARANCE_WORDS)}`
  return `${countText(cards, CARD_WORDS)} w ${inAppearances(appearances)} — ${often}`
}

function namesList(names: readonly string[], limit = 8): string {
  if (names.length <= limit) return names.join(', ')
  const rest = names.length - limit
  return `${names.slice(0, limit).join(', ')} i ${rest} ${pluralPl(rest, 'inna', 'inne', 'innych')}`
}

// Liczby wiersza: klub (jego zawodnicy) albo grupa — kraj, rok, dekada (kluby grupy). Kluby — tylko w wierszu grupy.
type Cells = {
  kind: 'club' | 'group'
  stats: CardStats
  players: number
  clubs: number | null
  first: PublicMatch
  last: PublicMatch
  rows: readonly ClubCardRow[]
  punished: readonly ClubCardEntry[]
  reds: readonly CardRed[]
  // Mecze z występem zawodnika klubu (tylko wiersz klubu).
  matches: number
}
// Kolumny podziału w tabeli (lata, dekady) — wtedy dymek Na występ nie powtarza podziału.
type Ctx = { parts: Parts; split: boolean }

const clubCells = (row: ClubCardRow): Cells => ({ kind: 'club', stats: row.stats, players: row.playerIds.size, clubs: null, first: row.first, last: row.last, rows: [], punished: row.punished, reds: row.reds, matches: row.matches })
const groupCells = (group: CardCountryGroup | CardPeriodGroup): Cells => ({
  kind: 'group',
  stats: group.stats,
  players: group.players,
  clubs: group.rows.length,
  first: group.first,
  last: group.last,
  rows: group.rows,
  punished: [],
  reds: group.reds,
  matches: 0,
})

function cellValue(cells: Cells, key: StatKey): number | null {
  const { stats } = cells
  switch (key) {
    case 'clubs': return cells.clubs
    case 'players': return cells.players
    case 'appearances': return stats.appearances
    case 'yellow': return stats.yellow
    case 'rate': return cardRate(stats)
    case 'perYellow': return minutesPerYellow(stats)
    case 'red': return stats.red
    case 'redDirect': return stats.redDirect
    case 'redSecond': return stats.redSecond
    case 'a': return partRate(stats.a)
    case 'b': return partRate(stats.b)
  }
}

// Bez wartości („–”, pusta komórka) — zawsze na końcu; „nigdy” między sobą — po minutach (jak w Piłkarzach); równe —
// więcej występów wyżej.
function compareCells(a: Cells, b: Cells, key: StatKey, dir: KvSortDir): number {
  const va = cellValue(a, key)
  const vb = cellValue(b, key)
  const factor = dir === 'desc' ? -1 : 1
  if (va === null || vb === null) return va === vb ? b.stats.appearances - a.stats.appearances : va === null ? 1 : -1
  if (va === vb) return (va === NEVER ? factor * (a.stats.minutes - b.stats.minutes) : 0) || b.stats.appearances - a.stats.appearances
  return factor * (va < vb ? -1 : 1)
}

function sortCardRows(rows: ClubCardRow[], key: StatKey, dir: KvSortDir): ClubCardRow[] {
  return rows.sort((a, b) => compareCells(clubCells(a), clubCells(b), key, dir) || POLISH_COLLATOR.compare(a.club.name, b.club.name))
}

function cellText(cells: Cells, key: StatKey): string {
  if (key === 'clubs') return cells.clubs === null ? '' : formatNumber(cells.clubs)
  const value = cellValue(cells, key)
  // Klub bez jednej z części podziału (np. klub polski w kolumnie Zagraniczne) — pusta komórka; grupa — „–”.
  if (value === null) return cells.kind === 'club' && (key === 'a' || key === 'b') ? '' : '–'
  if ((RATE_KEYS as readonly string[]).includes(key)) return rateText(value)
  if (key === 'perYellow') return value === NEVER ? 'nigdy' : formatNumber(Math.round(value))
  return formatNumber(value)
}

function partSentence(label: string, part: CardPart): string {
  return `${label}: ${part.appearances > 0 ? `${rateText(partRate(part))} — ${rateSentence(part.cards, part.appearances).replace(/^./, (c) => c.toLocaleLowerCase('pl'))}` : '–'}`
}

// Czerwona w dymku: zawodnik, mecz, data; w grupie — także klub.
function redLine(red: CardRed, withClub: boolean): string {
  return `${shortDisplayName(red.player)} — ${red.match.homeTeamName} – ${red.match.awayTeamName}, ${formatDate(red.match.date)}${red.second ? ' (druga żółta)' : ''}${withClub ? ` · ${red.club.name}` : ''}`
}

function redsTooltip(cells: Cells, filter: (red: CardRed) => boolean, heading: string): string | undefined {
  const reds = cells.reds.filter(filter)
  if (reds.length === 0) return undefined
  const limit = 8
  const lines = reds.slice(0, limit).map((red) => redLine(red, cells.kind === 'group'))
  if (reds.length > limit) lines.push(`i ${reds.length - limit} ${pluralPl(reds.length - limit, 'inna', 'inne', 'innych')}`)
  return `${heading}:\n${lines.join('\n')}`
}

function cellTooltip(cells: Cells, key: StatKey, ctx: Ctx): string | undefined {
  const { stats } = cells
  const { parts } = ctx
  switch (key) {
    case 'clubs': {
      const top = cells.rows.filter((row) => cardsOf(row.stats) > 0).sort((a, b) => cardsOf(b.stats) - cardsOf(a.stats)).slice(0, 5).map((row) => `${row.club.name} ${cardsOf(row.stats)}`)
      return top.length > 0 ? `Najwięcej kartek: ${namesList(top, 5)}` : undefined
    }
    case 'players': {
      if (cells.kind === 'club') {
        const punished = cells.punished.filter((entry) => entry.appearances > 0).length
        const top = cells.punished.slice(0, 6).map((entry) => `${shortDisplayName(entry.player)} ${entry.cards}`)
        return [`Z kartką: ${formatNumber(punished)} z ${countText(cells.players, PLAYER_WORDS)}`, top.length > 0 ? `Najwięcej kartek: ${namesList(top, 6)}` : null].filter(Boolean).join('\n')
      }
      return `Zawodnicy bez powtórzeń: ${formatNumber(cells.players)}`
    }
    case 'appearances':
      return [
        `Występy (wg filtrów, od 31 maja 1970 r.): ${formatNumber(stats.appearances)} — ${datesText(cells.first, cells.last)}`,
        `Minuty na boisku: ${formatNumber(stats.minutes)}`,
        cells.kind === 'club' ? `Mecze z zawodnikiem klubu: ${formatNumber(cells.matches)}` : null,
        cells.kind === 'group' ? `Zawodnicy bez powtórzeń: ${formatNumber(cells.players)}` : null,
      ].filter(Boolean).join('\n')
    case 'yellow':
      return stats.yellow > 0
        ? `Żółte kartki: ${formatNumber(stats.yellow)}${stats.redSecond > 0 ? ` — w tym druga żółta (i czerwona): ${formatNumber(stats.redSecond)}` : ''}`
        : undefined
    case 'rate': {
      const a = partRate(stats.a)
      const b = partRate(stats.b)
      return [
        rateSentence(cardsOf(stats), stats.appearances),
        !ctx.split && a !== null && b !== null ? `${parts.aLine}: ${rateText(a)} · ${parts.bLine.toLocaleLowerCase('pl')}: ${rateText(b)}` : null,
        'Kartki = żółte (z drugą żółtą) i bezpośrednie czerwone',
      ].filter(Boolean).join('\n')
    }
    case 'perYellow': {
      const value = minutesPerYellow(stats)
      if (value === null) return undefined
      if (value === NEVER) return `Bez żółtej kartki — ${formatNumber(stats.minutes)} min na boisku`
      return `Co ${formatNumber(Math.round(value))} minut żółta kartka (${formatNumber(stats.minutes)} min na boisku ÷ ${formatNumber(stats.yellow)} żółtych)`
    }
    case 'red': return redsTooltip(cells, () => true, 'Czerwone kartki')
    case 'redDirect': return redsTooltip(cells, (red) => !red.second, 'Bezpośrednie czerwone')
    case 'redSecond': return redsTooltip(cells, (red) => red.second, 'Czerwone za drugą żółtą')
    case 'a':
    case 'b': {
      const part = stats[key]
      return part.appearances > 0 ? partSentence(key === 'a' ? parts.aLine : parts.bLine, part) : undefined
    }
  }
}

function clubMatches(club: ClubCardRow['club'], query: string): boolean {
  return !query || club.searchNames.some((name) => normalizeText(name).includes(query))
}

const keepRow = (row: ClubCardRow, query: string, gt1: boolean) => clubMatches(row.club, query) && (!gt1 || row.matches > 1)

// Wykres słupków: 20 z największą liczbą występów, od najczęściej karanych.
const RATE_TOP = 20

// Klucz „Pokaż więcej” bez formy (as, smooth): po kliknięciu wykresu tabela pokazuje tyle wierszy, ile trzeba do
// otwartego klubu (adres z formą „Wykres” i bez niej to ta sama lista).
function listKeyOf(key: string): string {
  const [path, search = ''] = key.split('?')
  const params = new URLSearchParams(search)
  params.delete('as')
  params.delete('smooth')
  const rest = params.toString()
  return rest ? `${path}?${rest}` : path
}
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

// ---------------------------------------------------------------------------
// Widoki, wykresy
// ---------------------------------------------------------------------------

function viewOptions(mode: CardMode): ReadonlyArray<{ key: CardsView; label: string; title: string }> {
  const split = mode === 'poland' ? 'kluby polskie a zagraniczne' : 'zawodnicy z klubów z własnego kraju a spoza kraju'
  return [
    { key: 'all', label: 'Wszystkie', title: 'Kluby i kartki ich zawodników: żółte, kartki na występ, co ile minut żółta, czerwone; rozwinięcie — ukarani zawodnicy klubu' },
    { key: 'countries', label: 'Wg krajów', title: 'Kraje klubów (obecny kraj miasta klubu) — po rozwinięciu kluby z tego kraju' },
    { key: 'years', label: 'Wg lat', title: `Kartki na występ w kolejnych latach — ${split}; po rozwinięciu kluby z występami z tego roku (liczby klubu z tego roku)` },
    { key: 'decades', label: 'Wg dekad', title: `Kartki na występ w kolejnych dekadach — ${split}; po rozwinięciu kluby z występami z tej dekady` },
  ]
}
const VIEW_LABELS: Record<CardsView, string> = { all: 'Wszystkie', countries: 'Wg krajów', years: 'Wg lat', decades: 'Wg dekad' }
const LOCATION_LABELS: Record<ClubLocation, string> = { polish: 'Polskie', foreign: 'Zagraniczne' }

const RATE_CHART_TITLE = 'kartki na występ w 20 klubach z największą liczbą występów (słupki)'
const COUNTRY_CHART_TITLE = 'kartki na występ według krajów klubów (20 krajów z największą liczbą występów; słupki)'
const periodChartTitle = (mode: CardMode) => (mode === 'poland'
  ? 'kartki na występ zawodników klubów polskich i zagranicznych w kolejnych latach / dekadach'
  : 'kartki na występ zawodników rywali z klubów z własnego kraju i spoza kraju w kolejnych latach / dekadach')

const A_COLOR = 'var(--kv-chart-home)'
const B_COLOR = 'var(--kv-chart-away)'
function seriesOf(mode: CardMode): CardsChartSeries[] {
  const [a, b] = mode === 'poland' ? ['Kluby polskie', 'Kluby zagraniczne'] : ['Klub z własnego kraju', 'Klub spoza kraju']
  return [{ label: a, color: A_COLOR }, { label: b, color: B_COLOR }]
}

const CHART_LOADING = () => <FormLoading text="Wczytywanie wykresu…" />
const CardsBarsChart = dynamic(() => import('@/components/matches/CardsCharts').then((module) => module.CardsBarsChart), { ssr: false, loading: CHART_LOADING })
const ClubCardsRateChart = dynamic(() => import('@/components/clubs/ClubCardsRateChart'), { ssr: false, loading: CHART_LOADING })

// ---------------------------------------------------------------------------
// Rozwinięcie: ukarani zawodnicy klubu
// ---------------------------------------------------------------------------

function Counted({ count, icon, title }: { count: number; icon: ReactNode; title: string }) {
  if (count <= 0) return null
  return (
    <span className="inline-flex items-center gap-0.5" data-tooltip={title}>
      {icon}
      <span>{count}</span>
    </span>
  )
}

// Zawodnik w rozwinięciu klubu: nazwisko (telefon: inicjał imienia), u rywali flaga reprezentacji, lata, występy (tylko
// komputer) i ikony kartek (żółta, druga żółta, bezpośrednia czerwona — jak w Piłkarzach).
function CardLine({ entry, basePath, rivals }: { entry: ClubCardEntry; basePath: string; rivals: boolean }) {
  const { player } = entry
  return (
    <SmartPrefetchLink
      href={`${basePath}/${player.id}`}
      className="kv-row grid grid-cols-[minmax(0,1fr)_6.5rem_7.5rem_8.5rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-2 max-md:px-2"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate font-semibold">
          <span className="md:hidden">{shortDisplayName(player)}</span>
          <span className="max-md:hidden">{displayName(player)}</span>
          {player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
        </span>
        {rivals && entry.team ? (
          <span className="shrink-0" data-tooltip={`Reprezentacja: ${entry.team.name}`}>
            <CountryFlag fifaCode={entry.team.fifa} countryName={entry.team.name} glossy className="h-[12px] w-[18px] md:h-[14px] md:w-[21px]" />
          </span>
        ) : null}
      </span>
      <span className="text-right text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={`Mecze jako gracz klubu (wg filtrów, od 1970 r.):\n${datesText(entry.first, entry.last)}`}>
        ({formatYearRange(entry.first.year, entry.last.year)})
      </span>
      <span className="text-right tabular-nums text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={entry.appearances === 0 ? 'Kartka na ławce — bez występu jako gracz klubu' : undefined}>
        {entry.appearances === 0 ? 'ławka' : countText(entry.appearances, APPEARANCE_WORDS)}
      </span>
      <span className="flex items-center justify-end gap-2 font-semibold tabular-nums text-[var(--kv-text)]">
        <Counted count={entry.yellowFirst} icon={<YellowCardIcon className="h-4 w-4" />} title="Żółta kartka" />
        <Counted count={entry.secondYellow} icon={<SecondYellowCardIcon className="h-4 w-4" />} title="Czerwona kartka za drugą żółtą" />
        <Counted count={entry.redDirect} icon={<RedCardIcon className="h-4 w-4" />} title="Czerwona kartka" />
      </span>
    </SmartPrefetchLink>
  )
}

// ---------------------------------------------------------------------------
// Zakładka
// ---------------------------------------------------------------------------

type CardsTabStats = [KvStatsItem, KvStatsItem, KvStatsItem]
type CellsOf<G> = { group: G; cells: Cells }

type CardsTabProps = {
  active: boolean
  mode: CardMode
  data: ClubsModeData | null
  status: ClubsDataStatus
  // Maska filtrów karty (mecze w zakresie).
  allowed: Uint8Array
  // Szukaj (znormalizowane): nazwa klubu, także dawna.
  query: string
  state: CardsUi
  onChange: (patch: Partial<CardsUi>, push?: boolean) => void
  decades: boolean
  // Lata turniejów — znaczniki pod osią wykresu Wg lat (tylko Polska).
  marks: TournamentMarks | null
  // Strony zawodników.
  basePath: string
  resetKey: string
}

export function useClubCardsTab({
  active,
  mode,
  data,
  status,
  allowed,
  query,
  state,
  onChange,
  decades,
  marks,
  basePath,
  resetKey,
}: CardsTabProps): { stats: CardsTabStats; label: string; isDefault: boolean; content: ReactNode; decadesReason: string | undefined; decadesMeaning: string } {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [openRow, setOpenRow] = useState<string | null>(null)
  const listKey = listKeyOf(resetKey)
  const [page, setPage] = useState({ key: listKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === listKey ? page.count : KV_PAGE_SIZE

  const poland = mode === 'poland'
  const parts = poland ? POLAND_PARTS : RIVAL_PARTS
  const view = state.view
  const periodView = isPeriodView(view)
  const unit = view === 'decades' ? 'decade' : 'year'
  const presentation: KvPresentation = state.as === 'chart' ? 'chart' : 'table'
  const chartOn = presentation === 'chart'
  // Polskie / Zagraniczne — Polska; Rywale — tylko Polskie. Na wykresie bez przełączników (wykres pokazuje obie części).
  const location: ClubLocation | null = chartOn || state.loc === 'all' ? null : poland ? state.loc : state.loc === 'polish' ? 'polish' : null
  const gt1 = state.gt1
  const toggleOn = gt1 || location !== null
  const smoothAvailable = chartOn && view === 'years'
  const smoothOn = smoothAvailable && state.smooth

  // --- Dane ---

  const cardMatches = useMemo(() => (active && data ? anyCardMatch(data.matches, allowed) : true), [active, data, allowed])
  const allRows = useMemo(() => (active && data ? buildCardRows(data.players, data.clubs, allowed, mode, location) : []), [active, data, allowed, mode, location])
  const listRows = useMemo(() => allRows.filter((row) => keepRow(row, query, gt1)), [allRows, query, gt1])
  const ctx = useMemo<Ctx>(() => ({ parts, split: periodView }), [parts, periodView])

  // --- Sortowanie ---

  const sections = sectionsOf(view, mode, parts)
  const columns = sections.flatMap((section) => section.columns)
  const sortKeys: readonly SortKey[] = periodView ? ['period', ...columns.map((column) => column.key)] : columns.map((column) => column.key)
  const defaultSort: SortKey = periodView ? 'period' : 'yellow'
  const requestedSort = state.sort && sortKeys.includes(state.sort) ? state.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSort
  const sortDir: KvSortDir = requestedSort ? state.dir : 'desc'
  const statKey: StatKey = sortKey === 'period' ? 'appearances' : sortKey
  // Telefon: kolumna stała Występy i zmienna (na start Żółte; w latach i dekadach — Na występ).
  const fixedKey: StatKey = 'appearances'
  const defaultVariable: StatKey = periodView ? 'rate' : 'yellow'
  const variableKey: StatKey = sortKey !== fixedKey && sortKey !== 'period'
    ? sortKey
    : state.show && state.show !== 'period' && state.show !== fixedKey && sortKeys.includes(state.show) ? state.show : defaultVariable
  const mobileKeys: StatKey[] = [fixedKey, variableKey]
  const PHONE_LABELS = phoneLabels(parts)
  const SORT_LABELS = sortLabels(parts)

  // --- Wiersze ---

  const clubRows = useMemo(() => (view === 'all' ? sortCardRows([...listRows], statKey, sortDir) : []), [view, listRows, statKey, sortDir])

  // „Bez klubu” zawsze na końcu — to nie kraj.
  const countryGroups = useMemo<Array<CellsOf<CardCountryGroup>>>(() => {
    if (view !== 'countries') return []
    return groupCardsByCountry(listRows)
      .map((group) => {
        const rows = sortCardRows([...group.rows], statKey, sortDir)
        return { group: { ...group, rows }, cells: groupCells(group) }
      })
      .sort((a, b) =>
        Number(a.group.key === NO_CLUB_GROUP) - Number(b.group.key === NO_CLUB_GROUP)
        || compareCells(a.cells, b.cells, statKey, sortDir)
        || POLISH_COLLATOR.compare(a.group.label, b.group.label))
  }, [view, listRows, statKey, sortDir])

  const periodGroups = useMemo<Array<CellsOf<CardPeriodGroup>>>(() => {
    if (!periodView || !active || !data) return []
    const result: Array<CellsOf<CardPeriodGroup>> = []
    for (const group of groupCardsByPeriod(data.players, data.clubs, allowed, mode, location, unit)) {
      const narrowed = narrowCardPeriod(group, (row) => keepRow(row, query, gt1))
      if (!narrowed) continue
      const rows = sortCardRows([...narrowed.rows], statKey, sortDir)
      result.push({ group: { ...narrowed, rows }, cells: groupCells(narrowed) })
    }
    return result.sort((a, b) =>
      (sortKey === 'period' ? (sortDir === 'desc' ? b.group.start - a.group.start : a.group.start - b.group.start) : compareCells(a.cells, b.cells, statKey, sortDir))
      || b.group.start - a.group.start)
  }, [periodView, active, data, allowed, mode, location, unit, query, gt1, sortKey, statKey, sortDir])

  // --- Dekady: klub — dekada, w której jego zawodnicy rozegrali najwięcej meczów (wszystkie mecze, bez filtrów) ---

  const clubMeaning = kvPersonDecades(`zawodnicy klubu rozegrali najwięcej meczów ${poland ? 'w reprezentacji' : 'przeciw Polsce'}`)
  const decadesReason = kvDecadesReason(presentation) ?? (view === 'countries' ? kvDecadesRowsReason('kraje klubów') : undefined)
  const decadesMeaning = periodView ? `${view === 'years' ? 'dekada roku wiersza' : 'dekada wiersza'}; kluby w rozwinięciu — ${clubMeaning}` : clubMeaning
  const decadesOn = decades && !decadesReason
  const clubDecades = useMemo(() => {
    const result = new Map<string, number>()
    if (!decadesOn || !data) return result
    for (const [clubId, years] of clubAppearanceYears(data.players, data.clubs)) {
      const decade = careerDecade(years)
      if (decade !== null) result.set(clubId, decade)
    }
    return result
  }, [decadesOn, data])

  // --- Ramka ---

  const stats = useMemo<CardsTabStats>(() => {
    const { stats: sum } = sumCardStats(listRows)
    const scope = '(z uwzględnieniem przełączników, „>1” i wyszukiwarki)'
    return [
      {
        value: formatNumber(sum.yellow),
        label: 'Żółte',
        title: `Żółte kartki zawodników klubów z listy — także druga żółta ${scope}. ${CARDS_SINCE_NOTE}`,
        filters: 'applied',
      },
      {
        value: formatNumber(sum.red),
        label: 'Czerwone',
        title: `Czerwone kartki zawodników klubów z listy: bezpośrednie ${formatNumber(sum.redDirect)} · za drugą żółtą ${formatNumber(sum.redSecond)} ${scope}. ${CARDS_SINCE_NOTE}`,
        filters: 'applied',
      },
      {
        value: rateText(cardRate(sum)),
        label: 'Na występ',
        title: [
          `Kartki na występ (${RATE_NOTE}): ${rateSentence(cardsOf(sum), sum.appearances).replace(/^./, (c) => c.toLocaleLowerCase('pl'))}`,
          `${parts.aLine}: ${rateText(partRate(sum.a))} · ${parts.bLine.toLocaleLowerCase('pl')}: ${rateText(partRate(sum.b))}`,
          CARDS_SINCE_NOTE,
        ].join('\n'),
        filters: 'applied',
      },
    ]
  }, [listRows, parts])

  // --- Wykresy ---

  // Wg lat / Wg dekad: dwie części podziału; lata bez występów — puste miejsce. Oś od zera do najwyższej liczby samych
  // okresów (Wygładź zmienia linie, nie oś).
  const periodChart = useMemo(() => {
    if (!chartOn || !periodView || periodGroups.length === 0) return null
    const decade = unit === 'decade'
    const byStart = new Map(periodGroups.map(({ group }) => [group.start, group]))
    const starts = [...byStart.keys()]
    const pooled = smoothOn
      ? pooledSums(periodGroups.map(({ group }) => ({ at: group.start, sums: { ac: group.stats.a.cards, an: group.stats.a.appearances, bc: group.stats.b.cards, bn: group.stats.b.appearances } })), SMOOTH_RADIUS)
      : null
    const scale: number[] = []
    const slots: CardsChartSlot[] = []
    const partLine = (label: string, part: CardPart) => `${label}: ${part.appearances > 0 ? `${rateText(partRate(part))} (${countText(part.cards, CARD_WORDS)}, ${countText(part.appearances, APPEARANCE_WORDS)})` : '–'}`
    for (let start = Math.min(...starts); start <= Math.max(...starts); start += decade ? 10 : 1) {
      const group = byStart.get(start)
      const ownA = group ? partRate(group.stats.a) : null
      const ownB = group ? partRate(group.stats.b) : null
      for (const value of [ownA, ownB]) if (value !== null) scale.push(value)
      const window = group ? pooled?.get(start) : undefined
      const smooth = window
        ? {
            a: window.sums.an > 0 ? window.sums.ac / window.sums.an : null,
            b: window.sums.bn > 0 ? window.sums.bc / window.sums.bn : null,
            years: smoothYears(window.from, window.to),
          }
        : null
      const own = group
        ? [
            partLine(parts.aLine, group.stats.a),
            partLine(parts.bLine, group.stats.b),
            `Wszyscy: ${rateText(cardRate(group.stats))} · żółte ${formatNumber(group.stats.yellow)} · czerwone ${formatNumber(group.stats.red)}`,
          ]
        : ['Brak występów']
      slots.push({
        id: String(start),
        label: decade ? `${start}–${start + 9}` : String(start),
        short: decade ? `${String(start).slice(2)}–${String(start + 9).slice(2)}` : undefined,
        note: decade ? countText(group?.stats.appearances ?? 0, APPEARANCE_WORDS) : undefined,
        noteShort: decade ? formatNumber(group?.stats.appearances ?? 0) : undefined,
        a: smooth ? smooth.a : ownA,
        b: smooth ? smooth.b : ownB,
        lines: smooth
          ? [`Wygładzone (${smooth.years}): ${parts.aLine.toLocaleLowerCase('pl')} ${rateText(smooth.a)} · ${parts.bLine.toLocaleLowerCase('pl')} ${rateText(smooth.b)}`, 'W samym roku:', ...own]
          : own,
        selectable: group !== undefined,
      })
    }
    return { decade, slots, scaleMax: scale.length ? Math.max(...scale) : null }
  }, [chartOn, periodView, periodGroups, unit, smoothOn, parts])

  // Wszystkie / Wg krajów: 20 z największą liczbą występów, od najczęściej karanych.
  const rateChart = useMemo(() => {
    if (!chartOn || periodView || !active || !data) return null
    const rowOf = (id: string, name: string, cells: Cells, extra: string): CardRateRow | null => {
      const value = cardRate(cells.stats)
      if (value === null) return null
      return {
        id,
        name: clip(name, 30),
        short: clip(name, 16),
        value,
        lines: [
          `Kartki na występ: ${rateText(value)}`,
          rateSentence(cardsOf(cells.stats), cells.stats.appearances),
          `Żółte ${formatNumber(cells.stats.yellow)} · czerwone ${formatNumber(cells.stats.red)}`,
          extra,
        ],
      }
    }
    const pick = <T,>(items: T[], appearances: (item: T) => number) => items.sort((a, b) => appearances(b) - appearances(a)).slice(0, RATE_TOP)
    let rows: CardRateRow[]
    if (view === 'countries') {
      rows = pick(groupCardsByCountry(listRows).filter((group) => group.stats.appearances > 0), (group) => group.stats.appearances)
        .map((group) => rowOf(`country:${group.key}`, group.label, groupCells(group), `${countText(group.rows.length, CLUB_WORDS)} · ${countText(group.players, PLAYER_WORDS)}`))
        .filter((row): row is CardRateRow => row !== null)
    } else {
      rows = pick(listRows.filter((row) => row.stats.appearances > 0), (row) => row.stats.appearances)
        .map((row) => rowOf(row.key, row.club.name, clubCells(row), `${countText(row.playerIds.size, PLAYER_WORDS)} · ${formatYearRange(row.first.year, row.last.year)}`))
        .filter((row): row is CardRateRow => row !== null)
    }
    rows.sort((a, b) => b.value - a.value || POLISH_COLLATOR.compare(a.name, b.name))
    return { rows, average: cardRate(sumCardStats(listRows).stats) }
  }, [chartOn, periodView, active, data, view, listRows])

  // -------------------------------------------------------------------------
  // Zmiany stanu
  // -------------------------------------------------------------------------

  function change(patch: Partial<CardsUi>, push = false) {
    onChange(patch, push)
  }

  // Dwa stany: nowa kolumna = jej pierwszy kierunek (Żółta/min — rosnąco), kolejne kliknięcia = odwrócenie; stan
  // domyślny nie trafia do adresu.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? firstDirOf(key) : sortDir === 'desc' ? 'asc' : 'desc'
    // Sortowanie po kolumnie stałej albo roku: kolumna zmienna zostaje przy tym, co pokazywała.
    const show = (key === fixedKey || key === 'period') && variableKey !== defaultVariable ? variableKey : null
    if (key === defaultSort && nextDir === 'desc') change({ sort: null, dir: 'desc', show })
    else change({ sort: key, dir: nextDir, show })
  }
  const headSort = (key: string) => changeSort(key as SortKey)

  function toggleRow(key: string) {
    setOpenRow((current) => (current === key ? null : key))
  }

  function toggleGroup(key: string) {
    setOpenGroups((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function scrollTo(selector: string) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(selector)?.scrollIntoView({ block: 'center' })
    }))
  }

  // Kliknięcie wykresu: tabela z rozwiniętym okresem / krajem, przewinięta do niego.
  function openFromChart(key: string) {
    setOpenGroups((previous) => new Set(previous).add(key))
    change({ as: 'table' }, true)
    scrollTo(`[data-group="${key}"]`)
  }

  // Wszystkie: tabela z rozwiniętym klubem (lista dłuższa, jeśli klub jest dalej niż pokazane wiersze).
  function openClubFromChart(key: string) {
    const index = clubRows.findIndex((row) => row.key === key)
    if (index >= visibleCount) setPage({ key: listKey, count: Math.ceil((index + 1) / KV_PAGE_SIZE) * KV_PAGE_SIZE })
    setOpenRow(key)
    change({ as: 'table' }, true)
    scrollTo(`[data-row="${key}"]`)
  }

  // -------------------------------------------------------------------------
  // Tabele: wspólne części
  // -------------------------------------------------------------------------

  const NAME_MIN = nameMinOf(view)
  const columnsWidth = columns.reduce((sum, column) => sum + Number.parseFloat(column.width), 0)
  // Lp | Klub (okres) | liczby. Telefon: Lp | Klub | Występy | kolumna zmienna.
  const gridStyle = kvGridStyle(`2.25rem minmax(${NAME_MIN}rem,1fr) calc(${columnsWidth}rem + ${columns.length - 1}px)`, `1.75rem minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_COL} + 1px)`)
  const minRem = Math.ceil(2.25 + NAME_MIN + columnsWidth + 0.75 * 3 + 2)
  const columnOf = (key: StatKey) => columns.find((column) => column.key === key) ?? columns[0]

  function valueCells(cells: Cells) {
    const cell = (key: StatKey, width: string, size: string) => (
      <span
        className={`shrink-0 text-center ${size} tabular-nums ${key === sortKey ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
        style={{ width }}
        data-tooltip={cellTooltip(cells, key, ctx)}
      >
        {cellText(cells, key)}
      </span>
    )
    return (
      <>
        <div className="flex max-md:hidden">
          {columns.map((column, index) => (
            <Fragment key={column.key}>
              {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
              {cell(column.key, column.width, 'text-[17px]')}
            </Fragment>
          ))}
        </div>
        <div className="flex md:hidden">
          {mobileKeys.map((key, index) => (
            <Fragment key={key}>
              {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
              {cell(key, MOBILE_COL, 'text-[16px]')}
            </Fragment>
          ))}
        </div>
      </>
    )
  }

  // Belka: grupy kolumn; telefon — Występy i kolumna zmienna.
  function renderHeader(first: ReactNode) {
    return (
      <>
        <span />
        {first}
        <div className="flex items-end max-md:hidden">
          {sections.map((section, index) => (
            <Fragment key={index}>
              {index > 0 ? <KvDivider className="mb-[3px] h-4 self-end" /> : null}
              <KvHeadGroup label={section.label} columns={section.columns} activeKey={sortKey} dir={sortDir} onSort={headSort} />
            </Fragment>
          ))}
        </div>
        <KvHeadGroup
          columns={mobileKeys.map((key) => ({ ...columnOf(key), label: PHONE_LABELS[key], width: MOBILE_COL }))}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
  }

  function renderTable(header: ReactNode, rows: ReactNode, remaining: number) {
    return (
      <>
        {decadesOn ? <KvDecadeLegend meaning={decadesMeaning} /> : null}
        <div className="kv-table-scroll kv-table-compact">
          <div className="md:min-w-[var(--kv-table-min)]" style={{ '--kv-table-min': `${minRem}rem` } as CSSProperties}>
            <div className="kv-table-clip rounded-xl">
              <div className={`kv-bar kv-sticky-head ${KV_RESPONSIVE_GRID} ${KV_HEAD_HEIGHT} items-end gap-x-1.5 rounded-t-xl pb-2 pl-2 pr-2 md:gap-x-3 md:pl-3 md:pr-4`} style={gridStyle}>
                {header}
              </div>
              <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">{rows}</div>
            </div>
            <KvShowMore remaining={remaining} onClick={() => setPage({ key: listKey, count: visibleCount + KV_PAGE_SIZE })} />
          </div>
        </div>
      </>
    )
  }

  function mobileSort() {
    const options: KvMobileSortOption<SortKey>[] = sortKeys.map((key) => ({
      key,
      label: key === 'period' ? (view === 'decades' ? 'Dekada' : 'Rok') : SORT_LABELS[key],
      order: key === 'period' ? KV_ORDER_DATE : key === 'perYellow' ? FREQUENCY_ORDER : undefined,
    }))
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

  // -------------------------------------------------------------------------
  // Wiersze klubów i grup
  // -------------------------------------------------------------------------

  // Rozwinięcie klubu: ukarani zawodnicy od najwięcej kartek, pod nimi liczba zawodników bez kartki; nad nimi na
  // telefonie okres, dawne nazwy i liczby z kolumn, których nie ma w wierszu.
  function renderPlayersExpansion(row: ClubCardRow) {
    const cells = clubCells(row)
    const hidden: Array<readonly [string, ReactNode]> = [
      ['Okres', formatYearRange(row.first.year, row.last.year)],
      ...(row.formerNameYears.length > 0 ? [['Dawne nazwy', row.formerNameYears.map((entry) => entry.name).join(', ')] as const] : []),
      ...columns
        .filter((column) => !mobileKeys.includes(column.key) && cellText(cells, column.key) !== '')
        .map((column) => [SORT_LABELS[column.key], cellText(cells, column.key)] as const),
    ]
    return (
      <KvExpansion
        items={row.punished}
        itemKey={(entry) => entry.player.id}
        renderItem={(entry) => <CardLine entry={entry} basePath={basePath} rivals={!poland} />}
        summary={
          <>
            <PhoneSummary items={hidden} />
            <div className="kv-row px-3 pb-1 pt-2.5 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] md:px-4">
              Ukarani · od najwięcej kartek
            </div>
          </>
        }
        footer={
          <>
            {row.punished.length > 0 && row.unpunished > 0 ? (
              <div className="kv-row px-3 py-2 text-[14px] text-[var(--kv-text-muted)] md:pl-6 md:pr-4">
                Bez kartki: {countText(row.unpunished, PLAYER_WORDS)}
              </div>
            ) : null}
            <KvExpansionLink href={`/clubs/${row.club.id}`}>Strona klubu</KvExpansionLink>
          </>
        }
        emptyText={`Bez kartki — ${countText(row.unpunished, PLAYER_WORDS)} (wg filtrów).`}
      />
    )
  }

  function clubRow(row: ClubCardRow, index: number, key: string, nested = false) {
    const open = openRow === key
    const showPeriod = !(nested && view === 'years')
    return (
      <Fragment key={key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={open}
          data-row={key}
          onClick={() => toggleRow(key)}
          onKeyDown={keyboardToggle(() => toggleRow(key))}
          className={`${ROW_CLASS} ${nested ? 'md:pl-8' : ''}`}
          style={gridStyle}
          {...kvDecadeAttr(decadesOn, clubDecades.get(row.club.id))}
        >
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{nested ? '' : index + 1}</span>
          <ClubNameCell
            club={row.club}
            tooltip={clubPlaceTooltip(row.club, row.otherCountries, 'W dniu meczu')}
            formerNames={row.formerNameYears}
            formerTitle="Dawne nazwy w meczach na liście"
            period={showPeriod
              ? { text: formatYearRange(row.first.year, row.last.year), title: `Występy zawodników klubu (wg filtrów, od 1970 r.):\n${datesText(row.first, row.last)}` }
              : null}
            open={open}
          />
          {valueCells(clubCells(row))}
        </div>
        {open ? renderPlayersExpansion(row) : null}
      </Fragment>
    )
  }

  function groupRow(key: string, index: number, name: ReactNode, cells: Cells, content: () => ReactNode, decade: number | null) {
    const isOpen = openGroups.has(key)
    return (
      <Fragment key={key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          data-group={key}
          onClick={() => toggleGroup(key)}
          onKeyDown={keyboardToggle(() => toggleGroup(key))}
          className={`${ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
          style={gridStyle}
          {...(isOpen ? {} : kvDecadeAttr(decadesOn, decade))}
        >
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
          <span className="flex min-w-0 items-center gap-2">
            {name}
            <KvExpandChevron open={isOpen} />
          </span>
          {valueCells(cells)}
        </div>
        {isOpen ? content() : null}
      </Fragment>
    )
  }

  // -------------------------------------------------------------------------
  // Widoki
  // -------------------------------------------------------------------------

  const EMPTY = 'Brak występów pasujących do filtrów.'

  function renderAll() {
    if (clubRows.length === 0) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
    const visible = clubRows.slice(0, visibleCount)
    return (
      <>
        {mobileSort()}
        {renderTable(renderHeader(<KvHeadCount count={clubRows.length} words={CLUB_WORDS} />), visible.map((row, index) => clubRow(row, index, row.key)), clubRows.length - visible.length)}
      </>
    )
  }

  function renderCountries() {
    if (countryGroups.length === 0) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
    const rows = countryGroups.map(({ group, cells }, index) =>
      groupRow(
        `country:${group.key}`,
        index,
        <>
          {group.key === NO_CLUB_GROUP
            ? <span className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" aria-hidden />
            : <CountryFlag fifaCode={group.fifa} countryName={group.label} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />}
          <span className="truncate text-[16px] font-bold" data-tooltip={otherCountriesText(group.otherCountryClubs, 8)}>{group.label}</span>
          <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={`Występy zawodników klubów z tego kraju (wg filtrów, od 1970 r.):\n${datesText(group.first, group.last)}`}>
            ({formatYearRange(group.first.year, group.last.year)})
          </span>
        </>,
        cells,
        () => group.rows.map((row) => clubRow(row, 0, `country:${group.key}:${row.key}`, true)),
        null
      )
    )
    return (
      <>
        {mobileSort()}
        {renderTable(renderHeader(<KvHeadCount count={countryGroups.filter(({ group }) => group.key !== NO_CLUB_GROUP).length} words={COUNTRY_WORDS} />), rows, 0)}
      </>
    )
  }

  function renderPeriods() {
    if (periodGroups.length === 0) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
    const periodColumn: KvHeadColumn = view === 'decades'
      ? { key: 'period', label: 'Dekada', title: 'Dekada meczów — w dekadzie kluby z występami z tych lat. Kolejność: ▼ od najnowszej, ▲ od najstarszej', filters: 'applied' }
      : { key: 'period', label: 'Rok', title: 'Rok meczów — w roku kluby z występami z tego roku. Kolejność: ▼ od najnowszego, ▲ od najstarszego', filters: 'applied' }
    const rows = periodGroups.map(({ group, cells }, index) =>
      groupRow(
        group.key,
        index,
        <span className="truncate text-[16px] font-bold tabular-nums">{group.label}</span>,
        cells,
        () => group.rows.map((row) => clubRow(row, 0, row.key, true)),
        decadeOfYear(group.start)
      )
    )
    return (
      <>
        {mobileSort()}
        {renderTable(renderHeader(<KvHeadGroup columns={[periodColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />), rows, 0)}
      </>
    )
  }

  function renderChart() {
    if (periodView) {
      if (!periodChart) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
      const { decade } = periodChart
      const split = poland ? 'kluby polskie i zagraniczne' : 'zawodnicy rywali z klubów z własnego kraju i spoza kraju'
      const title = decade
        ? `Kartki na występ — ${split} w kolejnych dekadach`
        : `Kartki na występ — ${split} w kolejnych latach${smoothOn ? SMOOTH_TITLE_SUFFIX : ''}`
      return (
        <CardsBarsChart
          title={title}
          mode="lines"
          slots={periodChart.slots}
          series={seriesOf(mode)}
          decimals={2}
          time={!decade}
          marks={decade ? null : marks}
          scaleMax={periodChart.scaleMax}
          touchWord={decade ? 'dekady' : 'roku'}
          selectWhat={decade ? 'kluby z tej dekady w tabeli' : 'kluby z tego roku w tabeli'}
          onSelect={(id) => openFromChart(`${unit}:${id}`)}
          ariaLabel={title}
        />
      )
    }
    if (!rateChart || rateChart.rows.length === 0) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
    const countries = view === 'countries'
    const count = rateChart.rows.length
    const shownText = countries
      ? count < RATE_TOP ? `${countText(count, COUNTRY_WORDS)} z listy` : `${RATE_TOP} krajów z największą liczbą występów`
      : count < RATE_TOP ? `${countText(count, CLUB_WORDS)} z listy` : `${RATE_TOP} klubów z największą liczbą występów`
    return (
      <ClubCardsRateChart
        rows={rateChart.rows}
        title={countries ? 'Kartki na występ według krajów klubów' : 'Kartki na występ w klubach'}
        average={rateChart.average}
        selectWhat={countries ? 'kraj w tabeli' : 'klub w tabeli'}
        note={`${shownText} — od najczęściej karanych; kartki = żółte (z drugą żółtą) i bezpośrednie czerwone; działają filtry, „>1” i wyszukiwarka.`}
        onSelect={(id) => (countries ? openFromChart(id) : openClubFromChart(id))}
        ariaLabel={countries
          ? `Kartki na występ według krajów klubów: ${shownText}, słupek — kartki na występ, przerywana linia — średnia listy`
          : `Kartki na występ w klubach: ${shownText}, słupek — kartki na występ, przerywana linia — średnia listy`}
      />
    )
  }

  function renderBody() {
    if (!data) return <KvPanelMessage>{status === 'error' ? 'Nie udało się wczytać danych. Odśwież stronę.' : 'Wczytywanie klubów…'}</KvPanelMessage>
    if (!cardMatches) return <KvPanelMessage>{NO_CARD_MATCHES_MESSAGE}</KvPanelMessage>
    if (chartOn) return renderChart()
    if (view === 'countries') return renderCountries()
    if (periodView) return renderPeriods()
    return renderAll()
  }

  // -------------------------------------------------------------------------
  // Paski
  // -------------------------------------------------------------------------

  // Polska: Polskie / Zagraniczne (wykluczają się); Rywale: Polskie. Na wykresie ich nie ma — wykres pokazuje obie części.
  const toggles = [
    ...(!chartOn
      ? poland
        ? [
            {
              key: 'polish',
              label: 'Polskie',
              title: 'Liczą się tylko występy jako gracz klubu polskiego — kraj klubu w dniu meczu. Łączy się z każdym wyborem w „Pokaż”.',
              active: location === 'polish',
              onToggle: () => change({ loc: location === 'polish' ? 'all' : 'polish' }),
            },
            {
              key: 'foreign',
              label: 'Zagraniczne',
              title: 'Liczą się tylko występy jako gracz klubu zagranicznego — kraj klubu w dniu meczu. Łączy się z każdym wyborem w „Pokaż”.',
              active: location === 'foreign',
              onToggle: () => change({ loc: location === 'foreign' ? 'all' : 'foreign' }),
            },
          ]
        : [
            {
              key: 'polish',
              label: 'Polskie',
              title: 'Tylko zawodnicy rywali z klubów polskich — kraj klubu w dniu meczu. Łączy się z każdym wyborem w „Pokaż”.',
              active: location === 'polish',
              onToggle: () => change({ loc: location === 'polish' ? 'all' : 'polish' }),
            },
          ]
      : []),
    {
      key: 'gt1',
      label: '>1',
      title: 'Tylko kluby z więcej niż jednym meczem — meczem, w którym zagrał co najmniej jeden zawodnik klubu (z uwzględnieniem filtrów, od 1970 r.; w widokach Wg lat / Wg dekad — w danym roku / dekadzie). Łączy się z każdym wyborem w „Pokaż”.',
      active: gt1,
      onToggle: () => change({ gt1: !gt1 }),
    },
  ]

  const presentationTitle = view === 'all' ? RATE_CHART_TITLE : view === 'countries' ? COUNTRY_CHART_TITLE : periodChartTitle(mode)

  const viewBar = (
    <KvViewBar<CardsView>
      ariaLabel="Pokaż — kartki zawodników w klubach"
      active={view}
      onChange={(next) => {
        if (next === view) return
        setOpenGroups(new Set())
        setOpenRow(null)
        // Nowy widok zaczyna się od tabeli (zasada serwisu).
        change({ view: next, sort: null, dir: 'desc', show: null, as: 'table', smooth: false })
      }}
      options={viewOptions(mode)}
      toggles={toggles}
      presentation={
        <KvPresentationSwitch
          active={presentation}
          options={[{ key: 'chart' as const, title: presentationTitle }]}
          onChange={(next) => change({ as: next === 'chart' ? 'chart' : 'table', smooth: false })}
        />
      }
    />
  )
  // Wykres Wg lat — w belce „Na wykresie” tylko pole Wygładź.
  const smoothBar = smoothAvailable && cardMatches ? (
    <KvViewBar<never>
      label="Na wykresie"
      ariaLabel="Na wykresie — wygładzanie"
      active={null}
      onChange={() => {}}
      options={[]}
      toggles={[{
        key: 'smooth',
        label: SMOOTH_LABEL,
        title: smoothToggleTitle('kartki i występy'),
        active: state.smooth,
        onToggle: () => change({ smooth: !state.smooth }),
      }]}
    />
  ) : null

  const viewLabel = [
    view !== 'all' || !toggleOn ? VIEW_LABELS[view] : null,
    location ? LOCATION_LABELS[location] : null,
    gt1 ? '>1' : null,
  ].filter(Boolean).join(' · ')

  return {
    stats,
    label: [viewLabel, kvPresentationLabel(presentation)].filter(Boolean).join(' · '),
    isDefault: view === 'all' && !toggleOn && presentation === 'table',
    decadesReason,
    decadesMeaning,
    content: active ? (
      <>
        {viewBar}
        {smoothBar}
        {renderBody()}
      </>
    ) : null,
  }
}
