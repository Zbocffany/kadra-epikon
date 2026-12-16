'use client'

// Karta Mecze (Kadra V2): ten sam szkielet co Piłkarze (KvCardLayout) — tryb Rozegrane / Najbliższe pod tytułem,
// filtry meczów w lewym panelu, pasek „Pokaż” (Wszystkie / Wg lat / Wg dekad / Wg miesięcy / Wg dni tygodnia /
// Wg rozgrywek; Dogrywki / Po karnych / Walkowery — od 2026-12-15 na zakładce Wyniki)
// i tabela z sortowaniem w nagłówkach. Tabela jak na kartach wzorcowych (sekcja 18 dokumentacji, uspójnienie
// 2026-12-09): belka nagłówkowa `KvHeadGroup` o stałej wysokości, liczba meczów nad kolumną meczu, wiersze lat / dekad
// jak zwykłe wiersze (otwarte — tło belki), telefon bez przewijania w bok (data · mecz skrótami FIFA · wynik · kolumna
// zmienna z „Według”). Wiersz meczu prowadzi do strony meczu — bez rozwinięcia (mecz niczego nie sumuje; decyzja
// użytkownika 2026-12-09). Wg rozgrywek (2026-12-14): druga belka „W tabeli” z podziałem wierszy i koło (forma
// „Wykres”, `CompetitionChart`: koło meczów · słupki Pkt/mecz · bilans) z belką „Na wykresie”. Zakładka Mecze bez Widzów — są we Frekwencji (decyzja użytkownika 2026-12-09). Dane: wspólny katalog meczów (lib/public/matches/catalog.ts), liczone w przeglądarce.
//
// Zakładka Frekwencja (2026-12-09): mecze z liczbą widzów — Wszystkie (na start rekordy na górze) / Wg lat / Wg dekad /
// Dom / wyjazd (grupy: Mecze · Średnio · Rekord · Najmniej · Razem, po rozwinięciu mecze) i pole „Z meczami bez
// kibiców” (domyślnie odznaczone: mecze z 0 widzów poza listą, średnimi, „Najmniej” i ramką). Wg lat (komputer) i Wg
// dekad — forma „Wykres” (słupki średniej, belka „Na wykresie” = filtr miejsca, na start Dom); Dom / wyjazd — forma „Mapa”
// (belka „Na mapie”: Dom — mapa województw, Wyjazd / Neutralny — mapa Europy i świata; średnia widzów, 2026-12-09).
// Tylko w trybie Rozegrane.
//
// Zakładka Wyniki (2026-12-15, propozycja zaakceptowana przez użytkownika): przebieg wyniku z perspektywy Polski — zbiór
// „podsumowanie meczu” (gole po kolei i wynik do przerwy, migracja 093; lib/public/matches/results.ts), wczytywany
// dopiero na tej zakładce. Widoki: Wszystkie (Do przerwy · 1. gol · najwyższe prowadzenie i strata), Do przerwy
// i Pierwszy gol (grupy z bilansem i Pkt/mecz; wykres — słupki 100% Z / R / P), Zmiany wyniku (jeden przycisk, pod nim
// belka podpisana jego nazwą, jak „2+ w meczu” w Piłkarzach; decyzja użytkownika 2026-12-15): Odwrócone (przegrywali,
// a nie przegrali), Roztrwonione (prowadzili, a nie wygrali), Huśtawki (co najmniej dwa zwroty — gole, które zmieniły
// prowadzenie / remis / stratę), Końcówki (gol od 85. minuty, który ustalił wynik); Wg wyniku (wyniki
// końcowe, gole Polski pierwsze; wykres — siatka wyników) oraz przeniesione z zakładki Mecze Dogrywki / Po karnych /
// Walkowery (stare adresy `?view=extra|penalties|walkovers` otwierają Wyniki). Wiersz meczu na tej zakładce rozwija się:
// gol po golu z wynikiem po każdym golu, przerwa, koniec 90 minut przed dogrywką, karne; na dole odnośnik do strony meczu.

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { GoalIcon } from '@/components/icons'
import { PeopleIcon, PitchIcon, ScoreboardIcon } from '@/components/kadra-v2/KadraV2Icons'
import { kvPresentationLabel, KvPresentationSwitch, useKvDesktop, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import type { MapMetric, MapRegion, MapRow } from '@/components/kadra-v2/KvMapRegions'
import type { WorldMapFrame } from '@/components/kadra-v2/KvWorldMap'
import type { AttendanceChartGroup, AttendanceChartTone } from '@/components/matches/AttendanceChart'
import type { MatchesChartGroup, MatchesChartGrouping, MatchesChartShow } from '@/components/matches/MatchesChart'
import type { CompetitionChartShow, CompetitionChartSlice } from '@/components/matches/CompetitionChart'
import type { ResultSplitRow, ScoreCell } from '@/components/matches/ResultsCharts'
import { COMPETITION_KIND_ORDER, COMPETITION_KINDS, competitionKindOf, type CompetitionKind } from '@/components/matches/competitionKinds'
import { KvDivider, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { activeFilterChips, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import { KV_PAGE_SIZE, KvCardLayout, KvModeSwitch, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron, KvExpansionLink, kvGroupRowClass } from '@/components/kadra-v2/KadraV2Expand'
import {
  KV_HEAD_HEIGHT,
  KV_ORDER_DATE,
  KV_RESPONSIVE_GRID,
  KV_TONE_CLASS,
  KvDiffValue,
  formatPointsPerMatch,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvOrderLabels,
  type KvTone,
} from '@/components/kadra-v2/KadraV2Table'
import { infoTooltip, type KvFilterDependence } from '@/components/kadra-v2/KadraV2Tooltip'
import { formatDate, formatInitialsAndSurname, getCompetitionDisplay, getCompetitionLevelTooltip, scheduledCountdownLabel, shouldShowMatchLevel } from '@/lib/matches/display'
import { formatNumber, pluralPl } from '@/lib/public/format'
import { usePublicDatasets } from '@/lib/public/data/client'
import {
  allowedMatches,
  buildMatchFilterOptions,
  cascadeVenueSelection,
  countActiveMatchFilters,
  EMPTY_MATCH_FILTERS,
  readMatchFilters,
  teamNameFor,
  writeMatchFilters,
  type MatchFilterState,
} from '@/lib/public/filters/matchFilters'
import { decodeMatchCatalog, goalsOfSide, otherSide, type PublicMatch, type VenueType } from '@/lib/public/matches/catalog'
import type { StageKey } from '@/lib/public/matches/competition'
import { decadeStartForYear, monthOfDate, MONTH_NAMES, weekdayOfDate, WEEKDAY_NAMES } from '@/lib/public/matches/periods'
import { polandGlobalStats, polandOutcome, polandResultStats } from '@/lib/public/matches/stats'
import { indexPlayerFacts, periodPeople, sharedRanks, topTies, type PeriodCoach, type PeriodPeople, type PeriodPlayer } from '@/lib/public/matches/periodPeople'
import { decodeMatchSummary, formatGoalMinute } from '@/lib/public/matches/summary'
import { firstGoalSide, flowBalance, isSwing, lateGained, LATE_MINUTE, matchFlows, type FirstGoalSide, type FlowGoal, type LateEffect, type MatchFlow, type ResultState } from '@/lib/public/matches/results'
import { displayName, shortDisplayName } from '@/lib/public/people'

// ---------------------------------------------------------------------------
// Stan w URL
// ---------------------------------------------------------------------------

type Mode = 'played' | 'upcoming'
type Tab = 'matches' | 'attendance' | 'results'
// Wyniki: grupy według wyniku do przerwy, pierwszego gola i wyniku końcowego.
type ResultGrouping = 'halftime' | 'firstgoal' | 'scores'
// Grupowanie: lata, dekady, miesiące, dni tygodnia, rozgrywki (Mecze), miejsce meczu (Frekwencja) — Dom / Wyjazd /
// Neutralny, kraj, stadion — albo przebieg wyniku (Wyniki).
type Grouping = 'none' | 'year' | 'decade' | 'month' | 'weekday' | 'competition' | 'venue' | 'country' | 'stadium' | ResultGrouping
// Wyniki: listy meczów według przebiegu — odwrócone, roztrwonione, huśtawki, gol w końcówce (razem: Zmiany wyniku).
type FlowListView = 'comebacks' | 'blown' | 'swings' | 'late'
// Widok: grupowanie (Wszystkie / Wg lat / Wg dekad / Wg miesięcy / Wg dni tygodnia / Wg rozgrywek / Dom / wyjazd /
// Wg krajów / Wg stadionów / Do przerwy / Pierwszy gol / Wg wyniku) albo podzbiór meczów (Dogrywki / Po karnych /
// Walkowery / Odwrócone / Roztrwonione / Huśtawki / Końcówki).
type View = Grouping | 'extra' | 'penalties' | 'walkovers' | FlowListView
// Lista meczów: `flow` — Wyniki → Wszystkie (kolumny przebiegu).
type ListView = 'none' | 'extra' | 'penalties' | 'walkovers' | 'attendance' | 'flow' | FlowListView
const VIEWS: readonly View[] = [
  'none', 'year', 'decade', 'month', 'weekday', 'competition', 'venue', 'country', 'stadium',
  'halftime', 'firstgoal', 'scores', 'extra', 'penalties', 'walkovers', 'comebacks', 'blown', 'swings', 'late',
]
// Widoki zakładki — inny widok z adresu = Wszystkie.
const TAB_VIEWS: Record<Tab, readonly View[]> = {
  matches: ['none', 'year', 'decade', 'month', 'weekday', 'competition'],
  attendance: ['none', 'year', 'decade', 'venue', 'country', 'stadium'],
  results: ['none', 'halftime', 'firstgoal', 'comebacks', 'blown', 'swings', 'late', 'scores', 'extra', 'penalties', 'walkovers'],
}
// Widoki przeniesione 2026-12-15 z zakładki Mecze do Wyników — stare adresy (`?view=extra` bez `tab`) otwierają Wyniki.
const MOVED_TO_RESULTS: readonly View[] = ['extra', 'penalties', 'walkovers']
const RESULT_GROUPINGS: readonly Grouping[] = ['halftime', 'firstgoal', 'scores']
const FLOW_LIST_VIEWS: readonly View[] = ['comebacks', 'blown', 'swings', 'late']
// Zmiany wyniku (decyzja użytkownika 2026-12-15): w pasku „Pokaż” jeden przycisk (klucz pierwszego widoku), pod nim
// belka z czterema widokami, podpisana jego nazwą. Adresy bez zmian (`view=comebacks|blown|swings|late`).
const CHANGE_VIEWS: readonly View[] = ['comebacks', 'blown', 'swings', 'late']
const CHANGE_VIEW_LABEL = 'Zmiany wyniku'
function isChangeView(value: View): boolean {
  return CHANGE_VIEWS.includes(value)
}
function isResultGrouping(value: string): value is ResultGrouping {
  return (RESULT_GROUPINGS as readonly string[]).includes(value)
}
function isFlowListView(value: string): value is FlowListView {
  return (FLOW_LIST_VIEWS as readonly string[]).includes(value)
}
// Widoki z wykresem na zakładce Wyniki: słupki 100% (Do przerwy, Pierwszy gol) i siatka wyników (Wg wyniku).
const RESULT_CHART_VIEWS: readonly View[] = ['halftime', 'firstgoal', 'scores']
// Grupy z nazwą (kraj, stadion): pole „>1” w pasku „Pokaż”, sortowanie po nazwie A–Z.
const NAMED_GROUPINGS: readonly Grouping[] = ['country', 'stadium']
// Wg miesięcy / Wg dni tygodnia (decyzje użytkownika 2026-12-13): mecze ze wszystkich lat razem — 12 miesięcy / 7 dni
// w stałej kolejności (od stycznia / od poniedziałku). Kolumny, rozwinięcie i wykres jak Wg lat (bez belki „W tabeli”).
// Dzień tygodnia z daty meczu (data z bazy, bez przeliczania stref). Godziny — świadomie pominięte.
type CycleGrouping = 'month' | 'weekday'
function isCycleGrouping(value: string): value is CycleGrouping {
  return value === 'month' || value === 'weekday'
}
// Wiersze meczów: data, bramki, widzowie, przebieg (Wyniki). Wiersze grup: dodatkowo liczba meczów i Z / R / P, we
// Frekwencji — średnia, najwięcej, najmniej i suma widzów, w Wyniki → Wg wyniku — ostatni mecz z tym wynikiem.
// Przebieg: do przerwy (różnica bramek Polski), minuta pierwszego gola, najwyższe prowadzenie, największa strata,
// minuta gola w końcówce, zwroty (Huśtawki).
type FlowSortKey = 'ht' | 'first' | 'lead' | 'deficit' | 'lateMin' | 'turns'
type RowSortKey = 'date' | 'scored' | 'conceded' | 'diff' | 'attendance' | FlowSortKey
type AttendanceSortKey = 'attAvg' | 'attMax' | 'attMin' | 'attSum'
type GroupOnlySortKey = 'matches' | 'wins' | 'draws' | 'losses' | 'ppm' | 'last' | AttendanceSortKey
// Wg lat / Wg dekad → belka „W tabeli” (Strzelcy, Występy, Bramkarze, Trenerzy): liczby ludzi roku / dekady.
type PeopleSortKey = 'pGoals' | 'pGoalsPct' | 'pScorers' | 'pApps' | 'pAppsPct' | 'pPlayers' | 'pKeeper' | 'pKeeperPct' | 'pCoaches'
type SortKey = RowSortKey | GroupOnlySortKey | PeopleSortKey
type SortDir = 'asc' | 'desc'
// Trzy liczby ramki karty.
type CardStats = Parameters<typeof KvCardLayout>[0]['stats']

type UiState = MatchFilterState & {
  mode: Mode
  tab: Tab
  q: string
  view: View
  sort: SortKey | null
  dir: SortDir
  // Telefon: statystyka w kolumnie zmiennej przy sortowaniu po kolumnie stałej (data / rok, Mecze).
  show: SortKey | null
  // Frekwencja: pole „Z meczami bez kibiców” (mecze z 0 widzów).
  empty: boolean
  // Frekwencja → Wg krajów / Wg stadionów: pole „>1” — tylko kraje / stadiony z więcej niż jednym meczem.
  gt1: boolean
  // Forma prezentacji — Wykres (Mecze i Frekwencja → Wg lat / Wg dekad), Mapa (Mecze → Wszystkie, Frekwencja → Dom / wyjazd).
  as: 'table' | 'chart' | 'map'
  // Wykres Meczów: co pokazać (pasek „Na wykresie”) — Bilans (na start), Pkt/mecz, Rozgrywki.
  cshow: MatchesChartShow
  // Tabela Meczów → Wg lat / Wg dekad: co w wierszach (pasek „W tabeli”) — Bilans (na start), Strzelcy, Występy,
  // Bramkarze, Trenerzy.
  gshow: GroupShow
  // Tabela Meczów → Wg rozgrywek: podział wierszy (pasek „W tabeli”) — MŚ i ME razem (na start), MŚ i ME osobno,
  // O stawkę / towarzyskie, Fazy turniejów.
  csplit: CompetitionSplit
  // Wykres Meczów → Wg rozgrywek: co pokazać (pasek „Na wykresie”) — Mecze (koło, na start), Pkt/mecz, Bilans (słupki).
  pshow: CompetitionChartShow
  // Mapa świata: ujęcie — Europa (na start) albo Świat.
  mregion: WorldMapFrame
  // Mapa Frekwencji: które mecze (pasek „Na mapie”) — Dom (województwa, na start), Wyjazd, Neutralny, Wszystkie (kraje).
  mvenue: MapVenue
  // Mapa Meczów: które kraje (pasek „Na mapie”) — Rywale (na start) albo Miejsca meczów.
  mshow: MatchMapShow
}

// Mapa frekwencji (Dom / wyjazd → Mapa; decyzje użytkownika 2026-12-09): pasek „Na mapie” wybiera, które mecze są na
// mapie — NIE zmienia filtra miejsca (wcześniej był jego skrótem; przełączanie się nawzajem paska i panelu było mylące).
// W tym widoku przyciski Dom / Wyjazd / Neutralny w panelu są nieaktywne — widok sam dzieli mecze według miejsca, więc
// mapa „Dom” to wiersz „Dom” tabeli rozpisany na województwa. „Wszystkie” — kraje ze wszystkimi meczami, Polska jako
// jeden z nich (średnia z meczów u siebie na tle wyjazdów).
type MapVenue = 'home' | 'away' | 'neutral' | 'all'
const MAP_VENUE_KEYS: readonly MapVenue[] = ['home', 'away', 'neutral', 'all']

// Mapa świata w Meczach → Wszystkie. Pasek „Na mapie” wybiera, które kraje (decyzja użytkownika 2026-12-14, po uwagach
// testerów: „jest mapa, gdzie grała Polska, a nie ma, z kim grała”):
// - Rywale (na start) — kraj rywala jak w karcie Kraje: dawne państwa u następcy (ZSRR → Rosja, w dopisku „W tym mecze
//   z: ZSRR”); kraj bez następcy i bez kształtu na dzisiejszej mapie (NRD) — kafelek pod listą. Bilans i Pkt/mecz
//   w szczegółach kraju — tu to naprawdę bilans z tym krajem.
// - Miejsca meczów (decyzje 2026-12-10) — dzisiejszy kraj miasta meczu, jak Frekwencja i Wg krajów; Polska = mecze
//   u siebie. Bez bilansu: „Niemcy · Pkt/mecz” czytałoby się jak bilans z Niemcami, a to mecze rozegrane w Niemczech.
// Obie z miarą Mecze (bez walkowerów, jak grupy tabeli). Do 2026-12-14 była też miara „Pierwszy mecz” (rok pierwszego
// meczu w kraju, kolory epok) — testerzy uznali ją za nieintuicyjną; animacja „kolejni rywale Polski” zapisana w TODO
// przy Krajach. Filtry działają jak w tabeli (Wyjazd w panelu zdejmuje Polskę z mapy miejsc). Dawne `mshow=matches`
// / `first` w adresie — Rywale.
type MatchMapShow = 'rivals' | 'venues'
const MATCH_MAP_SHOW_KEYS: readonly MatchMapShow[] = ['rivals', 'venues']

// Wykres w Meczach → Wg lat / Wg dekad (decyzje użytkownika 2026-12-10): pasek „Na wykresie” — Bilans (słupki Z / R / P,
// na start), Zwycięstwa / porażki (2026-12-15: zwycięstwa w górę, porażki w dół, remisy na środku osi), Pkt/mecz (linia),
// Rozgrywki (słupki: turnieje, eliminacje, Liga Narodów, inne, towarzyskie). Bez bramek —
// to temat zakładki Gole. Wykres nie zmienia filtrów (inaczej niż Frekwencja, gdzie pasek jest skrótem filtra miejsca).
const MATCHES_CHART_SHOW_KEYS: readonly MatchesChartShow[] = ['balance', 'updown', 'ppm', 'competitions']

// Tabela w Meczach → Wg lat / Wg dekad (decyzje użytkownika 2026-12-10): pasek „W tabeli” — Bilans (dotychczasowe
// kolumny, na start), Strzelcy (najlepszy strzelec okresu: gole i % goli Polski; liczba strzelców bez samobójczych),
// Występy (najwięcej występów i % meczów — remis: więcej minut, potem alfabetycznie; liczba zawodników), Bramkarze
// (najwięcej meczów w bramce i % meczów — dopisane 2026-12-13), Trenerzy (wszyscy trenerzy okresu z liczbą meczów, chronologicznie). Z prawej zawsze
// Mecze okresu. Sortowanie — rok / dekada i nowe liczby (bez Meczów). Rozwinięcie wiersza — wiersze tego widoku
// (wszyscy strzelcy z % goli, zawodnicy, bramkarze, trenerzy z bilansem) zamiast meczów. Zawodnicy — zbiór
// `players-poland`, wczytywany dopiero przy tych widokach; trenerzy — z katalogu meczów.
type GroupShow = 'balance' | 'scorers' | 'apps' | 'keepers' | 'coaches'
type PeopleShow = Exclude<GroupShow, 'balance'>
const GROUP_SHOW_KEYS: readonly GroupShow[] = ['balance', 'scorers', 'apps', 'keepers', 'coaches']
const PLAYER_DATASETS = ['match-catalog', 'players-poland'] as const

// Mecze → Wg rozgrywek (decyzje użytkownika 2026-12-14): pasek „W tabeli” dzieli wiersze — „MŚ i ME razem” (na start:
// turnieje finałowe, eliminacje, baraże MŚ / ME / Ligi Narodów, Liga Narodów, inne, towarzyskie — np. porównanie
// turniejów z eliminacjami; kategorie wspólne z kołem i wykresem lat), „MŚ i ME osobno” (MŚ i ME w fazach turniej /
// eliminacje / baraże, Liga Narodów osobno z barażami, inne rozgrywki z nazwą), „O stawkę / towarzyskie” (dwa wiersze),
// „Fazy turniejów” (tylko turnieje finałowe MŚ i ME — faza grupowa, 1/8 finału, ćwierćfinał…). Nazwy przycisków mówią,
// co pokażą (uwaga użytkownika — „Rodzaje” nic nie mówiło). Kolumny, rozwinięcie i ramka — jak wcześniej. Wykres —
// zawsze podział „MŚ i ME razem”, własny pasek „Na wykresie” w miejscu paska tabeli (jak Wg lat / dekad): Mecze (koło
// z pierścieniem Z / R / P) · Pkt/mecz (słupki 0–3, przerywana średnia) · Bilans (słupki Z / R / P w %); `CompetitionChart`.
// Przełączniki Zwycięstwa / Gole (koło) usunięte tego samego dnia (uwaga użytkownika).
type CompetitionSplit = 'joint' | 'separate' | 'stake' | 'phases'
const COMPETITION_SPLIT_KEYS: readonly CompetitionSplit[] = ['joint', 'separate', 'stake', 'phases']
const COMPETITION_CHART_SHOW_KEYS: readonly CompetitionChartShow[] = ['matches', 'ppm', 'balance']

const FLOW_SORT_KEYS: readonly FlowSortKey[] = ['ht', 'first', 'lead', 'deficit', 'lateMin', 'turns']
const ROW_SORT_KEYS: readonly RowSortKey[] = ['date', 'scored', 'conceded', 'diff', 'attendance', ...FLOW_SORT_KEYS]
const ATTENDANCE_SORT_KEYS: readonly AttendanceSortKey[] = ['attAvg', 'attMax', 'attMin', 'attSum']
// Zakładka Mecze: bez Widzów — są na zakładce Frekwencja (decyzja użytkownika 2026-12-09: jedna zakładka, jeden temat).
const MATCH_ROW_SORT_KEYS: readonly SortKey[] = ['date', 'scored', 'conceded', 'diff']
// Grupy (lata, dekady, rozgrywki): w kolejności kolumn — tak też w „Według” na telefonie.
const MATCH_GROUP_SORT_KEYS: readonly SortKey[] = ['date', 'matches', 'wins', 'draws', 'losses', 'scored', 'conceded', 'diff', 'ppm']
const PEOPLE_SORT_KEY_LIST: readonly PeopleSortKey[] = ['pGoals', 'pGoalsPct', 'pScorers', 'pApps', 'pAppsPct', 'pPlayers', 'pKeeper', 'pKeeperPct', 'pCoaches']
const SORT_KEYS: readonly SortKey[] = [...MATCH_GROUP_SORT_KEYS, ...ATTENDANCE_SORT_KEYS, ...PEOPLE_SORT_KEY_LIST, ...FLOW_SORT_KEYS, 'last']
const CATALOG = ['match-catalog'] as const
// Wyniki: podsumowania meczów razem z katalogiem tej samej wersji (numery meczów zgodne).
const SUMMARY_DATASETS = ['match-catalog', 'match-summary'] as const
const NO_FLOWS: ReadonlyMap<number, MatchFlow> = new Map()

function isFlowSortKey(key: SortKey): key is FlowSortKey {
  return (FLOW_SORT_KEYS as readonly string[]).includes(key)
}

function isAttendanceSortKey(key: SortKey): key is AttendanceSortKey {
  return (ATTENDANCE_SORT_KEYS as readonly string[]).includes(key)
}

function isRowSortKey(key: SortKey): key is RowSortKey {
  return (ROW_SORT_KEYS as readonly string[]).includes(key)
}

function asSortKey(value: string | null): SortKey | null {
  return value && (SORT_KEYS as readonly string[]).includes(value) ? (value as SortKey) : null
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  // Stare adresy karty: ?period=upcoming albo ?period=2011 (dekada 2011–2020).
  const legacyPeriod = params.get('period')
  const filters = readMatchFilters(params)
  if (legacyPeriod && /^\d{4}$/.test(legacyPeriod) && !filters.from && !filters.to) {
    filters.from = legacyPeriod
    filters.to = String(Number(legacyPeriod) + 9)
  }
  // `group` — wcześniejsza nazwa parametru (tylko lata / dekady).
  const rawView = params.get('view') ?? params.get('group')
  const view: View = rawView && (VIEWS as readonly string[]).includes(rawView) ? (rawView as View) : 'none'
  const rawTab = params.get('tab')
  return {
    ...filters,
    mode: params.get('mode') === 'upcoming' || legacyPeriod === 'upcoming' ? 'upcoming' : 'played',
    // Dogrywki / Po karnych / Walkowery ze starego adresu zakładki Mecze — zakładka Wyniki.
    tab: rawTab === 'attendance' ? 'attendance' : rawTab === 'results' || MOVED_TO_RESULTS.includes(view) ? 'results' : 'matches',
    q: params.get('q') ?? '',
    view,
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    empty: params.get('empty') === '1',
    gt1: params.get('gt1') === '1',
    as: params.get('as') === 'chart' ? 'chart' : params.get('as') === 'map' ? 'map' : 'table',
    mregion: params.get('mregion') === 'world' ? 'world' : 'europe',
    mvenue: MAP_VENUE_KEYS.find((key) => key === params.get('mvenue')) ?? 'home',
    mshow: MATCH_MAP_SHOW_KEYS.find((key) => key === params.get('mshow')) ?? 'rivals',
    cshow: MATCHES_CHART_SHOW_KEYS.find((key) => key === params.get('cshow')) ?? 'balance',
    gshow: GROUP_SHOW_KEYS.find((key) => key === params.get('gshow')) ?? 'balance',
    csplit: COMPETITION_SPLIT_KEYS.find((key) => key === params.get('csplit')) ?? 'joint',
    pshow: COMPETITION_CHART_SHOW_KEYS.find((key) => key === params.get('pshow')) ?? 'matches',
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.mode === 'upcoming') params.set('mode', 'upcoming')
  if (state.tab !== 'matches') params.set('tab', state.tab)
  if (state.q.trim()) params.set('q', state.q.trim())
  writeMatchFilters(params, state)
  if (state.view !== 'none') params.set('view', state.view)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  if (state.show) params.set('show', state.show)
  if (state.empty) params.set('empty', '1')
  if (state.gt1 && (NAMED_GROUPINGS as readonly string[]).includes(state.view)) params.set('gt1', '1')
  if (state.as !== 'table') params.set('as', state.as)
  if (state.as === 'map' && state.tab === 'attendance' && state.mvenue !== 'home') params.set('mvenue', state.mvenue)
  if (state.as === 'map' && state.tab === 'matches' && state.mshow !== 'rivals') params.set('mshow', state.mshow)
  if (state.as === 'map' && state.mregion !== 'europe') params.set('mregion', state.mregion)
  const competitionView = state.tab === 'matches' && state.view === 'competition'
  if (state.as === 'chart' && state.tab === 'matches' && !competitionView && state.cshow !== 'balance') params.set('cshow', state.cshow)
  if (state.tab === 'matches' && (state.view === 'year' || state.view === 'decade') && state.gshow !== 'balance') params.set('gshow', state.gshow)
  if (competitionView && state.csplit !== 'joint') params.set('csplit', state.csplit)
  if (state.as === 'chart' && competitionView && state.pshow !== 'matches') params.set('pshow', state.pshow)
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Wiersze i grupy
// ---------------------------------------------------------------------------

type MatchEntry = {
  match: PublicMatch
  // Kolejny numer meczu reprezentacji (od pierwszego rozegranego); null = mecz nierozegrany (zaplanowany, walkower).
  number: number | null
  // Bramki Polski / rywala (null = brak wyniku albo walkower — poza sortowaniem i sumami).
  scored: number | null
  conceded: number | null
  diff: number | null
  attendance: number | null
  // Przebieg wyniku (Wyniki; zbiór „podsumowanie meczu”) — null poza zakładką, przed wczytaniem i dla walkowerów.
  flow: MatchFlow | null
}

function dateValue(match: PublicMatch): number {
  return Number(`${match.date.replace(/-/g, '')}${(match.time ?? '00:00').slice(0, 5).replace(':', '')}`)
}

// Numer meczu: chronologicznie wśród faktycznie rozegranych meczów publicznych (data, godzina, id).
// Walkower zostaje na liście, ale bez numeru (oznaczenie „W”) — numer ostatniego meczu = liczba meczów w ramce.
function buildMatchNumbers(matches: readonly PublicMatch[]): Map<number, number> {
  const played = matches
    .filter((match) => match.status === 'FINISHED' && match.resultType !== 'WALKOVER')
    .sort((a, b) => dateValue(a) - dateValue(b) || a.id.localeCompare(b.id))
  return new Map(played.map((match, index) => [match.idx, index + 1]))
}

function entryOf(match: PublicMatch, numbers: Map<number, number>, flows: ReadonlyMap<number, MatchFlow>): MatchEntry {
  const hasScore = Boolean(match.finalScore) && match.resultType !== 'WALKOVER' && match.polandSide !== 0
  const scored = hasScore ? goalsOfSide(match, match.polandSide) : null
  const conceded = hasScore ? goalsOfSide(match, otherSide(match.polandSide)) : null
  return {
    match,
    number: numbers.get(match.idx) ?? null,
    scored,
    conceded,
    diff: scored !== null && conceded !== null ? scored - conceded : null,
    attendance: match.attendance,
    flow: flows.get(match.idx) ?? null,
  }
}

// Minuta do sortowania (doliczony czas po minucie: 90+3 po 90).
function minuteValue(goal: { minute: number | null; extra: number } | null | undefined): number | null {
  return goal && goal.minute !== null ? goal.minute * 100 + goal.extra : null
}

function flowValue(flow: MatchFlow | null, key: FlowSortKey): number | null {
  if (!flow) return null
  switch (key) {
    case 'ht': return flow.htFor !== null && flow.htAgainst !== null ? flow.htFor - flow.htAgainst : null
    case 'first': return minuteValue(flow.firstGoal)
    case 'lead': return flow.maxLead
    case 'deficit': return flow.maxDeficit
    case 'lateMin': return minuteValue(flow.late?.goal)
    case 'turns': return flow.turns
  }
}

function entryValue(entry: MatchEntry, key: RowSortKey): number | null {
  if (key === 'date') return dateValue(entry.match)
  if (isFlowSortKey(key)) return flowValue(entry.flow, key)
  return entry[key]
}

// Wyniki → Zmiany wyniku (uwagi użytkownika 2026-12-15): przy tej samej wartości kolumny decyduje drugi klucz, dopiero
// potem data. Odwrócone (`best`) — wyżej zwycięstwa, im wyższe, tym wyżej, potem remisy; Roztrwonione (`worst`) — wyżej
// porażki, im wyższe, tym wyżej, potem remisy; Huśtawki (`goals`) — wyżej mecze z większą liczbą goli. Odwrócony
// kierunek odwraca i to.
type Tiebreak = 'best' | 'worst' | 'goals' | null

function tiebreakFor(listView: ListView, key: RowSortKey): Tiebreak {
  if (listView === 'comebacks' && key === 'deficit') return 'best'
  if (listView === 'blown' && key === 'lead') return 'worst'
  if (listView === 'swings' && key === 'turns') return 'goals'
  return null
}

function tiebreakValue(entry: MatchEntry, tiebreak: Exclude<Tiebreak, null>): number {
  if (tiebreak === 'goals') return (entry.scored ?? 0) + (entry.conceded ?? 0)
  return tiebreak === 'best' ? entry.diff ?? 0 : -(entry.diff ?? 0)
}

// Puste wartości zawsze na końcu; remis rozstrzyga drugi klucz (`Tiebreak`), potem data (najnowsze wyżej).
function compareEntries(key: RowSortKey, dir: SortDir, tiebreak: Tiebreak = null) {
  const factor = dir === 'asc' ? 1 : -1
  return (a: MatchEntry, b: MatchEntry): number => {
    const va = entryValue(a, key)
    const vb = entryValue(b, key)
    if (va === null && vb === null) return dateValue(b.match) - dateValue(a.match)
    if (va === null) return 1
    if (vb === null) return -1
    return factor * (va - vb)
      || (tiebreak ? factor * (tiebreakValue(a, tiebreak) - tiebreakValue(b, tiebreak)) : 0)
      || dateValue(b.match) - dateValue(a.match)
  }
}

// Mecz z liczbą widzów (Frekwencja): rozegrany (nie walkower), z podaną liczbą widzów; mecze bez kibiców (0 widzów,
// lata 2020–2021) tylko z polem „Z meczami bez kibiców”.
function hasAttendance(match: PublicMatch, withEmpty: boolean): boolean {
  return match.resultType !== 'WALKOVER' && match.attendance !== null && (withEmpty || match.attendance > 0)
}

// Grupy widoku Dom / wyjazd — kolejność i nazwy jak przyciski filtra „Miejsce rozegrania meczu”.
const VENUE_ORDER: Record<string, number> = { HOME: 1, AWAY: 2, NEUTRAL: 3 }
const VENUE_LABELS: Record<number, string> = { 1: 'Dom', 2: 'Wyjazd', 3: 'Neutralny', 4: 'Bez danych' }

type MatchGroup = {
  key: string
  // Identyfikator wiersza w grupowaniu (rok, numer miesiąca, rodzaj rozgrywek…) — `key` to `${grouping}-${id}`.
  id: string
  label: string
  // Dymek nazwy (Wg rozgrywek: pełna nazwa i lata meczów grupy; kraj, stadion — miejsce i lata).
  title?: string
  // Wg krajów / Wg stadionów: flaga dzisiejszego kraju; stadion — miasto pod nazwą.
  flag?: { fifa: string; name: string } | null
  sub?: string
  // Rok, pierwszy rok dekady, numer miejsca (VENUE_ORDER) albo — Wg rozgrywek — miejsce w stałej kolejności ze znakiem
  // minus (sortowanie ▼ = od MŚ). Sortowanie i remisy.
  start: number
  entries: MatchEntry[]
  // Mecze w wierszu grupy — bez walkowerów (walkower zostaje na liście grupy, ale nie liczy się do statystyk).
  matches: number
  wins: number
  draws: number
  losses: number
  scored: number
  conceded: number
  // Punkty Polski na mecz (3 za zwycięstwo, 1 za remis; karne = remis); null = brak meczu z wynikiem.
  ppm: number | null
  // Widzowie: mecze z liczbą widzów, bez meczów bez kibiców (chyba że zaznaczone pole we Frekwencji) — średnia za rok
  // 2020 nie spada przez mecze przy pustych trybunach, a „Najmniej” nie wskazuje zawsze zera.
  attAvg: number | null
  attSum: number | null
  attMax: MatchEntry | null
  attMin: MatchEntry | null
  // Najnowszy mecz grupy (Wyniki → Wg wyniku: „Ostatni raz”).
  last: MatchEntry | null
}

// Wg rozgrywek → „MŚ i ME osobno” (dawny jedyny układ, decyzja użytkownika 2026-12-09): MŚ i ME w fazach nazwanych jak
// w filtrze „Etap” (turniej / eliminacje / baraże), Liga Narodów (od 2026-12-14 baraże Ligi osobnym wierszem, gdy są)
// i Towarzyskie, inne rozgrywki (dojdą ze starszymi meczami) — wiersz z nazwą, wszystkie fazy razem, przed towarzyskimi
// (jak w „MŚ i ME razem”), alfabetycznie. Bez podziału na edycje (turnieje — osobno).
const STAGE_NAMES: Record<StageKey, { short: string; full: string; order: number }> = {
  TOURNAMENT: { short: 'turniej', full: 'turniej finałowy', order: 0 },
  QUALIFIERS: { short: 'eliminacje', full: 'eliminacje', order: 1 },
  PLAYOFFS: { short: 'baraże', full: 'baraże', order: 2 },
}

// Wiersz grupy: identyfikator (klucz otwarcia), nazwa, pełna nazwa (dymek) i kolejność.
type GroupSlot = { id: string; label: string; fullName?: string; order: number; flag?: { fifa: string; name: string } | null; sub?: string }

// Wg krajów (decyzja użytkownika 2026-12-09): dzisiejszy kraj miasta meczu — jak mapa (Lipsk 1974 — Niemcy; dawne
// państwo w dymku nazwy). Wg stadionów: stadion, pod nazwą miasto (nazwy powtarzają się — „Stadion Miejski”).
function countryKeyOf(match: PublicMatch): string {
  return match.venueTodayCountryFifa ?? `name-${match.venueTodayCountryName ?? '—'}`
}

function stadiumKeyOf(match: PublicMatch): string {
  return match.venueStadiumId ?? `city-${match.venueCityId ?? '—'}`
}

function namedSlot(match: PublicMatch, grouping: 'country' | 'stadium'): GroupSlot {
  const fifa = match.venueTodayCountryFifa
  const countryName = match.venueTodayCountryName ?? 'Bez kraju'
  const flag = fifa ? { fifa, name: countryName } : null
  if (grouping === 'country') return { id: countryKeyOf(match), label: countryName, order: 0, flag }
  const city = match.venueCityName ?? 'bez miasta'
  return {
    id: stadiumKeyOf(match),
    label: match.venueStadiumName ?? `Bez stadionu (${city})`,
    fullName: [match.venueStadiumName, city, countryName].filter(Boolean).join(', '),
    order: 0,
    flag,
    sub: city,
  }
}

function separateSlot(match: PublicMatch): GroupSlot {
  const key = match.competitionKey
  if (key === 'WORLD_CUP' || key === 'EURO') {
    const stage = STAGE_NAMES[match.stageKey]
    return {
      id: `${key}-${match.stageKey}`,
      label: `${key === 'WORLD_CUP' ? 'MŚ' : 'ME'} — ${stage.short}`,
      fullName: `${match.competitionName} — ${stage.full}`,
      order: (key === 'WORLD_CUP' ? 0 : 3) + stage.order,
    }
  }
  if (key === 'NATIONS_LEAGUE') {
    return match.stageKey === 'PLAYOFFS'
      ? { id: `${key}-PLAYOFFS`, label: 'Liga Narodów — baraże', fullName: 'Liga Narodów UEFA — baraże', order: 7 }
      : { id: key, label: 'Liga Narodów', fullName: 'Liga Narodów UEFA (bez baraży)', order: 6 }
  }
  if (key === 'FRIENDLY') return { id: key, label: 'Towarzyskie', fullName: 'Mecze towarzyskie', order: 9 }
  const name = match.competitionName || 'Inne rozgrywki'
  return { id: `other-${name}`, label: name, fullName: `${name} — wszystkie fazy`, order: 8 }
}

// Fazy turniejów finałowych MŚ i ME (nazwy z bazy) — od fazy grupowej do finału; nieznana nazwa — za nimi, alfabetycznie.
const TOURNAMENT_PHASE_ORDER: readonly string[] = ['Faza grupowa', '2. faza grupowa', '1/16 finału', '1/8 finału', 'Ćwierćfinał', 'Półfinał', 'Mecz o 3. miejsce', 'Finał']

function isFinalTournament(match: PublicMatch): boolean {
  return (match.competitionKey === 'WORLD_CUP' || match.competitionKey === 'EURO') && match.stageKey === 'TOURNAMENT'
}

// Wiersz Wg rozgrywek w wybranym podziale; null — mecz poza podziałem („Fazy turniejów”: mecze spoza turniejów finałowych).
function competitionSlot(match: PublicMatch, split: CompetitionSplit): GroupSlot | null {
  if (split === 'separate') return separateSlot(match)
  if (split === 'stake') {
    return match.competitionKey === 'FRIENDLY'
      ? { id: 'friendly', label: 'Towarzyskie', fullName: 'Mecze towarzyskie', order: 1 }
      : { id: 'stake', label: 'O stawkę', fullName: 'Mecze o stawkę — wszystkie poza towarzyskimi (MŚ, ME, Liga Narodów, inne rozgrywki)', order: 0 }
  }
  if (split === 'phases') {
    if (!isFinalTournament(match)) return null
    const name = match.levelName ?? 'Bez fazy'
    const index = TOURNAMENT_PHASE_ORDER.indexOf(name)
    return { id: `phase-${name}`, label: name, fullName: `Turnieje finałowe MŚ i ME — ${name.toLowerCase()}`, order: index >= 0 ? index : TOURNAMENT_PHASE_ORDER.length }
  }
  const kind = competitionKindOf(match)
  return { id: kind, label: COMPETITION_KINDS[kind].label, fullName: COMPETITION_KINDS[kind].full, order: COMPETITION_KIND_ORDER.indexOf(kind) }
}

// Miesiąc / dzień tygodnia: numer w roku / tygodniu (1 = styczeń / poniedziałek) — kolejność i klucz wiersza.
function cycleSlot(match: PublicMatch, grouping: CycleGrouping): GroupSlot {
  const number = grouping === 'month' ? monthOfDate(match.date) : weekdayOfDate(match.date)
  const names = (grouping === 'month' ? MONTH_NAMES : WEEKDAY_NAMES)[number]
  return { id: String(number), label: names.name, fullName: `Mecze ${names.inPhrase}`, order: number }
}

// Wyniki → Do przerwy / Pierwszy gol: trzy stałe wiersze (kolejność ▼ jak tu, ▲ odwrotnie).
const HALFTIME_SLOTS: Record<ResultState, GroupSlot> = {
  lead: { id: 'lead', label: 'Prowadzenie', fullName: 'Polska prowadziła do przerwy', order: 0 },
  draw: { id: 'draw', label: 'Remis', fullName: 'Remis do przerwy', order: 1 },
  trail: { id: 'trail', label: 'Strata', fullName: 'Polska przegrywała do przerwy', order: 2 },
}
const FIRST_GOAL_SLOTS: Record<FirstGoalSide, GroupSlot> = {
  poland: { id: 'poland', label: 'Polska', fullName: 'Pierwszego gola strzeliła Polska (także samobójczy rywala)', order: 0 },
  rival: { id: 'rival', label: 'Rywal', fullName: 'Pierwszego gola strzelił rywal', order: 1 },
  none: { id: 'none', label: 'Bez goli', fullName: 'Mecze bez goli (0:0)', order: 2 },
}

// Wiersz Wyników; null — mecz poza widokiem (bez przebiegu albo bez wyniku). Wg wyniku: gole Polski pierwsze, kolejność
// ▼ od najwyższego zwycięstwa (różnica bramek, potem więcej goli Polski).
function resultSlot(entry: MatchEntry, grouping: ResultGrouping): GroupSlot | null {
  if (grouping === 'scores') {
    if (entry.scored === null || entry.conceded === null) return null
    const label = `${entry.scored}:${entry.conceded}`
    return { id: `${entry.scored}-${entry.conceded}`, label, fullName: `Wynik ${label} (gole Polski pierwsze)`, order: -((entry.scored - entry.conceded) * 100 + entry.scored) }
  }
  const { flow } = entry
  if (!flow) return null
  if (grouping === 'halftime') return flow.htState ? HALFTIME_SLOTS[flow.htState] : null
  const side = firstGoalSide(flow)
  return side ? FIRST_GOAL_SLOTS[side] : null
}

function groupSlot(entry: MatchEntry, grouping: Exclude<Grouping, 'none'>, split: CompetitionSplit = 'joint'): GroupSlot | null {
  if (isResultGrouping(grouping)) return resultSlot(entry, grouping)
  if (grouping === 'competition') return competitionSlot(entry.match, split)
  if (isCycleGrouping(grouping)) return cycleSlot(entry.match, grouping)
  if (grouping === 'country' || grouping === 'stadium') return namedSlot(entry.match, grouping)
  const start = grouping === 'decade'
    ? decadeStartForYear(entry.match.year)
    : grouping === 'venue' ? VENUE_ORDER[entry.match.polandVenue ?? ''] ?? 4 : entry.match.year
  const label = grouping === 'decade' ? `${start}–${start + 9}` : grouping === 'venue' ? VENUE_LABELS[start] : String(start)
  return { id: String(start), label, order: start }
}

// Lata meczów grupy („2002–2022”, jeden rok — „2024”).
function yearsLabel(list: readonly MatchEntry[]): string {
  let min = Infinity
  let max = -Infinity
  for (const entry of list) {
    min = Math.min(min, entry.match.year)
    max = Math.max(max, entry.match.year)
  }
  return min === max ? String(min) : `${min}–${max}`
}

function buildGroups(entries: MatchEntry[], grouping: Exclude<Grouping, 'none'>, withEmpty: boolean, split: CompetitionSplit): MatchGroup[] {
  const byId = new Map<string, { slot: GroupSlot; list: MatchEntry[] }>()
  for (const entry of entries) {
    const slot = groupSlot(entry, grouping, split)
    if (!slot) continue
    const bucket = byId.get(slot.id)
    if (bucket) bucket.list.push(entry)
    else byId.set(slot.id, { slot, list: [entry] })
  }
  const buckets = [...byId.values()]
  // Wg rozgrywek: stała kolejność (inne rozgrywki alfabetycznie), kraje i stadiony — alfabetycznie; zapisane jako ujemne
  // miejsce (sortowanie ▼ = od MŚ / od A).
  const rank = new Map<string, number>()
  if (grouping === 'competition' || grouping === 'country' || grouping === 'stadium' || isResultGrouping(grouping)) {
    buckets
      .map((bucket) => bucket.slot)
      .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, 'pl'))
      .forEach((slot, index) => rank.set(slot.id, -(index + 1)))
  }
  return buckets.map(({ slot, list }) => {
    const start = rank.get(slot.id) ?? slot.order
    const stats = polandResultStats(list.map((entry) => entry.match))
    const decided = stats.wins + stats.draws + stats.losses
    const counted = list.filter((entry) => hasAttendance(entry.match, withEmpty))
    const attSum = counted.reduce((sum, entry) => sum + (entry.attendance ?? 0), 0)
    let attMax: MatchEntry | null = null
    let attMin: MatchEntry | null = null
    let last: MatchEntry | null = null
    for (const entry of list) {
      if (!last || dateValue(entry.match) > dateValue(last.match)) last = entry
    }
    for (const entry of counted) {
      if (!attMax || (entry.attendance ?? 0) > (attMax.attendance ?? 0)) attMax = entry
      if (!attMin || (entry.attendance ?? 0) < (attMin.attendance ?? 0)) attMin = entry
    }
    // Kraj: dawne państwa, w których grała Polska na terenie dzisiejszego kraju (NRD, ZSRR) — w dymku nazwy.
    const historical = grouping === 'country'
      ? [...new Set(list.map((entry) => entry.match.venueCountryName).filter((name): name is string => Boolean(name) && name !== slot.label))]
      : []
    const fullName = grouping === 'country' ? slot.label : slot.fullName
    return {
      key: `${grouping}-${slot.id}`,
      id: slot.id,
      label: slot.label,
      title: fullName ? `${fullName}, ${yearsLabel(list)}${historical.length ? ` — w tym mecze w: ${historical.join(', ')}` : ''}` : undefined,
      flag: slot.flag,
      sub: slot.sub,
      start,
      entries: list,
      matches: stats.totalMatches,
      wins: stats.wins,
      draws: stats.draws,
      losses: stats.losses,
      scored: stats.goalsScored,
      conceded: stats.goalsConceded,
      ppm: decided ? (3 * stats.wins + stats.draws) / decided : null,
      attAvg: counted.length ? Math.round(attSum / counted.length) : null,
      attSum: counted.length ? attSum : null,
      attMax,
      attMin,
      last,
    }
  })
}

function groupValue(group: MatchGroup, key: SortKey): number | null {
  switch (key) {
    case 'date': return group.start
    case 'matches': return group.matches
    case 'wins': return group.wins
    case 'draws': return group.draws
    case 'losses': return group.losses
    case 'scored': return group.scored
    case 'conceded': return group.conceded
    case 'diff': return group.scored - group.conceded
    case 'ppm': return group.ppm
    case 'attendance':
    case 'attAvg': return group.attAvg
    case 'attSum': return group.attSum
    case 'attMax': return group.attMax?.attendance ?? null
    case 'attMin': return group.attMin?.attendance ?? null
    case 'last': return group.last ? dateValue(group.last.match) : null
    // Ludzie okresu — `peopleValue` (liczone osobno, ze zbioru zawodników).
    default: return null
  }
}

function isPeopleSortKey(key: SortKey): key is PeopleSortKey {
  return (PEOPLE_SORT_KEY_LIST as readonly string[]).includes(key)
}

// Liczba ludzi okresu do sortowania i kolumn: najlepszy strzelec / zawodnik / bramkarz, udział, liczba osób.
function peopleValue(people: PeriodPeople | undefined, group: MatchGroup, key: PeopleSortKey): number | null {
  if (!people) return null
  switch (key) {
    case 'pGoals': return people.scorers[0]?.goals ?? 0
    case 'pGoalsPct': return group.scored > 0 ? (people.scorers[0]?.goals ?? 0) / group.scored : null
    case 'pScorers': return people.scorers.length
    case 'pApps': return people.players[0]?.apps ?? 0
    case 'pAppsPct': return group.matches > 0 ? (people.players[0]?.apps ?? 0) / group.matches : null
    case 'pPlayers': return people.players.length
    case 'pKeeper': return people.keepers[0]?.keeper ?? 0
    case 'pKeeperPct': return group.matches > 0 ? (people.keepers[0]?.keeper ?? 0) / group.matches : null
    case 'pCoaches': return people.coaches.length
  }
}

// Udział w procentach, bez miejsc po przecinku („38%”).
function formatShare(value: number | null): string {
  return value === null ? '–' : `${Math.round(value * 100)}%`
}

// Dymek liczby widzów w grupie (Rekord / Najmniej): który to mecz.
function matchTooltip(match: PublicMatch): string {
  const place = [match.venueStadiumName, match.venueCityName].filter(Boolean).join(', ')
  return `${match.homeTeamName} – ${match.awayTeamName}, ${formatDate(match.date)}${place ? ` (${place})` : ''}`
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: belka nagłówkowa i wiersze mają kreski w tych samych miejscach)
// ---------------------------------------------------------------------------

type StatColumn = { key: SortKey; label: string; title: string; width: string; tone?: KvTone }

const GOAL_COLUMNS: StatColumn[] = [
  { key: 'scored', label: '+', title: 'Bramki zdobyte przez Polskę', width: '2.75rem' },
  { key: 'conceded', label: '−', title: 'Bramki stracone przez Polskę', width: '2.75rem' },
  { key: 'diff', label: '+/−', title: 'Różnica bramek (najwyższe zwycięstwa / porażki)', width: '2.75rem' },
]
const ATTENDANCE_COLUMNS: StatColumn[] = [
  { key: 'attendance', label: 'Widzowie', title: 'Liczba widzów na meczu', width: '5.75rem' },
]
const BALANCE_COLUMNS: StatColumn[] = [
  { key: 'matches', label: 'Mecze', title: 'Liczba meczów (bez walkowerów)', width: '4rem' },
  { key: 'wins', label: 'Z', title: 'Zwycięstwa', width: '2.75rem', tone: 'win' },
  { key: 'draws', label: 'R', title: 'Remisy (także mecze rozstrzygnięte w karnych)', width: '2.75rem', tone: 'draw' },
  { key: 'losses', label: 'P', title: 'Porażki', width: '2.75rem', tone: 'loss' },
]
// Grupy zakładki Mecze (lata, dekady, rozgrywki): Pkt/mecz jak u Trenerów i Sędziów (decyzja użytkownika 2026-12-09).
const POINTS_COLUMNS: StatColumn[] = [
  { key: 'ppm', label: 'Pkt/mecz', title: 'Średnia punktów Polski na mecz (3 za zwycięstwo, 1 za remis; karne = remis)', width: '5rem' },
]
// Wyniki → Wg wyniku: Mecze i ostatni mecz z tym wynikiem (data i rywal).
const SCORE_COUNT_COLUMNS: StatColumn[] = [{ key: 'matches', label: 'Mecze', title: 'Mecze zakończone tym wynikiem (bez walkowerów)', width: '4rem' }]
const LAST_COLUMN: StatColumn = { key: 'last', label: 'Ostatni raz', title: 'Ostatni mecz z tym wynikiem (data i rywal)', width: '17rem' }
const ALL_COLUMNS: readonly StatColumn[] = [...BALANCE_COLUMNS, ...GOAL_COLUMNS, ...POINTS_COLUMNS, ...ATTENDANCE_COLUMNS, LAST_COLUMN]

// Wyniki — kolumny przebiegu w wierszach meczów. Koniec i Co dał — bez sortowania (opis, nie liczba).
type FlowColumnKey = FlowSortKey | 'end' | 'effect'
type FlowColumn = { key: FlowColumnKey; label: string; title: string; width: string }
const FLOW_COLUMNS: Record<FlowColumnKey, FlowColumn> = {
  ht: { key: 'ht', label: 'Do przerwy', title: 'Wynik do przerwy (ramka: zielona — Polska prowadziła, czerwona — przegrywała). Kolejność: ▼ od najwyższego prowadzenia do przerwy', width: '6rem' },
  first: { key: 'first', label: '1. gol', title: 'Minuta pierwszego gola i flaga drużyny, której go zaliczono (samobójczy — drużyny przeciwnej strzelcowi). Kolejność: ▲ od najszybszego', width: '6rem' },
  lead: { key: 'lead', label: 'Prowadzenie', title: 'Najwyższe prowadzenie Polski w trakcie meczu (ile goli przewagi; 0 — nie prowadziła)', width: '6.5rem' },
  deficit: { key: 'deficit', label: 'Strata', title: 'Największa strata Polski w trakcie meczu (ile goli straty; 0 — nie przegrywała)', width: '5rem' },
  end: { key: 'end', label: 'Koniec', title: 'Jak skończył się mecz (karne = remis)', width: '7.5rem' },
  lateMin: { key: 'lateMin', label: 'Minuta', title: `Minuta gola, który ustalił wynik (ostatnia zmiana: zwycięstwo / remis / porażka) — od ${LATE_MINUTE}. minuty, z doliczonym czasem`, width: '5rem' },
  turns: { key: 'turns', label: 'Zwroty', title: 'Ile razy zmienił się stan meczu — prowadzenie, remis, strata: pierwszy gol to 1, każde wyrównanie i każde objęcie prowadzenia — kolejny (2:0 i 2:1 po 1:0 — bez zmiany)', width: '5rem' },
  effect: { key: 'effect', label: 'Co dał', title: 'Co dał ten gol: zwycięstwo (z remisu), remis (z porażki), remis zamiast zwycięstwa albo porażkę (z remisu)', width: '12rem' },
}
const flowColumnsRem = (keys: readonly FlowColumnKey[]) => keys.reduce((sum, key) => sum + rem(FLOW_COLUMNS[key].width), 0) + (keys.length - 1) / 16
const flowColumnsWidth = (keys: readonly FlowColumnKey[]) =>
  `calc(${keys.reduce((sum, key) => sum + rem(FLOW_COLUMNS[key].width), 0)}rem + ${keys.length - 1}px)`
// Frekwencja — grupy: Mecze | Widzowie: Średnio · Rekord · Najmniej · Razem. Rekord i Najmniej — jeden mecz grupy,
// sortowane tylko w jedną stronę (`FIXED_DIR`); „Rekord” zamiast „Najwięcej” (2026-12-15): czytano kolumnę jak opis
// całej grupy („rok z największą widownią”), a drugie kliknięcie dawało „lata, w których największy mecz był najmniejszy”.
const ATT_COUNT_COLUMNS: StatColumn[] = [{ key: 'matches', label: 'Mecze', title: 'Mecze z podaną liczbą widzów', width: '4rem' }]
const ATT_STAT_COLUMNS: StatColumn[] = [
  { key: 'attAvg', label: 'Średnio', title: 'Średnia liczba widzów na meczu', width: '5.75rem' },
  { key: 'attMax', label: 'Rekord', title: 'Rekord frekwencji — najwięcej widzów na jednym meczu (który — w dymku liczby); lista zawsze od największej widowni', width: '5.75rem' },
  { key: 'attMin', label: 'Najmniej', title: 'Najmniej widzów na jednym meczu (który — w dymku liczby); lista zawsze od najmniejszej widowni', width: '5.75rem' },
  { key: 'attSum', label: 'Razem', title: 'Widzowie wszystkich meczów razem', width: '6.75rem' },
]
const ATT_COLUMNS: readonly StatColumn[] = [...ATT_COUNT_COLUMNS, ...ATT_STAT_COLUMNS]
// Ludzie okresu (Wg lat / Wg dekad → „W tabeli”): kolumna nazwy, liczby widoku i — z prawej — Mecze okresu (w wierszu
// strzelca — jego mecze, trenera — mecze, które prowadził).
const PEOPLE_MATCHES_COLUMNS: StatColumn[] = [
  { key: 'matches', label: 'Mecze', title: 'Mecze Polski w roku / dekadzie (bez walkowerów); w wierszu strzelca — jego mecze, w wierszu trenera — mecze, które prowadził', width: '4rem' },
]
type PeopleView = { label: string; nameLabel: string; nameTitle: string; title: string; columns: StatColumn[] }
const PEOPLE_VIEWS: Record<PeopleShow, PeopleView> = {
  scorers: {
    label: 'Strzelcy',
    nameLabel: 'Najlepszy strzelec',
    nameTitle: 'Zawodnik z największą liczbą goli w roku / dekadzie (gole bez samobójczych); „+2” — tyle samo goli mieli jeszcze dwaj (nazwiska w dymku)',
    title: 'Najlepszy strzelec roku / dekady: gole i udział w golach Polski; liczba strzelców. Rozwinięcie — wszyscy strzelcy',
    columns: [
      { key: 'pGoals', label: 'Gole', title: 'Gole najlepszego strzelca (bez samobójczych); w wierszu zawodnika — jego gole', width: '3.5rem' },
      { key: 'pGoalsPct', label: '%', title: 'Udział w golach Polski w roku / dekadzie (wszystkie gole Polski — także samobójcze rywali)', width: '3.5rem' },
      { key: 'pScorers', label: 'Strzelcy', title: 'Różni zawodnicy Polski z golem w roku / dekadzie (bez samobójczych)', width: '5rem' },
    ],
  },
  apps: {
    label: 'Występy',
    nameLabel: 'Najwięcej występów',
    nameTitle: 'Zawodnik z największą liczbą meczów w roku / dekadzie (remis — więcej minut, potem alfabetycznie)',
    title: 'Zawodnik z największą liczbą występów w roku / dekadzie i % meczów; liczba zawodników. Rozwinięcie — wszyscy zawodnicy',
    columns: [
      { key: 'pApps', label: 'Występy', title: 'Mecze zawodnika z największą liczbą występów; w wierszu zawodnika — jego występy (minuty — pod nazwiskiem)', width: '4.5rem' },
      { key: 'pAppsPct', label: '%', title: 'Występy jako część meczów Polski w roku / dekadzie', width: '3.5rem' },
      { key: 'pPlayers', label: 'Zawodnicy', title: 'Różni zawodnicy, którzy zagrali w roku / dekadzie', width: '5.5rem' },
    ],
  },
  keepers: {
    label: 'Bramkarze',
    nameLabel: 'Bramkarz',
    nameTitle: 'Bramkarz z największą liczbą meczów w bramce w roku / dekadzie (remis — więcej minut, potem alfabetycznie)',
    title: 'Bramkarz z największą liczbą meczów w roku / dekadzie i % meczów. Rozwinięcie — wszyscy bramkarze',
    columns: [
      { key: 'pKeeper', label: 'W bramce', title: 'Mecze w bramce (zagrał jako bramkarz, także z ławki); w wierszu bramkarza — jego mecze', width: '5rem' },
      { key: 'pKeeperPct', label: '%', title: 'Mecze w bramce jako część meczów Polski w roku / dekadzie (bramkarz wpuszczony z ławki liczy się tak jak ten, którego zmienił — suma może przekroczyć 100%)', width: '3.5rem' },
    ],
  },
  coaches: {
    label: 'Trenerzy',
    nameLabel: 'Trenerzy (mecze)',
    nameTitle: 'Trenerzy Polski w roku / dekadzie z liczbą meczów — chronologicznie (wspólnie prowadzący — każdy osobno)',
    title: 'Trenerzy Polski w roku / dekadzie z liczbą meczów, chronologicznie. Rozwinięcie — bilans każdego trenera',
    columns: [
      { key: 'pCoaches', label: 'Liczba', title: 'Liczba trenerów w roku / dekadzie', width: '4.5rem' },
    ],
  },
}
const PEOPLE_ALL_COLUMNS: readonly StatColumn[] = [...PEOPLE_MATCHES_COLUMNS, ...Object.values(PEOPLE_VIEWS).flatMap((config) => config.columns)]
const GROUP_SHOW_OPTIONS: ReadonlyArray<{ key: GroupShow; label: string; title: string }> = [
  { key: 'balance', label: 'Bilans', title: 'Bilans, bramki i Pkt/mecz w każdym roku / dekadzie; rozwinięcie — mecze' },
  ...(Object.keys(PEOPLE_VIEWS) as PeopleShow[]).map((key) => ({ key, label: PEOPLE_VIEWS[key].label, title: PEOPLE_VIEWS[key].title })),
]
// Rozwinięty wiersz okresu: pierwsze osoby, reszta po „Pokaż wszystkich”.
const PEOPLE_ROWS_PAGE = 20
// Sortowanie w widokach ludzi: rok / dekada i liczby widoku (bez Meczów — decyzja użytkownika 2026-12-10).
const peopleSortKeys = (show: PeopleShow): readonly SortKey[] => ['date', ...PEOPLE_VIEWS[show].columns.map((column) => column.key)]
const PEOPLE_VIEW_SORT_KEYS: Record<PeopleShow, readonly SortKey[]> = {
  scorers: peopleSortKeys('scorers'),
  apps: peopleSortKeys('apps'),
  keepers: peopleSortKeys('keepers'),
  coaches: peopleSortKeys('coaches'),
}
const SHOOTOUT_WIDTH = '6rem'
const SCORE_HEAD: KvHeadColumn = { key: 'score', label: 'Wynik', title: 'Wynik meczu (ramka: zielona — zwycięstwo Polski, czerwona — porażka)', sortable: false }

const rem = (width: string) => Number.parseFloat(width)
// Szerokość grupy kolumn: kolumny i kreski (1 px) między nimi.
const groupRem = (columns: readonly StatColumn[]) => columns.reduce((sum, column) => sum + rem(column.width), 0) + (columns.length - 1) / 16
const groupWidth = (columns: readonly StatColumn[]) =>
  `calc(${columns.reduce((sum, column) => sum + rem(column.width), 0)}rem + ${columns.length - 1}px)`

const EXTRA_TIME_RESULTS = new Set(['EXTRA_TIME', 'EXTRA_TIME_AND_PENALTIES', 'GOLDEN_GOAL'])
const PENALTY_RESULTS = new Set(['PENALTIES', 'EXTRA_TIME_AND_PENALTIES'])

// Mecze widoku-podzbioru.
const VIEW_SUBSET: Partial<Record<View, (match: PublicMatch) => boolean>> = {
  extra: (match) => EXTRA_TIME_RESULTS.has(match.resultType ?? ''),
  penalties: (match) => PENALTY_RESULTS.has(match.resultType ?? ''),
  walkovers: (match) => match.resultType === 'WALKOVER',
}

// Wyniki: mecze widoku według przebiegu (mecz bez przebiegu — poza tymi widokami).
const FLOW_SUBSET: Partial<Record<View, (flow: MatchFlow) => boolean>> = {
  none: () => true,
  halftime: (flow) => flow.htState !== null,
  firstgoal: (flow) => firstGoalSide(flow) !== null,
  comebacks: (flow) => flow.comeback,
  blown: (flow) => flow.blown,
  swings: isSwing,
  late: (flow) => flow.late !== null,
}

// Mecze listy w widoku zakładki; undefined — wszystkie mecze z zakresu filtrów.
function listSubset(tab: Tab, view: View, withEmpty: boolean, flows: ReadonlyMap<number, MatchFlow>): ((match: PublicMatch) => boolean) | undefined {
  if (tab === 'attendance') return (match) => hasAttendance(match, withEmpty)
  if (tab === 'results' && view === 'scores') return (match) => match.polandSide !== 0 && match.resultType !== 'WALKOVER' && Boolean(match.finalScore)
  const test = tab === 'results' ? FLOW_SUBSET[view] : undefined
  if (test) {
    return (match) => {
      const flow = flows.get(match.idx)
      return flow ? test(flow) : false
    }
  }
  return VIEW_SUBSET[view]
}

// Kolumny listy w danym widoku: Dogrywki — bramki bez frekwencji; Po karnych — wynik karnych; Walkowery — bez numeru
// i bez kolumn statystyk; Frekwencja — tylko Widzowie. Druga linijka wszędzie: numer · rozgrywki · miasto (bez trenera
// i stadionu — nazwy stadionów są za długie; decyzja użytkownika 2026-12-09).
// `points` — puste miejsce pod kolumną Pkt/mecz grupy (mecze w otwartej grupie: Bramki pod Bramkami grupy).
// `flow` — kolumny przebiegu (Wyniki).
type ListColumns = { goals: boolean; shootout: boolean; attendance: boolean; numberSlot: boolean; points: boolean; flow?: readonly FlowColumnKey[] }
const PLAIN_COLUMNS: ListColumns = { goals: false, shootout: false, attendance: false, numberSlot: true, points: false }
const LIST_COLUMNS: Record<ListView, ListColumns> = {
  none: { ...PLAIN_COLUMNS, goals: true },
  extra: { ...PLAIN_COLUMNS, goals: true },
  penalties: { ...PLAIN_COLUMNS, shootout: true },
  walkovers: { ...PLAIN_COLUMNS, numberSlot: false },
  attendance: { ...PLAIN_COLUMNS, attendance: true },
  flow: { ...PLAIN_COLUMNS, flow: ['ht', 'first', 'lead', 'deficit'] },
  comebacks: { ...PLAIN_COLUMNS, flow: ['ht', 'deficit', 'end'] },
  blown: { ...PLAIN_COLUMNS, flow: ['ht', 'lead', 'end'] },
  swings: { ...PLAIN_COLUMNS, flow: ['ht', 'turns', 'end'] },
  late: { ...PLAIN_COLUMNS, flow: ['lateMin', 'effect'] },
}
const NESTED_GROUP_COLUMNS: ListColumns = { ...LIST_COLUMNS.none, points: true }
// Mecze w otwartej grupie Wyników: komórka tego, według czego są grupy (Pierwszy gol — minuta i drużyna), w pozostałych
// — wynik do przerwy.
const RESULT_NESTED_COLUMNS: Record<ResultGrouping, ListColumns> = {
  halftime: { ...PLAIN_COLUMNS, flow: ['ht'] },
  firstgoal: { ...PLAIN_COLUMNS, flow: ['first'] },
  scores: { ...PLAIN_COLUMNS, flow: ['ht'] },
}

// Sortowanie dostępne w widoku zakładki (pozostałe klucze z adresu = domyślne).
const DATE_SORT_KEYS: readonly SortKey[] = ['date']
// Telefon: kolumny stałe grup (rok / dekada, Mecze).
const GROUP_FIXED_KEYS: readonly SortKey[] = ['date', 'matches']
const ATT_GROUP_SORT_KEYS: readonly SortKey[] = ['date', 'matches', ...ATTENDANCE_SORT_KEYS]
// Wyniki → Do przerwy / Pierwszy gol: nazwa (stała kolejność, klucz `date`), Mecze, Z / R / P, Pkt/mecz.
const RESULT_GROUP_SORT_KEYS: readonly SortKey[] = ['date', 'matches', 'wins', 'draws', 'losses', 'ppm']
const VIEW_SORT_KEYS: Record<Tab, Partial<Record<View, readonly SortKey[]>>> = {
  matches: {
    none: MATCH_ROW_SORT_KEYS,
    year: MATCH_GROUP_SORT_KEYS,
    decade: MATCH_GROUP_SORT_KEYS,
    // „Miesiąc” / „Dzień tygodnia” (klucz `date`, jak „Rok”): na start ▲ od stycznia / od poniedziałku, ▼ odwrotnie.
    month: MATCH_GROUP_SORT_KEYS,
    weekday: MATCH_GROUP_SORT_KEYS,
    // „Rozgrywki” (klucz `date`, jak „Rok”): stała kolejność ▼ od MŚ, ▲ odwrócona.
    competition: MATCH_GROUP_SORT_KEYS,
  },
  results: {
    none: ['date', 'ht', 'first', 'lead', 'deficit'],
    halftime: RESULT_GROUP_SORT_KEYS,
    firstgoal: RESULT_GROUP_SORT_KEYS,
    // „Wynik” (klucz `date`): ▼ od najwyższych zwycięstw, ▲ od najwyższych porażek.
    scores: ['date', 'matches', 'last'],
    comebacks: ['date', 'deficit'],
    blown: ['date', 'lead'],
    swings: ['date', 'turns'],
    late: ['date', 'lateMin'],
    extra: ['date', 'scored', 'conceded', 'diff'],
    penalties: ['date'],
    walkovers: ['date'],
  },
  attendance: {
    none: ['date', 'attendance'],
    year: ATT_GROUP_SORT_KEYS,
    decade: ATT_GROUP_SORT_KEYS,
    // Trzy stałe grupy — bez sortowania po nazwie.
    venue: ['matches', ...ATTENDANCE_SORT_KEYS],
    // „Kraj” / „Stadion” (klucz `date`, jak „Rok”): ▼ A–Z, ▲ Z–A.
    country: ATT_GROUP_SORT_KEYS,
    stadium: ATT_GROUP_SORT_KEYS,
  },
}

// Kolejność na start: data ▼ (najnowsze); Frekwencja → Wszystkie — Widzowie ▼ (rekordy na górze), Dom / wyjazd,
// Wg krajów, Wg stadionów — Średnio ▼.
// Wyniki: Wg wyniku — najczęstsze wyniki; Odwrócone — od największej odrobionej straty; Roztrwonione — od najwyższego
// straconego prowadzenia; Huśtawki — od największej liczby zwrotów; pozostałe — data ▼ (Do przerwy, Pierwszy gol — stała kolejność wierszy).
function defaultSortFor(tab: Tab, view: View): SortKey {
  if (tab === 'results' && view === 'scores') return 'matches'
  if (tab === 'results' && view === 'comebacks') return 'deficit'
  if (tab === 'results' && view === 'blown') return 'lead'
  if (tab === 'results' && view === 'swings') return 'turns'
  if (tab === 'attendance' && view === 'none') return 'attendance'
  if (tab === 'attendance' && (view === 'venue' || view === 'country' || view === 'stadium')) return 'attAvg'
  return 'date'
}

// Kolumny z jednym kierunkiem (uwaga użytkownika 2026-12-15): Rekord — zawsze od największej widowni, Najmniej — zawsze
// od najmniejszej. Odwrotne kolejności („największy mecz był najmniejszy”) nic nie mówią, a myliły z sąsiednią kolumną.
// Ponowne kliknięcie nic nie zmienia; na telefonie bez przycisku kolejności.
const FIXED_DIR: Partial<Record<SortKey, SortDir>> = { attMax: 'desc', attMin: 'asc' }

// Pierwsze kliknięcie kolumny: tak, jak czyta się jej nazwa (uwaga użytkownika 2026-12-10 — „Najmniej ▼” dawało na górze
// duże liczby): „Najmniej” — od najmniejszej widowni, reszta — od największej wartości (jak Wiek / Rotacja u Trenerów).
// Wyniki → 1. gol: pierwsze kliknięcie — od najszybszego gola.
const FIRST_DIR: Partial<Record<SortKey, SortDir>> = { first: 'asc' }
function firstDirOf(key: SortKey): SortDir {
  return FIXED_DIR[key] ?? FIRST_DIR[key] ?? 'desc'
}

// Nazwy w „Według” (telefon) — zaczynają się od napisu z nagłówka kolumny.
const SORT_LABELS: Record<SortKey, string> = {
  date: 'Data',
  matches: 'Mecze',
  wins: 'Z (zwycięstwa)',
  draws: 'R (remisy)',
  losses: 'P (porażki)',
  scored: '+ (bramki zdobyte)',
  conceded: '− (bramki stracone)',
  diff: '+/− (różnica bramek)',
  ppm: 'Pkt/mecz (punkty Polski na mecz)',
  attendance: 'Widzowie',
  attAvg: 'Średnio (widzów na meczu)',
  attMax: 'Rekord (najwięcej widzów na meczu)',
  attMin: 'Najmniej (widzów na meczu)',
  attSum: 'Razem (widzów)',
  pGoals: 'Gole (najlepszy strzelec)',
  pGoalsPct: '% (udział w golach Polski)',
  pScorers: 'Strzelcy (liczba)',
  pApps: 'Występy (najwięcej)',
  pAppsPct: '% (występy w meczach)',
  pPlayers: 'Zawodnicy (liczba)',
  pKeeper: 'W bramce (najwięcej meczów)',
  pKeeperPct: '% (mecze w bramce)',
  pCoaches: 'Liczba trenerów',
  ht: 'Do przerwy (wynik)',
  first: '1. gol (minuta)',
  lead: 'Prowadzenie (najwyższe w meczu)',
  deficit: 'Strata (największa w meczu)',
  lateMin: 'Minuta (gola w końcówce)',
  turns: 'Zwroty (zmiany stanu meczu)',
  last: 'Ostatni raz (mecz z tym wynikiem)',
}
// Wyniki: kolejność słowami (telefon) — kolumny przebiegu i stała kolejność wierszy grup.
const FLOW_ORDER: Partial<Record<SortKey, KvOrderLabels>> = {
  ht: { desc: 'od prowadzenia', asc: 'od straty' },
  first: { asc: 'najwcześniej', desc: 'najpóźniej' },
  lateMin: { desc: 'najpóźniej', asc: 'najwcześniej' },
  last: KV_ORDER_DATE,
}
const RESULT_GROUP_ORDER: Record<ResultGrouping, KvOrderLabels> = {
  halftime: { desc: 'od prowadzenia', asc: 'od straty' },
  firstgoal: { desc: 'od gola Polski', asc: 'odwrotnie' },
  scores: { desc: 'od zwycięstw', asc: 'od porażek' },
}
const RESULT_GROUP_HEAD: Record<ResultGrouping, { label: string; title: string }> = {
  halftime: { label: 'Do przerwy', title: 'Wynik do przerwy z perspektywy Polski: prowadzenie, remis, strata. Kolejność stała: ▼ od prowadzenia, ▲ od straty' },
  firstgoal: { label: 'Pierwszy gol', title: 'Kto strzelił pierwszego gola: Polska (także samobójczy rywala), rywal, nikt (0:0). Kolejność stała: ▼ od Polski, ▲ odwrotnie' },
  scores: { label: 'Wynik', title: 'Wynik końcowy, gole Polski pierwsze (2:1 — zwycięstwo Polski; po dogrywce — wynik po 120 minutach, bez karnych). Kolejność: ▼ od najwyższych zwycięstw, ▲ od najwyższych porażek' },
}
const UPCOMING_ORDER: KvOrderLabels = { asc: 'najbliższe', desc: 'najdalsze' }
// Wg rozgrywek: stała kolejność wierszy (▼ — jak w opisie podziału, ▲ — odwrotnie) i nazwa pierwszej kolumny.
const COMPETITION_ORDER: Record<CompetitionSplit, KvOrderLabels> = {
  joint: { desc: 'od turniejów', asc: 'odwrotnie' },
  separate: { desc: 'od MŚ', asc: 'odwrotnie' },
  stake: { desc: 'od meczów o stawkę', asc: 'odwrotnie' },
  phases: { desc: 'od fazy grupowej', asc: 'od finału' },
}
const COMPETITION_HEAD: Record<CompetitionSplit, { label: string; title: string }> = {
  joint: { label: 'Rozgrywki', title: 'Rozgrywki — turnieje finałowe, eliminacje i baraże MŚ i ME razem (baraże także Ligi Narodów), Liga Narodów, towarzyskie. Kolejność stała: ▼ od turniejów, ▲ odwrotnie' },
  separate: { label: 'Rozgrywki', title: 'Rozgrywki — MŚ i ME osobno, w fazach (turniej, eliminacje, baraże), Liga Narodów, towarzyskie. Kolejność stała: ▼ od MŚ, ▲ odwrotnie' },
  stake: { label: 'Rozgrywki', title: 'Mecze o stawkę (wszystkie poza towarzyskimi) i towarzyskie. Kolejność stała: ▼ od meczów o stawkę, ▲ odwrotnie' },
  phases: { label: 'Faza turnieju', title: 'Faza turnieju finałowego MŚ i ME (mecze spoza turniejów finałowych — poza tym podziałem). Kolejność stała: ▼ od fazy grupowej, ▲ od finału' },
}
const COMPETITION_SPLIT_OPTIONS: ReadonlyArray<{ key: CompetitionSplit; label: string; title: string }> = [
  { key: 'joint', label: 'MŚ i ME razem', title: 'Turnieje finałowe, eliminacje i baraże MŚ i ME razem (baraże — także Ligi Narodów), Liga Narodów, towarzyskie — np. porównanie turniejów z eliminacjami' },
  { key: 'separate', label: 'MŚ i ME osobno', title: 'MŚ i ME osobno, każde w fazach: turniej finałowy, eliminacje, baraże; Liga Narodów, towarzyskie' },
  { key: 'stake', label: 'O stawkę / towarzyskie', title: 'Dwa wiersze: mecze o stawkę (MŚ, ME, Liga Narodów, inne rozgrywki) i towarzyskie' },
  { key: 'phases', label: 'Fazy turniejów', title: 'Tylko turnieje finałowe MŚ i ME — według fazy: faza grupowa, 1/8 finału, ćwierćfinał…' },
]
const NAME_ORDER: KvOrderLabels = { desc: 'A–Z', asc: 'Z–A' }
const CYCLE_ORDER: Record<CycleGrouping, KvOrderLabels> = {
  month: { asc: 'od stycznia', desc: 'od grudnia' },
  weekday: { asc: 'od poniedziałku', desc: 'od niedzieli' },
}
const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const WALKOVER_WORDS = ['walkower', 'walkowery', 'walkowerów'] as const

// ---------------------------------------------------------------------------
// Telefon (poniżej 768 px): lista — data · mecz (skróty FIFA) · wynik z małymi flagami · kolumna zmienna;
// lata / dekady — rok · Mecze · kolumna zmienna (na start bilans „7-2-1”). Decyzja użytkownika 2026-12-09.
// ---------------------------------------------------------------------------

// Kolumna zmienna: statystyka z „Według” albo — na start — +/− (lista Meczów, Dogrywki), Widzowie (Frekwencja), bilans
// (lata / dekady), Średnio (grupy Frekwencji), wynik karnych (Po karnych); null = bez kolumny zmiennej (Walkowery,
// Najbliższe).
type PhoneVariable = SortKey | 'balance' | 'shootout' | null

// Data: ramka z datą ma 65 px (cyfry o stałej szerokości — każda data tak samo szeroka); 4.75rem zabierało nazwie meczu
// 10 px (uwaga 2026-12-15: obcięte skróty „POL – H…” przy 390 px).
const MOBILE_DATE_COL = '4.125rem'
const MOBILE_SCORE_COL = '5.75rem'
// Najbliższe: w ramce wyniku „Dni do: 87” — szersza kolumna, bez kolumny zmiennej.
const MOBILE_SCORE_WIDE_COL = '7.5rem'
const MOBILE_COL = '3.25rem'
const MOBILE_WIDE_COL = '4.25rem'
const MOBILE_BALANCE_COL = '5rem'
const PHONE_TONE: Partial<Record<SortKey, KvTone>> = { wins: 'win', draws: 'draw', losses: 'loss' }
// Wyniki: kolumna zmienna na start — wynik do przerwy (Wszystkie), strata (Odwrócone), prowadzenie (Roztrwonione),
// zwroty (Huśtawki), minuta gola (Końcówki).
const LIST_PHONE_VARIABLE: Partial<Record<ListView, PhoneVariable>> = { flow: 'ht', comebacks: 'deficit', blown: 'lead', swings: 'turns', late: 'lateMin' }

function isSortKey(value: PhoneVariable): value is SortKey {
  return value !== null && (SORT_KEYS as readonly string[]).includes(value)
}

// Nagłówek kolumny zmiennej (telefon); `columns` — kolumny zakładki (Mecze we Frekwencji mają inny opis).
function phoneHead(
  key: Exclude<PhoneVariable, null>,
  width: string,
  sortKeys: readonly SortKey[],
  filters?: KvFilterDependence,
  columns: readonly StatColumn[] = ALL_COLUMNS
): KvHeadColumn {
  if (key === 'balance') return { key, label: 'Bilans', title: 'Bilans: zwycięstwa – remisy – porażki', width, sortable: false, filters }
  if (key === 'shootout') return { key, label: 'Karne', title: 'Wynik serii rzutów karnych', width, sortable: false }
  if (isFlowSortKey(key)) {
    const flowColumn = FLOW_COLUMNS[key]
    return { key, label: flowColumn.label, title: flowColumn.title, width, sortable: sortKeys.includes(key), filters }
  }
  const column = columns.find((item) => item.key === key) ?? ALL_COLUMNS.find((item) => item.key === key) ?? GOAL_COLUMNS[0]
  return { key, label: column.label, title: column.title, width, tone: column.tone, sortable: sortKeys.includes(key), filters }
}

function listGridStyle(columns: ListColumns, variable: PhoneVariable, upcoming: boolean): CSSProperties {
  const desktop = [
    '2.25rem 6.5rem minmax(13rem,1fr) 9.5rem',
    columns.goals ? groupWidth(GOAL_COLUMNS) : null,
    columns.shootout ? SHOOTOUT_WIDTH : null,
    columns.attendance ? groupWidth(ATTENDANCE_COLUMNS) : null,
    columns.points ? groupWidth(POINTS_COLUMNS) : null,
    columns.flow ? flowColumnsWidth(columns.flow) : null,
  ].filter(Boolean).join(' ')
  const mobile = `${MOBILE_DATE_COL} minmax(0,1fr) ${upcoming ? MOBILE_SCORE_WIDE_COL : MOBILE_SCORE_COL}${variable ? ` ${MOBILE_WIDE_COL}` : ''}`
  return kvGridStyle(desktop, mobile)
}

// Najmniejsza szerokość tabeli na komputerze (poniżej — przewijanie w bok, jak na innych kartach).
function listMinRem(columns: ListColumns): number {
  const tracks = [
    2.25, 6.5, 13, 9.5,
    ...(columns.goals ? [groupRem(GOAL_COLUMNS)] : []),
    ...(columns.shootout ? [rem(SHOOTOUT_WIDTH)] : []),
    ...(columns.attendance ? [groupRem(ATTENDANCE_COLUMNS)] : []),
    ...(columns.points ? [groupRem(POINTS_COLUMNS)] : []),
    ...(columns.flow ? [flowColumnsRem(columns.flow)] : []),
  ]
  return Math.ceil(tracks.reduce((sum, width) => sum + width, 0) + 0.75 * (tracks.length - 1) + 1.75)
}

// Wiersze lat / dekad / rozgrywek: nazwa (ze strzałką) | Bilans | Bramki | Pkt/mecz; Bramki w tych samych miejscach co
// w wierszach meczów otwartej grupy (pod Pkt/mecz — puste miejsce). Telefon: nazwa | Mecze + kolumna zmienna.
const GROUP_GRID_STYLE = kvGridStyle(
  `minmax(8rem,1fr) ${groupWidth(BALANCE_COLUMNS)} ${groupWidth(GOAL_COLUMNS)} ${groupWidth(POINTS_COLUMNS)}`,
  `minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_BALANCE_COL} + 1px)`
)
// Mecze w otwartej grupie są wcięte (md:pl-8) — tabela musi zmieścić także je.
const GROUP_MIN_REM = Math.max(
  Math.ceil(8 + groupRem(BALANCE_COLUMNS) + groupRem(GOAL_COLUMNS) + groupRem(POINTS_COLUMNS) + 0.75 * 3 + 1.75),
  listMinRem(NESTED_GROUP_COLUMNS) + 2
)
// Wyniki → Do przerwy / Pierwszy gol: nazwa | Bilans | Pkt/mecz; Wg wyniku: wynik | Mecze | Ostatni raz. Telefon jak
// wyżej (Mecze + kolumna zmienna: bilans / ostatni raz).
const RESULT_GROUP_GRID_STYLE = kvGridStyle(
  `minmax(8rem,1fr) ${groupWidth(BALANCE_COLUMNS)} ${groupWidth(POINTS_COLUMNS)}`,
  `minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_BALANCE_COL} + 1px)`
)
const SCORE_GROUP_GRID_STYLE = kvGridStyle(
  `minmax(8rem,1fr) ${groupWidth(SCORE_COUNT_COLUMNS)} ${LAST_COLUMN.width}`,
  `minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_BALANCE_COL} + 1px)`
)
const resultGroupMinRem = (grouping: ResultGrouping) => Math.max(
  grouping === 'scores'
    ? Math.ceil(8 + groupRem(SCORE_COUNT_COLUMNS) + rem(LAST_COLUMN.width) + 0.75 * 2 + 1.75)
    : Math.ceil(8 + groupRem(BALANCE_COLUMNS) + groupRem(POINTS_COLUMNS) + 0.75 * 2 + 1.75),
  listMinRem(RESULT_NESTED_COLUMNS[grouping]) + 2
)
// Frekwencja — grupy: rok / dekada / miejsce | Mecze | Widzowie (4 kolumny). Telefon jak wyżej (na start Średnio).
const ATT_GROUP_GRID_STYLE = kvGridStyle(
  `minmax(8rem,1fr) ${groupWidth(ATT_COUNT_COLUMNS)} ${groupWidth(ATT_STAT_COLUMNS)}`,
  `minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_BALANCE_COL} + 1px)`
)
const ATT_GROUP_MIN_REM = Math.max(
  Math.ceil(8 + groupRem(ATT_COUNT_COLUMNS) + groupRem(ATT_STAT_COLUMNS) + 0.75 * 2 + 1.75),
  listMinRem(LIST_COLUMNS.attendance) + 2
)
// Wg krajów / Wg stadionów: na początku pozycja na liście (ranking — uwaga użytkownika 2026-12-09), także na telefonie.
const NAMED_POSITION_COL = '2.25rem'
const NAMED_POSITION_COL_M = '1.75rem'
const ATT_NAMED_GRID_STYLE = kvGridStyle(
  `${NAMED_POSITION_COL} minmax(8rem,1fr) ${groupWidth(ATT_COUNT_COLUMNS)} ${groupWidth(ATT_STAT_COLUMNS)}`,
  `${NAMED_POSITION_COL_M} minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_BALANCE_COL} + 1px)`
)
const ATT_NAMED_MIN_REM = ATT_GROUP_MIN_REM + Math.ceil(rem(NAMED_POSITION_COL) + 0.75)
// Ludzie okresu: rok / dekada | nazwa (najlepszy, trenerzy) | liczby widoku | Mecze. Telefon jak grupy: rok (pod nim
// nazwa) | Mecze + kolumna zmienna. Rozwinięte osoby w tej samej siatce (miejsce w kolumnie roku).
const PEOPLE_PERIOD_COL = '7.25rem'
const PEOPLE_NAME_MIN = 12
function peopleGridStyle(show: PeopleShow): CSSProperties {
  return kvGridStyle(
    `${PEOPLE_PERIOD_COL} minmax(${PEOPLE_NAME_MIN}rem,1fr) ${groupWidth(PEOPLE_VIEWS[show].columns)} ${groupWidth(PEOPLE_MATCHES_COLUMNS)}`,
    `minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_BALANCE_COL} + 1px)`
  )
}
function peopleMinRem(show: PeopleShow): number {
  return Math.ceil(rem(PEOPLE_PERIOD_COL) + PEOPLE_NAME_MIN + groupRem(PEOPLE_VIEWS[show].columns) + groupRem(PEOPLE_MATCHES_COLUMNS) + 0.75 * 3 + 1.75 + 2)
}

const HEAD_CLASS = `kv-bar kv-sticky-head ${KV_RESPONSIVE_GRID} ${KV_HEAD_HEIGHT} items-end gap-x-1.5 rounded-t-xl pb-2 pl-2 pr-2 md:gap-x-3 md:pl-3 md:pr-4`
// Wiersz bez lewego wcięcia — wiersze z paskiem z lewej (`kvGroupRowClass`, 4 px) mają o tyle mniejsze wcięcie (pl-1),
// żeby kolumny stały pod nagłówkiem (dwa wcięcia w jednej klasie — wygrywało większe).
const ROW_BASE = `kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] items-center gap-x-1.5 py-1.5 pr-2 md:min-h-[48px] md:gap-x-3 md:pr-4`
const ROW_CLASS = `${ROW_BASE} pl-2`
// Wiersz grupy: pasek 4 px z lewej jest zawsze (kvGroupRowClass) — mniejszy odstęp, żeby treść stała jak w belce.
const GROUP_ROW_CLASS = `${ROW_BASE} cursor-pointer pl-1 md:pl-2`

function toneClass(tone: KvTone | undefined, active: boolean): string {
  return tone ? KV_TONE_CLASS[tone] : active ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'
}

// Liczby w kolumnach o stałej szerokości; kreski w tych samych miejscach co w belce nagłówkowej (KvHeadGroup).
function ValueCells({ columns, values, activeKey, className = '' }: { columns: readonly StatColumn[]; values: ReactNode[]; activeKey: SortKey; className?: string }) {
  return (
    <div className={`flex ${className}`}>
      {columns.map((column, index) => (
        <Fragment key={column.key}>
          {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
          <span
            className={`shrink-0 text-center text-[16px] tabular-nums ${activeKey === column.key ? 'font-bold' : 'font-semibold'} ${toneClass(column.tone, activeKey === column.key)}`}
            style={{ width: column.width }}
          >
            {values[index]}
          </span>
        </Fragment>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Drobne komponenty
// ---------------------------------------------------------------------------

function normalizeText(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

// Wynik z flagami; telefon — mniejsze flagi (wiersz w jednej linijce).
function ScoreWithFlags({ match }: { match: PublicMatch }) {
  const label = match.finalScore ?? (match.status === 'SCHEDULED' ? scheduledCountdownLabel(match.date) : null) ?? '–'
  const outcome = match.finalScore ? polandOutcome(match) : null
  const borderColor = !match.finalScore
    ? 'var(--kv-upcoming)'
    : outcome === 'WIN' ? 'var(--kv-win)' : outcome === 'LOSS' ? 'var(--kv-loss)' : 'var(--kv-chip-border)'

  let homeMark: string | null = null
  let awayMark: string | null = null
  if (match.shootoutScore && match.homeShootoutGoals !== null && match.awayShootoutGoals !== null) {
    if (match.homeShootoutGoals > match.awayShootoutGoals) homeMark = '★'
    if (match.awayShootoutGoals > match.homeShootoutGoals) awayMark = '★'
  }
  if (match.resultType === 'WALKOVER') {
    if (match.walkoverWinnerSide === 1) homeMark = '★'
    if (match.walkoverWinnerSide === 2) awayMark = '★'
  }
  const markClass = 'absolute -top-2.5 z-10 select-none text-[15px] leading-none text-amber-400 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]'
  const flagClass = 'h-[12px] w-[18px] ring-1 ring-neutral-500/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_1px_rgba(0,0,0,0.6),0_1px_2px_rgba(0,0,0,0.7),0_4px_8px_rgba(0,0,0,0.45)] md:h-[18px] md:w-[27px]'
  const tooltip = match.shootoutScore ? `Karne ${match.shootoutScore}` : match.resultType === 'WALKOVER' ? 'Mecz zakończony walkowerem' : undefined

  return (
    <span className="inline-flex items-center gap-1.5 md:gap-3">
      <CountryFlag fifaCode={match.homeFifa} countryName={match.homeTeamName} glossy className={flagClass} />
      <span className="relative" data-tooltip={tooltip}>
        {homeMark ? <span className={`${markClass} -left-2.5`}>{homeMark}</span> : null}
        {awayMark ? <span className={`${markClass} -right-2.5`}>{awayMark}</span> : null}
        <span
          className={`inline-flex min-w-[2.75rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-1.5 py-0.5 text-[14px] font-bold tabular-nums md:min-w-[3rem] md:px-2 ${match.finalScore ? '' : 'text-[var(--kv-upcoming)]'}`}
          style={{ borderColor }}
        >
          {label}
        </span>
      </span>
      <CountryFlag fifaCode={match.awayFifa} countryName={match.awayTeamName} glossy className={flagClass} />
    </span>
  )
}

function ShootoutValue({ match }: { match: PublicMatch }) {
  if (match.homeShootoutGoals === null || match.awayShootoutGoals === null) return <span className="text-[var(--kv-text-subtle)]">–</span>
  const polandShootout = match.polandSide === 1 ? match.homeShootoutGoals : match.polandSide === 2 ? match.awayShootoutGoals : null
  const otherShootout = match.polandSide === 1 ? match.awayShootoutGoals : match.polandSide === 2 ? match.homeShootoutGoals : null
  const color = polandShootout === null || otherShootout === null
    ? 'border-[var(--kv-chip-border)]'
    : polandShootout > otherShootout ? 'border-[var(--kv-win)]' : 'border-[var(--kv-loss)]'
  return (
    <span className={`inline-flex min-w-[2.75rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-1.5 py-0.5 text-[14px] font-bold tabular-nums md:min-w-[3rem] md:px-2 ${color}`}>
      {match.homeShootoutGoals}:{match.awayShootoutGoals}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Wyniki: komórki przebiegu i rozwinięcie meczu
// ---------------------------------------------------------------------------

const STATE_BORDER: Record<ResultState, string> = { lead: 'var(--kv-win)', draw: 'var(--kv-chip-border)', trail: 'var(--kv-loss)' }
const STATE_WORDS: Record<ResultState, string> = { lead: 'Polska prowadziła', draw: 'remis', trail: 'Polska przegrywała' }
const LATE_EFFECT_LABELS: Record<LateEffect, string> = {
  win: 'zwycięstwo',
  draw: 'remis',
  lostWin: 'remis zamiast zwycięstwa',
  loss: 'porażkę',
}
const LATE_EFFECT_TITLES: Record<LateEffect, string> = {
  win: 'Gol na zwycięstwo — przy remisie',
  draw: 'Gol na remis — przy porażce',
  lostWin: 'Stracony gol na remis — Polska prowadziła',
  loss: 'Stracony gol na porażkę — był remis',
}
const OUTCOME_LABELS: Record<MatchFlow['outcome'], { label: string; tone: KvTone }> = {
  W: { label: 'zwycięstwo', tone: 'win' },
  D: { label: 'remis', tone: 'draw' },
  L: { label: 'porażka', tone: 'loss' },
}

// Wynik w ramce jak wynik meczu (gospodarz:gość); kolor ramki — stan Polski.
function StateChip({ home, away, state, title }: { home: number; away: number; state: ResultState; title?: string }) {
  return (
    <span
      className="inline-flex min-w-[2.5rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-1.5 py-0.5 text-[13px] font-bold tabular-nums"
      style={{ borderColor: STATE_BORDER[state] }}
      data-tooltip={title}
    >
      {home}:{away}
    </span>
  )
}

function stateOfDiff(diff: number): ResultState {
  return diff > 0 ? 'lead' : diff < 0 ? 'trail' : 'draw'
}

// Wynik z perspektywy Polski → gospodarz:gość (jak wynik meczu na liście).
function homeAway(match: PublicMatch, scoreFor: number, scoreAgainst: number): [number, number] {
  return match.polandSide === 2 ? [scoreAgainst, scoreFor] : [scoreFor, scoreAgainst]
}

function HalftimeValue({ match, flow }: { match: PublicMatch; flow: MatchFlow }) {
  if (flow.htFor === null || flow.htAgainst === null || !flow.htState) return <span className="text-[var(--kv-text-subtle)]">–</span>
  const [home, away] = homeAway(match, flow.htFor, flow.htAgainst)
  return <StateChip home={home} away={away} state={flow.htState} title={`Do przerwy ${home}:${away} — ${STATE_WORDS[flow.htState]}`} />
}

function goalScorerText(goal: FlowGoal, short = false): string {
  const name = goal.scorer ? (short ? shortDisplayName(goal.scorer) : displayName(goal.scorer)) : 'strzelec nieznany'
  return `${name}${goal.kind === 'penalty' ? ' (k.)' : goal.kind === 'own' ? ' (sam.)' : ''}`
}

// Flaga drużyny, której zaliczono gol.
function goalTeam(match: PublicMatch, goal: FlowGoal): { fifa: string | null; name: string } {
  return goal.side === 1 ? { fifa: match.homeFifa, name: match.homeTeamName } : { fifa: match.awayFifa, name: match.awayTeamName }
}

const SMALL_FLAG = 'h-[12px] w-[18px] shrink-0 ring-1 ring-neutral-500/70'

function FirstGoalValue({ match, flow }: { match: PublicMatch; flow: MatchFlow }) {
  if (!flow.complete) return <span className="text-[var(--kv-text-subtle)]">–</span>
  const goal = flow.firstGoal
  if (!goal) return <span className="text-[13px] text-[var(--kv-text-subtle)]" data-tooltip="Mecz bez goli">0:0</span>
  const team = goalTeam(match, goal)
  return (
    <span className="inline-flex items-center justify-center gap-1.5 text-[15px] tabular-nums" data-tooltip={`${formatGoalMinute(goal)} ${goalScorerText(goal)} — ${team.name}`}>
      <CountryFlag fifaCode={team.fifa} countryName={team.name} className={SMALL_FLAG} />
      {formatGoalMinute(goal)}
    </span>
  )
}

function CountValue({ value, tone }: { value: number | null; tone: KvTone }) {
  if (value === null) return <span className="text-[var(--kv-text-subtle)]">–</span>
  return <span className={value > 0 ? KV_TONE_CLASS[tone] : 'text-[var(--kv-text-subtle)]'}>{value}</span>
}

function LateMinuteValue({ flow }: { flow: MatchFlow }) {
  if (!flow.late) return <span className="text-[var(--kv-text-subtle)]">–</span>
  const { goal, effect } = flow.late
  return (
    <span className={lateGained(effect) ? KV_TONE_CLASS.win : KV_TONE_CLASS.loss} data-tooltip={`${LATE_EFFECT_TITLES[effect]}: ${formatGoalMinute(goal)} ${goalScorerText(goal)}`}>
      {formatGoalMinute(goal)}
    </span>
  )
}

// Komórka przebiegu w wierszu meczu (komputer — kolumny, telefon — kolumna zmienna).
function flowCell(entry: MatchEntry, key: FlowColumnKey): ReactNode {
  const { flow, match } = entry
  if (!flow) return <span className="text-[var(--kv-text-subtle)]">–</span>
  switch (key) {
    case 'ht': return <HalftimeValue match={match} flow={flow} />
    case 'first': return <FirstGoalValue match={match} flow={flow} />
    case 'lead': return <CountValue value={flow.maxLead} tone="win" />
    case 'deficit': return <CountValue value={flow.maxDeficit} tone="loss" />
    case 'lateMin': return <LateMinuteValue flow={flow} />
    case 'turns': return flow.turns === null ? <span className="text-[var(--kv-text-subtle)]">–</span> : <span>{flow.turns}</span>
    case 'end': {
      const outcome = OUTCOME_LABELS[flow.outcome]
      return <span className={`text-[14px] ${KV_TONE_CLASS[outcome.tone]}`}>{outcome.label}{match.shootoutScore ? ' (karne)' : ''}</span>
    }
    case 'effect':
      return flow.late
        ? <span className={`text-[14px] ${lateGained(flow.late.effect) ? KV_TONE_CLASS.win : KV_TONE_CLASS.loss}`} data-tooltip={LATE_EFFECT_TITLES[flow.late.effect]}>{LATE_EFFECT_LABELS[flow.late.effect]}</span>
        : <span className="text-[var(--kv-text-subtle)]">–</span>
  }
}

// Wynik końcowy z perspektywy Polski w ramce (Wg wyniku): zielona — zwycięstwo, czerwona — porażka.
function ScoreLabel({ label, scored, conceded }: { label: string; scored: number; conceded: number }) {
  return (
    <span
      className="inline-flex min-w-[3rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-2 py-0.5 text-[15px] font-bold tabular-nums"
      style={{ borderColor: STATE_BORDER[stateOfDiff(scored - conceded)] }}
    >
      {label}
    </span>
  )
}

// Wyniki → Wg wyniku: ostatni mecz z tym wynikiem — data i rywal (mecz w dymku).
function LastMatchCell({ entry, active }: { entry: MatchEntry | null; active: boolean }) {
  if (!entry) return <span className="text-[var(--kv-text-subtle)] max-md:hidden">–</span>
  const { match } = entry
  const rival = teamNameFor(match, 'opponent') ?? `${match.homeTeamName} – ${match.awayTeamName}`
  return (
    <span className="flex min-w-0 items-center gap-2 max-md:hidden" style={{ width: LAST_COLUMN.width }} data-tooltip={matchTooltip(match)}>
      <span className="kv-chip inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
      <span className={`truncate text-[15px] ${active ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}>{rival}</span>
    </span>
  )
}

// Rozwinięty mecz (Wyniki): gol po golu — minuta, wynik po golu (gospodarz:gość, ramka — stan Polski), flaga drużyny,
// której zaliczono gol, strzelec (k. — z karnego, sam. — samobójczy); przerwa po golach do 45. minuty, koniec 90 minut
// przed golami dogrywki, na końcu karne. Na dole odnośnik do strony meczu.
function MatchFlowDetails({ match, flow, href, nested }: { match: PublicMatch; flow: MatchFlow; href: string; nested: boolean }) {
  const extraTime = EXTRA_TIME_RESULTS.has(match.resultType ?? '')
  const lines: ReactNode[] = []
  let halfShown = false
  let fullShown = !extraTime
  const marker = (key: string, label: string, home: number, away: number, state: ResultState) => (
    <div key={key} className="grid grid-cols-[3.5rem_3.25rem_minmax(0,1fr)] items-center gap-2 py-1 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] md:grid-cols-[4rem_3.5rem_minmax(0,1fr)]">
      <span />
      <span className="flex justify-center"><StateChip home={home} away={away} state={state} /></span>
      <span>{label}</span>
    </div>
  )
  const halfMarker = () => {
    if (halfShown || flow.htFor === null || flow.htAgainst === null || !flow.htState) return
    halfShown = true
    const [home, away] = homeAway(match, flow.htFor, flow.htAgainst)
    lines.push(marker('half', 'Przerwa', home, away, flow.htState))
  }
  let scoreFor = 0
  let scoreAgainst = 0
  for (const [index, goal] of flow.goals.entries()) {
    if (goal.minute !== null && goal.minute > 45) halfMarker()
    if (!fullShown && goal.minute !== null && goal.minute > 90) {
      fullShown = true
      const [home, away] = homeAway(match, scoreFor, scoreAgainst)
      lines.push(marker('full', 'Po 90 minutach — dogrywka', home, away, stateOfDiff(scoreFor - scoreAgainst)))
    }
    scoreFor = goal.scoreFor
    scoreAgainst = goal.scoreAgainst
    const [home, away] = homeAway(match, goal.scoreFor, goal.scoreAgainst)
    const team = goalTeam(match, goal)
    lines.push(
      <div key={`g${index}`} className="grid grid-cols-[3.5rem_3.25rem_minmax(0,1fr)] items-center gap-2 py-1 text-[14px] md:grid-cols-[4rem_3.5rem_minmax(0,1fr)]">
        <span className="text-right font-semibold tabular-nums text-[var(--kv-text-muted)]">{formatGoalMinute(goal)}</span>
        <span className="flex justify-center"><StateChip home={home} away={away} state={stateOfDiff(goal.scoreFor - goal.scoreAgainst)} /></span>
        <span className="flex min-w-0 items-center gap-2">
          <CountryFlag fifaCode={team.fifa} countryName={team.name} className={SMALL_FLAG} />
          <span className={`truncate ${goal.polish ? 'font-semibold text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}`}>
            <span className="max-md:hidden">{goalScorerText(goal)}</span>
            <span className="md:hidden">{goalScorerText(goal, true)}</span>
          </span>
        </span>
      </div>
    )
  }
  // Mecz bez goli — sam napis (bez przerwy i końca 90 minut z 0:0).
  if (flow.goals.length > 0) {
    halfMarker()
    if (!fullShown) {
      const [home, away] = homeAway(match, scoreFor, scoreAgainst)
      lines.push(marker('full', 'Po 90 minutach — dogrywka', home, away, stateOfDiff(scoreFor - scoreAgainst)))
    }
  }
  return (
    <div
      className={`border-t border-[var(--kv-row-border)] ${nested ? 'pl-6 md:pl-14' : 'pl-3 md:pl-8'} pr-2`}
      style={{ backgroundColor: 'var(--kv-row-bg)', backgroundImage: 'linear-gradient(var(--kv-marked-shade), var(--kv-marked-shade))' }}
    >
      <div className="max-w-[34rem] py-2">
        {flow.goals.length === 0 ? (
          <div className="py-1 text-[14px] text-[var(--kv-text-muted)]">{extraTime ? 'Bez goli — także w dogrywce.' : 'Mecz bez goli.'}</div>
        ) : null}
        {lines}
        {!flow.complete ? (
          <div className="py-1 text-[12px] text-[var(--kv-text-subtle)]">Gole w danych nie zgadzają się z wynikiem — przebieg niepełny.</div>
        ) : null}
        {match.shootoutScore ? (
          <div className="py-1 text-[14px] text-[var(--kv-text-muted)]">
            Rzuty karne <span className="font-bold tabular-nums text-[var(--kv-text)]">{match.shootoutScore}</span>
          </div>
        ) : null}
      </div>
      <KvExpansionLink href={href}>Strona meczu</KvExpansionLink>
    </div>
  )
}

// Wartość kolumny zmiennej (telefon) w wierszu meczu.
function entryCell(entry: MatchEntry, key: PhoneVariable): ReactNode {
  if (key !== null && key !== 'balance' && key !== 'shootout' && isFlowSortKey(key)) return flowCell(entry, key)
  switch (key) {
    case 'scored': return entry.scored ?? '–'
    case 'conceded': return entry.conceded ?? '–'
    case 'diff': return entry.diff === null ? '–' : <KvDiffValue value={entry.diff} />
    case 'attendance': return entry.attendance !== null ? formatNumber(entry.attendance) : '–'
    default: return null
  }
}

// Wartość kolumny zmiennej (telefon) w wierszu roku / dekady.
function groupCell(group: MatchGroup, key: PhoneVariable): ReactNode {
  switch (key) {
    case 'balance':
      return (
        <>
          <span className={KV_TONE_CLASS.win}>{group.wins}</span>-<span className={KV_TONE_CLASS.draw}>{group.draws}</span>-<span className={KV_TONE_CLASS.loss}>{group.losses}</span>
        </>
      )
    case 'matches': return group.matches
    case 'wins': return group.wins
    case 'draws': return group.draws
    case 'losses': return group.losses
    case 'scored': return group.scored
    case 'conceded': return group.conceded
    case 'diff': return <KvDiffValue value={group.scored - group.conceded} />
    case 'ppm': return formatPointsPerMatch(group.ppm)
    case 'last':
      return group.last ? (
        <span className="kv-chip inline-flex items-center rounded-md px-1.5 py-0.5 text-[12px] font-semibold tabular-nums" data-tooltip={matchTooltip(group.last.match)}>
          {formatDate(group.last.match.date)}
        </span>
      ) : '–'
    case 'attendance':
    case 'attAvg':
    case 'attSum':
    case 'attMax':
    case 'attMin': {
      const value = groupValue(group, key)
      return value !== null ? formatNumber(value) : '–'
    }
    default: return null
  }
}

function keyboardToggle(action: () => void) {
  return (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      action()
    }
  }
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

// Nazwy widoków (pasek „Pokaż” i pasek karty).
const MATCH_VIEW_LABELS: Record<View, string> = {
  none: 'Wszystkie',
  year: 'Wg lat',
  decade: 'Wg dekad',
  month: 'Wg miesięcy',
  weekday: 'Wg dni tygodnia',
  competition: 'Wg rozgrywek',
  venue: 'Dom / wyjazd',
  country: 'Wg krajów',
  stadium: 'Wg stadionów',
  extra: 'Dogrywki',
  penalties: 'Po karnych',
  walkovers: 'Walkowery',
  halftime: 'Do przerwy',
  firstgoal: 'Pierwszy gol',
  scores: 'Wg wyniku',
  comebacks: 'Odwrócone',
  blown: 'Roztrwonione',
  swings: 'Huśtawki',
  late: 'Końcówki',
}
// Pasek „Pokaż” zakładki Wyniki.
const RESULT_VIEW_OPTIONS: ReadonlyArray<{ key: View; label: string; title?: string }> = [
  { key: 'none', label: 'Wszystkie', title: 'Każdy mecz: wynik do przerwy, pierwszy gol, najwyższe prowadzenie i największa strata Polski. Wiersz rozwija się — gol po golu' },
  { key: 'halftime', label: 'Do przerwy', title: 'Mecze według wyniku do przerwy — prowadzenie, remis, strata — i jak się kończyły' },
  { key: 'firstgoal', label: 'Pierwszy gol', title: 'Mecze według tego, kto strzelił pierwszego gola, i jak się kończyły' },
  { key: 'comebacks', label: CHANGE_VIEW_LABEL, title: 'Mecze, w których zmieniał się wynik: odwrócone, roztrwonione, huśtawki, końcówki — wybór w pasku pod spodem' },
  { key: 'scores', label: 'Wg wyniku', title: 'Wyniki końcowe (gole Polski pierwsze): ile razy i kiedy ostatnio' },
  { key: 'extra', label: 'Dogrywki' },
  { key: 'penalties', label: 'Po karnych' },
  { key: 'walkovers', label: 'Walkowery' },
]
// Belka „Zmiany wyniku” (pod paskiem „Pokaż”).
const CHANGE_VIEW_OPTIONS: ReadonlyArray<{ key: View; label: string; title: string }> = [
  { key: 'comebacks', label: 'Odwrócone', title: 'Polska przegrywała, a nie przegrała — zwycięstwo albo remis' },
  { key: 'blown', label: 'Roztrwonione', title: 'Polska prowadziła, a nie wygrała — remis albo porażka' },
  { key: 'swings', label: 'Huśtawki', title: 'Mecze z co najmniej dwoma zwrotami — po pierwszym golu wynik choć raz się odwrócił (wyrównanie, ponowne prowadzenie…); od największej liczby zwrotów' },
  { key: 'late', label: 'Końcówki', title: `Gol od ${LATE_MINUTE}. minuty, który ustalił wynik — dał albo odebrał punkty` },
]
const RESULT_CHART_TITLES: Partial<Record<View, string>> = {
  halftime: 'słupki: jak kończyły się mecze po prowadzeniu, remisie i stracie do przerwy',
  firstgoal: 'słupki: jak kończyły się mecze, gdy pierwszego gola strzeliła Polska, rywal albo nikt',
  scores: 'siatka wyników: gole Polski × gole rywala, w komórce liczba meczów',
}
const RESULT_SPLIT_TITLES: Partial<Record<View, string>> = {
  halftime: 'Wynik do przerwy → jak skończył się mecz',
  firstgoal: 'Pierwszy gol → jak skończył się mecz',
}
const EMPTY_TOGGLE_LABEL = 'Z meczami bez kibiców'
const GT1_WORDS: Record<'country' | 'stadium', string> = { country: 'kraje', stadium: 'stadiony' }
const ATTENDANCE_CHART_TITLE = 'średnia liczba widzów na meczu w każdym roku / dekadzie (miejsce meczów — w pasku „Na wykresie”)'
// Okres słupka w opisach wykresu Meczów: rok / dekada albo miesiąc / dzień tygodnia (wszystkie lata razem).
const CHART_PERIOD_PHRASE: Record<MatchesChartGrouping, { each: string; bar: string }> = {
  year: { each: 'w każdym roku / dekadzie', bar: 'w roku / dekadzie' },
  decade: { each: 'w każdym roku / dekadzie', bar: 'w roku / dekadzie' },
  month: { each: 'w każdym miesiącu (wszystkie lata razem)', bar: 'w miesiącu (wszystkie lata razem)' },
  weekday: { each: 'w każdym dniu tygodnia (wszystkie lata razem)', bar: 'w dniu tygodnia (wszystkie lata razem)' },
}
const COMPETITION_CHART_TITLE = 'turnieje finałowe, eliminacje, baraże, Liga Narodów, towarzyskie — mecze (koło), Pkt/mecz albo bilans (wybór w pasku „Na wykresie”)'
const COMPETITION_CHART_SHOW_OPTIONS: ReadonlyArray<{ key: CompetitionChartShow; label: string; title: string }> = [
  { key: 'matches', label: 'Mecze', title: 'Koło: udział rozgrywek w meczach (bez walkowerów); zewnętrzny pierścień — zwycięstwa, remisy i porażki' },
  { key: 'ppm', label: 'Pkt/mecz', title: 'Słupki: punkty Polski na mecz w każdych rozgrywkach (3 za zwycięstwo, 1 za remis; karne = remis); przerywana linia — średnia wszystkich meczów' },
  { key: 'balance', label: 'Bilans', title: 'Słupki: zwycięstwa, remisy i porażki w procentach meczów każdych rozgrywek (karne = remis)' },
]
const matchesChartTitle = (grouping: MatchesChartGrouping) =>
  `mecze ${CHART_PERIOD_PHRASE[grouping].each} — bilans, zwycięstwa / porażki, Pkt/mecz albo rozgrywki (wybór w pasku „Na wykresie”)`
function matchesChartShowOptions(grouping: MatchesChartGrouping): ReadonlyArray<{ key: MatchesChartShow; label: string; title: string }> {
  const bar = CHART_PERIOD_PHRASE[grouping].bar
  // Lata / dekady — linia (zmiana w czasie); miesiące / dni tygodnia — słupki (kolejność stała, bez trendu).
  const ppmForm = grouping === 'year' || grouping === 'decade' ? 'przerywana linia' : 'słupki, przerywana linia'
  return [
    { key: 'balance', label: 'Bilans', title: `Słupek = mecze ${bar}, podzielony na zwycięstwa, remisy i porażki (karne = remis; bez walkowerów)` },
    { key: 'updown', label: 'Zwycięstwa / porażki', title: `Słupek od osi na środku: zwycięstwa ${bar} w górę, porażki w dół, remisy szare na środku osi (po połowie w obie strony; karne = remis)` },
    { key: 'ppm', label: 'Pkt/mecz', title: `Punkty Polski na mecz ${bar} (3 za zwycięstwo, 1 za remis; karne = remis); ${ppmForm} — średnia całej listy` },
    { key: 'competitions', label: 'Rozgrywki', title: `Słupek = mecze ${bar}, podzielony na turnieje finałowe MŚ / ME, eliminacje, baraże (MŚ, ME, Liga Narodów), Ligę Narodów, inne rozgrywki i towarzyskie — jak Wg rozgrywek → „MŚ i ME razem”` },
  ]
}

// Pasek „Na wykresie” (Frekwencja → Wg lat / Wg dekad · Wykres): skrót filtra „Miejsce rozegrania meczu” — jeden stan,
// więc wykres, tabela i ramka pokazują to samo (decyzja użytkownika 2026-12-09). Inny wybór w filtrze (np. sam
// Neutralny) — żaden przycisk nie świeci się, wykres pokazuje ten wybór.
type ChartVenue = 'home' | 'away' | 'all'
const CHART_VENUES: Record<ChartVenue, VenueType[]> = { home: ['HOME'], away: ['AWAY', 'NEUTRAL'], all: [] }
const CHART_VENUE_LABELS: Record<ChartVenue, string> = { home: 'Dom', away: 'Wyjazd i neutralny', all: 'Wszystkie mecze' }
const VENUE_FILTER_LABELS: Record<VenueType, string> = { HOME: 'Dom', AWAY: 'Wyjazd', NEUTRAL: 'Neutralny' }

function chartVenueOf(venue: readonly VenueType[]): ChartVenue | null {
  const key = [...venue].sort().join(',')
  if (key === '') return 'all'
  if (key === 'HOME') return 'home'
  if (key === 'AWAY,NEUTRAL') return 'away'
  return null
}

// Kolor słupków: zielony — sam dom, niebieski — bez domu (wyjazd / teren neutralny), szary — mecze z różnych miejsc.
function chartToneOf(venue: readonly VenueType[]): AttendanceChartTone {
  if (venue.length === 0) return 'all'
  if (venue.every((value) => value === 'HOME')) return 'home'
  return venue.includes('HOME') ? 'all' : 'away'
}

function chartSeriesOf(venue: readonly VenueType[]): string {
  const chartVenue = chartVenueOf(venue)
  if (chartVenue) return CHART_VENUE_LABELS[chartVenue]
  return (['HOME', 'AWAY', 'NEUTRAL'] as const).filter((value) => venue.includes(value)).map((value) => VENUE_FILTER_LABELS[value]).join(' i ')
}

// Mapa frekwencji: Dom — mapa województw (dzisiejsze województwo miasta meczu); Wyjazd, Neutralny, Wszystkie — mapa
// Europy i świata (dzisiejszy kraj miasta: Lipsk 1974 — Niemcy). Miara: średnio widzów na meczu (kwantyle — zasada map
// dla średnich).
const MAP_VENUE_TYPES: Record<Exclude<MapVenue, 'all'>, VenueType> = { home: 'HOME', away: 'AWAY', neutral: 'NEUTRAL' }
const MAP_TITLES: Record<Exclude<MapVenue, 'home'>, string> = {
  away: 'Mecze na wyjeździe',
  neutral: 'Mecze na terenie neutralnym',
  all: 'Wszystkie mecze',
}
const ATTENDANCE_MAP_TITLE = 'średnia liczba widzów na meczu: Dom — wg województw, Wyjazd, Neutralny i Wszystkie — wg krajów (wybór w pasku „Na mapie”)'
// Widok „Dom / wyjazd” sam dzieli mecze według miejsca — przyciski filtra miejsca nieaktywne (kraj, miasto, stadion działają).
const VENUE_VIEW_REASON = 'Widok „Dom / wyjazd” sam dzieli mecze według miejsca — tu Dom, Wyjazd i Neutralny nie zawężają listy (kraj, miasto i stadion — tak)'
const ATTENDANCE_METRIC: MapMetric = { label: 'Średnio widzów', format: formatNumber, integer: false }
const REGION_MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const CITY_WORDS = ['miasto', 'miasta', 'miast'] as const

const matchesLabel = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...REGION_MATCH_WORDS)}`

// Nazwy po liczbie meczów (malejąco), potem alfabetycznie — miasta w polu pod mapą.
function namesByCount(counts: Map<string, number>): string[] {
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pl')).map(([name]) => name)
}

// Obszar mapy z meczów (liczba widzów > 0 albo 0 z polem „Z meczami bez kibiców” — mecze listy Frekwencji).
function attendanceRegion(key: string, name: string, fifa: string | null, list: readonly PublicMatch[], rows: MapRow[], note?: string): MapRegion {
  let sum = 0
  let top: PublicMatch | null = null
  const cities = new Map<string, number>()
  for (const match of list) {
    sum += match.attendance ?? 0
    if (!top || (match.attendance ?? 0) > (top.attendance ?? 0)) top = match
    if (match.venueCityName) cities.set(match.venueCityName, (cities.get(match.venueCityName) ?? 0) + 1)
  }
  const average = list.length ? Math.round(sum / list.length) : null
  return {
    key,
    name,
    fifa,
    value: average,
    summary: `${matchesLabel(list.length)} · rekord ${formatNumber(top?.attendance ?? 0)}`,
    names: namesByCount(cities),
    note,
    tiles: [
      ['Mecze', formatNumber(list.length), null],
      ['Średnio', average !== null ? formatNumber(average) : '–', 'Średnia liczba widzów na meczu'],
      ['Rekord', formatNumber(top?.attendance ?? 0), top ? matchTooltip(top) : null],
    ],
    rows,
  }
}

// Mapa Meczów: miara obu map — liczba meczów (naturalne przerwy).
const MATCH_MAP_METRIC: MapMetric = { label: 'Mecze', format: formatNumber, integer: true }
const MATCH_MAP_SHOW_OPTIONS: ReadonlyArray<{ key: MatchMapShow; label: string; title: string }> = [
  { key: 'rivals', label: 'Rywale', title: 'Kraje, z którymi grała Polska — liczba meczów i bilans (dawne państwa u następców, np. ZSRR → Rosja; bez walkowerów)' },
  { key: 'venues', label: 'Miejsca meczów', title: 'Kraje, w których grała Polska — liczba meczów (dzisiejsze granice; bez walkowerów); Polska — mecze u siebie' },
]
const MATCH_MAP_TITLE = 'z kim i gdzie grała Polska (dzisiejsze granice) — wybór w pasku „Na mapie”'
// Napisy mapy według paska „Na mapie”.
const MATCH_MAP_TEXTS: Record<MatchMapShow, { title: string; listTitle: string; offMapTitle: string; offMapNote: string; empty: string; ariaLabel: string }> = {
  rivals: {
    title: 'Z kim grała Polska',
    listTitle: 'Rywale',
    offMapTitle: 'Rywale, których nie ma na mapie',
    offMapNote: 'Kraj bez następcy i bez kształtu na dzisiejszej mapie — liczony osobno',
    empty: 'Polska nie grała z tym krajem',
    ariaLabel: 'Mapa krajów, z którymi grała Polska',
  },
  venues: {
    title: 'Gdzie grała Polska',
    listTitle: 'Kraje',
    offMapTitle: 'Kraje, których nie ma na mapie',
    offMapNote: 'Kraj meczu bez kształtu na dzisiejszej mapie — liczony osobno',
    empty: 'Polska nie grała w tym kraju',
    ariaLabel: 'Mapa krajów, w których grała Polska',
  },
}

// Rozgrywki meczu w liście kraju na mapie — krótko (kolumna ~7 rem): MŚ / ME (turniej), eliminacje, baraże, Liga Narodów,
// towarzyski; inne — nazwa.
function competitionShortOf(match: PublicMatch): string {
  const key = match.competitionKey
  if (key === 'WORLD_CUP' || key === 'EURO') {
    const name = key === 'WORLD_CUP' ? 'MŚ' : 'ME'
    return match.stageKey === 'QUALIFIERS' ? `eliminacje ${name}` : match.stageKey === 'PLAYOFFS' ? `baraże ${name}` : name
  }
  if (key === 'NATIONS_LEAGUE') return match.stageKey === 'PLAYOFFS' ? 'baraże LN' : 'Liga Narodów'
  if (key === 'FRIENDLY') return 'towarzyski'
  return match.competitionName || 'inne'
}

// Miasta kraju w dymku kafelka „Miasta” (szczegóły kraju na mapie Meczów): od największej liczby meczów, najwyżej 10.
const CITY_LIST_MAX = 10
function cityList(cities: Map<string, number>): string | null {
  if (cities.size === 0) return null
  const names = namesByCount(cities)
  const shown = names.slice(0, CITY_LIST_MAX).map((name) => `${name} (${cities.get(name)})`).join(', ')
  return names.length > CITY_LIST_MAX ? `${shown} i jeszcze ${names.length - CITY_LIST_MAX}` : shown
}

// Kraj na mapie miejsc meczów — z grupy „Wg krajów” (te same liczby co grupy tabeli: bez walkowerów, karne = remis).
// Lista: mecze od najnowszego; w polu pod mapą miasta od największej liczby meczów, dawne państwa w dopisku. Szczegóły
// kraju: Mecze · Miasta · Pierwszy mecz (bez bilansu — patrz `MatchMapShow`).
function venueMapRegion(group: MatchGroup, rowOf: (match: PublicMatch) => MapRow): MapRegion {
  const played = group.entries.filter((entry) => entry.number !== null).map((entry) => entry.match)
  const byDate = group.entries.map((entry) => entry.match).sort((a, b) => dateValue(b) - dateValue(a))
  let first: PublicMatch | null = null
  let last: PublicMatch | null = null
  const cities = new Map<string, number>()
  for (const match of played) {
    if (!first || dateValue(match) < dateValue(first)) first = match
    if (!last || dateValue(match) > dateValue(last)) last = match
  }
  for (const match of byDate) {
    if (match.venueCityName) cities.set(match.venueCityName, (cities.get(match.venueCityName) ?? 0) + 1)
  }
  const historical = [...new Set(byDate.map((match) => match.venueCountryName).filter((name): name is string => Boolean(name) && name !== group.label))]
  const years = first && last ? (first.year === last.year ? String(first.year) : `${first.year}–${last.year}`) : null
  return {
    key: group.key,
    name: group.label,
    fifa: group.flag?.fifa ?? null,
    value: group.matches || null,
    summary: [matchesLabel(group.matches), years].filter(Boolean).join(' · '),
    names: namesByCount(cities),
    note: historical.length ? `W tym mecze w: ${historical.join(', ')}` : undefined,
    tiles: [
      ['Mecze', formatNumber(group.matches), null],
      ['Miasta', formatNumber(cities.size), cityList(cities)],
      ['Pierwszy mecz', first ? String(first.year) : '–', first ? `${matchTooltip(first)}${last && last !== first ? `; ostatni: ${formatDate(last.date)}` : ''}` : null],
    ],
    rows: byDate.map(rowOf),
  }
}

// Kraj na mapie rywali — rywal jak w karcie Kraje (`opponentSuccessor*`: dawne państwa u następcy). Liczby jak w grupach
// tabeli (bez walkowerów, karne = remis; walkowery są na liście meczów). Mecz bez kraju rywala — pominięty. Szczegóły:
// Mecze · Bilans (bramki w dymku) · Pkt/mecz; w polu pod mapą bilans.
function rivalMapRegions(entries: readonly MatchEntry[], rowOf: (match: PublicMatch) => MapRow): MapRegion[] {
  const byId = new Map<string, { name: string; fifa: string | null; list: PublicMatch[] }>()
  for (const { match } of entries) {
    const id = match.opponentSuccessorId
    if (!id) continue
    const bucket = byId.get(id)
    if (bucket) bucket.list.push(match)
    else byId.set(id, { name: match.opponentSuccessorName ?? match.opponentCountryName ?? '—', fifa: match.opponentSuccessorFifa, list: [match] })
  }
  return [...byId.entries()].map(([id, { name, fifa, list }]) => {
    const stats = polandResultStats(list)
    const decided = stats.wins + stats.draws + stats.losses
    const ppm = decided ? (3 * stats.wins + stats.draws) / decided : null
    const byDate = [...list].sort((a, b) => dateValue(b) - dateValue(a))
    const played = byDate.filter((match) => match.resultType !== 'WALKOVER')
    const first = played.at(-1) ?? null
    const last = played[0] ?? null
    const years = first && last ? (first.year === last.year ? String(first.year) : `${first.year}–${last.year}`) : null
    const historical = [...new Set(list.map((match) => match.opponentCountryName).filter((other): other is string => Boolean(other) && other !== name))]
    const balance = `${stats.wins}-${stats.draws}-${stats.losses}`
    return {
      key: `rival-${id}`,
      name,
      fifa,
      value: stats.totalMatches || null,
      basis: decided ? `bilans ${balance}${ppm === null ? '' : ` · ${ppm.toFixed(2).replace('.', ',')} pkt/mecz`}` : null,
      summary: [matchesLabel(stats.totalMatches), years].filter(Boolean).join(' · '),
      names: [],
      note: historical.length ? `W tym mecze z: ${historical.join(', ')}` : undefined,
      tiles: [
        ['Mecze', formatNumber(stats.totalMatches), first ? `Pierwszy: ${matchTooltip(first)}` : null],
        ['Bilans', decided ? balance : '–', decided ? `Zwycięstwa ${stats.wins}, remisy ${stats.draws}, porażki ${stats.losses}; bramki ${stats.goalsScored}:${stats.goalsConceded}` : null],
        ['Pkt/mecz', ppm === null ? '–' : ppm.toFixed(2).replace('.', ','), null],
      ],
      rows: byDate.map(rowOf),
    }
  })
}

const POLAND_MAP_LOADING = () => (
  <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
    Wczytywanie mapy…
  </div>
)
const KvPolandMap = dynamic(() => import('@/components/kadra-v2/KvPolandMap'), { ssr: false, loading: POLAND_MAP_LOADING })
const KvWorldMap = dynamic(() => import('@/components/kadra-v2/KvWorldMap'), { ssr: false, loading: POLAND_MAP_LOADING })

// Wykres frekwencji — ładowany dopiero po wybraniu formy „Wykres”.
const AttendanceChart = dynamic(() => import('@/components/matches/AttendanceChart'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie wykresu…
    </div>
  ),
})

// Wykres Wg rozgrywek (koło meczów, słupki Pkt/mecz i bilansu) — ładowany dopiero po wybraniu formy „Wykres”.
const CompetitionChart = dynamic(() => import('@/components/matches/CompetitionChart'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[18rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie wykresu…
    </div>
  ),
})

// Wykresy Wyników (słupki 100% Z / R / P, siatka wyników) — ładowane dopiero po wybraniu formy „Wykres”.
const RESULTS_CHART_LOADING = () => (
  <div className="flex h-[18rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
    Wczytywanie wykresu…
  </div>
)
const ResultSplitChart = dynamic(() => import('@/components/matches/ResultsCharts').then((module) => module.ResultSplitChart), { ssr: false, loading: RESULTS_CHART_LOADING })
const ScoreGridChart = dynamic(() => import('@/components/matches/ResultsCharts').then((module) => module.ScoreGridChart), { ssr: false, loading: RESULTS_CHART_LOADING })

// Wykres Meczów (Bilans / Zwycięstwa / porażki / Pkt/mecz / Rozgrywki) — ładowany dopiero po wybraniu formy „Wykres”.
const MatchesChart = dynamic(() => import('@/components/matches/MatchesChart'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie wykresu…
    </div>
  ),
})

export default function PublicMatchesV2({
  version,
  initialSearch,
  basePath = '/matches',
}: {
  version: number
  initialSearch: string
  basePath?: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch))
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [visibleCount, setVisibleCount] = useState(KV_PAGE_SIZE)
  const desktop = useKvDesktop()

  const { data, error } = usePublicDatasets(CATALOG, version)
  const matches = useMemo(() => (data ? decodeMatchCatalog(data['match-catalog']) : []), [data])
  const matchNumbers = useMemo(() => buildMatchNumbers(matches), [matches])
  // Ludzie okresu (Wg lat / Wg dekad → Strzelcy, Występy, Bramkarze): zbiór zawodników dopiero przy tych widokach
  // (ten sam co karta Piłkarze), razem z katalogiem tej samej wersji.
  const wantsPlayers = ui.mode !== 'upcoming' && ui.tab === 'matches' && ui.as !== 'chart' && (ui.view === 'year' || ui.view === 'decade')
    && (ui.gshow === 'scorers' || ui.gshow === 'apps' || ui.gshow === 'keepers')
  const playersState = usePublicDatasets(PLAYER_DATASETS, version, wantsPlayers)
  const playerIndex = useMemo(
    () => (playersState.data ? indexPlayerFacts(playersState.data['players-poland'], decodeMatchCatalog(playersState.data['match-catalog'])) : null),
    [playersState.data]
  )
  // Rozwinięte okresy z pełną listą osób („Pokaż wszystkich”).
  const [fullGroups, setFullGroups] = useState<Set<string>>(() => new Set())
  // Wyniki: przebiegi meczów (zbiór „podsumowanie meczu”) — dopiero na tej zakładce, z katalogiem tej samej wersji.
  const wantsSummary = ui.mode !== 'upcoming' && ui.tab === 'results'
  const summaryState = usePublicDatasets(SUMMARY_DATASETS, version, wantsSummary)
  const flows = useMemo<ReadonlyMap<number, MatchFlow>>(
    () => (summaryState.data ? matchFlows(decodeMatchCatalog(summaryState.data['match-catalog']), decodeMatchSummary(summaryState.data['match-summary'])) : NO_FLOWS),
    [summaryState.data]
  )
  // Wyniki: rozwinięty mecz (gol po golu) — jeden naraz.
  const [openMatch, setOpenMatch] = useState<number | null>(null)

  // Filtr miejsca sprzed wejścia na wykres Frekwencji: „na start Dom” i pasek „Na wykresie” zmieniają filtr tylko na czas
  // wykresu — po wyjściu (ikonka tabeli, inny widok, zakładka, tryb) wraca poprzedni filtr (decyzja użytkownika
  // 2026-12-09). Kliknięcie słupka zostawia filtr — tabela pokazuje to, z czego policzono słupek. Mapa filtra nie zmienia.
  const venueBeforeForm = useRef<VenueType[] | null>(null)

  useEffect(() => {
    const onPopState = () => {
      venueBeforeForm.current = null
      setUi(parseUiState(window.location.search))
    }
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

  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp]
  )

  const playedMatches = useMemo(() => matches.filter((match) => match.status !== 'SCHEDULED'), [matches])
  const upcomingMatches = useMemo(() => matches.filter((match) => match.status === 'SCHEDULED'), [matches])
  const upcoming = ui.mode === 'upcoming'
  const modeMatches = upcoming ? upcomingMatches : playedMatches

  // Frekwencja i Wyniki tylko w trybie Rozegrane; widok spoza zakładki (np. ?view=extra na Frekwencji) = Wszystkie.
  const tab: Tab = upcoming ? 'matches' : ui.tab
  const attendanceTab = tab === 'attendance'
  const resultsTab = tab === 'results'
  const view: View = upcoming ? 'none' : TAB_VIEWS[tab].includes(ui.view) ? ui.view : 'none'
  // Frekwencja → Dom / wyjazd: przyciski filtra miejsca nieaktywne (widok sam dzieli mecze według miejsca) — wybór
  // zostaje w adresie i wraca w innym widoku, ale tu nie zawęża meczów, pigułek ani licznika filtrów.
  const venueTypeOff = attendanceTab && view === 'venue'
  const appliedFilters = useMemo<MatchFilterState>(
    () => (venueTypeOff && filters.venue.length ? { ...filters, venue: [] } : filters),
    [venueTypeOff, filters]
  )

  const filterOptions = useMemo(() => buildMatchFilterOptions(modeMatches, appliedFilters, 'poland'), [modeMatches, appliedFilters])
  const allowed = useMemo(() => allowedMatches(matches, appliedFilters, 'poland'), [matches, appliedFilters])
  const withEmpty = attendanceTab && ui.empty
  // Zakładka Frekwencja: mecze z liczbą widzów. Wyniki: widok-podzbiór (Dogrywki / Po karnych / Walkowery), mecze
  // z przebiegiem (Wszystkie, Do przerwy, Pierwszy gol) i jego rodzaj (Odwrócone, Roztrwonione, Huśtawki, Końcówki), Wg wyniku —
  // mecze z wynikiem (bez walkowerów).
  const subset = useMemo(() => listSubset(tab, view, withEmpty, flows), [tab, view, withEmpty, flows])
  // Wyniki: widok liczony z przebiegów — do wczytania zbioru zamiast listy komunikat.
  const flowsPending = resultsTab && FLOW_SUBSET[view] !== undefined && !summaryState.data

  // Szukaj: rywal albo miasto meczu.
  const searched = useMemo(() => {
    const q = normalizeText(ui.q.trim())
    return modeMatches.filter((match) => {
      if (allowed[match.idx] !== 1) return false
      if (!q) return true
      const opponent = teamNameFor(match, 'opponent') ?? `${match.homeTeamName} ${match.awayTeamName}`
      return normalizeText(opponent).includes(q) || normalizeText(match.venueCityName ?? '').includes(q) || normalizeText(match.venueStadiumName ?? '').includes(q)
    })
  }, [modeMatches, allowed, ui.q])
  // Wg krajów / Wg stadionów z polem „>1”: bez krajów / stadionów z jednym meczem (lista, grupy i ramka zgodne).
  const namedGrouping = attendanceTab && (view === 'country' || view === 'stadium') ? view : null
  const singlesOff = namedGrouping !== null && ui.gt1
  const filtered = useMemo(() => {
    const base = subset ? searched.filter(subset) : searched
    if (!singlesOff || !namedGrouping) return base
    const keyOf = namedGrouping === 'country' ? countryKeyOf : stadiumKeyOf
    const counts = new Map<string, number>()
    for (const match of base) counts.set(keyOf(match), (counts.get(keyOf(match)) ?? 0) + 1)
    return base.filter((match) => (counts.get(keyOf(match)) ?? 0) > 1)
  }, [searched, subset, singlesOff, namedGrouping])

  // Ramka statystyk: rozegrane mecze w zakresie filtrów (także w trybie Najbliższe).
  const headerStats = useMemo(() => {
    const q = normalizeText(ui.q.trim())
    const scope = playedMatches.filter((match) => {
      if (allowed[match.idx] !== 1) return false
      if (!q) return true
      const opponent = teamNameFor(match, 'opponent') ?? `${match.homeTeamName} ${match.awayTeamName}`
      return normalizeText(opponent).includes(q) || normalizeText(match.venueCityName ?? '').includes(q)
    })
    return polandGlobalStats(scope)
  }, [playedMatches, allowed, ui.q])

  // Frekwencja: ramka (Mecze · Średnio · Rekord) z meczów listy i liczba meczów bez kibiców poza listą.
  const attendanceStats = useMemo(() => {
    if (!attendanceTab) return null
    let sum = 0
    let record: PublicMatch | null = null
    for (const match of filtered) {
      sum += match.attendance ?? 0
      if (!record || (match.attendance ?? 0) > (record.attendance ?? 0)) record = match
    }
    const hiddenEmpty = withEmpty ? 0 : searched.filter((match) => match.attendance === 0 && match.resultType !== 'WALKOVER').length
    return { count: filtered.length, average: filtered.length ? Math.round(sum / filtered.length) : null, record, hiddenEmpty }
  }, [attendanceTab, filtered, searched, withEmpty])

  // Ramka pasuje do widoku (zasada użytkownika 2026-12-10): widok może mieć własne trzy liczby, jeśli mówią coś o tym,
  // co pokazuje; inaczej — liczby widoku Wszystkie. Widoki-podzbiory (Dogrywki / Po karnych / Walkowery): liczby
  // z meczów listy, jak na innych kartach (np. Piłkarze → Karne → Dogrywki). Grupy z własną ramką — `viewStats` niżej.
  const subsetStats = useMemo(() => {
    if (attendanceTab || upcoming) return null
    if (view === 'extra') return { kind: 'extra' as const, ...polandGlobalStats(filtered) }
    if (view === 'penalties') {
      let won = 0
      let lost = 0
      for (const match of filtered) {
        if (match.homeShootoutGoals === null || match.awayShootoutGoals === null || match.polandSide === 0) continue
        const own = match.polandSide === 1 ? match.homeShootoutGoals : match.awayShootoutGoals
        const other = match.polandSide === 1 ? match.awayShootoutGoals : match.homeShootoutGoals
        if (own > other) won += 1
        else if (own < other) lost += 1
      }
      return { kind: 'penalties' as const, matches: filtered.length, won, lost }
    }
    if (view === 'walkovers') {
      const won = filtered.filter((match) => match.walkoverWinnerSide !== 0 && match.walkoverWinnerSide === match.polandSide).length
      const lost = filtered.filter((match) => match.walkoverWinnerSide !== 0 && match.walkoverWinnerSide !== match.polandSide).length
      return { kind: 'walkovers' as const, matches: filtered.length, won, lost }
    }
    return null
  }, [attendanceTab, upcoming, view, filtered])

  // Wyniki — trzy liczby widoku (z meczów listy: te same filtry i szukaj). Dogrywki / Po karnych / Walkowery —
  // `subsetStats`.
  const resultsStats = useMemo<CardStats | null>(() => {
    if (!resultsTab || upcoming) return null
    const listFlows = filtered.flatMap((match) => {
      const flow = flows.get(match.idx)
      return flow ? [flow] : []
    })
    const share = (part: number, whole: number) => (whole ? `${Math.round((100 * part) / whole)}%` : '–')
    const matchesText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...MATCH_WORDS)}`
    if (view === 'none') {
      return [
        { value: formatNumber(listFlows.length), label: 'Mecze', title: 'Rozegrane mecze z przebiegiem (gole po kolei; bez walkowerów)', filters: 'applied' },
        { value: formatNumber(listFlows.filter((flow) => flow.comeback).length), label: 'Odwrócone', title: 'Polska przegrywała, a nie przegrała (zwycięstwo albo remis) — widok Odwrócone', filters: 'applied' },
        { value: formatNumber(listFlows.filter((flow) => flow.blown).length), label: 'Roztrwonione', title: 'Polska prowadziła, a nie wygrała (remis albo porażka) — widok Roztrwonione', filters: 'applied' },
      ]
    }
    if (view === 'halftime') {
      const lead = flowBalance(listFlows.filter((flow) => flow.htState === 'lead'))
      const trail = flowBalance(listFlows.filter((flow) => flow.htState === 'trail'))
      return [
        { value: formatNumber(listFlows.length), label: 'Mecze', title: 'Mecze z wynikiem do przerwy (bez walkowerów)', filters: 'applied' },
        { value: share(lead.wins, lead.matches), label: 'Utrzymane prowadzenie', title: `Polska prowadziła do przerwy i wygrała: ${lead.wins} z ${matchesText(lead.matches)} (remisy ${lead.draws}, porażki ${lead.losses})`, filters: 'applied' },
        { value: share(trail.wins + trail.draws, trail.matches), label: 'Odrobiona strata', title: `Polska przegrywała do przerwy i nie przegrała: ${trail.wins + trail.draws} z ${matchesText(trail.matches)} (zwycięstwa ${trail.wins}, remisy ${trail.draws})`, filters: 'applied' },
      ]
    }
    if (view === 'firstgoal') {
      const poland = flowBalance(listFlows.filter((flow) => firstGoalSide(flow) === 'poland'))
      const rival = flowBalance(listFlows.filter((flow) => firstGoalSide(flow) === 'rival'))
      return [
        { value: formatNumber(poland.matches), label: 'Polska pierwsza', title: `Mecze, w których pierwszego gola strzeliła Polska (także samobójczy rywala): ${matchesText(poland.matches)} z ${formatNumber(listFlows.length)}`, filters: 'applied' },
        { value: share(poland.wins, poland.matches), label: 'Wygrane po 1:0', title: `Polska strzeliła pierwsza i wygrała: ${poland.wins} z ${matchesText(poland.matches)} (remisy ${poland.draws}, porażki ${poland.losses})`, filters: 'applied' },
        { value: share(rival.wins, rival.matches), label: 'Wygrane po 0:1', title: `Rywal strzelił pierwszy, a Polska wygrała: ${rival.wins} z ${matchesText(rival.matches)} (remisy ${rival.draws}, porażki ${rival.losses})`, filters: 'applied' },
      ]
    }
    if (view === 'comebacks') {
      const balance = flowBalance(listFlows)
      return [
        { value: formatNumber(balance.matches), label: 'Odwrócone', title: 'Mecze, w których Polska przegrywała, a nie przegrała', filters: 'applied' },
        { value: formatNumber(balance.wins), label: 'Wygrane', title: 'Polska przegrywała i wygrała', filters: 'applied' },
        { value: formatNumber(balance.draws), label: 'Remisy', title: 'Polska przegrywała i zremisowała (także po karnych)', filters: 'applied' },
      ]
    }
    if (view === 'blown') {
      const balance = flowBalance(listFlows)
      return [
        { value: formatNumber(balance.matches), label: 'Roztrwonione', title: 'Mecze, w których Polska prowadziła, a nie wygrała', filters: 'applied' },
        { value: formatNumber(balance.losses), label: 'Porażki', title: 'Polska prowadziła i przegrała', filters: 'applied' },
        { value: formatNumber(balance.draws), label: 'Remisy', title: 'Polska prowadziła i zremisowała (także po karnych)', filters: 'applied' },
      ]
    }
    if (view === 'swings') {
      const balance = flowBalance(listFlows)
      // Rekord — najwięcej zwrotów; przy kilku meczach z tą samą liczbą w dymku najnowszy i ile jeszcze.
      let record: PublicMatch | null = null
      let recordTurns = 0
      let recordCount = 0
      for (const match of filtered) {
        const turns = flows.get(match.idx)?.turns ?? 0
        if (turns > recordTurns) {
          record = match
          recordTurns = turns
          recordCount = 1
        } else if (record && turns === recordTurns) {
          recordCount += 1
          if (dateValue(match) > dateValue(record)) record = match
        }
      }
      const recordTitle = record
        ? `Najwięcej zwrotów w meczu: ${recordTurns} — ${record.homeTeamName} – ${record.awayTeamName} ${goalsOfSide(record, 1)}:${goalsOfSide(record, 2)}, ${formatDate(record.date)}${recordCount > 1 ? `; tyle samo — jeszcze ${matchesText(recordCount - 1)}` : ''}`
        : 'Najwięcej zwrotów w meczu'
      return [
        { value: formatNumber(balance.matches), label: 'Huśtawki', title: 'Mecze z co najmniej dwoma zwrotami — po pierwszym golu wynik choć raz się odwrócił', filters: 'applied' },
        { value: record ? formatNumber(recordTurns) : '–', label: 'Rekord', title: recordTitle, filters: 'applied' },
        { value: `${balance.wins}-${balance.draws}-${balance.losses}`, label: 'Z-R-P', title: 'Zwycięstwa – remisy – porażki w huśtawkach (karne = remis)', filters: 'applied' },
      ]
    }
    if (view === 'late') {
      const gained = listFlows.filter((flow) => flow.late && lateGained(flow.late.effect)).length
      return [
        { value: formatNumber(listFlows.length), label: 'Końcówki', title: `Mecze, w których gol od ${LATE_MINUTE}. minuty ustalił wynik`, filters: 'applied' },
        { value: formatNumber(gained), label: 'Zyskane', title: 'Gol Polski dał zwycięstwo (przy remisie) albo remis (przy porażce)', filters: 'applied' },
        { value: formatNumber(listFlows.length - gained), label: 'Stracone', title: 'Gol rywala odebrał zwycięstwo (remis) albo dał mu zwycięstwo (porażka przy remisie)', filters: 'applied' },
      ]
    }
    if (view === 'scores') {
      const counts = new Map<string, { count: number; scored: number; conceded: number }>()
      let biggest: PublicMatch | null = null
      let biggestDiff = 0
      for (const match of filtered) {
        if (match.polandSide === 0 || match.resultType === 'WALKOVER') continue
        const scored = goalsOfSide(match, match.polandSide)
        const conceded = goalsOfSide(match, otherSide(match.polandSide))
        const key = `${scored}:${conceded}`
        const item = counts.get(key) ?? { count: 0, scored, conceded }
        item.count += 1
        counts.set(key, item)
        const diff = scored - conceded
        if (diff > biggestDiff || (biggest && diff === biggestDiff && scored > goalsOfSide(biggest, biggest.polandSide))) {
          biggest = match
          biggestDiff = diff
        }
      }
      const top = [...counts.entries()].sort((a, b) => b[1].count - a[1].count || (b[1].scored - b[1].conceded) - (a[1].scored - a[1].conceded))[0]
      const biggestScore = biggest ? `${goalsOfSide(biggest, biggest.polandSide)}:${goalsOfSide(biggest, otherSide(biggest.polandSide))}` : '–'
      return [
        { value: formatNumber(counts.size), label: 'Różne wyniki', title: 'Różne wyniki końcowe meczów z listy (gole Polski pierwsze)', filters: 'applied' },
        { value: top ? top[0] : '–', label: 'Najczęstszy', title: top ? `Najczęstszy wynik: ${top[0]} — ${matchesText(top[1].count)}` : 'Najczęstszy wynik', filters: 'applied' },
        { value: biggestScore, label: 'Najwyższe zwycięstwo', title: biggest ? `Najwyższe zwycięstwo: ${matchTooltip(biggest)}` : 'Najwyższe zwycięstwo', filters: 'applied' },
      ]
    }
    return null
  }, [resultsTab, upcoming, view, filtered, flows])

  // Ramki widoków grupujących (decyzje użytkownika 2026-12-10): Mecze → Wg rozgrywek — O stawkę · Towarzyskie · Wielkie
  // turnieje (liczby meczów jak w wierszach, bilans w dymku); Frekwencja → Dom / wyjazd — trzy średnie obok siebie;
  // Wg krajów — Kraje · Średnio · Rekord; Wg stadionów — Stadiony · W Polsce · Za granicą (dzisiejsze granice, jak mapa).
  // Pozostałe widoki grupujące (lata, dekady) — ramka widoku Wszystkie.
  const viewStats = useMemo<CardStats | null>(() => {
    if (upcoming) return null
    if (!attendanceTab && view === 'competition') {
      const balance = (list: readonly PublicMatch[], what: string) => {
        const stats = polandResultStats(list)
        return {
          value: formatNumber(stats.totalMatches),
          title: `${what}: ${formatNumber(stats.totalMatches)} ${pluralPl(stats.totalMatches, ...MATCH_WORDS)}, bilans ${stats.wins}-${stats.draws}-${stats.losses} (Z-R-P), bramki ${stats.goalsScored}-${stats.goalsConceded}`,
          filters: 'applied' as const,
        }
      }
      const friendly = filtered.filter((match) => match.competitionKey === 'FRIENDLY')
      const competitive = filtered.filter((match) => match.competitionKey !== 'FRIENDLY')
      const tournaments = filtered.filter((match) => (match.competitionKey === 'WORLD_CUP' || match.competitionKey === 'EURO') && match.stageKey === 'TOURNAMENT')
      return [
        { label: 'O stawkę', ...balance(competitive, 'Mecze o stawkę (wszystkie poza towarzyskimi)') },
        { label: 'Towarzyskie', ...balance(friendly, 'Mecze towarzyskie') },
        { label: 'Wielkie turnieje', ...balance(tournaments, 'Mecze w turniejach finałowych MŚ i ME') },
      ]
    }
    if (!attendanceTab) return null
    if (view === 'venue') {
      const averageOf = (venue: VenueType, label: string, what: string) => {
        const list = filtered.filter((match) => match.polandVenue === venue)
        const sum = list.reduce((total, match) => total + (match.attendance ?? 0), 0)
        return {
          value: list.length ? formatNumber(Math.round(sum / list.length)) : '–',
          label,
          title: `Średnia liczba widzów na meczach ${what} — z ${formatNumber(list.length)} ${pluralPl(list.length, 'meczu', 'meczów', 'meczów')}`,
          filters: 'applied' as const,
        }
      }
      return [averageOf('HOME', 'Dom', 'u siebie'), averageOf('AWAY', 'Wyjazd', 'na wyjeździe'), averageOf('NEUTRAL', 'Neutralny', 'na terenie neutralnym')]
    }
    if (view === 'country' && attendanceStats) {
      const countries = new Set(filtered.map(countryKeyOf)).size
      const record = attendanceStats.record
      return [
        { value: formatNumber(countries), label: 'Kraje', title: 'Kraje rozegrania meczów z listy (dzisiejsze granice, jak na mapie)', filters: 'applied' },
        { value: attendanceStats.average !== null ? formatNumber(attendanceStats.average) : '–', label: 'Średnio', title: 'Średnia liczba widzów na meczu', filters: 'applied' },
        { value: record?.attendance ? formatNumber(record.attendance) : '–', label: 'Rekord', title: record ? `Najwięcej widzów: ${matchTooltip(record)}` : 'Najwięcej widzów na jednym meczu', filters: 'applied' },
      ]
    }
    if (view === 'stadium') {
      const home = new Set<string>()
      const abroad = new Set<string>()
      for (const match of filtered) (match.venueTodayCountryFifa === 'POL' ? home : abroad).add(stadiumKeyOf(match))
      return [
        { value: formatNumber(home.size + abroad.size), label: 'Stadiony', title: 'Stadiony meczów z listy', filters: 'applied' },
        { value: formatNumber(home.size), label: 'W Polsce', title: 'Stadiony w dzisiejszych granicach Polski', filters: 'applied' },
        { value: formatNumber(abroad.size), label: 'Za granicą', title: 'Stadiony poza dzisiejszymi granicami Polski', filters: 'applied' },
      ]
    }
    return null
  }, [upcoming, attendanceTab, view, filtered, attendanceStats])

  const grouping: Grouping = view === 'extra' || view === 'penalties' || view === 'walkovers' || isFlowListView(view) ? 'none' : view
  const cycleGrouping: CycleGrouping | null = isCycleGrouping(grouping) ? grouping : null
  const resultGrouping: ResultGrouping | null = isResultGrouping(grouping) ? grouping : null
  // Wg lat / Wg dekad → „W tabeli”: ludzie okresu zamiast bilansu (tylko zakładka Mecze).
  const peopleShow: PeopleShow | null = !attendanceTab && (grouping === 'year' || grouping === 'decade') && ui.gshow !== 'balance' ? ui.gshow : null
  const listView: ListView = attendanceTab
    ? 'attendance'
    : view === 'extra' || view === 'penalties' || view === 'walkovers' || isFlowListView(view) ? view : resultsTab ? 'flow' : 'none'
  const listColumns = LIST_COLUMNS[listView]
  // Wykres: Mecze i Frekwencja → Wg lat (tylko komputer — na telefonie za wąsko na ~100 lat) i Wg dekad; Mecze → Wg
  // miesięcy / Wg dni tygodnia (12 / 7 słupków — także telefon).
  // Mecze → Wg rozgrywek — koło (komputer i telefon).
  // Wyniki → Do przerwy / Pierwszy gol (słupki 100%) i Wg wyniku (siatka wyników) — komputer i telefon.
  const competitionChartView = !upcoming && tab === 'matches' && view === 'competition'
  const resultChartView = !upcoming && resultsTab && RESULT_CHART_VIEWS.includes(view)
  const chartView = !upcoming && (view === 'year' || view === 'decade' || cycleGrouping !== null || competitionChartView || resultChartView)
  // Mapa (komputer i telefon): Mecze → Wszystkie (kraje rozegrania) i Frekwencja → Dom / wyjazd.
  const matchesMapView = !upcoming && tab === 'matches' && view === 'none'
  const mapView = (attendanceTab && view === 'venue') || matchesMapView
  const chartGrouping: MatchesChartGrouping = cycleGrouping ?? (grouping === 'decade' ? 'decade' : 'year')
  const presentation: KvPresentation = chartView && ui.as === 'chart' && (view !== 'year' || desktop)
    ? 'chart'
    : mapView && ui.as === 'map' ? 'map' : 'table'
  // Wg rozgrywek: podział wierszy z paska „W tabeli”; koło — zawsze „MŚ i ME razem” (wycinek = wiersz tego podziału).
  const competitionSplit: CompetitionSplit = presentation === 'chart' ? 'joint' : ui.csplit
  // Każdy widok ma własny zestaw sortowania (np. Mecze / Z / R / P tylko w grupach) — inne klucze = domyślne.
  // Najbliższe: tylko data, na start od najbliższego meczu.
  const sortKeys: readonly SortKey[] = upcoming ? DATE_SORT_KEYS : peopleShow ? PEOPLE_VIEW_SORT_KEYS[peopleShow] : VIEW_SORT_KEYS[tab][view] ?? DATE_SORT_KEYS
  const defaultSort: SortKey = upcoming ? 'date' : defaultSortFor(tab, view)
  // Najbliższe — od najbliższego; miesiące i dni tygodnia — w kolejności kalendarza (▲ od stycznia / od poniedziałku).
  const defaultDir: SortDir = upcoming || cycleGrouping ? 'asc' : 'desc'
  const requestedSort = ui.sort && sortKeys.includes(ui.sort) ? ui.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSort
  // Rekord / Najmniej — zawsze swój kierunek (także ze starego adresu z `dir`).
  const sortDir: SortDir = requestedSort ? FIXED_DIR[requestedSort] ?? ui.dir : defaultDir
  // Mecze w otwartej grupie: po widzach, gdy grupy są ułożone według widzów, inaczej po dacie. Na górze mecz, z którego
  // jest wartość kolumny (uwaga użytkownika 2026-12-09): „Najmniej” — zawsze od najmniejszej widowni, „Rekord” —
  // zawsze od największej (niezależnie od kolejności grup); Średnio i Razem — w kierunku sortowania. Wg rozgrywek przy
  // sortowaniu po „Rozgrywkach” — zawsze od najnowszego (kierunek dotyczy kolejności rozgrywek, nie dat).
  const rowSortKey: RowSortKey = isRowSortKey(sortKey) ? sortKey : isAttendanceSortKey(sortKey) ? 'attendance' : 'date'
  const rowSortDir: SortDir =
    sortKey === 'attMin' ? 'asc'
      : sortKey === 'attMax' ? 'desc'
        : (isRowSortKey(sortKey) || isAttendanceSortKey(sortKey)) && !((grouping === 'competition' || cycleGrouping || resultGrouping) && sortKey === 'date') ? sortDir : 'desc'

  // Telefon: kolumny stałe — data (lista) albo rok i Mecze (grupy); zmienna — statystyka z „Według”, a przy
  // sortowaniu po kolumnie stałej ostatnio wybrana (`show`), na start Widzowie / bilans / wynik karnych / Średnio.
  const fixedKeys: readonly SortKey[] = grouping === 'none' ? DATE_SORT_KEYS : GROUP_FIXED_KEYS
  const statKeys = sortKeys.filter((key) => !fixedKeys.includes(key))
  const defaultVariable: PhoneVariable = upcoming
    ? null
    : grouping !== 'none'
      ? attendanceTab ? 'attAvg' : peopleShow ? PEOPLE_VIEWS[peopleShow].columns[0].key : resultGrouping === 'scores' ? 'last' : 'balance'
      : listView === 'penalties'
        ? 'shootout'
        : LIST_PHONE_VARIABLE[listView] ?? (statKeys.includes('attendance') ? 'attendance' : statKeys.includes('diff') ? 'diff' : null)
  const phoneVariable: PhoneVariable = statKeys.includes(sortKey)
    ? sortKey
    : ui.show && statKeys.includes(ui.show) ? ui.show : defaultVariable
  // Mecze w otwartej grupie lat / dekad (telefon): ta sama statystyka, jeśli mecz ją ma, inaczej +/−.
  // Wyniki: mecze w otwartej grupie — wynik do przerwy (Do przerwy, Wg wyniku) albo pierwszy gol (Pierwszy gol).
  const nestedVariable: PhoneVariable = resultGrouping
    ? resultGrouping === 'firstgoal' ? 'first' : 'ht'
    : phoneVariable === 'scored' || phoneVariable === 'conceded' || phoneVariable === 'diff' ? phoneVariable : 'diff'

  const entries = useMemo(
    () => filtered.map((match) => entryOf(match, matchNumbers, flows)).sort(compareEntries(rowSortKey, rowSortDir, tiebreakFor(listView, rowSortKey))),
    [filtered, matchNumbers, flows, rowSortKey, rowSortDir, listView]
  )

  // Ludzie okresu (Wg lat / Wg dekad → Strzelcy, Występy, Bramkarze, Trenerzy): mecze wiersza bez walkowerów (te same
  // filtry i szukaj co wiersz). Klucz — jak klucz grupy.
  const peopleByGroup = useMemo(() => {
    if (!peopleShow || (grouping !== 'year' && grouping !== 'decade')) return null
    const byKey = new Map<string, PublicMatch[]>()
    for (const entry of entries) {
      if (entry.match.resultType === 'WALKOVER') continue
      const slot = groupSlot(entry, grouping)
      if (!slot) continue
      const key = `${grouping}-${slot.id}`
      const list = byKey.get(key)
      if (list) list.push(entry.match)
      else byKey.set(key, [entry.match])
    }
    return new Map([...byKey].map(([key, list]) => [key, periodPeople(list, playerIndex)]))
  }, [peopleShow, grouping, entries, playerIndex])

  const groups = useMemo(() => {
    if (grouping === 'none') return []
    const factor = sortDir === 'asc' ? 1 : -1
    const valueOf = (group: MatchGroup) => (isPeopleSortKey(sortKey) ? peopleValue(peopleByGroup?.get(group.key), group, sortKey) : groupValue(group, sortKey))
    // Remis: lata — nowsze wyżej; miesiące i dni tygodnia — w kolejności kalendarza.
    const tie = (a: MatchGroup, b: MatchGroup) => (cycleGrouping ? a.start - b.start : b.start - a.start)
    return buildGroups(entries, grouping, withEmpty, competitionSplit).sort((a, b) => {
      const va = valueOf(a)
      const vb = valueOf(b)
      if (va === null && vb === null) return tie(a, b)
      if (va === null) return 1
      if (vb === null) return -1
      return factor * (va - vb) || tie(a, b)
    })
  }, [entries, grouping, sortKey, sortDir, withEmpty, peopleByGroup, cycleGrouping, competitionSplit])

  // Dwa stany: nowa kolumna = malejąco („Najmniej” — rosnąco, `firstDirOf`), kolejne kliknięcia = odwrócenie (Rekord
  // i Najmniej — bez odwracania, `FIXED_DIR`). Kolejność na start (data ▼, Najbliższe ▲,
  // Frekwencja: Widzowie ▼ / Średnio ▼) — poza URL. Sortowanie po kolumnie stałej (data / rok, Mecze) zostawia
  // w kolumnie zmiennej telefonu to, co pokazywała.
  function changeSort(key: SortKey) {
    // Miesiąc / dzień tygodnia: pierwsze kliknięcie — kolejność kalendarza (▲), jak na start.
    const firstDir: SortDir = cycleGrouping && key === 'date' ? 'asc' : firstDirOf(key)
    const nextDir: SortDir = FIXED_DIR[key] ?? (sortKey !== key ? firstDir : sortDir === 'desc' ? 'asc' : 'desc')
    if (key === sortKey && nextDir === sortDir) return
    const show = fixedKeys.includes(key) && phoneVariable !== defaultVariable && isSortKey(phoneVariable) ? phoneVariable : null
    if (key === defaultSort && nextDir === defaultDir) update({ sort: null, dir: 'desc', show })
    else update({ sort: key, dir: nextDir, show })
  }
  const headSort = (key: string) => changeSort(key as SortKey)

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(modeMatches, level, id))
  }

  function toggleGroup(key: string) {
    setOpenGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const activeFilterCount = countActiveMatchFilters(appliedFilters) + (ui.q.trim() ? 1 : 0)
  const listHref = `${basePath}${buildSearch(ui)}`
  const matchHref = (match: PublicMatch) => `${basePath}/${match.id}?from=${encodeURIComponent(listHref)}`

  // Kolumny belki nagłówkowej; kolumny spoza sortowania widoku (np. w Najbliższych) — sam napis.
  const headColumns = (columns: readonly StatColumn[], filters?: KvFilterDependence): KvHeadColumn[] =>
    columns.map((column) => ({ ...column, sortable: sortKeys.includes(column.key), filters }))
  const flowHeadColumns = (keys: readonly FlowColumnKey[]): KvHeadColumn[] =>
    keys.map((key) => ({ ...FLOW_COLUMNS[key], sortable: (sortKeys as readonly string[]).includes(key) }))

  // -------------------------------------------------------------------------
  // Render: belki nagłówkowe, wiersz meczu, wiersz grupy
  // -------------------------------------------------------------------------

  // Lista meczów: nad kolumną meczu liczba meczów — bez walkowerów (zostają na liście bez numeru); w widoku Walkowery —
  // liczba walkowerów.
  function renderListHeader(list: readonly MatchEntry[], columns: ListColumns, variable: PhoneVariable) {
    const walkovers = list.filter((entry) => entry.match.resultType === 'WALKOVER').length
    const onlyWalkovers = walkovers > 0 && walkovers === list.length
    const count = onlyWalkovers ? walkovers : list.length - walkovers
    const hiddenEmpty = attendanceStats?.hiddenEmpty ?? 0
    const countTitle = !onlyWalkovers && walkovers > 0
      ? `Bez walkowerów — ${formatNumber(walkovers)} ${pluralPl(walkovers, ...WALKOVER_WORDS)} na liście nie ${walkovers === 1 ? 'liczy' : 'liczą'} się do statystyk`
      : hiddenEmpty > 0
        ? `Bez ${formatNumber(hiddenEmpty)} ${pluralPl(hiddenEmpty, 'meczu', 'meczów', 'meczów')} bez kibiców (0 widzów) — pole „${EMPTY_TOGGLE_LABEL}” dołącza je do listy`
        : undefined
    return (
      <>
        <span className="max-md:hidden" />
        <KvHeadGroup
          columns={[{ key: 'date', label: 'Data', title: upcoming ? 'Data meczu (na start od najbliższego)' : 'Data meczu' }]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="justify-self-start"
        />
        {/* Wąska kolumna nazwy (telefon ok. 360–375 px — w wierszach sam skrót rywala): sama liczba. */}
        <span className="@container min-w-0 self-end pb-0.5" {...infoTooltip(countTitle, undefined, null)}>
          <KvHeadCount count={count} words={onlyWalkovers ? WALKOVER_WORDS : MATCH_WORDS} className="hidden truncate text-[12px] @min-[3.75rem]:block" />
          <span className="block truncate text-[12px] font-semibold text-[var(--kv-text-muted)] @min-[3.75rem]:hidden">{formatNumber(count)}</span>
        </span>
        <KvHeadGroup columns={[SCORE_HEAD]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        {columns.goals ? (
          <KvHeadGroup label="Bramki" columns={headColumns(GOAL_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ) : null}
        {columns.shootout ? (
          <KvHeadGroup columns={[{ ...phoneHead('shootout', SHOOTOUT_WIDTH, sortKeys) }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ) : null}
        {columns.attendance ? (
          // Tylko zakładka Frekwencja; bez nadpisu „Frekwencja” nad kolumną — to nazwa zakładki.
          <KvHeadGroup
            columns={headColumns(ATTENDANCE_COLUMNS)}
            activeKey={sortKey}
            dir={sortDir}
            onSort={headSort}
            className="max-md:hidden"
          />
        ) : null}
        {columns.flow ? (
          <KvHeadGroup columns={flowHeadColumns(columns.flow)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ) : null}
        {variable ? (
          <KvHeadGroup columns={[phoneHead(variable, MOBILE_WIDE_COL, sortKeys)]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
        ) : null}
      </>
    )
  }

  // Lata / dekady / rozgrywki: liczby wierszy to sumy z zakresu filtrów. Nad nazwą — sortowanie (bez liczby pozycji,
  // jak w Debiutach).
  function renderGroupHeader() {
    const variable = phoneVariable ?? 'balance'
    const first: KvHeadColumn = resultGrouping
      ? { key: 'date', ...RESULT_GROUP_HEAD[resultGrouping] }
      : grouping === 'competition'
      ? { key: 'date', ...COMPETITION_HEAD[competitionSplit] }
      : grouping === 'month'
        ? { key: 'date', label: 'Miesiąc', title: 'Miesiąc rozegrania meczu — mecze ze wszystkich lat razem. Kolejność: ▲ od stycznia, ▼ od grudnia' }
        : grouping === 'weekday'
          ? { key: 'date', label: 'Dzień tygodnia', title: 'Dzień tygodnia rozegrania meczu (według daty meczu) — mecze ze wszystkich lat razem. Kolejność: ▲ od poniedziałku, ▼ od niedzieli' }
          : { key: 'date', label: grouping === 'decade' ? 'Dekada' : 'Rok', title: grouping === 'decade' ? 'Dekada rozegrania meczów' : 'Rok rozegrania meczów' }
    return (
      <>
        <KvHeadGroup
          columns={[first]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="justify-self-start"
        />
        {resultGrouping === 'scores' ? (
          <>
            <KvHeadGroup columns={headColumns(SCORE_COUNT_COLUMNS, 'applied')} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
            <KvHeadGroup columns={headColumns([LAST_COLUMN], 'applied')} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden justify-self-start" />
          </>
        ) : (
          <>
            <KvHeadGroup label="Bilans" columns={headColumns(BALANCE_COLUMNS, 'applied')} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
            {resultGrouping ? null : (
              <KvHeadGroup label="Bramki" columns={headColumns(GOAL_COLUMNS, 'applied')} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
            )}
            <KvHeadGroup columns={headColumns(POINTS_COLUMNS, 'applied')} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
          </>
        )}
        <KvHeadGroup
          columns={[
            phoneHead('matches', MOBILE_COL, sortKeys, 'applied', resultGrouping === 'scores' ? SCORE_COUNT_COLUMNS : ALL_COLUMNS),
            phoneHead(variable, MOBILE_BALANCE_COL, sortKeys, 'applied'),
          ]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
  }

  function renderRow(entry: MatchEntry, index: number, columns: ListColumns, variable: PhoneVariable, nested = false) {
    const { match, flow } = entry
    const competition = getCompetitionDisplay(match.competitionName)
    const competitionLabel = `${competition.label}${shouldShowMatchLevel(match.competitionName, match.levelName) ? ` / ${match.levelName}` : ''}`
    const details = [competitionLabel, match.venueCityName].filter(Boolean).join(' · ')
    // Telefon, wąska kolumna nazwy: sam skrót rywala (null — mecz bez Polski, zawsze obie drużyny).
    const rivalFifa = match.polandSide === 1 ? match.awayFifa ?? match.awayTeamName : match.polandSide === 2 ? match.homeFifa ?? match.homeTeamName : null
    // Wyniki: wiersz z przebiegiem rozwija się (gol po golu); poza Wynikami i bez przebiegu — odnośnik do strony meczu.
    const expandable = resultsTab && flow !== null
    const isOpen = expandable && openMatch === match.idx
    const cells = (
      <>
        <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip-info="Pozycja na liście">{index + 1}</span>
        <span className="kv-chip inline-flex w-fit items-center rounded-md px-1.5 py-0.5 text-[12px] font-semibold tabular-nums md:px-2">{formatDate(match.date)}</span>
        <span className="min-w-0 leading-tight">
          <span className="flex min-w-0 items-center gap-1.5 max-md:hidden">
            <span className="truncate text-[15px] font-bold">{match.homeTeamName} – {match.awayTeamName}</span>
            {expandable ? <KvExpandChevron open={isOpen} /> : null}
          </span>
          {/* Telefon: jedna linijka, skróty FIFA (rozgrywki i miasto — na stronie meczu). Bez strzałki rozwinięcia — skróty
              ledwo się mieszczą (strzałka obcinała rywala); otwarty wiersz poznać po tle i pasku z lewej. Kolumna węższa
              niż 60 px (ekrany ok. 360–375 px; najszerszy „POL – KUW” ma 58 px): sam skrót rywala — Polska gra w każdym
              meczu, kolejność drużyn widać po flagach przy wyniku (2026-12-15; wcześniej przy 360 px zostawało „P…”). */}
          <span className="@container block md:hidden" data-tooltip={`${match.homeTeamName} – ${match.awayTeamName}`}>
            <span className={`truncate text-[15px] font-bold ${rivalFifa ? 'hidden @min-[3.75rem]:block' : 'block'}`}>
              {match.homeFifa ?? match.homeTeamName} – {match.awayFifa ?? match.awayTeamName}
            </span>
            {rivalFifa ? <span className="block truncate text-[15px] font-bold @min-[3.75rem]:hidden">{rivalFifa}</span> : null}
          </span>
          <span className="block truncate text-[12px] text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={getCompetitionLevelTooltip(match.competitionName, match.levelName)}>
            {!columns.numberSlot ? null : entry.number !== null ? (
              <span className="font-semibold text-[var(--kv-text)]" data-tooltip-info="Numer meczu reprezentacji (od pierwszego w historii)">
                nr {formatNumber(entry.number)}
                {details ? ' · ' : ''}
              </span>
            ) : match.resultType === 'WALKOVER' ? (
              <span className="font-black text-sky-400" data-tooltip="Walkower — mecz nierozegrany, bez numeru">
                W{details ? <span className="font-normal text-[var(--kv-text-muted)]"> · </span> : null}
              </span>
            ) : null}
            {details}
          </span>
        </span>
        <span className="flex justify-center"><ScoreWithFlags match={match} /></span>
        {columns.goals ? (
          <ValueCells
            columns={GOAL_COLUMNS}
            activeKey={sortKey}
            values={[entry.scored ?? '–', entry.conceded ?? '–', entry.diff === null ? '–' : <KvDiffValue key="diff" value={entry.diff} />]}
            className="max-md:hidden"
          />
        ) : null}
        {columns.shootout ? <span className="flex justify-center max-md:hidden"><ShootoutValue match={match} /></span> : null}
        {columns.attendance ? (
          <ValueCells
            columns={ATTENDANCE_COLUMNS}
            activeKey={sortKey}
            values={[entry.attendance !== null ? formatNumber(entry.attendance) : '–']}
            className="max-md:hidden"
          />
        ) : null}
        {columns.points ? <span className="max-md:hidden" aria-hidden /> : null}
        {columns.flow ? (
          <div className="flex max-md:hidden">
            {columns.flow.map((key, keyIndex) => (
              <Fragment key={key}>
                {keyIndex > 0 ? <KvDivider className="h-5 self-center" /> : null}
                <span
                  className={`flex shrink-0 items-center justify-center text-center text-[16px] tabular-nums ${sortKey === key ? 'font-bold' : 'font-semibold'}`}
                  style={{ width: FLOW_COLUMNS[key].width }}
                >
                  {flowCell(entry, key)}
                </span>
              </Fragment>
            ))}
          </div>
        ) : null}
        {variable === 'shootout' ? (
          <span className="flex justify-center md:hidden"><ShootoutValue match={match} /></span>
        ) : variable ? (
          <span className={`flex items-center justify-center text-center text-[16px] tabular-nums md:hidden ${sortKey === variable ? 'font-bold' : 'font-semibold'} ${toneClass(undefined, sortKey === variable)}`}>
            {entryCell(entry, variable)}
          </span>
        ) : null}
      </>
    )
    if (expandable && flow) {
      const toggle = () => setOpenMatch((current) => (current === match.idx ? null : match.idx))
      return (
        <Fragment key={match.id}>
          <div
            role="button"
            tabIndex={0}
            aria-expanded={isOpen}
            aria-label={`${match.homeTeamName} – ${match.awayTeamName}, ${formatDate(match.date)}: ${isOpen ? 'zwiń' : 'rozwiń'} przebieg meczu`}
            onClick={toggle}
            onKeyDown={keyboardToggle(toggle)}
            className={`${ROW_BASE} cursor-pointer pl-1 ${nested ? 'md:pl-7' : 'md:pl-2'} ${kvGroupRowClass(isOpen)}`}
            style={listGridStyle(columns, variable, upcoming)}
          >
            {cells}
          </div>
          {isOpen ? <MatchFlowDetails match={match} flow={flow} href={matchHref(match)} nested={nested} /> : null}
        </Fragment>
      )
    }
    return (
      <SmartPrefetchLink
        key={match.id}
        href={matchHref(match)}
        aria-label={`Otwórz mecz ${match.homeTeamName} – ${match.awayTeamName}`}
        className={`${ROW_CLASS} ${nested ? 'md:pl-8' : 'md:pl-3'} ${match.resultType === 'WALKOVER' && columns.numberSlot ? 'opacity-70' : ''}`}
        style={listGridStyle(columns, variable, upcoming)}
      >
        {cells}
      </SmartPrefetchLink>
    )
  }

  // Wiersz roku / dekady: zwinięty — jak zwykły wiersz (mała strzałka przy roku), otwarty — tło belki z czerwonym
  // paskiem, pod nim mecze wcięte. Kilka grup może być otwartych naraz.
  function renderGroup(group: MatchGroup) {
    const isOpen = openGroups.has(group.key)
    const variable = phoneVariable ?? 'balance'
    const variableActive = sortKey === variable
    return (
      <Fragment key={group.key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          onClick={() => toggleGroup(group.key)}
          onKeyDown={keyboardToggle(() => toggleGroup(group.key))}
          className={`${GROUP_ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
          style={resultGrouping === 'scores' ? SCORE_GROUP_GRID_STYLE : resultGrouping ? RESULT_GROUP_GRID_STYLE : GROUP_GRID_STYLE}
          data-group={group.key}
        >
          <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap pl-1 text-[17px] font-bold tabular-nums">
            {resultGrouping === 'scores' && group.last?.scored != null && group.last.conceded != null ? (
              <span data-tooltip={group.title}><ScoreLabel label={group.label} scored={group.last.scored} conceded={group.last.conceded} /></span>
            ) : (
              <span className="min-w-0 truncate" data-tooltip={group.title}>{group.label}</span>
            )}
            <KvExpandChevron open={isOpen} />
          </span>
          {resultGrouping === 'scores' ? (
            <>
              <ValueCells columns={SCORE_COUNT_COLUMNS} activeKey={sortKey} values={[group.matches]} className="max-md:hidden" />
              <LastMatchCell entry={group.last} active={sortKey === 'last'} />
            </>
          ) : (
            <>
              <ValueCells columns={BALANCE_COLUMNS} activeKey={sortKey} values={[group.matches, group.wins, group.draws, group.losses]} className="max-md:hidden" />
              {resultGrouping ? null : (
                <ValueCells
                  columns={GOAL_COLUMNS}
                  activeKey={sortKey}
                  values={[group.scored, group.conceded, <KvDiffValue key="diff" value={group.scored - group.conceded} />]}
                  className="max-md:hidden"
                />
              )}
              <ValueCells columns={POINTS_COLUMNS} activeKey={sortKey} values={[formatPointsPerMatch(group.ppm)]} className="max-md:hidden" />
            </>
          )}
          <div className="flex md:hidden">
            <span
              className={`shrink-0 text-center text-[16px] tabular-nums ${sortKey === 'matches' ? 'font-bold' : 'font-semibold'} ${toneClass(undefined, sortKey === 'matches')}`}
              style={{ width: MOBILE_COL }}
            >
              {group.matches}
            </span>
            <KvDivider className="h-5 self-center" />
            <span
              className={`shrink-0 text-center text-[16px] tabular-nums ${variableActive ? 'font-bold' : 'font-semibold'} ${toneClass(isSortKey(variable) ? PHONE_TONE[variable] : undefined, variableActive)}`}
              style={{ width: MOBILE_BALANCE_COL }}
            >
              {groupCell(group, variable)}
            </span>
          </div>
        </div>
        {isOpen ? group.entries.map((entry, index) => renderRow(entry, index, resultGrouping ? RESULT_NESTED_COLUMNS[resultGrouping] : NESTED_GROUP_COLUMNS, nestedVariable, true)) : null}
      </Fragment>
    )
  }

  // Ludzie okresu: belka — rok / dekada (sortowanie), nazwa kolumny osoby, liczby widoku, Mecze (bez sortowania).
  function renderPeopleHeader(show: PeopleShow) {
    const config = PEOPLE_VIEWS[show]
    const variable = phoneVariable ?? config.columns[0].key
    return (
      <>
        <KvHeadGroup
          columns={[{ key: 'date', label: grouping === 'decade' ? 'Dekada' : 'Rok', title: grouping === 'decade' ? 'Dekada rozegrania meczów' : 'Rok rozegrania meczów' }]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="justify-self-start"
        />
        <KvHeadGroup
          columns={[{ key: 'person', label: config.nameLabel, title: config.nameTitle, sortable: false }]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="justify-self-start max-md:hidden"
        />
        <KvHeadGroup columns={headColumns(config.columns, 'applied')} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={headColumns(PEOPLE_MATCHES_COLUMNS, 'applied')} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup
          columns={[phoneHead('matches', MOBILE_COL, sortKeys, 'applied', PEOPLE_ALL_COLUMNS), phoneHead(variable, MOBILE_BALANCE_COL, sortKeys, 'applied', PEOPLE_ALL_COLUMNS)]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
  }

  // Wiersz okresu w widoku ludzi: nazwa (komputer — pełna, telefon — skrót pod rokiem), dymek, liczby kolumn widoku.
  function peopleSummary(show: PeopleShow, people: PeriodPeople | undefined, group: MatchGroup): { name: ReactNode; short: string; title?: string; values: ReactNode[] } {
    if (!people) return { name: '–', short: '', values: PEOPLE_VIEWS[show].columns.map(() => '–') }
    if (show === 'coaches') {
      const list = people.coaches.map((coach) => `${coach.surname} ${coach.matches}`).join(' · ')
      return {
        name: list || '–',
        short: list,
        title: people.coaches.map((coach) => `${coach.name} — ${formatNumber(coach.matches)} ${pluralPl(coach.matches, ...MATCH_WORDS)}`).join('; ') || undefined,
        values: [people.coaches.length],
      }
    }
    if (show === 'scorers') {
      const top = people.scorers[0]
      if (!top) return { name: '–', short: 'bez goli', values: ['–', '–', 0] }
      const ties = topTies(people.scorers)
      return {
        name: (
          <>
            {top.name}
            {ties > 0 ? <span className="font-semibold text-[var(--kv-text-muted)]"> +{ties}</span> : null}
          </>
        ),
        short: `${top.short}${ties > 0 ? ` +${ties}` : ''}`,
        title: ties > 0
          ? `Po ${formatNumber(top.goals)} ${pluralPl(top.goals, 'gol', 'gole', 'goli')}: ${people.scorers.slice(0, ties + 1).map((player) => player.name).join(', ')}`
          : undefined,
        values: [top.goals, formatShare(peopleValue(people, group, 'pGoalsPct')), people.scorers.length],
      }
    }
    if (show === 'apps') {
      const top = people.players[0]
      if (!top) return { name: '–', short: '', values: ['–', '–', 0] }
      return {
        name: top.name,
        short: top.short,
        title: `${formatNumber(top.apps)} ${pluralPl(top.apps, ...MATCH_WORDS)}, ${formatNumber(top.minutes)} minut`,
        values: [top.apps, formatShare(peopleValue(people, group, 'pAppsPct')), people.players.length],
      }
    }
    const top = people.keepers[0]
    if (!top) return { name: '–', short: '', values: ['–', '–'] }
    return {
      name: top.name,
      short: top.short,
      title: `${formatNumber(top.keeper)} ${pluralPl(top.keeper, ...MATCH_WORDS)} w bramce, ${formatNumber(top.keeperMinutes)} minut`,
      values: [top.keeper, formatShare(peopleValue(people, group, 'pKeeperPct'))],
    }
  }

  // Telefon: Mecze (stała) i liczba z „Według” (zmienna).
  function peoplePhoneCells(matchesValue: ReactNode, variableValue: ReactNode, variable: PhoneVariable) {
    return (
      <div className="flex md:hidden">
        <span className={`shrink-0 text-center text-[16px] font-semibold tabular-nums ${toneClass(undefined, false)}`} style={{ width: MOBILE_COL }}>
          {matchesValue}
        </span>
        <KvDivider className="h-5 self-center" />
        <span
          className={`shrink-0 text-center text-[16px] tabular-nums ${sortKey === variable ? 'font-bold' : 'font-semibold'} ${toneClass(undefined, sortKey === variable)}`}
          style={{ width: MOBILE_BALANCE_COL }}
        >
          {variableValue}
        </span>
      </div>
    )
  }

  function renderPeopleGroup(group: MatchGroup, show: PeopleShow) {
    const config = PEOPLE_VIEWS[show]
    const isOpen = openGroups.has(group.key)
    const people = peopleByGroup?.get(group.key)
    const summary = peopleSummary(show, people, group)
    const variable = phoneVariable ?? config.columns[0].key
    const variableIndex = config.columns.findIndex((column) => column.key === variable)
    return (
      <Fragment key={group.key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          onClick={() => toggleGroup(group.key)}
          onKeyDown={keyboardToggle(() => toggleGroup(group.key))}
          className={`${GROUP_ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
          style={peopleGridStyle(show)}
          data-group={group.key}
        >
          <span className="min-w-0 pl-1 leading-tight">
            <span className="flex items-center gap-1.5 whitespace-nowrap text-[17px] font-bold tabular-nums">
              {group.label}
              <KvExpandChevron open={isOpen} />
            </span>
            <span className="block truncate text-[12px] font-semibold text-[var(--kv-text-muted)] md:hidden" data-tooltip={summary.title}>{summary.short}</span>
          </span>
          <span className="min-w-0 truncate text-[15px] font-bold max-md:hidden" data-tooltip={summary.title}>{summary.name}</span>
          <ValueCells columns={config.columns} activeKey={sortKey} values={summary.values} className="max-md:hidden" />
          <ValueCells columns={PEOPLE_MATCHES_COLUMNS} activeKey={sortKey} values={[group.matches]} className="max-md:hidden" />
          {peoplePhoneCells(group.matches, variableIndex >= 0 ? summary.values[variableIndex] : null, variable)}
        </div>
        {isOpen ? renderPeopleRows(group, show, people) : null}
      </Fragment>
    )
  }

  // Rozwinięty okres: osoby widoku, wcięte — strzelcy (gole, % goli Polski, mecze), zawodnicy (występy, % meczów,
  // minuty), bramkarze (mecze w bramce, % meczów, minuty w bramce), trenerzy (mecze i bilans). Miejsca ex aequo jak w rankingu.
  function renderPeopleRows(group: MatchGroup, show: PeopleShow, people: PeriodPeople | undefined) {
    if (!people) return null
    const gridStyle = peopleGridStyle(show)
    const variable = phoneVariable ?? PEOPLE_VIEWS[show].columns[0].key
    const variableIndex = PEOPLE_VIEWS[show].columns.findIndex((column) => column.key === variable)
    if (show === 'coaches') return people.coaches.map((coach) => renderCoachRow(group, coach, gridStyle, variable))
    const list = show === 'scorers' ? people.scorers : show === 'apps' ? people.players : people.keepers
    if (list.length === 0) {
      return (
        <div key={`${group.key}-empty`} className="kv-row px-4 py-2.5 text-[13px] text-[var(--kv-text-muted)] md:pl-10">
          {show === 'scorers' ? 'Bez goli zawodników Polski w tym okresie (samobójcze rywali nie mają strzelca).' : 'Brak danych o składach.'}
        </div>
      )
    }
    const ranks = sharedRanks<PeriodPlayer>(
      list,
      show === 'scorers'
        ? (a, b) => a.goals === b.goals
        : show === 'apps'
          ? (a, b) => a.apps === b.apps && a.minutes === b.minutes
          : (a, b) => a.keeper === b.keeper && a.keeperMinutes === b.keeperMinutes
    )
    const full = fullGroups.has(group.key)
    const shown = full ? list : list.slice(0, PEOPLE_ROWS_PAGE)
    return (
      <>
        {shown.map((player, index) => renderPlayerRow(group, player, ranks[index], show, gridStyle, variableIndex, variable))}
        {!full && list.length > PEOPLE_ROWS_PAGE ? (
          <div key={`${group.key}-more`} className="kv-row flex justify-center py-2">
            <button
              type="button"
              className="kv-side-item rounded-md px-3 py-1 text-[13px] font-semibold"
              onClick={() => setFullGroups((prev) => new Set(prev).add(group.key))}
            >
              Pokaż wszystkich ({formatNumber(list.length)})
            </button>
          </div>
        ) : null}
      </>
    )
  }

  function renderPlayerRow(group: MatchGroup, player: PeriodPlayer, rank: number, show: PeopleShow, gridStyle: CSSProperties, variableIndex: number, variable: PhoneVariable) {
    const values: ReactNode[] = show === 'scorers'
      ? [player.goals, formatShare(group.scored > 0 ? player.goals / group.scored : null), '']
      : show === 'apps'
        ? [player.apps, formatShare(group.matches > 0 ? player.apps / group.matches : null), '']
        : [player.keeper, formatShare(group.matches > 0 ? player.keeper / group.matches : null)]
    // Mecze z prawej: u strzelca — jego mecze; u zawodnika i bramkarza to samo co Występy / W bramce — puste.
    const matchesValue: ReactNode = show === 'scorers' ? player.apps : ''
    const sub = show === 'apps' ? `${formatNumber(player.minutes)} min` : show === 'keepers' ? `${formatNumber(player.keeperMinutes)} min w bramce` : null
    return (
      <SmartPrefetchLink
        key={`${group.key}-${player.id}`}
        href={`/people/${player.id}`}
        aria-label={`Otwórz zawodnika ${player.name}`}
        className={`${ROW_CLASS} md:pl-8`}
        style={gridStyle}
      >
        <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip-info="Miejsce w okresie (ex aequo — to samo miejsce)">{rank}</span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[15px] font-bold max-md:hidden">{player.name}</span>
          <span className="block truncate text-[15px] font-bold md:hidden">
            <span className="text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{rank}. </span>
            {player.short}
          </span>
          {sub ? <span className="block truncate text-[12px] text-[var(--kv-text-muted)]">{sub}</span> : null}
        </span>
        <ValueCells columns={PEOPLE_VIEWS[show].columns} activeKey={sortKey} values={values} className="max-md:hidden" />
        <ValueCells columns={PEOPLE_MATCHES_COLUMNS} activeKey={sortKey} values={[matchesValue]} className="max-md:hidden" />
        {peoplePhoneCells(matchesValue, variableIndex >= 0 ? values[variableIndex] : null, variable)}
      </SmartPrefetchLink>
    )
  }

  function renderCoachRow(group: MatchGroup, coach: PeriodCoach, gridStyle: CSSProperties, variable: PhoneVariable) {
    return (
      <div key={`${group.key}-${coach.name}`} className={`${ROW_CLASS} md:pl-8`} style={gridStyle}>
        <span className="max-md:hidden" aria-hidden />
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[15px] font-bold max-md:hidden">{coach.name}</span>
          <span className="block truncate text-[15px] font-bold md:hidden">{formatInitialsAndSurname(coach.name)}</span>
          <span className="block truncate text-[12px] text-[var(--kv-text-muted)]">
            bilans{' '}
            <span className="font-semibold tabular-nums">
              <span className={KV_TONE_CLASS.win}>{coach.wins}</span>-<span className={KV_TONE_CLASS.draw}>{coach.draws}</span>-<span className={KV_TONE_CLASS.loss}>{coach.losses}</span>
            </span>{' '}
            (Z-R-P)
          </span>
        </span>
        <ValueCells columns={PEOPLE_VIEWS.coaches.columns} activeKey={sortKey} values={['']} className="max-md:hidden" />
        <ValueCells columns={PEOPLE_MATCHES_COLUMNS} activeKey={sortKey} values={[coach.matches]} className="max-md:hidden" />
        {peoplePhoneCells(coach.matches, '', variable)}
      </div>
    )
  }

  // Frekwencja — grupy (lata / dekady / Dom / wyjazd / kraje / stadiony): Mecze | Widzowie: Średnio · Rekord ·
  // Najmniej · Razem. Nad nazwą grupy: sortowanie (rok / dekada, kraj / stadion A–Z) albo sam napis „Miejsce” (trzy
  // stałe grupy).
  function renderAttendanceGroupHeader() {
    const variable = phoneVariable ?? 'attAvg'
    const first: KvHeadColumn = grouping === 'venue'
      ? { key: 'venue', label: 'Miejsce', title: 'Miejsce meczu: Dom, Wyjazd albo teren neutralny (jak w filtrze „Miejsce rozegrania meczu”)', sortable: false }
      : grouping === 'country'
        ? { key: 'date', label: 'Kraj', title: 'Dzisiejszy kraj miasta meczu (Lipsk 1974 — Niemcy; dawne państwo — w dymku nazwy). Kolejność: ▼ A–Z, ▲ Z–A' }
        : grouping === 'stadium'
          ? { key: 'date', label: 'Stadion', title: 'Stadion meczu, pod nazwą miasto. Kolejność: ▼ A–Z, ▲ Z–A' }
          : { key: 'date', label: grouping === 'decade' ? 'Dekada' : 'Rok', title: grouping === 'decade' ? 'Dekada rozegrania meczów' : 'Rok rozegrania meczów' }
    return (
      <>
        {namedGrouping ? <span /> : null}
        <KvHeadGroup columns={[first]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />
        <KvHeadGroup columns={headColumns(ATT_COUNT_COLUMNS, 'applied')} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup label="Widzowie" columns={headColumns(ATT_STAT_COLUMNS, 'applied')} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup
          columns={[
            phoneHead('matches', MOBILE_COL, sortKeys, 'applied', ATT_COLUMNS),
            phoneHead(variable, MOBILE_BALANCE_COL, sortKeys, 'applied', ATT_COLUMNS),
          ]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
  }

  // Liczba widzów z dymkiem: który mecz (Rekord / Najmniej).
  function attendanceOf(entry: MatchEntry | null): ReactNode {
    if (!entry || entry.attendance === null) return '–'
    return <span data-tooltip={matchTooltip(entry.match)}>{formatNumber(entry.attendance)}</span>
  }

  function renderAttendanceGroup(group: MatchGroup, index: number) {
    const isOpen = openGroups.has(group.key)
    const variable = phoneVariable ?? 'attAvg'
    const variableActive = sortKey === variable
    const phoneValue = variable === 'attMax' ? attendanceOf(group.attMax) : variable === 'attMin' ? attendanceOf(group.attMin) : groupCell(group, variable)
    return (
      <Fragment key={group.key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          onClick={() => toggleGroup(group.key)}
          onKeyDown={keyboardToggle(() => toggleGroup(group.key))}
          className={`${GROUP_ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
          style={namedGrouping ? ATT_NAMED_GRID_STYLE : ATT_GROUP_GRID_STYLE}
          data-group={group.key}
        >
          {namedGrouping ? (
            <span className="text-right text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] md:text-[14px]" data-tooltip-info="Pozycja na liście">
              {index + 1}
            </span>
          ) : null}
          {namedGrouping ? (
            // Kraj / stadion: flaga dzisiejszego kraju, nazwa (pełna — w dymku), stadion — miasto pod nazwą.
            <span className="flex min-w-0 items-center gap-2 pl-1">
              {group.flag ? <CountryFlag fifaCode={group.flag.fifa} countryName={group.flag.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" /> : null}
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[16px] font-bold" data-tooltip={group.title}>{group.label}</span>
                {group.sub ? <span className="block truncate text-[12px] text-[var(--kv-text-muted)]">{group.sub}</span> : null}
              </span>
              <KvExpandChevron open={isOpen} />
            </span>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap pl-1 text-[17px] font-bold tabular-nums">
              {group.label}
              <KvExpandChevron open={isOpen} />
            </span>
          )}
          <ValueCells columns={ATT_COUNT_COLUMNS} activeKey={sortKey} values={[group.matches]} className="max-md:hidden" />
          <ValueCells
            columns={ATT_STAT_COLUMNS}
            activeKey={sortKey}
            values={[
              group.attAvg !== null ? formatNumber(group.attAvg) : '–',
              attendanceOf(group.attMax),
              attendanceOf(group.attMin),
              group.attSum !== null ? formatNumber(group.attSum) : '–',
            ]}
            className="max-md:hidden"
          />
          <div className="flex md:hidden">
            <span
              className={`shrink-0 text-center text-[16px] tabular-nums ${sortKey === 'matches' ? 'font-bold' : 'font-semibold'} ${toneClass(undefined, sortKey === 'matches')}`}
              style={{ width: MOBILE_COL }}
            >
              {group.matches}
            </span>
            <KvDivider className="h-5 self-center" />
            <span
              className={`shrink-0 text-center text-[16px] tabular-nums ${variableActive ? 'font-bold' : 'font-semibold'} ${toneClass(undefined, variableActive)}`}
              style={{ width: MOBILE_BALANCE_COL }}
            >
              {phoneValue}
            </span>
          </div>
        </div>
        {isOpen ? group.entries.map((entry, index) => renderRow(entry, index, LIST_COLUMNS.attendance, 'attendance', true)) : null}
      </Fragment>
    )
  }

  // Tabela: belka nagłówkowa (stała wysokość, przyklejona) + wiersze + „Pokaż więcej”.
  function renderTable(gridStyle: CSSProperties, minRem: number, header: ReactNode, rows: ReactNode, remaining: number) {
    return (
      <div className="kv-table-scroll kv-table-compact">
        <div className="md:min-w-[var(--kv-table-min)]" style={{ '--kv-table-min': `${minRem}rem` } as CSSProperties}>
          <div className="kv-table-clip rounded-xl">
            <div className={HEAD_CLASS} style={gridStyle}>{header}</div>
            <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">{rows}</div>
          </div>
          <KvShowMore remaining={remaining} onClick={() => setVisibleCount((count) => count + KV_PAGE_SIZE)} />
        </div>
      </div>
    )
  }

  function sortLabel(key: SortKey): string {
    if (key === 'date' && resultGrouping) return RESULT_GROUP_HEAD[resultGrouping].label
    if (key === 'date') {
      return grouping === 'decade' ? 'Dekada' : grouping === 'year' ? 'Rok' : grouping === 'month' ? 'Miesiąc' : grouping === 'weekday' ? 'Dzień tygodnia' : grouping === 'competition' ? COMPETITION_HEAD[competitionSplit].label : grouping === 'country' ? 'Kraj' : grouping === 'stadium' ? 'Stadion' : 'Data'
    }
    if (key === 'matches' && attendanceTab) return 'Mecze (z liczbą widzów)'
    return SORT_LABELS[key]
  }

  // Słupki wykresu frekwencji: grupy tabeli (te same filtry, szukaj i pole „Z meczami bez kibiców”).
  const chartGroups = useMemo<AttendanceChartGroup[]>(() => {
    if (presentation !== 'chart') return []
    return groups.flatMap((group) => group.attAvg === null ? [] : [{
      start: group.start,
      average: group.attAvg,
      matches: group.matches,
      top: group.attMax
        ? { label: `${group.attMax.match.homeTeamName} – ${group.attMax.match.awayTeamName}, ${formatDate(group.attMax.match.date)}`, attendance: group.attMax.attendance ?? 0 }
        : null,
    }])
  }, [groups, presentation])

  // Słupki / punkty wykresu Meczów: grupy tabeli (te same filtry i szukaj), rozgrywki bez walkowerów (jak liczby grup).
  const matchesChartGroups = useMemo<MatchesChartGroup[]>(() => {
    if (presentation !== 'chart' || tab !== 'matches' || competitionChartView) return []
    return groups.map((group) => {
      const kinds = Object.fromEntries(COMPETITION_KIND_ORDER.map((kind) => [kind, 0])) as Record<CompetitionKind, number>
      for (const entry of group.entries) {
        if (entry.match.resultType !== 'WALKOVER') kinds[competitionKindOf(entry.match)] += 1
      }
      return {
        start: group.start,
        matches: group.matches,
        wins: group.wins,
        draws: group.draws,
        losses: group.losses,
        scored: group.scored,
        conceded: group.conceded,
        ppm: group.ppm,
        kinds,
      }
    })
  }, [groups, presentation, tab, competitionChartView])

  // Wyniki → Do przerwy / Pierwszy gol: słupek 100% na wiersz tabeli, w stałej kolejności (prowadzenie, remis, strata).
  const splitRows = useMemo<ResultSplitRow[]>(() => {
    if (presentation !== 'chart' || !resultChartView || view === 'scores') return []
    return [...groups]
      .sort((a, b) => b.start - a.start)
      .map((group) => ({ id: group.id, label: group.label, title: group.title, matches: group.matches, wins: group.wins, draws: group.draws, losses: group.losses }))
  }, [groups, presentation, resultChartView, view])

  // Wyniki → Wg wyniku: komórki siatki — wiersze tabeli (wynik z id „gole Polski-gole rywala”).
  const scoreCells = useMemo<ScoreCell[]>(() => {
    if (presentation !== 'chart' || !resultChartView || view !== 'scores') return []
    return groups.map((group) => {
      const [scored, conceded] = group.id.split('-').map(Number)
      return { id: group.id, scored, conceded, matches: group.matches, last: group.last ? matchTooltip(group.last.match) : null }
    })
  }, [groups, presentation, resultChartView, view])

  // Wycinki koła Wg rozgrywek: wiersze tabeli „MŚ i ME razem” (te same filtry i szukaj; id wiersza = rodzaj rozgrywek).
  const pieSlices = useMemo<CompetitionChartSlice[]>(() => {
    if (presentation !== 'chart' || !competitionChartView) return []
    return groups.flatMap((group) => {
      const kind = COMPETITION_KIND_ORDER.find((item) => item === group.id)
      return kind ? [{ kind, matches: group.matches, wins: group.wins, draws: group.draws, losses: group.losses, scored: group.scored, conceded: group.conceded, ppm: group.ppm }] : []
    })
  }, [groups, presentation, competitionChartView])

  // Wejście na wykres: Frekwencja — bez filtra miejsca na start Dom; Mecze — Bilans (Wg rozgrywek — Mecze; filtry bez zmian).
  function enterChartPatch(): Partial<UiState> {
    if (resultChartView) return { as: 'chart' }
    if (competitionChartView) return { as: 'chart', pshow: 'matches' }
    if (!attendanceTab) return { as: 'chart', cshow: 'balance' }
    if (venueBeforeForm.current === null) venueBeforeForm.current = filters.venue
    return { as: 'chart', ...(filters.venue.length ? {} : { venue: CHART_VENUES.home }) }
  }

  // Wyjście z wykresu Frekwencji — filtr miejsca sprzed wykresu; z mapy i z wykresu Meczów — tylko tabela (filtrów nie
  // zmieniają).
  function leaveFormPatch(): Partial<UiState> {
    if (presentation !== 'chart' || !attendanceTab) return { as: 'table' }
    const venue = venueBeforeForm.current ?? []
    venueBeforeForm.current = null
    return { as: 'table', venue }
  }

  // Słupek wykresu → tabela w tym samym widoku z rozwiniętym wierszem tego roku / dekady, przewiniętym na środek.
  // Filtry bez zmian. Wstecz w przeglądarce — z powrotem wykres.
  function selectChartPeriod(start: number) {
    const key = `${grouping}-${start}`
    setOpenGroups((prev) => new Set(prev).add(key))
    update({ as: 'table' }, true)
    // Po narysowaniu tabeli (dwie klatki — React zdąży podmienić wykres na tabelę).
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-group="${key}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  // Wycinek koła → tabela „MŚ i ME razem” z rozwiniętym wierszem tego rodzaju rozgrywek (jak słupek wykresu lat).
  function selectPieSlice(kind: CompetitionKind) {
    const key = `competition-${kind}`
    setOpenGroups((prev) => new Set(prev).add(key))
    update({ as: 'table', csplit: 'joint' }, true)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-group="${key}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  // Słupek / komórka wykresu Wyników → tabela w tym samym widoku z rozwiniętym wierszem.
  function selectResultGroup(id: string) {
    const key = `${grouping}-${id}`
    setOpenGroups((prev) => new Set(prev).add(key))
    update({ as: 'table' }, true)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-group="${key}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  // Mapa: obszary z meczów listy (te same filtry, szukaj i pole „Z meczami bez kibiców”) z miejsca wybranego w pasku
  // „Na mapie”. Dom — województwa (wiersze szczegółów: miasta), inaczej — dzisiejsze kraje (wiersze: mecze od największej
  // widowni); Wszystkie — także Polska (mecze u siebie).
  const mapVenue = ui.mvenue
  const polandMapOn = presentation === 'map' && attendanceTab && mapVenue === 'home'
  const mapRegions = useMemo<MapRegion[]>(() => {
    if (presentation !== 'map' || !attendanceTab) return []
    const venueType = mapVenue === 'all' ? null : MAP_VENUE_TYPES[mapVenue]
    const groupsByKey = new Map<string, { name: string; fifa: string | null; list: PublicMatch[]; historical: Set<string> }>()
    for (const match of filtered) {
      if (venueType && match.polandVenue !== venueType) continue
      const voivodeship = match.venueVoivodeship
      const key = polandMapOn
        ? voivodeship ? voivodeship.toLocaleLowerCase('pl') : `city-${match.venueCityId ?? 'none'}`
        : match.venueTodayCountryFifa ?? `country-${match.venueTodayCountryName ?? 'none'}`
      const name = polandMapOn
        ? voivodeship ?? match.venueCityName ?? 'Bez miasta'
        : match.venueTodayCountryName ?? 'Bez kraju'
      const group = groupsByKey.get(key) ?? { name, fifa: polandMapOn ? null : match.venueTodayCountryFifa, list: [], historical: new Set<string>() }
      group.list.push(match)
      if (!polandMapOn && match.venueCountryName && match.venueCountryName !== group.name) group.historical.add(match.venueCountryName)
      groupsByKey.set(key, group)
    }
    const byAttendance = (a: PublicMatch, b: PublicMatch) => (b.attendance ?? 0) - (a.attendance ?? 0) || b.date.localeCompare(a.date)
    return [...groupsByKey.entries()].map(([key, group]) => {
      if (polandMapOn) {
        // Województwo: miasta (Mecze · Średnio), od największej liczby meczów; miasto — odnośnik do jego strony.
        const cities = new Map<string, { id: string | null; name: string; list: PublicMatch[] }>()
        for (const match of group.list) {
          const cityKey = match.venueCityId ?? match.venueCityName ?? '—'
          const city = cities.get(cityKey) ?? { id: match.venueCityId, name: match.venueCityName ?? '—', list: [] }
          city.list.push(match)
          cities.set(cityKey, city)
        }
        const rows: MapRow[] = [...cities.values()]
          .sort((a, b) => b.list.length - a.list.length || a.name.localeCompare(b.name, 'pl'))
          .map((city) => {
            const top = [...city.list].sort(byAttendance)[0]
            const average = Math.round(city.list.reduce((sum, match) => sum + (match.attendance ?? 0), 0) / city.list.length)
            return {
              key: city.id ?? city.name,
              name: city.name,
              href: city.id ? `/cities/${city.id}` : listHref,
              sub: `najwięcej ${formatNumber(top.attendance ?? 0)} — ${top.homeTeamName} – ${top.awayTeamName}, ${top.year}`,
              values: [formatNumber(city.list.length), formatNumber(average)],
            }
          })
        const region = attendanceRegion(key, group.name, null, group.list, rows)
        return { ...region, summary: `${matchesLabel(group.list.length)} · ${formatNumber(cities.size)} ${pluralPl(cities.size, ...CITY_WORDS)}` }
      }
      // Kraj: mecze od największej widowni (wynik, widzowie); dawne państwa w dopisku („W tym: ZSRR”).
      const rows: MapRow[] = [...group.list].sort(byAttendance).map((match) => ({
        key: match.id,
        name: `${match.homeTeamName} – ${match.awayTeamName}`,
        href: `${basePath}/${match.id}?from=${encodeURIComponent(listHref)}`,
        sub: [formatDate(match.date), match.venueCityName].filter(Boolean).join(' · '),
        values: [match.finalScore ?? '–', formatNumber(match.attendance ?? 0)],
      }))
      const note = group.historical.size ? `W tym mecze w: ${[...group.historical].join(', ')}` : undefined
      return attendanceRegion(key, group.name, group.fifa, group.list, rows, note)
    })
  }, [presentation, attendanceTab, mapVenue, polandMapOn, filtered, basePath, listHref])

  // Mapa Meczów: kraje z meczów listy (te same filtry i szukaj) — rywale albo grupy „Wg krajów” (pasek „Na mapie”).
  const matchMapShow = ui.mshow
  const matchMapOn = presentation === 'map' && !attendanceTab
  const matchMapRegions = useMemo<MapRegion[]>(() => {
    if (!matchMapOn) return []
    const rowOf = (match: PublicMatch): MapRow => ({
      key: match.id,
      name: `${match.homeTeamName} – ${match.awayTeamName}`,
      href: `${basePath}/${match.id}?from=${encodeURIComponent(listHref)}`,
      sub: [formatDate(match.date), match.venueCityName, match.resultType === 'WALKOVER' ? 'walkower' : null].filter(Boolean).join(' · '),
      values: [match.finalScore ?? '–', competitionShortOf(match)],
    })
    return matchMapShow === 'rivals'
      ? rivalMapRegions(entries, rowOf)
      : buildGroups(entries, 'country', false, 'joint').map((group) => venueMapRegion(group, rowOf))
  }, [matchMapOn, entries, matchMapShow, basePath, listHref])

  const worldMapTitle = mapVenue === 'home' ? MAP_TITLES.all : MAP_TITLES[mapVenue]

  function renderList() {
    if (!data) {
      return <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie meczów…'}</KvPanelMessage>
    }
    if (flowsPending) {
      return (
        <KvPanelMessage>
          {summaryState.error ? `Nie udało się wczytać przebiegów meczów (${summaryState.error}). Odśwież stronę.` : 'Wczytywanie przebiegów meczów…'}
        </KvPanelMessage>
      )
    }
    if (entries.length === 0) {
      return (
        <KvPanelMessage>
          {upcoming
            ? 'Brak zaplanowanych meczów.'
            : attendanceTab
              ? 'Brak meczów z liczbą widzów w zakresie filtrów.'
              : subset ? 'Brak takich meczów w zakresie filtrów.' : 'Brak meczów pasujących do filtrów.'}
        </KvPanelMessage>
      )
    }
    if (matchMapOn) {
      return (
        <KvWorldMap
          regions={matchMapRegions}
          metric={MATCH_MAP_METRIC}
          frame={ui.mregion}
          onFrameChange={(mregion) => update({ mregion })}
          title={MATCH_MAP_TEXTS[matchMapShow].title}
          listTitle={MATCH_MAP_TEXTS[matchMapShow].listTitle}
          regionWords={['kraj', 'kraje', 'krajów']}
          rowHeader={['Mecz', 'Wynik', 'Rozgrywki']}
          lastWidth="7rem"
          listName="lista meczów"
          offMapTitle={MATCH_MAP_TEXTS[matchMapShow].offMapTitle}
          offMapNote={MATCH_MAP_TEXTS[matchMapShow].offMapNote}
          emptyNote={(fifa) => (matchMapShow === 'rivals' && fifa === 'POL'
            ? 'Polska — na mapie jej rywale'
            : `${MATCH_MAP_TEXTS[matchMapShow].empty}${activeFilterCount ? ' w zakresie filtrów' : ''}`)}
          ariaLabel={MATCH_MAP_TEXTS[matchMapShow].ariaLabel}
        />
      )
    }
    if (presentation === 'map') {
      return polandMapOn ? (
        <KvPolandMap
          regions={mapRegions}
          metric={ATTENDANCE_METRIC}
          title="Mecze w domu"
          subtitle="dzisiejsze województwa"
          listTitle="Województwa"
          regionWords={['województwo', 'województwa', 'województw']}
          rowHeader={['Miasto', 'Mecze', 'Średnio']}
          listName="miasta województwa"
          offMapTitle="Miasta bez województwa w danych"
          offMapNote="Miasto meczu nie ma jeszcze przypisanego województwa — liczone osobno"
          ariaLabel="Mapa województw — średnia widzów na meczach Polski u siebie"
        />
      ) : (
        <KvWorldMap
          regions={mapRegions}
          metric={ATTENDANCE_METRIC}
          frame={ui.mregion}
          onFrameChange={(mregion) => update({ mregion })}
          title={worldMapTitle}
          listTitle="Kraje"
          regionWords={['kraj', 'kraje', 'krajów']}
          rowHeader={['Mecz', 'Wynik', 'Widzowie']}
          listName="lista meczów"
          offMapTitle="Kraje, których nie ma na mapie"
          offMapNote="Kraj meczu bez kształtu na dzisiejszej mapie — liczony osobno"
          emptyNote={activeFilterCount ? 'Brak takich meczów w zakresie filtrów' : 'Brak takich meczów w tym kraju'}
          ariaLabel="Mapa krajów — średnia widzów na meczach Polski"
        />
      )
    }
    if (presentation === 'chart' && competitionChartView) {
      return <CompetitionChart slices={pieSlices} show={ui.pshow} onSelect={selectPieSlice} />
    }
    if (presentation === 'chart' && resultChartView) {
      return view === 'scores'
        ? <ScoreGridChart cells={scoreCells} onSelect={selectResultGroup} />
        : <ResultSplitChart title={RESULT_SPLIT_TITLES[view] ?? ''} rows={splitRows} onSelect={selectResultGroup} />
    }
    if (presentation === 'chart' && tab === 'matches') {
      return (
        <MatchesChart
          grouping={chartGrouping}
          groups={matchesChartGroups}
          show={ui.cshow}
          onSelect={selectChartPeriod}
        />
      )
    }
    if (presentation === 'chart') {
      return (
        <AttendanceChart
          grouping={grouping === 'decade' ? 'decade' : 'year'}
          groups={chartGroups}
          tone={chartToneOf(filters.venue)}
          series={chartSeriesOf(filters.venue)}
          onSelect={selectChartPeriod}
        />
      )
    }
    const attendanceGroups = attendanceTab && grouping !== 'none'
    const sortOptions: KvMobileSortOption<SortKey>[] = sortKeys.map((key) => ({
      key,
      label: sortLabel(key),
      fixed: FIXED_DIR[key] !== undefined,
      order: key === 'date'
        ? (upcoming ? UPCOMING_ORDER : resultGrouping ? RESULT_GROUP_ORDER[resultGrouping] : grouping === 'competition' ? COMPETITION_ORDER[competitionSplit] : namedGrouping ? NAME_ORDER : cycleGrouping ? CYCLE_ORDER[cycleGrouping] : KV_ORDER_DATE)
        : FLOW_ORDER[key],
    }))
    const mobileSort = (
      <KvMobileSort
        options={sortOptions}
        active={sortKey}
        dir={sortDir}
        onSelect={(key) => {
          if (key !== sortKey) changeSort(key)
        }}
        onToggleDir={() => changeSort(sortKey)}
      />
    )
    if (attendanceGroups) {
      return (
        <>
          {mobileSort}
          {renderTable(
            namedGrouping ? ATT_NAMED_GRID_STYLE : ATT_GROUP_GRID_STYLE,
            namedGrouping ? ATT_NAMED_MIN_REM : ATT_GROUP_MIN_REM,
            renderAttendanceGroupHeader(),
            groups.map((group, index) => renderAttendanceGroup(group, index)),
            0
          )}
        </>
      )
    }
    if (peopleShow) {
      if (peopleShow !== 'coaches' && !playerIndex) {
        return (
          <KvPanelMessage>
            {playersState.error ? `Nie udało się wczytać zawodników (${playersState.error}). Odśwież stronę.` : 'Wczytywanie zawodników…'}
          </KvPanelMessage>
        )
      }
      return (
        <>
          {mobileSort}
          {renderTable(peopleGridStyle(peopleShow), peopleMinRem(peopleShow), renderPeopleHeader(peopleShow), groups.map((group) => renderPeopleGroup(group, peopleShow)), 0)}
        </>
      )
    }
    if (grouping !== 'none') {
      return (
        <>
          {mobileSort}
          {renderTable(
            resultGrouping === 'scores' ? SCORE_GROUP_GRID_STYLE : resultGrouping ? RESULT_GROUP_GRID_STYLE : GROUP_GRID_STYLE,
            resultGrouping ? resultGroupMinRem(resultGrouping) : GROUP_MIN_REM,
            renderGroupHeader(),
            groups.map((group) => renderGroup(group)),
            0
          )}
        </>
      )
    }
    const visible = entries.slice(0, visibleCount)
    return (
      <>
        {mobileSort}
        {renderTable(
          listGridStyle(listColumns, phoneVariable, upcoming),
          listMinRem(listColumns),
          renderListHeader(entries, listColumns, phoneVariable),
          visible.map((entry, index) => renderRow(entry, index, listColumns, phoneVariable)),
          entries.length - visible.length
        )}
      </>
    )
  }

  // Najbliższe: sama lista (pozostałe zakładki dotyczą meczów rozegranych).
  const tabs: KvTab<Tab>[] = [
    { key: 'matches', label: 'Mecze', icon: (cls) => <PitchIcon className={cls} /> },
    ...(upcoming ? [] : [
      { key: 'results' as const, label: 'Wyniki', icon: (cls: string) => <ScoreboardIcon className={cls} /> },
      { key: 'attendance' as const, label: 'Frekwencja', icon: (cls: string) => <PeopleIcon className={cls} /> },
    ]),
  ]

  // Pasek karty: widok, pole „Z meczami bez kibiców”, forma (np. „Wg lat · Z meczami bez kibiców”); przy zaznaczonym
  // polu bez „Wszystkie”.
  // Druga belka tabeli w Meczach → Wg lat / Wg dekad: „W tabeli” (Bilans / ludzie okresu).
  const groupShowBar = tab === 'matches' && !upcoming && (view === 'year' || view === 'decade') && presentation === 'table'
  // Druga belka tabeli w Meczach → Wg rozgrywek: „W tabeli” (podział wierszy).
  const competitionSplitBar = competitionChartView && presentation === 'table'
  // Druga belka w Wynikach → Zmiany wyniku: Odwrócone · Roztrwonione · Huśtawki · Końcówki.
  const changeBar = resultsTab && !upcoming && isChangeView(view)
  const viewLabel = [
    changeBar ? CHANGE_VIEW_LABEL : null,
    view !== 'none' || !withEmpty ? MATCH_VIEW_LABELS[view] : null,
    peopleShow && presentation === 'table' ? PEOPLE_VIEWS[peopleShow].label : null,
    competitionSplitBar && ui.csplit !== 'joint' ? COMPETITION_SPLIT_OPTIONS.find((option) => option.key === ui.csplit)?.label : null,
    singlesOff ? '>1' : null,
    withEmpty ? EMPTY_TOGGLE_LABEL : null,
    kvPresentationLabel(presentation),
  ].filter(Boolean).join(' · ')

  const record = attendanceStats?.record ?? null
  const stats: CardStats = viewStats ?? resultsStats ?? (subsetStats?.kind === 'extra'
    ? [
        { value: formatNumber(subsetStats.totalMatches), label: 'Dogrywki', title: 'Mecze z dogrywką (bez walkowerów)', filters: 'applied' },
        { value: `${subsetStats.wins}-${subsetStats.draws}-${subsetStats.losses}`, label: 'Z-R-P', title: 'Zwycięstwa – remisy – porażki w meczach z dogrywką (rozstrzygnięte w karnych — remisy)', filters: 'applied' },
        { value: `${subsetStats.goalsScored}-${subsetStats.goalsConceded}`, label: 'Bramki', title: 'Bramki zdobyte – stracone w meczach z dogrywką (cały mecz, bez serii karnych)', filters: 'applied' },
      ]
    : subsetStats?.kind === 'penalties'
    ? [
        { value: formatNumber(subsetStats.matches), label: 'Po karnych', title: 'Mecze rozstrzygnięte w serii rzutów karnych', filters: 'applied' },
        { value: formatNumber(subsetStats.won), label: 'Wygrane', title: 'Serie rzutów karnych wygrane przez Polskę', filters: 'applied' },
        { value: formatNumber(subsetStats.lost), label: 'Przegrane', title: 'Serie rzutów karnych przegrane przez Polskę', filters: 'applied' },
      ]
    : subsetStats?.kind === 'walkovers'
    ? [
        { value: formatNumber(subsetStats.matches), label: 'Walkowery', title: 'Mecze zakończone walkowerem (nierozegrane — poza statystykami)', filters: 'applied' },
        { value: formatNumber(subsetStats.won), label: 'Dla Polski', title: 'Walkowery przyznane Polsce', filters: 'applied' },
        { value: formatNumber(subsetStats.lost), label: 'Dla rywala', title: 'Walkowery przyznane rywalowi', filters: 'applied' },
      ]
    : attendanceStats
    ? [
        { value: formatNumber(attendanceStats.count), label: 'Mecze', title: withEmpty ? 'Mecze z podaną liczbą widzów' : 'Mecze z podaną liczbą widzów (bez meczów bez kibiców)', filters: 'applied' },
        { value: attendanceStats.average !== null ? formatNumber(attendanceStats.average) : '–', label: 'Średnio', title: 'Średnia liczba widzów na meczu', filters: 'applied' },
        {
          value: record?.attendance ? formatNumber(record.attendance) : '–',
          label: 'Rekord',
          title: record ? `Najwięcej widzów: ${matchTooltip(record)}` : 'Najwięcej widzów na jednym meczu',
          filters: 'applied',
        },
      ]
    : [
        { value: formatNumber(headerStats.totalMatches), label: 'Mecze', title: 'Rozegrane mecze (bez walkowerów)', filters: 'applied' },
        { value: `${headerStats.wins}-${headerStats.draws}-${headerStats.losses}`, label: 'Z-R-P', title: 'Zwycięstwa – remisy – porażki', filters: 'applied' },
        { value: `${headerStats.goalsScored}-${headerStats.goalsConceded}`, label: 'Bramki', title: 'Bramki zdobyte – stracone', filters: 'applied' },
      ])

  return (
    <KvCardLayout
      title="Mecze reprezentacji Polski"
      shortTitle="Mecze"
      view={{ label: viewLabel, isDefault: view === 'none' && !withEmpty && presentation === 'table' }}
      activeFilters={activeFilterChips(appliedFilters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) })}
      modeLabel={upcoming ? 'Najbliższe' : 'Rozegrane'}
      modeSwitch={
        <KvModeSwitch
          ariaLabel="Rozegrane / Najbliższe"
          active={ui.mode}
          onChange={(mode) => {
            setOpenGroups(new Set())
            setOpenMatch(null)
            update({ mode, tab: mode === 'upcoming' ? 'matches' : ui.tab, sort: null, dir: 'desc', show: null, ...leaveFormPatch() }, true)
          }}
          options={[
            { key: 'played', label: 'Rozegrane' },
            { key: 'upcoming', label: upcomingMatches.length ? `Najbliższe (${upcomingMatches.length})` : 'Najbliższe', title: 'Mecze zaplanowane' },
          ]}
        />
      }
      statsIcon={<GoalIcon className="h-9 w-9 shrink-0" />}
      stats={stats}
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: rywal, miasto…" ariaLabel="Szukaj meczu" />
          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })} />
          <MatchFiltersPanel state={filters} options={filterOptions} onChange={(patch) => update(patch)} onVenueSelect={selectVenue} venueTypeDisabled={venueTypeOff ? VENUE_VIEW_REASON : undefined} />
        </>
      }
      tabs={tabs}
      activeTab={tab}
      onTabChange={(next) => {
        setOpenGroups(new Set())
        setOpenMatch(null)
        // Widok zostaje, jeśli jest na nowej zakładce (Wszystkie / Wg lat / Wg dekad); inaczej — Wszystkie.
        update({ tab: next, view: TAB_VIEWS[next].includes(view) ? view : 'none', sort: null, dir: 'desc', show: null, ...leaveFormPatch() }, true)
      }}
      tabsAriaLabel="Zakładki karty meczów"
      activeFilterCount={activeFilterCount}
    >
      {/* Pasek „Pokaż” zawsze — także w Najbliższych (sam „Wszystkie”: zaplanowanych meczów jest kilka, bez grup i
          podzbiorów), żeby przełączenie Rozegrane / Najbliższe nie przesuwało tabeli (decyzja użytkownika 2026-12-09). */}
      <KvViewBar
        ariaLabel={attendanceTab ? 'Pokaż — frekwencja' : resultsTab ? 'Pokaż — wyniki' : 'Pokaż — lista meczów'}
        // Zmiany wyniku — jeden przycisk (klucz Odwróconych) świeci się przy każdym z czterech widoków.
        active={changeBar ? 'comebacks' : view}
        onChange={(next) => {
          // „Zmiany wyniku” w jednym z jej widoków — bez zmian (widok wybiera belka pod spodem).
          if (changeBar && next === 'comebacks') return
          // Wykres zostaje przy przejściu między widokami z wykresem (Wg lat na telefonie — bez wykresu, czyli wyjście z niego);
          // inny widok — wyjście z wykresu albo mapy (z przywróceniem filtra miejsca).
          if (upcoming) return
          const keepsChart = presentation === 'chart' && (resultsTab
            ? RESULT_CHART_VIEWS.includes(next)
            : next === 'decade' || next === 'month' || next === 'weekday' || next === 'competition' || (next === 'year' && desktop))
          update(keepsChart ? { view: next } : { view: next, ...leaveFormPatch() })
        }}
        options={
          upcoming
            ? [{ key: 'none', label: 'Wszystkie', title: 'Wszystkie zaplanowane mecze' }]
            : attendanceTab
              ? [
                  { key: 'none', label: 'Wszystkie' },
                  { key: 'year', label: 'Wg lat' },
                  { key: 'decade', label: 'Wg dekad' },
                  { key: 'venue', label: 'Dom / wyjazd', title: 'Mecze w Polsce lub u siebie, na wyjeździe i na terenie neutralnym' },
                  { key: 'country', label: 'Wg krajów', title: 'Kraj meczu w dzisiejszych granicach (jak na mapie) — Polska to mecze u siebie' },
                  { key: 'stadium', label: 'Wg stadionów', title: 'Stadion meczu, pod nazwą miasto' },
                ]
              : resultsTab
                ? RESULT_VIEW_OPTIONS
                : [
                  { key: 'none', label: 'Wszystkie' },
                  { key: 'year', label: 'Wg lat' },
                  { key: 'decade', label: 'Wg dekad' },
                  { key: 'month', label: 'Wg miesięcy', title: 'Mecze ze wszystkich lat razem — według miesiąca rozegrania' },
                  { key: 'weekday', label: 'Wg dni tygodnia', title: 'Mecze ze wszystkich lat razem — według dnia tygodnia (data meczu)' },
                  { key: 'competition', label: 'Wg rozgrywek', title: 'Bilans według rozgrywek — turnieje finałowe, eliminacje, baraże, Liga Narodów, towarzyskie; inne podziały w pasku „W tabeli”' },
                ]
        }
        toggles={
          attendanceTab
            ? [...(namedGrouping ? [{
                key: 'gt1',
                label: '>1',
                title: `Tylko ${GT1_WORDS[namedGrouping]} z więcej niż jednym meczem (z uwzględnieniem filtrów). Łączy się z polem „${EMPTY_TOGGLE_LABEL}”.`,
                active: ui.gt1,
                onToggle: () => update({ gt1: !ui.gt1 }),
              }] : []), {
                key: 'empty',
                label: EMPTY_TOGGLE_LABEL,
                title: 'Dołącz mecze rozegrane bez kibiców (0 widzów, np. w latach 2020–2021). Odznaczone: tych meczów nie ma na liście, w średnich, w „Najmniej” i w ramce. Łączy się z każdym wyborem w „Pokaż”.',
                active: ui.empty,
                onToggle: () => update({ empty: !ui.empty }),
              }]
            : undefined
        }
        // Ikonka wykresu w Meczach i Frekwencji → Wg lat (komputer) / Wg dekad. Frekwencja: wejście na wykres bez filtra
        // miejsca — na start Dom (filtr „Miejsce rozegrania meczu” = Dom; decyzja użytkownika 2026-12-09).
        presentation={chartView ? (
          <KvPresentationSwitch
            active={presentation}
            options={[{
              key: 'chart',
              title: attendanceTab ? ATTENDANCE_CHART_TITLE : resultChartView ? RESULT_CHART_TITLES[view] ?? '' : competitionChartView ? COMPETITION_CHART_TITLE : matchesChartTitle(chartGrouping),
              desktopOnly: view === 'year',
            }]}
            onChange={(next) => update(next === 'chart' ? enterChartPatch() : leaveFormPatch())}
          />
        ) : mapView ? (
          // Mapa we Frekwencji → Dom / wyjazd: na start Dom (mapa województw); w Meczach → Wszystkie: na start Rywale.
          <KvPresentationSwitch
            active={presentation}
            options={[{ key: 'map', title: attendanceTab ? ATTENDANCE_MAP_TITLE : MATCH_MAP_TITLE }]}
            onChange={(next) => update(next === 'map' ? (attendanceTab ? { as: 'map', mvenue: 'home' } : { as: 'map', mshow: 'rivals' }) : leaveFormPatch())}
          />
        ) : undefined}
      />
      {presentation === 'chart' && competitionChartView ? (
        <KvViewBar<CompetitionChartShow>
          label="Na wykresie"
          ariaLabel="Na wykresie — co pokazać"
          active={ui.pshow}
          onChange={(next) => update({ pshow: next })}
          options={COMPETITION_CHART_SHOW_OPTIONS}
        />
      ) : presentation === 'chart' && tab === 'matches' ? (
        <KvViewBar<MatchesChartShow>
          label="Na wykresie"
          ariaLabel="Na wykresie — co pokazać"
          active={ui.cshow}
          onChange={(next) => update({ cshow: next })}
          options={matchesChartShowOptions(chartGrouping)}
        />
      ) : presentation === 'chart' && attendanceTab ? (
        <KvViewBar<ChartVenue>
          label="Na wykresie"
          ariaLabel="Na wykresie — miejsce meczów"
          active={chartVenueOf(filters.venue)}
          onChange={(next) => update({ venue: CHART_VENUES[next] })}
          options={[
            { key: 'home', label: 'Dom', title: 'Mecze u siebie — ustawia filtr „Miejsce rozegrania meczu”: Dom' },
            { key: 'away', label: 'Wyjazd i neutralny', title: 'Mecze na wyjeździe i na terenie neutralnym — ustawia filtr „Miejsce rozegrania meczu”: Wyjazd, Neutralny' },
            { key: 'all', label: 'Wszystkie', title: 'Mecze ze wszystkich miejsc — zdejmuje filtr „Miejsce rozegrania meczu”' },
          ]}
        />
      ) : matchMapOn ? (
        <KvViewBar<MatchMapShow>
          label="Na mapie"
          ariaLabel="Na mapie — które kraje"
          active={matchMapShow}
          onChange={(next) => update({ mshow: next })}
          options={MATCH_MAP_SHOW_OPTIONS}
        />
      ) : presentation === 'map' ? (
        <KvViewBar<MapVenue>
          label="Na mapie"
          ariaLabel="Na mapie — miejsce meczów"
          active={mapVenue}
          onChange={(next) => update({ mvenue: next })}
          options={[
            { key: 'home', label: 'Dom', title: 'Mecze u siebie — mapa dzisiejszych województw' },
            { key: 'away', label: 'Wyjazd', title: 'Mecze na wyjeździe — mapa krajów (Europa albo świat)' },
            { key: 'neutral', label: 'Neutralny', title: 'Mecze na terenie neutralnym — mapa krajów (Europa albo świat)' },
            { key: 'all', label: 'Wszystkie', title: 'Mecze ze wszystkich miejsc — mapa krajów; Polska jako jeden z nich (średnia z meczów u siebie)' },
          ]}
        />
      ) : competitionSplitBar ? (
        <KvViewBar<CompetitionSplit>
          label="W tabeli"
          ariaLabel="W tabeli — podział rozgrywek"
          active={ui.csplit}
          onChange={(next) => update({ csplit: next })}
          options={COMPETITION_SPLIT_OPTIONS}
        />
      ) : groupShowBar ? (
        <KvViewBar<GroupShow>
          label="W tabeli"
          ariaLabel="W tabeli — co pokazać w wierszach lat / dekad"
          active={ui.gshow}
          onChange={(next) => update({ gshow: next, sort: null, dir: 'desc', show: null })}
          options={GROUP_SHOW_OPTIONS}
        />
      ) : changeBar ? (
        // Zmiany wyniku — belka podpisana nazwą przycisku (jak „2+ w meczu” w Piłkarzach); każdy widok od swojej
        // kolejności na start (strata, prowadzenie, zwroty, data).
        <KvViewBar<View>
          label={CHANGE_VIEW_LABEL}
          ariaLabel={`${CHANGE_VIEW_LABEL} — które mecze`}
          active={view}
          onChange={(next) => {
            if (next === view) return
            update({ view: next, sort: null, dir: 'desc', show: null })
          }}
          options={CHANGE_VIEW_OPTIONS}
        />
      ) : null}
      {renderList()}
    </KvCardLayout>
  )
}
