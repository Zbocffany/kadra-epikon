'use client'

// Mecze → Kartki (2026-12-16, propozycja zaakceptowana przez użytkownika): kartki w meczach Polski od mistrzostw świata
// 1970 (lib/public/cards.ts), liczone w przeglądarce z przebiegów meczów — zbiór „podsumowanie meczu” w formacie 4
// (migracje 095–096; lib/public/matches/cards.ts). Moduł zakładki karty Mecze (PublicMatchesV2): stan w adresie
// (`parseCardsUi` / `writeCardsUi` — te same nazwy parametrów co na innych zakładkach, czytane tylko na tej), pasek
// „Pokaż”, belki pod nim, tabele, ramka i wykresy. Filtry, szukaj i układ karty — PublicMatchesV2.
//
// Widoki (pasek „Pokaż”):
// - Wszystkie — mecze z ukaranymi Polakami (ikony kartek przy nazwisku) i Kartki: Polska · Rywal · Razem; czerwona —
//   w nawiasie przy liczbie, „4 (1▮)”. Kolumny Czerwone i Sędzia z propozycji nie zmieściły się w szerokości karty (tabela szersza
//   niż 59 rem przewija się w bok) — sędzia w rozwinięciu, jak na telefonie. Rozwinięcie — kartki obu drużyn po kolei,
//   sędzia i odnośnik do strony meczu. Wykres — Mecze wg liczby kartek (słupek → widok Liczba kartek z rozwiniętym
//   wierszem).
// - Rekordy — jak Gole → Rekordy (rozwinięcie — dziesięć meczów najbliżej rekordu).
// - Wg minut — kartki Polski i rywali w przedziałach po 15 minut meczu (bez belki pod paskiem).
// - Zmiennicy (2026-12-16, układ użytkownika po testach) — wiersze Pierwszy skład i Zmiennicy; Na 90 min · Kartka co ·
//   % występów z kartką · Minut na występ (Polska · Rywal). Ramka: zmiennicy wobec pierwszego składu, to samo
//   w tych samych minutach meczu, kartki do 5 min po wejściu. Wykresy (belka „Na wykresie”, `cshow`): Pierwszy skład /
//   zmiennicy (poziome słupki) i Po wejściu — Polska / rywale (przedziały po 5 minut od wejścia, linia pierwszego
//   składu).
// - Wg lat / Wg rozgrywek / Dom / wyjazd — Mecze · Bez kartki (Polski) · Kartki na mecz · Czerwone.
// - Liczba kartek (do 2026-12-16 „Kartki w meczu”) — belka: Polski / Rywala / Obu drużyn; wiersze 0, 1, 2… kartek
//   z wynikami (Z R P, Pkt/mecz). Wykresy: wyniki (Z / R / P) według liczby kartek każdej strony i linia Pkt/mecz według
//   liczby kartek Polaków (prośba użytkownika 2026-12-16).
// - Czerwone — belka: W osłabieniu / W przewadze; wiersze — stan meczu w chwili pierwszej czerwonej (prowadzenie, remis,
//   strata) z wynikami, minutami i golami w osłabieniu / przewadze.
// Nowy widok zaczyna się od tabeli (zasada serwisu); wykres tylko z ikonki. Przy wykresie zawsze belka „Na wykresie”
// (także z jednym przyciskiem) — zamiast belki widoku (`CHART_BAR_OPTIONS`).

import { Fragment, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { RedCardIcon, SecondYellowCardIcon, YellowCardIcon } from '@/components/icons'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import { KvDivider, type KvStatsItem } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron, KvExpansionLink, kvGroupRowClass } from '@/components/kadra-v2/KadraV2Expand'
import {
  KV_ORDER_DATE,
  KV_TONE_CLASS,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvOrderLabels,
} from '@/components/kadra-v2/KadraV2Table'
import { infoTooltip } from '@/components/kadra-v2/KadraV2Tooltip'
import type { CardCountBucket, CardsChartSeries, CardsChartSlot } from '@/components/matches/CardsCharts'
import type { ResultSplitRow } from '@/components/matches/ResultsCharts'
import { COMPETITION_KIND_ORDER, COMPETITION_KINDS, competitionKindOf, type CompetitionKind } from '@/components/matches/competitionKinds'
import {
  dateValue,
  formatPerMatch,
  formatShare,
  GROUP_ROW_CLASS,
  groupRem,
  groupWidth,
  homeAway,
  keyboardToggle,
  MatchLeadCells,
  MatchTable,
  matchTooltip,
  MOBILE_BALANCE_COL,
  MOBILE_COL,
  MOBILE_DATE_COL,
  MOBILE_SCORE_COL,
  MOBILE_WIDE_COL,
  rem,
  ROW_BASE,
  SMALL_FLAG,
  StateChip,
  toneClass,
  ValueCells,
  VENUE_DETAILS,
  VENUE_LABELS,
  VENUE_ORDER,
  type StatColumn,
} from '@/components/matches/matchTableParts'
import { formatDate } from '@/lib/matches/display'
import { CARDS_SINCE_NOTE, cardsCount, NO_CARD_MATCHES_MESSAGE } from '@/lib/public/cards'
import { formatNumber, pluralPl } from '@/lib/public/format'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import {
  addAfterEntry,
  addExposure,
  addLineupCards,
  AFTER_ENTRY_BUCKETS,
  cardCountOf,
  cardRecordValue,
  emptyAfterEntry,
  emptyExposure,
  emptyLineupCards,
  formatEntryMinute,
  FULL_LINEUP,
  matchAfterEntry,
  matchCards,
  matchExposure,
  matchLineupCards,
  matchStrength,
  minutesAfterEntry,
  per90,
  sameMinuteComparison,
  type AfterEntry,
  type CardCountSide,
  type CardRecordKey,
  type CardTally,
  type LineupCards,
  type LineupTally,
  type MatchCards,
  type RedMoment,
  type StrengthPeriod,
} from '@/lib/public/matches/cards'
import { MINUTE_BUCKETS, minuteBucketOf, surnameOf, type RecordValue } from '@/lib/public/matches/goals'
import { flowBalance, type FlowCard, type MatchFlow, type ResultState } from '@/lib/public/matches/results'
import { formatGoalMinute } from '@/lib/public/matches/summary'
import { displayName, shortDisplayName } from '@/lib/public/people'

// ---------------------------------------------------------------------------
// Stan w adresie
// ---------------------------------------------------------------------------

export type CardsView = 'none' | 'records' | 'minutes' | 'subs' | 'year' | 'competition' | 'venue' | 'count' | 'reds'
export const CARDS_VIEWS: readonly CardsView[] = ['none', 'records', 'minutes', 'subs', 'year', 'competition', 'venue', 'count', 'reds']
// Czerwone: W osłabieniu (czerwona Polaka) albo W przewadze (`red=adv` — czerwona rywala).
type RedSide = 'short' | 'adv'
// Na wykresie: Wg lat — PL/rywal na mecz (linie) albo Razem na mecz (słupki); Zmiennicy — Pierwszy skład / zmiennicy
// albo Po wejściu (Polska, rywale); Liczba kartek — wyniki (Z / R / P) albo linia Pkt/mecz według kartek Polaków.
type CardsChartShow = 'lines' | 'total' | 'compare' | 'entry' | 'entryRival' | 'split' | 'ppm'
const CHART_SHOW_KEYS: readonly CardsChartShow[] = ['lines', 'total', 'compare', 'entry', 'entryRival', 'split', 'ppm']
type SortDir = 'asc' | 'desc'
// `date` — pierwsza kolumna widoku (data, rok, rozgrywki, miejsce, przedział minut, liczba kartek, stan meczu).
type CardsSortKey =
  | 'date' | 'poland' | 'rival' | 'total' | 'matches' | 'clean' | 'pmPoland' | 'pmRival' | 'pmTotal' | 'redsPoland' | 'redsRival'
  | 'sharePoland' | 'shareRival' | 'share' | 'wins' | 'draws' | 'losses' | 'ppm' | 'minutes' | 'scored' | 'conceded'
  | 'p90Poland' | 'p90Rival' | 'everyPoland' | 'everyRival' | 'bookedPoland' | 'bookedRival' | 'stintPoland' | 'stintRival'
const SORT_KEYS: readonly CardsSortKey[] = [
  'date', 'poland', 'rival', 'total', 'matches', 'clean', 'pmPoland', 'pmRival', 'pmTotal', 'redsPoland', 'redsRival',
  'sharePoland', 'shareRival', 'share', 'wins', 'draws', 'losses', 'ppm', 'minutes', 'scored', 'conceded', 'p90Poland', 'p90Rival',
  'everyPoland', 'everyRival', 'bookedPoland', 'bookedRival', 'stintPoland', 'stintRival',
]

export type CardsUi = {
  view: CardsView
  sort: CardsSortKey | null
  dir: SortDir
  show: CardsSortKey | null
  as: 'table' | 'chart'
  side: CardCountSide
  red: RedSide
  cshow: CardsChartShow | null
}

export const DEFAULT_CARDS_UI: CardsUi = { view: 'none', sort: null, dir: 'desc', show: null, as: 'table', side: 'poland', red: 'short', cshow: null }

const CHART_SHOWS: Partial<Record<CardsView, readonly CardsChartShow[]>> = {
  year: ['lines', 'total'],
  subs: ['compare', 'entry', 'entryRival'],
  count: ['ppm', 'split'],
}

function asSortKey(value: string | null): CardsSortKey | null {
  return value && (SORT_KEYS as readonly string[]).includes(value) ? (value as CardsSortKey) : null
}

export function parseCardsUi(params: URLSearchParams): CardsUi {
  const rawView = params.get('view')
  const side = params.get('side')
  const cshow = params.get('cshow')
  return {
    view: CARDS_VIEWS.find((view) => view === rawView) ?? 'none',
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    as: params.get('as') === 'chart' ? 'chart' : 'table',
    side: side === 'rival' || side === 'both' ? side : 'poland',
    red: params.get('red') === 'adv' ? 'adv' : 'short',
    cshow: CHART_SHOW_KEYS.find((key) => key === cshow) ?? null,
  }
}

export function writeCardsUi(params: URLSearchParams, state: CardsUi) {
  if (state.view !== 'none') params.set('view', state.view)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  if (state.show) params.set('show', state.show)
  if (state.as === 'chart') params.set('as', 'chart')
  if (state.view === 'count' && state.side !== 'poland') params.set('side', state.side)
  if (state.view === 'reds' && state.red === 'adv') params.set('red', 'adv')
  const shows = CHART_SHOWS[state.view]
  if (state.as === 'chart' && shows && state.cshow && shows.includes(state.cshow) && state.cshow !== shows[0]) params.set('cshow', state.cshow)
}

// ---------------------------------------------------------------------------
// Dane
// ---------------------------------------------------------------------------

type CardEntry = { match: PublicMatch; number: number | null; flow: MatchFlow; cards: MatchCards }
type CardStats = [KvStatsItem, KvStatsItem, KvStatsItem]

// Wiersz grupy (rok, rozgrywki, miejsce, przedział minut, liczba kartek, stan meczu): liczby kolumn po kluczu sortowania
// (`date` — kolejność pierwszej kolumny) i dymki liczb.
type CardGroup = {
  key: string
  id: string
  label: string
  // Najwęższe telefony (poniżej 360 px) — krótsza nazwa wiersza („1. skład”).
  short?: string
  title?: string
  entries: CardEntry[]
  values: Partial<Record<CardsSortKey, number | null>>
  titles?: Partial<Record<CardsSortKey, string>>
}

const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const CARD_WORDS = ['kartka', 'kartki', 'kartek'] as const
const MINUTE_WORDS = ['minuta', 'minuty', 'minut'] as const
const CARD_KIND_LABELS: Record<FlowCard['kind'], string> = { yellow: 'żółta kartka', second: 'druga żółta kartka', red: 'czerwona kartka' }
const POLAND_COLOR = 'var(--kv-chart-mark)'
const RIVAL_COLOR = 'var(--kv-chart-draw)'

const matchesText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...MATCH_WORDS)}`
const cardsText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...CARD_WORDS)}`
const ppmOf = (wins: number, draws: number, matches: number) => (matches ? (3 * wins + draws) / matches : null)

type PeriodView = 'year' | 'competition' | 'venue'

function periodGroups(entries: readonly CardEntry[], view: PeriodView): CardGroup[] {
  const byKey = new Map<string, { id: string; label: string; title?: string; order: number; entries: CardEntry[] }>()
  for (const entry of entries) {
    const { match } = entry
    let id: string
    let label: string
    let title: string | undefined
    let order: number
    if (view === 'year') {
      id = String(match.year)
      label = id
      order = match.year
    } else if (view === 'competition') {
      const kind = competitionKindOf(match)
      id = kind
      label = COMPETITION_KINDS[kind].label
      title = COMPETITION_KINDS[kind].full
      // Stała kolejność: ▼ od turniejów (większa wartość — wyżej).
      order = -(COMPETITION_KIND_ORDER.indexOf(kind) + 1)
    } else {
      const venue = VENUE_ORDER[match.polandVenue ?? '']
      if (!venue) continue
      id = String(venue)
      label = VENUE_LABELS[venue]
      title = VENUE_DETAILS[venue].full
      order = -venue
    }
    const group = byKey.get(id) ?? { id, label, title, order, entries: [] }
    group.entries.push(entry)
    byKey.set(id, group)
  }
  return [...byKey.values()].map((group) => {
    let poland = 0
    let rival = 0
    let redsPoland = 0
    let redsRival = 0
    let clean = 0
    for (const entry of group.entries) {
      poland += entry.cards.poland.cards
      rival += entry.cards.rival.cards
      redsPoland += entry.cards.poland.reds
      redsRival += entry.cards.rival.reds
      if (entry.cards.poland.cards === 0) clean += 1
    }
    const matches = group.entries.length
    return {
      key: `${view}-${group.id}`,
      id: group.id,
      label: group.label,
      title: group.title,
      entries: group.entries,
      values: {
        date: group.order, matches, clean: clean / matches, pmPoland: poland / matches, pmRival: rival / matches, pmTotal: (poland + rival) / matches,
        redsPoland, redsRival, poland, rival, total: poland + rival,
      },
      titles: {
        clean: `Bez kartki Polski: ${formatNumber(clean)} z ${matchesText(matches)}`,
        pmPoland: `Polska: ${cardsText(poland)} w ${matchesText(matches)}`,
        pmRival: `Rywale: ${cardsText(rival)} w ${matchesText(matches)}`,
        pmTotal: `Obie drużyny: ${cardsText(poland + rival)} w ${matchesText(matches)}`,
      },
    }
  })
}

// Kartki meczu w przedziale minut (Polska, rywal).
function bucketCounts(flow: MatchFlow, bucketKey: string): { poland: number; rival: number } {
  let poland = 0
  let rival = 0
  for (const card of flow.cards) {
    if (minuteBucketOf(card)?.key !== bucketKey) continue
    if (card.polish) poland += 1
    else rival += 1
  }
  return { poland, rival }
}

function minuteGroups(entries: readonly CardEntry[]): CardGroup[] {
  const items = MINUTE_BUCKETS.map((bucket) => ({ bucket, entries: [] as CardEntry[], poland: 0, rival: 0, stoppagePoland: 0, stoppageRival: 0 }))
  let polandTotal = 0
  let rivalTotal = 0
  for (const entry of entries) {
    const touched = new Set<number>()
    for (const card of entry.flow.cards) {
      const bucket = minuteBucketOf(card)
      if (!bucket) continue
      const item = items[bucket.order - 1]
      if (card.polish) {
        item.poland += 1
        polandTotal += 1
        if (card.extra > 0) item.stoppagePoland += 1
      } else {
        item.rival += 1
        rivalTotal += 1
        if (card.extra > 0) item.stoppageRival += 1
      }
      touched.add(bucket.order - 1)
    }
    for (const index of touched) items[index].entries.push(entry)
  }
  return items.map((item) => {
    const stoppage = item.stoppagePoland + item.stoppageRival > 0
      ? `W doliczonym czasie: Polska ${item.stoppagePoland}, rywale ${item.stoppageRival}`
      : undefined
    return {
      key: `minutes-${item.bucket.key}`,
      id: item.bucket.key,
      label: item.bucket.label,
      title: item.bucket.title,
      entries: item.entries,
      values: {
        date: item.bucket.order, poland: item.poland, rival: item.rival, total: item.poland + item.rival,
        sharePoland: polandTotal ? item.poland / polandTotal : null, shareRival: rivalTotal ? item.rival / rivalTotal : null,
      },
      titles: { poland: stoppage, rival: stoppage, total: stoppage },
    }
  })
}

// Zmiennicy (układ użytkownika 2026-12-16): pierwszy skład i zmiennicy Polski i rywali — kartki na 90 minut, kartka
// co ile minut, % występów z kartką, minut na występ (tabela, wykres Pierwszy skład / zmiennicy); kartki zmienników
// w przedziałach po 5 minut od wejścia (wykres Po wejściu, ramka); porównanie w tych samych minutach meczu (ramka).
// Tylko drużyny z pełnym wyjściowym składem w danych (dziś — wszystkie mecze od 1970 r.).
type LineupRole = 'starters' | 'subs'
type SubsData = {
  polandCards: LineupCards
  rivalCards: LineupCards
  poland: AfterEntry
  rival: AfterEntry
  polandExposure: ReturnType<typeof emptyExposure>
  rivalExposure: ReturnType<typeof emptyExposure>
  polandMatches: number
  rivalMatches: number
  // Mecze z kartką zawodnika z pierwszego składu / zmiennika (rozwinięcie wiersza).
  entries: Record<LineupRole, CardEntry[]>
}

function subsDataOf(entries: readonly CardEntry[]): SubsData {
  const data: SubsData = {
    polandCards: emptyLineupCards(),
    rivalCards: emptyLineupCards(),
    poland: emptyAfterEntry(),
    rival: emptyAfterEntry(),
    polandExposure: emptyExposure(),
    rivalExposure: emptyExposure(),
    polandMatches: 0,
    rivalMatches: 0,
    entries: { starters: [], subs: [] },
  }
  for (const entry of entries) {
    const touched = new Set<LineupRole>()
    for (const polish of [true, false]) {
      const lineup = matchLineupCards(entry.flow, polish)
      const afterEntry = matchAfterEntry(entry.flow, polish)
      const exposure = matchExposure(entry.flow, polish)
      if (!lineup || !afterEntry || !exposure) continue
      addLineupCards(polish ? data.polandCards : data.rivalCards, lineup)
      addAfterEntry(polish ? data.poland : data.rival, afterEntry)
      addExposure(polish ? data.polandExposure : data.rivalExposure, exposure)
      if (polish) data.polandMatches += 1
      else data.rivalMatches += 1
      if (lineup.starters.cards > 0) touched.add('starters')
      if (lineup.subs.cards > 0) touched.add('subs')
    }
    for (const role of touched) data.entries[role].push(entry)
  }
  return data
}

// Kartki zawodników z pierwszego składu / zmienników w meczu (drużyny z pełnym wyjściowym składem w danych — jak
// liczby wiersza); Polacy pierwsi. `after` — minuty od wejścia zmiennika (null — pierwszy skład albo brak minuty).
type LineupItem = { card: FlowCard; after: number | null }
function lineupItems(flow: MatchFlow, role: LineupRole): LineupItem[] {
  const own = flow.startersFor === FULL_LINEUP
  const other = flow.startersAgainst === FULL_LINEUP
  const onPitch = role === 'starters' ? 'starter' : 'sub'
  return flow.cards
    .filter((card) => (card.polish ? own : other) && card.onPitch === onPitch)
    .map((card) => ({ card, after: role === 'subs' ? minutesAfterEntry(card) : null }))
    .sort((a, b) => Number(b.card.polish) - Number(a.card.polish))
}

const LINEUP_ROWS: ReadonlyArray<{ role: LineupRole; label: string; short?: string; title: string; who: string }> = [
  { role: 'starters', label: 'Pierwszy skład', short: '1. skład', who: 'Pierwszy skład', title: 'Zawodnicy z wyjściowego składu — grają od początku meczu do zejścia (zmiana, czerwona kartka) albo do końca' },
  { role: 'subs', label: 'Zmiennicy', who: 'Zmiennicy', title: 'Zawodnicy, którzy weszli z ławki — grają od wejścia do zejścia (zmiana, czerwona kartka) albo do końca meczu' },
]

function subsGroups(data: SubsData): CardGroup[] {
  return LINEUP_ROWS.map((row, index) => {
    const pl = data.polandCards[row.role]
    const rv = data.rivalCards[row.role]
    const minutes = (tally: LineupTally) => formatNumber(Math.round(tally.minutes))
    const counts = (tally: LineupTally) => `kartki: ${formatNumber(tally.cards)}, minuty gry: ${minutes(tally)}`
    const apps = (tally: LineupTally) => `występy z kartką: ${formatNumber(tally.booked)}, wszystkie występy: ${formatNumber(tally.appearances)}`
    const stint = (tally: LineupTally) => `minuty gry: ${minutes(tally)}, występy: ${formatNumber(tally.appearances)}`
    return {
      key: `subs-${row.role}`,
      id: row.role,
      label: row.label,
      short: row.short,
      title: row.title,
      entries: data.entries[row.role],
      values: {
        date: index + 1,
        p90Poland: per90(pl.cards, pl.minutes),
        p90Rival: per90(rv.cards, rv.minutes),
        everyPoland: pl.cards ? pl.minutes / pl.cards : null,
        everyRival: rv.cards ? rv.minutes / rv.cards : null,
        bookedPoland: pl.appearances ? pl.booked / pl.appearances : null,
        bookedRival: rv.appearances ? rv.booked / rv.appearances : null,
        stintPoland: pl.appearances ? pl.minutes / pl.appearances : null,
        stintRival: rv.appearances ? rv.minutes / rv.appearances : null,
      },
      titles: {
        p90Poland: `${row.who} Polski — ${counts(pl)}`,
        p90Rival: `${row.who} rywali — ${counts(rv)}`,
        everyPoland: `${row.who} Polski — ${counts(pl)}`,
        everyRival: `${row.who} rywali — ${counts(rv)}`,
        bookedPoland: `${row.who} Polski — ${apps(pl)}`,
        bookedRival: `${row.who} rywali — ${apps(rv)}`,
        stintPoland: `${row.who} Polski — ${stint(pl)}`,
        stintRival: `${row.who} rywali — ${stint(rv)}`,
      },
    }
  })
}

const SIDE_WORDS: Record<CardCountSide, { of: string; got: string }> = {
  poland: { of: 'Polski', got: 'Polska dostała' },
  rival: { of: 'rywala', got: 'rywal dostał' },
  both: { of: 'obu drużyn', got: 'obie drużyny dostały razem' },
}

function countLabel(count: number): string {
  return `${count} ${pluralPl(count, ...CARD_WORDS)}`
}

function countGroups(entries: readonly CardEntry[], side: CardCountSide): CardGroup[] {
  const byCount = new Map<number, CardEntry[]>()
  for (const entry of entries) {
    const count = cardCountOf(entry.flow, side)
    const list = byCount.get(count) ?? []
    list.push(entry)
    byCount.set(count, list)
  }
  return [...byCount.entries()].map(([count, list]) => {
    const balance = flowBalance(list.map((entry) => entry.flow))
    return {
      key: `count-${count}`,
      id: String(count),
      label: countLabel(count),
      title: `Mecze, w których ${SIDE_WORDS[side].got} ${countLabel(count)}`,
      entries: list,
      values: {
        date: count, matches: list.length, share: entries.length ? list.length / entries.length : null,
        wins: balance.wins, draws: balance.draws, losses: balance.losses, ppm: ppmOf(balance.wins, balance.draws, list.length),
      },
    }
  })
}

const STATE_ORDER: Record<ResultState, number> = { lead: 1, draw: 2, trail: 3 }
const STATE_LABELS: Record<ResultState, string> = { lead: 'Prowadzenie', draw: 'Remis', trail: 'Strata' }
const STATE_TITLES: Record<RedSide, Record<ResultState, string>> = {
  short: {
    lead: 'Polska prowadziła, gdy Polak dostał pierwszą czerwoną kartkę w meczu',
    draw: 'Był remis, gdy Polak dostał pierwszą czerwoną kartkę w meczu',
    trail: 'Polska przegrywała, gdy Polak dostał pierwszą czerwoną kartkę w meczu',
  },
  adv: {
    lead: 'Polska prowadziła, gdy rywal dostał pierwszą czerwoną kartkę w meczu',
    draw: 'Był remis, gdy rywal dostał pierwszą czerwoną kartkę w meczu',
    trail: 'Polska przegrywała, gdy rywal dostał pierwszą czerwoną kartkę w meczu',
  },
}

// Czerwone: pierwsza czerwona drużyny (która osłabiła drużynę — ukarany był na boisku) i okres gry w osłabieniu / przewadze.
function redOf(flow: MatchFlow, side: RedSide): { moment: RedMoment; period: StrengthPeriod; even: StrengthPeriod; reds: FlowCard[] } | null {
  const strength = matchStrength(flow)
  if (!strength) return null
  const moment = side === 'short' ? strength.firstPolish : strength.firstRival
  if (!moment) return null
  return {
    moment,
    period: side === 'short' ? strength.short : strength.advantage,
    even: strength.even,
    reds: side === 'short' ? strength.polishReds : strength.rivalReds,
  }
}

function redGroups(entries: readonly CardEntry[], side: RedSide): CardGroup[] {
  const items = (['lead', 'draw', 'trail'] as const).map((state) => ({ state, entries: [] as CardEntry[], minutes: 0, scored: 0, conceded: 0 }))
  for (const entry of entries) {
    const red = redOf(entry.flow, side)
    if (!red) continue
    const item = items[STATE_ORDER[red.moment.state] - 1]
    item.entries.push(entry)
    item.minutes += red.period.minutes
    item.scored += red.period.scored
    item.conceded += red.period.conceded
  }
  return items.map((item) => {
    const balance = flowBalance(item.entries.map((entry) => entry.flow))
    return {
      key: `reds-${item.state}`,
      id: item.state,
      label: STATE_LABELS[item.state],
      title: STATE_TITLES[side][item.state],
      entries: item.entries,
      values: {
        date: -STATE_ORDER[item.state], matches: item.entries.length, wins: balance.wins, draws: balance.draws, losses: balance.losses,
        ppm: ppmOf(balance.wins, balance.draws, item.entries.length), minutes: item.minutes, scored: item.scored, conceded: item.conceded,
      },
    }
  })
}

// ---------------------------------------------------------------------------
// Kolumny
// ---------------------------------------------------------------------------

type Column = StatColumn<CardsSortKey>

// Wszystkie (i mecze w otwartych grupach): kartki w meczu.
const COUNT_COLUMNS: Column[] = [
  { key: 'poland', label: 'Polska', title: 'Kartki Polaków w meczu (żółte — także drugie żółte — i bezpośrednie czerwone); czerwone — w nawiasie: „4 (1▮)” = 4 kartki, w tym 1 czerwona; żółte i czerwone — w dymku. Kolejność: ▼ od największej liczby (przy tej samej — wyżej mecze z czerwoną)', width: '3.75rem' },
  { key: 'rival', label: 'Rywal', title: 'Kartki rywala w meczu (żółte — także drugie żółte — i bezpośrednie czerwone); czerwone — w nawiasie: „4 (1▮)” = 4 kartki, w tym 1 czerwona. Kolejność: ▼ od największej liczby (przy tej samej — wyżej mecze z czerwoną)', width: '3.5rem' },
  { key: 'total', label: 'Razem', title: 'Kartki obu drużyn w meczu. Kolejność: ▼ od największej liczby', width: '3.75rem' },
]
const NESTED_RED_COLUMNS: Column[] = [
  { key: 'redsPoland', label: 'Polska', title: 'Czerwone kartki Polaków w meczu', width: '3.75rem' },
  { key: 'redsRival', label: 'Rywal', title: 'Czerwone kartki rywala w meczu', width: '3.5rem' },
]
// Wg lat / Wg rozgrywek / Dom / wyjazd.
const PERIOD_COUNT_COLUMNS: Column[] = [
  { key: 'matches', label: 'Mecze', title: 'Mecze od 31 maja 1970 r. (bez walkowerów)', width: '4rem' },
  { key: 'clean', label: 'Bez kartki', title: 'Mecze bez kartki Polski — odsetek meczów (ile — w dymku)', width: '5.25rem' },
]
const PM_COLUMNS: Column[] = [
  { key: 'pmPoland', label: 'Polska', title: 'Kartki Polski na mecz (wszystkie kartki ÷ mecze; ile kartek — w dymku)', width: '3.75rem' },
  { key: 'pmRival', label: 'Rywal', title: 'Kartki rywali na mecz', width: '3.5rem' },
  { key: 'pmTotal', label: 'Razem', title: 'Kartki obu drużyn na mecz', width: '3.75rem' },
]
const RED_COLUMNS: Column[] = [
  { key: 'redsPoland', label: 'Polska', title: 'Czerwone kartki Polaków (druga żółta i bezpośrednia czerwona)', width: '3.75rem' },
  { key: 'redsRival', label: 'Rywal', title: 'Czerwone kartki rywali (druga żółta i bezpośrednia czerwona)', width: '3.5rem' },
]
// Wg minut → Polska / rywal.
const BUCKET_COLUMNS: Column[] = [
  { key: 'poland', label: 'Polska', title: 'Kartki Polaków w tym przedziale minut (w doliczonym czasie — w dymku)', width: '3.75rem' },
  { key: 'rival', label: 'Rywal', title: 'Kartki rywali w tym przedziale minut', width: '3.5rem' },
  { key: 'total', label: 'Razem', title: 'Kartki obu drużyn w tym przedziale minut', width: '3.75rem' },
]
const SHARE_COLUMNS: Column[] = [
  { key: 'sharePoland', label: 'Polska', title: 'Udział przedziału w kartkach Polski z listy (kartki z minutą w danych)', width: '3.75rem' },
  { key: 'shareRival', label: 'Rywal', title: 'Udział przedziału w kartkach rywali z listy (kartki z minutą w danych)', width: '3.5rem' },
]
// Zmiennicy.
const SUBS_NOTE = 'Minuty gry bez doliczonego czasu: pierwszy skład — od początku meczu do zejścia (zmiana, czerwona kartka) albo do końca, zmiennik — od wejścia. Tylko mecze z pełnym wyjściowym składem drużyny w danych.'
const AFTER_ENTRY_NOTE = 'Czas od wejścia w pełnych minutach (kartka w minucie wejścia — 0), bez doliczonego czasu — chyba że zmiennik wszedł i dostał kartkę w tej samej minucie meczu (np. 90. i 90+4: 4 min).'
const LINEUP_P90_COLUMNS: Column[] = [
  { key: 'p90Poland', label: 'Polska', title: `Kartki Polaków na 90 minut gry (kartki ÷ minuty gry × 90; ile — w dymku). Zmiennicy grają głównie w końcówkach, gdy kartek jest najwięcej — porównanie w tych samych minutach meczu w ramce. ${SUBS_NOTE}`, width: '3.75rem' },
  { key: 'p90Rival', label: 'Rywal', title: `Kartki rywali na 90 minut gry. ${SUBS_NOTE}`, width: '3.5rem' },
]
const LINEUP_EVERY_COLUMNS: Column[] = [
  { key: 'everyPoland', label: 'Polska', title: 'Kartka Polaka średnio co tyle minut gry (minuty gry ÷ kartki) — to samo co „Na 90 min”, w minutach: mniej = częściej', width: '4.5rem' },
  { key: 'everyRival', label: 'Rywal', title: 'Kartka rywala średnio co tyle minut gry (minuty gry ÷ kartki)', width: '4.5rem' },
]
const LINEUP_BOOKED_COLUMNS: Column[] = [
  { key: 'bookedPoland', label: 'Polska', title: 'Występy Polaków z kartką — odsetek występów (zawodnik z kartką liczy się raz: druga żółta to ten sam występ; ile — w dymku). Zmiennik gra krócej, więc rzadziej zdąży dostać kartkę — zobacz „Minut na występ”', width: '4.5rem' },
  { key: 'bookedRival', label: 'Rywal', title: 'Występy rywali z kartką — odsetek występów', width: '4rem' },
]
const LINEUP_STINT_COLUMNS: Column[] = [
  { key: 'stintPoland', label: 'Polska', title: `Średnio minut gry Polaka na występ. ${SUBS_NOTE}`, width: '3.75rem' },
  { key: 'stintRival', label: 'Rywal', title: 'Średnio minut gry rywala na występ', width: '3.5rem' },
]
// Liczba kartek.
const COUNT_GROUP_COLUMNS: Column[] = [
  { key: 'matches', label: 'Mecze', title: 'Mecze z taką liczbą kartek', width: '4rem' },
  { key: 'share', label: '% meczów', title: 'Odsetek meczów z listy', width: '5rem' },
]
const BALANCE_COLUMNS: Column[] = [
  { key: 'wins', label: 'Z', title: 'Zwycięstwa', width: '2.75rem', tone: 'win' },
  { key: 'draws', label: 'R', title: 'Remisy (także mecze rozstrzygnięte w karnych)', width: '2.75rem', tone: 'draw' },
  { key: 'losses', label: 'P', title: 'Porażki', width: '2.75rem', tone: 'loss' },
]
const PPM_COLUMNS: Column[] = [
  { key: 'ppm', label: 'Pkt/mecz', title: 'Średnia punktów Polski na mecz (3 za zwycięstwo, 1 za remis; karne = remis)', width: '5rem' },
]
// Czerwone.
const RED_MATCH_COLUMNS: Column[] = [{ key: 'matches', label: 'Mecze', title: 'Mecze z czerwoną kartką tej drużyny (ukarany był na boisku)', width: '4rem' }]
function strengthColumns(side: RedSide): { minutes: Column[]; goals: Column[] } {
  const where = side === 'short' ? 'w osłabieniu' : 'w przewadze'
  return {
    minutes: [{ key: 'minutes', label: 'Minuty', title: `Minuty gry Polski ${where} — od czerwonej kartki do końca meczu (90, z dogrywką 120 minut; bez doliczonego czasu)`, width: '4.5rem' }],
    goals: [
      { key: 'scored', label: '+', title: `Gole Polski ${where}`, width: '2.75rem' },
      { key: 'conceded', label: '−', title: `Gole rywala ${where}`, width: '2.75rem' },
    ],
  }
}

// Telefon: krótsze nazwy kolumny zmiennej.
const PHONE_LABELS: Partial<Record<CardsSortKey, string>> = {
  pmPoland: 'PL/mecz', pmRival: 'Ryw./mecz', pmTotal: 'Razem/mecz', redsPoland: 'Czerw. PL', redsRival: 'Czerw. ryw.',
  sharePoland: 'Udział PL', shareRival: 'Udział ryw.', share: '% meczów', scored: 'Gole +', conceded: 'Gole −',
  p90Poland: 'PL/90 min', p90Rival: 'Ryw./90 min', everyPoland: 'PL co', everyRival: 'Ryw. co', bookedPoland: 'PL z kartką',
  bookedRival: 'Ryw. z kartką', stintPoland: 'PL min/wyst.', stintRival: 'Ryw. min/wyst.',
}
// „Według” (telefon) — zaczyna się od napisu z nagłówka kolumny.
const SORT_LABELS: Record<CardsSortKey, string> = {
  date: 'Data', poland: 'Polska (kartki)', rival: 'Rywal (kartki)', total: 'Razem (kartki obu drużyn)', matches: 'Mecze',
  clean: 'Bez kartki (mecze bez kartki Polski)', pmPoland: 'Polska (kartki na mecz)', pmRival: 'Rywal (kartki na mecz)',
  pmTotal: 'Razem (kartki obu drużyn na mecz)', redsPoland: 'Czerwone Polski', redsRival: 'Czerwone rywali',
  sharePoland: 'Udział Polski', shareRival: 'Udział rywali', share: '% meczów', wins: 'Z (zwycięstwa)', draws: 'R (remisy)',
  losses: 'P (porażki)', ppm: 'Pkt/mecz (punkty Polski na mecz)', minutes: 'Minuty', scored: '+ (gole Polski)', conceded: '− (gole rywala)',
  p90Poland: 'Polska (kartki na 90 min gry)', p90Rival: 'Rywal (kartki na 90 min gry)',
  everyPoland: 'Polska (kartka co … minut gry)', everyRival: 'Rywal (kartka co … minut gry)',
  bookedPoland: 'Polska (% występów z kartką)', bookedRival: 'Rywal (% występów z kartką)',
  stintPoland: 'Polska (minut na występ)', stintRival: 'Rywal (minut na występ)',
}
const FIRST_LABELS: Record<CardsView, string> = {
  none: 'Data', records: 'Rekord', minutes: 'Minuty', subs: 'Zawodnicy', year: 'Rok', competition: 'Rozgrywki', venue: 'Miejsce', count: 'Liczba kartek', reds: 'Przy czerwonej',
}
const FIRST_ORDER: Record<CardsView, KvOrderLabels> = {
  none: KV_ORDER_DATE,
  records: KV_ORDER_DATE,
  minutes: { asc: 'od 1. minuty', desc: 'od końca meczu' },
  subs: { asc: 'od składu', desc: 'od zmienników' },
  year: KV_ORDER_DATE,
  competition: { desc: 'od turniejów', asc: 'odwrotnie' },
  venue: { desc: 'od domu', asc: 'odwrotnie' },
  count: { asc: 'od 0', desc: 'od największej' },
  reds: { desc: 'od prowadzenia', asc: 'od straty' },
}
const PER_MATCH_KEYS = new Set<CardsSortKey>(['pmPoland', 'pmRival', 'pmTotal', 'ppm', 'p90Poland', 'p90Rival'])
const SHARE_KEYS = new Set<CardsSortKey>(['clean', 'share', 'sharePoland', 'shareRival', 'bookedPoland', 'bookedRival'])
// Minuty: „kartka co” — „538 min”, „minut na występ” — „26”.
const EVERY_KEYS = new Set<CardsSortKey>(['everyPoland', 'everyRival'])
const STINT_KEYS = new Set<CardsSortKey>(['stintPoland', 'stintRival'])

// Sortowanie dostępne w widoku (Rekordy — stała kolejność wierszy).
function sortKeysOf(view: CardsView): readonly CardsSortKey[] {
  switch (view) {
    case 'none': return ['date', 'poland', 'rival', 'total']
    case 'records': return []
    case 'minutes': return ['date', 'poland', 'rival', 'total']
    case 'subs': return ['date', 'p90Poland', 'p90Rival', 'everyPoland', 'everyRival', 'bookedPoland', 'bookedRival', 'stintPoland', 'stintRival']
    case 'year':
    case 'competition':
    case 'venue': return ['date', 'matches', 'clean', 'pmPoland', 'pmRival', 'pmTotal', 'redsPoland', 'redsRival']
    case 'count': return ['date', 'matches', 'wins', 'draws', 'losses', 'ppm']
    case 'reds': return ['date', 'matches', 'wins', 'draws', 'losses', 'minutes', 'scored', 'conceded']
  }
}
// Kolejność na start: data ▼; Wg minut — od 1. minuty, Zmiennicy — od pierwszego składu, Liczba kartek — od 0 kartek.
const DEFAULT_DIR: Record<CardsView, SortDir> = { none: 'desc', records: 'desc', minutes: 'asc', subs: 'asc', year: 'desc', competition: 'desc', venue: 'desc', count: 'asc', reds: 'desc' }
// Telefon: kolumny stałe i kolumna zmienna na start.
type PhoneVariable = CardsSortKey | 'balance'
const FIXED_KEYS: Record<CardsView, readonly CardsSortKey[]> = {
  none: ['date'], records: [], minutes: ['date', 'poland'], subs: ['date', 'p90Poland'], year: ['date', 'matches'], competition: ['date', 'matches'], venue: ['date', 'matches'],
  count: ['date', 'matches'], reds: ['date', 'matches'],
}
const DEFAULT_VARIABLE: Record<CardsView, PhoneVariable> = {
  none: 'poland', records: 'date', minutes: 'rival', subs: 'everyPoland', year: 'pmPoland', competition: 'pmPoland', venue: 'pmPoland', count: 'ppm', reds: 'balance',
}

// Siatki: mecz (pozycja, data, mecz, wynik) i kolumny widoku. Tabele mieszczą się w szerokości karty (ok. 59 rem) —
// mecze w otwartej grupie są wcięte (md:pl-8), kolumny liczb stoją pod kolumnami grupy (prawa krawędź).
const LEAD = '2.25rem 6.5rem minmax(13rem,1fr) 9.5rem'
const LEAD_TRACKS = [2.25, 6.5, 13, 9.5]
const LEAD_NARROW = '2.25rem 6.5rem minmax(12rem,1fr) 9.5rem'
const LEAD_NARROW_TRACKS = [2.25, 6.5, 12, 9.5]
const BOOKED_MIN = 11
const RECORD_VALUE_WIDTH = '15rem'
const RED_CELL_MIN = 10
const SUB_CELL_MIN = 9
const PHONE_ROW = `${MOBILE_DATE_COL} minmax(0,1fr) ${MOBILE_SCORE_COL} ${MOBILE_WIDE_COL}`
const PHONE_GROUP = `minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_BALANCE_COL} + 1px)`

function minRem(tracks: readonly number[]): number {
  return Math.ceil(tracks.reduce((sum, width) => sum + width, 0) + 0.75 * (tracks.length - 1) + 1.75)
}

type RowKind =
  | { kind: 'all' }
  | { kind: 'period' }
  | { kind: 'count' }
  | { kind: 'bucket'; bucket: string }
  | { kind: 'record'; key: CardRecordKey }
  | { kind: 'red'; side: RedSide }
  | { kind: 'lineup'; role: LineupRole }

function rowGrid(kind: RowKind): { style: CSSProperties; minRem: number } {
  switch (kind.kind) {
    case 'all':
      return { style: kvGridStyle(`${LEAD} minmax(${BOOKED_MIN}rem,1fr) ${groupWidth(COUNT_COLUMNS)}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, BOOKED_MIN, groupRem(COUNT_COLUMNS)]) }
    case 'period':
      return { style: kvGridStyle(`${LEAD} ${groupWidth(COUNT_COLUMNS)} ${groupWidth(NESTED_RED_COLUMNS)}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, groupRem(COUNT_COLUMNS), groupRem(NESTED_RED_COLUMNS)]) }
    case 'count':
      return { style: kvGridStyle(`${LEAD} ${groupWidth(COUNT_COLUMNS)}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, groupRem(COUNT_COLUMNS)]) }
    case 'bucket':
      return { style: kvGridStyle(`${LEAD} ${groupWidth(BUCKET_COLUMNS)} ${groupWidth(SHARE_COLUMNS)}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, groupRem(BUCKET_COLUMNS), groupRem(SHARE_COLUMNS)]) }
    case 'record':
      return { style: kvGridStyle(`${LEAD} ${RECORD_VALUE_WIDTH}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, rem(RECORD_VALUE_WIDTH)]) }
    case 'red': {
      const columns = strengthColumns(kind.side)
      return {
        style: kvGridStyle(`${LEAD_NARROW} minmax(${RED_CELL_MIN}rem,1fr) ${groupWidth(columns.minutes)} ${groupWidth(columns.goals)}`, PHONE_ROW),
        minRem: minRem([...LEAD_NARROW_TRACKS, RED_CELL_MIN, groupRem(columns.minutes), groupRem(columns.goals)]),
      }
    }
    case 'lineup':
      return { style: kvGridStyle(`${LEAD_NARROW} minmax(${SUB_CELL_MIN}rem,1fr)`, PHONE_ROW), minRem: minRem([...LEAD_NARROW_TRACKS, SUB_CELL_MIN]) }
  }
}

const PERIOD_GRID = kvGridStyle(`minmax(8rem,1fr) ${groupWidth(PERIOD_COUNT_COLUMNS)} ${groupWidth(PM_COLUMNS)} ${groupWidth(RED_COLUMNS)}`, PHONE_GROUP)
const PERIOD_MIN_REM = Math.max(minRem([8, groupRem(PERIOD_COUNT_COLUMNS), groupRem(PM_COLUMNS), groupRem(RED_COLUMNS)]), rowGrid({ kind: 'period' }).minRem + 2)
const MINUTE_GRID = kvGridStyle(`minmax(8rem,1fr) ${groupWidth(BUCKET_COLUMNS)} ${groupWidth(SHARE_COLUMNS)}`, PHONE_GROUP)
const MINUTE_MIN_REM = Math.max(minRem([8, groupRem(BUCKET_COLUMNS), groupRem(SHARE_COLUMNS)]), rowGrid({ kind: 'bucket', bucket: '' }).minRem + 2)
const LINEUP_SECTIONS = [LINEUP_P90_COLUMNS, LINEUP_EVERY_COLUMNS, LINEUP_BOOKED_COLUMNS, LINEUP_STINT_COLUMNS]
const SUBS_GRID = kvGridStyle(`minmax(9rem,1fr) ${LINEUP_SECTIONS.map(groupWidth).join(' ')}`, PHONE_GROUP)
const SUBS_MIN_REM = Math.max(minRem([9, ...LINEUP_SECTIONS.map(groupRem)]), rowGrid({ kind: 'lineup', role: 'subs' }).minRem + 2)
const COUNT_GRID = kvGridStyle(`minmax(8rem,1fr) ${groupWidth(COUNT_GROUP_COLUMNS)} ${groupWidth(BALANCE_COLUMNS)} ${groupWidth(PPM_COLUMNS)}`, PHONE_GROUP)
const COUNT_MIN_REM = Math.max(minRem([8, groupRem(COUNT_GROUP_COLUMNS), groupRem(BALANCE_COLUMNS), groupRem(PPM_COLUMNS)]), rowGrid({ kind: 'count' }).minRem + 2)
function redGrid(side: RedSide): { style: CSSProperties; minRem: number } {
  const columns = strengthColumns(side)
  return {
    style: kvGridStyle(`minmax(8rem,1fr) ${groupWidth(RED_MATCH_COLUMNS)} ${groupWidth(BALANCE_COLUMNS)} ${groupWidth(columns.minutes)} ${groupWidth(columns.goals)}`, PHONE_GROUP),
    minRem: Math.max(minRem([8, groupRem(RED_MATCH_COLUMNS), groupRem(BALANCE_COLUMNS), groupRem(columns.minutes), groupRem(columns.goals)]), rowGrid({ kind: 'red', side }).minRem + 2),
  }
}
const RECORD_GRID = kvGridStyle('minmax(13rem,1fr) 6.5rem minmax(18rem,1.6fr)', `minmax(0,1fr) ${MOBILE_BALANCE_COL}`)
const RECORD_MIN_REM = Math.max(minRem([13, 6.5, 18]), rowGrid({ kind: 'record', key: 'total' }).minRem + 2)

// Rekordy.
type CardRecordDef = { key: CardRecordKey; label: string; title: string }
const RECORD_DEFS: readonly CardRecordDef[] = [
  { key: 'total', label: 'Najwięcej kartek w meczu', title: 'Kartki obu drużyn w meczu (żółte — także drugie żółte — i bezpośrednie czerwone)' },
  { key: 'poland', label: 'Najwięcej kartek Polski', title: 'Kartki Polaków w meczu' },
  { key: 'rival', label: 'Najwięcej kartek rywala', title: 'Kartki rywala w meczu' },
  { key: 'reds', label: 'Najwięcej czerwonych', title: 'Czerwone kartki obu drużyn w meczu (druga żółta i bezpośrednia czerwona); przy tej samej liczbie — więcej kartek' },
  { key: 'redsPoland', label: 'Najwięcej czerwonych Polaków', title: 'Czerwone kartki Polaków w meczu (druga żółta i bezpośrednia czerwona); przy tej samej liczbie — więcej kartek Polski; w dopisku ukarani' },
  { key: 'fastestPoland', label: 'Najszybsza kartka Polaka', title: 'Najwcześniejsza kartka Polaka w meczu (żółta albo czerwona)' },
  { key: 'fastestSub', label: 'Najszybsza kartka zmiennika', title: 'Zmiennik Polski — najmniej minut od wejścia na boisko do kartki (0 — kartka w minucie wejścia)' },
  { key: 'fastestRedPoland', label: 'Najszybsza czerwona Polaka', title: 'Najwcześniejsza czerwona kartka Polaka w meczu (druga żółta albo bezpośrednia czerwona)' },
  { key: 'fastestRedRival', label: 'Najszybsza czerwona rywala', title: 'Najwcześniejsza czerwona kartka rywala w meczu (druga żółta albo bezpośrednia czerwona)' },
  { key: 'longestShort', label: 'Najdłużej w osłabieniu', title: 'Najwięcej minut gry Polski w osłabieniu w meczu — od czerwonej do końca meczu (90, z dogrywką 120 minut; bez doliczonego czasu); w dopisku pierwsza czerwona i gole w tym czasie' },
  { key: 'longestAdvantage', label: 'Najdłużej w przewadze', title: 'Najwięcej minut gry Polski w przewadze w meczu — od czerwonej rywala do końca meczu (bez doliczonego czasu); w dopisku pierwsza czerwona i gole w tym czasie' },
]
const RECORD_ROWS_SHOWN = 10

const VIEW_OPTIONS: ReadonlyArray<{ key: CardsView; label: string; title: string }> = [
  { key: 'none', label: 'Wszystkie', title: 'Mecze od 1970 r.: ukarani Polacy, kartki Polski i rywala; rozwinięcie — kartki po kolei i sędzia' },
  { key: 'records', label: 'Rekordy', title: 'Rekordy meczów: najwięcej kartek, najszybsze kartki i czerwone, najdłuższa gra w osłabieniu i w przewadze' },
  { key: 'minutes', label: 'Wg minut', title: 'Kartki Polski i rywali w przedziałach po 15 minut meczu' },
  { key: 'subs', label: 'Zmiennicy', title: 'Czy zmiennicy dostają kartki częściej niż pierwszy skład: na 90 minut gry, co ile minut, w ilu występach — i po ilu minutach od wejścia' },
  { key: 'year', label: 'Wg lat', title: 'Kartki na mecz, czerwone i mecze bez kartki Polski w kolejnych latach' },
  { key: 'competition', label: 'Wg rozgrywek', title: 'Kartki na mecz według rozgrywek — turnieje finałowe, eliminacje, baraże, Liga Narodów, towarzyskie' },
  { key: 'venue', label: 'Dom / wyjazd', title: 'Kartki na mecz u siebie, na wyjeździe i na terenie neutralnym' },
  { key: 'count', label: 'Liczba kartek', title: 'W ilu meczach Polska (rywal, obie drużyny) dostała 0, 1, 2… kartek — i jakie były wyniki' },
  { key: 'reds', label: 'Czerwone', title: 'Mecze z czerwoną kartką: gra w osłabieniu i w przewadze — wyniki, minuty, gole; stan meczu w chwili kartki' },
]
const VIEW_LABELS = Object.fromEntries(VIEW_OPTIONS.map((option) => [option.key, option.label])) as Record<CardsView, string>
const SIDE_OPTIONS: ReadonlyArray<{ key: CardCountSide; label: string; title: string }> = [
  { key: 'poland', label: 'Polski', title: 'Liczba kartek Polaków w meczu' },
  { key: 'rival', label: 'Rywala', title: 'Liczba kartek rywala w meczu' },
  { key: 'both', label: 'Obu drużyn', title: 'Liczba kartek obu drużyn w meczu razem' },
]
const RED_OPTIONS: ReadonlyArray<{ key: RedSide; label: string; title: string }> = [
  { key: 'short', label: 'W osłabieniu', title: 'Mecze, w których Polak dostał czerwoną kartkę na boisku — Polska grała w osłabieniu' },
  { key: 'adv', label: 'W przewadze', title: 'Mecze, w których rywal dostał czerwoną kartkę na boisku — Polska grała w przewadze' },
]
const CHART_SHOW_OPTIONS: Record<'year' | 'subs', ReadonlyArray<{ key: CardsChartShow; label: string; title: string }>> = {
  year: [
    { key: 'lines', label: 'PL/rywal na mecz', title: 'Kartki Polski i rywali na mecz w kolejnych latach — dwie linie' },
    { key: 'total', label: 'Razem na mecz', title: 'Kartki obu drużyn na mecz w kolejnych latach — słupki i średnia' },
  ],
  subs: [
    { key: 'compare', label: 'Pierwszy skład / zmiennicy', title: 'Kartki na 90 minut gry — pierwszy skład i zmiennicy, Polska i rywale' },
    { key: 'entry', label: 'Po wejściu — Polska', title: 'Kartki zmienników Polski na 90 minut gry w przedziałach po 5 minut od wejścia na boisko; przerywana linia — pierwszy skład' },
    { key: 'entryRival', label: 'Po wejściu — rywale', title: 'Kartki zmienników rywali na 90 minut gry w przedziałach po 5 minut od wejścia na boisko; przerywana linia — pierwszy skład rywali' },
  ],
}
const COMPETITION_SHORT: Record<CompetitionKind, string> = { tournament: 'Turnieje', qualifiers: 'Elim.', playoffs: 'Baraże', nations: 'LN', other: 'Inne', friendly: 'Tow.' }

// Belka „Na wykresie” — przy każdym wykresie, także z jednym wykresem (jeden zapalony przycisk z nazwą; zasada §18 od
// 2026-12-14, przypomniana przez użytkownika 2026-12-16). Belka widoku (Liczba kartek, Czerwone) jest tylko przy
// tabeli: przy wykresie jej wybory są przyciskami tej belki, nazwanymi tym, co pokazuje wykres — ten sam stan
// w adresie (`side`, `red`, `cshow`), więc po powrocie do tabeli belka widoku pokazuje ten sam wybór.
type ChartBarOption = { key: string; label: string; title: string; patch: Partial<CardsUi> }
const SORT_RESET = { sort: null, dir: 'desc' as const, show: null }
const CHART_BAR_OPTIONS: Record<Exclude<CardsView, 'records'>, readonly ChartBarOption[]> = {
  none: [{ key: 'count', label: 'Mecze wg liczby kartek', title: 'W ilu meczach Polska (słupki w górę) i rywal (słupki w dół) dostali 0, 1, 2… kartek', patch: {} }],
  minutes: [{ key: 'sides', label: 'Polska / rywal', title: 'Kartki Polaków i rywali w przedziałach po 15 minut meczu', patch: {} }],
  subs: CHART_SHOW_OPTIONS.subs.map((option) => ({ ...option, patch: { cshow: option.key } })),
  year: CHART_SHOW_OPTIONS.year.map((option) => ({ ...option, patch: { cshow: option.key } })),
  competition: [{ key: 'pairs', label: 'PL/rywal na mecz', title: 'Kartki Polski i rywali na mecz w każdym rodzaju rozgrywek — dwa słupki obok siebie', patch: {} }],
  venue: [{ key: 'pairs', label: 'PL/rywal na mecz', title: 'Kartki Polski i rywali na mecz u siebie, na wyjeździe i na terenie neutralnym — dwa słupki obok siebie', patch: {} }],
  // Pkt/mecz pierwszy i na start (prośba użytkownika 2026-12-17).
  count: [
    { key: 'ppm', label: 'Pkt/mecz — kartki Polski', title: 'Średnia punktów Polski na mecz według liczby kartek Polaków — linia; przerywana — średnia wszystkich meczów z listy', patch: { side: 'poland', cshow: null, ...SORT_RESET } },
    { key: 'poland', label: 'Kartki Polski', title: 'Wyniki Polski (Z / R / P) według liczby kartek Polaków w meczu', patch: { side: 'poland', cshow: 'split', ...SORT_RESET } },
    { key: 'rival', label: 'Kartki rywala', title: 'Wyniki Polski (Z / R / P) według liczby kartek rywala w meczu', patch: { side: 'rival', cshow: 'split', ...SORT_RESET } },
    { key: 'both', label: 'Kartki obu drużyn', title: 'Wyniki Polski (Z / R / P) według liczby kartek obu drużyn w meczu', patch: { side: 'both', cshow: 'split', ...SORT_RESET } },
  ],
  reds: [
    { key: 'short', label: 'W osłabieniu', title: 'Wyniki meczów z czerwoną kartką Polaka — według stanu meczu w chwili kartki', patch: { red: 'short', ...SORT_RESET } },
    { key: 'adv', label: 'W przewadze', title: 'Wyniki meczów z czerwoną kartką rywala — według stanu meczu w chwili kartki', patch: { red: 'adv', ...SORT_RESET } },
  ],
}

function chartTitleOf(view: CardsView): string {
  switch (view) {
    case 'none': return 'Wykres — w ilu meczach Polska i rywal dostali 0, 1, 2… kartek'
    case 'minutes': return 'Wykres — kartki Polski i rywali w przedziałach minut'
    case 'subs': return 'Wykres — kartki na 90 minut: pierwszy skład i zmiennicy; zmiennicy według czasu od wejścia'
    case 'year': return 'Wykres — kartki na mecz w kolejnych latach (tylko na komputerze)'
    case 'competition': return 'Wykres — kartki Polski i rywali na mecz według rozgrywek'
    case 'venue': return 'Wykres — kartki Polski i rywali na mecz: dom, wyjazd, teren neutralny'
    case 'count': return 'Wykres — wyniki (Z / R / P) i punkty na mecz według liczby kartek w meczu'
    case 'reds': return 'Wykres — wyniki (Z / R / P) według stanu meczu w chwili czerwonej kartki'
    case 'records': return ''
  }
}

const CHART_LOADING = () => (
  <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
    Wczytywanie wykresu…
  </div>
)
const CardsBarsChart = dynamic(() => import('@/components/matches/CardsCharts').then((module) => module.CardsBarsChart), { ssr: false, loading: CHART_LOADING })
const LineupCompareChart = dynamic(() => import('@/components/matches/CardsCharts').then((module) => module.LineupCompareChart), { ssr: false, loading: CHART_LOADING })
const CardCountChart = dynamic(() => import('@/components/matches/CardsCharts').then((module) => module.CardCountChart), { ssr: false, loading: CHART_LOADING })
const ResultSplitChart = dynamic(() => import('@/components/matches/ResultsCharts').then((module) => module.ResultSplitChart), { ssr: false, loading: CHART_LOADING })

// ---------------------------------------------------------------------------
// Drobne komponenty
// ---------------------------------------------------------------------------

function CardIcon({ kind, className }: { kind: FlowCard['kind']; className?: string }) {
  const Icon = kind === 'yellow' ? YellowCardIcon : kind === 'second' ? SecondYellowCardIcon : RedCardIcon
  return <Icon className={className} />
}

// Kartki drużyny w meczu; czerwone — w nawiasie liczba i ikona: „4 (1▮)” (uwaga użytkownika 2026-12-16: sama ikona
// przy liczbie, „4▮”, czytała się jak cztery czerwone).
function TallyValue({ tally }: { tally: CardTally }) {
  if (tally.cards === 0) return <span className="text-[var(--kv-text-subtle)]">0</span>
  return (
    <span className="inline-flex items-baseline justify-center whitespace-nowrap" data-tooltip={`Żółte ${tally.yellows}, czerwone ${tally.reds}`}>
      {tally.cards}
      {tally.reds > 0 ? (
        <span className="ml-1 inline-flex items-center self-center text-[13px] font-semibold text-[var(--kv-text-muted)]">
          ({tally.reds}
          <RedCardIcon className="-mx-0.5 h-3.5 w-3.5 shrink-0" />)
        </span>
      ) : null}
    </span>
  )
}

function CountValue({ value }: { value: number }) {
  return <span className={value > 0 ? '' : 'text-[var(--kv-text-subtle)]'}>{value}</span>
}

function cardTeam(match: PublicMatch, card: { side: FlowCard['side'] }): { fifa: string | null; name: string } {
  return card.side === 1 ? { fifa: match.homeFifa, name: match.homeTeamName } : { fifa: match.awayFifa, name: match.awayTeamName }
}

function cardLine(card: FlowCard): string {
  const where = card.onPitch === 'off' ? ' (poza boiskiem)' : card.onPitch === 'sub' ? ' (zmiennik)' : ''
  return `${card.minute !== null ? `${formatGoalMinute(card)} ` : ''}${card.player ? displayName(card.player) : 'zawodnik nieznany'} — ${CARD_KIND_LABELS[card.kind]}${where}`
}

// Wszystkie: ukarani Polacy w wierszu meczu (komputer) — ikony kartek przy nazwisku (żółta i druga żółta jednego
// zawodnika — obie), pełne nazwiska i minuty w dymku.
function BookedCell({ flow }: { flow: MatchFlow }) {
  const cards = flow.cards.filter((card) => card.polish)
  if (cards.length === 0) return <span className="text-[14px] text-[var(--kv-text-subtle)] max-md:hidden">–</span>
  const players: Array<{ key: string; name: string; cards: FlowCard[] }> = []
  for (const card of cards) {
    const key = card.player?.id ?? `unknown-${card.order}`
    let player = players.find((item) => item.key === key)
    if (!player) {
      player = { key, name: card.player ? surnameOf(card.player) : 'nieznany', cards: [] }
      players.push(player)
    }
    player.cards.push(card)
  }
  return (
    <span className="block min-w-0 truncate whitespace-nowrap text-[14px] font-semibold text-[var(--kv-text)] max-md:hidden" data-tooltip={cards.map(cardLine).join(' · ')}>
      {players.map((player, index) => (
        <Fragment key={player.key}>
          {index > 0 ? <span className="font-normal text-[var(--kv-text-subtle)]">, </span> : null}
          <span className="mr-0.5 inline-flex align-[-3px]">
            {player.cards.map((card, cardIndex) => <CardIcon key={cardIndex} kind={card.kind} className="-mx-0.5 h-4 w-4" />)}
          </span>
          {player.name}
        </Fragment>
      ))}
    </span>
  )
}

// Rozwinięcie meczu: kartki obu drużyn po kolei (minuta, kartka, flaga, zawodnik — Polak pogrubiony), sędzia, strona meczu.
function MatchCardsDetails({ match, flow, href, nested }: { match: PublicMatch; flow: MatchFlow; href: string; nested: boolean }) {
  const referee = flow.referee
  return (
    <div
      className={`border-t border-[var(--kv-row-border)] ${nested ? 'pl-6 md:pl-14' : 'pl-3 md:pl-8'} pr-2`}
      style={{ backgroundColor: 'var(--kv-row-bg)', backgroundImage: 'linear-gradient(var(--kv-marked-shade), var(--kv-marked-shade))' }}
    >
      <div className="max-w-[34rem] py-2">
        {flow.cards.length === 0 ? <div className="py-1 text-[14px] text-[var(--kv-text-muted)]">Mecz bez kartek.</div> : null}
        {flow.cards.map((card, index) => {
          const team = cardTeam(match, card)
          return (
            <div key={index} className="grid grid-cols-[3.5rem_2rem_minmax(0,1fr)] items-center gap-2 py-1 text-[14px] md:grid-cols-[4rem_2.25rem_minmax(0,1fr)]">
              <span className="text-right font-semibold tabular-nums text-[var(--kv-text-muted)]">{formatGoalMinute(card)}</span>
              <span className="flex justify-center" data-tooltip={CARD_KIND_LABELS[card.kind]}><CardIcon kind={card.kind} className="h-5 w-5" /></span>
              <span className="flex min-w-0 items-center gap-2">
                <CountryFlag fifaCode={team.fifa} countryName={team.name} className={SMALL_FLAG} />
                <span className={`truncate ${card.polish ? 'font-semibold text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}`}>
                  <span className="max-md:hidden">{card.player ? displayName(card.player) : 'zawodnik nieznany'}</span>
                  <span className="md:hidden">{card.player ? shortDisplayName(card.player) : 'nieznany'}</span>
                  {card.onPitch === 'off' ? (
                    <span className="font-normal text-[var(--kv-text-subtle)]" data-tooltip="Ukarany poza boiskiem — rezerwowy albo już zmieniony (czerwona nie osłabiła drużyny)"> · poza boiskiem</span>
                  ) : card.onPitch === 'sub' ? (
                    <span className="font-normal text-[var(--kv-text-subtle)]"> · zmiennik</span>
                  ) : null}
                </span>
              </span>
            </div>
          )
        })}
        {referee ? (
          <div className="mt-1 flex min-w-0 items-center gap-2 border-t border-[var(--kv-row-border)] pt-2 text-[14px] text-[var(--kv-text-muted)]">
            <span className="shrink-0">Sędzia:</span>
            {referee.country ? <CountryFlag fifaCode={referee.country.fifa_code} countryName={referee.country.name} className={SMALL_FLAG} /> : null}
            <SmartPrefetchLink href={`/people/${referee.person.id}`} className="truncate font-semibold text-[var(--kv-text)] hover:underline">
              {displayName(referee.person)}
            </SmartPrefetchLink>
          </div>
        ) : null}
      </div>
      <KvExpansionLink href={href}>Strona meczu</KvExpansionLink>
    </div>
  )
}

// Rekordy, mecze rozwiniętego rekordu (komputer): wartość i dopisek.
function RecordCell({ record }: { record: RecordValue | null }) {
  if (!record) return <span className="text-[14px] text-[var(--kv-text-subtle)] max-md:hidden">–</span>
  return (
    <span className="min-w-0 truncate text-[14px] max-md:hidden" data-tooltip={record.detail ?? undefined}>
      <span className="text-[16px] font-bold tabular-nums text-[var(--kv-text)]">{record.text}</span>
      {record.detail ? <span className="text-[var(--kv-text-muted)]"> · {record.detail}</span> : null}
    </span>
  )
}

// Czerwone, mecz w otwartej grupie (komputer): pierwsza czerwona drużyny — minuta, kartka, nazwisko i wynik w chwili kartki.
function RedMomentCell({ match, moment, reds }: { match: PublicMatch; moment: RedMoment; reds: readonly FlowCard[] }) {
  const { card } = moment
  const [home, away] = homeAway(match, moment.scoreFor, moment.scoreAgainst)
  const more = reds.length - 1
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-[14px] max-md:hidden" data-tooltip={reds.map(cardLine).join(' · ')}>
      <span className="shrink-0 font-semibold tabular-nums text-[var(--kv-text-muted)]">{formatGoalMinute(card)}</span>
      <CardIcon kind={card.kind} className="h-4 w-4 shrink-0" />
      <span className={`min-w-0 truncate ${card.polish ? 'font-semibold text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}`}>
        {card.player ? surnameOf(card.player) : 'nieznany'}
        {more > 0 ? <span className="font-normal text-[var(--kv-text-muted)]"> +{more}</span> : null}
      </span>
      <span className="shrink-0"><StateChip home={home} away={away} state={moment.state} title="Wynik w chwili czerwonej kartki" /></span>
    </span>
  )
}

function lineupCardLine(item: LineupItem): string {
  const { card } = item
  const name = card.player ? displayName(card.player) : 'zawodnik nieznany'
  if (card.onPitch !== 'sub' || card.entered === null) return `${name} — ${CARD_KIND_LABELS[card.kind]} ${formatGoalMinute(card)}`
  return `${name} — wszedł ${formatEntryMinute(card)}, ${CARD_KIND_LABELS[card.kind]} ${formatGoalMinute(card)}${item.after !== null ? ` (${item.after} min po wejściu)` : ''}`
}

// Zmiennicy, mecz w otwartej grupie (komputer): kartka zawodnika z pierwszego składu (minuta) albo zmiennika (minuta
// wejścia i kartki) — ikona, nazwisko (Polak pogrubiony), „+1” przy kilku; wszystkie w dymku.
function LineupCardCell({ items }: { items: readonly LineupItem[] }) {
  const first = items[0]
  if (!first) return <span className="max-md:hidden" />
  const { card } = first
  const more = items.length - 1
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-[14px] max-md:hidden" data-tooltip={items.map(lineupCardLine).join(' · ')}>
      <CardIcon kind={card.kind} className="h-4 w-4 shrink-0" />
      <span className={`min-w-0 truncate ${card.polish ? 'font-semibold text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}`}>
        {card.player ? surnameOf(card.player) : 'nieznany'}
        {more > 0 ? <span className="font-normal text-[var(--kv-text-muted)]"> +{more}</span> : null}
      </span>
      <span className="shrink-0 tabular-nums text-[var(--kv-text-muted)]">
        {card.onPitch === 'sub' && card.entered !== null ? `${formatEntryMinute(card)} → ${formatGoalMinute(card)}` : formatGoalMinute(card)}
      </span>
    </span>
  )
}

function formatValue(key: CardsSortKey, value: number | null | undefined): string {
  if (value === null || value === undefined) return '–'
  if (PER_MATCH_KEYS.has(key)) return formatPerMatch(value)
  if (SHARE_KEYS.has(key)) return formatShare(value)
  if (EVERY_KEYS.has(key)) return `${formatNumber(Math.round(value))} min`
  if (STINT_KEYS.has(key)) return formatNumber(Math.round(value))
  return formatNumber(value)
}

function groupCell(group: CardGroup, key: PhoneVariable): ReactNode {
  if (key === 'balance') {
    return (
      <>
        <span className={KV_TONE_CLASS.win}>{group.values.wins ?? 0}</span>-<span className={KV_TONE_CLASS.draw}>{group.values.draws ?? 0}</span>-<span className={KV_TONE_CLASS.loss}>{group.values.losses ?? 0}</span>
      </>
    )
  }
  const text = formatValue(key, group.values[key])
  const title = group.titles?.[key]
  return title ? <span data-tooltip={title}>{text}</span> : text
}

// ---------------------------------------------------------------------------
// Zakładka
// ---------------------------------------------------------------------------

type CardsTabProps = {
  active: boolean
  state: CardsUi
  onChange: (patch: Partial<CardsUi>, push?: boolean) => void
  // Mecze z zakresu filtrów i szukaj (tryb Rozegrane) — liczą się te od 31 maja 1970 r. z przebiegiem.
  matches: readonly PublicMatch[]
  flows: ReadonlyMap<number, MatchFlow>
  numbers: ReadonlyMap<number, number>
  // Zbiór „podsumowanie meczu” jeszcze się wczytuje / błąd wczytania.
  pending: boolean
  error: string | null
  // Filtry nie obejmują żadnego meczu od 1970 r.
  noCardMatches: boolean
  matchHref: (match: PublicMatch) => string
  desktop: boolean
  // Zmiana adresu (filtry, widok…) — „Pokaż więcej” od początku.
  resetKey: string
}

export function useMatchCardsTab({
  active,
  state,
  onChange,
  matches,
  flows,
  numbers,
  pending,
  error,
  noCardMatches,
  matchHref,
  desktop,
  resetKey,
}: CardsTabProps): { stats: CardStats; label: string; isDefault: boolean; content: ReactNode } {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  // Rozwinięty mecz (kartki po kolei) — jeden naraz; klucz: miejsce na liście i numer meczu.
  const [openMatch, setOpenMatch] = useState<string | null>(null)
  const [page, setPage] = useState({ key: resetKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === resetKey ? page.count : KV_PAGE_SIZE

  const view = state.view
  const countSide = state.side
  const redSide = state.red

  const scope = useMemo(() => {
    if (!active) return []
    const list: CardEntry[] = []
    for (const match of matches) {
      if (!cardsCount(match.date)) continue
      const flow = flows.get(match.idx)
      if (!flow) continue
      list.push({ match, number: numbers.get(match.idx) ?? null, flow, cards: matchCards(flow) })
    }
    return list.sort((a, b) => dateValue(b.match) - dateValue(a.match))
  }, [active, matches, flows, numbers])

  // Sortowanie: klucze widoku; inne klucze z adresu — kolejność na start.
  const sortKeys = sortKeysOf(view)
  const defaultDir = DEFAULT_DIR[view]
  const sortValid = state.sort !== null && sortKeys.includes(state.sort)
  const sortKey: CardsSortKey = sortValid && state.sort ? state.sort : 'date'
  const sortDir: SortDir = sortValid ? state.dir : defaultDir
  const fixedKeys = FIXED_KEYS[view]
  const defaultVariable = DEFAULT_VARIABLE[view]
  const phoneVariable: PhoneVariable = fixedKeys.includes(sortKey)
    ? state.show && sortKeys.includes(state.show) && !fixedKeys.includes(state.show) ? state.show : defaultVariable
    : sortKey

  const presentationAvailable = view !== 'records'
  const presentation: KvPresentation = presentationAvailable && state.as === 'chart' && (view !== 'year' || desktop) ? 'chart' : 'table'
  const chartShows = view === 'year' || view === 'subs' ? CHART_SHOW_OPTIONS[view] : null
  // Liczba kartek: linia Pkt/mecz według kartek Polaków — wykres na start (zawsze kartki Polaków, także gdy w adresie
  // inna strona); wyniki Z / R / P — `cshow=split`.
  const countPpm = view === 'count' && state.cshow !== 'split'
  const chartShow: CardsChartShow | null = chartShows ? chartShows.find((option) => option.key === state.cshow)?.key ?? chartShows[0].key : null

  // Wszystkie: mecze w kolejności sortowania (kartki: przy tej samej liczbie — wyżej mecze z czerwoną; potem data ▼).
  const listEntries = useMemo(() => {
    if (view !== 'none') return []
    const factor = sortDir === 'asc' ? 1 : -1
    const value = (entry: CardEntry): number => {
      switch (sortKey) {
        case 'poland': return entry.cards.poland.cards + entry.cards.poland.reds / 10
        case 'rival': return entry.cards.rival.cards + entry.cards.rival.reds / 10
        case 'total': return entry.cards.total + (entry.cards.poland.reds + entry.cards.rival.reds) / 10
        default: return dateValue(entry.match)
      }
    }
    return [...scope].sort((a, b) => factor * (value(a) - value(b)) || dateValue(b.match) - dateValue(a.match))
  }, [view, scope, sortKey, sortDir])

  // Zmiennicy: pierwszy skład i zmiennicy, kartki zmienników według czasu od wejścia.
  const subsData = useMemo(() => (view === 'subs' ? subsDataOf(scope) : null), [view, scope])

  // Grupy widoku w kolejności sortowania (przy tej samej wartości — kolejność pierwszej kolumny); mecze w grupie — data ▼.
  const groups = useMemo<CardGroup[]>(() => {
    let list: CardGroup[]
    if (view === 'year' || view === 'competition' || view === 'venue') list = periodGroups(scope, view)
    else if (view === 'minutes') list = minuteGroups(scope)
    else if (view === 'subs' && subsData) list = subsGroups(subsData)
    else if (view === 'count') list = countGroups(scope, countSide)
    else if (view === 'reds') list = redGroups(scope, redSide)
    else return []
    const factor = sortDir === 'asc' ? 1 : -1
    const order = (group: CardGroup) => group.values.date ?? 0
    return list.sort((a, b) => factor * ((a.values[sortKey] ?? -Infinity) - (b.values[sortKey] ?? -Infinity)) || (view === 'minutes' || view === 'subs' || view === 'count' ? order(a) - order(b) : order(b) - order(a)))
  }, [view, scope, subsData, countSide, redSide, sortKey, sortDir])

  // Rekordy: mecze z wartością rekordu, od najlepszej (tyle samo — nowszy wyżej).
  const recordRows = useMemo(() => {
    if (view !== 'records') return []
    return RECORD_DEFS.map((def) => {
      const ranked = scope
        .flatMap((entry) => {
          const record = cardRecordValue(def.key, entry.flow)
          return record ? [{ entry, record }] : []
        })
        .sort((a, b) => b.record.value - a.record.value)
      const best = ranked[0]?.record.value
      return { def, ranked, ties: ranked.filter((item) => item.record.value === best).length }
    })
  }, [view, scope])

  // Ramka: liczby całej listy (Wszystkie, Wg lat) albo widoku.
  const totals = useMemo(() => {
    let poland = 0
    let rival = 0
    let polandReds = 0
    let rivalReds = 0
    let polandYellows = 0
    let rivalYellows = 0
    for (const entry of scope) {
      poland += entry.cards.poland.cards
      rival += entry.cards.rival.cards
      polandReds += entry.cards.poland.reds
      rivalReds += entry.cards.rival.reds
      polandYellows += entry.cards.poland.yellows
      rivalYellows += entry.cards.rival.yellows
    }
    return { matches: scope.length, poland, rival, polandReds, rivalReds, polandYellows, rivalYellows }
  }, [scope])

  const stats = useMemo<CardStats>(() => {
    const dash = (label: string, title: string): KvStatsItem => ({ value: '–', label, title, filters: 'applied' })
    if (!active || noCardMatches || scope.length === 0) {
      return [dash('Mecze', CARDS_SINCE_NOTE), dash('Kartki', 'Kartki Polski – rywali'), dash('Czerwone', 'Czerwone kartki Polski – rywali')]
    }
    const perMatch = (cards: number, count: number) => formatPerMatch(count ? cards / count : null)
    if (view === 'records') {
      const tile = (key: CardRecordKey, label: string): KvStatsItem => {
        const row = recordRows.find((item) => item.def.key === key)
        const holder = row?.ranked[0]
        if (!row || !holder) return dash(label, row?.def.title ?? label)
        const more = row.ties - 1
        return {
          value: holder.record.text,
          label,
          title: `${row.def.label}: ${holder.record.text}${holder.record.detail ? ` (${holder.record.detail})` : ''} — ${matchTooltip(holder.entry.match)}${more > 0 ? `; tyle samo — jeszcze ${matchesText(more)}` : ''}`,
          filters: 'applied',
        }
      }
      return [tile('total', 'Najwięcej kartek'), tile('poland', 'Najwięcej Polski'), tile('fastestRedPoland', 'Najszybsza czerwona')]
    }
    if (view === 'minutes') {
      let polandWith = 0
      let rivalWith = 0
      let polandStoppage = 0
      let rivalStoppage = 0
      const byBucket = MINUTE_BUCKETS.map(() => ({ poland: 0, rival: 0 }))
      for (const entry of scope) {
        for (const card of entry.flow.cards) {
          const bucket = minuteBucketOf(card)
          if (!bucket) continue
          const item = byBucket[bucket.order - 1]
          if (card.polish) {
            polandWith += 1
            item.poland += 1
            if (card.extra > 0) polandStoppage += 1
          } else {
            rivalWith += 1
            item.rival += 1
            if (card.extra > 0) rivalStoppage += 1
          }
        }
      }
      let top = 0
      byBucket.forEach((item, index) => {
        if (item.poland + item.rival > byBucket[top].poland + byBucket[top].rival) top = index
      })
      const topItem = byBucket[top]
      return [
        {
          value: `${formatNumber(polandWith)}-${formatNumber(rivalWith)}`,
          label: 'Kartki',
          title: `Kartki Polski – rywali z minutą w danych (w przedziałach). Bez minuty — poza tabelą: Polska ${totals.poland - polandWith}, rywale ${totals.rival - rivalWith}`,
          filters: 'applied',
        },
        {
          value: topItem.poland + topItem.rival > 0 ? MINUTE_BUCKETS[top].label : '–',
          label: 'Najwięcej',
          title: `Przedział z największą liczbą kartek obu drużyn: ${MINUTE_BUCKETS[top].title.toLowerCase()} — ${cardsText(topItem.poland + topItem.rival)} (Polska ${topItem.poland}, rywale ${topItem.rival})`,
          filters: 'applied',
        },
        {
          value: `${polandStoppage}-${rivalStoppage}`,
          label: 'W doliczonym',
          title: 'Kartki w doliczonym czasie (1. i 2. połowy, dogrywki): Polska – rywale',
          filters: 'applied',
        },
      ]
    }
    if (view === 'subs' && subsData) {
      // Zmiennicy wobec pierwszego składu na 90 minut, to samo w tych samych minutach meczu (zmiennicy grają głównie
      // w końcówkach, gdy kartek jest najwięcej), kartki zmienników tuż po wejściu.
      const rate = (tally: LineupTally) => per90(tally.cards, tally.minutes)
      const rateText = (tally: LineupTally) => formatPerMatch(rate(tally))
      const signed = (value: number | null) => (value === null ? '–' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)}%`)
      const diff = (cards: LineupCards) => {
        const subs = rate(cards.subs)
        const starters = rate(cards.starters)
        return subs !== null && starters ? Math.round(100 * (subs / starters - 1)) : null
      }
      const same = (exposure: SubsData['polandExposure']) => {
        const result = sameMinuteComparison(exposure)
        return { ...result, change: result.expected > 0 ? Math.round((100 * (result.actual - result.expected)) / result.expected) : null }
      }
      const pl = subsData.polandCards
      const rv = subsData.rivalCards
      const plSame = same(subsData.polandExposure)
      const rvSame = same(subsData.rivalExposure)
      const bucketed = subsData.poland.cards.reduce((sum, value) => sum + value, 0)
      const early = subsData.poland.cards[0]
      return [
        {
          value: signed(diff(pl)),
          label: 'Zmiennicy wobec 1. składu',
          title: `Kartki na 90 minut gry — zmiennicy Polski ${rateText(pl.subs)}, pierwszy skład ${rateText(pl.starters)} (${signed(diff(pl))}); rywale — ${rateText(rv.subs)} i ${rateText(rv.starters)} (${signed(diff(rv))}). ${matchesText(subsData.polandMatches)}. ${SUBS_NOTE}`,
          filters: 'applied',
        },
        {
          value: signed(plSame.change),
          label: 'Te same minuty meczu',
          title: `Zmiennicy grają głównie w końcówkach meczów, gdy kartek jest najwięcej. Gdyby w tych samych minutach meczu (przedziały po 15 minut) karano ich tak często jak pierwszy skład, zmiennicy Polski dostaliby ${formatNumber(Math.round(plSame.expected))} ${pluralPl(Math.round(plSame.expected), ...CARD_WORDS)} — dostali ${formatNumber(plSame.actual)} (${signed(plSame.change)}); rywale ${signed(rvSame.change)}. To różnica bez wpływu pory gry`,
          filters: 'applied',
        },
        {
          value: bucketed ? formatShare(early / bucketed) : '–',
          label: 'Do 5 min po wejściu',
          title: `Kartki zmienników Polski do 5 minut po wejściu na boisko: ${formatNumber(early)} z ${cardsText(bucketed)} (z minutą wejścia i kartki w danych); rywale — ${formatNumber(subsData.rival.cards[0])} z ${formatNumber(subsData.rival.cards.reduce((sum, value) => sum + value, 0))}. ${AFTER_ENTRY_NOTE}`,
          filters: 'applied',
        },
      ]
    }
    if (view === 'competition' || view === 'venue') {
      const tile = (label: string, test: (entry: CardEntry) => boolean, what: string): KvStatsItem => {
        let count = 0
        let poland = 0
        let rival = 0
        for (const entry of scope) {
          if (!test(entry)) continue
          count += 1
          poland += entry.cards.poland.cards
          rival += entry.cards.rival.cards
        }
        return {
          value: count ? perMatch(poland, count) : '–',
          label,
          title: `Kartki Polski na mecz ${what}: ${cardsText(poland)} w ${matchesText(count)}; rywale — ${perMatch(rival, count)} na mecz`,
          filters: 'applied',
        }
      }
      if (view === 'competition') {
        return [
          tile('O stawkę', (entry) => competitionKindOf(entry.match) !== 'friendly', 'w meczach o stawkę (wszystkie poza towarzyskimi)'),
          tile('Towarzyskie', (entry) => competitionKindOf(entry.match) === 'friendly', 'w meczach towarzyskich'),
          tile('Turnieje', (entry) => competitionKindOf(entry.match) === 'tournament', 'w turniejach finałowych MŚ i ME'),
        ]
      }
      const where: Record<number, string> = { 1: 'u siebie', 2: 'na wyjeździe', 3: 'na terenie neutralnym' }
      return [1, 2, 3].map((venue) => tile(VENUE_LABELS[venue], (entry) => VENUE_ORDER[entry.match.polandVenue ?? ''] === venue, where[venue])) as CardStats
    }
    if (view === 'count') {
      const words = SIDE_WORDS[countSide]
      let sum = 0
      const byCount = new Map<number, number>()
      for (const entry of scope) {
        const count = cardCountOf(entry.flow, countSide)
        sum += count
        byCount.set(count, (byCount.get(count) ?? 0) + 1)
      }
      const zero = byCount.get(0) ?? 0
      const top = [...byCount.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]
      const share = (part: number) => formatShare(scope.length ? part / scope.length : null)
      return [
        { value: formatNumber(zero), label: 'Bez kartki', title: `Mecze bez kartki ${words.of}: ${formatNumber(zero)} z ${matchesText(scope.length)} (${share(zero)})`, filters: 'applied' },
        {
          value: top ? String(top[0]) : '–',
          label: 'Najczęściej',
          title: top ? `Najczęściej ${words.got} ${countLabel(top[0])} — ${matchesText(top[1])} (${share(top[1])})` : 'Najczęstsza liczba kartek w meczu',
          filters: 'applied',
        },
        { value: perMatch(sum, scope.length), label: 'Średnio', title: `Kartki ${words.of} na mecz: ${cardsText(sum)} w ${matchesText(scope.length)}`, filters: 'applied' },
      ]
    }
    if (view === 'reds') {
      const where = redSide === 'short' ? 'w osłabieniu' : 'w przewadze'
      const list: MatchFlow[] = []
      let minutes = 0
      let scored = 0
      let conceded = 0
      const even = { minutes: 0, scored: 0, conceded: 0 }
      for (const entry of scope) {
        const red = redOf(entry.flow, redSide)
        if (!red) continue
        list.push(entry.flow)
        minutes += red.period.minutes
        scored += red.period.scored
        conceded += red.period.conceded
        even.minutes += red.even.minutes
        even.scored += red.even.scored
        even.conceded += red.even.conceded
      }
      const balance = flowBalance(list)
      return [
        { value: formatNumber(list.length), label: 'Mecze', title: redSide === 'short' ? 'Mecze, w których Polak dostał czerwoną kartkę na boisku' : 'Mecze, w których rywal dostał czerwoną kartkę na boisku', filters: 'applied' },
        { value: `${balance.wins}-${balance.draws}-${balance.losses}`, label: 'Z-R-P', title: 'Zwycięstwa – remisy – porażki w tych meczach (karne = remis)', filters: 'applied' },
        {
          value: `${scored}-${conceded}`,
          label: 'Gole',
          title: `Gole ${where}: Polska ${scored}, rywale ${conceded} — w ${formatNumber(minutes)} ${pluralPl(minutes, ...MINUTE_WORDS)} gry ${where}. Po czerwonych obu drużyn, przy tej samej liczbie zawodników (np. 10 na 10): ${formatNumber(even.minutes)} min, gole ${even.scored}:${even.conceded}.`,
          filters: 'applied',
        },
      ]
    }
    return [
      { value: formatNumber(totals.matches), label: 'Mecze', title: `Mecze w zakresie filtrów (bez walkowerów). ${CARDS_SINCE_NOTE}`, filters: 'applied' },
      {
        value: `${formatNumber(totals.poland)}-${formatNumber(totals.rival)}`,
        label: 'Kartki',
        title: `Kartki Polski – rywali (żółte — także drugie żółte — i bezpośrednie czerwone): razem ${formatNumber(totals.poland + totals.rival)}; na mecz — Polska ${perMatch(totals.poland, totals.matches)}, rywale ${perMatch(totals.rival, totals.matches)}`,
        filters: 'applied',
      },
      {
        value: `${totals.polandReds}-${totals.rivalReds}`,
        label: 'Czerwone',
        title: `Czerwone kartki Polski – rywali (druga żółta i bezpośrednia czerwona). Żółte (także drugie żółte): Polska ${formatNumber(totals.polandYellows)}, rywale ${formatNumber(totals.rivalYellows)}`,
        filters: 'applied',
      },
    ]
  }, [active, noCardMatches, scope, view, subsData, recordRows, totals, countSide, redSide])

  // Wykresy: dane dopiero przy formie „Wykres”.
  const chartData = useMemo(() => {
    if (presentation !== 'chart') return null
    if (view === 'none') {
      let max = 0
      for (const entry of scope) max = Math.max(max, entry.cards.poland.cards, entry.cards.rival.cards)
      const buckets: CardCountBucket[] = Array.from({ length: max + 1 }, (_, count) => ({ key: String(count), label: String(count), poland: 0, rival: 0 }))
      for (const entry of scope) {
        buckets[entry.cards.poland.cards].poland += 1
        buckets[entry.cards.rival.cards].rival += 1
      }
      return { kind: 'count' as const, buckets }
    }
    if (countPpm) {
      // Punkty Polski na mecz według liczby kartek Polaków: 0, 1, 2… do największej (liczba bez meczów — przerwa w linii);
      // przerywana — średnia wszystkich meczów z listy.
      const byCount = new Map(countGroups(scope, 'poland').map((group) => [Number(group.id), group]))
      const max = Math.max(0, ...byCount.keys())
      let wins = 0
      let draws = 0
      let matches = 0
      const slots: CardsChartSlot[] = Array.from({ length: max + 1 }, (_, count) => {
        const group = byCount.get(count)
        const n = group?.values.matches ?? 0
        if (group) {
          wins += group.values.wins ?? 0
          draws += group.values.draws ?? 0
          matches += n
        }
        return {
          id: String(count),
          label: countLabel(count),
          short: String(count),
          note: matchesText(n),
          noteShort: formatNumber(n),
          a: group ? group.values.ppm ?? null : null,
          b: null,
          lines: group
            ? [
                `${formatPerMatch(group.values.ppm ?? null)} pkt na mecz`,
                `${matchesText(n)} · bilans ${group.values.wins ?? 0}-${group.values.draws ?? 0}-${group.values.losses ?? 0}`,
              ]
            : ['Brak meczów'],
        }
      })
      return {
        kind: 'bars' as const,
        mode: 'line' as const,
        slots,
        series: [{ label: 'Pkt/mecz', color: POLAND_COLOR }],
        decimals: 2,
        average: ppmOf(wins, draws, matches),
        time: false,
      }
    }
    if (view === 'count' || view === 'reds') {
      const rows: ResultSplitRow[] = groups
        .filter((group) => group.entries.length > 0)
        .map((group) => ({
          id: group.id,
          label: group.label,
          title: group.title,
          matches: group.values.matches ?? 0,
          wins: group.values.wins ?? 0,
          draws: group.values.draws ?? 0,
          losses: group.values.losses ?? 0,
        }))
      return { kind: 'split' as const, rows }
    }
    if (view === 'subs' && subsData) {
      const starterRate = (cards: LineupCards) => per90(cards.starters.cards, cards.starters.minutes)
      if (chartShow === 'compare') {
        // Pierwszy skład i zmiennicy na 90 minut — Polska i rywale (poziome słupki, liczby przy słupkach).
        const rowsOf = (cards: LineupCards, of: string) => LINEUP_ROWS.map((row) => {
          const tally = cards[row.role]
          return {
            id: row.role,
            label: row.label,
            value: per90(tally.cards, tally.minutes),
            lines: [
              `${row.who} ${of}: ${formatPerMatch(per90(tally.cards, tally.minutes))} na 90 min gry`,
              `${cardsText(tally.cards)} w ${formatNumber(Math.round(tally.minutes))} min — kartka co ${tally.cards ? formatNumber(Math.round(tally.minutes / tally.cards)) : '–'} min`,
            ],
          }
        })
        return {
          kind: 'lineup' as const,
          groups: [
            { id: 'poland', label: 'Polska', rows: rowsOf(subsData.polandCards, 'Polski') },
            { id: 'rival', label: 'Rywale', rows: rowsOf(subsData.rivalCards, 'rywali') },
          ],
        }
      }
      // Po wejściu: kartki zmienników jednej drużyny na 90 minut w przedziałach po 5 minut od wejścia; przerywana linia —
      // pierwszy skład tej drużyny.
      const polish = chartShow !== 'entryRival'
      const after = polish ? subsData.poland : subsData.rival
      const slots: CardsChartSlot[] = AFTER_ENTRY_BUCKETS.map((bucket, index) => ({
        id: bucket.key,
        label: bucket.label,
        short: bucket.short,
        a: per90(after.cards[index], after.minutes[index]),
        b: null,
        lines: [
          `${formatPerMatch(per90(after.cards[index], after.minutes[index]))} na 90 min gry`,
          `${cardsText(after.cards[index])} w ${formatNumber(Math.round(after.minutes[index]))} min gry w tym czasie od wejścia`,
          `Pierwszy skład: ${formatPerMatch(starterRate(polish ? subsData.polandCards : subsData.rivalCards))} na 90 min`,
        ],
      }))
      return {
        kind: 'bars' as const,
        mode: 'total' as const,
        slots,
        series: [{ label: polish ? 'Zmiennicy Polski' : 'Zmiennicy rywali', color: polish ? POLAND_COLOR : RIVAL_COLOR }],
        decimals: 2,
        average: starterRate(polish ? subsData.polandCards : subsData.rivalCards),
        time: false,
      }
    }
    const series: CardsChartSeries[] = [{ label: 'Polska', color: POLAND_COLOR, shape: 'circle' }, { label: 'Rywale', color: RIVAL_COLOR, shape: 'square' }]
    if (view === 'minutes') {
      const slots: CardsChartSlot[] = [...groups]
        .sort((a, b) => (a.values.date ?? 0) - (b.values.date ?? 0))
        .map((group) => ({
          id: group.id,
          label: group.label,
          a: group.values.poland ?? 0,
          b: group.values.rival ?? 0,
          lines: [`Polska: ${cardsText(group.values.poland ?? 0)}`, `Rywale: ${cardsText(group.values.rival ?? 0)}`],
        }))
      return { kind: 'bars' as const, mode: 'pairs' as const, slots, series: series.map(({ label, color }) => ({ label, color })), decimals: 0, average: null, time: false }
    }
    if (view === 'year') {
      const byYear = new Map(groups.map((group) => [Number(group.id), group]))
      const years = [...byYear.keys()]
      const first = Math.min(...years)
      const last = Math.max(...years)
      const total = chartShow === 'total'
      const slots: CardsChartSlot[] = []
      for (let year = first; years.length > 0 && year <= last; year += 1) {
        const group = byYear.get(year)
        const matches = group?.values.matches ?? 0
        slots.push({
          id: String(year),
          label: String(year),
          a: group ? (total ? group.values.pmTotal : group.values.pmPoland) ?? null : null,
          b: group && !total ? group.values.pmRival ?? null : null,
          lines: group
            ? [
                matchesText(matches),
                `Polska: ${formatPerMatch(group.values.pmPoland ?? null)} na mecz (${cardsText(group.values.poland ?? 0)})`,
                `Rywale: ${formatPerMatch(group.values.pmRival ?? null)} na mecz (${cardsText(group.values.rival ?? 0)})`,
              ]
            : ['Brak meczów'],
        })
      }
      return {
        kind: 'bars' as const,
        mode: total ? ('total' as const) : ('lines' as const),
        slots,
        series: total ? [{ label: 'Razem na mecz', color: POLAND_COLOR }] : series,
        decimals: 2,
        average: total && totals.matches ? (totals.poland + totals.rival) / totals.matches : null,
        time: true,
      }
    }
    // Wg rozgrywek, Dom / wyjazd: wiersze tabeli w stałej kolejności.
    const slots: CardsChartSlot[] = [...groups]
      .sort((a, b) => (b.values.date ?? 0) - (a.values.date ?? 0))
      .map((group) => ({
        id: group.id,
        label: group.label,
        short: view === 'competition' ? COMPETITION_SHORT[group.id as CompetitionKind] : undefined,
        a: group.values.pmPoland ?? null,
        b: group.values.pmRival ?? null,
        lines: [
          matchesText(group.values.matches ?? 0),
          `Polska: ${formatPerMatch(group.values.pmPoland ?? null)} na mecz (${cardsText(group.values.poland ?? 0)})`,
          `Rywale: ${formatPerMatch(group.values.pmRival ?? null)} na mecz (${cardsText(group.values.rival ?? 0)})`,
        ],
      }))
    return { kind: 'bars' as const, mode: 'pairs' as const, slots, series: series.map(({ label, color }) => ({ label, color })), decimals: 2, average: null, time: false }
  }, [presentation, view, scope, groups, chartShow, totals, subsData, countPpm])

  // -------------------------------------------------------------------------
  // Zmiany stanu
  // -------------------------------------------------------------------------

  function change(patch: Partial<CardsUi>, push = false) {
    onChange(patch, push)
  }

  function changeSort(key: CardsSortKey) {
    const firstDir: SortDir = key === 'date' ? defaultDir : 'desc'
    const nextDir: SortDir = sortKey !== key ? firstDir : sortDir === 'desc' ? 'asc' : 'desc'
    if (key === sortKey && nextDir === sortDir) return
    const show = fixedKeys.includes(key) && phoneVariable !== defaultVariable && phoneVariable !== 'balance' ? phoneVariable : null
    if (key === 'date' && nextDir === defaultDir) change({ sort: null, dir: 'desc', show })
    else change({ sort: key, dir: nextDir, show })
  }
  const headSort = (key: string) => changeSort(key as CardsSortKey)

  function toggleGroup(key: string) {
    setOpenGroups((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  // Wykres → tabela z rozwiniętym wierszem, przewiniętym na środek (Wstecz — z powrotem wykres).
  function openFromChart(key: string, patch: Partial<CardsUi> = {}) {
    setOpenGroups((previous) => new Set(previous).add(key))
    change({ ...patch, as: 'table' }, true)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-group="${key}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  const headColumns = (columns: readonly StatColumn[]): KvHeadColumn[] =>
    columns.map((column) => ({ ...column, sortable: (sortKeys as readonly string[]).includes(column.key), filters: 'applied' }))

  function phoneHead(key: PhoneVariable, width: string, columns: readonly Column[]): KvHeadColumn {
    if (key === 'balance') return { key, label: 'Bilans', title: 'Bilans: zwycięstwa – remisy – porażki', width, sortable: false, filters: 'applied' }
    const column = columns.find((item) => item.key === key)
    return {
      key,
      label: PHONE_LABELS[key] ?? column?.label ?? SORT_LABELS[key],
      title: column?.title ?? SORT_LABELS[key],
      width,
      tone: column?.tone,
      sortable: sortKeys.includes(key),
      filters: 'applied',
    }
  }

  // -------------------------------------------------------------------------
  // Wiersz meczu
  // -------------------------------------------------------------------------

  function renderMatchRow(entry: CardEntry, index: number, kind: RowKind, place: string, nested: boolean) {
    const { match, flow, cards } = entry
    const openKey = `${place}:${match.idx}`
    const isOpen = openMatch === openKey
    const toggle = () => setOpenMatch((current) => (current === openKey ? null : openKey))
    const grid = rowGrid(kind)
    let phone: ReactNode = null
    let cells: ReactNode = null
    switch (kind.kind) {
      case 'all':
        cells = (
          <>
            <BookedCell flow={flow} />
            <ValueCells
              columns={COUNT_COLUMNS}
              activeKey={sortKey}
              values={[<TallyValue key="pl" tally={cards.poland} />, <TallyValue key="rv" tally={cards.rival} />, <CountValue key="total" value={cards.total} />]}
              className="max-md:hidden"
            />
          </>
        )
        phone = phoneVariable === 'rival' ? <TallyValue tally={cards.rival} /> : phoneVariable === 'total' ? <CountValue value={cards.total} /> : <TallyValue tally={cards.poland} />
        break
      case 'period':
        cells = (
          <>
            <ValueCells
              columns={COUNT_COLUMNS}
              activeKey=""
              values={[<TallyValue key="pl" tally={cards.poland} />, <TallyValue key="rv" tally={cards.rival} />, <CountValue key="total" value={cards.total} />]}
              className="max-md:hidden"
            />
            <ValueCells
              columns={NESTED_RED_COLUMNS}
              activeKey=""
              values={[<CountValue key="pl" value={cards.poland.reds} />, <CountValue key="rv" value={cards.rival.reds} />]}
              className="max-md:hidden"
            />
          </>
        )
        phone = <TallyValue tally={cards.poland} />
        break
      case 'count':
        cells = (
          <ValueCells
            columns={COUNT_COLUMNS}
            activeKey=""
            values={[<TallyValue key="pl" tally={cards.poland} />, <TallyValue key="rv" tally={cards.rival} />, <CountValue key="total" value={cards.total} />]}
            className="max-md:hidden"
          />
        )
        phone = countSide === 'rival' ? <TallyValue tally={cards.rival} /> : countSide === 'both' ? <CountValue value={cards.total} /> : <TallyValue tally={cards.poland} />
        break
      case 'bucket': {
        const counts = bucketCounts(flow, kind.bucket)
        cells = (
          <>
            <ValueCells
              columns={BUCKET_COLUMNS}
              activeKey=""
              values={[<CountValue key="pl" value={counts.poland} />, <CountValue key="rv" value={counts.rival} />, counts.poland + counts.rival]}
              className="max-md:hidden"
            />
            <span className="max-md:hidden" aria-hidden />
          </>
        )
        phone = <span data-tooltip="Kartki w tym przedziale: Polska – rywal">{counts.poland}-{counts.rival}</span>
        break
      }
      case 'record': {
        const record = cardRecordValue(kind.key, flow)
        cells = <RecordCell record={record} />
        phone = <span className="text-[15px] font-bold">{record?.text ?? '–'}</span>
        break
      }
      case 'lineup': {
        const items = lineupItems(flow, kind.role)
        const first = items[0]
        cells = <LineupCardCell items={items} />
        phone = first
          ? <span data-tooltip={items.map(lineupCardLine).join(' · ')}>{first.after !== null ? `${first.after} min` : formatGoalMinute(first.card)}</span>
          : '–'
        break
      }
      case 'red': {
        const red = redOf(flow, kind.side)
        const columns = strengthColumns(kind.side)
        cells = red ? (
          <>
            <RedMomentCell match={match} moment={red.moment} reds={red.reds} />
            <ValueCells columns={columns.minutes} activeKey="" values={[red.period.minutes]} className="max-md:hidden" />
            <ValueCells columns={columns.goals} activeKey="" values={[<CountValue key="for" value={red.period.scored} />, <CountValue key="against" value={red.period.conceded} />]} className="max-md:hidden" />
          </>
        ) : null
        phone = red ? <span data-tooltip={cardLine(red.moment.card)}>{formatGoalMinute(red.moment.card)}</span> : '–'
        break
      }
    }
    return (
      <Fragment key={openKey}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          aria-label={`${match.homeTeamName} – ${match.awayTeamName}, ${formatDate(match.date)}: ${isOpen ? 'zwiń' : 'rozwiń'} kartki meczu`}
          onClick={toggle}
          onKeyDown={keyboardToggle(toggle)}
          className={`${ROW_BASE} cursor-pointer pl-1 ${nested ? 'md:pl-7' : 'md:pl-2'} ${kvGroupRowClass(isOpen)}`}
          style={grid.style}
        >
          <MatchLeadCells match={match} index={index} number={entry.number} expandable open={isOpen} />
          {cells}
          <span className="flex items-center justify-center text-center text-[16px] font-semibold tabular-nums md:hidden">{phone}</span>
        </div>
        {isOpen ? <MatchCardsDetails match={match} flow={flow} href={matchHref(match)} nested={nested} /> : null}
      </Fragment>
    )
  }

  // -------------------------------------------------------------------------
  // Tabele
  // -------------------------------------------------------------------------

  // Belka grupy: pierwsza kolumna (sortowanie w stałej kolejności), grupy kolumn, telefon — kolumna stała i zmienna.
  function groupHeader(first: { label: string; title: string }, sections: ReadonlyArray<{ label?: string; columns: Column[] }>, phoneFixed: CardsSortKey) {
    const all = sections.flatMap((section) => section.columns)
    return (
      <>
        <KvHeadGroup columns={[{ key: 'date', ...first, filters: 'applied' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />
        {sections.map((section, index) => (
          <KvHeadGroup key={index} label={section.label} columns={headColumns(section.columns)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ))}
        <KvHeadGroup
          columns={[phoneHead(phoneFixed, MOBILE_COL, all), phoneHead(phoneVariable, MOBILE_BALANCE_COL, all)]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
  }

  function renderGroup(group: CardGroup, style: CSSProperties, sections: ReadonlyArray<{ columns: Column[] }>, phoneFixed: CardsSortKey, kind: RowKind) {
    const isOpen = openGroups.has(group.key)
    const empty = group.entries.length === 0
    const toggle = () => toggleGroup(group.key)
    const variableActive = sortKey === phoneVariable
    const variableTone = phoneVariable === 'wins' ? 'win' : phoneVariable === 'draws' ? 'draw' : phoneVariable === 'losses' ? 'loss' : undefined
    return (
      <Fragment key={group.key}>
        <div
          role={empty ? undefined : 'button'}
          tabIndex={empty ? undefined : 0}
          aria-expanded={empty ? undefined : isOpen}
          onClick={empty ? undefined : toggle}
          onKeyDown={empty ? undefined : keyboardToggle(toggle)}
          className={`${empty ? `${ROW_BASE} pl-1 md:pl-2` : GROUP_ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
          style={style}
          data-group={group.key}
        >
          <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap pl-1 text-[17px] font-bold tabular-nums">
            <span className="min-w-0 truncate" data-tooltip={group.title}>
              {group.short ? (
                <>
                  <span className="min-[360px]:hidden">{group.short}</span>
                  <span className="max-[359.98px]:hidden">{group.label}</span>
                </>
              ) : group.label}
            </span>
            {empty ? null : <KvExpandChevron open={isOpen} />}
          </span>
          {sections.map((section, index) => (
            <ValueCells key={index} columns={section.columns} activeKey={sortKey} values={section.columns.map((column) => groupCell(group, column.key))} className="max-md:hidden" />
          ))}
          <div className="flex md:hidden">
            <span className={`shrink-0 text-center text-[16px] tabular-nums ${sortKey === phoneFixed ? 'font-bold' : 'font-semibold'} ${toneClass(undefined, sortKey === phoneFixed)}`} style={{ width: MOBILE_COL }}>
              {groupCell(group, phoneFixed)}
            </span>
            <KvDivider className="h-5 self-center" />
            <span className={`shrink-0 text-center text-[16px] tabular-nums ${variableActive ? 'font-bold' : 'font-semibold'} ${toneClass(variableTone, variableActive)}`} style={{ width: MOBILE_BALANCE_COL }}>
              {groupCell(group, phoneVariable)}
            </span>
          </div>
        </div>
        {isOpen ? group.entries.map((entry, index) => renderMatchRow(entry, index, kind, group.key, true)) : null}
      </Fragment>
    )
  }

  function mobileSort() {
    if (sortKeys.length === 0) return null
    const options: KvMobileSortOption<CardsSortKey>[] = sortKeys.map((key) => ({
      key,
      label: key === 'date' ? FIRST_LABELS[view] : view === 'minutes' && (key === 'poland' || key === 'rival' || key === 'total') ? `${SORT_LABELS[key].replace(')', ' w przedziale)')}` : SORT_LABELS[key],
      order: key === 'date' ? FIRST_ORDER[view] : undefined,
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

  function renderAll() {
    const visible = listEntries.slice(0, visibleCount)
    const grid = rowGrid({ kind: 'all' })
    const header = (
      <>
        <span className="max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'date', label: 'Data', title: 'Data meczu' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />
        <span className="@container min-w-0 self-end pb-0.5" {...infoTooltip(CARDS_SINCE_NOTE, undefined, null)}>
          <KvHeadCount count={listEntries.length} words={MATCH_WORDS} className="hidden truncate text-[12px] @min-[3.75rem]:block" />
          <span className="block truncate text-[12px] font-semibold text-[var(--kv-text-muted)] @min-[3.75rem]:hidden">{formatNumber(listEntries.length)}</span>
        </span>
        <KvHeadGroup columns={[{ key: 'score', label: 'Wynik', title: 'Wynik meczu (ramka: zielona — zwycięstwo Polski, czerwona — porażka)', sortable: false }]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        <KvHeadGroup
          columns={[{ key: 'booked', label: 'Ukarani Polacy', title: 'Polacy z kartką — ikony kartek przy nazwisku (żółta, druga żółta, czerwona); pełne nazwiska i minuty w dymku, kartki obu drużyn po kolei i sędzia — w rozwinięciu wiersza', sortable: false }]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="justify-self-start max-md:hidden"
        />
        <KvHeadGroup label="Kartki" columns={headColumns(COUNT_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[phoneHead(phoneVariable, MOBILE_WIDE_COL, COUNT_COLUMNS)]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
      </>
    )
    return (
      <>
        {mobileSort()}
        <MatchTable
          gridStyle={grid.style}
          minRem={grid.minRem}
          header={header}
          rows={visible.map((entry, index) => renderMatchRow(entry, index, { kind: 'all' }, 'list', false))}
          remaining={listEntries.length - visible.length}
          onMore={() => setPage({ key: resetKey, count: visibleCount + KV_PAGE_SIZE })}
        />
      </>
    )
  }

  function renderRecords() {
    const valueTitle = 'Wartość rekordu: liczba kartek, minuta kartki albo minuty gry'
    const header = (
      <>
        <KvHeadGroup columns={[{ key: 'record', label: 'Rekord', title: 'Rekordy meczów z listy (te same filtry i szukaj) w stałej kolejności; rozwinięcie — mecze najbliżej rekordu', sortable: false, filters: 'applied' }]} activeKey={null} dir="desc" onSort={headSort} className="justify-self-start" />
        <KvHeadGroup columns={[{ key: 'value', label: 'Wartość', title: valueTitle, width: '6.5rem', sortable: false }]} activeKey={null} dir="desc" onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'match', label: 'Mecz', title: 'Mecz z rekordem — przy kilku z tą samą wartością najnowszy; „+2” — tyle samo jeszcze w innych meczach (w dymku)', sortable: false }]} activeKey={null} dir="desc" onSort={headSort} className="justify-self-start max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'value', label: 'Wartość', title: valueTitle, width: MOBILE_BALANCE_COL, sortable: false }]} activeKey={null} dir="desc" onSort={headSort} className="md:hidden" />
      </>
    )
    const rows = recordRows.map(({ def, ranked, ties }) => {
      const key = `records-${def.key}`
      const holder = ranked[0] ?? null
      const isOpen = holder !== null && openGroups.has(key)
      const toggle = () => toggleGroup(key)
      const others = ranked.slice(1, ties)
      const tieTitle = others.length
        ? `Tyle samo także: ${others.slice(0, 8).map(({ entry }) => matchTooltip(entry.match)).join('; ')}${others.length > 8 ? ` i jeszcze ${others.length - 8}` : ''}`
        : undefined
      const match = holder?.entry.match ?? null
      const rival = match ? (match.polandSide === 1 ? match.awayTeamName : match.homeTeamName) : null
      return (
        <Fragment key={key}>
          <div
            role={holder ? 'button' : undefined}
            tabIndex={holder ? 0 : undefined}
            aria-expanded={holder ? isOpen : undefined}
            onClick={holder ? toggle : undefined}
            onKeyDown={holder ? keyboardToggle(toggle) : undefined}
            className={`${ROW_BASE} pl-1 md:pl-2 ${holder ? 'cursor-pointer' : ''} ${kvGroupRowClass(isOpen)}`}
            style={RECORD_GRID}
            data-group={key}
          >
            <span className="min-w-0 pl-1 leading-tight">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[16px] font-bold" {...infoTooltip(def.title, undefined, null)}>{def.label}</span>
                {holder ? <KvExpandChevron open={isOpen} /> : null}
              </span>
              {match ? (
                <span className="block truncate text-[12px] text-[var(--kv-text-muted)] md:hidden">
                  {rival}, {match.year}{holder?.record.detail ? ` · ${holder.record.detail}` : ''}{ties > 1 ? ` (+${ties - 1})` : ''}
                </span>
              ) : null}
            </span>
            <span className="flex justify-center text-[18px] font-bold tabular-nums">{holder ? holder.record.text : <span className="text-[var(--kv-text-subtle)]">–</span>}</span>
            <span className="flex min-w-0 items-center gap-2 max-md:hidden">
              {holder && match ? (
                <>
                  <span className="kv-chip inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
                  <span className="min-w-0 truncate text-[15px]" data-tooltip={matchTooltip(match)}>
                    <span className="font-semibold">{match.homeTeamName} – {match.awayTeamName}</span>
                    {holder.record.detail ? <span className="text-[var(--kv-text-muted)]"> · {holder.record.detail}</span> : null}
                  </span>
                  {ties > 1 ? <span className="shrink-0 text-[13px] font-semibold text-[var(--kv-text-muted)]" data-tooltip={tieTitle}>+{ties - 1}</span> : null}
                </>
              ) : (
                <span className="text-[14px] text-[var(--kv-text-subtle)]">Brak takiego meczu w zakresie filtrów</span>
              )}
            </span>
          </div>
          {isOpen ? ranked.slice(0, Math.max(RECORD_ROWS_SHOWN, ties)).map(({ entry }, index) => renderMatchRow(entry, index, { kind: 'record', key: def.key }, key, true)) : null}
        </Fragment>
      )
    })
    return <MatchTable gridStyle={RECORD_GRID} minRem={RECORD_MIN_REM} header={header} rows={rows} />
  }

  function renderGroups() {
    if (view === 'year' || view === 'competition' || view === 'venue') {
      const first = view === 'year'
        ? { label: 'Rok', title: 'Rok rozegrania meczów' }
        : view === 'competition'
          ? { label: 'Rozgrywki', title: 'Rozgrywki — turnieje finałowe, eliminacje i baraże MŚ i ME razem (baraże także Ligi Narodów), Liga Narodów, inne, towarzyskie. Kolejność stała: ▼ od turniejów, ▲ odwrotnie' }
          : { label: 'Miejsce', title: 'Miejsce meczu: Dom, Wyjazd albo teren neutralny (jak w filtrze „Miejsce rozegrania meczu”). Kolejność stała: ▼ od domu, ▲ odwrotnie' }
      const sections = [{ columns: PERIOD_COUNT_COLUMNS }, { label: 'Kartki na mecz', columns: PM_COLUMNS }, { label: 'Czerwone', columns: RED_COLUMNS }]
      return (
        <>
          {mobileSort()}
          <MatchTable gridStyle={PERIOD_GRID} minRem={PERIOD_MIN_REM} header={groupHeader(first, sections, 'matches')} rows={groups.map((group) => renderGroup(group, PERIOD_GRID, sections, 'matches', { kind: 'period' }))} />
        </>
      )
    }
    if (view === 'minutes') {
      const first = { label: 'Minuty', title: 'Przedział minut kartki: po 15 minut, doliczony czas — w ostatnim przedziale połowy (45+2′ w 31–45+), dogrywka osobno; kartki bez minuty w danych — poza tabelą. Kolejność stała: ▲ od 1. minuty, ▼ od końca meczu' }
      const sections = [{ label: 'Kartki', columns: BUCKET_COLUMNS }, { label: 'Udział', columns: SHARE_COLUMNS }]
      return (
        <>
          {mobileSort()}
          <MatchTable
            gridStyle={MINUTE_GRID}
            minRem={MINUTE_MIN_REM}
            header={groupHeader(first, sections, 'poland')}
            rows={groups.map((group) => renderGroup(group, MINUTE_GRID, sections, 'poland', { kind: 'bucket', bucket: group.id }))}
          />
        </>
      )
    }
    if (view === 'subs') {
      const first = { label: 'Zawodnicy', title: `Pierwszy skład i zmiennicy Polski i rywali; rozwinięcie — mecze z kartką zawodnika z tej grupy. ${SUBS_NOTE} Kolejność stała: ▲ od pierwszego składu, ▼ od zmienników` }
      const sections = [
        { label: 'Na 90 min', columns: LINEUP_P90_COLUMNS },
        { label: 'Kartka co', columns: LINEUP_EVERY_COLUMNS },
        { label: '% występów z kartką', columns: LINEUP_BOOKED_COLUMNS },
        { label: 'Minut na występ', columns: LINEUP_STINT_COLUMNS },
      ]
      return (
        <>
          {mobileSort()}
          <MatchTable
            gridStyle={SUBS_GRID}
            minRem={SUBS_MIN_REM}
            header={groupHeader(first, sections, 'p90Poland')}
            rows={groups.map((group) => renderGroup(group, SUBS_GRID, sections, 'p90Poland', { kind: 'lineup', role: group.id as LineupRole }))}
          />
        </>
      )
    }
    if (view === 'count') {
      const words = SIDE_WORDS[countSide]
      const first = { label: 'Liczba kartek', title: `Liczba kartek ${words.of} w meczu. Kolejność: ▲ od 0 kartek, ▼ od największej liczby` }
      const sections = [{ columns: COUNT_GROUP_COLUMNS }, { label: 'Bilans', columns: BALANCE_COLUMNS }, { columns: PPM_COLUMNS }]
      return (
        <>
          {mobileSort()}
          <MatchTable gridStyle={COUNT_GRID} minRem={COUNT_MIN_REM} header={groupHeader(first, sections, 'matches')} rows={groups.map((group) => renderGroup(group, COUNT_GRID, sections, 'matches', { kind: 'count' }))} />
        </>
      )
    }
    const grid = redGrid(redSide)
    const columns = strengthColumns(redSide)
    const first = {
      label: 'Przy czerwonej',
      title: `Stan meczu w chwili pierwszej czerwonej kartki ${redSide === 'short' ? 'Polaka' : 'rywala'} (ukarany był na boisku): Polska prowadziła, remis, Polska przegrywała. Kolejność stała: ▼ od prowadzenia, ▲ od straty`,
    }
    const sections = [{ columns: RED_MATCH_COLUMNS }, { label: 'Bilans', columns: BALANCE_COLUMNS }, { columns: columns.minutes }, { label: 'Gole', columns: columns.goals }]
    return (
      <>
        {mobileSort()}
        <MatchTable gridStyle={grid.style} minRem={grid.minRem} header={groupHeader(first, sections, 'matches')} rows={groups.map((group) => renderGroup(group, grid.style, sections, 'matches', { kind: 'red', side: redSide }))} />
      </>
    )
  }

  function renderChart() {
    if (!chartData) return null
    if (chartData.kind === 'count') {
      return (
        <CardCountChart
          buckets={chartData.buckets}
          matches={scope.length}
          onSelect={(side, key) => openFromChart(`count-${key}`, { view: 'count', side, sort: null, dir: 'desc', show: null, cshow: null })}
        />
      )
    }
    if (chartData.kind === 'lineup') {
      return (
        <LineupCompareChart
          title="Kartki na 90 minut gry — pierwszy skład i zmiennicy"
          groups={chartData.groups}
          series={[{ label: 'Pierwszy skład', color: RIVAL_COLOR }, { label: 'Zmiennicy', color: POLAND_COLOR }]}
          selectWhat={{ starters: 'mecze z kartką zawodnika z pierwszego składu', subs: 'mecze z kartką zmiennika' }}
          onSelect={(id) => openFromChart(`subs-${id}`)}
          ariaLabel="Kartki na 90 minut gry — pierwszy skład i zmiennicy, Polska i rywale"
        />
      )
    }
    if (chartData.kind === 'split') {
      const title = view === 'count'
        ? `Wyniki Polski według liczby kartek ${SIDE_WORDS[countSide].of} w meczu`
        : `Wyniki według stanu meczu w chwili czerwonej kartki ${redSide === 'short' ? 'Polaka' : 'rywala'}`
      return <ResultSplitChart title={title} rows={chartData.rows} onSelect={(id) => openFromChart(`${view}-${id}`)} />
    }
    const title = countPpm
      ? 'Punkty Polski na mecz według liczby kartek Polaków'
      : view === 'subs'
      ? `Kartki zmienników ${chartShow === 'entryRival' ? 'rywali' : 'Polski'} na 90 minut gry — według czasu od wejścia`
      : view === 'minutes'
        ? 'Kartki w przedziałach minut'
        : view === 'year'
          ? chartShow === 'total' ? 'Kartki obu drużyn na mecz' : 'Kartki na mecz — Polska i rywale'
          : 'Kartki na mecz — Polska i rywale'
    return (
      <CardsBarsChart
        title={title}
        mode={chartData.mode}
        slots={chartData.slots}
        series={chartData.series}
        decimals={chartData.decimals}
        average={chartData.average}
        averageLabel={view === 'subs' ? '1. skład' : undefined}
        time={chartData.time}
        touchWord={countPpm ? 'punktu' : view === 'year' ? 'roku' : view === 'minutes' || view === 'subs' ? 'przedziału' : 'kolumny'}
        selectWhat={countPpm ? 'mecze z taką liczbą kartek Polaków' : view === 'year' ? 'mecze z tego roku' : view === 'minutes' ? 'mecze z kartką w tym przedziale' : view === 'subs' ? 'mecze z kartką zmiennika' : 'te mecze'}
        onSelect={(id) => (countPpm ? openFromChart(`count-${id}`, { side: 'poland' }) : openFromChart(view === 'subs' ? 'subs-subs' : `${view}-${id}`))}
        ariaLabel={title}
      />
    )
  }

  function renderBody() {
    if (error) return <KvPanelMessage>{`Nie udało się wczytać kartek meczów (${error}). Odśwież stronę.`}</KvPanelMessage>
    if (pending) return <KvPanelMessage>Wczytywanie kartek meczów…</KvPanelMessage>
    if (noCardMatches) return <KvPanelMessage>{NO_CARD_MATCHES_MESSAGE}</KvPanelMessage>
    if (scope.length === 0) return <KvPanelMessage>Brak meczów pasujących do filtrów.</KvPanelMessage>
    if (presentation === 'chart') return renderChart()
    if (view === 'none') return renderAll()
    if (view === 'records') return renderRecords()
    return renderGroups()
  }

  // -------------------------------------------------------------------------
  // Paski
  // -------------------------------------------------------------------------

  const viewBar = (
    <KvViewBar<CardsView>
      ariaLabel="Pokaż — kartki"
      active={view}
      onChange={(next) => {
        if (next === view) return
        // Nowy widok zaczyna się od tabeli (zasada serwisu); belki pod nim — od pierwszego przycisku.
        change({ view: next, as: 'table', side: 'poland', red: 'short', cshow: null })
      }}
      options={VIEW_OPTIONS}
      presentation={presentationAvailable ? (
        <KvPresentationSwitch
          active={presentation}
          options={[{ key: 'chart', title: chartTitleOf(view), desktopOnly: view === 'year' }]}
          onChange={(next) => change(next === 'chart' ? { as: 'chart', cshow: null } : { as: 'table' })}
        />
      ) : undefined}
    />
  )
  const subPatch = { sort: null, dir: 'desc' as const, show: null, as: 'table' as const, cshow: null }
  const subBar = presentation === 'chart' ? null : view === 'count' ? (
    <KvViewBar<CardCountSide>
      label="Liczba kartek"
      ariaLabel="Liczba kartek — czyje kartki"
      active={countSide}
      onChange={(next) => {
        if (next !== countSide) change({ side: next, ...subPatch })
      }}
      options={SIDE_OPTIONS}
    />
  ) : view === 'reds' ? (
    <KvViewBar<RedSide>
      label="Czerwone"
      ariaLabel="Czerwone — czyja czerwona kartka"
      active={redSide}
      onChange={(next) => {
        if (next !== redSide) change({ red: next, ...subPatch })
      }}
      options={RED_OPTIONS}
    />
  ) : null
  const chartBarOptions = view === 'records' ? [] : CHART_BAR_OPTIONS[view]
  const chartBarActive =
    view === 'year' || view === 'subs' ? chartShow
        : view === 'count' ? (countPpm ? 'ppm' : countSide)
          : view === 'reds' ? redSide
            : chartBarOptions[0]?.key ?? null
  const chartBar = presentation === 'chart' && chartBarOptions.length > 0 ? (
    <KvViewBar<string>
      label="Na wykresie"
      ariaLabel="Na wykresie — co pokazać"
      active={chartBarActive}
      onChange={(next) => {
        const option = chartBarOptions.find((item) => item.key === next)
        if (option && next !== chartBarActive) change(option.patch)
      }}
      options={chartBarOptions}
    />
  ) : null

  const label = [
    VIEW_LABELS[view],
    view === 'count' && countSide !== 'poland' ? SIDE_OPTIONS.find((option) => option.key === countSide)?.label : null,
    view === 'reds' && redSide === 'adv' ? 'W przewadze' : null,
    kvPresentationLabel(presentation),
  ].filter(Boolean).join(' · ')

  return {
    stats,
    label,
    isDefault: view === 'none' && presentation === 'table',
    content: active ? (
      <>
        {viewBar}
        {subBar}
        {chartBar}
        {renderBody()}
      </>
    ) : null,
  }
}
