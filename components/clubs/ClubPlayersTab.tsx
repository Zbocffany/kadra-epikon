'use client'

// Kluby → Zawodnicy (2026-12-27, tabela 9 punktów zaakceptowana przez użytkownika): ścieżka klubowa reprezentantów Polski
// w kadrze — ilu klubów, krajów i zmian, ile meczów jako gracze klubów zagranicznych. Tylko Polska — w trybie Rywale
// zakładki nie ma. Moduł zakładki karty Kluby (PublicClubsV2), zbudowany jak ClubDebutsTab: stan w adresie
// (`parsePlayersUi` / `writePlayersUi`, zapisuje się tylko aktywna zakładka), pasek „Pokaż”, belki, tabele, ramka
// i wykresy. Filtry, szukaj i układ karty — PublicClubsV2. Dane — lib/public/clubs/playerPaths.ts.
//
// - Wiersz = reprezentant; kluby z dni meczów kadry (nie cała kariera klubowa). Filtry wybierają mecze; przełączniki:
//   Polskie / Zagraniczne (liczą się tylko mecze jako gracz klubu polskiego / zagranicznego; wykluczają się; na
//   wykresach ich nie ma) i „>1” (więcej niż jeden mecz — jak na innych kartach; uwaga użytkownika 2026-12-28, wcześniej
//   więcej niż jeden klub). Szukaj — klub (także dawna nazwa) albo nazwisko.
// - Wszystkie — Zawodnik (lata w kadrze) · Kluby: Kluby · Kraje · Zmiany · W kadrze: Mecze · % z zagranicy · Gole (na
//   start ▼ Kluby; równe — więcej meczów wyżej).
// - Wg liczby klubów / Wg dekad (dekada debiutu w kadrze, z całej kariery) — wiersz grupy z zawodnikami w rozwinięciu
//   i kolumną Zawodnicy; Kluby / Kraje / Zmiany grupy — średnio na zawodnika, Mecze i Gole — suma. Wg liczby klubów —
//   % zawodników zamiast średniej klubów (w grupie stała).
// - Rozwinięcie zawodnika — pasek ścieżki (odcinki proporcjonalne do meczów, kolor: klub polski / zagraniczny) i etapy
//   po kolei: flaga kraju klubu w dniu meczu, nazwa z tamtych lat, lata, mecze, gole (powrót do klubu — osobny etap);
//   „Strona zawodnika →”.
// Ramka: Zawodnicy · Średnio klubów · Z klubem zagranicznym („243 · 44%”).
// Telefon: Zawodnik (inicjał imienia), kolumna stała Kluby (Wg liczby klubów — Zawodnicy) i zmienna z „Według” (na start
// Mecze).
// Wykresy (ikonka; nowy widok zaczyna się od tabeli): Wg liczby klubów — słupki zawodników 1…10 klubów (CardsBarsChart),
// Wg dekad — słupki 100% „tylko polskie / polskie i zagraniczne / tylko zagraniczne” (ClubShareChart); kliknięcie —
// tabela z rozwiniętą grupą. Bez Wygładź i bez mapy.

import { Fragment, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import { KvDivider, type KvStatsItem } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvChartNameBar, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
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
  type KvSortDir,
} from '@/components/kadra-v2/KadraV2Table'
import { keyboardToggle } from '@/components/matches/matchTableParts'
import type { CardsChartSlot } from '@/components/matches/CardsCharts'
import type { ClubShareGroup, ClubSharePart } from '@/components/clubs/ClubShareChart'
import { countText, datesText, FormLoading, ofCountText, percentText, PhoneSummary, shareText } from '@/components/clubs/clubParts'
import type { ClubsDataStatus, ClubsModeData } from '@/components/clubs/PublicClubsV2'
import type { ClubLocation } from '@/lib/public/clubs/clubs'
import {
  buildPlayerPaths,
  clubCountLabel,
  groupPathsByClubCount,
  groupPathsByDecade,
  moreClubsFirst,
  PATH_KINDS,
  pathForeignShare,
  pathKind,
  pathMatchesQuery,
  sumPathStats,
  type PathGroup,
  type PathKind,
  type PathSpell,
  type PathStats,
  type PlayerPath,
} from '@/lib/public/clubs/playerPaths'
import { careerDecade, decadeOfYear } from '@/lib/public/decades'
import { formatNumber, formatYearRange } from '@/lib/public/format'
import { displayName, POLISH_COLLATOR, shortDisplayName } from '@/lib/public/people'

// ---------------------------------------------------------------------------
// Stan w adresie
// ---------------------------------------------------------------------------

export type PlayersView = 'all' | 'clubs' | 'decades'
export const PLAYERS_VIEWS: readonly PlayersView[] = ['all', 'clubs', 'decades']
// players / share — tylko wiersze grup (Zawodnicy, % zawodników).
type StatKey = 'players' | 'share' | 'clubs' | 'countries' | 'changes' | 'matches' | 'foreign' | 'goals'
// group — liczba klubów / dekada debiutu (przycisk nad nazwą grupy).
type SortKey = 'group' | StatKey
const STAT_KEYS: readonly StatKey[] = ['players', 'share', 'clubs', 'countries', 'changes', 'matches', 'foreign', 'goals']
const SORT_KEYS: readonly SortKey[] = ['group', ...STAT_KEYS]

export type PlayersUi = {
  view: PlayersView
  sort: SortKey | null
  dir: KvSortDir
  // Telefon: statystyka w kolumnie zmiennej, gdy „Według” wskazuje kolumnę stałą albo grupę (ostatnio wybrana).
  show: SortKey | null
  // „>1” — więcej niż jeden mecz w kadrze (wg filtrów; przy Polskie / Zagraniczne — jako gracz takiego klubu).
  gt1: boolean
  loc: 'all' | ClubLocation
  as: 'table' | 'chart'
}

export const DEFAULT_PLAYERS_UI: PlayersUi = { view: 'all', sort: null, dir: 'desc', show: null, gt1: false, loc: 'all', as: 'table' }

function asSortKey(value: string | null): SortKey | null {
  return value && (SORT_KEYS as readonly string[]).includes(value) ? (value as SortKey) : null
}

export function parsePlayersUi(params: URLSearchParams): PlayersUi {
  const rawView = params.get('view')
  const loc = params.get('loc')
  return {
    view: PLAYERS_VIEWS.find((view) => view === rawView) ?? 'all',
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    gt1: params.get('min') === '1',
    loc: loc === 'pl' ? 'polish' : loc === 'foreign' ? 'foreign' : 'all',
    as: params.get('as') === 'chart' ? 'chart' : 'table',
  }
}

export function writePlayersUi(params: URLSearchParams, state: PlayersUi) {
  if (state.view !== 'all') params.set('view', state.view)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  if (state.show) params.set('show', state.show)
  if (state.gt1) params.set('min', '1')
  // Polskie / Zagraniczne zostają w adresie także na wykresie (nie działają na nim, wracają z tabelą) — jak w Debiutach.
  if (state.loc !== 'all') params.set('loc', state.loc === 'polish' ? 'pl' : 'foreign')
  if (state.as === 'chart' && state.view !== 'all') params.set('as', 'chart')
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: kreski w belce i w wierszach stoją w tych samych miejscach)
// ---------------------------------------------------------------------------

type Column = KvHeadColumn & { key: StatKey; width: string }
type Section = { label?: string; columns: Column[] }

const COUNTRY_NOTE = 'kraj klubu w dniu meczu; Pogoń Lwów przed wojną — klub polski'

// Grupy belki: (Zawodnicy) · Kluby · W kadrze — kreska między grupami jak między kolumnami.
function sectionsOf(view: PlayersView): Section[] {
  const average = view === 'all' ? '' : ' W wierszu grupy — średnio na zawodnika.'
  const sum = view === 'all' ? '' : ' W wierszu grupy — suma.'
  const lead: Column[] = view === 'clubs'
    ? [
        { key: 'players', label: 'Zawodnicy', title: 'Zawodnicy z tą liczbą klubów w kadrze (z uwzględnieniem przełączników i wyszukiwarki)', width: '5.5rem', filters: 'applied' },
        { key: 'share', label: '% zawodników', title: 'Odsetek zawodników z listy (z uwzględnieniem przełączników i wyszukiwarki)', width: '6.5rem', filters: 'applied' },
      ]
    : view === 'decades'
      ? [{ key: 'players', label: 'Zawodnicy', title: 'Zawodnicy, którzy debiutowali w kadrze w tej dekadzie (debiut z całej kariery; mecze w zakresie filtrów)', width: '5.5rem', filters: 'applied' }]
      : []
  return [
    ...(lead.length > 0 ? [{ columns: lead }] : []),
    {
      label: 'Kluby',
      columns: [
        // Wg liczby klubów — liczba klubów jest nazwą grupy.
        ...(view === 'clubs'
          ? []
          : [{ key: 'clubs' as const, label: 'Kluby', title: `Różne kluby, których zawodnik był graczem w dniach meczów kadry (wg filtrów; „Brak klubu” się nie liczy).${average}`, width: '4.25rem', filters: 'applied' as const }]),
        { key: 'countries', label: 'Kraje', title: `Kraje tych klubów (${COUNTRY_NOTE}).${average}`, width: '4.25rem', filters: 'applied' },
        { key: 'changes', label: 'Zmiany', title: `Zmiany klubu między kolejnymi meczami kadry (wg filtrów) — powrót do dawnego klubu też jest zmianą.${average}`, width: '4.5rem', filters: 'applied' },
      ],
    },
    {
      label: 'W kadrze',
      columns: [
        { key: 'matches', label: 'Mecze', title: `Mecze w reprezentacji Polski (wg filtrów; przy Polskie / Zagraniczne — tylko jako gracz takiego klubu).${sum}`, width: '4.5rem', filters: 'applied' },
        { key: 'foreign', label: '% z zagranicy', title: `Odsetek meczów jako gracz klubu zagranicznego (${COUNTRY_NOTE}). Przy zaznaczonym Polskie / Zagraniczne — „–”`, width: '6rem', filters: 'applied' },
        { key: 'goals', label: 'Gole', title: `Gole w reprezentacji (wg filtrów; bez serii rzutów karnych).${sum}`, width: '4.25rem', filters: 'applied' },
      ],
    },
  ]
}

const MOBILE_COL = '4.25rem'
// Nazwisko z latami: Wszystkie — 14rem; w grupach wiersz to grupa, zawodnicy w rozwinięciu — 12rem.
const nameMinOf = (view: PlayersView) => (view === 'all' ? 14 : 12)

const PHONE_LABELS: Record<StatKey, string> = {
  players: 'Zawodnicy',
  share: '% zawodn.',
  clubs: 'Kluby',
  countries: 'Kraje',
  changes: 'Zmiany',
  matches: 'Mecze',
  foreign: '% z zagr.',
  goals: 'Gole',
}
// „Według” (telefon) i liczby nad rozwinięciem — pełne nazwy.
const SORT_LABELS: Record<StatKey, string> = {
  players: 'Zawodnicy',
  share: '% zawodników',
  clubs: 'Kluby',
  countries: 'Kraje klubów',
  changes: 'Zmiany klubu',
  matches: 'Mecze w kadrze',
  foreign: '% z zagranicy',
  goals: 'Gole w kadrze',
}
const ROW_CLASS = `kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4`

// ---------------------------------------------------------------------------
// Liczby
// ---------------------------------------------------------------------------

const PLAYER_WORDS = ['zawodnik', 'zawodnicy', 'zawodników'] as const
const DEBUTANT_WORDS = ['debiutant', 'debiutanci', 'debiutantów'] as const
const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const GOAL_WORDS = ['gol', 'gole', 'goli'] as const
const OF_MATCHES = ['meczu', 'meczów'] as const
const OF_PLAYERS = ['zawodnika', 'zawodników'] as const

const decimalText = (value: number) => value.toFixed(2).replace('.', ',')

function namesList(names: readonly string[], limit = 8): string {
  if (names.length <= limit) return names.join(', ')
  const rest = names.length - limit
  return `${names.slice(0, limit).join(', ')} i ${rest} innych`
}

// Nazwa klubu na etapie — ostatnia z meczów etapu (zwykle jedyna).
const spellName = (spell: PathSpell) => spell.names[spell.names.length - 1]

function distinct(values: Iterable<string>): string[] {
  return [...new Set(values)]
}

// Liczby wiersza: zawodnik (jego ścieżka) albo grupa (sumy; Kluby / Kraje / Zmiany — średnie).
type Cells = { kind: 'player'; path: PlayerPath } | { kind: 'group'; stats: PathStats; paths: readonly PlayerPath[] }
// % zawodników — z listy; % z zagranicy — „–” przy zaznaczonym Polskie / Zagraniczne.
type Ctx = { total: number; location: ClubLocation | null }

const playerCells = (path: PlayerPath): Cells => ({ kind: 'player', path })
const groupCells = (group: PathGroup): Cells => ({ kind: 'group', stats: group.stats, paths: group.paths })

function cellValue(cells: Cells, key: StatKey, ctx: Ctx): number | null {
  if (cells.kind === 'player') {
    const { path } = cells
    switch (key) {
      case 'players':
      case 'share': return null
      case 'clubs': return path.clubs
      case 'countries': return path.countries
      case 'changes': return path.changes
      case 'matches': return path.matches
      case 'foreign': return ctx.location ? null : pathForeignShare(path)
      case 'goals': return path.goals
    }
  }
  const { stats } = cells
  const average = (value: number) => (stats.players > 0 ? value / stats.players : null)
  switch (key) {
    case 'players': return stats.players
    case 'share': return ctx.total > 0 ? stats.players / ctx.total : null
    case 'clubs': return average(stats.clubs)
    case 'countries': return average(stats.countries)
    case 'changes': return average(stats.changes)
    case 'matches': return stats.matches
    case 'foreign': return ctx.location ? null : pathForeignShare(stats)
    case 'goals': return stats.goals
  }
}

const weightOf = (cells: Cells) => (cells.kind === 'player' ? cells.path.matches : cells.stats.players)

// Bez wartości („–”) — zawsze na końcu; równe — więcej meczów (grupa: zawodników) wyżej.
function compareCells(a: Cells, b: Cells, key: StatKey, dir: KvSortDir, ctx: Ctx): number {
  const va = cellValue(a, key, ctx)
  const vb = cellValue(b, key, ctx)
  if (va === null || vb === null) return va === vb ? weightOf(b) - weightOf(a) : va === null ? 1 : -1
  return (dir === 'desc' ? vb - va : va - vb) || weightOf(b) - weightOf(a)
}

// Zawodnicy po kolumnie; kolumny tylko grup (Zawodnicy, % zawodników) — kolejność na start (więcej klubów wyżej).
function sortPaths(paths: PlayerPath[], key: StatKey, dir: KvSortDir, ctx: Ctx): PlayerPath[] {
  if (key === 'players' || key === 'share') return paths.sort(moreClubsFirst)
  return paths.sort((a, b) => compareCells(playerCells(a), playerCells(b), key, dir, ctx) || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player)))
}

function cellText(cells: Cells, key: StatKey, ctx: Ctx): string {
  if (cells.kind === 'player' && (key === 'players' || key === 'share')) return ''
  const value = cellValue(cells, key, ctx)
  if (value === null) return '–'
  if (key === 'foreign') return percentText(value)
  if (key === 'share') return shareText(value)
  if (cells.kind === 'group' && (key === 'clubs' || key === 'countries' || key === 'changes')) return decimalText(value)
  return formatNumber(value)
}

const topByMatches = (paths: readonly PlayerPath[], limit: number) =>
  [...paths].sort((a, b) => b.matches - a.matches || moreClubsFirst(a, b)).slice(0, limit).map((path) => `${shortDisplayName(path.player)} ${path.matches}`)

// Przykłady do części wykresu dekad: trzech zawodników z tą drogą z największą liczbą meczów (bez liczb).
function pathExamples(paths: readonly PlayerPath[], kind: PathKind): string | null {
  const names = paths
    .filter((path) => pathKind(path) === kind)
    .sort((a, b) => b.matches - a.matches || moreClubsFirst(a, b))
    .slice(0, 3)
    .map((path) => shortDisplayName(path.player))
  return names.length > 0 ? names.join(', ') : null
}

function cellTooltip(cells: Cells, key: StatKey, ctx: Ctx): string | undefined {
  if (cells.kind === 'player') {
    const { path } = cells
    switch (key) {
      case 'players':
      case 'share': return undefined
      case 'clubs': return `Kluby w kadrze po kolei: ${namesList(distinct(path.spells.map((spell) => spell.club.name)), 12)}`
      case 'countries': return `Kraje klubów (w dniu meczu): ${distinct(path.spells.map((spell) => spell.countryThen.name ?? 'kraj nieznany')).join(', ')}`
      case 'changes': {
        if (path.changes === 0) return 'Jeden klub w kadrze — bez zmian'
        const route = path.spells.map(spellName)
        return `Droga w kadrze: ${route.length > 12 ? `${route.slice(0, 12).join(' → ')} → …` : route.join(' → ')}`
      }
      case 'matches': {
        const noClub = path.matches - path.polish - path.foreign
        return [
          `Mecze w kadrze (wg filtrów): ${formatNumber(path.matches)} — ${datesText(path.first, path.last)}`,
          noClub > 0 ? `W tym bez klubu („Brak klubu”): ${formatNumber(noClub)}` : null,
        ].filter(Boolean).join('\n')
      }
      case 'foreign':
        if (ctx.location) return undefined
        return `Jako gracz klubu zagranicznego: ${formatNumber(path.foreign)} z ${ofCountText(path.polish + path.foreign, OF_MATCHES)} (kraj klubu w dniu meczu)`
      case 'goals': return `Gole w kadrze (wg filtrów): ${formatNumber(path.goals)}`
    }
  }
  const { stats, paths } = cells
  if (stats.players === 0) return undefined
  switch (key) {
    case 'players': return `Najwięcej meczów: ${namesList(topByMatches(paths, 8))}`
    case 'share': return ctx.total > 0 ? `${formatNumber(stats.players)} z ${ofCountText(ctx.total, OF_PLAYERS)} na liście` : undefined
    case 'clubs': return `Średnio ${decimalText(stats.clubs / stats.players)} klubu na zawodnika`
    case 'countries': return `Średnio ${decimalText(stats.countries / stats.players)} kraju klubów na zawodnika`
    case 'changes': return `Średnio ${decimalText(stats.changes / stats.players)} zmiany klubu na zawodnika`
    case 'matches': return `Mecze zawodników w kadrze (wg filtrów): ${formatNumber(stats.matches)} — średnio ${(stats.matches / stats.players).toFixed(1).replace('.', ',')} na zawodnika`
    case 'foreign':
      if (ctx.location) return undefined
      return [
        `Mecze jako gracz klubu zagranicznego: ${formatNumber(stats.foreign)} z ${ofCountText(stats.polish + stats.foreign, OF_MATCHES)}`,
        `Zawodnicy z klubem zagranicznym: ${formatNumber(stats.withForeign)} z ${formatNumber(stats.players)} (${percentText(stats.withForeign / stats.players)}), tylko zagraniczne: ${formatNumber(stats.onlyForeign)}`,
      ].join('\n')
    case 'goals': {
      const scorers = [...paths].filter((path) => path.goals > 0).sort((a, b) => b.goals - a.goals).slice(0, 5).map((path) => `${shortDisplayName(path.player)} ${path.goals}`)
      return `Gole zawodników w kadrze: ${formatNumber(stats.goals)}${scorers.length > 0 ? `\nNajwięcej: ${scorers.join(', ')}` : ''}`
    }
  }
}

// ---------------------------------------------------------------------------
// Widoki, formy, wykresy
// ---------------------------------------------------------------------------

const VIEW_OPTIONS: ReadonlyArray<{ key: PlayersView; label: string; title: string }> = [
  { key: 'all', label: 'Wszystkie', title: 'Reprezentanci Polski i ich kluby z dni meczów kadry: ile klubów, krajów i zmian, mecze, odsetek meczów w klubach zagranicznych, gole; rozwinięcie — ścieżka klubowa zawodnika' },
  { key: 'clubs', label: 'Wg liczby klubów', title: 'Zawodnicy z jednym klubem w kadrze, z dwoma, z trzema… — po rozwinięciu zawodnicy' },
  { key: 'decades', label: 'Wg dekad', title: 'Dekada debiutu w kadrze — po rozwinięciu zawodnicy, którzy wtedy debiutowali' },
]
const VIEW_LABELS: Record<PlayersView, string> = { all: 'Wszystkie', clubs: 'Wg liczby klubów', decades: 'Wg dekad' }
const LOCATION_LABELS: Record<ClubLocation, string> = { polish: 'Polskie', foreign: 'Zagraniczne' }

const CLUBS_CHART_TITLE = 'zawodnicy według liczby klubów w kadrze'
const DECADES_CHART_TITLE = 'debiutanci z każdej dekady: grali w kadrze tylko z polskich klubów, wyjechali za granicę, wrócili z zagranicy albo grali tylko z zagranicznych klubów'
const SINGLE_COLOR = 'var(--kv-chart-mark)'
const POLISH_COLOR = 'var(--kv-chart-home)'
const FOREIGN_COLOR = 'var(--kv-chart-away)'
// Środkowe części wykresu dekad (Wyjechali, Wrócili) — walidator palety (tło --kv-row-bg, pary sąsiednie od dołu:
// zieleń · magenta · bursztyn · błękit): przy zaburzeniach widzenia barw najsłabsza para ciemny ΔE 11,6, jasny 13,3;
// bursztyn nie obok zieleni (ΔE 4,5).
const WENT_ABROAD_COLOR = 'var(--kv-chart-league-eng)'
const CAME_BACK_COLOR = 'var(--kv-chart-league-ita)'
// Droga debiutanta (2026-12-29 po uwagach testerów: „Polskie i zagraniczne” było niejasne; „Wrócili” — prośba
// użytkownika). Kolejność od dołu słupka = `PATH_KINDS`.
const PATH_PARTS: Record<PathKind, Omit<ClubSharePart, 'key'>> = {
  onlyPolish: { label: 'Tylko z polskich klubów', title: 'Wszystkie mecze w kadrze jako gracze klubów polskich (kraj klubu w dniu meczu)', color: POLISH_COLOR },
  wentAbroad: { label: 'Wyjechali za granicę', title: 'Debiut jako gracze klubu polskiego, później mecze w kadrze jako gracze klubu zagranicznego — bez powrotu do klubu polskiego', color: WENT_ABROAD_COLOR },
  cameBack: { label: 'Wrócili z zagranicy', title: 'Po meczach w kadrze jako gracze klubu zagranicznego znowu grali w kadrze jako gracze klubu polskiego (także ci, którzy zadebiutowali już z zagranicy)', color: CAME_BACK_COLOR },
  onlyForeign: { label: 'Tylko z zagranicznych klubów', title: 'Wszystkie mecze w kadrze jako gracze klubów zagranicznych', color: FOREIGN_COLOR },
}
const PATH_PART_LIST: readonly ClubSharePart[] = PATH_KINDS.map((key) => ({ key, ...PATH_PARTS[key] }))

const CHART_LOADING = () => <FormLoading text="Wczytywanie wykresu…" />
const CardsBarsChart = dynamic(() => import('@/components/matches/CardsCharts').then((module) => module.CardsBarsChart), { ssr: false, loading: CHART_LOADING })
const ClubShareChart = dynamic(() => import('@/components/clubs/ClubShareChart'), { ssr: false, loading: CHART_LOADING })

// ---------------------------------------------------------------------------
// Rozwinięcie: pasek ścieżki i etapy
// ---------------------------------------------------------------------------

const locationColor = (location: ClubLocation | null) => (location === 'polish' ? POLISH_COLOR : location === 'foreign' ? FOREIGN_COLOR : 'var(--kv-chart-league-other)')

// Pasek nad etapami: odcinki proporcjonalne do meczów, kolor — klub polski / zagraniczny; przerwa 2 px.
function CareerStrip({ path }: { path: PlayerPath }) {
  const label = path.spells.map((spell) => `${spellName(spell)} ${spell.matches}`).join(', ')
  return (
    <div className="kv-row flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 pb-1.5 pt-2.5 md:px-4">
      <span className="text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Ścieżka w kadrze</span>
      <div className="flex h-2.5 min-w-[10rem] flex-1 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={`Ścieżka w kadrze (mecze): ${label}`}>
        {path.spells.map((spell) => (
          <span
            key={`${spell.club.id}:${spell.from.idx}`}
            className="h-full"
            style={{ flexGrow: spell.matches, flexBasis: 0, minWidth: 3, background: locationColor(spell.location) }}
            data-tooltip={`${spellName(spell)} · ${formatYearRange(spell.from.year, spell.to.year)} · ${countText(spell.matches, MATCH_WORDS)}`}
          />
        ))}
      </div>
      <span className="flex items-center gap-3 text-[12px] font-semibold text-[var(--kv-text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: POLISH_COLOR }} />
          klub polski
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: FOREIGN_COLOR }} />
          zagraniczny
        </span>
      </span>
    </div>
  )
}

// Etap ścieżki: kolejność, flaga kraju klubu w dniu meczu, nazwa z tamtych lat, lata, mecze, gole (gole — tylko komputer).
function SpellLine({ spell, index }: { spell: PathSpell; index: number }) {
  const name = spellName(spell)
  const country = spell.countryThen.name ?? 'Kraj nieznany'
  return (
    <SmartPrefetchLink
      href={`/clubs/${spell.club.id}`}
      className="kv-row grid grid-cols-[1.75rem_minmax(0,1fr)_7.5rem_6.5rem_5rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[1.25rem_minmax(0,1fr)_auto_auto] max-md:gap-2 max-md:px-2"
    >
      <span className="text-right text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}.</span>
      <span className="flex min-w-0 items-center gap-2">
        <span className="shrink-0" data-tooltip={`Kraj klubu w tych meczach: ${country}`}>
          <CountryFlag fifaCode={spell.countryThen.fifa} countryName={country} glossy className="h-[12px] w-[18px] md:h-[14px] md:w-[21px]" />
        </span>
        <span
          className="truncate font-semibold"
          data-tooltip={spell.names.length > 1 ? `Nazwy klubu w tych meczach: ${spell.names.join(', ')}` : name !== spell.club.name ? `Dziś: ${spell.club.name}` : undefined}
        >
          {name}
        </span>
      </span>
      <span className="text-right tabular-nums text-[var(--kv-text-muted)]" data-tooltip={`Mecze w kadrze jako gracz klubu: ${datesText(spell.from, spell.to)}`}>
        {formatYearRange(spell.from.year, spell.to.year)}
      </span>
      <span className="text-right font-semibold tabular-nums text-[var(--kv-text)]">{countText(spell.matches, MATCH_WORDS)}</span>
      <span className="text-right tabular-nums text-[var(--kv-text-muted)] max-md:hidden">{spell.goals > 0 ? countText(spell.goals, GOAL_WORDS) : '–'}</span>
    </SmartPrefetchLink>
  )
}

// Zawodnik w wierszu: nazwisko (telefon: inicjał imienia) z odnośnikiem do strony, lata w kadrze (wg filtrów; tylko
// komputer), strzałka rozwinięcia.
function PlayerNameCell({ path, basePath, open }: { path: PlayerPath; basePath: string; open: boolean }) {
  const { player } = path
  return (
    <span className="flex min-w-0 items-center gap-2">
      <SmartPrefetchLink
        href={`${basePath}/${player.id}`}
        onClick={(event) => event.stopPropagation()}
        className="kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
      >
        <span className="md:hidden">{shortDisplayName(player)}</span>
        <span className="max-md:hidden">{displayName(player)}</span>
        {player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
      </SmartPrefetchLink>
      <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={`Mecze w kadrze (wg filtrów):\n${datesText(path.first, path.last)}`}>
        ({formatYearRange(path.first.year, path.last.year)})
      </span>
      <KvExpandChevron open={open} />
    </span>
  )
}

// ---------------------------------------------------------------------------
// Zakładka
// ---------------------------------------------------------------------------

type PlayersStats = [KvStatsItem, KvStatsItem, KvStatsItem]

type PlayersTabProps = {
  active: boolean
  data: ClubsModeData | null
  status: ClubsDataStatus
  // Maska filtrów karty (mecze w zakresie).
  allowed: Uint8Array
  // Szukaj (znormalizowane): klub (także dawna nazwa) albo nazwisko.
  query: string
  state: PlayersUi
  onChange: (patch: Partial<PlayersUi>, push?: boolean) => void
  decades: boolean
  // Strony zawodników.
  basePath: string
  resetKey: string
}

export function useClubPlayersTab({
  active,
  data,
  status,
  allowed,
  query,
  state,
  onChange,
  decades,
  basePath,
  resetKey,
}: PlayersTabProps): { stats: PlayersStats; label: string; isDefault: boolean; content: ReactNode; decadesReason: string | undefined; decadesMeaning: string } {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [page, setPage] = useState({ key: resetKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === resetKey ? page.count : KV_PAGE_SIZE

  const view = state.view
  const grouped = view !== 'all'
  const presentation: KvPresentation = state.as === 'chart' && grouped ? 'chart' : 'table'
  const chartOn = presentation === 'chart'
  const location: ClubLocation | null = chartOn || state.loc === 'all' ? null : state.loc
  const gt1 = state.gt1
  const toggleOn = gt1 || location !== null

  // --- Dane ---

  const allPaths = useMemo(() => (active && data ? buildPlayerPaths(data.players, data.clubs, allowed, location) : []), [active, data, allowed, location])
  const listPaths = useMemo(() => allPaths.filter((path) => pathMatchesQuery(path, query) && (!gt1 || path.matches > 1)), [allPaths, query, gt1])
  const ctx = useMemo<Ctx>(() => ({ total: listPaths.length, location }), [listPaths.length, location])

  // --- Sortowanie ---

  const sections = sectionsOf(view)
  const columns = sections.flatMap((section) => section.columns)
  const sortKeys: readonly SortKey[] = grouped ? ['group', ...columns.map((column) => column.key)] : columns.map((column) => column.key)
  const defaultSort: SortKey = grouped ? 'group' : 'clubs'
  // Wg liczby klubów na start od 1 klubu (▲), Wg dekad — od najnowszej (▼).
  const defaultDir: KvSortDir = view === 'clubs' ? 'asc' : 'desc'
  const requestedSort = state.sort && sortKeys.includes(state.sort) ? state.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSort
  const sortDir: KvSortDir = requestedSort ? state.dir : defaultDir
  // Zawodnicy w grupie przy sortowaniu po grupie — kolejność na start (więcej klubów wyżej).
  const pathKey: StatKey = sortKey === 'group' ? 'clubs' : sortKey
  const pathDir: KvSortDir = sortKey === 'group' ? 'desc' : sortDir
  // Telefon: kolumna stała (Kluby; Wg liczby klubów — Zawodnicy) i zmienna (na start Mecze).
  const fixedKey: StatKey = view === 'clubs' ? 'players' : 'clubs'
  const defaultVariable: StatKey = 'matches'
  const variableKey: StatKey = sortKey !== fixedKey && sortKey !== 'group'
    ? sortKey
    : state.show && state.show !== 'group' && state.show !== fixedKey && sortKeys.includes(state.show) ? state.show : defaultVariable
  const mobileKeys: StatKey[] = [fixedKey, variableKey]

  // --- Wiersze ---

  const playerRows = useMemo(() => (view === 'all' ? sortPaths([...listPaths], pathKey, pathDir, ctx) : []), [view, listPaths, pathKey, pathDir, ctx])

  const groups = useMemo<PathGroup[]>(() => {
    if (!grouped) return []
    const base = view === 'clubs' ? groupPathsByClubCount(listPaths) : groupPathsByDecade(listPaths)
    return base
      .map((group) => ({ ...group, paths: sortPaths([...group.paths], pathKey, pathDir, ctx) }))
      .sort((a, b) =>
        (sortKey === 'group' ? (sortDir === 'desc' ? b.start - a.start : a.start - b.start) : compareCells(groupCells(a), groupCells(b), pathKey, sortDir, ctx))
        || a.start - b.start)
  }, [grouped, view, listPaths, sortKey, sortDir, pathKey, pathDir, ctx])

  // --- Dekady: zawodnik — dekada, w której rozegrał najwięcej meczów w kadrze (wszystkie mecze, bez filtrów) ---

  const playerMeaning = kvPersonDecades('zawodnik rozegrał najwięcej meczów w reprezentacji')
  const decadesReason = kvDecadesReason(presentation) ?? (view === 'clubs' ? kvDecadesRowsReason('liczby klubów') : undefined)
  const decadesMeaning = view === 'decades' ? `dekada wiersza (dekada debiutu); zawodnicy w rozwinięciu — ${playerMeaning}` : playerMeaning
  const decadesOn = decades && !decadesReason
  const playerDecades = useMemo(() => {
    const result = new Map<string, number>()
    if (!decadesOn) return result
    for (const path of allPaths) {
      const decade = careerDecade(path.careerYears)
      if (decade !== null) result.set(path.player.id, decade)
    }
    return result
  }, [decadesOn, allPaths])

  // --- Ramka ---

  const stats = useMemo<PlayersStats>(() => {
    const sum = sumPathStats(listPaths)
    return [
      { value: formatNumber(sum.players), label: 'Zawodnicy', title: 'Reprezentanci Polski z meczami w zakresie filtrów jako gracze klubu (z uwzględnieniem przełączników i wyszukiwarki)', filters: 'applied' },
      {
        value: sum.players > 0 ? decimalText(sum.clubs / sum.players) : '–',
        label: 'Średnio klubów',
        title: 'Średnia liczba klubów na zawodnika — kluby z dni meczów kadry (wg filtrów)',
        filters: 'applied',
      },
      {
        value: sum.players > 0 ? `${formatNumber(sum.withForeign)} · ${percentText(sum.withForeign / sum.players)}` : '–',
        label: 'Z klubem zagranicznym',
        title: `Zawodnicy, którzy zagrali w kadrze co najmniej raz jako gracze klubu zagranicznego (kraj klubu w dniu meczu): ${formatNumber(sum.withForeign)} z ${ofCountText(sum.players, OF_PLAYERS)}`,
        filters: 'applied',
      },
    ]
  }, [listPaths])

  // --- Wykresy ---

  // Wg liczby klubów: zawodnicy z 1, 2, 3… klubami (liczby bez zawodników — puste miejsce).
  const clubsChart = useMemo<CardsChartSlot[] | null>(() => {
    if (!chartOn || view !== 'clubs' || groups.length === 0) return null
    const byStart = new Map(groups.map((group) => [group.start, group]))
    const starts = groups.map((group) => group.start)
    const slots: CardsChartSlot[] = []
    for (let clubs = Math.min(...starts); clubs <= Math.max(...starts); clubs += 1) {
      const group = byStart.get(clubs)
      const n = group?.stats.players ?? 0
      slots.push({
        id: String(clubs),
        label: String(clubs),
        heading: clubCountLabel(clubs),
        a: n,
        b: null,
        lines: group
          ? [`${countText(n, PLAYER_WORDS)} (${shareText(n / listPaths.length)} z listy)`, `Najwięcej meczów: ${namesList(topByMatches(group.paths, 5), 5)}`]
          : ['Brak zawodników z tą liczbą klubów'],
        selectable: n > 0,
      })
    }
    return slots
  }, [chartOn, view, groups, listPaths.length])

  // Wg dekad: droga debiutantów — tylko polskie / wyjechali / wrócili / tylko zagraniczne (od dołu), w dymku przykłady.
  const decadesChart = useMemo<ClubShareGroup[]>(() => (chartOn && view === 'decades'
    ? groups.map((group) => ({
        start: group.start,
        values: PATH_KINDS.map((kind) => group.stats[kind]),
        caption: `${countText(group.stats.players, DEBUTANT_WORDS)} · średnio ${decimalText(group.stats.clubs / group.stats.players)} klubu`,
        examples: PATH_KINDS.map((kind) => pathExamples(group.paths, kind)),
      }))
    : []), [chartOn, view, groups])

  // -------------------------------------------------------------------------
  // Zmiany stanu
  // -------------------------------------------------------------------------

  function change(patch: Partial<PlayersUi>, push = false) {
    onChange(patch, push)
  }

  // Nowa kolumna — malejąco (grupa Wg liczby klubów — rosnąco), kolejne kliknięcia — odwrócenie; stan na start nie
  // trafia do adresu.
  function changeSort(key: SortKey) {
    const firstDir: KvSortDir = key === 'group' && view === 'clubs' ? 'asc' : 'desc'
    const nextDir: KvSortDir = sortKey !== key ? firstDir : sortDir === 'desc' ? 'asc' : 'desc'
    // Sortowanie po kolumnie stałej albo grupie: kolumna zmienna zostaje przy tym, co pokazywała.
    const show = (key === fixedKey || key === 'group') && variableKey !== defaultVariable ? variableKey : null
    if (key === defaultSort && nextDir === defaultDir) change({ sort: null, dir: 'desc', show })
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

  // Kliknięcie słupka: tabela z rozwiniętą grupą, przewinięta do niej.
  function openFromChart(key: string) {
    setOpenGroups((previous) => new Set(previous).add(key))
    change({ as: 'table' }, true)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-group="${key}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  // -------------------------------------------------------------------------
  // Tabela
  // -------------------------------------------------------------------------

  const NAME_MIN = nameMinOf(view)
  const columnsWidth = columns.reduce((sum, column) => sum + Number.parseFloat(column.width), 0)
  // Lp | Zawodnik / grupa | liczby. Telefon: Lp | Zawodnik | kolumna stała | kolumna zmienna.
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
        {cellText(cells, key, ctx)}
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

  // Belka: grupy (Zawodnicy) · Kluby · W kadrze; telefon — kolumna stała i zmienna.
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
            <KvShowMore remaining={remaining} onClick={() => setPage({ key: resetKey, count: visibleCount + KV_PAGE_SIZE })} />
          </div>
        </div>
      </>
    )
  }

  function mobileSort() {
    const options: KvMobileSortOption<SortKey>[] = sortKeys.map((key) => ({
      key,
      label: key === 'group' ? (view === 'decades' ? 'Dekada debiutu' : 'Liczba klubów') : SORT_LABELS[key],
      order: key === 'group' && view === 'decades' ? KV_ORDER_DATE : undefined,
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

  // Rozwinięcie zawodnika: pasek ścieżki i etapy po kolei; nad nimi na telefonie lata i liczby z kolumn, których nie ma
  // w wierszu.
  function renderPathExpansion(path: PlayerPath) {
    const cells = playerCells(path)
    const hidden: Array<readonly [string, ReactNode]> = [
      ['Lata', formatYearRange(path.first.year, path.last.year)],
      ...columns
        .filter((column) => !mobileKeys.includes(column.key) && cellText(cells, column.key, ctx) !== '')
        .map((column) => [SORT_LABELS[column.key], cellText(cells, column.key, ctx)] as const),
    ]
    return (
      <KvExpansion
        items={path.spells}
        itemKey={(spell) => `${spell.club.id}:${spell.from.idx}`}
        renderItem={(spell) => <SpellLine spell={spell} index={path.spells.indexOf(spell)} />}
        summary={
          <>
            <PhoneSummary items={hidden} />
            <CareerStrip path={path} />
          </>
        }
        footer={<KvExpansionLink href={`${basePath}/${path.player.id}`}>Strona zawodnika</KvExpansionLink>}
        pageSize={Math.max(path.spells.length, 1)}
      />
    )
  }

  function playerRow(path: PlayerPath, index: number, key: string, nested = false) {
    const open = openRow === key
    return (
      <Fragment key={key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={() => toggleRow(key)}
          onKeyDown={keyboardToggle(() => toggleRow(key))}
          className={`${ROW_CLASS} ${nested ? 'md:pl-8' : ''}`}
          style={gridStyle}
          {...kvDecadeAttr(decadesOn, playerDecades.get(path.player.id))}
        >
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{nested ? '' : index + 1}</span>
          <PlayerNameCell path={path} basePath={basePath} open={open} />
          {valueCells(playerCells(path))}
        </div>
        {open ? renderPathExpansion(path) : null}
      </Fragment>
    )
  }

  function groupRow(group: PathGroup, index: number) {
    const isOpen = openGroups.has(group.key)
    return (
      <Fragment key={group.key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          data-group={group.key}
          onClick={() => toggleGroup(group.key)}
          onKeyDown={keyboardToggle(() => toggleGroup(group.key))}
          className={`${ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
          style={gridStyle}
          {...(isOpen || view !== 'decades' ? {} : kvDecadeAttr(decadesOn, decadeOfYear(group.start)))}
        >
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[16px] font-bold tabular-nums">{group.label}</span>
            <KvExpandChevron open={isOpen} />
          </span>
          {valueCells(groupCells(group))}
        </div>
        {isOpen ? group.paths.map((path) => playerRow(path, 0, `${group.key}:${path.player.id}`, true)) : null}
      </Fragment>
    )
  }

  // -------------------------------------------------------------------------
  // Widoki
  // -------------------------------------------------------------------------

  const EMPTY = 'Brak zawodników pasujących do filtrów.'

  function renderAll() {
    if (playerRows.length === 0) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
    const visible = playerRows.slice(0, visibleCount)
    return (
      <>
        {mobileSort()}
        {renderTable(renderHeader(<KvHeadCount count={playerRows.length} words={PLAYER_WORDS} />), visible.map((path, index) => playerRow(path, index, path.player.id)), playerRows.length - visible.length)}
      </>
    )
  }

  function renderGroups() {
    if (groups.length === 0) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
    const groupColumn: KvHeadColumn = view === 'decades'
      ? { key: 'group', label: 'Dekada debiutu', title: 'Dekada debiutu w kadrze (z całej kariery) — w dekadzie zawodnicy, którzy wtedy debiutowali. Kolejność: ▼ od najnowszej, ▲ od najstarszej', filters: 'applied' }
      : { key: 'group', label: 'Liczba klubów', title: 'Liczba klubów w kadrze — w grupie zawodnicy z tyloma klubami. Kolejność: ▲ od 1 klubu, ▼ od największej liczby', filters: 'applied' }
    return (
      <>
        {mobileSort()}
        {renderTable(
          renderHeader(<KvHeadGroup columns={[groupColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />),
          groups.map((group, index) => groupRow(group, index)),
          0
        )}
      </>
    )
  }

  function renderChart() {
    if (view === 'clubs') {
      if (!clubsChart) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
      const title = 'Zawodnicy według liczby klubów w kadrze'
      return (
        <CardsBarsChart
          title={title}
          mode="total"
          slots={clubsChart}
          series={[{ label: 'Zawodnicy', color: SINGLE_COLOR }]}
          decimals={0}
          time={false}
          touchWord="słupka"
          selectWhat="tych zawodników w tabeli"
          onSelect={(id) => openFromChart(`clubs:${id}`)}
          ariaLabel={title}
        />
      )
    }
    if (decadesChart.length === 0) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
    return (
      <ClubShareChart
        grouping="decade"
        groups={decadesChart}
        parts={PATH_PART_LIST}
        title="Debiutanci z każdej dekady — z jakich klubów grali w kadrze"
        ariaLabel="Debiutanci w kadrze według klubów, z których grali — tylko polskie, wyjechali za granicę, wrócili z zagranicy, tylko zagraniczne — w dekadach debiutu"
        selectWhat="debiutantów z tej dekady"
        openWhat="debiutantów z tej dekady"
        emptyText="Brak debiutantów w tej dekadzie"
        axisTitle="Dekada debiutu w kadrze"
        headingOf={(label) => `Debiutanci ${label}`}
        onSelect={(start) => openFromChart(`decade:${start}`)}
      />
    )
  }

  function renderBody() {
    if (!data) return <KvPanelMessage>{status === 'error' ? 'Nie udało się wczytać danych. Odśwież stronę.' : 'Wczytywanie zawodników…'}</KvPanelMessage>
    if (chartOn) return renderChart()
    if (grouped) return renderGroups()
    return renderAll()
  }

  // -------------------------------------------------------------------------
  // Paski
  // -------------------------------------------------------------------------

  // Polskie / Zagraniczne wykluczają się nawzajem i nie ma ich na wykresie — wykres pokazuje obie grupy.
  const toggles = [
    ...(!chartOn
      ? [
          {
            key: 'polish',
            label: 'Polskie',
            title: 'Liczą się tylko mecze jako gracz klubu polskiego — kraj klubu w dniu meczu (np. Pogoń Lwów przed wojną). Łączy się z każdym wyborem w „Pokaż”.',
            active: location === 'polish',
            onToggle: () => change({ loc: location === 'polish' ? 'all' : 'polish' }),
          },
          {
            key: 'foreign',
            label: 'Zagraniczne',
            title: 'Liczą się tylko mecze jako gracz klubu zagranicznego — kraj klubu w dniu meczu. Łączy się z każdym wyborem w „Pokaż”.',
            active: location === 'foreign',
            onToggle: () => change({ loc: location === 'foreign' ? 'all' : 'foreign' }),
          },
        ]
      : []),
    {
      key: 'gt1',
      label: '>1',
      title: 'Tylko zawodnicy z więcej niż jednym meczem w kadrze (z uwzględnieniem filtrów; przy Polskie / Zagraniczne — mecze jako gracz takiego klubu). Łączy się z każdym wyborem w „Pokaż”.',
      active: gt1,
      onToggle: () => change({ gt1: !gt1 }),
    },
  ]

  const presentationOptions = view === 'clubs'
    ? [{ key: 'chart' as const, title: CLUBS_CHART_TITLE }]
    : view === 'decades' ? [{ key: 'chart' as const, title: DECADES_CHART_TITLE }] : []

  const viewBar = (
    <KvViewBar<PlayersView>
      ariaLabel="Pokaż — zawodnicy i ich kluby"
      active={view}
      onChange={(next) => {
        if (next === view) return
        setOpenGroups(new Set())
        setOpenRow(null)
        // Nowy widok zaczyna się od tabeli (zasada serwisu).
        change({ view: next, sort: null, dir: 'desc', show: null, as: 'table' })
      }}
      options={VIEW_OPTIONS}
      toggles={toggles}
      presentation={presentationOptions.length > 0 ? (
        <KvPresentationSwitch
          active={presentation}
          options={presentationOptions}
          onChange={(next) => change({ as: next === 'chart' ? 'chart' : 'table' })}
        />
      ) : undefined}
    />
  )

  // Druga belka „Na wykresie” — wykres pokazuje jedną rzecz: jeden zapalony przycisk z jej nazwą (§18).
  const chartBar = !chartOn ? null : view === 'clubs' ? (
    <KvChartNameBar label="Zawodnicy" title="Ilu zawodników grało w kadrze jako gracze jednego klubu, dwóch, trzech… — długość słupka to liczba zawodników" />
  ) : (
    <KvChartNameBar label="Polska czy zagranica" title="Debiutanci z każdej dekady według klubów, z których grali w kadrze: tylko polskie, wyjazd za granicę, powrót z zagranicy, tylko zagraniczne (odsetek debiutantów)" />
  )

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
        {chartBar}
        {renderBody()}
      </>
    ) : null,
  }
}
