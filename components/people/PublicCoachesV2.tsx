'use client'

// Karta Trenerzy (Kadra V2) na wspólnym szkielecie KvCardLayout — według wzoru karty Piłkarze (sekcje 7 i 18 dokumentacji).
// Polska: Ogólne (bilans, numer trenera) · Kadencje (do 2026-12-20 „Chronologia”; kadencje i zastępstwa) · Bramki (na mecz, czyste konta) ·
// Zawodnicy (zawodnicy i kapitanowie; widok Debiuty — debiut = pierwszy występ, przy wspólnym prowadzeniu każdemu; widok
// Zmiennicy — gole i asysty wchodzących z ławki i punkty z ich goli) ·
// Kartki (widoki Polska / Polska a rywal; tylko mecze od 31 maja 1970 r.) · Karne i ET (karne Polski, karne rywala, dogrywki i serie) · Wiek.
// Rywale: Ogólne (widok „Wg reprezentacji”) · Bramki · Wiek; Nr — kolejność pierwszego meczu przeciw Polsce. Trener po obu
// stronach (Santos) — u rywali mała flaga Polski, u Polski dopisek w dymku nazwiska.
// Pasek „Pokaż”: widoki zmieniają kolumny; przełączniki Polacy / Zagraniczni, progi „>1” / „>5”. Telefon: „Według” + kolumna
// stała + jedna zmienna, inicjał imienia; rozwinięcie wiersza — mecze trenera (KadraV2Expand).
// Zakładki z liczbami: okres w nawiasie po nazwisku i fladze (komputer; telefon — w rozwinięciu): Polska — lata kadencji,
// Rywale — lata meczów przeciw Polsce.
// Polska → Ogólne → Wszyscy: forma „Wykres” — także „Polacy a zagraniczni”, średnie obu grup (CoachesVersusChart).
// Kadencje: Nr (kolejność chronologiczna). Wykresy słupkowe (CoachesBarsChart, tylko komputer): Ogólne — bilans
// Z / R / P albo Pkt/mecz (belka „Na wykresie” razem z „Polacy a zagraniczni”), Kadencje — długość kadencji, Bramki →
// Bilans — strzelone i stracone na mecz w dwie strony, Zawodnicy → Wszyscy — rotacja składu albo wiek składu,
// Zawodnicy → Zmiennicy — % goli zmienników albo punkty z ich goli (2026-12-23, propozycja zaakceptowana),
// Kartki → Polska a rywal — kartki na mecz Polski i rywala, para słupków, Wiek — kadencje: wiek trenera (słupek od–do)
// albo długość kadencji.
// Nowy widok (zakładka, Polska / Rywale, przycisk „Pokaż”) zaczyna się od tabeli, wykres — po kliknięciu ikonki, w trybie
// na start (zasada serwisu, decyzja użytkownika 2026-12-16).
// Zasady liczenia (wspólne prowadzenie, zastępstwa, numer) — lib/public/coaches (sekcja 12 dokumentacji).

import { Fragment, useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import { kvPresentationLabel, KvPresentationSwitch, useKvDesktop, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import type { BarDatum, BarsAverage, BarsAxis } from '@/components/people/CoachesBarsChart'
import CoachesVersusChart, { type VersusGroup, type VersusValue } from '@/components/people/CoachesVersusChart'
import type { CoachDebutItem } from '@/components/people/CoachDebutsChart'
import CountryFlag from '@/components/CountryFlag'
import ClockIcon from '@/components/icons/ClockIcon'
import { CalendarIcon, PeopleIcon, PersonIcon, PitchIcon, ShirtIcon } from '@/components/kadra-v2/KadraV2Icons'
import { AssistIcon, GoalIcon, MissedPenaltyIcon, PenaltyGoalIcon, RedCardIcon, SavedPenaltyIcon, YellowCardIcon } from '@/components/icons'
import { KvDivider, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvModeSwitch, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvElevenLoading, KvElevenShortcut, KvExpandChevron, KvExpansion, KvExpansionActions, KvExpansionLink, kvGroupRowClass, KvMatchLine, kvOrderExpansion, kvScrollToEleven } from '@/components/kadra-v2/KadraV2Expand'
import type { KvElevenGroup, KvElevenGroups } from '@/components/kadra-v2/KvBestEleven'
import { buildBestEleven } from '@/lib/public/players/bestEleven'
import type { PlayerClubs } from '@/lib/public/clubs/clubs'
import {
  formatPointsPerMatch,
  KV_HEAD_HEIGHT,
  KV_ORDER_AGE,
  KV_RESPONSIVE_GRID,
  KV_TONE_CLASS,
  KvBadge,
  KvDiffValue,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvOrderLabels,
} from '@/components/kadra-v2/KadraV2Table'
import { activeFilterChips, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import { KvDecadeLegend, KvDecadesToggle, kvDecadeAttr, kvDecadesReason, kvDecadesRowsReason, kvPersonDecades, useKvDecades } from '@/components/kadra-v2/KadraV2Decades'
import { careerDecades } from '@/lib/public/decades'
import { formatDate } from '@/lib/matches/display'
import { editionPhaseLabel, matchCompetitionLabel, matchCompetitionTooltip, rotationEditionKey } from '@/lib/public/matches/editions'
import {
  allowedMatches,
  buildMatchFilterOptions,
  cascadeVenueSelection,
  countActiveMatchFilters,
  EMPTY_MATCH_FILTERS,
  readMatchFilters,
  writeMatchFilters,
  type DisabledMatchFilters,
  type MatchFilterState,
  type Perspective,
} from '@/lib/public/filters/matchFilters'
import { scoreTooltip, teamFifaOfSide, teamNameOfSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { polandGlobalStats } from '@/lib/public/matches/stats'
import { BENCH_EFFECTS, BENCH_OUTCOME_WORDS, benchResult, type BenchEffect, type BenchResult } from '@/lib/public/matches/squad'
import {
  coachStats,
  compareRowsChronologically,
  partnersOf,
  rowsOfMode,
  type CoachPartner,
  type CoachRow,
  type CoachStats,
  type CoachesMode,
  type PublicCoach,
} from '@/lib/public/coaches/coaches'
import { buildPolandTenures, numberPolandCoaches, numberRivalCoaches, substituteOnlyCoaches, substitutedCoachByMatch, type CoachTenure } from '@/lib/public/coaches/tenures'
import { ageOn, displayName, formatAge, POLISH_COLLATOR, shortDisplayName, type PersonAge } from '@/lib/public/people'
import { anyCardMatch, cardsCount, CARDS_SINCE_NOTE, NO_CARD_MATCHES_MESSAGE } from '@/lib/public/cards'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import type { PlayerRow, PublicPlayer } from '@/lib/public/players/players'
import { alsoPlayerCountries, alsoPlayerTooltip, dualTally, type DualTally, type RoleTally } from '@/lib/public/dualRoles'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

type Mode = CoachesMode
// Zakładki: Polska — Ogólne · Kadencje · Bramki · Zawodnicy · Kartki · Karne i ET · Wiek;
// Rywale — Ogólne · Bramki · Wiek (Karne i ET usunięte 2026-12-08: po kilka serii i dogrywek — miejsce na nie w karcie
// Kraje → Rywale, TODO.md).
type Tab = 'general' | 'chronology' | 'goals' | 'squad' | 'cards' | 'decide' | 'age'
type SortDir = 'asc' | 'desc'
// Widok = zestaw kolumn albo grupowanie (jak Występy w Piłkarzach): Rywale → Ogólne „Wg reprezentacji”;
// Bramki — „Bilans” / „Atak” / „Obrona” / „Strzelcy” (Polska); Zawodnicy — „Wszyscy” / „Ulubieni” / „Kapitanowie” /
// „Debiuty” / „Zmiennicy”; Kartki — „Polska” / „Polska a rywal”; Karne i ET — „Karne Polski” / „Karne rywala” / „Dogrywki i serie”.
// Ogólne → „Też piłkarz” (Polska i Rywale, 2026-12-14): trenerzy, którzy byli też piłkarzami po tej samej stronie.
// Kadencje → „Pierwszy mecz” (2026-12-21, uwaga testerów): pierwszy mecz każdego trenera na ławce Polski.
type View = 'all' | 'firstMatch' | 'byteam' | 'alsoPlayer' | 'balance' | 'attack' | 'defense' | 'scorers' | 'favorites' | 'captains' | 'debuts' | 'subs' | 'own' | 'rival' | 'penalties' | 'against' | 'extratime'
// Przełączniki (łączą się z każdym widokiem): Polacy / Zagraniczni (kraj reprezentowany trenera; tylko Polska → Ogólne),
// próg meczów „>1” / „>5” (tylko Polska).
type Nationality = 'all' | 'polish' | 'foreign'
type MinApps = 'all' | 'gt1' | 'gt5'

type SortKey =
  | 'number' | 'matches' | 'wins' | 'draws' | 'losses' | 'scored' | 'conceded' | 'diff' | 'ppm' | 'winPct'
  | 'start' | 'days'
  // Pierwszy mecz: rozgrywki (o stawkę / towarzyski); bramki pierwszego meczu — scored / conceded / diff, cały bilans
  // w kadrze — matches / ppm.
  | 'fmComp'
  | 'birth' | 'age' | 'span'
  | 'debutants' | 'debutGoals' | 'debutsPerMatch'
  | 'scoredPm' | 'concededPm' | 'totalPm' | 'cleanSheets' | 'noGoal'
  | 'topScorer' | 'scorerCount' | 'topGoals' | 'topShare'
  | 'players' | 'changesPm' | 'lineupAge' | 'captains' | 'mainCaptain' | 'captainShare'
  | 'favorite' | 'favApps' | 'favShare'
  // Zmiennicy: gole i asysty wchodzących z ławki, część goli drużyny, punkty z ich goli.
  | 'benchGoals' | 'benchAssists' | 'benchShare' | 'benchPoints'
  | 'yellow' | 'red' | 'cardsPm' | 'noCard' | 'cards' | 'rivalCards' | 'cardsDiff' | 'rivalRed'
  | 'penTaken' | 'penGoals' | 'penSaved' | 'penMissed' | 'penRate'
  | 'rpenTaken' | 'rpenGoals' | 'rpenSaved' | 'rpenMissed' | 'rpenRate'
  | 'shootouts' | 'soWon' | 'soLost'
  | 'extraTime' | 'etWins' | 'etDraws' | 'etLosses'
  // Też piłkarz: jako piłkarz — mecze (zagrane), gole, Pkt/mecz; łącznie — mecze (każdy raz), Pkt/mecz.
  | 'pMatches' | 'pGoals' | 'pPpm' | 'dMatches' | 'dPpm'

const SORT_KEYS: readonly SortKey[] = [
  'number', 'matches', 'wins', 'draws', 'losses', 'scored', 'conceded', 'diff', 'ppm', 'winPct', 'start', 'days', 'fmComp', 'birth', 'age', 'span',
  'debutants', 'debutGoals', 'debutsPerMatch', 'scoredPm', 'concededPm', 'totalPm', 'cleanSheets', 'noGoal', 'scorerCount', 'topGoals', 'topShare', 'players', 'changesPm', 'lineupAge', 'captains', 'captainShare',
  'favApps', 'favShare', 'benchGoals', 'benchAssists', 'benchShare', 'benchPoints', 'yellow', 'red', 'cardsPm', 'noCard', 'cards', 'rivalCards', 'cardsDiff', 'rivalRed', 'penTaken', 'penGoals', 'penSaved', 'penMissed', 'penRate', 'rpenTaken', 'rpenGoals', 'rpenSaved', 'rpenMissed', 'rpenRate', 'shootouts', 'soWon', 'soLost',
  'extraTime', 'etWins', 'etDraws', 'etLosses', 'pMatches', 'pGoals', 'pPpm', 'dMatches', 'dPpm',
]

// Sortowanie dostępne na zakładce (stan domyślny nie trafia do URL).
type SortSpec = { readonly keys: readonly SortKey[]; readonly key: SortKey; readonly dir: SortDir }

const CHRONOLOGY_SORT: SortSpec = { keys: ['start', 'days', 'matches'], key: 'start', dir: 'desc' }
// Pierwszy mecz: na start od aktualnego trenera (jak Nr w Ogólnych); bramki — pierwszego meczu, Mecze i Pkt/mecz — w kadrze.
const FIRST_MATCH_SORT: SortSpec = { keys: ['number', 'fmComp', 'scored', 'conceded', 'diff', 'matches', 'ppm'], key: 'number', dir: 'desc' }

// Pierwsze kliknięcie: wiek od najmłodszego, reszta od największej wartości.
function firstDirOf(key: SortKey): SortDir {
  // Wiek — od najmłodszego; Rotacja składu — od najstabilniejszego składu.
  return key === 'age' || key === 'changesPm' || key === 'lineupAge' ? 'asc' : 'desc'
}

// Kartki: żółte i czerwone kartki od 31 maja 1970 r. (MŚ w Meksyku) — zakładka Kartki liczy zawsze tylko mecze od tego
// dnia (2026-12-08: zamiast przełącznika „Po 1970” — wcześniejsze mecze tylko zaniżały średnie); informacja w dymkach
// widoków, kolumny Mecze, ramki i pod wykresem. Data i opis — wspólne dla kart (`lib/public/cards`).

// Widoki zakładki (pierwszy = na start).
function viewOptionsOf(mode: Mode, tab: Tab): Array<{ key: View; label: string; title?: string }> {
  if (tab === 'chronology') {
    return [
      { key: 'all', label: 'Wszystkie', title: 'Kadencje i zastępstwa trenerów Polski: długość, bilans i pierwszy mecz kadencji' },
      { key: 'firstMatch', label: 'Pierwszy mecz', title: 'Pierwszy mecz każdego trenera na ławce Polski (także w zastępstwie): wynik, rozgrywki — o stawkę czy towarzyski — i cały bilans w kadrze; wykres — jak kończyły się pierwsze mecze' },
    ]
  }
  // Też piłkarz (2026-12-14) — po prawej, jak „Też trener” w Piłkarzach.
  const alsoPlayer = {
    key: 'alsoPlayer' as const,
    label: 'Też piłkarz',
    title: mode === 'rivals'
      ? 'Trenerzy rywali, którzy grali też przeciw Polsce jako piłkarze: mecze i punkty na mecz jako trener, mecze, gole i punkty jako piłkarz i łącznie'
      : 'Trenerzy Polski, którzy grali też w reprezentacji Polski: mecze i punkty na mecz jako trener, mecze, gole i punkty jako piłkarz i łącznie',
  }
  if (tab === 'general' && mode === 'rivals') {
    return [
      { key: 'all', label: 'Wszyscy' },
      { key: 'byteam', label: 'Wg reprezentacji', title: 'Reprezentacje, które grały z Polską — po rozwinięciu ich trenerzy (bilans reprezentacji: każdy mecz raz, także przy dwóch trenerach)' },
      alsoPlayer,
    ]
  }
  if (tab === 'general') return [{ key: 'all', label: 'Wszyscy' }, alsoPlayer]
  if (tab === 'squad') {
    return [
      { key: 'all', label: 'Wszyscy', title: 'Zawodnicy w meczach trenera i rotacja składu (nowi w 1. składzie z meczu na mecz)' },
      { key: 'favorites', label: 'Ulubieni', title: 'Ulubiony zawodnik trenera — najczęściej grający w jego meczach — i w ilu procentach meczów zagrał; po rozwinięciu wszyscy zawodnicy' },
      { key: 'captains', label: 'Kapitanowie', title: 'Kapitanowie w meczach trenera: ilu różnych, główny kapitan i w ilu meczach nosił opaskę' },
      { key: 'debuts', label: 'Debiuty', title: 'Zawodnicy, którzy zadebiutowali w reprezentacji w meczach trenera' },
      { key: 'subs', label: 'Zmiennicy', title: 'Gole i asysty zawodników, którzy weszli z ławki w meczach trenera, i ile punktów dały ich gole (wynik meczu a wynik bez nich); po rozwinięciu — mecze' },
    ]
  }
  // Bramki (2026-12-08, wariant wybrany przez użytkownika): zamiast jednego szerokiego widoku — Bilans, Atak, Obrona.
  if (tab === 'goals') {
    return [
      { key: 'balance', label: 'Bilans', title: 'Bramki strzelone i stracone, różnica, gole w meczu (obie drużyny)' },
      { key: 'attack', label: 'Atak', title: 'Bramki strzelone — razem i na mecz — i w ilu procentach meczów nie było strzelonego gola' },
      { key: 'defense', label: 'Obrona', title: 'Bramki stracone — razem i na mecz — i w ilu procentach meczów nie było straconego gola (czyste konta)' },
      ...(mode === 'poland'
        ? [{ key: 'scorers' as const, label: 'Strzelcy', title: 'Najlepszy strzelec za trenera i jaką część goli drużyny strzelił; po rozwinięciu wszyscy strzelcy' }]
        : []),
    ]
  }
  // Karne i ET (tylko Polska). 2026-12-08: dodane Karne rywala; Seria karnych i Dogrywki w jednym widoku (po kilka meczów).
  if (tab === 'decide') {
    return [
      { key: 'penalties', label: 'Karne Polski', title: 'Rzuty karne Polski w czasie gry (bez serii rzutów karnych)' },
      { key: 'against', label: 'Karne rywala', title: 'Rzuty karne rywala w czasie gry — podyktowane przeciw Polsce; Obronione — przez bramkarza Polski' },
      {
        key: 'extratime',
        label: 'Dogrywki i serie',
        title: 'Mecze z dogrywką (także złoty gol) i mecze rozstrzygnięte w serii rzutów karnych: wynik po dogrywce i wynik serii',
      },
    ]
  }
  // Kartki (2026-12-08): Polska — kartki Polski; Polska a rywal — porównanie w tych samych meczach.
  if (tab === 'cards') {
    return [
      { key: 'own', label: 'Polska', title: `Kartki zawodników Polski: żółte, czerwone, na mecz i w ilu procentach meczów nie było kartki. ${CARDS_SINCE_NOTE}` },
      {
        key: 'rival',
        label: 'Polska a rywal',
        title: `Kartki Polski i rywala w tych samych meczach (ci sami sędziowie, ta sama epoka): różnica i czerwone kartki; wykres — kartki na mecz. ${CARDS_SINCE_NOTE}`,
      },
    ]
  }
  return [{ key: 'all', label: 'Wszyscy' }]
}

function viewAllowed(view: View, mode: Mode, tab: Tab): boolean {
  return viewOptionsOf(mode, tab).some((option) => option.key === view)
}

function defaultViewOf(mode: Mode, tab: Tab): View {
  return viewOptionsOf(mode, tab)[0].key
}

// Zakładki trybu.
function tabAllowed(tab: Tab, mode: Mode): boolean {
  return mode === 'poland' || (tab !== 'chronology' && tab !== 'squad' && tab !== 'cards' && tab !== 'decide')
}

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp) — wspólne dla kart V2.
type UiState = MatchFilterState & {
  mode: Mode
  tab: Tab
  q: string
  sort: SortKey | null
  dir: SortDir
  view: View
  nat: Nationality
  minApps: MinApps
  // Telefon: statystyka w kolumnie zmiennej, gdy „Według” wskazuje kolumnę stałą albo numer (ostatnio wybrana).
  show: SortKey | null
  // Forma prezentacji (`as=chart`): Polska → Ogólne → Wszyscy, Kadencje, Bramki → Bilans, Zawodnicy → Wszyscy,
  // Kartki → Polska a rywal. `as=eleven` — Jedenastka trenera (Polska → Zawodnicy → Wszyscy / Ulubieni).
  as: 'table' | 'chart' | 'eleven'
  // Jedenastka: wybrany trener (`eg` = id trenera); brak albo spoza listy — najnowszy trener (ostatni pierwszy mecz).
  eg: string | null
  // Wykres Ogólnych — „Na wykresie” (`cshow`): bilans meczów Z / R / P (domyślnie), Pkt/mecz, Polacy a zagraniczni.
  cshow: ChartShow
  // ☑ „Rotacja w edycji” (Polska → Zawodnicy → Wszyscy, `rot=ed`): mecz MŚ / ME / LN z poprzednim meczem trenera
  // tej samej edycji i fazy, towarzyski i IO — z poprzednim meczem trenera (zawsze w tej samej kadencji).
  rotEd: boolean
}

// Ogólne: matches / ppm / versus; Zawodnicy → Wszyscy: changes / age.
// Wiek: coachAge / tenure.
type ChartShow = 'matches' | 'ppm' | 'versus' | 'changes' | 'age' | 'coachAge' | 'tenure' | 'benchShare' | 'benchPoints'
const CHART_SHOWS: readonly ChartShow[] = ['matches', 'ppm', 'versus', 'changes', 'age', 'coachAge', 'tenure', 'benchShare', 'benchPoints']

const TABS: readonly Tab[] = ['general', 'chronology', 'goals', 'squad', 'cards', 'decide', 'age']
const VIEWS: readonly View[] = ['all', 'firstMatch', 'byteam', 'alsoPlayer', 'balance', 'attack', 'defense', 'scorers', 'favorites', 'captains', 'debuts', 'subs', 'own', 'rival', 'penalties', 'against', 'extratime']

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const mode: Mode = params.get('coachMode') === 'rivals' ? 'rivals' : 'poland'
  const rawTab = params.get('tab')
  const rawView = params.get('view')
  // Dawne adresy: view=tenure = Kadencje; tab=debuts = Zawodnicy → Debiuty; view=polish / foreign = przełącznik;
  // view=shootout (Seria karnych) = Dogrywki i serie.
  const legacyTab: Tab | null = rawTab === 'debuts' ? 'squad' : rawView === 'tenure' ? 'chronology' : null
  const requestedTab = legacyTab ?? TABS.find((tab) => tab === rawTab) ?? 'general'
  const tab: Tab = tabAllowed(requestedTab, mode) ? requestedTab : 'general'
  const requestedView = rawTab === 'debuts' ? 'debuts' : rawView === 'shootout' ? 'extratime' : VIEWS.find((view) => view === rawView) ?? null
  // Dawne adresy (wiek w dwóch kolumnach): ageFirst = Wiek ▲ (najmłodsi), ageLast = Wiek ▼ (najstarsi).
  const urlSort = params.get('sort')
  const legacyDir: SortDir | null = urlSort === 'ageFirst' ? 'asc' : urlSort === 'ageLast' ? 'desc' : null
  const rawSort = legacyDir ? 'age' : urlSort
  const nat = params.get('nat') === 'pl' || rawView === 'polish' ? 'polish' : params.get('nat') === 'zag' || rawView === 'foreign' ? 'foreign' : 'all'
  return {
    ...readMatchFilters(params),
    mode,
    tab,
    q: params.get('q') ?? '',
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: legacyDir ?? (params.get('dir') === 'asc' ? 'asc' : 'desc'),
    view: requestedView && viewAllowed(requestedView, mode, tab) ? requestedView : defaultViewOf(mode, tab),
    nat,
    minApps: params.get('min') === '5' ? 'gt5' : params.get('min') === '1' ? 'gt1' : 'all',
    show: SORT_KEYS.find((key) => key === params.get('show')) ?? null,
    as: params.get('as') === 'chart' ? 'chart' : params.get('as') === 'eleven' ? 'eleven' : 'table',
    eg: params.get('eg') || null,
    cshow: CHART_SHOWS.find((key) => key === params.get('cshow')) ?? 'matches',
    rotEd: params.get('rot') === 'ed',
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.mode === 'rivals') params.set('coachMode', 'rivals')
  if (state.tab !== 'general') params.set('tab', state.tab)
  if (state.q.trim()) params.set('q', state.q.trim())
  writeMatchFilters(params, state)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  if (state.view !== defaultViewOf(state.mode, state.tab)) params.set('view', state.view)
  if (state.nat !== 'all') params.set('nat', state.nat === 'polish' ? 'pl' : 'zag')
  if (state.minApps !== 'all') params.set('min', state.minApps === 'gt5' ? '5' : '1')
  if (state.show) params.set('show', state.show)
  if (state.as !== 'table') params.set('as', state.as)
  if (state.as === 'eleven' && state.eg) params.set('eg', state.eg)
  // Tryb wykresu tylko przy wykresie — tabela go nie pamięta (nowy widok i ikonka zaczynają od trybu na start).
  if (state.as === 'chart' && state.cshow !== 'matches') params.set('cshow', state.cshow)
  if (state.rotEd && state.mode === 'poland' && state.tab === 'squad' && state.view === 'all') params.set('rot', 'ed')
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Formatowanie
// ---------------------------------------------------------------------------

function datesLabel(first: CoachRow, last: CoachRow): string {
  return first.match.idx === last.match.idx ? formatDate(first.match.date) : `${formatDate(first.match.date)} – ${formatDate(last.match.date)}`
}

function matchesPhrase(count: number): string {
  return `${formatNumber(count)} ${pluralPl(count, 'mecz', 'mecze', 'meczów')}`
}

function matchLabel(row: CoachRow): string {
  return `${formatDate(row.match.date)} · ${row.match.homeTeamName} – ${row.match.awayTeamName}`
}

function uniqueNames(partners: Array<CoachPartner | undefined>): string[] {
  return [...new Set(partners.filter((partner): partner is CoachPartner => Boolean(partner)).map((partner) => partner.name))]
}

// Rozpiętość: poniżej roku same dni ("40 dni"), dalej lata i dni.
function formatSpan(span: PersonAge): string {
  return span.years > 0 ? formatAge(span) : `${span.days} ${span.days === 1 ? 'dzień' : 'dni'}`
}

// Długość kadencji w latach i dniach („4 l. 223 dni”, poniżej roku same dni) — kalendarzowo, z oboma dniami
// (pierwszy i ostatni mecz) włącznie, jak liczba dni kadencji: jeden mecz = „1 dzień”.
// Długość kadencji w latach i dniach (oba dni włącznie).
function tenureSpan(first: CoachRow, last: CoachRow): PersonAge | null {
  const [y, m, d] = last.match.date.split('-').map(Number)
  const dayAfter = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
  return ageOn(first.match.date, dayAfter)
}

function tenureLength(first: CoachRow, last: CoachRow): string {
  const span = tenureSpan(first, last)
  if (!span) return '–'
  const days = `${span.days} ${span.days === 1 ? 'dzień' : 'dni'}`
  return span.years > 0 ? `${span.years} l. ${days}` : days
}

// Średnia (dni) w latach z jednym miejscem po przecinku, np. „48,3 l.”.
function formatYears(days: number | null): string {
  return days === null ? '–' : `${(days / 365.2425).toFixed(1).replace('.', ',')} l.`
}

// Dymek na nazwisku: data i kraj urodzenia (historyczny, z dopiskiem obecnego), data śmierci.
function birthTooltip(coach: PublicCoach, showDate = true): string | undefined {
  const country = coach.birth_country_name
    ? coach.birth_country_current_name && coach.birth_country_current_name !== coach.birth_country_name
      ? `${coach.birth_country_name} (dziś ${coach.birth_country_current_name})`
      : coach.birth_country_name
    : null
  const lines = [
    showDate && coach.birth_date ? `Data urodzenia: ${formatDate(coach.birth_date)}` : null,
    country ? `Kraj urodzenia: ${country}` : null,
    coach.death_date ? `Data śmierci: ${formatDate(coach.death_date)}` : null,
  ].filter(Boolean)
  return lines.length > 0 ? lines.join('\n') : undefined
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: kreski w nagłówku i w wierszach stoją w tych samych miejscach)
// ---------------------------------------------------------------------------

// short — napis na telefonie (nagłówek kolumny zmiennej, liczby nad rozwinięciem), gdy `label` jest jednoznaczny
// tylko pod podpisem grupy (Kartki → Polska a rywal: „Polska” / „Rywal” w grupach Kartki i Czerwone).
// pokaz — nazwa w „Według”, gdy inna niż POKAZ_LABELS (Też piłkarz: „Jako trener (mecze)”).
type CoachColumn = KvHeadColumn & { key: SortKey; width: string; short?: string; pokaz?: string }

const COL: Record<'matches' | 'wins' | 'draws' | 'losses' | 'scored' | 'conceded' | 'diff' | 'ppm' | 'winPct', CoachColumn> = {
  matches: { key: 'matches', label: 'Mecze', title: 'Liczba meczów', width: '4rem', filters: 'applied' },
  wins: { key: 'wins', label: 'Z', title: 'Zwycięstwa', width: '2.75rem', tone: 'win', filters: 'applied' },
  draws: { key: 'draws', label: 'R', title: 'Remisy (także mecze rozstrzygnięte w karnych)', width: '2.75rem', tone: 'draw', filters: 'applied' },
  losses: { key: 'losses', label: 'P', title: 'Porażki', width: '2.75rem', tone: 'loss', filters: 'applied' },
  scored: { key: 'scored', label: '+', title: 'Bramki zdobyte', width: '2.75rem', filters: 'applied' },
  conceded: { key: 'conceded', label: '−', title: 'Bramki stracone', width: '2.75rem', filters: 'applied' },
  diff: { key: 'diff', label: '+/−', title: 'Różnica bramek', width: '3rem', filters: 'applied' },
  ppm: { key: 'ppm', label: 'Pkt/mecz', title: 'Średnia punktów na mecz (3 za zwycięstwo, 1 za remis; karne = remis)', width: '5rem', filters: 'applied' },
  winPct: { key: 'winPct', label: '% zw.', title: 'Procent zwycięstw (zwycięstwa / mecze)', width: '4rem', filters: 'applied' },
}
const BALANCE_GROUPS: Array<{ label: string; columns: CoachColumn[] }> = [
  { label: 'Bilans', columns: [COL.matches, COL.wins, COL.draws, COL.losses] },
  { label: 'Bramki', columns: [COL.scored, COL.conceded, COL.diff] },
  { label: 'Skuteczność', columns: [COL.ppm, COL.winPct] },
]
const rem = (width: string) => Number.parseFloat(width)
const groupWidth = (columns: readonly CoachColumn[]) => `${columns.reduce((sum, column) => sum + rem(column.width), 0)}rem`

// Debiuty: Mecze trenera i debiutanci (debiut = pierwszy występ zawodnika w reprezentacji).
const DEBUT_COL: Record<'debutants' | 'debutGoals' | 'debutsPerMatch', CoachColumn> = {
  debutants: { key: 'debutants', label: 'Debiutanci', title: 'Zawodnicy, którzy zadebiutowali w reprezentacji w meczach trenera (przy wspólnym prowadzeniu — każdemu z trenerów)', width: '5.75rem', filters: 'applied' },
  debutGoals: { key: 'debutGoals', label: 'Gole', title: 'Gole debiutantów w meczu debiutu', width: '4rem', filters: 'applied' },
  debutsPerMatch: { key: 'debutsPerMatch', label: 'Na mecz', title: 'Debiutanci na mecz trenera (debiutanci / mecze)', width: '4.75rem', filters: 'applied' },
}
const DEBUT_GROUPS: Array<{ label: string; columns: CoachColumn[] }> = [
  { label: 'Mecze', columns: [COL.matches] },
  { label: 'Debiuty', columns: [DEBUT_COL.debutants, DEBUT_COL.debutGoals, DEBUT_COL.debutsPerMatch] },
]

// Bramki: średnie na mecz, mecze bez straconego gola i bez strzelonego (z wyniku meczu).
const GOAL_COL: Record<'scoredPm' | 'concededPm' | 'totalPm' | 'cleanSheets' | 'noGoal', CoachColumn> = {
  scoredPm: { key: 'scoredPm', label: 'Zdob./mecz', title: 'Bramki zdobyte na mecz', width: '4.75rem', filters: 'applied' },
  concededPm: { key: 'concededPm', label: 'Strac./mecz', title: 'Bramki stracone na mecz', width: '4.75rem', filters: 'applied' },
  totalPm: { key: 'totalPm', label: 'Gole/mecz', title: 'Średnia goli w meczu — obie drużyny razem (z wyniku meczu)', width: '4.75rem', filters: 'applied' },
  cleanSheets: { key: 'cleanSheets', label: 'Czyste konta', title: 'W ilu procentach meczów drużyna nie straciła gola (w dymku — liczba meczów)', width: '6.5rem', filters: 'applied' },
  noGoal: { key: 'noGoal', label: 'Bez gola', title: 'W ilu procentach meczów drużyna nie strzeliła gola (w dymku — liczba meczów)', width: '5.5rem', filters: 'applied' },
}
// Zawodnicy: ilu różnych zawodników zagrało, stabilność składu, kapitanowie (zbiór piłkarzy Polski).
const SQUAD_COL: Record<'players' | 'changesPm' | 'lineupAge' | 'captains' | 'mainCaptain' | 'captainShare', CoachColumn> = {
  players: { key: 'players', label: 'Zawodnicy', title: 'Ilu różnych zawodników zagrało w meczach trenera', width: '6rem', filters: 'applied' },
  changesPm: {
    key: 'changesPm',
    // Dawniej „Zmiany/mecz” — zmiana nazwy 2026-12-09 (decyzja użytkownika): „zmiany” kojarzyły się ze zmianami w trakcie
    // meczu (wejścia z ławki), a miara liczy przetasowanie 1. składu między meczami.
    label: 'Rotacja składu',
    title: 'Rotacja składu: średnio ilu zawodników z 1. składu nie zaczynało poprzedniego meczu trenera (w tej samej kadencji). Mniej = stabilniejszy skład. Jeden mecz — „–”. Z polem „Rotacja w edycji” (pasek Pokaż) mecz MŚ, ME albo Ligi Narodów — względem poprzedniego meczu trenera z tej samej edycji (eliminacje z barażami i turniej osobno), towarzyski i IO — względem poprzedniego meczu trenera. Filtry tylko ukrywają mecze.',
    width: '6.5rem',
    filters: 'applied',
  },
  lineupAge: { key: 'lineupAge', label: 'Wiek składu', title: 'Średni wiek zawodników 1. składu w meczach trenera (w dniu meczu)', width: '6rem', filters: 'applied' },
  captains: { key: 'captains', label: 'Kapitanowie', title: 'Ilu różnych zawodników było kapitanem w meczach trenera', width: '6.75rem', filters: 'applied' },
  mainCaptain: {
    key: 'mainCaptain',
    label: 'Główny kapitan',
    title: 'Najczęstszy kapitan w meczach trenera (remis — ten, który nosił opaskę później; „+X” — ilu jeszcze tyle samo razy)',
    width: '10rem',
    filters: 'applied',
    sortable: false,
  },
  captainShare: { key: 'captainShare', label: 'Z opaską', title: 'W ilu procentach meczów trenera (z wpisanym kapitanem) opaskę nosił główny kapitan', width: '5.5rem', filters: 'applied' },
}
// Ulubieni: najczęściej grający zawodnik trenera (choćby minutę) i w ilu procentach meczów zagrał.
const FAVORITE_COL: Record<'favorite' | 'favApps' | 'favShare', CoachColumn> = {
  favorite: {
    key: 'favorite',
    label: 'Ulubiony zawodnik',
    title: 'Zawodnik, który zagrał (choćby minutę) w największej liczbie meczów trenera. Remis — więcej meczów w 1. składzie, potem alfabetycznie; „+X” — ilu jeszcze zagrało tyle samo razy',
    width: '11rem',
    filters: 'applied',
    sortable: false,
  },
  favApps: { key: 'favApps', label: 'Występy', title: 'W ilu meczach trenera zagrał ulubiony zawodnik', width: '4.75rem', filters: 'applied' },
  favShare: { key: 'favShare', label: '% meczów', title: 'W ilu procentach meczów trenera (z wpisanym składem) zagrał ulubiony zawodnik', width: '5.5rem', filters: 'applied' },
}
// Kartki zawodników Polski i rywala; kartki = pokazane kartki: żółte (także druga żółta) + bezpośrednie czerwone.
const CARD_COL: Record<'yellow' | 'red' | 'cardsPm' | 'noCard' | 'cards' | 'rivalCards' | 'cardsDiff' | 'rivalRed', CoachColumn> = {
  yellow: { key: 'yellow', label: 'Żółte', title: 'Żółte kartki zawodników Polski (także druga żółta)', width: '4.5rem', filters: 'applied' },
  red: { key: 'red', label: 'Czerwone', title: 'Czerwone kartki zawodników Polski (także za drugą żółtą)', width: '5.5rem', filters: 'applied' },
  cardsPm: { key: 'cardsPm', label: 'Kartki/mecz', title: 'Kartki na mecz — pokazane kartki (żółte i bezpośrednie czerwone) / mecze', width: '6rem', filters: 'applied' },
  noCard: { key: 'noCard', label: 'Bez kartki', title: 'W ilu procentach meczów zawodnicy Polski nie dostali żadnej kartki (w dymku — liczba meczów)', width: '5.75rem', filters: 'applied' },
  cards: { key: 'cards', label: 'Polska', short: 'Kartki PL', title: 'Kartki zawodników Polski — żółte (także druga żółta) i bezpośrednie czerwone', width: '4.5rem', filters: 'applied' },
  rivalCards: { key: 'rivalCards', label: 'Rywal', short: 'Kartki ryw.', title: 'Kartki zawodników rywala w tych samych meczach — żółte (także druga żółta) i bezpośrednie czerwone', width: '4.5rem', filters: 'applied' },
  cardsDiff: { key: 'cardsDiff', label: '+/−', title: 'Różnica kartek: Polska minus rywal (na minusie — Polska dostała mniej kartek niż rywal)', width: '3.75rem', filters: 'applied' },
  rivalRed: { key: 'rivalRed', label: 'Rywal', short: 'Czerw. ryw.', title: 'Czerwone kartki zawodników rywala (także za drugą żółtą)', width: '4.5rem', filters: 'applied' },
}
// Kartki: Mecze — tylko od 31 maja 1970 r.
const CARD_MATCHES_GROUP: { label: string; columns: CoachColumn[] } = { label: 'Mecze', columns: [{ ...COL.matches, title: `Liczba meczów. ${CARDS_SINCE_NOTE}` }] }
// Karne w meczu (Polska), serie rzutów karnych i dogrywki (z katalogu meczów).
const DECIDE_COL: Record<'penTaken' | 'penGoals' | 'penSaved' | 'penMissed' | 'penRate' | 'shootouts' | 'soWon' | 'soLost' | 'extraTime' | 'etWins' | 'etDraws' | 'etLosses', CoachColumn> = {
  penTaken: { key: 'penTaken', label: 'Karne', title: 'Rzuty karne Polski w czasie gry (gol + obroniony + spudłowany)', width: '4.5rem', filters: 'applied' },
  penGoals: { key: 'penGoals', label: 'Gole', title: 'Karne wykorzystane (gol)', width: '4rem', filters: 'applied' },
  penSaved: { key: 'penSaved', label: 'Obronione', title: 'Karne obronione przez bramkarza rywala', width: '5.75rem', filters: 'applied' },
  penMissed: { key: 'penMissed', label: 'Spudłowane', title: 'Karne spudłowane (obok, nad, słupek, poprzeczka)', width: '6.25rem', filters: 'applied' },
  penRate: { key: 'penRate', label: 'Skuteczność', title: 'Skuteczność: gole / karne', width: '6.25rem', filters: 'applied' },
  shootouts: { key: 'shootouts', label: 'Serie', title: 'Mecze rozstrzygnięte w serii rzutów karnych', width: '4.25rem', filters: 'applied' },
  soWon: { key: 'soWon', label: 'Wygrane', title: 'Wygrane serie rzutów karnych', width: '5.25rem', tone: 'win', filters: 'applied' },
  soLost: { key: 'soLost', label: 'Przegrane', title: 'Przegrane serie rzutów karnych', width: '5.75rem', tone: 'loss', filters: 'applied' },
  extraTime: { key: 'extraTime', label: 'Dogrywki', title: 'Mecze z dogrywką (także złoty gol)', width: '5.5rem', filters: 'applied' },
  etWins: { key: 'etWins', label: 'Z', title: 'Zwycięstwa po dogrywce', width: '2.75rem', tone: 'win', filters: 'applied' },
  etDraws: { key: 'etDraws', label: 'R', title: 'Remisy po dogrywce (dalej seria rzutów karnych)', width: '2.75rem', tone: 'draw', filters: 'applied' },
  etLosses: { key: 'etLosses', label: 'P', title: 'Porażki po dogrywce', width: '2.75rem', tone: 'loss', filters: 'applied' },
}

// Karne rywala w czasie gry (zbiór piłkarzy rywali); Obronione — przez bramkarza Polski.
const RIVAL_PEN_COL: Record<'rpenTaken' | 'rpenGoals' | 'rpenSaved' | 'rpenMissed' | 'rpenRate', CoachColumn> = {
  rpenTaken: { key: 'rpenTaken', label: 'Karne', title: 'Rzuty karne rywala w czasie gry (gol + obroniony + spudłowany)', width: '4.5rem', filters: 'applied' },
  rpenGoals: { key: 'rpenGoals', label: 'Gole', title: 'Karne rywala wykorzystane', width: '4rem', filters: 'applied' },
  rpenSaved: { key: 'rpenSaved', label: 'Obronione', title: 'Karne rywala obronione przez bramkarza Polski', width: '5.75rem', filters: 'applied' },
  rpenMissed: { key: 'rpenMissed', label: 'Spudłowane', title: 'Karne rywala spudłowane (obok, nad, słupek, poprzeczka)', width: '6.25rem', filters: 'applied' },
  rpenRate: { key: 'rpenRate', label: 'Skuteczność', title: 'Skuteczność rywala: gole / karne', width: '6.25rem', filters: 'applied' },
}

type StatGroup = { label: string; columns: CoachColumn[] }
const MATCHES_GROUP: StatGroup = { label: 'Mecze', columns: [COL.matches] }
// Strzelcy (tylko Polska): najlepszy strzelec za trenera — remis w golach: więcej goli w meczach o stawkę, potem
// alfabetycznie; „+X” = ilu jeszcze ma tyle samo goli. % goli = jego gole / wszystkie gole drużyny za trenera (z wyniku,
// także samobóje rywali i mecze bez wpisanych strzelców).
const SCORER_COL: Record<'topScorer' | 'scorerCount' | 'topGoals' | 'topShare', CoachColumn> = {
  topScorer: { key: 'topScorer', label: 'Najlepszy strzelec', title: 'Najlepszy strzelec w meczach trenera (remis: więcej goli w meczach o stawkę, potem alfabetycznie; „+X” — ilu jeszcze ma tyle samo goli)', width: '11rem', filters: 'applied', sortable: false },
  scorerCount: { key: 'scorerCount', label: 'Strzelcy', title: 'Ilu różnych zawodników strzelało gole w meczach trenera (bez samobójczych rywali)', width: '5rem', filters: 'applied' },
  topGoals: { key: 'topGoals', label: 'Gole', title: 'Gole najlepszego strzelca w meczach trenera', width: '4.5rem', filters: 'applied' },
  topShare: { key: 'topShare', label: '% goli', title: 'Jaką część wszystkich goli drużyny za trenera strzelił najlepszy strzelec (gole drużyny z wyników — także samobóje rywali)', width: '5rem', filters: 'applied' },
}
const BALANCE_GOALS_GROUPS: StatGroup[] = [
  MATCHES_GROUP,
  { label: 'Bramki', columns: [COL.scored, COL.conceded, COL.diff] },
  { label: 'Obie drużyny', columns: [GOAL_COL.totalPm] },
]
const ATTACK_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Strzelone', columns: [COL.scored, GOAL_COL.scoredPm] }, { label: '', columns: [GOAL_COL.noGoal] }]
const DEFENSE_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Stracone', columns: [COL.conceded, GOAL_COL.concededPm] }, { label: '', columns: [GOAL_COL.cleanSheets] }]
const SCORER_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Bramki', columns: [COL.scored, SCORER_COL.scorerCount] }, { label: '', columns: [SCORER_COL.topScorer, SCORER_COL.topGoals, SCORER_COL.topShare] }]
const SQUAD_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Zawodnicy', columns: [SQUAD_COL.players] }, { label: '1. skład', columns: [SQUAD_COL.changesPm, SQUAD_COL.lineupAge] }]
const FAVORITE_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: '', columns: [FAVORITE_COL.favorite, FAVORITE_COL.favApps, FAVORITE_COL.favShare] }]
const CAPTAIN_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Kapitanowie', columns: [SQUAD_COL.captains] }, { label: '', columns: [SQUAD_COL.mainCaptain, SQUAD_COL.captainShare] }]
// Zmiennicy (2026-12-22, „nos do zmian” — decyzja użytkownika): gole i asysty zawodników, którzy weszli z ławki (jak
// Piłkarze → Gole → Z ławki i Mecze → Skład → Zmiennicy), część goli drużyny i punkty z ich goli — wynik meczu a wynik
// bez nich (karne = remis; lib/public/matches/squad.ts → benchResult).
const BENCH_COL: Record<'benchGoals' | 'benchAssists' | 'benchShare' | 'benchPoints', CoachColumn> = {
  benchGoals: { key: 'benchGoals', label: 'Gole', short: 'Gole zm.', title: 'Gole zawodników, którzy weszli z ławki (także z karnych, bez samobójczych)', width: '4rem', filters: 'applied' },
  benchAssists: { key: 'benchAssists', label: 'Asysty', short: 'Asysty zm.', title: 'Asysty zawodników, którzy weszli z ławki', width: '4.5rem', filters: 'applied' },
  benchShare: {
    key: 'benchShare',
    label: '% goli',
    short: '% goli zm.',
    title: 'Jaką część goli drużyny za trenera strzelili zmiennicy (gole drużyny z wyników — także samobóje rywali)',
    width: '5rem',
    filters: 'applied',
  },
  benchPoints: {
    key: 'benchPoints',
    label: 'Pkt',
    short: 'Pkt zm.',
    title: 'Punkty dzięki golom zmienników — wynik meczu a wynik bez ich goli (np. bez nich 1:1, z nimi 2:1 = +2 pkt; karne = remis). W dymku — w ilu meczach co zmieniły',
    width: '4rem',
    filters: 'applied',
  },
}
const BENCH_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Zmiennicy', columns: [BENCH_COL.benchGoals, BENCH_COL.benchAssists, BENCH_COL.benchShare, BENCH_COL.benchPoints] }]
const CARD_GROUPS: StatGroup[] = [CARD_MATCHES_GROUP, { label: 'Kartki Polski', columns: [CARD_COL.yellow, CARD_COL.red, CARD_COL.cardsPm] }, { label: '', columns: [CARD_COL.noCard] }]
const CARD_RIVAL_GROUPS: StatGroup[] = [
  CARD_MATCHES_GROUP,
  { label: 'Kartki', columns: [CARD_COL.cards, CARD_COL.rivalCards, CARD_COL.cardsDiff] },
  { label: 'Czerwone', columns: [{ ...CARD_COL.red, label: 'Polska', short: 'Czerw. PL', width: '4.5rem' }, CARD_COL.rivalRed] },
]
const PENALTY_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Karne Polski', columns: [DECIDE_COL.penTaken, DECIDE_COL.penGoals, DECIDE_COL.penSaved, DECIDE_COL.penMissed, DECIDE_COL.penRate] }]
const RIVAL_PENALTY_GROUPS: StatGroup[] = [
  MATCHES_GROUP,
  { label: 'Karne rywala', columns: [RIVAL_PEN_COL.rpenTaken, RIVAL_PEN_COL.rpenGoals, RIVAL_PEN_COL.rpenSaved, RIVAL_PEN_COL.rpenMissed, RIVAL_PEN_COL.rpenRate] },
]
const DECIDER_GROUPS: StatGroup[] = [
  MATCHES_GROUP,
  { label: 'Dogrywki', columns: [DECIDE_COL.extraTime, DECIDE_COL.etWins, DECIDE_COL.etDraws, DECIDE_COL.etLosses] },
  { label: 'Seria karnych', columns: [DECIDE_COL.shootouts, DECIDE_COL.soWon, DECIDE_COL.soLost] },
]

// Też piłkarz (Ogólne, 2026-12-14; decyzja użytkownika): jako trener — Mecze, Pkt/mecz (u trenerów najpierw rola
// trenera); jako piłkarz — Mecze, Gole, Pkt/mecz; łącznie — Mecze, Pkt/mecz (bez goli). Telefon: stała Mecze jako trener
// („Trener”), zmienna — na start Łącznie.
function alsoPlayerGroups(mode: Mode): StatGroup[] {
  const poland = mode === 'poland'
  const points = '3 za zwycięstwo, 1 za remis; karne = remis'
  return [
    {
      label: 'Jako trener',
      columns: [
        { ...COL.matches, title: poland ? 'Mecze, w których prowadził reprezentację Polski' : 'Mecze, w których prowadził rywala Polski', short: 'Trener', pokaz: 'Jako trener (mecze)' },
        { ...COL.ppm, title: `Punkty ${poland ? 'Polski' : 'prowadzonej drużyny'} na mecz w meczach, w których ją prowadził (${points})`, short: 'Pkt tren.', pokaz: 'Jako trener (pkt/mecz)' },
      ],
    },
    {
      label: 'Jako piłkarz',
      columns: [
        { key: 'pMatches', label: 'Mecze', title: poland ? 'Mecze, w których zagrał w reprezentacji Polski (sama ławka się nie liczy)' : 'Mecze, w których zagrał przeciw Polsce', width: '4rem', short: 'Piłkarz', filters: 'applied' },
        { key: 'pGoals', label: 'Gole', title: poland ? 'Gole dla Polski (także z karnych; bez samobójczych)' : 'Gole przeciw Polsce (także z karnych; bez samobójczych)', width: '3.5rem', filters: 'applied' },
        { key: 'pPpm', label: 'Pkt/mecz', title: `Punkty ${poland ? 'Polski' : 'jego drużyny'} na mecz w meczach, w których zagrał (${points})`, width: '5rem', short: 'Pkt piłk.', filters: 'applied' },
      ],
    },
    {
      label: 'Łącznie',
      columns: [
        { key: 'dMatches', label: 'Mecze', title: 'Mecze jako trener i jako piłkarz razem (mecz, w którym i prowadził drużynę, i grał — raz)', width: '4rem', short: 'Łącznie', filters: 'applied' },
        { key: 'dPpm', label: 'Pkt/mecz', title: `Punkty na mecz ze wszystkich jego meczów — jako trener i jako piłkarz (${points})`, width: '5rem', short: 'Pkt łącz.', filters: 'applied' },
      ],
    },
  ]
}
const ALSO_PLAYER_GROUPS: Record<Mode, StatGroup[]> = { poland: alsoPlayerGroups('poland'), rivals: alsoPlayerGroups('rivals') }

// Kolumny zakładki i widoku (Kadencje i Wiek mają własny układ).
function groupsOf(tab: Tab, view: View, mode: Mode): StatGroup[] {
  if (tab === 'general' && view === 'alsoPlayer') return ALSO_PLAYER_GROUPS[mode]
  if (tab === 'goals') return view === 'scorers' ? SCORER_GROUPS : view === 'attack' ? ATTACK_GROUPS : view === 'defense' ? DEFENSE_GROUPS : BALANCE_GOALS_GROUPS
  if (tab === 'squad') return view === 'subs' ? BENCH_GROUPS : view === 'debuts' ? DEBUT_GROUPS : view === 'captains' ? CAPTAIN_GROUPS : view === 'favorites' ? FAVORITE_GROUPS : SQUAD_GROUPS
  if (tab === 'cards') return view === 'rival' ? CARD_RIVAL_GROUPS : CARD_GROUPS
  if (tab === 'decide') return view === 'extratime' ? DECIDER_GROUPS : view === 'against' ? RIVAL_PENALTY_GROUPS : PENALTY_GROUPS
  return BALANCE_GROUPS
}

// Sortowanie zakładki: numer trenera, kolumny i stan domyślny.
function sortSpecOf(mode: Mode, tab: Tab, view: View): SortSpec {
  if (tab === 'chronology') return view === 'firstMatch' ? FIRST_MATCH_SORT : CHRONOLOGY_SORT
  if (tab === 'age') return mode === 'poland' ? { keys: ['number', 'birth', 'age'], key: 'age', dir: 'asc' } : { keys: ['number', 'age', 'matches', 'span'], key: 'age', dir: 'asc' }
  const columns = groupsOf(tab, view, mode).flatMap((group) => group.columns.filter((column) => column.sortable !== false).map((column) => column.key))
  const keys: SortKey[] = ['number', ...columns]
  const key: SortKey = tab === 'general'
    ? (view === 'alsoPlayer' ? 'dMatches' : mode === 'poland' ? 'number' : 'matches')
    : tab === 'goals'
      ? (view === 'scorers' ? 'topGoals' : view === 'attack' ? 'scored' : view === 'defense' ? 'conceded' : 'diff')
      : tab === 'squad'
        ? (view === 'subs' ? 'benchPoints' : view === 'debuts' ? 'debutants' : view === 'captains' ? 'captains' : view === 'favorites' ? 'favApps' : 'players')
        : tab === 'cards'
          ? (view === 'rival' ? 'cardsDiff' : 'yellow')
          : view === 'extratime' ? 'extraTime' : view === 'against' ? 'rpenTaken' : 'penTaken'
  return { keys, key, dir: 'desc' }
}

// Telefon: kolumna stała Mecze + zmienna — na start główna liczba zakładki / widoku.
function companionOf(tab: Tab, view: View): SortKey {
  if (tab === 'goals') return view === 'scorers' ? 'topShare' : view === 'attack' ? 'scoredPm' : view === 'defense' ? 'concededPm' : 'diff'
  if (tab === 'squad') return view === 'subs' ? 'benchPoints' : view === 'debuts' ? 'debutants' : view === 'captains' ? 'captains' : view === 'favorites' ? 'favShare' : 'players'
  if (tab === 'cards') return view === 'rival' ? 'cardsDiff' : 'yellow'
  if (tab === 'decide') return view === 'extratime' ? 'extraTime' : view === 'against' ? 'rpenTaken' : 'penTaken'
  return view === 'alsoPlayer' ? 'dMatches' : 'ppm'
}


// Kadencje: bilans kadencji — sortowanie tylko po Meczach.
const TENURE_COLUMNS: CoachColumn[] = [
  { ...COL.matches, title: 'Mecze kadencji', width: '3rem', filters: 'ignored' },
  { ...COL.wins, width: '2.25rem', sortable: false, filters: 'ignored' },
  { ...COL.draws, width: '2.25rem', sortable: false, filters: 'ignored' },
  { ...COL.losses, width: '2.25rem', sortable: false, filters: 'ignored' },
]

// Kadencje → Pierwszy mecz: bramki pierwszego meczu (Polska pierwsza) i cały bilans trenera w kadrze — bez filtrów.
const FIRST_MATCH_GOAL_COLUMNS: CoachColumn[] = [
  { ...COL.scored, title: 'Bramki Polski w pierwszym meczu trenera', filters: 'ignored' },
  { ...COL.conceded, title: 'Bramki rywala w pierwszym meczu trenera', filters: 'ignored' },
  { ...COL.diff, title: 'Różnica bramek w pierwszym meczu — ▼ od najlepszego debiutu (przy tej samej — więcej strzelonych)', filters: 'ignored' },
]
const FIRST_MATCH_TOTAL_COLUMNS: CoachColumn[] = [
  { ...COL.matches, title: 'Wszystkie mecze trenera na ławce Polski (także w zastępstwie), bez filtrów', width: '3.5rem', filters: 'ignored' },
  { ...COL.ppm, title: 'Punkty na mecz we wszystkich meczach trenera w kadrze (3 za zwycięstwo, 1 za remis; karne = remis), bez filtrów', width: '4.75rem', filters: 'ignored' },
]
const FIRST_MATCH_COMP_COLUMN: CoachColumn = {
  key: 'fmComp',
  label: 'Rozgrywki',
  title: 'Rozgrywki pierwszego meczu — ▼ najpierw mecze o stawkę (eliminacje, turnieje, Liga Narodów, baraże), ▲ najpierw towarzyskie',
  width: '8rem',
  filters: 'ignored',
}

// Telefon: „Według” — pełne nazwy (zaczynają się od napisu z nagłówka) i opis kolejności słowami.
const POKAZ_LABELS: Record<SortKey, string> = {
  number: 'Nr (kolejność trenerów)',
  matches: 'Mecze',
  wins: 'Z (zwycięstwa)',
  draws: 'R (remisy)',
  losses: 'P (porażki)',
  scored: '+ (bramki zdobyte)',
  conceded: '− (bramki stracone)',
  diff: '+/− (różnica bramek)',
  ppm: 'Pkt/mecz (punkty na mecz)',
  winPct: '% zw. (procent zwycięstw)',
  start: 'Nr (kolejność kadencji)',
  days: 'Długość kadencji',
  fmComp: 'Rozgrywki (pierwszego meczu)',
  birth: 'Urodzony (data urodzenia)',
  age: 'Wiek',
  span: 'Rozpiętość',
  debutants: 'Debiutanci',
  debutGoals: 'Gole (gole debiutantów w debiucie)',
  debutsPerMatch: 'Na mecz (debiutanci na mecz)',
  scoredPm: 'Zdob./mecz (bramki zdobyte na mecz)',
  concededPm: 'Strac./mecz (bramki stracone na mecz)',
  totalPm: 'Gole/mecz (obie drużyny razem)',
  cleanSheets: 'Czyste konta (% meczów bez straconego gola)',
  noGoal: 'Bez gola (% meczów bez strzelonego gola)',
  topScorer: 'Najlepszy strzelec',
  scorerCount: 'Strzelcy (ilu różnych)',
  topGoals: 'Gole (najlepszego strzelca)',
  topShare: '% goli (najlepszego strzelca)',
  players: 'Zawodnicy (ilu różnych zagrało)',
  changesPm: 'Rotacja składu (nowi w 1. składzie z meczu na mecz)',
  lineupAge: 'Wiek składu (średni wiek 1. składu)',
  captains: 'Kapitanowie (ilu różnych)',
  mainCaptain: 'Główny kapitan',
  captainShare: 'Z opaską (główny kapitan, % meczów)',
  favorite: 'Ulubiony zawodnik',
  favApps: 'Występy (ulubionego zawodnika)',
  favShare: '% meczów (ulubionego zawodnika)',
  benchGoals: 'Gole zm. (gole zmienników)',
  benchAssists: 'Asysty zm. (asysty zmienników)',
  benchShare: '% goli zm. (część goli drużyny)',
  benchPoints: 'Pkt zm. (punkty z goli zmienników)',
  yellow: 'Żółte',
  red: 'Czerwone (kartki Polski)',
  cardsPm: 'Kartki/mecz (kartki Polski na mecz)',
  noCard: 'Bez kartki (% meczów bez kartki Polski)',
  cards: 'Kartki PL (kartki Polski)',
  rivalCards: 'Kartki ryw. (kartki rywala)',
  cardsDiff: '+/− (kartki Polski minus rywala)',
  rivalRed: 'Czerw. ryw. (czerwone kartki rywala)',
  penTaken: 'Karne (w meczu)',
  penGoals: 'Gole (karne wykorzystane)',
  penSaved: 'Obronione',
  penMissed: 'Spudłowane',
  penRate: 'Skuteczność (gole / karne)',
  shootouts: 'Serie (rzutów karnych)',
  soWon: 'Wygrane serie',
  soLost: 'Przegrane serie',
  extraTime: 'Dogrywki',
  etWins: 'Z (zwycięstwa po dogrywce)',
  etDraws: 'R (remisy po dogrywce)',
  etLosses: 'P (porażki po dogrywce)',
  rpenTaken: 'Karne (rywala)',
  rpenGoals: 'Gole (karne rywala wykorzystane)',
  rpenSaved: 'Obronione (przez bramkarza Polski)',
  rpenMissed: 'Spudłowane (karne rywala)',
  rpenRate: 'Skuteczność (rywala)',
  pMatches: 'Jako piłkarz (mecze)',
  pGoals: 'Jako piłkarz (gole)',
  pPpm: 'Jako piłkarz (pkt/mecz)',
  dMatches: 'Łącznie (mecze)',
  dPpm: 'Łącznie (pkt/mecz)',
}
// Rywale: najwyższy numer = ostatni nowy trener przeciw Polsce (u Polski — aktualny).
const RIVAL_NUMBER_ORDER: KvOrderLabels = { desc: 'od najnowszego', asc: 'od pierwszego' }

const COACH_WORDS = ['trener', 'trenerów', 'trenerów'] as const

const NUMBER_TITLE: Record<Mode, string> = {
  poland: 'Numer trenera w historii reprezentacji — kolejność pierwszego meczu z Polską, także w zastępstwie (wspólny debiut — wspólny numer)',
  rivals: 'Numer trenera przeciw Polsce — kolejność pierwszego meczu z Polską (osoba raz, także gdy prowadziła kilka reprezentacji; wspólny debiut — wspólny numer)',
}
const ORDER_LABELS: Partial<Record<SortKey, KvOrderLabels>> = {
  number: { desc: 'od aktualnego', asc: 'od pierwszego' },
  start: { desc: 'od aktualnej', asc: 'od pierwszej' },
  days: { desc: 'najdłuższe', asc: 'najkrótsze' },
  fmComp: { desc: 'najpierw o stawkę', asc: 'najpierw towarzyskie' },
  age: KV_ORDER_AGE,
  birth: { desc: 'najmłodsi', asc: 'najstarsi' },
  span: { desc: 'najdłuższa', asc: 'najkrótsza' },
  changesPm: { desc: 'największa rotacja', asc: 'najmniejsza rotacja' },
  lineupAge: { desc: 'najstarszy skład', asc: 'najmłodszy skład' },
}

// Telefon: kolumna stała Mecze, zmienna na start — główna liczba zakładki (companionOf). Wiek: stała Wiek;
// Kadencje: Okres + Długość.
const MOBILE_COL = '3.25rem'
const MOBILE_WIDE_COL = '4.25rem'

// ---------------------------------------------------------------------------
// Drobne komponenty
// ---------------------------------------------------------------------------

function substitutePhrase(names: readonly string[]): string {
  return names.length > 0 ? ` za: ${names.join(', ')}` : ''
}

// Znaczki przy nazwisku: mecze prowadzone wspólnie (ikona dwóch osób) i w zastępstwie („Z”, jak w kolumnie Nr).
// `substitutedFor` — kogo trener zastępował w meczach z `rows` (karta ustala to z kadencji). `numberShowsSubstitute` —
// „Z” stoi już w kolumnie Nr (Kadencje: wiersz zastępstwa) — bez drugiego znaczka.
function CoachBadges({
  rows,
  substitutedFor,
  substituteTenure = false,
  numberShowsSubstitute = false,
}: {
  rows: readonly CoachRow[]
  substitutedFor: readonly string[]
  substituteTenure?: boolean
  numberShowsSubstitute?: boolean
}) {
  const joint = rows.filter((row) => row.partners.length > 0)
  const substitute = substituteTenure ? 0 : rows.filter((row) => row.isSubstitute).length
  return (
    <>
      {substituteTenure && !numberShowsSubstitute ? (
        <KvBadge className="text-sky-400" tooltip={`W zastępstwie${substitutePhrase(substitutedFor)} — mecze liczą się temu trenerowi, ale nie przerywają kadencji zastępowanego`}>Z</KvBadge>
      ) : null}
      {joint.length > 0 ? (
        <KvBadge tooltip={`${matchesPhrase(joint.length)} wspólnie z: ${partnersOf(joint).map((partner) => partner.name).join(', ')} (każdy z trenerów ma cały mecz w bilansie)`}>
          <PeopleIcon className="h-3.5 w-3.5" />
        </KvBadge>
      ) : null}
      {substitute > 0 ? (
        <KvBadge className="text-sky-400" tooltip={`${substitute === rows.length ? (substitute === 1 ? 'Mecz' : 'Wszystkie mecze') : `W tym ${matchesPhrase(substitute)}`} w zastępstwie${substitutePhrase(substitutedFor)} (nie ${substitute === 1 ? 'przerywa' : 'przerywają'} kadencji zastępowanego trenera)`}>Z</KvBadge>
      ) : null}
    </>
  )
}

// Lata kadencji trenera Polski (bez filtrów — jak numer): własne kadencje, a gdy ich nie ma — zastępstwa; dymek — daty
// każdej kadencji i zastępstwa.
type CoachPeriod = { text: string; title: string }

// Nagłówek dymka okresu: zastępstwo to nie kadencja (Blaut — „Zastępstwo”, Ćmikiewicz — „Kadencja i zastępstwo”).
function periodHeading(own: number, substitutes: number): string {
  const parts = [own > 1 ? 'Kadencje' : own === 1 ? 'Kadencja' : null, substitutes > 1 ? 'zastępstwa' : substitutes === 1 ? 'zastępstwo' : null].filter(Boolean) as string[]
  const text = parts.join(' i ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function periodsOfTenures(tenures: readonly CoachTenure[]): Map<string, CoachPeriod> {
  const byCoach = new Map<string, CoachTenure[]>()
  const chronological = [...tenures].sort((a, b) => a.first.match.date.localeCompare(b.first.match.date))
  for (const tenure of chronological) byCoach.set(tenure.coach.id, [...(byCoach.get(tenure.coach.id) ?? []), tenure])
  const result = new Map<string, CoachPeriod>()
  for (const [id, list] of byCoach) {
    const own = list.filter((tenure) => !tenure.substitute)
    // Lata łączone, gdy się stykają (kadencja przerwana meczem innego trenera w tym samym roku).
    const ranges: Array<[number, number]> = []
    for (const tenure of own.length > 0 ? own : list) {
      const last = ranges[ranges.length - 1]
      if (last && tenure.fromYear <= last[1]) last[1] = Math.max(last[1], tenure.toYear)
      else ranges.push([tenure.fromYear, tenure.toYear])
    }
    const lines = list.map((tenure) => `${datesLabel(tenure.first, tenure.last)}${tenure.substitute ? ' (w zastępstwie)' : ''}`)
    result.set(id, {
      text: ranges.map(([from, to]) => formatYearRange(from, to)).join(', '),
      title: `${periodHeading(own.length, list.length - own.length)} (bez filtrów):\n${lines.join('\n')}`,
    })
  }
  return result
}

// Nazwisko (telefon: inicjał imienia, ucięte „…”, nigdy w dwóch linijkach), flagi, znaczki, strzałka rozwinięcia.
function CoachName({
  coach,
  short,
  basePath,
  flags,
  flagsOnPhone = false,
  open,
  children,
  birthDateShown = false,
  period = null,
  polandCoach = null,
  note = null,
  badge = null,
}: {
  coach: PublicCoach
  short: string
  basePath: string
  flags: Array<{ name: string; fifa: string | null }>
  // Rywale: flagi prowadzonych reprezentacji także na telefonie (Polska — kraj reprezentowany tylko na komputerze).
  flagsOnPhone?: boolean
  open: boolean
  children?: ReactNode
  // Data urodzenia widoczna obok (zakładka Wiek) — dymek pokazuje wtedy tylko kraj urodzenia.
  birthDateShown?: boolean
  // Polska (zakładki z liczbami): lata kadencji w nawiasie po nazwisku i fladze, mniejszym drukiem (tylko komputer).
  period?: CoachPeriod | null
  // Rywale: trener, który prowadził też Polskę (Santos) — mała flaga Polski na końcu (komputer: za okresem, telefon: za
  // flagami reprezentacji), w dymku lata kadencji; na telefonie te lata także w rozwinięciu.
  polandCoach?: CoachPeriod | null
  // Dopisek w dymku nazwiska (Polska: reprezentacje, które trener prowadził przeciw Polsce).
  note?: string | null
  // Znaczek na samym końcu, przed strzałką (P: trener był też piłkarzem po tej samej stronie).
  badge?: ReactNode
}) {
  const nameTooltip = [birthTooltip(coach, !birthDateShown), note].filter(Boolean).join('\n') || undefined
  return (
    <span className="flex min-w-0 items-center gap-2">
      <SmartPrefetchLink
        href={`${basePath}/${coach.id}`}
        onClick={(event) => event.stopPropagation()}
        data-tooltip={nameTooltip}
        className="kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
      >
        <span className="md:hidden">{short}</span>
        <span className="max-md:hidden">{displayName(coach)}</span>
        {coach.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
      </SmartPrefetchLink>
      {flags.map((flag) => (
        <CountryFlag
          key={flag.name}
          fifaCode={flag.fifa}
          countryName={flag.name}
          glossy
          className={`h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px] ${flagsOnPhone ? '' : 'max-md:hidden'}`}
        />
      ))}
      {period ? (
        <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={period.title}>
          ({period.text})
        </span>
      ) : null}
      {children}
      {polandCoach ? (
        <CountryFlag
          fifaCode="POL"
          countryName="Polska"
          tooltip={`Trener reprezentacji Polski: ${polandCoach.text}`}
          glossy
          className="h-[8px] w-[12px] shrink-0 md:h-[10px] md:w-[15px]"
        />
      ) : null}
      {badge}
      <KvExpandChevron open={open} />
    </span>
  )
}

// Znaczek P przy nazwisku: trener był też piłkarzem po tej samej stronie (z ról osoby — bez zbioru piłkarzy); zawsze
// ostatni (za flagami, okresem i innymi znaczkami). W widoku „Też piłkarz” — bez znaczka (każdy go ma).
function AlsoPlayerBadge({ coach, mode }: { coach: PublicCoach; mode: Mode }) {
  const countries = alsoPlayerCountries(coach, mode)
  return countries.length > 0 ? <KvBadge tooltip={alsoPlayerTooltip(countries, mode)}>P</KvBadge> : null
}

// Wynik z flagami w rozwinięciu; ramka: zwycięstwo / porażka z perspektywy trenera. Telefon: sam wynik.
// `row` — wiersz trenera albo zawodnika (Też piłkarz): wystarczą mecz i wynik z perspektywy jego drużyny.
function MatchScore({ row }: { row: { match: PublicMatch; outcome: 'W' | 'D' | 'L' | null } }) {
  const { match } = row
  const borderColor = row.outcome === 'W' ? 'var(--kv-win)' : row.outcome === 'L' ? 'var(--kv-loss)' : 'var(--kv-chip-border)'
  const flagClass = 'h-[18px] w-[27px] ring-1 ring-neutral-500/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_1px_rgba(0,0,0,0.6),0_1px_2px_rgba(0,0,0,0.7),0_4px_8px_rgba(0,0,0,0.45)] max-md:hidden'
  return (
    <span className="inline-flex items-center gap-1.5 md:gap-3">
      <CountryFlag fifaCode={match.homeFifa} countryName={match.homeTeamName} glossy className={flagClass} />
      <span
        className="inline-flex min-w-[2.75rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-1.5 py-0.5 text-[14px] font-bold tabular-nums md:min-w-[3rem] md:px-2"
        style={{ borderColor }}
        data-tooltip={scoreTooltip(match)}
      >
        {match.finalScore ?? '–'}
      </span>
      <CountryFlag fifaCode={match.awayFifa} countryName={match.awayTeamName} glossy className={flagClass} />
    </span>
  )
}

// ---------------------------------------------------------------------------
// Wiersze list
// ---------------------------------------------------------------------------

// Trener na liście Ogólne / Wiek — wszystko liczone z meczów objętych filtrami (poza numerem trenera).
type CoachEntry = {
  key: string
  coach: PublicCoach
  filteredRows: CoachRow[]
  first: CoachRow
  last: CoachRow
  stats: CoachStats
  // Numer trenera Polski / rywala (bez filtrów); null = brak (rywal bez meczu w danych).
  number: number | null
  // Prowadził Polskę tylko w zastępstwie (numer ma, kadencji nie) — wykresy: „(Z)”, węższy słupek.
  substituteOnly: boolean
  ageFirst: PersonAge | null
  ageLast: PersonAge | null
  // Od pierwszego do ostatniego meczu (wg filtrów); null = jeden mecz.
  span: PersonAge | null
  flags: Array<{ name: string; fifa: string | null }>
  // Debiuty: zawodnicy, którzy zadebiutowali w meczach trenera (wg filtrów); puste na innych zakładkach.
  debuts: CoachDebut[]
  extra: CoachExtra
  // Też piłkarz: mecze jako piłkarz (zagrane, wg filtrów) i liczby obu ról; poza tym widokiem i u trenerów, którzy nie
  // byli piłkarzami — null.
  dual: { playerRows: readonly PlayerRow[]; tally: DualTally } | null
}

type CoachDebut = { player: PublicPlayer; goals: number; row: CoachRow }
// Debiuty w rozwinięciu — jeden wiersz na mecz.
type DebutMatch = { row: CoachRow; debuts: CoachDebut[] }

function debutMatches(entry: { debuts: readonly CoachDebut[] }): DebutMatch[] {
  const byMatch = new Map<number, DebutMatch>()
  const sorted = [...entry.debuts].sort((a, b) => b.row.match.date.localeCompare(a.row.match.date) || b.row.match.idx - a.row.match.idx || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player)))
  for (const debut of sorted) {
    const group = byMatch.get(debut.row.match.idx)
    if (group) group.debuts.push(debut)
    else byMatch.set(debut.row.match.idx, { row: debut.row, debuts: [debut] })
  }
  return [...byMatch.values()]
}

// Zawodnicy Polski w meczu (zbiór piłkarzy Polski): kto zagrał, kapitanowie, kartki, karne w czasie gry.
type MatchAgg = {
  players: string[]
  // Ci sami zawodnicy co `players` (obiekty) — występy za trenera (Ulubieni).
  played: PublicPlayer[]
  // Strzelcy Polski w meczu (gole z gry i z karnych, bez samobójczych).
  scorers: Array<{ player: PublicPlayer; goals: number }>
  // Pierwszy skład (zagrali od początku); pełna jedenastka = 11. Wiek 1. składu: suma dni i liczba zawodników z datą
  // urodzenia.
  starters: string[]
  starterAgeDays: number
  starterAges: number
  captains: PublicPlayer[]
  yellow: number
  red: number
  redDirect: number
  penGoals: number
  penSaved: number
  penMissed: number
  // Zmiennicy z golem albo asystą (weszli z ławki — isStarting === false) i ich gole / asysty razem.
  bench: BenchPlayer[]
  benchGoals: number
  benchAssists: number
}

type BenchPlayer = { player: PublicPlayer; goals: number; assists: number }
// Zmiennicy w rozwinięciu — jeden wiersz na mecz z golem albo asystą zmiennika; result — wynik bez ich goli (null — bez
// goli zmienników albo bez wyniku meczu).
type BenchMatch = { row: CoachRow; players: BenchPlayer[]; goals: number; assists: number; result: BenchResult | null }

// Rywal w meczu (zbiór piłkarzy rywali): kartki — żółte (także druga żółta), czerwone (także za drugą żółtą),
// bezpośrednie czerwone; karne w czasie gry — gole, obronione (przez bramkarza Polski), spudłowane.
type RivalAgg = { yellow: number; red: number; redDirect: number; penGoals: number; penSaved: number; penMissed: number }

// Liczby trenera spoza bilansu (zakładki Bramki, Zawodnicy, Kartki, Karne i ET).
type CoachExtra = {
  cleanSheets: number
  noGoal: number
  players: number
  captains: number
  yellow: number
  red: number
  // Pokazane kartki: żółte (także druga żółta) + bezpośrednie czerwone; noCard — mecze bez kartki Polski (z wpisanym
  // składem). Rywal: pokazane kartki i czerwone (także za drugą żółtą).
  cards: number
  noCard: number
  rivalCards: number
  rivalRed: number
  penGoals: number
  penSaved: number
  penMissed: number
  // Karne rywala w czasie gry (obronione — przez bramkarza Polski).
  rivalPenGoals: number
  rivalPenSaved: number
  rivalPenMissed: number
  shootouts: number
  soWon: number
  soLost: number
  extraTime: number
  etWins: number
  etDraws: number
  etLosses: number
  // Rotacja składu: zmiany w 1. składzie względem poprzedniego meczu trenera w tej samej kadencji (oba mecze
  // z pełną jedenastką; mecz po meczu albo w edycji — `rotationByMatch`); changesByMatch — nowi w 1. składzie (id)
  // w meczu z listy, który ma mecz do porównania; comparedWith — z którym (i faza edycji w trybie „w edycji”).
  changes: number
  pairs: number
  changesByMatch: ReadonlyMap<number, string[]>
  comparedWith: ReadonlyMap<number, RotationCompared>
  // Mecze bez porównania — powód do dymku „–” (prośba użytkownika 2026-12-22: pusta komórka nie mówiła dlaczego).
  rotationGaps: ReadonlyMap<number, RotationGap>
  // Wiek 1. składu: suma dni i liczba zawodników (z datą urodzenia) ze wszystkich meczów trenera.
  lineupAgeDays: number
  lineupAges: number
  // Kapitanowie (ranking): od najwięcej meczów z opaską, remis — ten, który nosił ją później; place — ex aequo wg meczów.
  // Główny kapitan = pierwszy z listy; captainMatches — mecze z wpisanym kapitanem.
  captainList: CaptainTotal[]
  mainCaptain: PublicPlayer | null
  mainCaptainMatches: number
  captainMatches: number
  // Strzelcy za trenera: od najwięcej goli; remis — więcej goli w meczach o stawkę, potem alfabetycznie (nazwisko).
  // place — miejsce wg samych goli (ex aequo: ta sama liczba goli = to samo miejsce).
  scorers: ScorerTotal[]
  // Występy za trenera (Ulubieni): od najwięcej meczów; remis — więcej meczów w 1. składzie, potem alfabetycznie.
  // place — miejsce wg samych występów; lineupMatches — mecze trenera z wpisanym składem (mianownik „% meczów”).
  appearances: AppearanceTotal[]
  lineupMatches: number
  // Zmiennicy: gole i asysty wchodzących z ławki, punkty z ich goli, w ilu meczach co zmieniły (BenchEffect) i mecze
  // z golem albo asystą zmiennika (od najnowszego).
  benchGoals: number
  benchAssists: number
  benchPoints: number
  benchEffects: Record<BenchEffect, number>
  benchMatches: BenchMatch[]
}

type ScorerTotal = { player: PublicPlayer; goals: number; competitive: number; place: number }
type CaptainTotal = { player: PublicPlayer; matches: number; last: string; place: number }
type AppearanceTotal = { player: PublicPlayer; apps: number; starts: number; place: number }

function compareAppearances(a: AppearanceTotal, b: AppearanceTotal): number {
  return b.apps - a.apps
    || b.starts - a.starts
    || POLISH_COLLATOR.compare(a.player.last_name ?? '', b.player.last_name ?? '')
    || POLISH_COLLATOR.compare(a.player.first_name ?? '', b.player.first_name ?? '')
}

function compareScorers(a: ScorerTotal, b: ScorerTotal): number {
  return b.goals - a.goals
    || b.competitive - a.competitive
    || POLISH_COLLATOR.compare(a.player.last_name ?? '', b.player.last_name ?? '')
    || POLISH_COLLATOR.compare(a.player.first_name ?? '', b.player.first_name ?? '')
}

// Seria rzutów karnych i dogrywka — z katalogu meczów (złoty gol też jest dogrywką).
function isShootout(row: CoachRow): boolean {
  return (row.match.resultType === 'PENALTIES' || row.match.resultType === 'EXTRA_TIME_AND_PENALTIES') && row.match.homeShootoutGoals !== null && row.match.awayShootoutGoals !== null
}

function shootoutOf(row: CoachRow): { own: number; other: number } | null {
  if (!isShootout(row)) return null
  const home = row.match.homeShootoutGoals ?? 0
  const away = row.match.awayShootoutGoals ?? 0
  return row.side === 2 ? { own: away, other: home } : { own: home, other: away }
}

function isExtraTime(row: CoachRow): boolean {
  return row.match.resultType === 'EXTRA_TIME' || row.match.resultType === 'EXTRA_TIME_AND_PENALTIES' || row.match.resultType === 'GOLDEN_GOAL'
}

// Rotacja składu: numer meczu → nowi w 1. składzie (id) względem poprzedniego meczu trenera w tej samej kadencji (oba
// mecze z pełną jedenastką). rows — wszystkie mecze trenera w trybie (bez filtrów), chronologicznie; filtry tylko ukrywają
// mecze (`computeExtra` liczy pary z meczów listy). edition — ☑ „Rotacja w edycji” (decyzje użytkownika 2026-12-22, jak
// Mecze → Skład): mecz MŚ / ME / LN porównujemy z poprzednim meczem trenera z tej samej edycji i fazy (eliminacje
// z barażami albo turniej; lib/public/matches/editions.ts), towarzyski i IO — z poprzednim meczem trenera. tenureOf:
// numer meczu → kadencja (tylko Polska).
// Mecz bez porównania (tylko mecze kadencji): pierwszy mecz kadencji (w edycji — pierwszy mecz trenera w fazie edycji,
// `phase`), mecz bez pełnej jedenastki w danych albo mecz porównania bez niej.
type RotationGap = { kind: 'first'; phase: string | null } | { kind: 'noLineup' } | { kind: 'prevNoLineup'; previous: PublicMatch }
type RotationCompared = { previous: PublicMatch; phase: string | null }
type RotationIndex = { newcomers: ReadonlyMap<number, string[]>; gaps: ReadonlyMap<number, RotationGap>; compared: ReadonlyMap<number, RotationCompared> }
const NO_GAPS: ReadonlyMap<number, RotationGap> = new Map()
const NO_COMPARED: ReadonlyMap<number, RotationCompared> = new Map()

function rotationByMatch(rows: readonly CoachRow[], agg: ReadonlyMap<number, MatchAgg>, tenureOf: ReadonlyMap<number, string> | undefined, edition: boolean): RotationIndex {
  const newcomers = new Map<number, string[]>()
  const gaps = new Map<number, RotationGap>()
  const compared = new Map<number, RotationCompared>()
  type Previous = { starters: ReadonlySet<string> | null; tenure: string; match: PublicMatch }
  let previousMatch: Previous | null = null
  const previousInPhase = new Map<string, Previous>()
  for (const row of rows) {
    const match = agg.get(row.match.idx)
    const tenure = tenureOf?.get(row.match.idx)
    if (tenure === undefined) {
      previousMatch = null
      previousInPhase.clear()
      continue
    }
    const key = edition ? rotationEditionKey(row.match) : null
    const phase = key === null ? null : editionPhaseLabel(row.match)
    const candidate = key === null ? previousMatch : previousInPhase.get(key) ?? null
    const previous = candidate !== null && candidate.tenure === tenure ? candidate : null
    const full = match !== undefined && match.starters.length === 11
    if (!full) gaps.set(row.match.idx, { kind: 'noLineup' })
    else if (!previous) gaps.set(row.match.idx, { kind: 'first', phase })
    else if (!previous.starters) gaps.set(row.match.idx, { kind: 'prevNoLineup', previous: previous.match })
    else {
      const prior = previous.starters
      newcomers.set(row.match.idx, match.starters.filter((id) => !prior.has(id)))
      compared.set(row.match.idx, { previous: previous.match, phase })
    }
    const entry: Previous = { starters: full ? new Set(match.starters) : null, tenure, match: row.match }
    previousMatch = entry
    if (key !== null) previousInPhase.set(key, entry)
  }
  return { newcomers, gaps, compared }
}

// rotation — z `rotationByMatch` (brak — bez rotacji).
function computeExtra(rows: readonly CoachRow[], agg: ReadonlyMap<number, MatchAgg>, rival: ReadonlyMap<number, RivalAgg>, rotation?: RotationIndex): CoachExtra {
  const players = new Set<string>()
  const captains = new Set<string>()
  const captainCount = new Map<string, { player: PublicPlayer; matches: number; last: string }>()
  const scorerTotals = new Map<string, ScorerTotal>()
  const appearanceTotals = new Map<string, AppearanceTotal>()
  const changesByMatch = new Map<number, string[]>()
  const extra: CoachExtra = {
    cleanSheets: 0, noGoal: 0, players: 0, captains: 0, yellow: 0, red: 0, cards: 0, noCard: 0, rivalCards: 0, rivalRed: 0, penGoals: 0, penSaved: 0, penMissed: 0,
    rivalPenGoals: 0, rivalPenSaved: 0, rivalPenMissed: 0,
    shootouts: 0, soWon: 0, soLost: 0, extraTime: 0, etWins: 0, etDraws: 0, etLosses: 0,
    changes: 0, pairs: 0, changesByMatch, comparedWith: rotation?.compared ?? NO_COMPARED, rotationGaps: rotation?.gaps ?? NO_GAPS, mainCaptain: null, mainCaptainMatches: 0, captainMatches: 0, scorers: [],
    appearances: [], lineupMatches: 0, lineupAgeDays: 0, lineupAges: 0, captainList: [],
    benchGoals: 0, benchAssists: 0, benchPoints: 0, benchEffects: { lossToWin: 0, drawToWin: 0, lossToDraw: 0, winAnyway: 0, lossAnyway: 0 }, benchMatches: [],
  }
  for (const row of rows) {
    if (row.match.finalScore !== null && row.goalsAgainst === 0) extra.cleanSheets += 1
    if (row.match.finalScore !== null && row.goalsFor === 0) extra.noGoal += 1
    const match = agg.get(row.match.idx)
    const newcomers = rotation?.newcomers.get(row.match.idx)
    if (newcomers) {
      extra.changes += newcomers.length
      extra.pairs += 1
      changesByMatch.set(row.match.idx, newcomers)
    }
    if (match) {
      for (const id of match.players) players.add(id)
      if (match.played.length > 0) extra.lineupMatches += 1
      extra.lineupAgeDays += match.starterAgeDays
      extra.lineupAges += match.starterAges
      for (const player of match.played) {
        const started = match.starters.includes(player.id) ? 1 : 0
        const total = appearanceTotals.get(player.id)
        if (total) {
          total.apps += 1
          total.starts += started
        } else {
          appearanceTotals.set(player.id, { player, apps: 1, starts: started, place: 0 })
        }
      }
      for (const captain of match.captains) captains.add(captain.id)
      if (match.captains.length > 0) extra.captainMatches += 1
      for (const captain of match.captains) {
        const count = captainCount.get(captain.id)
        if (count) {
          count.matches += 1
          count.last = row.match.date
        } else {
          captainCount.set(captain.id, { player: captain, matches: 1, last: row.match.date })
        }
      }
      const competitive = row.match.competitionKey !== 'FRIENDLY'
      for (const { player, goals } of match.scorers) {
        const total = scorerTotals.get(player.id)
        if (total) {
          total.goals += goals
          if (competitive) total.competitive += goals
        } else {
          scorerTotals.set(player.id, { player, goals, competitive: competitive ? goals : 0, place: 0 })
        }
      }
      extra.yellow += match.yellow
      extra.red += match.red
      extra.cards += match.yellow + match.redDirect
      if (match.yellow + match.red === 0) extra.noCard += 1
      extra.penGoals += match.penGoals
      extra.penSaved += match.penSaved
      extra.penMissed += match.penMissed
      if (match.bench.length > 0) {
        const result = match.benchGoals > 0 && row.match.finalScore !== null ? benchResult(row.goalsFor, row.goalsAgainst, match.benchGoals) : null
        extra.benchGoals += match.benchGoals
        extra.benchAssists += match.benchAssists
        if (result) {
          extra.benchPoints += result.points
          extra.benchEffects[result.effect] += 1
        }
        extra.benchMatches.push({ row, players: match.bench, goals: match.benchGoals, assists: match.benchAssists, result })
      }
    }
    const rivalMatch = rival.get(row.match.idx)
    if (rivalMatch) {
      extra.rivalCards += rivalMatch.yellow + rivalMatch.redDirect
      extra.rivalRed += rivalMatch.red
      extra.rivalPenGoals += rivalMatch.penGoals
      extra.rivalPenSaved += rivalMatch.penSaved
      extra.rivalPenMissed += rivalMatch.penMissed
    }
    const shootout = shootoutOf(row)
    if (shootout) {
      extra.shootouts += 1
      if (shootout.own > shootout.other) extra.soWon += 1
      else if (shootout.own < shootout.other) extra.soLost += 1
    }
    if (isExtraTime(row)) {
      extra.extraTime += 1
      if (row.outcome === 'W') extra.etWins += 1
      else if (row.outcome === 'D') extra.etDraws += 1
      else if (row.outcome === 'L') extra.etLosses += 1
    }
  }
  extra.players = players.size
  extra.captains = captains.size
  extra.scorers = [...scorerTotals.values()].sort(compareScorers)
  extra.scorers.forEach((scorer, index) => {
    scorer.place = index > 0 && scorer.goals === extra.scorers[index - 1].goals ? extra.scorers[index - 1].place : index + 1
  })
  extra.appearances = [...appearanceTotals.values()].sort(compareAppearances)
  extra.appearances.forEach((total, index) => {
    total.place = index > 0 && total.apps === extra.appearances[index - 1].apps ? extra.appearances[index - 1].place : index + 1
  })
  extra.captainList = [...captainCount.values()]
    .map((count): CaptainTotal => ({ ...count, place: 0 }))
    .sort((a, b) => b.matches - a.matches || b.last.localeCompare(a.last) || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player)))
  extra.captainList.forEach((total, index) => {
    total.place = index > 0 && total.matches === extra.captainList[index - 1].matches ? extra.captainList[index - 1].place : index + 1
  })
  extra.mainCaptain = extra.captainList[0]?.player ?? null
  extra.mainCaptainMatches = extra.captainList[0]?.matches ?? 0
  extra.benchMatches.sort((a, b) => b.row.match.date.localeCompare(a.row.match.date) || b.row.match.idx - a.row.match.idx)
  return extra
}

const NO_AGG: ReadonlyMap<number, MatchAgg> = new Map()
const NO_RIVAL: ReadonlyMap<number, RivalAgg> = new Map()
const EMPTY_EXTRA: CoachExtra = computeExtra([], NO_AGG, NO_RIVAL)

// Rozwinięcie według sortowania (kvOrderExpansion): wartość sortowanej statystyki w jednym meczu — na górze mecze
// z największą. null = brak odpowiednika w meczu (numer, Mecze, okres, wiek, liczba różnych zawodników i kapitanów —
// to nie suma po meczach; Serie / Dogrywki — każdy mecz listy jest serią / dogrywką): kolejność od najnowszego.
type MatchValue = (row: CoachRow, agg: MatchAgg | undefined, rival: RivalAgg | undefined, extra: CoachExtra | undefined) => number
const MATCH_POINTS = { W: 3, D: 1, L: 0 } as const

function matchValueOf(key: SortKey): MatchValue | null {
  switch (key) {
    case 'wins':
    case 'winPct':
    case 'etWins':
      return (row) => (row.outcome === 'W' ? 1 : 0)
    case 'draws':
    case 'etDraws':
      return (row) => (row.outcome === 'D' ? 1 : 0)
    case 'losses':
    case 'etLosses':
      return (row) => (row.outcome === 'L' ? 1 : 0)
    case 'ppm': return (row) => (row.outcome ? MATCH_POINTS[row.outcome] : 0)
    case 'scored':
    case 'scoredPm':
      return (row) => row.goalsFor
    case 'conceded':
    case 'concededPm':
      return (row) => row.goalsAgainst
    case 'diff': return (row) => row.goalsFor - row.goalsAgainst
    case 'totalPm': return (row) => row.goalsFor + row.goalsAgainst
    case 'cleanSheets': return (row) => (row.match.finalScore !== null && row.goalsAgainst === 0 ? 1 : 0)
    case 'noGoal': return (row) => (row.match.finalScore !== null && row.goalsFor === 0 ? 1 : 0)
    case 'yellow': return (_row, agg) => agg?.yellow ?? 0
    case 'red': return (_row, agg) => agg?.red ?? 0
    case 'cards':
    case 'cardsPm':
      return (_row, agg) => (agg ? agg.yellow + agg.redDirect : 0)
    case 'rivalCards': return (_row, _agg, rival) => (rival ? rival.yellow + rival.redDirect : 0)
    case 'cardsDiff': return (_row, agg, rival) => (agg ? agg.yellow + agg.redDirect : 0) - (rival ? rival.yellow + rival.redDirect : 0)
    case 'rivalRed': return (_row, _agg, rival) => rival?.red ?? 0
    case 'changesPm': return (row, _agg, _rival, extra) => extra?.changesByMatch.get(row.match.idx)?.length ?? 0
    case 'lineupAge': return (_row, agg) => (agg && agg.starterAges > 0 ? agg.starterAgeDays / agg.starterAges : 0)
    case 'penTaken': return (_row, agg) => (agg ? agg.penGoals + agg.penSaved + agg.penMissed : 0)
    case 'penGoals': return (_row, agg) => agg?.penGoals ?? 0
    case 'penSaved': return (_row, agg) => agg?.penSaved ?? 0
    case 'penMissed': return (_row, agg) => agg?.penMissed ?? 0
    case 'penRate':
      return (_row, agg) => {
        const taken = agg ? agg.penGoals + agg.penSaved + agg.penMissed : 0
        return agg && taken > 0 ? agg.penGoals / taken : 0
      }
    case 'rpenTaken': return (_row, _agg, rival) => (rival ? rival.penGoals + rival.penSaved + rival.penMissed : 0)
    case 'rpenGoals': return (_row, _agg, rival) => rival?.penGoals ?? 0
    case 'rpenSaved': return (_row, _agg, rival) => rival?.penSaved ?? 0
    case 'rpenMissed': return (_row, _agg, rival) => rival?.penMissed ?? 0
    case 'rpenRate':
      return (_row, _agg, rival) => {
        const taken = rival ? rival.penGoals + rival.penSaved + rival.penMissed : 0
        return rival && taken > 0 ? rival.penGoals / taken : 0
      }
    case 'soWon':
      return (row) => {
        const shootout = shootoutOf(row)
        return shootout && shootout.own > shootout.other ? 1 : 0
      }
    case 'soLost':
      return (row) => {
        const shootout = shootoutOf(row)
        return shootout && shootout.own < shootout.other ? 1 : 0
      }
    default:
      return null
  }
}

function debutGoals(entry: CoachEntry): number {
  return entry.debuts.reduce((sum, debut) => sum + debut.goals, 0)
}

type TenureEntry = CoachTenure & { stats: CoachStats }
// Kadencje → Pierwszy mecz: trener i jego pierwszy mecz na ławce Polski (także w zastępstwie — jak numer trenera; powrót
// na drugą kadencję to nie debiut); `total` — wszystkie jego mecze w kadrze, bez filtrów.
type FirstMatchEntry = {
  key: string
  coach: PublicCoach
  row: CoachRow
  number: number | null
  stake: boolean
  total: CoachStats
  substituteFor: CoachPartner | null
}

function firstMatchValue(entry: FirstMatchEntry, key: SortKey): number | null {
  switch (key) {
    case 'fmComp': return entry.stake ? 1 : 0
    case 'scored': return entry.row.goalsFor
    case 'conceded': return entry.row.goalsAgainst
    case 'diff': return entry.row.goalsFor - entry.row.goalsAgainst
    case 'matches': return entry.total.matches
    case 'ppm': return entry.total.pointsPerMatch
    default: return entry.number
  }
}

// Rywale → „Wg reprezentacji”: belka reprezentacji (bilans z jej meczów — każdy mecz raz, także przy dwóch trenerach)
// i trenerzy, którzy ją prowadzili przeciw Polsce.
type TeamGroup = { key: string; name: string; fifa: string | null; stats: CoachStats; first: CoachRow; last: CoachRow; entries: CoachEntry[] }

function winPct(stats: CoachStats): number | null {
  return stats.matches > 0 ? stats.wins / stats.matches : null
}

// Wiek: ▲ według wieku w pierwszym meczu (najmłodsi), ▼ według wieku w ostatnim meczu (najstarsi).
function entryValue(entry: CoachEntry, key: SortKey, dir: SortDir): number | null {
  switch (key) {
    case 'number': return entry.number
    case 'birth': return entry.coach.birth_date ? Number(entry.coach.birth_date.replace(/-/g, '')) : null
    case 'age': return (dir === 'asc' ? entry.ageFirst : entry.ageLast)?.totalDays ?? null
    case 'span': return entry.span?.totalDays ?? null
    case 'debutants': return entry.debuts.length
    case 'debutGoals': return debutGoals(entry)
    case 'debutsPerMatch': return entry.stats.matches > 0 ? entry.debuts.length / entry.stats.matches : null
    default: return extraValue(entry, key) ?? statValue(entry.stats, key)
  }
}

function perMatch(value: number, matches: number): number | null {
  return matches > 0 ? value / matches : null
}

// Liczby spoza bilansu; undefined = klucz bilansu (statValue).
function extraValue(entry: CoachEntry, key: SortKey): number | null | undefined {
  const { extra, stats } = entry
  switch (key) {
    case 'scoredPm': return perMatch(stats.scored, stats.matches)
    case 'concededPm': return perMatch(stats.conceded, stats.matches)
    case 'totalPm': return perMatch(stats.scored + stats.conceded, stats.matches)
    case 'cleanSheets': return perMatch(extra.cleanSheets, stats.matches)
    case 'noGoal': return perMatch(extra.noGoal, stats.matches)
    case 'scorerCount': return extra.scorers.length
    case 'players': return extra.players
    case 'changesPm': return extra.pairs > 0 ? extra.changes / extra.pairs : null
    case 'lineupAge': return extra.lineupAges > 0 ? extra.lineupAgeDays / extra.lineupAges / DAYS_PER_YEAR : null
    case 'captains': return extra.captains
    case 'captainShare': return perMatch(extra.mainCaptainMatches, extra.captainMatches)
    case 'mainCaptain': return null
    case 'topScorer': return null
    case 'favorite': return null
    case 'favApps': return extra.appearances[0]?.apps ?? 0
    case 'favShare': return extra.appearances.length > 0 ? perMatch(extra.appearances[0].apps, extra.lineupMatches) : null
    case 'benchGoals': return extra.benchGoals
    case 'benchAssists': return extra.benchAssists
    case 'benchShare': return perMatch(extra.benchGoals, stats.scored)
    case 'benchPoints': return extra.benchPoints
    case 'topGoals': return extra.scorers[0]?.goals ?? 0
    case 'topShare': return extra.scorers.length > 0 ? perMatch(extra.scorers[0].goals, stats.scored) : null
    case 'yellow': return extra.yellow
    case 'red': return extra.red
    case 'cardsPm': return perMatch(extra.cards, stats.matches)
    case 'noCard': return perMatch(extra.noCard, stats.matches)
    case 'cards': return extra.cards
    case 'rivalCards': return extra.rivalCards
    case 'cardsDiff': return extra.cards - extra.rivalCards
    case 'rivalRed': return extra.rivalRed
    case 'penTaken': return extra.penGoals + extra.penSaved + extra.penMissed
    case 'penGoals': return extra.penGoals
    case 'penSaved': return extra.penSaved
    case 'penMissed': return extra.penMissed
    case 'penRate': return perMatch(extra.penGoals, extra.penGoals + extra.penSaved + extra.penMissed)
    case 'rpenTaken': return extra.rivalPenGoals + extra.rivalPenSaved + extra.rivalPenMissed
    case 'rpenGoals': return extra.rivalPenGoals
    case 'rpenSaved': return extra.rivalPenSaved
    case 'rpenMissed': return extra.rivalPenMissed
    case 'rpenRate': return perMatch(extra.rivalPenGoals, extra.rivalPenGoals + extra.rivalPenSaved + extra.rivalPenMissed)
    case 'shootouts': return extra.shootouts
    case 'soWon': return extra.soWon
    case 'soLost': return extra.soLost
    case 'extraTime': return extra.extraTime
    case 'etWins': return extra.etWins
    case 'etDraws': return extra.etDraws
    case 'etLosses': return extra.etLosses
    // Też piłkarz (poza tym widokiem `dual` = null — zera).
    case 'pMatches': return entry.dual?.tally.player.matches ?? 0
    case 'pGoals': return entry.dual?.tally.player.goals ?? 0
    case 'pPpm': return entry.dual?.tally.player.pointsPerMatch ?? null
    case 'dMatches': return entry.dual?.tally.total.matches ?? 0
    case 'dPpm': return entry.dual?.tally.total.pointsPerMatch ?? null
    default: return undefined
  }
}

// Też piłkarz — dymek Pkt/mecz: bilans roli i punkty.
function roleBalanceTooltip(label: string, tally: RoleTally): string {
  if (tally.matches === 0) return `${label}: brak meczów w zakresie filtrów`
  return `${label}: ${matchesPhrase(tally.matches)} — zwycięstwa ${tally.wins}, remisy ${tally.draws}, porażki ${tally.losses} (${formatNumber(tally.wins * 3 + tally.draws)} pkt)`
}

// Zmiennicy — dymek Pkt: w ilu meczach co zmieniły gole zmienników (tylko to, co się zdarzyło).
function benchPointsTooltip(extra: CoachExtra): string {
  const lines = BENCH_EFFECTS.filter((effect) => extra.benchEffects[effect.key] > 0).map((effect) => {
    const count = extra.benchEffects[effect.key]
    return `${effect.label} — ${matchesPhrase(count)}${effect.points > 0 ? ` (+${count * effect.points} pkt)` : ''}`
  })
  if (lines.length === 0) return 'Bez goli zmienników w zakresie filtrów — 0 pkt'
  return `${extra.benchPoints > 0 ? `Gole zmienników dały ${extra.benchPoints} pkt` : 'Gole zmienników nie zmieniły wyników'}:\n${lines.join('\n')}`
}

// Zmiennicy w rozwinięciu: wynik bez goli zmienników i wynik meczu (gospodarz pierwszy, jak wynik meczu).
function benchMatchSummary(group: BenchMatch): string | null {
  const { row, result } = group
  if (!result) return null
  const score = (own: number) => (row.side === 2 ? `${row.goalsAgainst}:${own}` : `${own}:${row.goalsAgainst}`)
  return `bez goli zmienników ${score(result.ownWithout)} — ${BENCH_OUTCOME_WORDS[result.outcomeWithout]}; z nimi ${score(row.goalsFor)} — ${BENCH_OUTCOME_WORDS[result.outcome]}`
}

// Komórka meczu w rozwinięciu Zmienników: gole i asysty zmienników, punkty z ich goli (telefon: bez asyst — są w linijce
// zawodników pod spodem).
function BenchMatchCell({ group }: { group: BenchMatch }) {
  const summary = benchMatchSummary(group)
  const points = group.result?.points ?? 0
  return (
    <>
      {group.goals > 0 ? (
        <span className="inline-flex shrink-0 items-center gap-0.5" data-tooltip={`Gole zmienników w tym meczu: ${group.goals}${summary ? ` — ${summary}` : ''}`}>
          <GoalIcon className="h-4 w-4" />
          {group.goals}
        </span>
      ) : null}
      {group.assists > 0 ? (
        <span className="inline-flex shrink-0 items-center gap-0.5 max-md:hidden" data-tooltip={`Asysty zmienników w tym meczu: ${group.assists}`}>
          <AssistIcon className="h-4 w-4" />
          {group.assists}
        </span>
      ) : null}
      {points > 0 && summary ? (
        <span className="shrink-0 whitespace-nowrap text-[var(--kv-text)]" data-tooltip={`${group.goals === 1 ? 'Gol zmiennika dał' : 'Gole zmienników dały'} ${points} pkt: ${summary}`}>
          +{points}<span className="max-md:hidden"> pkt</span>
        </span>
      ) : null}
    </>
  )
}

// Komórka liczby trenera: średnie z dwoma miejscami po przecinku, skuteczność w procentach.
function cellOf(entry: CoachEntry, key: SortKey): ReactNode {
  // Też piłkarz — Pkt/mecz każdej roli: w dymku bilans tej roli.
  if (entry.dual && (key === 'ppm' || key === 'pPpm' || key === 'dPpm')) {
    const { tally } = entry.dual
    const role = key === 'ppm' ? tally.coach : key === 'pPpm' ? tally.player : tally.total
    const value = key === 'ppm' ? entry.stats.pointsPerMatch : role.pointsPerMatch
    return <span data-tooltip={roleBalanceTooltip(key === 'ppm' ? 'Jako trener' : key === 'pPpm' ? 'Jako piłkarz' : 'Łącznie', role)}>{formatPointsPerMatch(value)}</span>
  }
  if (key === 'debutants') return formatNumber(entry.debuts.length)
  if (key === 'debutGoals') return formatNumber(debutGoals(entry))
  if (key === 'topScorer') {
    const [top, ...rest] = entry.extra.scorers
    if (!top) return '–'
    const tied = rest.filter((scorer) => scorer.goals === top.goals)
    const tooltip = `${displayName(top.player)} — ${top.goals} ${pluralPl(top.goals, 'gol', 'gole', 'goli')} (o stawkę: ${top.competitive})`
      + (tied.length > 0 ? `. Tyle samo goli: ${tied.map((scorer) => `${displayName(scorer.player)} (o stawkę: ${scorer.competitive})`).join(', ')}` : '')
    return (
      <span className="flex min-w-0 items-baseline justify-center gap-1 text-[15px]" data-tooltip={tooltip}>
        <span className="truncate">{shortDisplayName(top.player)}</span>
        {tied.length > 0 ? <span className="shrink-0 text-[13px] text-[var(--kv-text-muted)]">+{tied.length}</span> : null}
      </span>
    )
  }
  if (key === 'favorite') {
    const [top, ...rest] = entry.extra.appearances
    if (!top) return '–'
    const tied = rest.filter((total) => total.apps === top.apps)
    const tooltip = `${displayName(top.player)} — zagrał w ${top.apps} z ${entry.extra.lineupMatches} meczów (w 1. składzie: ${top.starts})`
      + (tied.length > 0 ? `. Tyle samo meczów: ${tied.map((total) => `${displayName(total.player)} (w 1. składzie: ${total.starts})`).join(', ')}` : '')
    return (
      <span className="flex min-w-0 items-baseline justify-center gap-1 text-[15px]" data-tooltip={tooltip}>
        <span className="truncate">{shortDisplayName(top.player)}</span>
        {tied.length > 0 ? <span className="shrink-0 text-[13px] text-[var(--kv-text-muted)]">+{tied.length}</span> : null}
      </span>
    )
  }
  if (key === 'cleanSheets' || key === 'noGoal') {
    const value = key === 'cleanSheets' ? entry.extra.cleanSheets : entry.extra.noGoal
    const matches = entry.stats.matches
    return (
      <span data-tooltip={`${key === 'cleanSheets' ? 'Bez straconego gola' : 'Bez strzelonego gola'}: ${value} z ${matches} ${pluralPl(matches, 'meczu', 'meczów', 'meczów')}`}>
        {matches > 0 ? `${Math.round((value / matches) * 100)}%` : '–'}
      </span>
    )
  }
  if (key === 'noCard') {
    const matches = entry.stats.matches
    return (
      <span data-tooltip={`Bez kartki Polski: ${entry.extra.noCard} z ${matches} ${pluralPl(matches, 'meczu', 'meczów', 'meczów')}`}>
        {matches > 0 ? `${Math.round((entry.extra.noCard / matches) * 100)}%` : '–'}
      </span>
    )
  }
  // Różnica kartek ze znakiem, bez koloru (więcej kartek to nie „lepiej” ani „gorzej” w sensie wyniku).
  if (key === 'cardsDiff') {
    const value = entry.extra.cards - entry.extra.rivalCards
    return value > 0 ? `+${formatNumber(value)}` : value < 0 ? `−${formatNumber(-value)}` : '0'
  }
  if (key === 'mainCaptain') {
    const [top, ...rest] = entry.extra.captainList
    if (!top) return '–'
    const tied = rest.filter((total) => total.matches === top.matches)
    const tooltip = `${displayName(top.player)}: kapitan w ${top.matches} z ${entry.extra.captainMatches} meczów`
      + (tied.length > 0 ? `. Tyle samo razy z opaską: ${tied.map((total) => displayName(total.player)).join(', ')} (pierwszy — ten, który nosił ją później)` : '')
    return (
      <span className="flex min-w-0 items-baseline justify-center gap-1 text-[15px]" data-tooltip={tooltip}>
        <span className="truncate">{shortDisplayName(top.player)}</span>
        {tied.length > 0 ? <span className="shrink-0 text-[13px] text-[var(--kv-text-muted)]">+{tied.length}</span> : null}
      </span>
    )
  }
  if (key === 'lineupAge') {
    const value = entryValue(entry, key, 'desc')
    return value === null ? '–' : value.toFixed(1).replace('.', ',')
  }
  if (key === 'debutsPerMatch' || key === 'scoredPm' || key === 'concededPm' || key === 'totalPm' || key === 'changesPm' || key === 'cardsPm') {
    const value = entryValue(entry, key, 'desc')
    return value === null ? '–' : value.toFixed(2).replace('.', ',')
  }
  if (key === 'penRate' || key === 'rpenRate' || key === 'captainShare' || key === 'topShare' || key === 'favShare') {
    const value = entryValue(entry, key, 'desc')
    return value === null ? '–' : `${Math.round(value * 100)}%`
  }
  if (key === 'benchShare') {
    const value = entryValue(entry, key, 'desc')
    return value === null ? '–' : <span data-tooltip={`Gole zmienników: ${entry.extra.benchGoals} z ${entry.stats.scored} goli drużyny`}>{Math.round(value * 100)}%</span>
  }
  if (key === 'benchPoints') return <span data-tooltip={benchPointsTooltip(entry.extra)}>{formatNumber(entry.extra.benchPoints)}</span>
  const extra = extraValue(entry, key)
  return extra === undefined ? statCell(entry.stats, key) : formatNumber(extra ?? 0)
}

function statValue(stats: CoachStats, key: SortKey): number | null {
  switch (key) {
    case 'matches': return stats.matches
    case 'wins': return stats.wins
    case 'draws': return stats.draws
    case 'losses': return stats.losses
    case 'scored': return stats.scored
    case 'conceded': return stats.conceded
    case 'diff': return stats.scored - stats.conceded
    case 'ppm': return stats.pointsPerMatch
    case 'winPct': return winPct(stats)
    default: return null
  }
}

// Wartość w komórce bilansu.
function statCell(stats: CoachStats, key: SortKey): ReactNode {
  if (key === 'diff') return <KvDiffValue value={stats.scored - stats.conceded} />
  if (key === 'ppm') return formatPointsPerMatch(stats.pointsPerMatch)
  if (key === 'winPct') {
    const value = winPct(stats)
    return value === null ? '–' : `${Math.round(value * 100)}%`
  }
  return formatNumber(statValue(stats, key) ?? 0)
}

function tenureValue(entry: TenureEntry, key: SortKey): number | null {
  if (key === 'days') return entry.days
  if (key === 'matches') return entry.stats.matches
  return Number(entry.first.match.date.replace(/-/g, ''))
}

// Brak wartości (np. daty urodzenia) zawsze na końcu, niezależnie od kierunku.
function compareNullable(a: number | null, b: number | null, dir: SortDir): number {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return dir === 'asc' ? a - b : b - a
}

function representedFlags(coach: PublicCoach): Array<{ name: string; fifa: string | null }> {
  return coach.represented_country_names.map((name, index) => ({ name, fifa: coach.represented_country_fifa_codes[index] ?? null }))
}

// Polska: kraj reprezentowany trenera; Rywale: reprezentacje, które prowadził przeciw Polsce.
function flagsOfCoach(coach: PublicCoach, mode: Mode, rows: readonly CoachRow[]): Array<{ name: string; fifa: string | null }> {
  if (mode === 'poland') return representedFlags(coach)
  const teams = new Map<string, string | null>()
  for (const row of rows) {
    const name = teamNameOfSide(row.match, row.side)
    if (name && !teams.has(name)) teams.set(name, teamFifaOfSide(row.match, row.side))
  }
  return [...teams.entries()].map(([name, fifa]) => ({ name, fifa }))
}

function matchesQuery(coach: PublicCoach, query: string): boolean {
  return !query || normalizeText(displayName(coach)).includes(query) || normalizeText(coach.nickname ?? '').includes(query)
}

// Wiek — rekordy z listy (ramka, 2026-12-03): najmłodszy w pierwszym meczu (▲) i najstarszy w ostatnim (▼).
function ageRecords(entries: readonly CoachEntry[]): { youngest: CoachEntry | null; oldest: CoachEntry | null } {
  const key = (age: PersonAge) => age.totalDays
  let youngest: CoachEntry | null = null
  let oldest: CoachEntry | null = null
  for (const entry of entries) {
    if (entry.ageFirst && (!youngest?.ageFirst || key(entry.ageFirst) < key(youngest.ageFirst))) youngest = entry
    if (entry.ageLast && (!oldest?.ageLast || key(entry.ageLast) > key(oldest.ageLast))) oldest = entry
  }
  return { youngest, oldest }
}

// Dymek rekordu: trener, data i rywal meczu.
function ageRecordTitle(entry: CoachEntry | null, row: 'first' | 'last'): string {
  if (!entry) return ''
  const match = entry[row]
  const rival = teamNameOfSide(match.match, match.side === 1 ? 2 : 1)
  return `${displayName(entry.coach)} — ${formatDate(match.match.date)}${rival ? `, mecz z: ${rival}` : ''}`
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

export type CoachesData = { coaches: readonly PublicCoach[]; matches: readonly PublicMatch[] }

const NO_COACHES: readonly PublicCoach[] = []
const NO_MATCHES: readonly PublicMatch[] = []

// Kadencje: filtry meczów nieaktywne (kadencje pokazane w całości).
const CHRONOLOGY_REASON = 'Filtry meczów nie dotyczą chronologii — kadencje są pokazane w całości'
const CHRONOLOGY_DISABLED_FILTERS: DisabledMatchFilters = {
  from: CHRONOLOGY_REASON,
  comp: CHRONOLOGY_REASON,
  opp: CHRONOLOGY_REASON,
  venue: CHRONOLOGY_REASON,
}

// Wiek → Wykres: kadencje w całości — filtry meczów nieaktywne (jak zakładka Kadencje).
const AGE_CHART_REASON = 'Filtry meczów nie dotyczą wykresu Wieku — kadencje są pokazane w całości (tabela — według filtrów)'
const AGE_CHART_DISABLED_FILTERS: DisabledMatchFilters = {
  from: AGE_CHART_REASON,
  comp: AGE_CHART_REASON,
  opp: AGE_CHART_REASON,
  venue: AGE_CHART_REASON,
}

const NATIONALITY_LABELS: Record<Nationality, string> = { all: '', polish: 'Polacy', foreign: 'Zagraniczni' }

const COACH_CHART_TITLE = 'Polacy a zagraniczni: średnie obu grup obok siebie (ta sama lista co tabela)'
// Wykresy słupkowe (Ogólne, Kadencje, Bramki → Bilans, Zawodnicy → Wszyscy, Kartki → Polska a rywal; tylko komputer) — kod pobierany dopiero po wybraniu formy.
const CoachesBarsChart = dynamic(() => import('@/components/people/CoachesBarsChart'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie wykresu…
    </div>
  ),
})
const GENERAL_CHART_TITLE = 'trenerzy chronologicznie: bilans Z / R / P, punkty na mecz albo Polacy a zagraniczni (wybór w pasku „Na wykresie”; ta sama lista co tabela)'
const CHRONOLOGY_CHART_TITLE = 'długość kadencji: słupek = kadencja, w latach i dniach (chronologicznie)'
const FIRST_MATCH_CHART_TITLE = 'wynik pierwszego meczu trenerów — o stawkę i towarzyskie (długość słupka = liczba trenerów), pod spodem lista trenerów'
// Kadencje → Pierwszy mecz → Wykres — kod pobierany dopiero po wybraniu formy.
const CoachDebutsChart = dynamic(() => import('@/components/people/CoachDebutsChart'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[14rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie wykresu…
    </div>
  ),
})
// Jedenastka trenera — kod pobierany dopiero po wybraniu formy.
const KvBestEleven = dynamic(() => import('@/components/kadra-v2/KvBestEleven').then((module) => module.KvBestEleven), { ssr: false, loading: KvElevenLoading })
const ELEVEN_TITLE = 'najczęściej grający Polacy w kadencji trenera, w najczęstszej formacji — kadencja po kadencji (przełącznik i Play; bez zastępstw)'
const ELEVEN_WORDS = { prevLabel: 'Poprzednia kadencja', nextLabel: 'Następna kadencja', placeholder: 'Wpisz nazwisko albo rok…', playLabel: 'kolejne kadencje' }

// Jedenastka kadencji: kadencja (bez zastępstw) i jej mecze w zakresie filtrów.
type ElevenTenure = { tenure: CoachTenure; rows: CoachRow[] }
const SQUAD_CHART_TITLE = 'rotacja składu (nowi w 1. składzie z meczu na mecz) albo średni wiek 1. składu — trenerzy chronologicznie (wybór w pasku „Na wykresie”; ta sama lista co tabela)'
const SQUAD_SHOW_OPTIONS: ReadonlyArray<{ key: ChartShow; label: string; title: string }> = [
  { key: 'changes', label: 'Rotacja składu', title: 'Rotacja składu: średnio ilu zawodników z 1. składu nie zaczynało poprzedniego meczu trenera (ta sama kadencja; z polem „Rotacja w edycji” mecz MŚ / ME / LN — poprzedniego meczu trenera z tej samej edycji)' },
  { key: 'age', label: 'Wiek składu', title: 'Średni wiek zawodników 1. składu w dniu meczu (kropka) i zakres od najmłodszego do najstarszego składu (kreska)' },
]
// Zawodnicy → Zmiennicy (2026-12-23, propozycja zaakceptowana przez użytkownika): trenerzy chronologicznie, jak inne
// wykresy Trenerów; % goli zmienników (domyślnie, z przerywaną średnią listy) albo punkty z ich goli (suma jak w tabeli).
const BENCH_CHART_TITLE = 'gole zmienników — jaka część goli drużyny albo ile punktów dały — trenerzy chronologicznie (wybór w pasku „Na wykresie”; ta sama lista co tabela)'
const BENCH_SHOW_OPTIONS: ReadonlyArray<{ key: ChartShow; label: string; title: string }> = [
  { key: 'benchShare', label: '% goli zmienników', title: 'Jaką część goli drużyny za trenera strzelili zawodnicy, którzy weszli z ławki; przerywana linia — średnia trenerów z listy' },
  { key: 'benchPoints', label: 'Punkty z ich goli', title: 'Punkty dzięki golom zmienników — wynik meczu a wynik bez ich goli (karne = remis), suma jak w kolumnie Pkt tabeli; w dymku — w ilu meczach co zmieniły' },
]
const AGE_CHART_TITLE = 'wiek trenera albo długość kadencji — kadencje chronologicznie, w całości (wybór w pasku „Na wykresie”)'
const AGE_SHOW_OPTIONS: ReadonlyArray<{ key: ChartShow; label: string; title: string }> = [
  { key: 'coachAge', label: 'Wiek', title: 'Wiek trenera w kadencji: słupek od wieku w pierwszym do wieku w ostatnim meczu (długość słupka = lata kadencji)' },
  { key: 'tenure', label: 'Długość kadencji', title: 'Długość kadencji w latach i dniach (jak wykres w zakładce Kadencje)' },
]
const GOALS_CHART_TITLE = 'bramki na mecz: strzelone w górę, stracone w dół — trenerzy chronologicznie (ta sama lista co tabela)'
const GENERAL_SHOW_OPTIONS: ReadonlyArray<{ key: ChartShow; label: string; title: string }> = [
  { key: 'matches', label: 'Mecze', title: 'Mecze trenera: zwycięstwa (na dole), remisy, porażki' },
  { key: 'ppm', label: 'Pkt/mecz', title: 'Punkty na mecz (3 za zwycięstwo, 1 za remis), skala 0–3; nad słupkiem liczba meczów' },
  { key: 'versus', label: 'Polacy a zagraniczni', title: COACH_CHART_TITLE },
]
const CHART_RESULT_LEGEND = [
  { label: 'Z', color: 'var(--kv-chart-win)' },
  { label: 'R', color: 'var(--kv-chart-draw)' },
  { label: 'P', color: 'var(--kv-chart-loss)' },
]
const CARDS_CHART_TITLE = 'kartki na mecz: Polska i rywal obok siebie — trenerzy chronologicznie (ta sama lista co tabela)'
// Polska — kolor wykresu, rywal — szary (porównanie; para przechodzi walidację palety także przy daltonizmie).
const CARDS_LEGEND = [
  { label: 'Polska', color: 'var(--kv-chart-mark)' },
  { label: 'Rywal', color: 'var(--kv-chart-draw)' },
]
const GOALS_LEGEND = [
  { label: 'Strzelone', color: 'var(--kv-chart-win)' },
  { label: 'Stracone', color: 'var(--kv-chart-loss)' },
]
const DAYS_PER_YEAR = 365.2425

// Liczba z przecinkiem („1,59”).
function decimalComma(value: number, digits: number): string {
  return value.toFixed(digits).replace('.', ',')
}

// Oś od zera: krok z listy tak, żeby było najwyżej 6 przedziałów; górna granica — wielokrotność kroku.
function niceAxis(max: number, steps: readonly number[]): { max: number; ticks: number[] } {
  const safe = Math.max(max, 0.0001)
  const step = steps.find((candidate) => safe / candidate <= 6) ?? steps[steps.length - 1]
  const top = Math.max(step, Math.ceil(safe / step - 1e-9) * step)
  const ticks: number[] = []
  for (let value = 0; value <= top + 1e-9; value += step) ticks.push(Math.round(value * 100) / 100)
  return { max: top, ticks }
}

export default function PublicCoachesV2({
  data,
  error,
  players = null,
  playersError = null,
  onPlayersNeeded,
  rivalPlayers = null,
  rivalPlayersError = null,
  onRivalPlayersNeeded,
  playerClubs = null,
  onPlayerClubsNeeded,
  initialSearch,
  basePath = '/people',
}: {
  data: CoachesData | null
  error: string | null
  // Piłkarze Polski (zakładka Debiuty) — pobierani dopiero po wejściu na zakładkę (`onPlayersNeeded`).
  players?: readonly PublicPlayer[] | null
  playersError?: string | null
  onPlayersNeeded?: () => void
  // Piłkarze rywali (Kartki, Karne i ET → Karne rywala) — pobierani dopiero po wejściu tam.
  rivalPlayers?: readonly PublicPlayer[] | null
  rivalPlayersError?: string | null
  onRivalPlayersNeeded?: () => void
  // Kluby piłkarzy Polski z dni meczów (Jedenastka — szczegóły zawodnika) — pobierane dopiero przy Jedenastce.
  playerClubs?: PlayerClubs | null
  onPlayerClubsNeeded?: () => void
  initialSearch: string
  basePath?: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch))
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [visibleCount, setVisibleCount] = useState(KV_PAGE_SIZE)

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

  const coaches = data?.coaches ?? NO_COACHES
  const catalog = data?.matches ?? NO_MATCHES
  const isPoland = ui.mode === 'poland'
  const perspective: Perspective = isPoland ? 'poland' : 'opponent'
  const activeTab: Tab = tabAllowed(ui.tab, ui.mode) ? ui.tab : 'general'
  const view: View = viewAllowed(ui.view, ui.mode, activeTab) ? ui.view : defaultViewOf(ui.mode, activeTab)
  // Wykresy (Polska): Ogólne → Wszyscy — belka „Na wykresie”: słupki Mecze (Z / R / P) i Pkt/mecz (tylko komputer) albo
  // „Polacy a zagraniczni” (także telefon — tam tylko ten; bez przełącznika Polacy / Zagraniczni, bo sam je porównuje);
  // Kadencje — długość kadencji, Bramki → Bilans — strzelone i stracone (tylko komputer; telefon: `as=chart` → tabela).
  const isDesktop = useKvDesktop()
  const generalChart = isPoland && activeTab === 'general' && view === 'all' && (isDesktop || ui.nat === 'all')
  const barsView = isPoland && (activeTab === 'chronology' || (activeTab === 'goals' && view === 'balance') || (activeTab === 'squad' && (view === 'all' || view === 'subs')) || (activeTab === 'cards' && view === 'rival') || activeTab === 'age')
  // Kadencje → Pierwszy mecz: wykres także na telefonie (poziome słupki i lista pod spodem).
  const firstMatchView = isPoland && activeTab === 'chronology' && view === 'firstMatch'
  const chartView = generalChart || barsView
  // Jedenastka (komputer i telefon): Polska → Zawodnicy → Wszyscy i Ulubieni — najczęściej grający u trenera.
  const elevenView = isPoland && activeTab === 'squad' && (view === 'all' || view === 'favorites')
  const presentation: KvPresentation = ui.as === 'chart' && (generalChart || firstMatchView || (barsView && isDesktop))
    ? 'chart'
    : ui.as === 'eleven' && elevenView ? 'eleven' : 'table'
  const requestedGeneralShow: ChartShow = ui.cshow === 'ppm' || ui.cshow === 'versus' ? ui.cshow : 'matches'
  const generalShow: ChartShow = !isDesktop ? 'versus' : requestedGeneralShow === 'versus' && ui.nat !== 'all' ? 'matches' : requestedGeneralShow
  const squadShow: ChartShow = view === 'subs' ? (ui.cshow === 'benchPoints' ? 'benchPoints' : 'benchShare') : ui.cshow === 'age' ? 'age' : 'changes'
  const ageShow: ChartShow = ui.cshow === 'tenure' ? 'tenure' : 'coachAge'
  // Wiek → Wykres: kadencje w całości — bez filtrów meczów i progów (jak zakładka Kadencje), działa wyszukiwarka.
  const ageChart = activeTab === 'age' && presentation === 'chart'
  // Druga belka „Na wykresie” przy każdym wykresie (2026-12-14, decyzja użytkownika po uwagach testerów): wykresy z jedną
  // miarą — jeden zapalony przycisk z jej nazwą (Kadencje, Bramki → Bilans, Kartki → Rywal).
  const singleChartBar: { label: string; title: string } | null = presentation !== 'chart'
    ? null
    : firstMatchView
      ? { label: 'Wynik pierwszego meczu', title: 'Jak kończyły się pierwsze mecze trenerów: o stawkę i towarzyskie — długość słupka to liczba trenerów; pod wykresem lista trenerów' }
    : activeTab === 'chronology'
      ? { label: 'Długość kadencji', title: 'Długość kadencji w latach i dniach — kadencje od najstarszej' }
      : activeTab === 'goals'
        ? { label: 'Bramki na mecz', title: 'Bramki na mecz: strzelone w górę, stracone w dół' }
        : activeTab === 'cards'
          ? { label: 'Kartki na mecz', title: 'Kartki na mecz: Polska i rywal obok siebie' }
          : null
  const versusView = presentation === 'chart' && activeTab === 'general' && generalShow === 'versus'
  // Też piłkarz (Ogólne): mecze jako piłkarz — ze zbioru piłkarzy trybu (Polska — piłkarze Polski, Rywale — rywali).
  const alsoPlayerView = activeTab === 'general' && view === 'alsoPlayer'
  // Zbiory piłkarzy dopiero tam, gdzie są potrzebne: Zawodnicy, Kartki, karne w meczu (Polska), wykres (debiutanci,
  // zmiany w składzie), Też piłkarz (Polska); Kartki i Też piłkarz (Rywale) — też rywale.
  const needsPlayers = activeTab === 'squad' || activeTab === 'cards' || (activeTab === 'decide' && (view === 'penalties' || view === 'against')) || (activeTab === 'goals' && view === 'scorers') || versusView || (alsoPlayerView && isPoland)
  useEffect(() => {
    if (needsPlayers) onPlayersNeeded?.()
  }, [needsPlayers, onPlayersNeeded])
  // Piłkarze rywali: Kartki i Karne rywala.
  const needsRivals = activeTab === 'cards' || (activeTab === 'decide' && view === 'against') || (alsoPlayerView && !isPoland)
  useEffect(() => {
    if (needsRivals) onRivalPlayersNeeded?.()
  }, [needsRivals, onRivalPlayersNeeded])
  // Kluby zawodników: tylko Jedenastka.
  const needsClubs = presentation === 'eleven'
  useEffect(() => {
    if (needsClubs) onPlayerClubsNeeded?.()
  }, [needsClubs, onPlayerClubsNeeded])

  // Zawodnicy Polski w każdym meczu (kto zagrał, kapitanowie, kartki, karne) — według numeru meczu.
  const matchAgg = useMemo(() => {
    const result = new Map<number, MatchAgg>()
    if (!players) return result
    for (const player of players) {
      if (!player.roles.includes('PLAYER')) continue
      for (const row of player.rows) {
        if (!row.isPolandPlayer) continue
        let agg = result.get(row.match.idx)
        if (!agg) {
          agg = { players: [], played: [], scorers: [], starters: [], starterAgeDays: 0, starterAges: 0, captains: [], yellow: 0, red: 0, redDirect: 0, penGoals: 0, penSaved: 0, penMissed: 0, bench: [], benchGoals: 0, benchAssists: 0 }
          result.set(row.match.idx, agg)
        }
        if (row.played) {
          agg.players.push(player.id)
          agg.played.push(player)
        }
        if (row.goals > 0) agg.scorers.push({ player, goals: row.goals })
        if (row.played && row.isStarting === true) {
          agg.starters.push(player.id)
          const age = ageOn(player.birth_date, row.match.date)
          if (age) {
            agg.starterAgeDays += age.totalDays
            agg.starterAges += 1
          }
        }
        if (row.played && row.isCaptain) agg.captains.push(player)
        // Zmiennicy: weszli z ławki (jak Piłkarze → Gole → Z ławki) i strzelili albo asystowali.
        if (row.played && row.isStarting === false && row.goals + row.assists > 0) {
          agg.bench.push({ player, goals: row.goals, assists: row.assists })
          agg.benchGoals += row.goals
          agg.benchAssists += row.assists
        }
        agg.yellow += row.yellow + row.secondYellow
        agg.red += row.red
        agg.redDirect += Math.max(0, row.red - row.secondYellow)
        agg.penGoals += row.penGoals
        agg.penSaved += row.penSaved
        agg.penMissed += row.penMissed
      }
    }
    return result
  }, [players])
  // Rywal w meczu: kartki i karne w czasie gry (zbiór piłkarzy rywali).
  const rivalByMatch = useMemo(() => {
    const result = new Map<number, RivalAgg>()
    if (!rivalPlayers) return result
    for (const player of rivalPlayers) {
      for (const row of player.rows) {
        if (row.isPolandPlayer || row.yellow + row.secondYellow + row.red + row.penGoals + row.penSaved + row.penMissed === 0) continue
        let agg = result.get(row.match.idx)
        if (!agg) {
          agg = { yellow: 0, red: 0, redDirect: 0, penGoals: 0, penSaved: 0, penMissed: 0 }
          result.set(row.match.idx, agg)
        }
        agg.yellow += row.yellow + row.secondYellow
        agg.red += row.red
        agg.redDirect += Math.max(0, row.red - row.secondYellow)
        agg.penGoals += row.penGoals
        agg.penSaved += row.penSaved
        agg.penMissed += row.penMissed
      }
    }
    return result
  }, [rivalPlayers])

  // Debiut zawodnika = pierwszy występ w reprezentacji (jak karta Piłkarze, bez filtrów) — według numeru meczu.
  const debutsByMatch = useMemo(() => {
    const result = new Map<number, Array<{ player: PublicPlayer; goals: number }>>()
    if (!players) return result
    for (const player of players) {
      if (!player.roles.includes('PLAYER') || !player.has_represented_poland) continue
      let debut: (typeof player.rows)[number] | null = null
      for (const row of player.rows) {
        if (!row.isPolandPlayer || !row.played) continue
        if (!debut || row.match.date < debut.match.date) debut = row
      }
      if (!debut) continue
      const list = result.get(debut.match.idx) ?? []
      list.push({ player, goals: debut.goals })
      result.set(debut.match.idx, list)
    }
    return result
  }, [players])
  // Bez progów: Kadencje, wykres Wieku i Wiek u Rywali (2026-12-08 — wiek to fakt, nie wskaźnik z małej próby;
  // jednorazowi trenerzy i tak lądują na końcu Rozpiętości). Próg zostaje w adresie i wraca w innych zakładkach.
  // Też piłkarz — bez progów i bez Polaków / Zagranicznych (kilka osób na liście).
  const noThresholds = activeTab === 'chronology' || ageChart || (activeTab === 'age' && !isPoland) || alsoPlayerView
  const minApps: MinApps = noThresholds || (ui.minApps === 'gt5' && !isPoland) ? 'all' : ui.minApps
  // Polacy / Zagraniczni — tylko Polska → Ogólne (u Rywali bez przełączników, 2026-12-02; w pozostałych zakładkach od
  // 2026-12-08: zagranicznych trenerów jest kilku, obie grupy porównuje wykres „Polacy a zagraniczni” w Ogólnych) —
  // gdzie indziej wybór z adresu pomijany (wraca po powrocie do Ogólnych).
  const nationality: Nationality = isPoland && activeTab === 'general' && !alsoPlayerView ? ui.nat : 'all'
  const toggleOn = minApps !== 'all' || nationality !== 'all'

  // Telefon: inicjał imienia i nazwisko; gdy ten sam skrót ma kilku trenerów — pełne imię i nazwisko.
  const ambiguousShortNames = useMemo(() => {
    const counts = new Map<string, number>()
    for (const coach of coaches) {
      const short = shortDisplayName(coach)
      counts.set(short, (counts.get(short) ?? 0) + 1)
    }
    return new Set([...counts].filter(([, count]) => count > 1).map(([name]) => name))
  }, [coaches])
  const shortName = (coach: PublicCoach) => {
    const short = shortDisplayName(coach)
    return ambiguousShortNames.has(short) ? displayName(coach) : short
  }

  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp]
  )

  // Trenerzy trybu z meczami tylko po „swojej” stronie.
  const modeCoaches = useMemo(() => {
    const result: Array<{ coach: PublicCoach; modeRows: CoachRow[] }> = []
    for (const coach of coaches) {
      const modeRows = rowsOfMode(coach, ui.mode)
      if (modeRows.length > 0) result.push({ coach, modeRows })
    }
    return result
  }, [coaches, ui.mode])

  // „Oznacz dekady kolorem” (KadraV2Decades.tsx): dekada trenera z meczów trybu, które prowadził (bez filtrów) — wiersze
  // trenerów we wszystkich tabelach (także Kadencje — kadencja w kolorze trenera); przy wykresie wyszarzone, tak samo
  // w Wg reprezentacji (wiersze to reprezentacje — bez „kiedy”, trenerzy w rozwinięciu też bez koloru; zasada 2026-12-18).
  const decadesReason = kvDecadesReason(presentation) ?? (view === 'byteam' ? kvDecadesRowsReason('reprezentacje') : undefined)
  const decadesMeaning = kvPersonDecades('trener poprowadził najwięcej meczów')
  const decadesStored = useKvDecades()
  const decadesOn = decadesStored && !decadesReason
  const coachDecades = useMemo(
    () => (decadesOn ? careerDecades(modeCoaches, ({ coach }) => coach.id, ({ modeRows }) => modeRows.map((row) => row.match.year)) : new Map<string, number>()),
    [decadesOn, modeCoaches],
  )

  const modeMatches = useMemo(() => {
    const byIdx = new Map<number, PublicMatch>()
    for (const { modeRows } of modeCoaches) for (const row of modeRows) byIdx.set(row.match.idx, row.match)
    return [...byIdx.values()]
  }, [modeCoaches])

  const filterOptions = useMemo(() => buildMatchFilterOptions(modeMatches, filters, perspective), [modeMatches, filters, perspective])
  const allowed = useMemo(() => allowedMatches(catalog, filters, perspective), [catalog, filters, perspective])
  // Rotacja składu: ☑ „Rotacja w edycji” — tylko Polska → Zawodnicy → Wszyscy (gdzie indziej pole pomijane).
  const rotationEdition = ui.rotEd && isPoland && activeTab === 'squad' && view === 'all'
  // Kartki: pusta lista, bo filtry kończą się przed 1970 r. — wtedy wyjaśnienie zamiast „Brak trenerów…”.
  const noCardMatches = activeTab === 'cards' && !anyCardMatch(catalog, allowed)
  const noEntriesMessage = noCardMatches ? NO_CARD_MATCHES_MESSAGE : 'Brak trenerów pasujących do filtrów.'

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(modeMatches, level, id))
  }

  // Kadencje, numery i zastępstwa trenerów Polski — z wszystkich meczów, bez filtrów.
  const tenures = useMemo(() => buildPolandTenures(coaches), [coaches])
  const numbers = useMemo(() => numberPolandCoaches(tenures), [tenures])
  const substituteOnly = useMemo(() => substituteOnlyCoaches(tenures), [tenures])
  // Rywale: numer z pierwszego meczu przeciw Polsce (też bez filtrów).
  const rivalNumbers = useMemo(() => numberRivalCoaches(coaches), [coaches])
  const periods = useMemo(() => periodsOfTenures(tenures), [tenures])
  // Trener po obu stronach (Santos: Polska 2023–2024, wcześniej Grecja i Portugalia przeciw Polsce).
  const bothSides = useMemo(() => {
    const result = new Map<string, { poland: CoachPeriod | null; against: string }>()
    for (const coach of coaches) {
      if (!coach.coachedPoland || !coach.coachedAgainstPoland) continue
      const rows = rowsOfMode(coach, 'rivals')
      if (rows.length === 0) continue
      const teams = [...new Set(rows.map((row) => teamNameOfSide(row.match, row.side)).filter(Boolean))]
      result.set(coach.id, {
        poland: periods.get(coach.id) ?? null,
        against: `Przeciw Polsce: ${teams.join(', ')} (${formatYearRange(rows[0].match.year, rows[rows.length - 1].match.year)})`,
      })
    }
    return result
  }, [coaches, periods])
  const substitutedByMatch = useMemo(() => substitutedCoachByMatch(tenures), [tenures])
  // Kadencje trenerów Polski: trener → (numer meczu → kadencja) — zmiany w składzie tylko w obrębie kadencji.
  const tenureIndex = useMemo(() => {
    const result = new Map<string, Map<number, string>>()
    for (const tenure of tenures) {
      let byMatch = result.get(tenure.coach.id)
      if (!byMatch) result.set(tenure.coach.id, (byMatch = new Map()))
      for (const row of tenure.rows) byMatch.set(row.match.idx, tenure.key)
    }
    return result
  }, [tenures])
  const substitutedFor = (rows: readonly CoachRow[]) =>
    uniqueNames(rows.filter((row) => row.isSubstitute && row.isPoland).map((row) => substitutedByMatch.get(row.match.idx)))

  const query = normalizeText(ui.q.trim())

  // --- Sortowanie zakładki ---

  // useMemo: obiekt z funkcji — React Compiler traktuje go wtedy jako niezmienny.
  const sortSpec = useMemo(() => sortSpecOf(ui.mode, activeTab, view), [ui.mode, activeTab, view])
  const defaultSortKey: SortKey = sortSpec.key
  const defaultSortDir: SortDir = sortSpec.dir
  const requestedSort: SortKey | null = ui.sort && sortSpec.keys.includes(ui.sort) ? ui.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSortKey
  const sortDir: SortDir = requestedSort ? ui.dir : defaultSortDir

  // Telefon (Ogólne): kolumna stała Mecze + zmienna — statystyka z „Według”; przy sortowaniu po Meczach albo numerze
  // zostaje ostatnio wybrana (`show`), na start Pkt/mecz.
  const companion: SortKey = companionOf(activeTab, view)
  const variableKeys: readonly SortKey[] = sortSpec.keys
  const generalVariable: SortKey = sortKey !== 'matches' && sortKey !== 'number'
    ? sortKey
    : ui.show && variableKeys.includes(ui.show) && ui.show !== 'matches' ? ui.show : companion

  // Dwa stany: nowa kolumna = jej pierwszy kierunek, kolejne kliknięcia = odwrócenie. Stan domyślny nie trafia do URL.
  function changeSort(key: SortKey) {
    const nextDir: SortDir = sortKey !== key ? firstDirOf(key) : sortDir === 'desc' ? 'asc' : 'desc'
    // Sortowanie po kolumnie stałej (Mecze) albo numerze: kolumna zmienna zostaje przy tym, co pokazywała.
    const show = activeTab !== 'age' && activeTab !== 'chronology' && (key === 'matches' || key === 'number') && generalVariable !== companion ? generalVariable : null
    if (key === defaultSortKey && nextDir === defaultSortDir) update({ sort: null, dir: defaultSortDir, show })
    else update({ sort: key, dir: nextDir, show })
  }

  // --- Ogólne i Wiek: trenerzy z co najmniej jednym meczem w zakresie filtrów ---

  // Też piłkarz: piłkarze trybu po id (Polska — zbiór piłkarzy Polski, Rywale — rywali).
  const dualPlayers = alsoPlayerView ? (isPoland ? players : rivalPlayers) : null
  const dualPlayerById = useMemo(() => new Map((dualPlayers ?? []).map((player) => [player.id, player])), [dualPlayers])

  const entries = useMemo<CoachEntry[]>(() => {
    if (activeTab === 'chronology') return []
    const list: CoachEntry[] = []
    for (const { coach, modeRows } of modeCoaches) {
      if (!matchesQuery(coach, query)) continue
      if (nationality === 'polish' && !coach.isPolish) continue
      if (nationality === 'foreign' && coach.isPolish) continue
      const filteredRows = modeRows.filter((row) => allowed[row.match.idx] === 1 && (activeTab !== 'cards' || cardsCount(row.match.date)))
      if (filteredRows.length === 0) continue
      if (minApps === 'gt1' && filteredRows.length <= 1) continue
      if (minApps === 'gt5' && filteredRows.length <= 5) continue
      // Też piłkarz: tylko trenerzy, którzy byli piłkarzami po tej samej stronie; mecze jako piłkarz (zagrane) w zakresie
      // filtrów — może być 0 (na liście są ci, którzy prowadzili drużynę w zakresie filtrów); łącznie — każdy mecz raz.
      let dual: CoachEntry['dual'] = null
      if (alsoPlayerView) {
        if (alsoPlayerCountries(coach, ui.mode).length === 0) continue
        const player = dualPlayerById.get(coach.id)
        const playerRows = player ? player.rows.filter((row) => row.isPolandPlayer === isPoland && row.played && allowed[row.match.idx] === 1) : []
        dual = { playerRows, tally: dualTally(playerRows, filteredRows) }
      }
      const first = filteredRows[0]
      const last = filteredRows[filteredRows.length - 1]
      list.push({
        key: coach.id,
        coach,
        filteredRows,
        first,
        last,
        stats: coachStats(filteredRows),
        number: (ui.mode === 'poland' ? numbers : rivalNumbers).get(coach.id) ?? null,
        substituteOnly: ui.mode === 'poland' && substituteOnly.has(coach.id),
        ageFirst: ageOn(coach.birth_date, first.match.date),
        ageLast: ageOn(coach.birth_date, last.match.date),
        span: first.match.idx === last.match.idx ? null : ageOn(first.match.date, last.match.date),
        flags: flagsOfCoach(coach, ui.mode, modeRows),
        debuts: activeTab === 'squad'
          ? filteredRows.flatMap((row) => (debutsByMatch.get(row.match.idx) ?? []).map((debut) => ({ ...debut, row })))
          : [],
        extra: computeExtra(filteredRows, matchAgg, rivalByMatch, rotationByMatch(modeRows, matchAgg, tenureIndex.get(coach.id), rotationEdition)),
        dual,
      })
    }
    // Karne i ET: tylko trenerzy z co najmniej jednym zdarzeniem widoku (jak Karne w Piłkarzach).
    const shown = activeTab !== 'decide'
      ? list
      : list.filter((entry) => (view === 'extratime'
        ? entry.extra.extraTime + entry.extra.shootouts
        : view === 'against'
          ? entry.extra.rivalPenGoals + entry.extra.rivalPenSaved + entry.extra.rivalPenMissed
          : entry.extra.penGoals + entry.extra.penSaved + entry.extra.penMissed) > 0)
    return shown.sort((a, b) =>
      compareNullable(entryValue(a, sortKey, sortDir), entryValue(b, sortKey, sortDir), sortDir)
      // Zmiennicy → Pkt: przy tych samych punktach — więcej goli zmienników.
      || (sortKey === 'benchPoints' ? compareNullable(a.extra.benchGoals, b.extra.benchGoals, sortDir) : 0)
      || b.stats.matches - a.stats.matches
      || POLISH_COLLATOR.compare(displayName(a.coach), displayName(b.coach))
    )
  }, [activeTab, modeCoaches, allowed, numbers, substituteOnly, rivalNumbers, ui.mode, isPoland, query, sortKey, sortDir, view, minApps, nationality, debutsByMatch, matchAgg, rivalByMatch, tenureIndex, rotationEdition, alsoPlayerView, dualPlayerById])

  // Wpis trenera po id (rozwinięcie: zmiany w składzie, główny kapitan) i zawodnicy po id (nazwiska nowych w składzie).
  const entryByCoach = useMemo(() => new Map(entries.map((entry) => [entry.coach.id, entry])), [entries])

  // Wykres Rotacja składu (Zawodnicy → Wszyscy): oś obejmuje też wartości drugiego trybu (mecz po meczu / w edycji) —
  // pole „Rotacja w edycji” zmienia słupki, a skala zostaje (uwaga użytkownika 2026-12-22: skakała i myliła).
  const rotationScaleMax = useMemo(() => {
    if (presentation !== 'chart' || !isPoland || activeTab !== 'squad' || view !== 'all' || squadShow !== 'changes') return 0
    const rowsOf = new Map(modeCoaches.map(({ coach, modeRows }) => [coach.id, modeRows]))
    let max = 0
    for (const entry of entries) {
      const rows = rowsOf.get(entry.coach.id)
      if (!rows) continue
      const other = rotationByMatch(rows, matchAgg, tenureIndex.get(entry.coach.id), !rotationEdition)
      let changes = 0
      let pairs = 0
      for (const row of entry.filteredRows) {
        const newcomers = other.newcomers.get(row.match.idx)
        if (!newcomers) continue
        changes += newcomers.length
        pairs += 1
      }
      if (pairs > 0) max = Math.max(max, changes / pairs)
    }
    return max
  }, [presentation, isPoland, activeTab, view, squadShow, modeCoaches, entries, matchAgg, tenureIndex, rotationEdition])

  // Jedenastka — według kadencji (uwaga użytkownika 2026-12-21: dwie kadencje to dwie różne drużyny, np. Piechniczek
  // 1981–1986 i 1996–1997). Trenerzy z listy (te same filtry, szukaj i przełączniki), mecze kadencji w zakresie filtrów,
  // od najstarszej kadencji; na start (albo gdy wybranej kadencji nie ma już na liście) — najnowsza. Zastępstwa (Blaut
  // 1985, Ćmikiewicz 1991) — bez Jedenastki: to nie kadencja (zasada Kadencji), a 1–3 mecze to po prostu skład tych
  // meczów, nie „najczęściej grający”.
  const elevenTenures = useMemo<ElevenTenure[]>(() => {
    if (!elevenView) return []
    const list: ElevenTenure[] = []
    for (const tenure of tenures) {
      if (tenure.substitute || !entryByCoach.has(tenure.coach.id)) continue
      const rows = tenure.rows.filter((row) => allowed[row.match.idx] === 1)
      if (rows.length) list.push({ tenure, rows })
    }
    return list
  }, [elevenView, tenures, entryByCoach, allowed])
  const elevenTenure = presentation === 'eleven'
    ? elevenTenures.find((item) => item.tenure.key === ui.eg) ?? elevenTenures[elevenTenures.length - 1] ?? null
    : null
  const elevenGroupList = useMemo<KvElevenGroup[]>(() => elevenTenures.map(({ tenure, rows }) => {
    const from = rows[0].match.year
    const to = rows[rows.length - 1].match.year
    // Wpisany rok znajduje kadencje, w których trener wtedy prowadził Polskę.
    const years = Array.from({ length: to - from + 1 }, (_, offset) => from + offset).join(' ')
    // Punkt odniesienia obok przełącznika — mecze kadencji i gole Polski w nich (w zakresie filtrów, jak tabela).
    const stats = coachStats(rows)
    return { key: tenure.key, label: displayName(tenure.coach), sub: formatYearRange(from, to), search: `${tenure.coach.nickname ?? ''} ${years}`, matches: stats.matches, goals: stats.scored }
  }), [elevenTenures])
  const eleven = useMemo(
    () => (presentation === 'eleven' && players && elevenTenure ? buildBestEleven(players, new Set(elevenTenure.rows.map((row) => row.match.idx))) : null),
    [presentation, players, elevenTenure]
  )

  // Wykres „Polacy a zagraniczni”: średnie obu grup z trenerów z listy. Na mecz — z meczów grupy (każdy mecz raz);
  // mecze na trenera i wiek — średnia trenerów; zmiany w składzie — ważone parami meczów (jak ramka Zawodników).
  const versusData = useMemo(() => {
    if (!versusView) return null
    const groupOf = (polish: boolean) => {
      const list = entries.filter((entry) => entry.coach.isPolish === polish)
      const matches = new Map<number, CoachRow>()
      let coachMatches = 0
      let ageDays = 0
      let aged = 0
      let changes = 0
      let pairs = 0
      for (const entry of list) {
        coachMatches += entry.stats.matches
        if (entry.ageFirst) {
          ageDays += entry.ageFirst.totalDays
          aged += 1
        }
        changes += entry.extra.changes
        pairs += entry.extra.pairs
        for (const row of entry.filteredRows) if (!matches.has(row.match.idx)) matches.set(row.match.idx, row)
      }
      let debutants = 0
      for (const idx of matches.keys()) debutants += debutsByMatch.get(idx)?.length ?? 0
      return { coaches: list.length, coachMatches, stats: coachStats([...matches.values()]), ageDays, aged, changes, pairs, debutants }
    }
    return { polish: groupOf(true), foreign: groupOf(false) }
  }, [versusView, entries, debutsByMatch])

  const playerById = useMemo(() => new Map((players ?? []).map((player) => [player.id, player])), [players])

  // --- Rywale → „Wg reprezentacji” ---

  const teamGroups = useMemo<TeamGroup[]>(() => {
    if (view !== 'byteam') return []
    const byTeam = new Map<string, { name: string; fifa: string | null; byCoach: Map<string, { coach: PublicCoach; rows: CoachRow[] }>; matches: Map<number, CoachRow> }>()
    for (const entry of entries) {
      for (const row of entry.filteredRows) {
        const name = teamNameOfSide(row.match, row.side) ?? '—'
        let team = byTeam.get(name)
        if (!team) {
          team = { name, fifa: teamFifaOfSide(row.match, row.side), byCoach: new Map(), matches: new Map() }
          byTeam.set(name, team)
        }
        const own = team.byCoach.get(entry.coach.id) ?? { coach: entry.coach, rows: [] }
        own.rows.push(row)
        team.byCoach.set(entry.coach.id, own)
        team.matches.set(row.match.idx, row)
      }
    }
    const groups: TeamGroup[] = []
    for (const team of byTeam.values()) {
      const matchRows = [...team.matches.values()].sort((a, b) => a.match.date.localeCompare(b.match.date) || a.match.idx - b.match.idx)
      const teamEntries: CoachEntry[] = [...team.byCoach.values()].map(({ coach, rows }) => {
        const first = rows[0]
        const last = rows[rows.length - 1]
        return {
          key: `${team.name}:${coach.id}`,
          coach,
          filteredRows: rows,
          first,
          last,
          stats: coachStats(rows),
          number: rivalNumbers.get(coach.id) ?? null,
          substituteOnly: false,
          ageFirst: ageOn(coach.birth_date, first.match.date),
          ageLast: ageOn(coach.birth_date, last.match.date),
          span: first.match.idx === last.match.idx ? null : ageOn(first.match.date, last.match.date),
          flags: [],
          debuts: [],
          extra: EMPTY_EXTRA,
          dual: null,
        }
      }).sort((a, b) => compareNullable(entryValue(a, sortKey, sortDir), entryValue(b, sortKey, sortDir), sortDir) || b.stats.matches - a.stats.matches)
      groups.push({
        key: team.name,
        name: team.name,
        fifa: team.fifa,
        stats: coachStats(matchRows),
        first: matchRows[0],
        last: matchRows[matchRows.length - 1],
        entries: teamEntries,
      })
    }
    // Po Nr reprezentacje w kolejności pierwszego meczu z Polską (trenerzy w środku — po swoich numerach).
    return groups.sort((a, b) =>
      (sortKey === 'number'
        ? compareRowsChronologically(a.first, b.first) * (sortDir === 'asc' ? 1 : -1)
        : compareNullable(statValue(a.stats, sortKey), statValue(b.stats, sortKey), sortDir))
      || b.stats.matches - a.stats.matches
      || POLISH_COLLATOR.compare(a.name, b.name)
    )
  }, [view, entries, rivalNumbers, sortKey, sortDir])

  // --- Wiek → Wykres: kadencje (jak zakładka Kadencje), chronologicznie ---

  const ageTenures = useMemo<TenureEntry[]>(() => {
    if (!ageChart) return []
    return tenures
      .filter((tenure) => matchesQuery(tenure.coach, query))
      .map((tenure) => ({ ...tenure, stats: coachStats(tenure.rows) }))
      .sort((a, b) => a.first.match.date.localeCompare(b.first.match.date) || a.first.match.idx - b.first.match.idx)
  }, [ageChart, tenures, query])
  // Ramka wykresu: kadencje bez zastępstw — średni wiek w pierwszym meczu kadencji i średnia długość.
  const ageChartStats = useMemo(() => {
    const own = ageTenures.filter((entry) => !entry.substitute)
    const starts = own.flatMap((entry) => {
      const age = ageOn(entry.coach.birth_date, entry.first.match.date)
      return age ? [age.totalDays] : []
    })
    return {
      own: own.length,
      avgStartDays: starts.length > 0 ? starts.reduce((sum, days) => sum + days, 0) / starts.length : null,
      avgDays: own.length > 0 ? own.reduce((sum, entry) => sum + entry.days, 0) / own.length : null,
    }
  }, [ageTenures])

  // --- Kadencje (Polska, bez filtrów meczów) ---

  const tenureEntries = useMemo<TenureEntry[]>(() => {
    if (activeTab !== 'chronology') return []
    const list: TenureEntry[] = tenures
      .filter((tenure) => matchesQuery(tenure.coach, query))
      .map((tenure) => ({ ...tenure, stats: coachStats(tenure.rows) }))

    if (sortKey === 'start') {
      // Kolejność kadencji; zastępstwo tuż pod kadencją, w której trakcie było.
      const byKey = new Map(list.map((entry) => [entry.key, entry]))
      const anchor = (entry: TenureEntry) => (entry.parentKey ? byKey.get(entry.parentKey) ?? entry : entry)
      const factor = sortDir === 'asc' ? 1 : -1
      return list.sort((a, b) => {
        const anchorA = anchor(a)
        const anchorB = anchor(b)
        if (anchorA !== anchorB) {
          return factor * (anchorA.first.match.date.localeCompare(anchorB.first.match.date) || anchorA.first.match.idx - anchorB.first.match.idx)
            || POLISH_COLLATOR.compare(displayName(anchorA.coach), displayName(anchorB.coach))
        }
        return Number(a.parentKey !== null) - Number(b.parentKey !== null) || a.first.match.date.localeCompare(b.first.match.date)
      })
    }
    return list.sort((a, b) =>
      compareNullable(tenureValue(a, sortKey), tenureValue(b, sortKey), sortDir)
      || b.first.match.date.localeCompare(a.first.match.date)
    )
  }, [activeTab, tenures, query, sortKey, sortDir])

  // --- Kadencje → Pierwszy mecz (Polska, bez filtrów meczów; działa wyszukiwarka) ---

  const firstMatchEntries = useMemo<FirstMatchEntry[]>(() => {
    if (!firstMatchView) return []
    const firstByCoach = new Map<string, CoachTenure>()
    for (const tenure of tenures) {
      const current = firstByCoach.get(tenure.coach.id)
      if (!current || compareRowsChronologically(tenure.first, current.first) < 0) firstByCoach.set(tenure.coach.id, tenure)
    }
    const list: FirstMatchEntry[] = [...firstByCoach.values()]
      .filter((tenure) => matchesQuery(tenure.coach, query))
      .map((tenure) => ({
        key: tenure.coach.id,
        coach: tenure.coach,
        row: tenure.first,
        number: numbers.get(tenure.coach.id) ?? null,
        stake: tenure.first.match.competitionKey !== 'FRIENDLY',
        total: coachStats(rowsOfMode(tenure.coach, 'poland')),
        substituteFor: tenure.substitute ? tenure.substituteFor : null,
      }))
    // Przy równych: więcej strzelonych (Bramki), potem nowszy trener.
    return list.sort((a, b) =>
      compareNullable(firstMatchValue(a, sortKey), firstMatchValue(b, sortKey), sortDir)
      || (sortKey === 'diff' || sortKey === 'conceded' ? b.row.goalsFor - a.row.goalsFor : 0)
      || b.row.match.date.localeCompare(a.row.match.date)
      || POLISH_COLLATOR.compare(displayName(a.coach), displayName(b.coach))
    )
  }, [firstMatchView, tenures, numbers, query, sortKey, sortDir])
  // Ramka: bilans pierwszych meczów i dla porównania — wszystkie mecze Polski (każdy raz, bez walkowerów).
  const firstMatchStats = useMemo(() => {
    if (!firstMatchView) return null
    const tallyOf = (list: readonly FirstMatchEntry[]) => ({
      count: list.length,
      wins: list.filter((entry) => entry.row.outcome === 'W').length,
      draws: list.filter((entry) => entry.row.outcome === 'D').length,
      losses: list.filter((entry) => entry.row.outcome === 'L').length,
    })
    // Jak nagłówek karty Mecze: rozegrane mecze liczone do statystyk, bez walkowerów (karne = remis).
    const poland = polandGlobalStats(catalog)
    return {
      all: tallyOf(firstMatchEntries),
      stake: tallyOf(firstMatchEntries.filter((entry) => entry.stake)),
      friendly: tallyOf(firstMatchEntries.filter((entry) => !entry.stake)),
      polandWinPct: poland.totalMatches > 0 ? poland.wins / poland.totalMatches : null,
    }
  }, [firstMatchView, firstMatchEntries, catalog])

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0)

  // -------------------------------------------------------------------------
  // Render: wspólne fragmenty
  // -------------------------------------------------------------------------

  function toggle(key: string) {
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

  function expandableRowProps(key: string) {
    return {
      role: 'button',
      tabIndex: 0,
      'aria-expanded': expandedKey === key,
      onClick: () => toggle(key),
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          toggle(key)
        }
      },
    } as const
  }

  function orderLabelsOf(key: SortKey): KvOrderLabels | undefined {
    return key === 'number' && !isPoland ? RIVAL_NUMBER_ORDER : ORDER_LABELS[key]
  }

  // Trener tylko w zastępstwie (Blaut) — numer jak każdy; „Z” stoi przy nazwisku (znaczek), w dymku numeru — dopisek.
  function renderNumber(entry: CoachEntry) {
    if (entry.number === null) return <span className="text-center text-[var(--kv-text-subtle)]">–</span>
    const title = entry.substituteOnly
      ? `${NUMBER_TITLE[ui.mode]}. Prowadził Polskę tylko w zastępstwie${substitutePhrase(substitutedFor(rowsOfMode(entry.coach, 'poland')))} — numer ma, kadencji nie`
      : NUMBER_TITLE[ui.mode]
    return <span className="text-center text-[15px] font-bold tabular-nums text-[var(--kv-text)]" data-tooltip-info={title}>{entry.number}</span>
  }

  // Okres przy nazwisku: Polska — lata kadencji (bez filtrów, jak numer); Rywale — lata meczów przeciw Polsce (wg filtrów).
  function periodOf(entry: CoachEntry): CoachPeriod | null {
    if (isPoland) return periods.get(entry.coach.id) ?? null
    return {
      text: formatYearRange(entry.first.match.year, entry.last.match.year),
      title: `${entry.first.match.idx === entry.last.match.idx ? 'Mecz' : 'Mecze'} przeciw Polsce:\n${datesLabel(entry.first, entry.last)}`,
    }
  }

  function renderCoachCell(entry: CoachEntry, open: boolean, extra?: ReactNode, birthDateShown = false, withPeriod = false) {
    return (
      <CoachName
        coach={entry.coach}
        short={shortName(entry.coach)}
        basePath={basePath}
        flags={entry.flags}
        flagsOnPhone={!isPoland}
        open={open}
        birthDateShown={birthDateShown}
        period={withPeriod ? periodOf(entry) : null}
        polandCoach={isPoland ? null : bothSides.get(entry.coach.id)?.poland ?? null}
        note={isPoland ? bothSides.get(entry.coach.id)?.against ?? null : null}
        badge={alsoPlayerView ? null : <AlsoPlayerBadge coach={entry.coach} mode={ui.mode} />}
      >
        <CoachBadges rows={entry.filteredRows} substitutedFor={substitutedFor(entry.filteredRows)} />
        {extra}
      </CoachName>
    )
  }

  // Komórka meczu w rozwinięciu: wspólne prowadzenie, zastępstwo, a według zakładki — wiek trenera, kapitan, kartki,
  // karne, wynik serii rzutów karnych, dogrywka.
  function matchCell(row: CoachRow, coach: PublicCoach): ReactNode {
    const substituteFor = row.isSubstitute && row.isPoland ? substitutedByMatch.get(row.match.idx) : undefined
    const age = activeTab === 'age' ? ageOn(coach.birth_date, row.match.date) : null
    const agg = matchAgg.get(row.match.idx)
    const icon = 'h-4 w-4 shrink-0'
    // Ikona zdarzenia zawsze z liczbą — także „1” (wspólna zasada kart V2).
    const counted = (count: number, node: ReactNode, title: string) =>
      count > 0 ? (
        <span key={title} className="inline-flex items-center gap-0.5" data-tooltip={`${title}: ${count}`}>
          {node}
          {count}
        </span>
      ) : null
    const rival = (activeTab === 'cards' && view === 'rival') || (activeTab === 'decide' && view === 'against') ? rivalByMatch.get(row.match.idx) : undefined
    const shootout = shootoutOf(row)
    const squadAll = activeTab === 'squad' && view === 'all'
    const newcomers = squadAll ? entryByCoach.get(coach.id)?.extra.changesByMatch.get(row.match.idx) : undefined
    const lineupAge = squadAll && agg && agg.starterAges > 0 ? agg.starterAgeDays / agg.starterAges / DAYS_PER_YEAR : null
    const rotationGap = squadAll && !newcomers ? entryByCoach.get(coach.id)?.extra.rotationGaps.get(row.match.idx) : undefined
    const compared = squadAll && newcomers ? entryByCoach.get(coach.id)?.extra.comparedWith.get(row.match.idx) : undefined
    const gapTitle = !rotationGap
      ? undefined
      : rotationGap.kind === 'first'
        ? rotationGap.phase ? `Pierwszy mecz trenera w ${rotationGap.phase} (rotacja w edycji) — brak porównania` : 'Pierwszy mecz kadencji — brak porównania'
        : rotationGap.kind === 'noLineup'
          ? 'Brak pełnego 1. składu w danych — brak porównania'
          : `Mecz porównania (${rotationGap.previous.homeTeamName} – ${rotationGap.previous.awayTeamName}, ${formatDate(rotationGap.previous.date)}) bez pełnego 1. składu w danych — brak porównania`
    const versus = compared
      ? `poprzedniego meczu trenera${compared.phase ? ` w ${compared.phase}` : ''} (${compared.previous.homeTeamName} – ${compared.previous.awayTeamName}, ${formatDate(compared.previous.date)})`
      : 'poprzedniego meczu trenera'
    const changesCell = rotationGap ? (
      <span className="whitespace-nowrap text-[var(--kv-text-subtle)]" data-tooltip={gapTitle}>–</span>
    ) : newcomers ? (
      <span
        className="whitespace-nowrap text-[var(--kv-text-muted)]"
        data-tooltip={newcomers.length === 0
          ? `Ten sam 1. skład — rotacja 0 względem ${versus}`
          : `Rotacja składu — względem ${versus} nowi w 1. składzie: ${newcomers.length} (${newcomers.map((id) => { const player = playerById.get(id); return player ? displayName(player) : '?' }).join(', ')})`}
      >
        <span className="font-semibold text-[var(--kv-text)]">{newcomers.length}</span>
        {/* „7 nowych”, nie „7 zmian” — zmiany to wejścia z ławki (decyzje użytkownika 2026-12-09 i 2026-12-22). */}
        <span> {pluralPl(newcomers.length, 'nowy', 'nowi', 'nowych')}</span>
      </span>
    ) : null
    const tabCell: ReactNode = squadAll ? (
      <>
        {changesCell}
        {/* Telefon — bez kropki: „7 nowych” jest dłuższe od dawnego „7 zm.”, kropka zabierała nazwie meczu ok. 10 px. */}
        {changesCell && lineupAge !== null ? <span className="text-[var(--kv-text-subtle)] max-md:hidden">·</span> : null}
        {lineupAge !== null ? (
          <span
            className="whitespace-nowrap text-[var(--kv-text-muted)]"
            data-tooltip={`Średni wiek 1. składu: ${decimalComma(lineupAge, 1)} l.${agg && agg.starterAges < 11 ? ` (z ${agg.starterAges} zawodników z datą urodzenia)` : ''}`}
          >
            {decimalComma(lineupAge, 1)} l.
          </span>
        ) : null}
      </>
    ) : activeTab === 'cards' ? (
      <>
        {counted(agg?.yellow ?? 0, <YellowCardIcon className={icon} />, 'Żółte kartki Polski')}
        {counted(agg?.red ?? 0, <RedCardIcon className={icon} />, 'Czerwone kartki Polski')}
        {/* Polska a rywal: kartki rywala w nawiasie — za kartkami Polski. Telefon: bez słowa „rywal” (nie ściska nazwy meczu). */}
        {rival && rival.yellow + rival.red > 0 ? (
          <span className="inline-flex items-center text-[var(--kv-text-muted)]">
            (<span className="mr-1 max-md:hidden">rywal</span>
            <span className="inline-flex items-center gap-1.5">
              {counted(rival.yellow, <YellowCardIcon className={icon} />, 'Żółte kartki rywala')}
              {counted(rival.red, <RedCardIcon className={icon} />, 'Czerwone kartki rywala')}
            </span>
            )
          </span>
        ) : null}
      </>
    ) : activeTab === 'decide' && view === 'penalties' ? (
      <>
        {counted(agg?.penGoals ?? 0, <PenaltyGoalIcon className={icon} />, 'Karne wykorzystane')}
        {counted(agg?.penSaved ?? 0, <SavedPenaltyIcon className={icon} />, 'Karne obronione')}
        {counted(agg?.penMissed ?? 0, <MissedPenaltyIcon className={icon} />, 'Karne spudłowane')}
      </>
    ) : activeTab === 'decide' && view === 'against' ? (
      // Karne rywala: karne Polski (jeśli były), karne rywala w nawiasie — jak kartki rywala.
      <>
        {counted(agg?.penGoals ?? 0, <PenaltyGoalIcon className={icon} />, 'Karne Polski wykorzystane')}
        {counted(agg?.penSaved ?? 0, <SavedPenaltyIcon className={icon} />, 'Karne Polski obronione')}
        {counted(agg?.penMissed ?? 0, <MissedPenaltyIcon className={icon} />, 'Karne Polski spudłowane')}
        {rival && rival.penGoals + rival.penSaved + rival.penMissed > 0 ? (
          <span className="inline-flex items-center text-[var(--kv-text-muted)]">
            (<span className="mr-1 max-md:hidden">rywal</span>
            <span className="inline-flex items-center gap-1.5">
              {counted(rival.penGoals, <PenaltyGoalIcon className={icon} />, 'Karne rywala wykorzystane')}
              {counted(rival.penSaved, <SavedPenaltyIcon className={icon} />, 'Karne rywala obronione przez bramkarza Polski')}
              {counted(rival.penMissed, <MissedPenaltyIcon className={icon} />, 'Karne rywala spudłowane')}
            </span>
            )
          </span>
        ) : null}
      </>
    ) : activeTab === 'decide' && view === 'extratime' ? (
      // Dogrywki i serie: dogrywka (wynik po dogrywce w dymku) i wynik serii (zielony — wygrana, czerwony — przegrana).
      <>
        {isExtraTime(row) ? (
          <span
            className="whitespace-nowrap text-[var(--kv-text-muted)]"
            data-tooltip={`${row.match.resultType === 'GOLDEN_GOAL' ? 'Złoty gol w dogrywce' : 'Dogrywka'}: ${row.outcome === 'W' ? 'zwycięstwo' : row.outcome === 'D' ? 'remis (dalej seria rzutów karnych)' : 'porażka'}`}
          >
            {row.match.resultType === 'GOLDEN_GOAL' ? 'złoty gol' : (
              <>
                <span className="md:hidden">dogr.</span>
                <span className="max-md:hidden">dogrywka</span>
              </>
            )}
          </span>
        ) : null}
        {isExtraTime(row) && shootout ? <span className="text-[var(--kv-text-subtle)]">·</span> : null}
        {shootout ? (
          <span
            className={`whitespace-nowrap font-semibold ${shootout.own > shootout.other ? 'text-[var(--kv-win)]' : 'text-[var(--kv-loss)]'}`}
            data-tooltip={`Seria rzutów karnych: ${shootout.own > shootout.other ? 'wygrana' : 'przegrana'} ${shootout.own}:${shootout.other}`}
          >
            karne {shootout.own}:{shootout.other}
          </span>
        ) : null}
      </>
    ) : null
    return (
      <>
        {tabCell}
        {row.partners.length > 0 ? (
          <KvBadge tooltip={`Wspólnie z: ${row.partners.map((partner) => partner.name).join(', ')}`}>
            <PeopleIcon className="h-3.5 w-3.5" />
          </KvBadge>
        ) : null}
        {row.isSubstitute ? (
          <KvBadge className="text-sky-400" tooltip={`W zastępstwie${substituteFor ? ` za: ${substituteFor.name}` : ''}`}>Z</KvBadge>
        ) : null}
        {age ? <span className="whitespace-nowrap text-[var(--kv-text-muted)]" data-tooltip={`Wiek w tym meczu: ${formatAge(age)}`}>{age.years} l.</span> : null}
      </>
    )
  }

  // Rozwinięcie: mecze trenera (od najnowszego), nad nimi na telefonie liczby z kolumn, które się nie mieszczą.
  // Zawodnicy → Wszyscy / Ulubieni (Polska): na górze rozwinięcia trenera skrót do Jedenastki jego kadencji — przy
  // dwóch kadencjach w zakresie filtrów dwa skróty z latami (przewinięcie do boiska; Wstecz — z powrotem tabela).
  // Trener tylko w zastępstwie — bez skrótu.
  function elevenShortcuts(coach: PublicCoach): ReactNode {
    if (!elevenView) return null
    const own = elevenTenures.filter((item) => item.tenure.coach.id === coach.id)
    if (own.length === 0) return null
    return (
      <KvExpansionActions>
        {own.map(({ tenure, rows }) => {
          const years = formatYearRange(rows[0].match.year, rows[rows.length - 1].match.year)
          return (
            <KvElevenShortcut
              key={tenure.key}
              label={own.length > 1 ? `Jedenastka ${years}` : undefined}
              title={`Jedenastka: najczęściej grający Polacy w kadencji trenera ${displayName(coach)} (${years}), w najczęstszej formacji`}
              onClick={() => {
                update({ as: 'eleven', eg: tenure.key }, true)
                kvScrollToEleven()
              }}
            />
          )
        })}
      </KvExpansionActions>
    )
  }

  // Ikonka Jedenastki przy rozwiniętym trenerze — jego najnowsza kadencja w zakresie filtrów (uwaga użytkownika
  // 2026-12-21); bez rozwiniętego — na start (najnowsza kadencja).
  function expandedElevenTenure(): string | null {
    const own = elevenTenures.filter((item) => item.tenure.coach.id === expandedKey)
    return own.length ? own[own.length - 1].tenure.key : null
  }

  function renderExpansion(coach: PublicCoach, rows: readonly CoachRow[], summary: ReadonlyArray<[string, ReactNode]>) {
    // Od najnowszego; przy sortowaniu po statystyce z odpowiednikiem w meczu — na górze mecze z największą wartością.
    const value = matchValueOf(sortKey)
    const extra = entryByCoach.get(coach.id)?.extra
    return (
      <KvExpansion
        key={sortKey}
        items={kvOrderExpansion([...rows].reverse(), value ? (row) => value(row, matchAgg.get(row.match.idx), rivalByMatch.get(row.match.idx), extra) : null)}
        itemKey={(row) => row.match.id}
        renderItem={(row) => <KvMatchLine match={row.match} score={<MatchScore row={row} />} cell={matchCell(row, coach)} />}
        summary={summaryLine(summary)}
        top={elevenShortcuts(coach)}
        footer={<KvExpansionLink href={`${basePath}/${coach.id}`}>Strona trenera</KvExpansionLink>}
      />
    )
  }

  // Też piłkarz: mecze obu ról, od najnowszego — znaczek T (jako trener: wspólnie, w zastępstwie) albo P (jako piłkarz:
  // minuty, gole); mecz, w którym i prowadził drużynę, i grał — jeden wiersz z oboma znaczkami. Sortowanie po kolumnie
  // roli — najpierw mecze tej roli (Gole — z golami; Pkt/mecz — od zwycięstw); po Łącznie → Mecze — od najnowszego.
  function renderAlsoPlayerExpansion(entry: CoachEntry, summary: ReadonlyArray<[string, ReactNode]>) {
    type Item = { match: PublicMatch; outcome: CoachRow['outcome']; coach: CoachRow | null; player: PlayerRow | null }
    const byMatch = new Map<number, Item>()
    for (const row of entry.filteredRows) byMatch.set(row.match.idx, { match: row.match, outcome: row.outcome, coach: row, player: null })
    for (const row of entry.dual?.playerRows ?? []) {
      const item = byMatch.get(row.match.idx)
      if (item) item.player = row
      else byMatch.set(row.match.idx, { match: row.match, outcome: row.outcome, coach: null, player: row })
    }
    const items = [...byMatch.values()].sort((a, b) => b.match.date.localeCompare(a.match.date) || b.match.idx - a.match.idx)
    const points = (item: Item) => (item.outcome === 'W' ? 3 : item.outcome === 'D' ? 1 : 0)
    const value: ((item: Item) => number) | null = sortKey === 'matches'
      ? (item) => (item.coach ? 1 : 0)
      : sortKey === 'ppm'
        ? (item) => (item.coach ? 1 + points(item) : 0)
        : sortKey === 'pMatches'
          ? (item) => (item.player ? 1 : 0)
          : sortKey === 'pGoals'
            ? (item) => item.player?.goals ?? 0
            : sortKey === 'pPpm'
              ? (item) => (item.player ? 1 + points(item) : 0)
              : sortKey === 'dPpm' ? points : null
    return (
      <KvExpansion
        key={sortKey}
        items={kvOrderExpansion(items, value)}
        itemKey={(item) => item.match.id}
        renderItem={(item) => {
          const player = item.player
          return (
            <KvMatchLine
              match={item.match}
              score={<MatchScore row={item} />}
              cell={
                <>
                  {item.coach ? (
                    <>
                      <KvBadge tooltip="Jako trener">T</KvBadge>
                      {matchCell(item.coach, entry.coach)}
                    </>
                  ) : null}
                  {player ? (
                    <>
                      <KvBadge tooltip="Jako piłkarz">P</KvBadge>
                      <span className="whitespace-nowrap text-[var(--kv-text-muted)]" data-tooltip={`Na boisku: ${player.minutes} min`}>{player.minutes}&apos;</span>
                      {player.goals > 0 ? (
                        <span className="inline-flex items-center gap-0.5" data-tooltip={`Gole: ${player.goals}`}>
                          <GoalIcon className="h-4 w-4" />
                          {player.goals}
                        </span>
                      ) : null}
                    </>
                  ) : null}
                </>
              }
            />
          )
        }}
        summary={summaryLine(summary)}
        footer={<KvExpansionLink href={`${basePath}/${entry.coach.id}`}>Strona trenera</KvExpansionLink>}
      />
    )
  }

  // Telefon: nad listą w rozwinięciu liczby z kolumn, które się nie mieszczą.
  function summaryLine(summary: ReadonlyArray<[string, ReactNode]>) {
    return summary.length > 0 ? (
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] md:hidden">
        {summary.map(([label, value]) => (
          <span key={label} className="inline-flex items-center gap-1 text-[var(--kv-text-muted)]">
            {label}
            <span className="font-bold tabular-nums text-[var(--kv-text)]">{value}</span>
          </span>
        ))}
      </div>
    ) : null
  }

  // Tabela: belka nagłówkowa (stała wysokość, przyklejona) + wiersze + „Pokaż więcej”.
  function renderTable(gridStyle: CSSProperties, minRem: number, header: ReactNode, rows: ReactNode, remaining: number) {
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
            <KvShowMore remaining={remaining} onClick={() => setVisibleCount((count) => count + KV_PAGE_SIZE)} />
          </div>
        </div>
      </>
    )
  }

  const ROW_CLASS = `kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4`
  const headSort = (key: string) => changeSort(key as SortKey)



  // -------------------------------------------------------------------------
  // Render: zakładki z kolumnami liczb (Ogólne, Bramki, Zawodnicy, Kartki, Karne i ET)
  // -------------------------------------------------------------------------

  // Mecze w rozwinięciu: w zakładkach „zdarzeń” tylko mecze ze zdarzeniem (kartki, karne, serie, dogrywki).
  function expansionRows(entry: CoachEntry): CoachRow[] {
    // Kartki: Polska — mecze z kartką Polski; Polska a rywal — z kartką którejkolwiek strony.
    if (activeTab === 'cards') {
      return entry.filteredRows.filter((row) => {
        const agg = matchAgg.get(row.match.idx)
        const rival = rivalByMatch.get(row.match.idx)
        return (agg ? agg.yellow + agg.red : 0) > 0 || (view === 'rival' && rival !== undefined && rival.yellow + rival.red > 0)
      })
    }
    if (activeTab === 'decide') {
      if (view === 'extratime') return entry.filteredRows.filter((row) => isExtraTime(row) || isShootout(row))
      if (view === 'against') {
        return entry.filteredRows.filter((row) => {
          const rival = rivalByMatch.get(row.match.idx)
          return rival ? rival.penGoals + rival.penSaved + rival.penMissed > 0 : false
        })
      }
      return entry.filteredRows.filter((row) => {
        const agg = matchAgg.get(row.match.idx)
        return agg ? agg.penGoals + agg.penSaved + agg.penMissed > 0 : false
      })
    }
    return entry.filteredRows
  }

  function mobileSort(options: KvMobileSortOption<SortKey>[]) {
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

  // Wykres „Polacy a zagraniczni” — wiersze średnich; debiutanci i zmiany w składzie po wczytaniu zbioru piłkarzy („…”).
  function renderVersus() {
    if (!versusData) return null
    const { polish, foreign } = versusData
    type Group = typeof polish
    const count = (n: number, one: string, few: string, many: string) => `${formatNumber(n)} ${pluralPl(n, one, few, many)}`
    const coachesPhrase = (n: number) => count(n, 'trener', 'trenerów', 'trenerów')
    const inMatches = (n: number) => `w ${formatNumber(n)} ${n === 1 ? 'meczu' : 'meczach'}`
    const both = (make: (group: Group, name: string) => VersusValue) => ({ polish: make(polish, 'Polacy'), foreign: make(foreign, 'Zagraniczni') })
    const valueOf = (value: number | null, digits: number, tooltip: string, fromPlayers = false): VersusValue => {
      if (fromPlayers && !players) return { value: null, text: playersError ? '–' : '…', tooltip: null }
      return value === null ? { value: null, text: '–', tooltip: null } : { value, text: value.toFixed(digits).replace('.', ','), tooltip }
    }
    const perGroupMatch = (group: Group, total: number) => (group.stats.matches > 0 ? total / group.stats.matches : null)
    const goalsPhrase = (n: number) => count(n, 'gol', 'gole', 'goli')
    const groups: VersusGroup[] = [
      {
        key: 'coach',
        label: 'Trener',
        rows: [
          {
            key: 'tenure',
            label: 'Mecze na trenera',
            description: 'Średnia liczba meczów trenera — kto dłużej utrzymywał posadę (mecz prowadzony wspólnie liczy się każdemu)',
            ...both((group, name) => valueOf(group.coaches > 0 ? group.coachMatches / group.coaches : null, 1, `${name}: ${matchesPhrase(group.coachMatches)} / ${coachesPhrase(group.coaches)}`)),
          },
          {
            key: 'age',
            label: 'Wiek w 1. meczu (lata)',
            description: 'Średni wiek trenera w jego pierwszym meczu na liście',
            ...both((group, name) => valueOf(group.aged > 0 ? group.ageDays / group.aged / 365.25 : null, 1, `${name}: średnia z ${coachesPhrase(group.aged)} z datą urodzenia`)),
          },
        ],
      },
      {
        key: 'results',
        label: 'Wyniki — na mecz',
        rows: [
          {
            key: 'points',
            label: 'Punkty',
            description: 'Punkty na mecz: 3 za zwycięstwo, 1 za remis (karne = remis); każdy mecz raz',
            ...both((group, name) => valueOf(group.stats.pointsPerMatch, 2, `${name}: ${formatNumber(group.stats.wins * 3 + group.stats.draws)} pkt ${inMatches(group.stats.matches)} (${group.stats.wins}-${group.stats.draws}-${group.stats.losses})`)),
          },
          {
            key: 'goals',
            label: 'Gole w meczu (obie drużyny)',
            description: 'Gole obu drużyn na mecz (z wyników)',
            ...both((group, name) => valueOf(perGroupMatch(group, group.stats.scored + group.stats.conceded), 2, `${name}: ${goalsPhrase(group.stats.scored + group.stats.conceded)} ${inMatches(group.stats.matches)}`)),
          },
          {
            key: 'scored',
            label: 'Gole strzelone',
            description: 'Gole zdobyte przez Polskę na mecz',
            ...both((group, name) => valueOf(perGroupMatch(group, group.stats.scored), 2, `${name}: ${goalsPhrase(group.stats.scored)} ${inMatches(group.stats.matches)}`)),
          },
          {
            key: 'conceded',
            label: 'Gole stracone',
            description: 'Gole stracone przez Polskę na mecz',
            ...both((group, name) => valueOf(perGroupMatch(group, group.stats.conceded), 2, `${name}: ${goalsPhrase(group.stats.conceded)} ${inMatches(group.stats.matches)}`)),
          },
        ],
      },
      {
        key: 'squad',
        label: 'Skład — na mecz',
        rows: [
          {
            key: 'debutants',
            label: 'Debiutanci',
            description: 'Debiutanci na mecz — zawodnicy, którzy zagrali w kadrze pierwszy raz (debiut = pierwszy występ, bez filtrów)',
            ...both((group, name) => valueOf(perGroupMatch(group, group.debutants), 2, `${name}: ${count(group.debutants, 'debiutant', 'debiutantów', 'debiutantów')} ${inMatches(group.stats.matches)}`, true)),
          },
          {
            key: 'changes',
            label: 'Rotacja składu',
            description: 'Średnio ilu zawodników z wyjściowej jedenastki nie zaczynało poprzedniego meczu tego samego trenera (w tej samej kadencji; oba mecze z pełną jedenastką; mecz po meczu)',
            ...both((group, name) => valueOf(group.pairs > 0 ? group.changes / group.pairs : null, 2, `${name}: ${count(group.changes, 'nowy', 'nowi', 'nowych')} w 1. składzie w ${count(group.pairs, 'parze', 'parach', 'parach')} kolejnych meczów`, true)),
          },
        ],
      },
    ]
    const side = (group: Group, label: string, description: string) => ({
      label,
      note: `${coachesPhrase(group.coaches)} · ${matchesPhrase(group.stats.matches)}`,
      tooltip: description,
    })
    return (
      <CoachesVersusChart
        polish={side(polish, 'Polacy', 'Trenerzy, których kraje reprezentowane obejmują Polskę (z listy; mecze — każdy raz)')}
        foreign={side(foreign, 'Zagraniczni', 'Trenerzy z innym krajem reprezentowanym niż Polska (z listy; mecze — każdy raz)')}
        groups={groups}
      />
    )
  }

  function renderStats() {
    if (needsPlayers && !players) {
      return <KvPanelMessage>{playersError ? 'Nie udało się wczytać zawodników. Odśwież stronę.' : 'Wczytywanie zawodników…'}</KvPanelMessage>
    }
    if (needsRivals && !rivalPlayers) {
      return <KvPanelMessage>{rivalPlayersError ? 'Nie udało się wczytać zawodników rywali. Odśwież stronę.' : 'Wczytywanie zawodników rywali…'}</KvPanelMessage>
    }
    if (entries.length === 0) {
      const empty = activeTab !== 'decide'
        ? noEntriesMessage
        : view === 'extratime' ? 'Brak dogrywek i serii rzutów karnych w zakresie filtrów.' : view === 'against' ? 'Brak karnych rywala w zakresie filtrów.' : 'Brak karnych Polski w zakresie filtrów.'
      return <KvPanelMessage>{empty}</KvPanelMessage>
    }
    // Rotacja składu: na końcu opisu kolumny — tryb („Teraz: mecz po meczu / rotacja w edycji”).
    const groups = groupsOf(activeTab, view, ui.mode).map((group) => (activeTab !== 'squad' || view !== 'all' ? group : {
      ...group,
      columns: group.columns.map((column) => (column.key === 'changesPm' ? { ...column, title: `${column.title} ${rotationEdition ? 'Teraz: rotacja w edycji.' : 'Teraz: mecz po meczu.'}` } : column)),
    }))
    const columns = groups.flatMap((group) => group.columns)
    // Lp | Nr | Trener (okres) | grupy kolumn. Telefon: Nr | Trener | Mecze | kolumna zmienna („Według”).
    const desktop = `2.25rem 2.75rem minmax(13rem,1fr) ${groups.map((group) => groupWidth(group.columns)).join(' ')}`
    const mobileKeys: SortKey[] = ['matches', generalVariable]
    const columnOf = (key: SortKey) => columns.find((column) => column.key === key) ?? COL.matches
    const gridStyle = kvGridStyle(desktop, `2rem minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_WIDE_COL} + 1px)`)
    const minRem = Math.ceil(2.25 + 2.75 + 13 + columns.reduce((sum, column) => sum + rem(column.width), 0) + 0.75 * (groups.length + 2) + 2)
    const header = (
      <>
        <span className="max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'number', label: 'Nr', title: NUMBER_TITLE[ui.mode], filters: 'ignored' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        {view === 'byteam' ? <KvHeadCount count={teamGroups.length} words={['reprezentacja', 'reprezentacje', 'reprezentacji']} /> : <KvHeadCount count={entries.length} words={COACH_WORDS} />}
        {groups.map((group) => (
          <KvHeadGroup key={group.label || 'g'} label={group.label} columns={group.columns} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ))}
        <KvHeadGroup
          columns={mobileKeys.map((key, index) => {
            const column = columnOf(key)
            return { key, label: column.short ?? column.label, title: column.title, filters: 'applied' as const, width: index === 0 ? MOBILE_COL : MOBILE_WIDE_COL }
          })}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
    // Komórki liczb: grupy (komputer) i para kolumn telefonu.
    const valueCells = (cell: (key: SortKey) => ReactNode) => (
      <>
        {groups.map((group) => (
          <div key={group.label || 'g'} className="flex max-md:hidden">
            {group.columns.map((column, index) => (
              <Fragment key={column.key}>
                {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
                <span
                  className={`shrink-0 text-center text-[17px] tabular-nums ${column.key === sortKey ? 'font-bold' : 'font-semibold'} ${column.tone ? KV_TONE_CLASS[column.tone] : column.key === sortKey ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}`}
                  style={{ width: column.width }}
                >
                  {cell(column.key)}
                </span>
              </Fragment>
            ))}
          </div>
        ))}
        <div className="flex md:hidden">
          {mobileKeys.map((key, index) => {
            const column = columnOf(key)
            return (
              <Fragment key={key}>
                {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
                <span
                  className={`text-center text-[16px] tabular-nums ${key === sortKey ? 'font-bold' : 'font-semibold'} ${column.tone ? KV_TONE_CLASS[column.tone] : key === sortKey ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}`}
                  style={{ width: index === 0 ? MOBILE_COL : MOBILE_WIDE_COL }}
                >
                  {cell(key)}
                </span>
              </Fragment>
            )
          })}
        </div>
      </>
    )
    const hiddenSummary = (entry: CoachEntry): Array<[string, ReactNode]> => {
      const hidden = columns.filter((column) => !mobileKeys.includes(column.key)).map((column): [string, ReactNode] => [column.short ?? column.label, cellOf(entry, column.key)])
      // Okres — na komputerze w nawiasie przy nazwisku, na telefonie na początku pierwszej linijki rozwinięcia.
      // Rywale: trener, który prowadził też Polskę — lata kadencji (na telefonie mała flaga nie ma dymka).
      const period = periodOf(entry)
      const polandCoach = isPoland ? null : bothSides.get(entry.coach.id)?.poland
      const lead: Array<[string, ReactNode]> = [
        ...(period ? [['Okres', period.text] as [string, ReactNode]] : []),
        ...(polandCoach ? [['Trener Polski', polandCoach.text] as [string, ReactNode]] : []),
      ]
      return [...lead, ...hidden]
    }
    // Debiuty: sortowanie po Golach — na górze mecze z golami debiutantów, po Debiutantach / Na mecz — z największą liczbą.
    const debutValue: ((group: DebutMatch) => number) | null = sortKey === 'debutGoals'
      ? (group) => group.debuts.reduce((sum, debut) => sum + debut.goals, 0)
      : sortKey === 'debutants' || sortKey === 'debutsPerMatch' ? (group) => group.debuts.length : null
    // Zmiennicy: sortowanie po Golach / % goli / Asystach / Pkt — na górze mecze z największą wartością.
    const benchValue: ((group: BenchMatch) => number) | null = sortKey === 'benchGoals' || sortKey === 'benchShare'
      ? (group) => group.goals
      : sortKey === 'benchAssists' ? (group) => group.assists : sortKey === 'benchPoints' ? (group) => group.result?.points ?? 0 : null
    const expansion = (entry: CoachEntry) => view === 'scorers' ? (
      // Strzelcy trenera (jak ranking): miejsce, zawodnik, gole, część goli drużyny za trenera; wiersz — strona zawodnika.
      <KvExpansion
        items={entry.extra.scorers}
        itemKey={(scorer) => scorer.player.id}
        renderItem={(scorer) => (
          <SmartPrefetchLink
            href={`${basePath}/${scorer.player.id}`}
            className="kv-row grid grid-cols-[2.5rem_minmax(0,1fr)_auto_4rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[2rem_minmax(0,1fr)_auto_3.25rem] max-md:gap-2 max-md:px-2"
          >
            <span className="text-right font-semibold tabular-nums text-[var(--kv-text-subtle)]">{scorer.place}.</span>
            <span className="truncate font-semibold text-[var(--kv-text)]">
              <span className="md:hidden">{shortDisplayName(scorer.player)}</span>
              <span className="max-md:hidden">{displayName(scorer.player)}</span>
            </span>
            <span
              className="inline-flex items-center gap-0.5 font-semibold tabular-nums"
              data-tooltip={`Gole: ${scorer.goals} (o stawkę: ${scorer.competitive}, towarzyskie: ${scorer.goals - scorer.competitive})`}
            >
              <GoalIcon className="h-4 w-4" />
              {scorer.goals}
            </span>
            <span
              className="text-right tabular-nums text-[var(--kv-text-muted)]"
              data-tooltip={`Część goli drużyny za trenera: ${scorer.goals} z ${entry.stats.scored}`}
            >
              {entry.stats.scored > 0 ? `${Math.round((scorer.goals / entry.stats.scored) * 100)}%` : '–'}
            </span>
          </SmartPrefetchLink>
        )}
        emptyText="Brak goli z wpisanym strzelcem w meczach tego trenera (w zakresie filtrów)."
        summary={summaryLine(hiddenSummary(entry))}
        footer={<KvExpansionLink href={`${basePath}/${entry.coach.id}`}>Strona trenera</KvExpansionLink>}
      />
    ) : view === 'favorites' ? (
      // Zawodnicy trenera od najczęściej grającego: miejsce, zawodnik, występy, część meczów trenera; wiersz — strona
      // zawodnika.
      <KvExpansion
        items={entry.extra.appearances}
        itemKey={(total) => total.player.id}
        renderItem={(total) => (
          <SmartPrefetchLink
            href={`${basePath}/${total.player.id}`}
            className="kv-row grid grid-cols-[2.5rem_minmax(0,1fr)_auto_4rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[2rem_minmax(0,1fr)_auto_3.25rem] max-md:gap-2 max-md:px-2"
          >
            <span className="text-right font-semibold tabular-nums text-[var(--kv-text-subtle)]">{total.place}.</span>
            <span className="truncate font-semibold text-[var(--kv-text)]">
              <span className="md:hidden">{shortDisplayName(total.player)}</span>
              <span className="max-md:hidden">{displayName(total.player)}</span>
            </span>
            <span
              className="inline-flex items-center gap-1 font-semibold tabular-nums"
              data-tooltip={`Występy: ${total.apps} (w 1. składzie: ${total.starts}, z ławki: ${total.apps - total.starts})`}
            >
              <ShirtIcon className="h-4 w-4 text-[var(--kv-text-muted)]" />
              {total.apps}
            </span>
            <span
              className="text-right tabular-nums text-[var(--kv-text-muted)]"
              data-tooltip={`Część meczów trenera: ${total.apps} z ${entry.extra.lineupMatches}${entry.extra.lineupMatches < entry.stats.matches ? ` z wpisanym składem (wszystkich: ${entry.stats.matches})` : ''}`}
            >
              {entry.extra.lineupMatches > 0 ? `${Math.round((total.apps / entry.extra.lineupMatches) * 100)}%` : '–'}
            </span>
          </SmartPrefetchLink>
        )}
        emptyText="Brak wpisanych składów w meczach tego trenera (w zakresie filtrów)."
        summary={summaryLine(hiddenSummary(entry))}
        top={elevenShortcuts(entry.coach)}
        footer={<KvExpansionLink href={`${basePath}/${entry.coach.id}`}>Strona trenera</KvExpansionLink>}
      />
    ) : view === 'captains' ? (
      // Kapitanowie trenera (jak ranking): miejsce, zawodnik, mecze z opaską, część meczów z wpisanym kapitanem; wiersz —
      // strona zawodnika.
      <KvExpansion
        items={entry.extra.captainList}
        itemKey={(total) => total.player.id}
        renderItem={(total) => (
          <SmartPrefetchLink
            href={`${basePath}/${total.player.id}`}
            className="kv-row grid grid-cols-[2.5rem_minmax(0,1fr)_auto_4rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[2rem_minmax(0,1fr)_auto_3.25rem] max-md:gap-2 max-md:px-2"
          >
            <span className="text-right font-semibold tabular-nums text-[var(--kv-text-subtle)]">{total.place}.</span>
            <span className="truncate font-semibold text-[var(--kv-text)]">
              <span className="md:hidden">{shortDisplayName(total.player)}</span>
              <span className="max-md:hidden">{displayName(total.player)}</span>
            </span>
            <span className="inline-flex items-center gap-1 font-semibold tabular-nums" data-tooltip={`Kapitan w ${total.matches} ${pluralPl(total.matches, 'meczu', 'meczach', 'meczach')} trenera`}>
              <span className="font-black text-[var(--kv-text-muted)]">C</span>
              {total.matches}
            </span>
            <span
              className="text-right tabular-nums text-[var(--kv-text-muted)]"
              data-tooltip={`Część meczów trenera z wpisanym kapitanem: ${total.matches} z ${entry.extra.captainMatches}`}
            >
              {entry.extra.captainMatches > 0 ? `${Math.round((total.matches / entry.extra.captainMatches) * 100)}%` : '–'}
            </span>
          </SmartPrefetchLink>
        )}
        emptyText="Brak wpisanych kapitanów w meczach tego trenera (w zakresie filtrów)."
        summary={summaryLine(hiddenSummary(entry))}
        footer={<KvExpansionLink href={`${basePath}/${entry.coach.id}`}>Strona trenera</KvExpansionLink>}
      />
    ) : view === 'debuts' ? (
      // Debiuty trenera — jeden wiersz na mecz (od najnowszego): mecz, liczba debiutantów i ich gole, pod spodem nazwiska
      // (odnośniki do stron zawodników). Sortowanie po Debiutantach / Na mecz / Golach — na górze mecze z największą wartością.
      <KvExpansion
        key={sortKey}
        items={kvOrderExpansion(debutMatches(entry), debutValue)}
        itemKey={(group) => group.row.match.id}
        renderItem={(group) => {
          const goals = group.debuts.reduce((sum, debut) => sum + debut.goals, 0)
          return (
            <>
              <KvMatchLine
                match={group.row.match}
                score={<MatchScore row={group.row} />}
                cell={
                  <>
                    <span className="whitespace-nowrap text-[var(--kv-text-muted)]">
                      <span className="font-semibold text-[var(--kv-text)]">{group.debuts.length}</span>
                      <span className="md:hidden"> deb.</span>
                      <span className="max-md:hidden"> {pluralPl(group.debuts.length, 'debiutant', 'debiutantów', 'debiutantów')}</span>
                    </span>
                    {goals > 0 ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5" data-tooltip={`Gole debiutantów w tym meczu: ${goals}`}>
                        <GoalIcon className="h-4 w-4" />
                        {goals}
                      </span>
                    ) : null}
                  </>
                }
              />
              <div className="flex flex-wrap gap-x-4 gap-y-1 pb-2.5 pl-[8.75rem] pr-4 text-[13px] max-md:pl-[6.25rem] max-md:pr-2">
                {group.debuts.map((debut) => (
                  <SmartPrefetchLink
                    key={debut.player.id}
                    href={`${basePath}/${debut.player.id}`}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--kv-text-muted)] hover:text-[var(--kv-text)] hover:underline"
                  >
                    <span className="md:hidden">{shortDisplayName(debut.player)}</span>
                    <span className="max-md:hidden">{displayName(debut.player)}</span>
                    {debut.goals > 0 ? (
                      <span className="inline-flex items-center gap-0.5 text-[var(--kv-text)]" data-tooltip={`Gole w debiucie: ${debut.goals}`}>
                        <GoalIcon className="h-3.5 w-3.5" />
                        {debut.goals}
                      </span>
                    ) : null}
                  </SmartPrefetchLink>
                ))}
              </div>
            </>
          )
        }}
        emptyText="Żaden zawodnik nie zadebiutował w meczach tego trenera (w zakresie filtrów)."
        summary={summaryLine(hiddenSummary(entry))}
        footer={<KvExpansionLink href={`${basePath}/${entry.coach.id}`}>Strona trenera</KvExpansionLink>}
      />
    ) : view === 'subs' ? (
      // Zmiennicy trenera — jeden wiersz na mecz z golem albo asystą zmiennika (od najnowszego): mecz, gole i asysty
      // zmienników, punkty z ich goli; pod spodem zmiennicy z golami i asystami (odnośniki do stron zawodników).
      <KvExpansion
        key={sortKey}
        items={kvOrderExpansion(entry.extra.benchMatches, benchValue)}
        itemKey={(group) => group.row.match.id}
        renderItem={(group) => (
          <>
            <KvMatchLine match={group.row.match} score={<MatchScore row={group.row} />} cell={<BenchMatchCell group={group} />} />
            <div className="flex flex-wrap gap-x-4 gap-y-1 pb-2.5 pl-[8.75rem] pr-4 text-[13px] max-md:pl-[6.25rem] max-md:pr-2">
              {[...group.players]
                .sort((a, b) => b.goals - a.goals || b.assists - a.assists || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player)))
                .map((item) => (
                  <SmartPrefetchLink
                    key={item.player.id}
                    href={`${basePath}/${item.player.id}`}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--kv-text-muted)] hover:text-[var(--kv-text)] hover:underline"
                  >
                    <span className="md:hidden">{shortDisplayName(item.player)}</span>
                    <span className="max-md:hidden">{displayName(item.player)}</span>
                    {item.goals > 0 ? (
                      <span className="inline-flex items-center gap-0.5 text-[var(--kv-text)]" data-tooltip={`Gole z ławki: ${item.goals}`}>
                        <GoalIcon className="h-3.5 w-3.5" />
                        {item.goals}
                      </span>
                    ) : null}
                    {item.assists > 0 ? (
                      <span className="inline-flex items-center gap-0.5 text-[var(--kv-text)]" data-tooltip={`Asysty z ławki: ${item.assists}`}>
                        <AssistIcon className="h-3.5 w-3.5" />
                        {item.assists}
                      </span>
                    ) : null}
                  </SmartPrefetchLink>
                ))}
            </div>
          </>
        )}
        emptyText="Żaden zmiennik nie strzelił gola ani nie asystował w meczach tego trenera (w zakresie filtrów)."
        summary={summaryLine(hiddenSummary(entry))}
        footer={<KvExpansionLink href={`${basePath}/${entry.coach.id}`}>Strona trenera</KvExpansionLink>}
      />
    ) : alsoPlayerView ? (
      renderAlsoPlayerExpansion(entry, hiddenSummary(entry))
    ) : (
      renderExpansion(entry.coach, expansionRows(entry), hiddenSummary(entry))
    )
    const coachRow = (entry: CoachEntry, index: number, nested = false) => {
      const open = expandedKey === entry.key
      return (
        <Fragment key={entry.key}>
          <div {...expandableRowProps(entry.key)} data-coach-row={entry.key} className={`${ROW_CLASS} ${nested ? 'md:pl-8' : ''}`} style={gridStyle} {...kvDecadeAttr(decadesOn, coachDecades.get(entry.coach.id))}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden">{nested ? '' : index + 1}</span>
            {renderNumber(entry)}
            {renderCoachCell(entry, open, undefined, false, true)}
            {valueCells((key) => cellOf(entry, key))}
          </div>
          {open ? expansion(entry) : null}
        </Fragment>
      )
    }
    const options = sortSpecOf(ui.mode, activeTab, view).keys.map((key) => ({ key, label: columns.find((column) => column.key === key)?.pokaz ?? POKAZ_LABELS[key], order: orderLabelsOf(key) }))

    if (view === 'byteam') {
      const rows = teamGroups.map((group, index) => {
        const isOpen = openGroups.has(group.key)
        return (
          <Fragment key={group.key}>
            <div
              role="button"
              tabIndex={0}
              aria-expanded={isOpen}
              onClick={() => toggleGroup(group.key)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  toggleGroup(group.key)
                }
              }}
              className={`${ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
              style={gridStyle}
            >
              <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden">{index + 1}</span>
              {/* Kolumna Nr: reprezentacja nie ma numeru — na telefonie (bez kolumny Lp) jej miejsce na liście. */}
              <span className="text-center text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] md:invisible">{index + 1}</span>
              <span className="flex min-w-0 items-center gap-2">
                <CountryFlag fifaCode={group.fifa} countryName={group.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
                <span className="truncate text-[16px] font-bold">{group.name}</span>
                {/* Lata meczów z Polską — jak okres przy nazwisku trenera (dawniej osobna komórka przesuwała kolumny). */}
                <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={datesLabel(group.first, group.last)}>
                  ({formatYearRange(group.first.match.year, group.last.match.year)})
                </span>
                <span className="shrink-0 text-[13px] text-[var(--kv-text-muted)]" data-tooltip-info="Trenerzy tej reprezentacji przeciw Polsce">
                  · {group.entries.length}<span className="max-md:hidden"> {pluralPl(group.entries.length, ...COACH_WORDS)}</span>
                </span>
                <KvExpandChevron open={isOpen} />
              </span>
              {valueCells((key) => statCell(group.stats, key))}
            </div>
            {isOpen ? group.entries.map((entry, entryIndex) => coachRow(entry, entryIndex, true)) : null}
          </Fragment>
        )
      })
      return (
        <>
          {mobileSort(options)}
          {renderTable(gridStyle, minRem, header, rows, 0)}
        </>
      )
    }

    const visible = entries.slice(0, visibleCount)
    return (
      <>
        {mobileSort(options)}
        {renderTable(gridStyle, minRem, header, visible.map((entry, index) => coachRow(entry, index)), entries.length - visible.length)}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Render: Wiek (wg filtrów)
  // -------------------------------------------------------------------------

  function renderAge() {
    if (entries.length === 0) return <KvPanelMessage>Brak trenerów pasujących do filtrów.</KvPanelMessage>
    // Wiek w pierwszym meczu przy ▲ (najmłodsi), w ostatnim przy ▼ i przy sortowaniu po innych kolumnach.
    const which: 'first' | 'last' = sortKey === 'age' && sortDir === 'asc' ? 'first' : 'last'
    const ageColumn: KvHeadColumn = {
      key: 'age',
      label: which === 'first' ? 'w 1. meczu' : 'w ost. meczu',
      title: 'Wiek trenera w meczu obok. ▲ od najmłodszego — wiek w pierwszym meczu; ▼ od najstarszego — wiek w ostatnim meczu',
      // Rywale: węższe Wiek i Rozpiętość (7 rem wystarcza na „56 l. 170 dni”) — miejsce na Nr bez ucinania nazwisk.
      width: isPoland ? '8rem' : '7rem',
      filters: 'applied',
    }
    // Telefon: Nr | Trener | Wiek | kolumna zmienna — rok meczu z wiekiem albo statystyka z „Według”.
    const variable: 'year' | SortKey = sortKey === 'birth' || sortKey === 'matches' || sortKey === 'span' ? sortKey : 'year'
    const variableHead: KvHeadColumn = variable === 'year'
      ? { key: 'year', label: 'Rok', title: 'Rok meczu, w którym trener miał wiek z kolumny obok', sortable: false, width: MOBILE_COL }
      : { key: variable, label: variable === 'birth' ? 'Ur.' : variable === 'matches' ? 'Mecze' : 'Rozp.', title: POKAZ_LABELS[variable], width: MOBILE_COL, filters: variable === 'birth' ? 'ignored' : 'applied' }
    const desktop = isPoland
      ? '2.25rem 2.75rem minmax(13rem,1fr) 7rem 8rem 12rem'
      : '2.25rem 2.75rem minmax(20rem,1fr) 7rem 12rem 11.75rem'
    const gridStyle = kvGridStyle(desktop, `2rem minmax(0,1fr) calc(5rem + ${MOBILE_COL} + 1px)`)
    const minRem = isPoland ? 52 : 62
    const visible = entries.slice(0, visibleCount)
    const header = (
      <>
        <span className="max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'number', label: 'Nr', title: NUMBER_TITLE[ui.mode], filters: 'ignored' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        <KvHeadCount count={entries.length} words={COACH_WORDS} />
        {isPoland ? (
          <KvHeadGroup columns={[{ key: 'birth', label: 'Urodzony', title: 'Data urodzenia', filters: 'ignored' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ) : null}
        <KvHeadGroup label="Wiek" columns={[ageColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <span className="self-end pb-0.5 text-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip-info="Mecz, w którym trener miał wiek z kolumny obok">Mecz</span>
        {isPoland ? null : (
          <KvHeadGroup
            label="Przeciw Polsce"
            columns={[
              { key: 'matches', label: 'Mecze', title: 'Mecze przeciw Polsce', width: '4rem', filters: 'applied' },
              { key: 'span', label: 'Rozpiętość', title: 'Czas od pierwszego do ostatniego meczu przeciw Polsce (przy jednym meczu: brak)', width: '7rem', filters: 'applied' },
            ]}
            activeKey={sortKey}
            dir={sortDir}
            onSort={headSort}
            className="max-md:hidden"
          />
        )}
        <KvHeadGroup
          columns={[{ ...ageColumn, label: 'Wiek', width: '5rem' }, variableHead]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
    const rows = visible.map((entry, index) => {
      const open = expandedKey === entry.key
      const age = which === 'first' ? entry.ageFirst : entry.ageLast
      const ageRow = which === 'first' ? entry.first : entry.last
      const ageText = age ? formatAge(age) : '–'
      const variableText = variable === 'year'
        ? String(ageRow.match.year)
        : variable === 'birth'
          ? entry.coach.birth_date?.slice(0, 4) ?? '–'
          : variable === 'matches'
            ? formatNumber(entry.stats.matches)
            : entry.span ? (entry.span.years > 0 ? `${entry.span.years} l.` : `${entry.span.days} d.`) : '–'
      const summary: Array<[string, ReactNode]> = [
        ...(entry.coach.birth_date ? [['Urodzony', formatDate(entry.coach.birth_date)] as [string, ReactNode]] : []),
        ['Mecz', `${formatDate(ageRow.match.date)} ${ageRow.match.homeFifa ?? ageRow.match.homeTeamName} – ${ageRow.match.awayFifa ?? ageRow.match.awayTeamName} ${ageRow.match.finalScore ?? ''}`],
        ...(isPoland ? [] : [['Mecze', formatNumber(entry.stats.matches)] as [string, ReactNode], ['Rozpiętość', entry.span ? formatSpan(entry.span) : '–'] as [string, ReactNode]]),
        ...(!isPoland && bothSides.get(entry.coach.id)?.poland ? [['Trener Polski', bothSides.get(entry.coach.id)?.poland?.text] as [string, ReactNode]] : []),
      ]
      const birthChip = !isPoland && entry.coach.birth_date ? (
        <span className="kv-chip inline-flex shrink-0 items-center rounded-md px-1.5 py-px text-[11px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:hidden">
          {formatDate(entry.coach.birth_date)}
        </span>
      ) : null
      return (
        <Fragment key={entry.key}>
          <div {...expandableRowProps(entry.key)} className={ROW_CLASS} style={gridStyle} {...kvDecadeAttr(decadesOn, coachDecades.get(entry.coach.id))}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden">{index + 1}</span>
            {renderNumber(entry)}
            {renderCoachCell(entry, open, birthChip, true)}
            {isPoland ? (
              <span className="flex justify-center max-md:hidden">
                {entry.coach.birth_date ? (
                  <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(entry.coach.birth_date)}</span>
                ) : (
                  <span className="text-[var(--kv-text-subtle)]">–</span>
                )}
              </span>
            ) : null}
            <span className={`whitespace-nowrap text-center text-[15px] tabular-nums max-md:hidden ${sortKey === 'age' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`} data-tooltip={age ? undefined : 'Brak daty urodzenia'}>
              {ageText}
            </span>
            <span className="flex items-center justify-end gap-2 max-md:hidden" data-tooltip={matchLabel(ageRow)}>
              <span className="text-[13px] font-semibold tabular-nums text-[var(--kv-text-muted)]">{ageRow.match.year}</span>
              <MatchScore row={ageRow} />
            </span>
            {isPoland ? null : (
              <span className="flex max-md:hidden">
                <span className={`w-16 text-center text-[17px] tabular-nums ${sortKey === 'matches' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}>{entry.stats.matches}</span>
                <KvDivider className="h-5 self-center" />
                <span className={`w-28 whitespace-nowrap text-center text-[15px] tabular-nums ${sortKey === 'span' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`} data-tooltip={entry.span ? undefined : 'Jeden mecz przeciw Polsce'}>
                  {entry.span ? formatSpan(entry.span) : '–'}
                </span>
              </span>
            )}
            <span className="flex md:hidden">
              <span className={`w-20 whitespace-nowrap text-center text-[14px] tabular-nums ${sortKey === 'age' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}>{ageText}</span>
              <KvDivider className="h-5 self-center" />
              <span className={`text-center text-[15px] tabular-nums ${variable !== 'year' && sortKey === variable ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`} style={{ width: MOBILE_COL }}>{variableText}</span>
            </span>
          </div>
          {open ? renderExpansion(entry.coach, entry.filteredRows, summary) : null}
        </Fragment>
      )
    })
    const options: KvMobileSortOption<SortKey>[] = sortSpecOf(ui.mode, 'age', 'all').keys.map((key) => ({ key, label: POKAZ_LABELS[key], order: orderLabelsOf(key) }))
    return (
      <>
        {mobileSort(options)}
        {renderTable(gridStyle, minRem, header, rows, entries.length - visible.length)}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Render: zakładka Kadencje (tylko Polska)
  // -------------------------------------------------------------------------

  // Nr w zakładce Kadencje: numer trenera (jak Ogólne — także przy zastępstwie); wiersz zastępstwa — numer i „Z” (za kogo —
  // w dymku).
  function renderTenureNumber(entry: TenureEntry) {
    const number = numbers.get(entry.coach.id)
    const numberNode = number !== undefined
      ? <span className="text-[15px] font-bold tabular-nums text-[var(--kv-text)]" data-tooltip-info={NUMBER_TITLE.poland}>{number}</span>
      : null
    if (!entry.substitute) return <span className="text-center">{numberNode}</span>
    return (
      <span className="flex items-baseline justify-center gap-1">
        {numberNode}
        <span className="text-[13px] font-black text-sky-400" data-tooltip={`W zastępstwie${entry.substituteFor ? ` za: ${entry.substituteFor.name}` : ''} — mecze liczą się temu trenerowi, ale nie są kadencją i nie przerywają kadencji zastępowanego`}>
          Z
        </span>
      </span>
    )
  }

  // Okres kadencji przy nazwisku (komputer; telefon — w rozwinięciu), dymek — daty.
  function tenurePeriod(entry: TenureEntry): CoachPeriod {
    return {
      text: formatYearRange(entry.fromYear, entry.toYear),
      title: `${entry.substitute ? 'Zastępstwo' : 'Kadencja'}:\n${datesLabel(entry.first, entry.last)}`,
    }
  }

  function renderChronology() {
    if (tenureEntries.length === 0) return <KvPanelMessage>Brak kadencji pasujących do wyszukiwania.</KvPanelMessage>
    // Lp | Nr | Trener (okres) | Długość | Bilans | Debiut; telefon: Nr | Trener | Mecze | Długość.
    // Nr sortuje chronologicznie (od początku kadencji) — w jednym roku bywało kilku trenerów.
    const desktop = `2.25rem 2.75rem minmax(13rem,1fr) 7.5rem ${groupWidth(TENURE_COLUMNS)} 14.5rem`
    const gridStyle = kvGridStyle(desktop, `2rem minmax(0,1fr) calc(${MOBILE_COL} + 5.75rem + 1px)`)
    const visible = tenureEntries.slice(0, visibleCount)
    const nested = sortKey === 'start'
    const substitutes = tenureEntries.filter((entry) => entry.substitute).length
    const own = tenureEntries.length - substitutes
    const numberColumn: KvHeadColumn = { key: 'start', label: 'Nr', title: 'Numer trenera (kolejność pierwszej kadencji); wiersze chronologicznie — od początku kadencji', filters: 'ignored' }
    const daysColumn: KvHeadColumn = { key: 'days', label: 'Długość', title: 'Długość kadencji: od pierwszego do ostatniego meczu, w latach i dniach (oba dni włącznie)', filters: 'ignored' }
    const header = (
      <>
        <span className="max-md:hidden" />
        <KvHeadGroup columns={[numberColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        <KvHeadCount count={own} words={['kadencja', 'kadencje', 'kadencji']}>
          <span className="max-md:hidden">{substitutes > 0 ? ` + ${formatNumber(substitutes)} ${pluralPl(substitutes, 'zastępstwo', 'zastępstwa', 'zastępstw')}` : ''}</span>
        </KvHeadCount>
        <KvHeadGroup columns={[daysColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup label="Bilans" columns={TENURE_COLUMNS} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <span className="self-end pb-0.5 text-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip-info="Pierwszy mecz kadencji">Debiut</span>
        <KvHeadGroup
          columns={[{ ...TENURE_COLUMNS[0], width: MOBILE_COL }, { ...daysColumn, width: '5.75rem' }]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
    const rows = visible.map((entry, index) => {
      const key = `t:${entry.key}`
      const open = expandedKey === key
      const { stats } = entry
      const isNested = nested && entry.parentKey !== null
      const period = tenurePeriod(entry)
      // Telefon: okres na początku linijki w rozwinięciu (jak na innych zakładkach); Mecze i Długość — w kolumnach.
      const summary: Array<[string, ReactNode]> = [
        ['Okres', period.text],
        ['Z', <span key="w" className="text-[var(--kv-win)]">{stats.wins}</span>],
        ['R', stats.draws],
        ['P', <span key="l" className="text-[var(--kv-loss)]">{stats.losses}</span>],
        ['Debiut', formatDate(entry.first.match.date)],
      ]
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} data-tenure-row={entry.key} className={`${ROW_CLASS} ${entry.substitute ? 'opacity-80' : ''}`} style={gridStyle} {...kvDecadeAttr(decadesOn, coachDecades.get(entry.coach.id))}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden">{index + 1}</span>
            {renderTenureNumber(entry)}
            <span className={`flex min-w-0 items-center gap-1.5 ${isNested ? 'pl-1' : ''}`}>
              {isNested ? <span aria-hidden className="text-[var(--kv-text-subtle)]">↳</span> : null}
              <CoachName coach={entry.coach} short={shortName(entry.coach)} basePath={basePath} flags={representedFlags(entry.coach)} open={open} period={period} note={bothSides.get(entry.coach.id)?.against ?? null} badge={<AlsoPlayerBadge coach={entry.coach} mode="poland" />}>
                <CoachBadges rows={entry.rows} substitutedFor={entry.substituteFor ? [entry.substituteFor.name] : []} substituteTenure={entry.substitute} numberShowsSubstitute />
              </CoachName>
            </span>
            <span
              className={`whitespace-nowrap text-right text-[15px] tabular-nums max-md:hidden ${sortKey === 'days' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}
              data-tooltip={`${datesLabel(entry.first, entry.last)} (${formatNumber(entry.days)} ${entry.days === 1 ? 'dzień' : 'dni'})`}
            >
              {tenureLength(entry.first, entry.last)}
            </span>
            <span className="flex max-md:hidden">
              {TENURE_COLUMNS.map((column, columnIndex) => (
                <Fragment key={column.key}>
                  {columnIndex > 0 ? <KvDivider className="h-5 self-center" /> : null}
                  <span
                    className={`shrink-0 text-center text-[16px] tabular-nums ${column.key === 'matches' && sortKey === 'matches' ? 'font-bold' : 'font-semibold'} ${column.tone ? KV_TONE_CLASS[column.tone] : 'text-[var(--kv-text-muted)]'}`}
                    style={{ width: column.width }}
                  >
                    {statCell(stats, column.key)}
                  </span>
                </Fragment>
              ))}
            </span>
            <span className="flex items-center justify-between gap-2 max-md:hidden">
              <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(entry.first.match.date)}</span>
              <MatchScore row={entry.first} />
            </span>
            <span className="flex md:hidden">
              <span className={`shrink-0 text-center text-[15px] tabular-nums ${sortKey === 'matches' ? 'font-bold' : 'font-semibold'}`} style={{ width: MOBILE_COL }}>{stats.matches}</span>
              <KvDivider className="h-5 self-center" />
              <span className={`w-[5.75rem] whitespace-nowrap text-center text-[13px] tabular-nums ${sortKey === 'days' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}>
                {tenureLength(entry.first, entry.last)}
              </span>
            </span>
          </div>
          {open ? renderExpansion(entry.coach, entry.rows, summary) : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort(CHRONOLOGY_SORT.keys.map((key) => ({ key, label: POKAZ_LABELS[key], order: ORDER_LABELS[key] })))}
        {renderTable(gridStyle, 54, header, rows, tenureEntries.length - visible.length)}
      </>
    )
  }

  // Kadencje → Pierwszy mecz: trener i jego pierwszy mecz na ławce Polski (także w zastępstwie); bramki tego meczu
  // i cały bilans w kadrze (bez filtrów). Nr — numer trenera, „Z” — debiut w zastępstwie.
  function firstMatchCompetition(match: PublicMatch): { label: string; title: string } {
    return { label: matchCompetitionLabel(match), title: matchCompetitionTooltip(match) }
  }

  function renderFirstMatchNumber(entry: FirstMatchEntry) {
    const numberNode = entry.number !== null
      ? <span className="text-[15px] font-bold tabular-nums text-[var(--kv-text)]" data-tooltip-info={NUMBER_TITLE.poland}>{entry.number}</span>
      : null
    if (!entry.row.isSubstitute) return <span className="text-center">{numberNode}</span>
    return (
      <span className="flex items-baseline justify-center gap-1">
        {numberNode}
        <span className="text-[13px] font-black text-sky-400" data-tooltip={`Pierwszy mecz w zastępstwie${entry.substituteFor ? ` za: ${entry.substituteFor.name}` : ''}`}>
          Z
        </span>
      </span>
    )
  }

  // Bramki pierwszego meczu: + i − z perspektywy Polski, +/− z kolorem.
  function firstMatchGoalCell(entry: FirstMatchEntry, key: SortKey): ReactNode {
    if (key === 'scored') return entry.row.goalsFor
    if (key === 'conceded') return entry.row.goalsAgainst
    return <KvDiffValue value={entry.row.goalsFor - entry.row.goalsAgainst} />
  }

  function renderFirstMatches() {
    if (firstMatchEntries.length === 0) return <KvPanelMessage>Brak trenerów pasujących do wyszukiwania.</KvPanelMessage>
    // Lp | Nr | Trener (okres) | Mecz | Rozgrywki | Bramki | W kadrze; telefon: Nr | Trener | Wynik | zmienna kolumna.
    const desktop = `2.25rem 2.75rem minmax(11rem,1fr) 13.5rem ${FIRST_MATCH_COMP_COLUMN.width} ${groupWidth(FIRST_MATCH_GOAL_COLUMNS)} ${groupWidth(FIRST_MATCH_TOTAL_COLUMNS)}`
    const gridStyle = kvGridStyle(desktop, `2rem minmax(0,1fr) 3.5rem ${MOBILE_COL}`)
    const visible = firstMatchEntries.slice(0, visibleCount)
    const numberColumn: KvHeadColumn = { key: 'number', label: 'Nr', title: 'Numer trenera (kolejność pierwszego meczu na ławce Polski, także w zastępstwie); Z — pierwszy mecz w zastępstwie', filters: 'ignored' }
    // Telefon: zmienna kolumna — sortowana statystyka (domyślnie Pkt/mecz w kadrze).
    const mobileKey: SortKey = sortKey === 'number' || sortKey === 'fmComp' ? 'ppm' : sortKey
    const mobileColumn = [...FIRST_MATCH_GOAL_COLUMNS, ...FIRST_MATCH_TOTAL_COLUMNS].find((column) => column.key === mobileKey) ?? FIRST_MATCH_TOTAL_COLUMNS[1]
    const mobileValue = (entry: FirstMatchEntry): ReactNode => {
      if (mobileKey === 'matches') return entry.total.matches
      if (mobileKey === 'ppm') return formatPointsPerMatch(entry.total.pointsPerMatch)
      return firstMatchGoalCell(entry, mobileKey)
    }
    const header = (
      <>
        <span className="max-md:hidden" />
        <KvHeadGroup columns={[numberColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        <KvHeadCount count={firstMatchEntries.length} words={COACH_WORDS} />
        <span className="self-end pb-0.5 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip-info="Pierwszy mecz trenera na ławce Polski (także w zastępstwie) — data i wynik">Mecz</span>
        <KvHeadGroup columns={[FIRST_MATCH_COMP_COLUMN]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup label="Bramki" columns={FIRST_MATCH_GOAL_COLUMNS} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup label="W kadrze" columns={FIRST_MATCH_TOTAL_COLUMNS} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <span className="self-end pb-0.5 text-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] md:hidden" data-tooltip-info="Wynik pierwszego meczu">Mecz</span>
        <KvHeadGroup columns={[{ ...mobileColumn, width: MOBILE_COL }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
      </>
    )
    const rows = visible.map((entry, index) => {
      const key = `f:${entry.key}`
      const open = expandedKey === key
      const { row, total } = entry
      const competition = firstMatchCompetition(row.match)
      // Bez lat kadencji przy nazwisku — tabela jest szeroka, nazwiska mają zostać czytelne (początek widać w kolumnie
      // Mecz, długość w Mecze); lata — w rozwinięciu. Telefon: tam też data, rozgrywki i bilans w kadrze.
      const summary: Array<[string, ReactNode]> = [
        ['Okres', periods.get(entry.coach.id)?.text ?? '–'],
        ['1. mecz', formatDate(row.match.date)],
        ['Rozgrywki', competition.label],
        ['W kadrze', `${formatNumber(total.matches)} ${pluralPl(total.matches, 'mecz', 'mecze', 'meczów')}`],
        ['Z', <span key="w" className="text-[var(--kv-win)]">{total.wins}</span>],
        ['R', total.draws],
        ['P', <span key="l" className="text-[var(--kv-loss)]">{total.losses}</span>],
        ['Pkt/mecz', formatPointsPerMatch(total.pointsPerMatch)],
      ]
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} data-first-match-row={entry.key} className={ROW_CLASS} style={gridStyle} {...kvDecadeAttr(decadesOn, coachDecades.get(entry.coach.id))}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden">{index + 1}</span>
            {renderFirstMatchNumber(entry)}
            <CoachName coach={entry.coach} short={shortName(entry.coach)} basePath={basePath} flags={representedFlags(entry.coach)} open={open} note={bothSides.get(entry.coach.id)?.against ?? null} badge={<AlsoPlayerBadge coach={entry.coach} mode="poland" />} />
            <span className="flex items-center justify-between gap-2 max-md:hidden">
              <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(row.match.date)}</span>
              <MatchScore row={row} />
            </span>
            <span
              className={`truncate text-center text-[14px] max-md:hidden ${sortKey === 'fmComp' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}
              data-tooltip={competition.title}
            >
              {competition.label}
            </span>
            <span className="flex max-md:hidden">
              {FIRST_MATCH_GOAL_COLUMNS.map((column, columnIndex) => (
                <Fragment key={column.key}>
                  {columnIndex > 0 ? <KvDivider className="h-5 self-center" /> : null}
                  <span
                    className={`shrink-0 text-center text-[16px] tabular-nums ${sortKey === column.key ? 'font-bold' : 'font-semibold'} ${column.tone ? KV_TONE_CLASS[column.tone] : 'text-[var(--kv-text-muted)]'}`}
                    style={{ width: column.width }}
                  >
                    {firstMatchGoalCell(entry, column.key)}
                  </span>
                </Fragment>
              ))}
            </span>
            <span className="flex max-md:hidden">
              {FIRST_MATCH_TOTAL_COLUMNS.map((column, columnIndex) => (
                <Fragment key={column.key}>
                  {columnIndex > 0 ? <KvDivider className="h-5 self-center" /> : null}
                  <span
                    className={`shrink-0 text-center text-[16px] tabular-nums ${sortKey === column.key ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}
                    style={{ width: column.width }}
                  >
                    {column.key === 'matches' ? total.matches : formatPointsPerMatch(total.pointsPerMatch)}
                  </span>
                </Fragment>
              ))}
            </span>
            <span className="flex justify-center md:hidden"><MatchScore row={row} /></span>
            <span className={`shrink-0 text-center text-[15px] tabular-nums md:hidden ${sortKey === mobileKey ? 'font-bold' : 'font-semibold'}`} style={{ width: MOBILE_COL }}>
              {mobileValue(entry)}
            </span>
          </div>
          {open ? renderFirstMatchExpansion(entry, summary) : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort(FIRST_MATCH_SORT.keys.map((key) => ({ key, label: POKAZ_LABELS[key], order: ORDER_LABELS[key] })))}
        {renderTable(gridStyle, 61, header, rows, firstMatchEntries.length - visible.length)}
      </>
    )
  }

  // Rozwinięcie: wszystkie mecze trenera w kadrze od pierwszego (chronologicznie, bez porządku sortowania tabeli —
  // kolumny Bramki dotyczą tylko pierwszego meczu).
  function renderFirstMatchExpansion(entry: FirstMatchEntry, summary: ReadonlyArray<[string, ReactNode]>) {
    const rows = [...rowsOfMode(entry.coach, 'poland')].sort(compareRowsChronologically)
    return (
      <KvExpansion
        items={rows}
        itemKey={(row) => row.match.id}
        renderItem={(row) => <KvMatchLine match={row.match} score={<MatchScore row={row} />} cell={matchCell(row, entry.coach)} />}
        summary={summaryLine(summary)}
        footer={<KvExpansionLink href={`${basePath}/${entry.coach.id}`}>Strona trenera</KvExpansionLink>}
      />
    )
  }

  // Kadencje → Pierwszy mecz → Wykres: dwa słupki (o stawkę, towarzyskie) w liczbie trenerów, podzielone na Z/R/P;
  // pod wykresem — lista trenerów z pełnym bilansem w kadrze (kliknięcie słupka albo odcinka zawęża listę).
  function renderFirstMatchChart() {
    if (firstMatchEntries.length === 0) return <KvPanelMessage>Brak trenerów pasujących do wyszukiwania.</KvPanelMessage>
    // Pierwszy mecz bez wyniku (nie zdarza się w rozegranych meczach) — poza wykresem.
    const items: CoachDebutItem[] = firstMatchEntries.flatMap((entry) => {
      const { outcome } = entry.row
      if (outcome === null) return []
      const competition = firstMatchCompetition(entry.row.match)
      return [{
        id: entry.coach.id,
        name: displayName(entry.coach),
        number: entry.number,
        substitute: entry.row.isSubstitute,
        group: entry.stake ? 'stake' : 'friendly',
        outcome,
        date: entry.row.match.date,
        rival: entry.row.match.polandSide === 1 ? entry.row.match.awayTeamName : entry.row.match.homeTeamName,
        scoreText: `${entry.row.goalsFor}:${entry.row.goalsAgainst}`,
        score: <MatchScore row={entry.row} />,
        competition: competition.label,
        competitionTitle: competition.title,
        record: {
          matches: entry.total.matches,
          wins: entry.total.wins,
          draws: entry.total.draws,
          losses: entry.total.losses,
          ppm: formatPointsPerMatch(entry.total.pointsPerMatch),
        },
        href: `${basePath}/${entry.coach.id}`,
      }]
    })
    return <CoachDebutsChart items={items} />
  }

  // Kadencje → Wykres (tylko komputer): długość kadencji w latach i dniach — słupek = kadencja, od najstarszej
  // z lewej (niezależnie od sortowania tabeli); przerywana linia — średnia bez zastępstw (jak ramka „Średnio”).
  // Także Wiek → Długość kadencji (lista i kliknięcie — z Wieku). Wspólne prowadzenie — każdy trener osobno, w dymku
  // „Wspólnie z”.
  function renderChronologyChart(list: readonly TenureEntry[] = tenureEntries, onSelect: (key: string) => void = selectChronologyTenure) {
    if (list.length === 0) return <KvPanelMessage>Brak kadencji pasujących do wyszukiwania.</KvPanelMessage>
    const chronological = [...list].sort((a, b) => a.first.match.date.localeCompare(b.first.match.date) || a.first.match.idx - b.first.match.idx)
    const bars: BarDatum[] = chronological.map((entry) => {
      const { stats } = entry
      const number = numbers.get(entry.coach.id)
      const span = tenureSpan(entry.first, entry.last)
      return {
        id: entry.key,
        label: entry.substitute ? `${shortName(entry.coach)} (Z)` : shortName(entry.coach),
        name: displayName(entry.coach),
        narrow: entry.substitute,
        up: [{ key: 'days', value: entry.days / DAYS_PER_YEAR, color: 'var(--kv-chart-mark)' }],
        upLabel: span && span.years > 0 ? [`${span.years} l.`, `${span.days} d.`] : [`${span?.days ?? 0} d.`],
        lines: [
          entry.substitute
            ? `Nr ${number ?? '–'} · w zastępstwie${entry.substituteFor ? ` za: ${entry.substituteFor.name}` : ''} · ${formatYearRange(entry.fromYear, entry.toYear)}`
            : `Nr ${number ?? '–'} · kadencja ${formatYearRange(entry.fromYear, entry.toYear)}`,
          `${datesLabel(entry.first, entry.last)} · ${tenureLength(entry.first, entry.last)}`,
          `${matchesPhrase(stats.matches)}: ${stats.wins}-${stats.draws}-${stats.losses}`,
          ...(entry.partners.length > 0 ? [`Wspólnie z: ${entry.partners.map((partner) => partner.name).join(', ')}`] : []),
        ],
      }
    })
    const years = niceAxis(Math.max(...chronological.map((entry) => entry.days / DAYS_PER_YEAR)), [1, 2, 5, 10])
    const own = chronological.filter((entry) => !entry.substitute)
    let average: BarsAverage | null = null
    if (own.length > 0) {
      const avgDays = own.reduce((sum, entry) => sum + entry.days, 0) / own.length
      const avgYears = Math.floor(avgDays / DAYS_PER_YEAR)
      const restDays = Math.round(avgDays - avgYears * DAYS_PER_YEAR)
      average = { value: avgDays / DAYS_PER_YEAR, lines: ['średnio', `${avgYears > 0 ? `${avgYears} l. ` : ''}${restDays} dni`] }
    }
    return (
      <CoachesBarsChart
        title="Długość kadencji · lata i dni"
        bars={bars}
        axis={{ ...years, format: (value) => String(value), title: 'Lata' }}
        average={average}
        footer="Kadencje od najstarszej (z lewej) — kolejność nie zależy od sortowania tabeli; działa wyszukiwarka. Węższe, przygaszone słupki — zastępstwa. Przerywana linia — średnia długość kadencji (bez zastępstw). Kliknięcie — wiersz w tabeli."
        onSelect={onSelect}
      />
    )
  }

  // Wiek → Wykres (Polska, tylko komputer; 2026-12-08, pomysł użytkownika): kadencje chronologicznie, w całości (bez
  // filtrów meczów i progów, działa wyszukiwarka); trener z dwiema kadencjami — dwa razy. „Na wykresie”: Wiek — słupek od
  // wieku w pierwszym do wieku w ostatnim meczu kadencji (oś przybliżona do pełnych 5 lat; długość słupka = lata
  // kadencji, więc oś nie od zera nie przekłamuje), Długość kadencji — wykres zakładki Kadencje. Wspólne prowadzenie — każdy
  // trener osobno (jak bilans i numer: każdy dostaje cały mecz), w dymku „Wspólnie z”. Zastępstwa — węższe, przygaszone.
  function renderAgeChart() {
    if (ageShow === 'tenure') return renderChronologyChart(ageTenures, selectAgeTenure)
    if (ageTenures.length === 0) return <KvPanelMessage>Brak kadencji pasujących do wyszukiwania.</KvPanelMessage>
    const bars: BarDatum[] = ageTenures.map((entry) => {
      const start = ageOn(entry.coach.birth_date, entry.first.match.date)
      const end = ageOn(entry.coach.birth_date, entry.last.match.date)
      const number = numbers.get(entry.coach.id)
      const single = entry.first.match.idx === entry.last.match.idx
      return {
        id: entry.key,
        label: entry.substitute ? `${shortName(entry.coach)} (Z)` : shortName(entry.coach),
        name: displayName(entry.coach),
        narrow: entry.substitute,
        up: [],
        range: start && end ? { low: start.totalDays / DAYS_PER_YEAR, high: end.totalDays / DAYS_PER_YEAR } : null,
        lines: [
          entry.substitute
            ? `Nr ${number ?? '–'} · w zastępstwie${entry.substituteFor ? ` za: ${entry.substituteFor.name}` : ''} · ${formatYearRange(entry.fromYear, entry.toYear)}`
            : `Nr ${number ?? '–'} · kadencja ${formatYearRange(entry.fromYear, entry.toYear)}`,
          start && end ? (single ? `Wiek: ${formatAge(start)}` : `Wiek: ${formatAge(start)} → ${formatAge(end)}`) : 'Brak daty urodzenia',
          `${datesLabel(entry.first, entry.last)} · ${tenureLength(entry.first, entry.last)} · ${matchesPhrase(entry.stats.matches)}`,
          ...(entry.partners.length > 0 ? [`Wspólnie z: ${entry.partners.map((partner) => partner.name).join(', ')}`] : []),
        ],
      }
    })
    const values = bars.flatMap((bar) => (bar.range ? [bar.range.low, bar.range.high] : []))
    const lo = values.length > 0 ? Math.min(...values) : 40
    const hi = values.length > 0 ? Math.max(...values) : 60
    const min = Math.floor(lo / 5) * 5
    const top = Math.max(Math.ceil(hi / 5) * 5, min + 5)
    const ticks: number[] = []
    for (let tick = min; tick <= top; tick += 5) ticks.push(tick)
    const avgStart = ageChartStats.avgStartDays === null ? null : ageChartStats.avgStartDays / DAYS_PER_YEAR
    return (
      <CoachesBarsChart
        title="Wiek trenera w kadencji · od pierwszego do ostatniego meczu"
        bars={bars}
        axis={{ min, max: top, ticks, format: (value) => String(value), title: 'Lata' }}
        average={avgStart === null ? null : { value: avgStart, lines: ['średnio', `${decimalComma(avgStart, 1)} l.`] }}
        footer="Kadencje od najstarszej (z lewej); trener z dwiema kadencjami — dwa razy. Słupek — od wieku w pierwszym do wieku w ostatnim meczu kadencji: położenie to wiek, długość — lata kadencji (oś nie zaczyna się od zera). Kadencje w całości — filtry meczów i progi nie działają, działa wyszukiwarka. Wspólne prowadzenie — każdy trener osobno. Przerywana linia — średni wiek w pierwszym meczu kadencji (bez zastępstw). Węższe, przygaszone słupki — zastępstwa. Kliknięcie — wiersz w tabeli."
        onSelect={selectAgeTenure}
      />
    )
  }

  // Kliknięcie kadencji na wykresie Wieku: wiersz trenera w tabeli Wieku.
  function selectAgeTenure(key: string) {
    const tenure = ageTenures.find((entry) => entry.key === key)
    if (tenure) selectChartCoach(tenure.coach.id)
  }

  // Kliknięcie kadencji na wykresie: tabela z rozwiniętym wierszem przewiniętym na środek (Wstecz — wykres).
  function selectChronologyTenure(key: string) {
    const index = tenureEntries.findIndex((entry) => entry.key === key)
    update({ as: 'table' }, true)
    if (index >= KV_PAGE_SIZE) setVisibleCount(Math.ceil((index + 1) / KV_PAGE_SIZE) * KV_PAGE_SIZE)
    setExpandedKey(`t:${key}`)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-tenure-row="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  // Trenerzy z listy chronologicznie — od pierwszego meczu z Polską (bez filtrów), jak numer trenera.
  function chronologicalEntries(): CoachEntry[] {
    const firstDate = (entry: CoachEntry) => rowsOfMode(entry.coach, 'poland').reduce((min, row) => (row.match.date < min ? row.match.date : min), entry.first.match.date)
    return [...entries].sort((a, b) => firstDate(a).localeCompare(firstDate(b)) || POLISH_COLLATOR.compare(displayName(a.coach), displayName(b.coach)))
  }

  // Ogólne → Wszyscy → Wykres (tylko komputer): trener = słupek, chronologicznie; „Na wykresie”: Mecze — bilans Z / R / P
  // (od dołu), Pkt/mecz — skala 0–3, nad słupkiem liczba meczów, przerywana linia — średnia Polski. Ta sama lista co
  // tabela (filtry, przełączniki, wyszukiwarka). Trener tylko w zastępstwie — węższy, przygaszony słupek.
  function renderGeneralChart() {
    const chronological = chronologicalEntries()
    const ppm = generalShow === 'ppm'
    const bars: BarDatum[] = chronological.map((entry) => {
      const { stats } = entry
      const period = periodOf(entry)
      return {
        id: entry.coach.id,
        label: entry.substituteOnly ? `${shortName(entry.coach)} (Z)` : shortName(entry.coach),
        name: displayName(entry.coach),
        narrow: entry.substituteOnly,
        up: ppm
          ? [{ key: 'ppm', value: stats.pointsPerMatch ?? 0, color: 'var(--kv-chart-mark)' }]
          : [
              { key: 'w', value: stats.wins, color: 'var(--kv-chart-win)' },
              { key: 'd', value: stats.draws, color: 'var(--kv-chart-draw)' },
              { key: 'l', value: stats.losses, color: 'var(--kv-chart-loss)' },
            ],
        upLabel: [String(stats.matches)],
        lines: [
          [entry.number !== null ? `Nr ${entry.number}` : null, entry.substituteOnly ? 'w zastępstwie' : null, period?.text].filter(Boolean).join(' · '),
          `${matchesPhrase(stats.matches)}: ${stats.wins}-${stats.draws}-${stats.losses} · bramki ${stats.scored}:${stats.conceded}`,
          `Pkt/mecz ${stats.pointsPerMatch === null ? '–' : formatPointsPerMatch(stats.pointsPerMatch)} · % zw. ${stats.matches > 0 ? Math.round((stats.wins / stats.matches) * 100) : 0}%`,
        ],
      }
    })
    let average: BarsAverage | null = null
    if (ppm) {
      // Średnia Polski z meczów trenerów z listy (każdy mecz raz).
      const outcomes = new Map<number, CoachRow['outcome']>()
      for (const entry of chronological) for (const row of entry.filteredRows) outcomes.set(row.match.idx, row.outcome)
      let points = 0
      for (const outcome of outcomes.values()) points += outcome === 'W' ? 3 : outcome === 'D' ? 1 : 0
      if (outcomes.size > 0) average = { value: points / outcomes.size, lines: ['średnia', decimalComma(points / outcomes.size, 2)] }
    }
    const axis: BarsAxis = ppm
      ? { max: 3, ticks: [0, 0.5, 1, 1.5, 2, 2.5, 3], format: (value) => decimalComma(value, 1), title: 'Pkt/mecz' }
      : { ...niceAxis(Math.max(...chronological.map((entry) => entry.stats.matches)), [5, 10, 20, 25, 50, 100]), format: (value) => String(value), title: 'Mecze' }
    return (
      <CoachesBarsChart
        title={ppm ? 'Punkty na mecz · nad słupkiem liczba meczów' : 'Mecze trenera · zwycięstwa, remisy, porażki'}
        legend={ppm ? undefined : CHART_RESULT_LEGEND}
        bars={bars}
        axis={axis}
        average={average}
        footer={`Trenerzy od najwcześniejszego (z lewej) — kolejność nie zależy od sortowania tabeli. Ta sama lista co tabela: działają filtry, przełączniki i wyszukiwarka.${ppm ? ' Przerywana linia — średnia Polski (każdy mecz raz).' : ''} Węższe, przygaszone słupki — trenerzy tylko w zastępstwie. Kliknięcie — wiersz w tabeli.`}
        onSelect={selectChartCoach}
      />
    )
  }

  // Bramki → Bilans → Wykres (Polska, tylko komputer): trener = słupek w dwie strony — strzelone na mecz w górę
  // (zielone), stracone w dół (czerwone); trenerzy od najwcześniejszego (pierwszy mecz z Polską, bez filtrów). Ta sama lista co tabela.
  function renderGoalsChart() {
    if (entries.length === 0) return <KvPanelMessage>Brak trenerów pasujących do filtrów.</KvPanelMessage>
    const chronological = chronologicalEntries()
    const bars: BarDatum[] = chronological.map((entry) => {
      const { stats } = entry
      const scored = stats.matches > 0 ? stats.scored / stats.matches : 0
      const conceded = stats.matches > 0 ? stats.conceded / stats.matches : 0
      const period = periodOf(entry)
      return {
        id: entry.coach.id,
        label: shortName(entry.coach),
        name: displayName(entry.coach),
        up: [{ key: 'scored', value: scored, color: 'var(--kv-chart-win)' }],
        down: conceded,
        lines: [
          [entry.number !== null ? `Nr ${entry.number}` : null, entry.substituteOnly ? 'w zastępstwie' : null, period?.text].filter(Boolean).join(' · '),
          `${matchesPhrase(stats.matches)} · bramki ${stats.scored}:${stats.conceded}`,
          `Strzelone ${decimalComma(scored, 2)} na mecz · stracone ${decimalComma(conceded, 2)}`,
        ],
      }
    })
    // Średnie Polski z meczów trenerów z listy (każdy mecz raz).
    const seen = new Map<number, CoachRow>()
    for (const entry of chronological) for (const row of entry.filteredRows) if (!seen.has(row.match.idx)) seen.set(row.match.idx, row)
    const totals = coachStats([...seen.values()])
    const max = Math.max(...bars.map((bar) => Math.max(bar.up[0]?.value ?? 0, bar.down ?? 0)))
    const axis: BarsAxis = { ...niceAxis(max, [0.5, 1, 2]), format: (value) => decimalComma(value, value % 1 === 0 ? 0 : 1), title: 'Strzelone na mecz', downTitle: 'Stracone na mecz' }
    return (
      <CoachesBarsChart
        title="Bramki na mecz · strzelone w górę, stracone w dół"
        legend={GOALS_LEGEND}
        downColor="var(--kv-chart-loss)"
        bars={bars}
        axis={axis}
        average={totals.matches > 0 ? { value: totals.scored / totals.matches, lines: ['średnio', decimalComma(totals.scored / totals.matches, 2)] } : null}
        downAverage={totals.matches > 0 ? { value: totals.conceded / totals.matches, lines: ['średnio', decimalComma(totals.conceded / totals.matches, 2)] } : null}
        footer="Trenerzy od najwcześniejszego (z lewej) — kolejność nie zależy od sortowania tabeli. Ta sama lista co tabela: działają filtry, przełączniki i wyszukiwarka. Przerywane linie — średnie Polski (każdy mecz raz). Kliknięcie — wiersz w tabeli."
        onSelect={selectChartCoach}
      />
    )
  }

  // Zawodnicy → Wszyscy → Wykres (tylko komputer): trener chronologicznie; „Na wykresie”: Rotacja składu — słupek (zmiany
  // w 1. składzie z meczu na mecz w kadencji), Wiek składu — kropka (średni wiek 1. składu w dniu meczu) z kreską od
  // najmłodszego do najstarszego składu (mecze z co najmniej 9 zawodnikami 1. składu z datą urodzenia); oś wieku nie od
  // zera — przy kropce liczy się położenie (2026-12-08, decyzja użytkownika zamiast słupków od zera). Przerywana linia —
  // średnia trenerów z listy (zmiany ważone parami meczów, wiek — zawodnikami 1. składu). Brak danych — „–”.
  // Jedenastka kadencji (Zawodnicy → Wszyscy / Ulubieni): przełącznik kadencji nad boiskiem, kluby w szczegółach.
  function renderEleven() {
    if (entries.length === 0) return <KvPanelMessage>Brak trenerów pasujących do filtrów.</KvPanelMessage>
    if (elevenTenures.length === 0) return <KvPanelMessage>Brak kadencji w zakresie filtrów — zastępstwa nie mają Jedenastki.</KvPanelMessage>
    const groups: KvElevenGroups | undefined = elevenTenure ? {
      list: elevenGroupList,
      active: elevenTenure.tenure.key,
      onChange: (eg) => update({ eg }),
      chronological: true,
      ...ELEVEN_WORDS,
    } : undefined
    return (
      <KvBestEleven
        eleven={eleven}
        loading={!players}
        error={playersError}
        title="Najczęściej grający w kadencji trenera"
        emptyNote="Brak meczów ze składami w tej kadencji (w zakresie filtrów)."
        groups={groups}
        clubs={playerClubs}
      />
    )
  }

  function renderSquadChart() {
    if (entries.length === 0) return <KvPanelMessage>Brak trenerów pasujących do filtrów.</KvPanelMessage>
    const age = squadShow === 'age'
    const changesOf = (entry: CoachEntry) => (entry.extra.pairs > 0 ? entry.extra.changes / entry.extra.pairs : null)
    const ageOfLineup = (entry: CoachEntry) => (entry.extra.lineupAges > 0 ? entry.extra.lineupAgeDays / entry.extra.lineupAges / DAYS_PER_YEAR : null)
    // Najmłodszy i najstarszy 1. skład trenera — tylko mecze z co najmniej 9 zawodnikami z datą urodzenia.
    const lineupRange = (entry: CoachEntry) => {
      let low: { age: number; row: CoachRow } | null = null
      let high: { age: number; row: CoachRow } | null = null
      for (const row of entry.filteredRows) {
        const agg = matchAgg.get(row.match.idx)
        if (!agg || agg.starterAges < 9) continue
        const matchAge = agg.starterAgeDays / agg.starterAges / DAYS_PER_YEAR
        if (!low || matchAge < low.age) low = { age: matchAge, row }
        if (!high || matchAge > high.age) high = { age: matchAge, row }
      }
      return low && high ? { low, high } : null
    }
    const matchName = (row: CoachRow) => `${row.match.homeTeamName} – ${row.match.awayTeamName} (${row.match.date.slice(0, 4)})`
    const chronological = chronologicalEntries()
    const bars: BarDatum[] = chronological.map((entry) => {
      const changes = changesOf(entry)
      const lineupAge = ageOfLineup(entry)
      const range = age ? lineupRange(entry) : null
      const period = periodOf(entry)
      return {
        id: entry.coach.id,
        label: entry.substituteOnly ? `${shortName(entry.coach)} (Z)` : shortName(entry.coach),
        name: displayName(entry.coach),
        narrow: entry.substituteOnly,
        up: age ? [] : [{ key: 'changes', value: changes ?? 0, color: 'var(--kv-chart-mark)' }],
        upLabel: age ? undefined : [changes === null ? '–' : decimalComma(changes, 2)],
        dot: age && lineupAge !== null
          ? { value: lineupAge, low: Math.min(lineupAge, range?.low.age ?? lineupAge), high: Math.max(lineupAge, range?.high.age ?? lineupAge) }
          : undefined,
        lines: [
          [entry.number !== null ? `Nr ${entry.number}` : null, entry.substituteOnly ? 'w zastępstwie' : null, period?.text].filter(Boolean).join(' · '),
          `${matchesPhrase(entry.stats.matches)} · ${formatNumber(entry.extra.players)} ${pluralPl(entry.extra.players, 'zawodnik', 'zawodników', 'zawodników')}`,
          `Rotacja składu ${changes === null ? '–' : decimalComma(changes, 2)} · wiek składu ${lineupAge === null ? '–' : `${decimalComma(lineupAge, 1)} l.`}`,
          ...(range
            ? [
                `Najmłodszy skład: ${decimalComma(range.low.age, 1)} l. — ${matchName(range.low.row)}`,
                `Najstarszy skład: ${decimalComma(range.high.age, 1)} l. — ${matchName(range.high.row)}`,
              ]
            : []),
        ],
      }
    })
    let sum = 0
    let count = 0
    for (const entry of chronological) {
      sum += age ? entry.extra.lineupAgeDays / DAYS_PER_YEAR : entry.extra.changes
      count += age ? entry.extra.lineupAges : entry.extra.pairs
    }
    const average: BarsAverage | null = count > 0
      ? { value: sum / count, lines: ['średnio', age ? `${decimalComma(sum / count, 1)} l.` : decimalComma(sum / count, 2)] }
      : null
    let axis: BarsAxis
    if (age) {
      // Oś wieku przybliżona do zakresu kropek i kresek (pełne lata; przy szerokim zakresie co 2 lata).
      const values = bars.flatMap((bar) => (bar.dot ? [bar.dot.low, bar.dot.high] : []))
      const lo = values.length > 0 ? Math.min(...values) : 24
      const hi = values.length > 0 ? Math.max(...values) : 30
      const step = hi - lo > 8 ? 2 : 1
      const min = Math.floor(lo / step) * step
      const top = Math.max(Math.ceil(hi / step) * step, min + step)
      const ticks: number[] = []
      for (let tick = min; tick <= top; tick += step) ticks.push(tick)
      axis = { min, max: top, ticks, format: (value) => String(value), title: 'Lata' }
    } else {
      // Skala wspólna dla obu trybów rotacji (`rotationScaleMax`).
      const max = Math.max(0, rotationScaleMax, ...bars.map((bar) => bar.up[0]?.value ?? 0))
      axis = { ...niceAxis(max, [1, 2]), format: (value) => String(value), title: 'Rotacja składu (na mecz)' }
    }
    return (
      <CoachesBarsChart
        title={age ? 'Średni wiek 1. składu · kreska: od najmłodszego do najstarszego składu' : `Rotacja składu — nowi w 1. składzie z meczu na mecz${rotationEdition ? ' — w edycji' : ''}`}
        bars={bars}
        axis={axis}
        average={average}
        footer={`Trenerzy od najwcześniejszego (z lewej) — kolejność nie zależy od sortowania tabeli. Ta sama lista co tabela: działają filtry, progi i wyszukiwarka. ${age ? 'Kropka — średni wiek zawodników 1. składu w dniu meczu; kreska — od najmłodszego do najstarszego składu w meczach trenera (mecze z co najmniej 9 zawodnikami 1. składu z datą urodzenia). Oś nie zaczyna się od zera — liczy się położenie kropki.' : `Nowy w składzie — zawodnik 1. składu, który nie zaczynał poprzedniego meczu trenera (ta sama kadencja${rotationEdition ? '; mecz MŚ / ME / LN — poprzedniego meczu trenera z tej samej edycji' : ''}).`} Przerywana linia — średnia trenerów z listy. ${age ? 'Mniejsze, przygaszone kropki' : 'Węższe, przygaszone słupki'} — trenerzy tylko w zastępstwie. Kliknięcie — wiersz w tabeli.`}
        onSelect={selectChartCoach}
      />
    )
  }

  // Zawodnicy → Zmiennicy → Wykres (tylko komputer): trener chronologicznie, słupek — % goli drużyny strzelonych przez
  // zmienników (średnia listy: gole zmienników / gole drużyny wszystkich trenerów z listy) albo punkty z ich goli (suma, bez
  // linii średniej — suma zależy od liczby meczów).
  function renderBenchChart() {
    if (entries.length === 0) return <KvPanelMessage>Brak trenerów pasujących do filtrów.</KvPanelMessage>
    const points = squadShow === 'benchPoints'
    const chronological = chronologicalEntries()
    const bars: BarDatum[] = chronological.map((entry) => {
      const { extra, stats } = entry
      const share = stats.scored > 0 ? extra.benchGoals / stats.scored : null
      const shareText = share === null ? '–' : `${Math.round(share * 100)}%`
      const period = periodOf(entry)
      return {
        id: entry.coach.id,
        label: entry.substituteOnly ? `${shortName(entry.coach)} (Z)` : shortName(entry.coach),
        name: displayName(entry.coach),
        narrow: entry.substituteOnly,
        up: [{ key: points ? 'points' : 'share', value: points ? extra.benchPoints : (share ?? 0) * 100, color: 'var(--kv-chart-mark)' }],
        upLabel: [points ? formatNumber(extra.benchPoints) : shareText],
        lines: [
          [entry.number !== null ? `Nr ${entry.number}` : null, entry.substituteOnly ? 'w zastępstwie' : null, period?.text].filter(Boolean).join(' · '),
          `${matchesPhrase(stats.matches)} · gole drużyny ${formatNumber(stats.scored)}`,
          `Gole zmienników ${formatNumber(extra.benchGoals)} (${shareText}) · asysty ${formatNumber(extra.benchAssists)}`,
          ...(points ? benchPointsTooltip(extra).split('\n') : [`Punkty z ich goli: ${formatNumber(extra.benchPoints)}`]),
        ],
      }
    })
    let benchGoals = 0
    let scored = 0
    for (const entry of chronological) {
      benchGoals += entry.extra.benchGoals
      scored += entry.stats.scored
    }
    const average: BarsAverage | null = !points && scored > 0
      ? { value: (benchGoals / scored) * 100, lines: ['średnio', `${Math.round((benchGoals / scored) * 100)}%`] }
      : null
    const max = Math.max(0, ...bars.map((bar) => bar.up[0]?.value ?? 0), average?.value ?? 0)
    const axis: BarsAxis = points
      ? { ...niceAxis(max, [1, 2, 5, 10]), format: (value) => String(value), title: 'Punkty z goli zmienników' }
      : { ...niceAxis(max, [5, 10, 20]), format: (value) => `${value}%`, title: '% goli drużyny' }
    return (
      <CoachesBarsChart
        title={points ? 'Punkty z goli zmienników — wynik meczu a wynik bez ich goli' : '% goli zmienników — jaką część goli drużyny strzelili zawodnicy z ławki'}
        bars={bars}
        axis={axis}
        average={average}
        footer={`Trenerzy od najwcześniejszego (z lewej) — kolejność nie zależy od sortowania tabeli. Ta sama lista co tabela: działają filtry, progi i wyszukiwarka. Zmiennik — zawodnik, który wszedł z ławki; gole także z karnych, bez samobójczych. ${points ? 'Punkty — wynik meczu a wynik bez goli zmienników (np. bez nich 1:1, z nimi 2:1 = +2 pkt; karne = remis); suma zależy od liczby meczów trenera.' : 'Gole drużyny — z wyników (także samobójcze rywali). Przerywana linia — średnia trenerów z listy (wszystkie gole zmienników przez wszystkie gole drużyny).'} Węższe, przygaszone słupki — trenerzy tylko w zastępstwie. Kliknięcie — wiersz w tabeli.`}
        onSelect={selectChartCoach}
      />
    )
  }

  // Kartki → Polska a rywal → Wykres (tylko komputer): trener chronologicznie, para słupków — kartki na mecz Polski
  // (z lewej) i rywala (z prawej) w tych samych meczach; oś od zera. Bez linii średnich — średnie Polski i rywala są
  // w ramce (2026-12-08, wariant A wybrany przez użytkownika: najprostsza forma, widać różnicę i wzrost w czasie).
  function renderCardsChart() {
    if (entries.length === 0) return <KvPanelMessage>{noEntriesMessage}</KvPanelMessage>
    const chronological = chronologicalEntries()
    const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0')
    const bars: BarDatum[] = chronological.map((entry) => {
      const { extra, stats } = entry
      const own = stats.matches > 0 ? extra.cards / stats.matches : 0
      const rival = stats.matches > 0 ? extra.rivalCards / stats.matches : 0
      const period = periodOf(entry)
      return {
        id: entry.coach.id,
        label: entry.substituteOnly ? `${shortName(entry.coach)} (Z)` : shortName(entry.coach),
        name: displayName(entry.coach),
        narrow: entry.substituteOnly,
        up: [],
        pair: [
          { key: 'own', value: own, color: CARDS_LEGEND[0].color },
          { key: 'rival', value: rival, color: CARDS_LEGEND[1].color },
        ],
        lines: [
          [entry.number !== null ? `Nr ${entry.number}` : null, entry.substituteOnly ? 'w zastępstwie' : null, period?.text].filter(Boolean).join(' · '),
          `${matchesPhrase(stats.matches)} · kartki ${extra.cards}:${extra.rivalCards} (${signed(extra.cards - extra.rivalCards)})`,
          `Na mecz: Polska ${decimalComma(own, 2)} · rywal ${decimalComma(rival, 2)}`,
          `Czerwone: Polska ${extra.red} · rywal ${extra.rivalRed}`,
        ],
      }
    })
    const max = Math.max(0, ...bars.flatMap((bar) => bar.pair?.map((part) => part.value) ?? []))
    const axis: BarsAxis = { ...niceAxis(max, [0.5, 1]), format: (value) => decimalComma(value, value % 1 === 0 ? 0 : 1), title: 'Kartki na mecz' }
    return (
      <CoachesBarsChart
        title="Kartki na mecz · Polska i rywal w tych samych meczach"
        legend={CARDS_LEGEND}
        bars={bars}
        axis={axis}
        footer={`Trenerzy od najwcześniejszego (z lewej) — kolejność nie zależy od sortowania tabeli. Ta sama lista co tabela: działają filtry, progi i wyszukiwarka. W parze z lewej Polska, z prawej rywal — ci sami sędziowie i ta sama epoka. Kartki — żółte (także druga żółta) i bezpośrednie czerwone. ${CARDS_SINCE_NOTE} Węższe, przygaszone słupki — trenerzy tylko w zastępstwie. Kliknięcie — wiersz w tabeli.`}
        onSelect={selectChartCoach}
      />
    )
  }

  // Kliknięcie trenera na wykresie Bramek: tabela z rozwiniętym wierszem przewiniętym na środek (Wstecz — wykres).
  function selectChartCoach(id: string) {
    const index = entries.findIndex((entry) => entry.coach.id === id)
    update({ as: 'table' }, true)
    if (index >= KV_PAGE_SIZE) setVisibleCount(Math.ceil((index + 1) / KV_PAGE_SIZE) * KV_PAGE_SIZE)
    setExpandedKey(id)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-coach-row="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  // -------------------------------------------------------------------------
  // Trzy liczby (według zakładki) i pasek „Pokaż”
  // -------------------------------------------------------------------------

  const chronologyStats = useMemo(() => {
    const ownTenures = tenureEntries.filter((entry) => !entry.substitute)
    return {
      own: ownTenures.length,
      substitutes: tenureEntries.length - ownTenures.length,
      avgDays: ownTenures.length > 0 ? ownTenures.reduce((sum, entry) => sum + entry.days, 0) / ownTenures.length : null,
    }
  }, [tenureEntries])

  const listStats = useMemo(() => {
    const polish = entries.filter((entry) => entry.coach.isPolish).length
    const teams = new Set<string>()
    for (const entry of entries) for (const flag of entry.flags) teams.add(flag.name)
    return {
      total: entries.length,
      polish,
      foreign: entries.length - polish,
      teams: teams.size,
      // Mecze trenerów z listy (każdy mecz raz) — przy liście zawężonej (szukaj, próg, przełączniki).
      matches: new Set(entries.flatMap((entry) => entry.filteredRows.map((row) => row.match.idx))).size,
      ...ageRecords(entries),
    }
  }, [entries])
  // Mecze w zakresie filtrów z katalogu (rozegrane, statystyczne, bez walkowerów — jak karta Mecze).
  const scopeMatches = useMemo(() => polandGlobalStats(catalog.filter((match) => allowed[match.idx] === 1)).totalMatches, [catalog, allowed])
  // Lista zawężona (wyszukiwarka, próg) — liczby trenerów z listy zamiast zakresu filtrów.
  const listNarrowed = query !== '' || toggleOn

  // Debiuty: debiutanci trenerów z listy — każdy zawodnik raz (przy wspólnym prowadzeniu debiut ma dwóch trenerów).
  const debutTotals = useMemo(() => {
    const seen = new Map<string, number>()
    for (const entry of entries) for (const debut of entry.debuts) seen.set(debut.player.id, debut.goals)
    let goals = 0
    for (const value of seen.values()) goals += value
    return { debutants: seen.size, goals }
  }, [entries])

  // Bramki, Zawodnicy, Kartki, Karne i ET: sumy z meczów trenerów z listy — każdy mecz raz (wspólne prowadzenie).
  const frameTotals = useMemo(() => {
    const seen = new Map<number, CoachRow>()
    for (const entry of entries) for (const row of entry.filteredRows) if (!seen.has(row.match.idx)) seen.set(row.match.idx, row)
    const rows = [...seen.values()]
    const stats = coachStats(rows)
    // Rotacja składu i opaska — średnie ze wszystkich trenerów z listy (ważone parami meczów / meczami).
    let changes = 0
    let pairs = 0
    let mainCaptainMatches = 0
    let captainMatches = 0
    let favoriteApps = 0
    let lineupMatches = 0
    for (const entry of entries) {
      changes += entry.extra.changes
      pairs += entry.extra.pairs
      mainCaptainMatches += entry.extra.mainCaptainMatches
      captainMatches += entry.extra.captainMatches
      favoriteApps += entry.extra.appearances[0]?.apps ?? 0
      lineupMatches += entry.extra.lineupMatches
    }
    return {
      scoredPm: perMatch(stats.scored, stats.matches),
      concededPm: perMatch(stats.conceded, stats.matches),
      scored: stats.scored,
      changesPm: perMatch(changes, pairs),
      captainShare: perMatch(mainCaptainMatches, captainMatches),
      matches: stats.matches,
      favoriteShare: perMatch(favoriteApps, lineupMatches),
      extra: computeExtra(rows, matchAgg, rivalByMatch),
    }
  }, [entries, matchAgg, rivalByMatch])

  type FrameStat = { value: string; label: string; title: string; filters: 'applied' | 'ignored' }
  const coachesStat: FrameStat = { value: formatNumber(listStats.total), label: 'Trenerzy', title: 'Trenerzy na liście (z co najmniej jednym meczem w zakresie filtrów)', filters: 'applied' }
  const cardsCoachesStat: FrameStat = { ...coachesStat, title: `Trenerzy na liście (z co najmniej jednym meczem w zakresie filtrów). ${CARDS_SINCE_NOTE}` }
  // Liczby ze zbioru piłkarzy — do czasu wczytania „…”.
  const playersValue = (value: number) => (players ? formatNumber(value) : '…')
  const decimal = (value: number | null) => (value === null ? '–' : value.toFixed(2).replace('.', ','))
  const percentOf = (value: number, of: number) => (of > 0 ? `${Math.round((value / of) * 100)}%` : '–')
  const totals = frameTotals.extra
  const penTaken = totals.penGoals + totals.penSaved + totals.penMissed
  const rivalPenTaken = totals.rivalPenGoals + totals.rivalPenSaved + totals.rivalPenMissed
  const stats: [FrameStat, FrameStat, FrameStat] =
    activeTab === 'goals' && view === 'scorers'
      ? [
          coachesStat,
          { value: playersValue(totals.scorers.length), label: 'Strzelcy', title: 'Różni strzelcy w meczach trenerów z listy', filters: 'applied' },
          { value: formatNumber(frameTotals.scored), label: 'Gole', title: 'Gole drużyny w meczach trenerów z listy (każdy mecz raz; z wyników — także samobóje rywali)', filters: 'applied' },
        ]
    : activeTab === 'goals' && view === 'attack'
      ? [
          coachesStat,
          { value: decimal(frameTotals.scoredPm), label: 'Zdob./mecz', title: 'Bramki zdobyte na mecz w meczach trenerów z listy (każdy mecz raz)', filters: 'applied' },
          { value: percentOf(totals.noGoal, frameTotals.matches), label: 'Bez gola', title: `Mecze bez strzelonego gola: ${totals.noGoal} z ${frameTotals.matches} (trenerzy z listy, każdy mecz raz)`, filters: 'applied' },
        ]
    : activeTab === 'goals' && view === 'defense'
      ? [
          coachesStat,
          { value: decimal(frameTotals.concededPm), label: 'Strac./mecz', title: 'Bramki stracone na mecz w meczach trenerów z listy (każdy mecz raz)', filters: 'applied' },
          { value: percentOf(totals.cleanSheets, frameTotals.matches), label: 'Czyste konta', title: `Mecze bez straconego gola: ${totals.cleanSheets} z ${frameTotals.matches} (trenerzy z listy, każdy mecz raz)`, filters: 'applied' },
        ]
    : activeTab === 'goals'
      ? [
          coachesStat,
          { value: decimal(frameTotals.scoredPm), label: 'Zdob./mecz', title: 'Bramki zdobyte na mecz w meczach trenerów z listy (każdy mecz raz)', filters: 'applied' },
          { value: decimal(frameTotals.concededPm), label: 'Strac./mecz', title: 'Bramki stracone na mecz w meczach trenerów z listy (każdy mecz raz)', filters: 'applied' },
        ]
    : activeTab === 'squad' && view === 'all'
      ? [
          coachesStat,
          { value: playersValue(totals.players), label: 'Zawodnicy', title: 'Różni zawodnicy, którzy zagrali w meczach trenerów z listy', filters: 'applied' },
          {
            value: players ? decimal(frameTotals.changesPm) : '…',
            label: rotationEdition ? 'Rotacja w edycji' : 'Rotacja składu',
            title: rotationEdition
              ? 'Rotacja składu w edycji: średnio ilu zawodników z 1. składu nie zaczynało meczu porównania — mecz MŚ / ME / LN: poprzedniego meczu trenera z tej samej edycji, towarzyski i IO: poprzedniego meczu trenera (trenerzy z listy, mecze w tej samej kadencji)'
              : 'Rotacja składu: średnio ilu zawodników z 1. składu nie zaczynało poprzedniego meczu trenera (trenerzy z listy, mecze w tej samej kadencji)',
            filters: 'applied',
          },
        ]
    : activeTab === 'squad' && view === 'favorites'
      ? [
          coachesStat,
          { value: playersValue(totals.players), label: 'Zawodnicy', title: 'Różni zawodnicy, którzy zagrali w meczach trenerów z listy', filters: 'applied' },
          {
            value: !players ? '…' : frameTotals.favoriteShare === null ? '–' : `${Math.round(frameTotals.favoriteShare * 100)}%`,
            label: 'Ulubiony: % meczów',
            title: 'W ilu procentach meczów grał ulubiony zawodnik danego trenera (trenerzy z listy, ważone liczbą meczów z wpisanym składem)',
            filters: 'applied',
          },
        ]
    : activeTab === 'squad' && view === 'subs'
      ? [
          coachesStat,
          {
            value: playersValue(totals.benchGoals),
            label: 'Gole zmienników',
            title: `Gole zawodników, którzy weszli z ławki, w meczach trenerów z listy (każdy mecz raz); asysty zmienników: ${totals.benchAssists}`,
            filters: 'applied',
          },
          {
            value: playersValue(totals.benchPoints),
            label: 'Punkty z ich goli',
            title: `Punkty dzięki golom zmienników — wynik meczu a wynik bez ich goli (trenerzy z listy, każdy mecz raz). ${benchPointsTooltip(totals)}`,
            filters: 'applied',
          },
        ]
    : activeTab === 'squad' && view === 'captains'
      ? [
          coachesStat,
          { value: playersValue(totals.captains), label: 'Kapitanowie', title: 'Różni kapitanowie w meczach trenerów z listy', filters: 'applied' },
          {
            value: !players ? '…' : frameTotals.captainShare === null ? '–' : `${Math.round(frameTotals.captainShare * 100)}%`,
            label: 'Z opaską gł. kap.',
            title: 'W ilu procentach meczów opaskę nosił główny kapitan danego trenera (trenerzy z listy, ważone liczbą meczów)',
            filters: 'applied',
          },
        ]
    : activeTab === 'cards' && view === 'rival'
      ? [
          cardsCoachesStat,
          {
            value: players ? decimal(perMatch(totals.cards, frameTotals.matches)) : '…',
            label: 'Polska/mecz',
            title: 'Kartki Polski na mecz (żółte i bezpośrednie czerwone) w meczach trenerów z listy (każdy mecz raz)',
            filters: 'applied',
          },
          {
            value: rivalPlayers ? decimal(perMatch(totals.rivalCards, frameTotals.matches)) : '…',
            label: 'Rywal/mecz',
            title: 'Kartki rywala na mecz (żółte i bezpośrednie czerwone) w tych samych meczach (każdy mecz raz)',
            filters: 'applied',
          },
        ]
    : activeTab === 'cards'
      ? [
          cardsCoachesStat,
          {
            value: players ? decimal(perMatch(totals.cards, frameTotals.matches)) : '…',
            label: 'Kartki/mecz',
            title: 'Kartki Polski na mecz (żółte i bezpośrednie czerwone) w meczach trenerów z listy (każdy mecz raz)',
            filters: 'applied',
          },
          { value: playersValue(totals.red), label: 'Czerwone', title: 'Czerwone kartki zawodników Polski w meczach trenerów z listy (każdy mecz raz)', filters: 'applied' },
        ]
    : activeTab === 'decide' && view === 'penalties'
      ? [
          coachesStat,
          { value: playersValue(penTaken), label: 'Karne', title: 'Rzuty karne Polski w czasie gry w meczach trenerów z listy (każdy mecz raz)', filters: 'applied' },
          {
            value: players ? percentOf(totals.penGoals, penTaken) : '…',
            label: 'Skuteczność',
            title: `Karne Polski wykorzystane: ${totals.penGoals} z ${penTaken} (obronione: ${totals.penSaved}, spudłowane: ${totals.penMissed})`,
            filters: 'applied',
          },
        ]
    : activeTab === 'decide' && view === 'against'
      ? [
          coachesStat,
          { value: rivalPlayers ? formatNumber(rivalPenTaken) : '…', label: 'Karne', title: 'Rzuty karne rywala w czasie gry w meczach trenerów z listy (każdy mecz raz)', filters: 'applied' },
          {
            value: rivalPlayers ? formatNumber(totals.rivalPenSaved) : '…',
            label: 'Obronione',
            title: `Karne rywala obronione przez bramkarza Polski: ${totals.rivalPenSaved} z ${rivalPenTaken} (gole: ${totals.rivalPenGoals}, spudłowane: ${totals.rivalPenMissed})`,
            filters: 'applied',
          },
        ]
    : activeTab === 'decide'
      ? [
          coachesStat,
          {
            value: formatNumber(totals.extraTime),
            label: 'Dogrywki',
            title: `Mecze z dogrywką, także złoty gol (każdy mecz raz): zwycięstwa ${totals.etWins}, remisy ${totals.etDraws}, porażki ${totals.etLosses}`,
            filters: 'applied',
          },
          {
            value: formatNumber(totals.shootouts),
            label: 'Serie',
            title: `Mecze rozstrzygnięte w serii rzutów karnych (każdy mecz raz): wygrane ${totals.soWon}, przegrane ${totals.soLost}`,
            filters: 'applied',
          },
        ]
    : activeTab === 'squad'
      ? [
          { value: formatNumber(listStats.total), label: 'Trenerzy', title: 'Trenerzy na liście (z co najmniej jednym meczem w zakresie filtrów)', filters: 'applied' },
          { value: formatNumber(debutTotals.debutants), label: 'Debiutanci', title: 'Zawodnicy, którzy zadebiutowali w meczach trenerów z listy (każdy raz, także przy wspólnym prowadzeniu)', filters: 'applied' },
          { value: formatNumber(debutTotals.goals), label: 'Gole w debiucie', title: 'Gole debiutantów w meczu debiutu', filters: 'applied' },
        ]
    : firstMatchStats
      ? (() => {
          const { all, stake, friendly, polandWinPct } = firstMatchStats
          const pct = (value: number, total: number) => (total > 0 ? `${Math.round((value / total) * 100)}%` : '–')
          return [
            { value: formatNumber(all.count), label: 'Trenerzy', title: 'Trenerzy Polski na liście — każdy raz, z pierwszym meczem na ławce Polski (także w zastępstwie)', filters: 'ignored' as const },
            {
              value: `${all.wins}-${all.draws}-${all.losses}`,
              label: 'W 1. meczu',
              title: `Bilans pierwszych meczów trenerów z listy: zwycięstwa ${all.wins}, remisy ${all.draws}, porażki ${all.losses} — ${pct(all.wins, all.count)} zwycięstw${polandWinPct === null ? '' : ` (we wszystkich meczach Polski ${Math.round(polandWinPct * 100)}%)`}`,
              filters: 'ignored' as const,
            },
            {
              value: formatNumber(stake.count),
              label: 'O stawkę',
              title: `Trenerzy, których pierwszy mecz był o stawkę: ${stake.count} z ${all.count} — bilans ${stake.wins}-${stake.draws}-${stake.losses}; towarzyski: ${friendly.count} — bilans ${friendly.wins}-${friendly.draws}-${friendly.losses}`,
              filters: 'ignored' as const,
            },
          ]
        })()
    : activeTab === 'chronology'
      ? [
          { value: formatNumber(chronologyStats.own), label: 'Kadencje', title: 'Kadencje trenerów Polski na liście (bez zastępstw)', filters: 'ignored' },
          { value: formatNumber(chronologyStats.substitutes), label: 'Zastępstwa', title: 'Mecze prowadzone w zastępstwie — osobne pozycje na liście (nie przerywają kadencji zastępowanego)', filters: 'ignored' },
          {
            value: formatYears(chronologyStats.avgDays),
            label: 'Średnio',
            title: `Średnia długość kadencji (od pierwszego do ostatniego meczu): ${chronologyStats.avgDays === null ? '–' : `${formatNumber(Math.round(chronologyStats.avgDays))} dni`}`,
            filters: 'ignored',
          },
        ]
      : ageChart
        ? [
            { value: formatNumber(ageChartStats.own), label: 'Kadencje', title: 'Kadencje trenerów Polski na wykresie (bez zastępstw; trener z dwiema kadencjami — dwa razy)', filters: 'ignored' },
            { value: formatYears(ageChartStats.avgStartDays), label: 'Śr. wiek', title: 'Średni wiek trenera w pierwszym meczu kadencji (bez zastępstw)', filters: 'ignored' },
            { value: formatYears(ageChartStats.avgDays), label: 'Śr. długość', title: 'Średnia długość kadencji — od pierwszego do ostatniego meczu (bez zastępstw)', filters: 'ignored' },
          ]
      : activeTab === 'age'
        ? [
            { value: formatNumber(listStats.total), label: 'Trenerzy', title: 'Trenerzy na liście (z co najmniej jednym meczem w zakresie filtrów)', filters: 'applied' },
            {
              value: listStats.youngest?.ageFirst ? formatAge(listStats.youngest.ageFirst) : '–',
              label: 'Najmłodszy',
              title: `Najmłodszy trener w pierwszym meczu${isPoland ? '' : ' przeciw Polsce'} (wg filtrów): ${ageRecordTitle(listStats.youngest, 'first')}`,
              filters: 'applied',
            },
            {
              value: listStats.oldest?.ageLast ? formatAge(listStats.oldest.ageLast) : '–',
              label: 'Najstarszy',
              title: `Najstarszy trener w ostatnim meczu${isPoland ? '' : ' przeciw Polsce'} (wg filtrów): ${ageRecordTitle(listStats.oldest, 'last')}`,
              filters: 'applied',
            },
          ]
        : alsoPlayerView
          ? [
              {
                value: formatNumber(listStats.total),
                label: 'Trenerzy',
                title: `Trenerzy, którzy grali też ${isPoland ? 'w reprezentacji Polski' : 'przeciw Polsce'} — z co najmniej jednym meczem jako trener w zakresie filtrów`,
                filters: 'applied',
              },
              { value: formatNumber(entries.reduce((sum, entry) => sum + entry.stats.matches, 0)), label: 'Mecze jako trener', title: 'Mecze trenerów z listy jako trenerów (razem, w zakresie filtrów)', filters: 'applied' },
              {
                value: dualPlayers ? formatNumber(entries.reduce((sum, entry) => sum + (entry.dual?.tally.player.matches ?? 0), 0)) : '…',
                label: 'Mecze jako piłkarz',
                title: 'Mecze trenerów z listy jako piłkarzy (razem, w zakresie filtrów)',
                filters: 'applied',
              },
            ]
        : isPoland
          ? [
              { value: formatNumber(listStats.total), label: 'Trenerzy', title: 'Trenerzy z co najmniej jednym meczem na liście', filters: 'applied' },
              { value: formatNumber(listStats.polish), label: 'Polacy', title: 'Trenerzy na liście, których kraje reprezentowane obejmują Polskę', filters: 'applied' },
              { value: formatNumber(listStats.foreign), label: 'Zagraniczni', title: 'Trenerzy na liście z innym krajem reprezentowanym niż Polska', filters: 'applied' },
            ]
          : [
              { value: formatNumber(listStats.total), label: 'Trenerzy', title: 'Trenerzy rywali z co najmniej jednym meczem przeciw Polsce na liście', filters: 'applied' },
              { value: formatNumber(listStats.teams), label: 'Reprezentacje', title: 'Reprezentacje, które trenerzy z listy prowadzili przeciw Polsce', filters: 'applied' },
              // Mecze: lista niezawężona — mecze w zakresie filtrów (jak karta Mecze); zawężona — mecze trenerów z listy.
              listNarrowed
                ? { value: formatNumber(listStats.matches), label: 'Mecze', title: 'Mecze trenerów z listy (każdy mecz raz)', filters: 'applied' }
                : { value: formatNumber(scopeMatches), label: 'Mecze', title: 'Mecze z Polską w zakresie filtrów — bez walkowerów, jak na karcie Mecze', filters: 'applied' },
            ]

  const viewOptions = viewOptionsOf(ui.mode, activeTab)
  const defaultView = defaultViewOf(ui.mode, activeTab)

  // Przełączniki łączą się z każdym widokiem; Kadencje — bez przełączników (kadencje w całości).
  const viewToggles = noThresholds
    ? []
    : [
        // Tylko Ogólne; na wykresie „Polacy a zagraniczni” bez tych przełączników — wykres porównuje obie grupy.
        ...(isPoland && activeTab === 'general' && !versusView
          ? [
              { key: 'polish', label: 'Polacy', title: 'Tylko trenerzy, których kraje reprezentowane obejmują Polskę. Łączy się z progami „>1” / „>5” i z wykresem.', active: nationality === 'polish', onToggle: () => update({ nat: nationality === 'polish' ? 'all' : 'polish' }) },
              { key: 'foreign', label: 'Zagraniczni', title: 'Tylko trenerzy z innym krajem reprezentowanym niż Polska. Łączy się z progami „>1” / „>5” i z wykresem.', active: nationality === 'foreign', onToggle: () => update({ nat: nationality === 'foreign' ? 'all' : 'foreign' }) },
            ]
          : []),
        { key: 'gt1', label: '>1', title: 'Tylko trenerzy z więcej niż jednym meczem (z uwzględnieniem filtrów). Łączy się z każdym wyborem w „Pokaż”.', active: minApps === 'gt1', onToggle: () => update({ minApps: minApps === 'gt1' ? 'all' : 'gt1' }) },
        ...(isPoland
          ? [{ key: 'gt5', label: '>5', title: 'Tylko trenerzy z więcej niż pięcioma meczami (z uwzględnieniem filtrów). Łączy się z każdym wyborem w „Pokaż”.', active: minApps === 'gt5', onToggle: () => update({ minApps: minApps === 'gt5' ? 'all' : 'gt5' }) }]
          : []),
        ...(isPoland && activeTab === 'squad' && view === 'all'
          ? [{
              key: 'rotEd',
              label: 'Rotacja w edycji',
              title: 'Rotacja składu w obrębie edycji: mecz MŚ, ME albo Ligi Narodów porównujemy z poprzednim meczem trenera z tej samej edycji (eliminacje z barażami i turniej osobno — pierwszy mecz turnieju bez porównania), towarzyski i IO — z poprzednim meczem trenera. Zawsze w tej samej kadencji. Bez zaznaczenia — mecz po meczu',
              active: rotationEdition,
              onToggle: () => update({ rotEd: !rotationEdition }),
            }]
          : []),
      ]

  const viewLabel = [
    view !== defaultView || !toggleOn ? viewOptions.find((option) => option.key === view)?.label ?? null : null,
    nationality !== 'all' ? NATIONALITY_LABELS[nationality] : null,
    minApps === 'gt1' ? '>1' : minApps === 'gt5' ? '>5' : null,
    rotationEdition ? 'Rotacja w edycji' : null,
  ].filter(Boolean).join(' · ')

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const tabs: KvTab<Tab>[] = [
    { key: 'general', label: 'Ogólne', icon: (cls) => <PitchIcon className={cls} /> },
    ...(isPoland ? [{ key: 'chronology' as const, label: 'Kadencje', icon: (cls: string) => <CalendarIcon className={cls} /> }] : []),
    { key: 'goals', label: 'Bramki', icon: (cls) => <GoalIcon className={cls} />, keepIconColors: true },
    ...(isPoland
      ? [
          { key: 'squad' as const, label: 'Zawodnicy', icon: (cls: string) => <ShirtIcon className={cls} /> },
          { key: 'cards' as const, label: 'Kartki', icon: (cls: string) => <YellowCardIcon className={cls} />, keepIconColors: true },
          { key: 'decide' as const, label: 'Karne i ET', icon: (cls: string) => <PenaltyGoalIcon className={cls} />, keepIconColors: true },
        ]
      : []),
    { key: 'age', label: 'Wiek', icon: (cls) => <ClockIcon className={cls} /> },
  ]

  const matchFiltersDisabled = activeTab === 'chronology' || ageChart

  return (
    <KvCardLayout
      title={isPoland ? 'Trenerzy Polski' : 'Trenerzy rywali'}
      shortTitle="Trenerzy"
      view={{ label: [viewLabel, kvPresentationLabel(presentation)].filter(Boolean).join(' · '), isDefault: view === defaultView && !toggleOn && !rotationEdition && presentation === 'table' }}
      activeFilters={matchFiltersDisabled ? activeFilterChips(EMPTY_MATCH_FILTERS, filterOptions, () => undefined, { q: ui.q, onClear: () => update({ q: '' }) }) : activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) })}
      modeLabel={ui.mode === 'rivals' ? 'Rywale' : 'Polska'}
      modeSwitch={
        <KvModeSwitch
          ariaLabel="Polska / Rywale"
          active={ui.mode}
          onChange={(mode) => {
            setExpandedKey(null)
            const tab: Tab = tabAllowed(activeTab, mode) ? activeTab : 'general'
            const nextView: View = viewAllowed(view, mode, tab) ? view : defaultViewOf(mode, tab)
            update({
              mode,
              tab,
              view: nextView,
              sort: null,
              dir: sortSpecOf(mode, tab, nextView).dir,
              show: null,
              as: 'table',
              cshow: 'matches',
              ...(mode === 'rivals' && ui.minApps === 'gt5' ? { minApps: 'all' as const } : {}),
            }, true)
          }}
          options={[
            { key: 'poland', label: 'Polska' },
            { key: 'rivals', label: 'Rywale' },
          ]}
        />
      }
      statsIcon={<PersonIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={stats}
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: nazwisko…" ariaLabel="Szukaj trenera" />

          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })} />

          {/* Kadencje pokazują kadencje w całości — filtry meczów ich nie zawężają: sekcje wyszarzone z dymkiem
              (bez dodatkowego napisu nad panelem — panel nie zmienia wysokości przy zmianie zakładki). */}
          <MatchFiltersPanel
            state={filters}
            options={filterOptions}
            onChange={(patch) => update(patch)}
            onVenueSelect={selectVenue}
            opponentTitle={isPoland ? 'Rywal' : 'Reprezentacja'}
            disabled={activeTab === 'chronology' ? CHRONOLOGY_DISABLED_FILTERS : ageChart ? AGE_CHART_DISABLED_FILTERS : undefined}
            periodPinned={<KvDecadesToggle meaning={decadesMeaning} disabledReason={decadesReason} />}
          />
        </>
      }
      tabs={tabs}
      activeTab={activeTab}
      tabsAriaLabel="Zakładki karty trenerów"
      activeFilterCount={activeFilterCount}
      onTabChange={(tab) => {
        setExpandedKey(null)
        // Widok zostaje, jeśli jest na nowej zakładce (np. „Wszyscy”); inaczej — pierwszy widok zakładki.
        const nextView: View = viewAllowed(view, ui.mode, tab) ? view : defaultViewOf(ui.mode, tab)
        update({ tab, view: nextView, sort: null, dir: sortSpecOf(ui.mode, tab, nextView).dir, show: null, as: 'table', cshow: 'matches' }, true)
      }}
    >
      {/* Pasek „Pokaż” (widoki) na każdej zakładce — zawsze w tym samym miejscu. Widok zmienia kolumny (kolejność
          domyślna). Przełączniki (pola wyboru) łączą się z każdym widokiem — „Wszyscy” świeci się także przy nich i ich
          nie wyłącza (2026-12-08). */}
      <KvViewBar<View>
        ariaLabel="Pokaż — lista trenerów"
        active={view}
        onChange={(next) => {
          setExpandedKey(null)
          // Nowy widok zaczyna się od tabeli (zasada serwisu, decyzja użytkownika 2026-12-16 po uwagach testerów);
          // wykres — po kliknięciu ikonki, w trybie na start.
          update({
            view: next,
            sort: null,
            dir: sortSpecOf(ui.mode, activeTab, next).dir,
            show: null,
            as: 'table',
            cshow: 'matches',
          })
        }}
        options={viewOptions}
        toggles={viewToggles}
        // Ikonki form tylko tam, gdzie jest wybór: Ogólne → Wszyscy (bez przełącznika Polacy / Zagraniczni), Kadencje,
        // Bramki → Bilans, Zawodnicy → Wszyscy, Kartki → Polska a rywal (Polska).
        // Zawodnicy → Wszyscy i Ulubieni: także Jedenastka (na start najnowszy trener — bez `eg`).
        presentation={chartView || elevenView ? (
          <KvPresentationSwitch
            active={presentation}
            options={[
              ...(!chartView ? [] : [activeTab === 'general'
                ? { key: 'chart' as const, title: GENERAL_CHART_TITLE }
                : firstMatchView
                  ? { key: 'chart' as const, title: FIRST_MATCH_CHART_TITLE }
                : { key: 'chart' as const, desktopOnly: true, title: activeTab === 'chronology' ? CHRONOLOGY_CHART_TITLE : activeTab === 'squad' ? (view === 'subs' ? BENCH_CHART_TITLE : SQUAD_CHART_TITLE) : activeTab === 'cards' ? CARDS_CHART_TITLE : activeTab === 'age' ? AGE_CHART_TITLE : GOALS_CHART_TITLE }]),
              ...(elevenView ? [{ key: 'eleven' as const, title: ELEVEN_TITLE }] : []),
            ]}
            onChange={(next) => update(next === 'chart' ? { as: 'chart', cshow: 'matches' } : next === 'eleven' ? { as: 'eleven', eg: expandedElevenTenure() } : { as: 'table' })}
          />
        ) : undefined}
      />
      {/* Wykres Ogólnych: druga belka „Na wykresie” — co pokazuje wykres (jak miara przy mapach); na telefonie tylko
          „Polacy a zagraniczni” — belka z jednym przyciskiem (2026-12-14; wcześniej bez belki). „Polacy a zagraniczni”
          tylko bez przełącznika Polacy / Zagraniczni. */}
      {activeTab === 'general' && presentation === 'chart' ? (
        <>
          <div className="max-md:hidden">
            <KvViewBar<ChartShow>
              label="Na wykresie"
              ariaLabel="Pokaż na wykresie"
              active={generalShow}
              onChange={(cshow) => update({ cshow })}
              options={nationality === 'all' ? GENERAL_SHOW_OPTIONS : GENERAL_SHOW_OPTIONS.filter((option) => option.key !== 'versus')}
            />
          </div>
          <div className="md:hidden">
            <KvViewBar<ChartShow>
              label="Na wykresie"
              ariaLabel="Pokaż na wykresie"
              active="versus"
              onChange={() => {}}
              options={GENERAL_SHOW_OPTIONS.filter((option) => option.key === 'versus')}
            />
          </div>
        </>
      ) : null}
      {singleChartBar ? (
        <KvViewBar<'single'>
          label="Na wykresie"
          ariaLabel="Na wykresie — co pokazuje"
          active="single"
          onChange={() => {}}
          options={[{ key: 'single', ...singleChartBar }]}
        />
      ) : null}
      {/* Wykres Zawodników (tylko komputer): „Na wykresie” — Wszyscy: rotacja składu albo wiek składu; Zmiennicy: % goli
          zmienników albo punkty z ich goli. */}
      {activeTab === 'squad' && presentation === 'chart' ? (
        <KvViewBar<ChartShow> label="Na wykresie" ariaLabel="Pokaż na wykresie" active={squadShow} onChange={(cshow) => update({ cshow })} options={view === 'subs' ? BENCH_SHOW_OPTIONS : SQUAD_SHOW_OPTIONS} />
      ) : null}
      {/* Wykres Wieku (tylko komputer): „Na wykresie” — wiek trenera albo długość kadencji. */}
      {ageChart ? (
        <KvViewBar<ChartShow> label="Na wykresie" ariaLabel="Pokaż na wykresie" active={ageShow} onChange={(cshow) => update({ cshow })} options={AGE_SHOW_OPTIONS} />
      ) : null}
      {!data ? (
        <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie trenerów…'}</KvPanelMessage>
      ) : firstMatchView ? (
        presentation === 'chart' ? renderFirstMatchChart() : renderFirstMatches()
      ) : activeTab === 'chronology' ? (
        presentation === 'chart' ? renderChronologyChart() : renderChronology()
      ) : activeTab === 'age' ? (
        ageChart ? renderAgeChart() : renderAge()
      ) : presentation === 'chart' && activeTab === 'goals' ? (
        renderGoalsChart()
      ) : presentation === 'chart' && activeTab === 'cards' ? (
        !players || !rivalPlayers ? (
          <KvPanelMessage>{playersError || rivalPlayersError ? 'Nie udało się wczytać kartek. Odśwież stronę.' : 'Wczytywanie kartek…'}</KvPanelMessage>
        ) : (
          renderCardsChart()
        )
      ) : presentation === 'eleven' ? (
        renderEleven()
      ) : presentation === 'chart' && activeTab === 'squad' ? (
        !players ? (
          <KvPanelMessage>{playersError ? 'Nie udało się wczytać zawodników. Odśwież stronę.' : 'Wczytywanie zawodników…'}</KvPanelMessage>
        ) : view === 'subs' ? (
          renderBenchChart()
        ) : (
          renderSquadChart()
        )
      ) : presentation === 'chart' ? (
        entries.length === 0 ? (
          <KvPanelMessage>Brak trenerów pasujących do filtrów.</KvPanelMessage>
        ) : generalShow === 'versus' ? (
          renderVersus()
        ) : (
          renderGeneralChart()
        )
      ) : (
        renderStats()
      )}
    </KvCardLayout>
  )
}
