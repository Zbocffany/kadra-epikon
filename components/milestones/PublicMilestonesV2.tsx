'use client'

// Karta „Okrągłe liczby” (Kadra V2, /milestones): jubileusze reprezentacji — 500. mecz, 1000. gol, 1000. reprezentant,
// 10. trener Polski, 50. trener rywali, 50. sędzia, 50. rywal, 100. stadion… Uwaga testerów nr 5 (2026-12-14) i decyzje
// użytkownika: jedna karta zamiast „jubileuszy” rozsianych po kartach; liczby reprezentacji, nie poszczególnych osób
// (2026-12-15 — bez „100. występu zawodnika”).
//
// Zakładki = co liczymy (2026-12-15): Mecze (kolejne mecze, zwycięstwa, gole Polski; od 2026-12-23 także żółte
// i czerwone kartki Polski z ukaranym), Ludzie (kolejni nowi:
// reprezentanci, strzelcy, trenerzy Polski, sędziowie), Rywale (kolejne reprezentacje, gole rywali, nowi strzelcy
// i trenerzy rywali), Miejsca (kolejne stadiony, miasta, kraje), Kluby (2026-12-28, tylko Polacy: kolejne kluby
// i kraje klubów reprezentantów, reprezentanci z klubów zagranicznych i ich gole; klub z dnia meczu, „Brak klubu”
// pominięty — lib/public/milestones).
// Pasek „Pokaż” = miara; drugi pasek „Co ile” = krok (co 10, 50, 100) i przełącznik „Pokaż ostatni”. Na liście zawsze
// pierwsza pozycja (1.). Wiersz = jedna liczba i mecz, w którym padła. Kilku nowych w tym samym momencie (1. skład,
// ta sama minuta wejścia, wspólne prowadzenie) — wspólny numer ex aequo (zasada serwisu, lib/public/numbering.ts);
// okrągła liczba w środku grupy wskazuje grupę: w wierszu jej numer, „ex aequo”, pierwszy alfabetycznie i „+X”,
// w rozwinięciu wszyscy alfabetycznie (500. miejsce — grupa z numerem 499.).
// Numeracja (lib/public/milestones): w zakresie filtrów Rozgrywki / Rywal / Miejsce („10. mecz z Niemcami”), Okres tylko
// zawęża, które liczby widać — numer zawsze od pierwszego meczu w danych.

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { FlagIcon, NumberIcon, PeopleIcon, PitchIcon, ShieldIcon, StadiumIcon } from '@/components/kadra-v2/KadraV2Icons'
import { SquadPlayerList } from '@/components/clubs/clubParts'
import { RedCardIcon, SecondYellowCardIcon, YellowCardIcon } from '@/components/icons'
import type { KvStatsItem, KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { activeFilterChips, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import { KvExpandChevron, KvExpansion, KvExpansionLink, KvMatchLine } from '@/components/kadra-v2/KadraV2Expand'
import {
  KV_HEAD_HEIGHT,
  KV_ORDER_AGE,
  KV_ORDER_COUNT,
  KV_RESPONSIVE_GRID,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  KvScoreWithFlags,
  kvGridStyle,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvOrderLabels,
  type KvSortDir,
} from '@/components/kadra-v2/KadraV2Table'
import { formatDate } from '@/lib/matches/display'
import { anyCardMatch, NO_CARD_MATCHES_MESSAGE } from '@/lib/public/cards'
import type { ClubLocation, PlayerClubs } from '@/lib/public/clubs/clubs'
import {
  allowedMatches,
  buildMatchFilterOptions,
  cascadeVenueSelection,
  countActiveMatchFilters,
  EMPTY_MATCH_FILTERS,
  opponentKeyOf,
  readMatchFilters,
  writeMatchFilters,
  type MatchFilterState,
} from '@/lib/public/filters/matchFilters'
import { goalsOfSide, otherSide, outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { formatGoalMinute, type MatchSummary, type SummaryCard } from '@/lib/public/matches/summary'
import {
  compareMatchesChronologically,
  countMilestones,
  countNewGroups,
  FORECAST_YEARS,
  forecastMilestone,
  forecastWindowStart,
  foreignGoalsInMatch,
  isMilestoneMatch,
  isMilestoneStep,
  milestoneClubCountries,
  milestoneClubsByMatch,
  MILESTONE_STEPS,
  polandCardsOf,
  teamGoalScorer,
  teamGoalScorers,
  type CardColor,
  type ForeignGoal,
  type MilestoneClub,
  type MilestoneClubCountry,
  type MilestoneStep,
  type NewCandidate,
  type TeamGoalScorer,
} from '@/lib/public/milestones/milestones'
import { ageOn, comparePeopleByName, displayName, formatAge, shortDisplayName, type PersonAge } from '@/lib/public/people'
import type { PlayerRow, PublicPlayer } from '@/lib/public/players/players'
import { groupByEntry } from '@/lib/public/players/debuts'
import type { PublicCoach } from '@/lib/public/coaches/coaches'
import type { PublicReferee } from '@/lib/public/referees/referees'
import { formatNumber, normalizeText, pluralPl } from '@/lib/public/format'

// ---------------------------------------------------------------------------
// Zakładki, miary, kroki
// ---------------------------------------------------------------------------

type Tab = 'games' | 'people' | 'rivals' | 'places' | 'clubs'
type Measure =
  | 'matches' | 'wins' | 'goals' | 'yellows' | 'reds'
  | 'players' | 'scorers' | 'coaches' | 'referees'
  | 'rivals' | 'conceded' | 'rivalScorers' | 'rivalCoaches'
  | 'stadiums' | 'cities' | 'countries'
  | 'clubs' | 'clubCountries' | 'foreignPlayers' | 'foreignGoals'
type SortKey = 'n' | 'age'
type Words = readonly [one: string, few: string, many: string]
// Kluby → Kluby: pola wyboru Polskie / Zagraniczne (kraj klubu w dniu meczu; wykluczają się nawzajem, jak na karcie Kluby).
type LocationFilter = 'all' | ClubLocation

const TABS: readonly Tab[] = ['games', 'people', 'rivals', 'places', 'clubs']

type MeasureSpec = {
  key: Measure
  label: string
  title: string
  // „100. mecz reprezentacji” — słowo po numerze i dopisek w dymku numeru; liczba wierszy („5 meczów”) i suma w ramce.
  unit: string
  of: string
  words: Words
  step: MilestoneStep
  // Rodzaj słowa: „Pokaż ostatni” (mecz, gol, reprezentant…) / „Pokaż ostatnie” (zwycięstwo, miasto) / „Pokaż
  // ostatnią” (kartka).
  gender?: 'n' | 'f'
  // Biernik jednostki („Dodaje na listę ostatnią żółtą kartkę”), gdy inny niż mianownik.
  unitAcc?: string
  // Jednostka w kolumnie Nr („100. żółta”), gdy pełna się nie mieści.
  short?: string
}

// Pasek „Pokaż” każdej zakładki — co liczymy. `step` — krok na start: to, co się sprawdza (100. mecz, 50. sędzia,
// 10. trener Polski), nie równa długość list.
const MEASURES: Record<Tab, readonly MeasureSpec[]> = {
  games: [
    { key: 'matches', label: 'Mecze', title: 'Kolejne mecze reprezentacji (rozegrane, bez walkowerów)', unit: 'mecz', of: 'reprezentacji', words: ['mecz', 'mecze', 'meczów'], step: 100 },
    { key: 'wins', label: 'Zwycięstwa', title: 'Kolejne zwycięstwa reprezentacji (mecz rozstrzygnięty karnymi to remis)', unit: 'zwycięstwo', of: 'reprezentacji', words: ['zwycięstwo', 'zwycięstwa', 'zwycięstw'], step: 50, gender: 'n' },
    { key: 'goals', label: 'Gole', title: 'Kolejne gole reprezentacji (także samobójcze rywali; bez serii rzutów karnych) i ich strzelcy', unit: 'gol', of: 'reprezentacji', words: ['gol', 'gole', 'goli'], step: 100 },
    // Kartki Polski (prośba użytkownika 2026-12-23): liczone jak w Mecze → Kartki, od 31 maja 1970 r.
    { key: 'yellows', label: 'Żółte kartki', title: 'Kolejne żółte kartki reprezentacji (także druga żółta w meczu; tylko zawodnicy, mecze od 31 maja 1970 r. — wcześniej nie było kartek) i ukarani', unit: 'żółta kartka', unitAcc: 'żółtą kartkę', short: 'żółta', of: 'reprezentacji', words: ['żółta kartka', 'żółte kartki', 'żółtych kartek'], step: 100, gender: 'f' },
    { key: 'reds', label: 'Czerwone kartki', title: 'Kolejne czerwone kartki reprezentacji (druga żółta i bezpośrednia czerwona; tylko zawodnicy, mecze od 31 maja 1970 r.) i ukarani', unit: 'czerwona kartka', unitAcc: 'czerwoną kartkę', short: 'czerwona', of: 'reprezentacji', words: ['czerwona kartka', 'czerwone kartki', 'czerwonych kartek'], step: 10, gender: 'f' },
  ],
  people: [
    { key: 'players', label: 'Reprezentanci', title: 'Kolejni reprezentanci Polski — debiut, czyli pierwszy mecz na boisku (sama ławka się nie liczy); numer jak w Debiutach: cały 1. skład ten sam, z ławki według minuty zmiany', unit: 'reprezentant', of: 'Polski', words: ['reprezentant', 'reprezentanci', 'reprezentantów'], step: 100 },
    { key: 'scorers', label: 'Strzelcy', title: 'Kolejni strzelcy reprezentacji — pierwszy gol zawodnika dla Polski (z karnego tak, samobójcze rywali nie); w jednym meczu — w kolejności goli', unit: 'strzelec', of: 'reprezentacji', words: ['strzelec', 'strzelcy', 'strzelców'], step: 50 },
    { key: 'coaches', label: 'Trenerzy Polski', title: 'Kolejni trenerzy reprezentacji — pierwszy mecz z Polską, także w zastępstwie (jak numer na karcie Trenerzy)', unit: 'trener', of: 'Polski', words: ['trener', 'trenerzy', 'trenerów'], step: 10 },
    { key: 'referees', label: 'Sędziowie', title: 'Kolejni sędziowie meczów Polski — pierwszy mecz Polski, który sędziował (sędzia główny)', unit: 'sędzia', of: 'meczów Polski', words: ['sędzia', 'sędziowie', 'sędziów'], step: 50 },
  ],
  rivals: [
    { key: 'rivals', label: 'Reprezentacje', title: 'Kolejne reprezentacje, z którymi grała Polska — pierwszy mecz z danym krajem (poprzednicy doliczani do następców, jak na karcie Rywale: ZSRR do Rosji)', unit: 'rywal', of: 'Polski', words: ['rywal', 'rywale', 'rywali'], step: 10 },
    { key: 'conceded', label: 'Gole', title: 'Kolejne gole rywali przeciw Polsce, czyli stracone przez reprezentację (także samobójcze Polaków; bez serii rzutów karnych) i ich strzelcy', unit: 'gol', of: 'stracony przez Polskę', words: ['gol', 'gole', 'goli'], step: 100 },
    { key: 'rivalScorers', label: 'Strzelcy rywali', title: 'Kolejni strzelcy goli przeciw Polsce — pierwszy gol zawodnika rywala w meczu z Polską (z karnego tak, samobójcze Polaków nie); w jednym meczu — w kolejności goli', unit: 'strzelec', of: 'przeciw Polsce', words: ['strzelec', 'strzelcy', 'strzelców'], step: 50 },
    { key: 'rivalCoaches', label: 'Trenerzy rywali', title: 'Kolejni trenerzy rywali — pierwszy mecz przeciw Polsce', unit: 'trener', of: 'rywali Polski', words: ['trener', 'trenerzy', 'trenerów'], step: 50 },
  ],
  places: [
    { key: 'stadiums', label: 'Stadiony', title: 'Kolejne nowe stadiony — pierwszy mecz Polski na danym stadionie', unit: 'stadion', of: 'z meczem Polski', words: ['stadion', 'stadiony', 'stadionów'], step: 50 },
    { key: 'cities', label: 'Miasta', title: 'Kolejne nowe miasta — pierwszy mecz Polski w danym mieście', unit: 'miasto', of: 'z meczem Polski', words: ['miasto', 'miasta', 'miast'], step: 50, gender: 'n' },
    { key: 'countries', label: 'Kraje', title: 'Kolejne nowe kraje — pierwszy mecz Polski w danym kraju (kraj z dnia meczu)', unit: 'kraj', of: 'z meczem Polski', words: ['kraj', 'kraje', 'krajów'], step: 10 },
  ],
  // Kluby reprezentantów (prośba użytkownika 2026-12-28, tylko Polacy): zawodnik na boisku, klub, jego kraj i nazwa
  // z dnia meczu; „Brak klubu” — nie klub ani kraj, nie liczy się do polskich ani zagranicznych.
  clubs: [
    { key: 'clubs', label: 'Kluby', title: 'Kolejne kluby reprezentantów — pierwszy mecz, w którym zagrał zawodnik klubu (na boisku; nazwa i kraj klubu z dnia meczu); kluby z jednego meczu — jeden numer', unit: 'klub', of: 'z reprezentantem Polski', words: ['klub', 'kluby', 'klubów'], step: 50 },
    { key: 'clubCountries', label: 'Kraje klubów', title: 'Kolejne kraje klubów reprezentantów — pierwszy mecz, w którym zagrał zawodnik klubu z danego kraju (kraj klubu w dniu meczu: Pogoń Lwów w 1921 r. — Polska, RFN osobno od Niemiec); kraje z jednego meczu — jeden numer', unit: 'kraj', of: 'z klubem reprezentanta Polski', words: ['kraj', 'kraje', 'krajów'], step: 10 },
    { key: 'foreignPlayers', label: 'Z zagranicy', title: 'Kolejni reprezentanci z klubów zagranicznych — pierwszy mecz na boisku jako zawodnik klubu spoza Polski (kraj klubu w dniu meczu); numer jak w Reprezentantach: cały 1. skład ten sam, z ławki według minuty zmiany', unit: 'reprezentant', of: 'z klubu zagranicznego', words: ['reprezentant', 'reprezentanci', 'reprezentantów'], step: 50 },
    { key: 'foreignGoals', label: 'Gole z zagranicy', title: 'Kolejne gole reprezentacji strzelone przez zawodników klubów zagranicznych (kraj klubu w dniu meczu; bez samobójczych rywali i serii rzutów karnych) i ich strzelcy', unit: 'gol', of: 'zawodnika klubu zagranicznego', words: ['gol', 'gole', 'goli'], step: 100 },
  ],
}

// Kluby z zaznaczonym Polskie / Zagraniczne: numeracja tylko wśród klubów polskich / zagranicznych („40. klub polski”).
const LOCATION_SPEC: Record<ClubLocation, Pick<MeasureSpec, 'label' | 'title' | 'unit' | 'words'>> = {
  polish: {
    label: 'Kluby polskie',
    title: 'Kolejne kluby polskie reprezentantów — pierwszy mecz, w którym zagrał zawodnik klubu z Polski (miasto klubu w Polsce w dniu meczu: Pogoń Lwów w 1921 r. to klub polski)',
    unit: 'klub polski',
    words: ['klub polski', 'kluby polskie', 'klubów polskich'],
  },
  foreign: {
    label: 'Kluby zagraniczne',
    title: 'Kolejne kluby zagraniczne reprezentantów — pierwszy mecz, w którym zagrał zawodnik klubu spoza Polski (kraj klubu w dniu meczu)',
    unit: 'klub zagraniczny',
    words: ['klub zagraniczny', 'kluby zagraniczne', 'klubów zagranicznych'],
  },
}

// Co znaczy „ten sam moment” (wspólny numer) w danej mierze — dymek numeru i rozwinięcie grupy.
const TIE_MOMENT: Partial<Record<Measure, string>> = {
  players: 'cały 1. skład albo wejście z ławki w tej samej minucie',
  scorers: 'pierwsze gole w jednym meczu bez kolejności goli w danych',
  rivalScorers: 'pierwsze gole w jednym meczu bez kolejności goli w danych',
  coaches: 'debiut w tym samym meczu — wspólne prowadzenie',
  rivalCoaches: 'debiut w tym samym meczu — wspólne prowadzenie',
  referees: 'ten sam mecz',
  clubs: 'ten sam mecz',
  clubCountries: 'ten sam mecz',
  foreignPlayers: 'cały 1. skład albo wejście z ławki w tej samej minucie',
}

const TAB_LABELS: Record<Tab, string> = { games: 'Mecze', people: 'Ludzie', rivals: 'Rywale', places: 'Miejsca', clubs: 'Kluby' }

// Miary, w których wiersz = osoba (kolumna Wiek, sortowanie po wieku, rozwinięcie grupy z wiekiem).
const PERSON_MEASURES: ReadonlySet<Measure> = new Set<Measure>(['players', 'scorers', 'coaches', 'referees', 'rivalScorers', 'rivalCoaches', 'foreignPlayers'])

function measuresOf(tab: Tab): readonly MeasureSpec[] {
  return MEASURES[tab]
}

function measureSpec(tab: Tab, measure: Measure): MeasureSpec {
  return measuresOf(tab).find((spec) => spec.key === measure) ?? measuresOf(tab)[0]
}

// Miara na start zakładki i krok na start miary — stałe tablice: miara i krok w komponencie to odczyt pola, nie wynik
// funkcji (React Compiler nie zachowuje useMemo zależnego od wyniku wywołania — „may be modified later”).
const FIRST_MEASURE: Record<Tab, Measure> = { games: 'matches', people: 'players', rivals: 'rivals', places: 'stadiums', clubs: 'clubs' }
const DEFAULT_STEPS = Object.fromEntries(
  TABS.map((tab) => [tab, Object.fromEntries(MEASURES[tab].map((spec) => [spec.key, spec.step]))])
) as Record<Tab, Partial<Record<Measure, MilestoneStep>>>

const STEP_OPTIONS = MILESTONE_STEPS.map((step) => ({ key: String(step), label: `Co ${step}`, title: `Pierwsza pozycja i co ${step}.: 1., ${step}., ${step * 2}., ${step * 3}.…` }))

// „Pokaż ostatni / ostatnie / ostatnią” (biernik) — przełącznik, jego dymek i komunikaty pustej listy.
function lastWord(spec: MeasureSpec): string {
  return spec.gender === 'f' ? 'ostatnią' : spec.gender === 'n' ? 'ostatnie' : 'ostatni'
}

// Dopisek w kolumnie Nr i dymek: „ostatni / ostatnie / ostatnia” (mianownik).
function lastLabel(spec: MeasureSpec): string {
  return spec.gender === 'f' ? 'ostatnia' : spec.gender === 'n' ? 'ostatnie' : 'ostatni'
}

function firstDir(key: SortKey): KvSortDir {
  return key === 'age' ? 'asc' : 'desc'
}

// Odnośnik w rozwinięciu wiersza z jedną osobą.
const PERSON_PAGE: Partial<Record<Measure, string>> = {
  goals: 'Strona zawodnika',
  yellows: 'Strona zawodnika',
  reds: 'Strona zawodnika',
  conceded: 'Strona zawodnika',
  players: 'Strona zawodnika',
  scorers: 'Strona zawodnika',
  rivalScorers: 'Strona zawodnika',
  coaches: 'Strona trenera',
  rivalCoaches: 'Strona trenera',
  referees: 'Strona sędziego',
  foreignPlayers: 'Strona zawodnika',
  foreignGoals: 'Strona zawodnika',
}

const ORDER_LABELS: Record<SortKey, KvOrderLabels> = { n: KV_ORDER_COUNT, age: KV_ORDER_AGE }
const SORT_LABELS: Record<SortKey, string> = { n: 'Numer', age: 'Wiek' }

// ---------------------------------------------------------------------------
// Stan w URL
// ---------------------------------------------------------------------------

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp) — wspólne dla kart V2.
type UiState = MatchFilterState & {
  tab: Tab
  // null = pierwsza miara zakładki.
  show: Measure | null
  // null = krok miary na start.
  step: MilestoneStep | null
  // „Pokaż ostatni” — ostatnia pozycja (stan na dziś) na liście.
  last: boolean
  // Kluby → Kluby: Polskie / Zagraniczne (`loc=pl|foreign`); przy innych miarach zawsze 'all'.
  loc: LocationFilter
  q: string
  sort: SortKey | null
  dir: KvSortDir
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const rawTab = params.get('tab')
  const tab: Tab = rawTab && (TABS as readonly string[]).includes(rawTab) ? (rawTab as Tab) : 'games'
  const rawShow = params.get('show')
  const show = measuresOf(tab).find((spec) => spec.key === rawShow)?.key ?? null
  const rawStep = Number(params.get('co'))
  const rawSort = params.get('sort')
  const sort = rawSort === 'n' || (rawSort === 'age' && PERSON_MEASURES.has(show ?? FIRST_MEASURE[tab])) ? rawSort : null
  const rawLoc = params.get('loc')
  const loc: LocationFilter = (show ?? FIRST_MEASURE[tab]) !== 'clubs' ? 'all' : rawLoc === 'pl' ? 'polish' : rawLoc === 'foreign' ? 'foreign' : 'all'
  return {
    ...readMatchFilters(params),
    tab,
    show: show === measuresOf(tab)[0].key ? null : show,
    step: isMilestoneStep(rawStep) ? rawStep : null,
    last: params.get('last') === '1',
    loc,
    q: params.get('q') ?? '',
    sort,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.tab !== 'games') params.set('tab', state.tab)
  if (state.show) params.set('show', state.show)
  if (state.step !== null) params.set('co', String(state.step))
  if (state.last) params.set('last', '1')
  if (state.loc !== 'all') params.set('loc', state.loc === 'polish' ? 'pl' : 'foreign')
  if (state.q.trim()) params.set('q', state.q.trim())
  writeMatchFilters(params, state)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Wiersze
// ---------------------------------------------------------------------------

type Flag = { name: string; fifa: string | null }

type PersonLike = { id: string; first_name: string | null; last_name: string | null; nickname: string | null; birth_date: string | null }

// Klub zawodnika z dnia meczu (Kluby → Z zagranicy, Gole z zagranicy): szary dopisek przy nazwisku, flaga kraju klubu
// w dniu meczu, dymek z miastem i krajem.
type ClubRef = { id: string; name: string; flag: Flag | null; title: string; source: MilestoneClub }

// Osoba w meczu, w którym pojawiła się pierwszy raz (flaga: drużyna trenera rywali, kraj sędziego w dniu meczu;
// `row` — występ piłkarza, do momentu wejścia na boisko; `club` — klub z dnia meczu).
type PersonRef = { person: PersonLike; flags: Flag[]; row?: PlayerRow; club?: ClubRef }

// Kto / co przy liczbie: osoba (odnośnik do strony), miejsce albo rywal, gol samobójczy rywala, brak w danych.
// Kartka przy ukaranym (Mecze → Żółte / Czerwone kartki): rodzaj i opis z minutą do dymku ikony.
type PersonCard = { kind: SummaryCard['kind']; title: string }

// Klub i kraj klubów (zakładka Kluby): `clubs` — kluby z ich zawodnikami w meczu (rozwinięcie), `search` — dawne
// i obecna nazwa klubu (wyszukiwanie: „CWKS” znajduje Legię).
type Subject =
  | { kind: 'person'; id: string; name: string; short: string; flags: Flag[]; age: PersonAge | null; card?: PersonCard; club?: ClubRef }
  | { kind: 'place'; name: string; note: string | null; flag: Flag | null; href: string | null; title: string | null; clubs?: readonly MilestoneClub[]; search?: string }
  | { kind: 'own'; title: string }
  | { kind: 'unknown'; title: string }

type Entry = {
  key: string
  // Numer: liczba (mecze, gole) albo numer pozycji — przy grupie ex aequo wspólny (pierwsze miejsce grupy).
  n: number
  // Miejsca z listy (1., co krok, ostatnie), które wypadają w tej pozycji (grupa: np. 500. w grupie z numerem 499.).
  places: number[]
  // Ostatnia pozycja w danych („Pokaż ostatni”).
  isLast: boolean
  match: PublicMatch
  // Kto / co: zwykle jeden; kilku nowych w jednym meczu — wszyscy, alfabetycznie. Pusta — sam mecz (Mecze, Zwycięstwa).
  subjects: Subject[]
  // Miejsca grupy ex aequo (499.–500.); null — jedna pozycja.
  range: { from: number; to: number } | null
  // Która jednostka w meczu (np. 2. gol Polski w meczu) — dopisek w dymku numeru.
  inMatch: number
  // Wiek jedynej osoby w dniu meczu (Ludzie); przy grupie — w rozwinięciu.
  age: PersonAge | null
  search: string
}

function personSubject(person: PersonLike, flags: Flag[], age: PersonAge | null, card?: PersonCard, club?: ClubRef): Subject {
  return { kind: 'person', id: person.id, name: displayName(person), short: shortDisplayName(person), flags, age, card, club }
}

// Dymek klubu: nazwa z dnia meczu (i dzisiejsza, gdy inna), miasto i kraj — z dnia meczu, a gdy dziś inny, także on
// („Lwów — w 1921 r. Polska, dziś Ukraina”).
function clubTitle(club: MilestoneClub, date: string): string {
  const then = club.country.name
  const now = club.club.countryName
  const differs = Boolean(then && now && then !== now)
  const country = differs ? `w ${date.slice(0, 4)} r. ${then}, dziś ${now}` : then ?? now ?? 'kraj nieznany'
  const name = club.name !== club.club.name ? `${club.name} — dziś ${club.club.name}` : club.name
  return [name, club.club.cityName ? `${club.club.cityName}${differs ? ' — ' : ', '}${country}` : country].join('\n')
}

function clubFlag(club: MilestoneClub): Flag | null {
  return club.country.fifa || club.country.name ? { name: club.country.name ?? '', fifa: club.country.fifa } : null
}

function clubRef(club: MilestoneClub, date: string): ClubRef {
  return { id: club.club.id, name: club.name, flag: clubFlag(club), title: clubTitle(club, date), source: club }
}

const playerNames = (club: MilestoneClub) => club.players.map((item) => shortDisplayName(item.player)).join(', ')

// Klub w wierszu: flaga kraju klubu w dniu meczu, nazwa z dnia meczu (odnośnik do strony klubu), szary dopisek —
// zawodnicy klubu w tym meczu.
function clubSubject(club: MilestoneClub, date: string): Subject {
  return {
    kind: 'place',
    name: club.name,
    note: playerNames(club),
    flag: clubFlag(club),
    href: `/clubs/${club.club.id}`,
    title: clubTitle(club, date),
    clubs: [club],
    search: club.club.searchNames.join(' '),
  }
}

// Kraj klubów w wierszu: kraj z dnia meczu, szary dopisek — kluby z tego kraju; w dymku kluby z zawodnikami.
function clubCountrySubject(entry: MilestoneClubCountry): Subject {
  const name = entry.country.name ?? '?'
  const today = [...new Set(entry.clubs.map((club) => club.club.countryName).filter((country): country is string => Boolean(country) && country !== name))]
  return {
    kind: 'place',
    name,
    note: entry.clubs.map((club) => club.name).join(', '),
    flag: { name, fifa: entry.country.fifa },
    href: null,
    title: [`${name} — kraj klubu w dniu meczu${today.length > 0 ? ` (dziś: ${today.join(', ')})` : ''}`, ...entry.clubs.map((club) => `${club.name}: ${playerNames(club)}`)].join('\n'),
    clubs: entry.clubs,
    search: entry.clubs.flatMap((club) => club.club.searchNames).join(' '),
  }
}

const CARD_KIND_LABELS: Record<SummaryCard['kind'], string> = { yellow: 'Żółta kartka', second: 'Druga żółta kartka', red: 'Czerwona kartka' }

// Ukarany N-tą kartką Polski: zawodnik z ikoną kartki (minuta w dymku); bez zawodnika w danych — „–”.
function cardSubject(card: SummaryCard | undefined): Subject {
  if (!card?.player) return { kind: 'unknown', title: 'Brak ukaranego w danych' }
  const label = CARD_KIND_LABELS[card.kind]
  return personSubject({ ...card.player, birth_date: null }, [], null, { kind: card.kind, title: card.minute !== null ? `${label} — ${formatGoalMinute(card)}` : label })
}

function CardIcon({ kind, className }: { kind: SummaryCard['kind']; className?: string }) {
  const Icon = kind === 'yellow' ? YellowCardIcon : kind === 'second' ? SecondYellowCardIcon : RedCardIcon
  return <Icon className={className} />
}

// Strzelec gola: Polski (Mecze → Gole) albo rywala (Rywale → Gole — z flagą drużyny rywala z dnia meczu).
function scorerSubject(scorer: TeamGoalScorer, hasData: boolean, conceded: boolean, match: PublicMatch): Subject {
  if (scorer === 'own') return { kind: 'own', title: conceded ? 'Gol samobójczy zawodnika Polski' : 'Gol samobójczy zawodnika rywala' }
  if (scorer) return personSubject(scorer, conceded ? opponentFlags(match) : [], null)
  return { kind: 'unknown', title: hasData ? 'Brak kolejności goli w danych tego meczu' : `Strzelec po nałożeniu migracji ${conceded ? '091' : '089'} (kolejność goli)` }
}

function opponentFlags(match: PublicMatch): Flag[] {
  return match.opponentCountryName ? [{ name: match.opponentCountryName, fifa: match.opponentCountryFifa }] : []
}

function subjectText(subject: Subject): string {
  if (subject.kind === 'person') return `${subject.name} ${subject.club?.name ?? ''}`
  if (subject.kind === 'place') return `${subject.name} ${subject.note ?? ''} ${subject.search ?? ''}`
  return subject.kind === 'own' ? 'samobójczy' : ''
}

function matchText(match: PublicMatch): string {
  return `${match.homeTeamName} ${match.awayTeamName} ${match.polandCoach ?? ''}`
}

function ageValue(age: PersonAge | null): number | null {
  return age ? age.years * 1000 + age.days : null
}

function compareEntries(key: SortKey, dir: KvSortDir) {
  const sign = dir === 'asc' ? 1 : -1
  return (a: Entry, b: Entry) => {
    if (key === 'age') {
      // Brak wieku (także grupa kilku osób) zawsze na końcu.
      const ageA = ageValue(a.age)
      const ageB = ageValue(b.age)
      if (ageA === null || ageB === null) {
        if (ageA !== null) return -1
        if (ageB !== null) return 1
      } else if (ageA !== ageB) return sign * (ageA - ageB)
      return b.n - a.n
    }
    return sign * (a.n - b.n)
  }
}

function pushTo(map: Map<number, PersonRef[]>, matchIdx: number, ref: PersonRef) {
  const list = map.get(matchIdx)
  if (list) list.push(ref)
  else map.set(matchIdx, [ref])
}

function sortedByName(map: Map<number, PersonRef[]>): Map<number, PersonRef[]> {
  for (const list of map.values()) list.sort((a, b) => comparePeopleByName(a.person, b.person))
  return map
}

// Jedna tura: wszyscy nowi w meczu o nieustalonej kolejności (alfabetycznie).
function singleRound(refs: readonly PersonRef[] | undefined): ReadonlyArray<ReadonlyArray<NewCandidate<PersonRef>>> {
  return refs && refs.length > 0 ? [refs.map((ref) => ({ key: ref.person.id, item: ref }))] : []
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

export type MilestonesData = { matches: readonly PublicMatch[]; referees: readonly PublicReferee[] }
export type MilestonesNeed = 'players' | 'rivalPlayers' | 'coaches' | 'summary' | 'clubs'

const NO_MATCHES: readonly PublicMatch[] = []
const NO_REFEREES: readonly PublicReferee[] = []

const MOBILE_YEAR = '3.25rem'

export default function PublicMilestonesV2({
  data,
  error,
  players,
  teamGoals,
  playersError,
  rivalPlayers,
  rivalTeamGoals,
  rivalPlayersError,
  coaches,
  coachesError,
  summaries,
  summariesError,
  playerClubs,
  clubsError,
  onNeed,
  initialSearch,
}: {
  data: MilestonesData | null
  error: string | null
  // Piłkarze Polski (reprezentanci, strzelcy, strzelcy goli reprezentacji) i trenerzy — pobierani dopiero, gdy są potrzebni.
  players: readonly PublicPlayer[] | null
  // Strzelcy goli Polski po kolei (migracja 089); null — brak tych danych.
  teamGoals: ReadonlyMap<number, readonly TeamGoalScorer[]> | null
  playersError: string | null
  // Piłkarze rywali (Rywale → Gole, Strzelcy rywali) i ich gole po kolei (migracja 091; null — brak tych danych).
  rivalPlayers: readonly PublicPlayer[] | null
  rivalTeamGoals: ReadonlyMap<number, readonly TeamGoalScorer[]> | null
  rivalPlayersError: string | null
  coaches: readonly PublicCoach[] | null
  coachesError: string | null
  // Podsumowania meczów (kartki po kolei, migracja 095) — Mecze → Żółte / Czerwone kartki.
  summaries: ReadonlyMap<number, MatchSummary> | null
  summariesError: string | null
  // Kluby reprezentantów z dnia meczu (zbiór player-clubs-poland) — zakładka Kluby (razem z piłkarzami Polski).
  playerClubs: PlayerClubs | null
  clubsError: string | null
  onNeed: (what: MilestonesNeed) => void
  initialSearch: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch))
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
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

  const tab = ui.tab
  const measure: Measure = ui.show ?? FIRST_MEASURE[tab]
  const step: MilestoneStep = ui.step ?? DEFAULT_STEPS[tab][measure] ?? 100
  const showLast = ui.last
  // Polskie / Zagraniczne — tylko przy mierze Kluby (parseUiState i zmiana miary zerują `loc`).
  const location: LocationFilter = ui.loc
  const baseSpec = measureSpec(tab, measure)
  const spec: MeasureSpec = location === 'all' ? baseSpec : { ...baseSpec, ...LOCATION_SPEC[location] }
  const isPersonal = PERSON_MEASURES.has(measure)
  // Mecze / Zwycięstwa: wiersz = sam mecz, obok trener i sędzia (pytanie testerów: kto prowadził, kto sędziował 100. mecz).
  const matchLayout = measure === 'matches' || measure === 'wins'

  const needsPlayers = measure === 'goals' || measure === 'players' || measure === 'scorers'
  const needsRivalPlayers = measure === 'conceded' || measure === 'rivalScorers'
  const needsCoaches = measure === 'coaches' || measure === 'rivalCoaches'
  const needsSummary = measure === 'yellows' || measure === 'reds'
  // Kluby: piłkarze Polski (występy, gole po kolei z 089) i ich kluby z dnia meczu.
  const needsClubs = tab === 'clubs'
  useEffect(() => {
    if (needsPlayers || needsClubs) onNeed('players')
    if (needsRivalPlayers) onNeed('rivalPlayers')
    if (needsCoaches) onNeed('coaches')
    if (needsSummary) onNeed('summary')
    if (needsClubs) onNeed('clubs')
  }, [needsPlayers, needsRivalPlayers, needsCoaches, needsSummary, needsClubs, onNeed])

  const catalog = data?.matches ?? NO_MATCHES
  const referees = data?.referees ?? NO_REFEREES
  const milestoneMatches = useMemo(() => catalog.filter(isMilestoneMatch).sort(compareMatchesChronologically), [catalog])
  // Prognoza: tempo z FORECAST_YEARS lat przed ostatnim meczem w danych (bez filtrów — data stanu danych).
  const anchor = milestoneMatches.length > 0 ? milestoneMatches[milestoneMatches.length - 1].date : null
  const windowStart = anchor ? forecastWindowStart(anchor) : null

  // --- Filtry: numeracja w zakresie wszystkich poza Okresem, lista — także w Okresie ---

  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp]
  )
  const filterOptions = useMemo(() => buildMatchFilterOptions(milestoneMatches, filters, 'poland'), [milestoneMatches, filters])
  const inSequence = useMemo(() => allowedMatches(catalog, { ...filters, from: '', to: '' }, 'poland'), [catalog, filters])
  const shown = useMemo(() => allowedMatches(catalog, filters, 'poland'), [catalog, filters])
  const sequence = useMemo(() => milestoneMatches.filter((match) => inSequence[match.idx] === 1), [milestoneMatches, inSequence])

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(milestoneMatches, level, id))
  }

  const refereeByMatch = useMemo(() => {
    const byMatch = new Map<number, PublicReferee>()
    for (const referee of referees) for (const row of referee.rows) byMatch.set(row.match.idx, referee)
    return byMatch
  }, [referees])

  // --- Osoby w każdym meczu (kandydaci na „nowych”), alfabetycznie ---

  const playersByMatch = useMemo(() => {
    if (!players) return null
    const debuts = new Map<number, PersonRef[]>()
    const scorers = new Map<number, PersonRef[]>()
    for (const player of players) {
      if (!player.has_represented_poland) continue
      for (const row of player.rows) {
        if (!row.isPolandPlayer || !row.played) continue
        pushTo(debuts, row.match.idx, { person: player, flags: [], row })
        if (row.goals > 0) pushTo(scorers, row.match.idx, { person: player, flags: [] })
      }
    }
    return { debuts: sortedByName(debuts), scorers: sortedByName(scorers) }
  }, [players])

  // Strzelcy rywali w każdym meczu (gole przeciw Polsce; flaga — drużyna rywala z dnia meczu).
  const rivalScorersByMatch = useMemo(() => {
    if (!rivalPlayers) return null
    const byMatch = new Map<number, PersonRef[]>()
    for (const player of rivalPlayers) {
      for (const row of player.rows) {
        if (row.isPolandPlayer || row.goals === 0) continue
        pushTo(byMatch, row.match.idx, { person: player, flags: opponentFlags(row.match) })
      }
    }
    return sortedByName(byMatch)
  }, [rivalPlayers])

  const coachesByMatch = useMemo(() => {
    if (!coaches) return null
    const poland = new Map<number, PersonRef[]>()
    const rivals = new Map<number, PersonRef[]>()
    for (const coach of coaches) {
      for (const row of coach.rows) {
        // Trenerzy Polski — także w zastępstwie (numer jak na karcie Trenerzy: pierwszy mecz na ławce Polski).
        if (row.isPoland) pushTo(poland, row.match.idx, { person: coach, flags: [] })
        else {
          pushTo(rivals, row.match.idx, { person: coach, flags: opponentFlags(row.match) })
        }
      }
    }
    return { poland: sortedByName(poland), rivals: sortedByName(rivals) }
  }, [coaches])

  // Kluby reprezentantów w każdym meczu i zawodnicy klubów zagranicznych (kandydaci na „Z zagranicy”, alfabetycznie).
  const clubData = useMemo(() => {
    if (!players || !playerClubs) return null
    const clubs = milestoneClubsByMatch(players, playerClubs)
    const foreign = new Map<number, PersonRef[]>()
    for (const [matchIdx, list] of clubs) {
      for (const club of list) {
        if (club.location !== 'foreign') continue
        for (const { player, row } of club.players) pushTo(foreign, matchIdx, { person: player, flags: [], row, club: clubRef(club, row.match.date) })
      }
    }
    return { clubs, foreign: sortedByName(foreign) }
  }, [players, playerClubs])

  const refereesByMatch = useMemo(() => {
    const byMatch = new Map<number, PersonRef[]>()
    for (const referee of referees) {
      const represented = referee.represented_country_names.map((name, index) => ({ name, fifa: referee.represented_country_fifa_codes[index] ?? null }))
      for (const row of referee.rows) pushTo(byMatch, row.match.idx, { person: referee, flags: row.country ? [row.country] : represented })
    }
    return sortedByName(byMatch)
  }, [referees])

  // --- Okrągłe liczby ---

  // `recent` — ile przybyło w oknie prognozy (mecze po `windowStart`), w zakresie filtrów numeracji.
  type Computed = { entries: Entry[]; total: number; recent: number } | null

  const computed = useMemo<Computed>(() => {
    if (!data) return null
    const entries: Entry[] = []

    if (measure === 'matches' || measure === 'wins' || measure === 'goals' || measure === 'conceded' || measure === 'yellows' || measure === 'reds' || measure === 'foreignGoals') {
      if (measure === 'goals' && !players) return null
      if (measure === 'conceded' && !rivalPlayers) return null
      if ((measure === 'yellows' || measure === 'reds') && !summaries) return null
      if (measure === 'foreignGoals' && !clubData) return null
      const conceded = measure === 'conceded'
      const goalsIn = (match: PublicMatch) => goalsOfSide(match, conceded ? otherSide(match.polandSide) : match.polandSide)
      const scorersOf = conceded ? rivalTeamGoals : teamGoals
      // Kartki Polski po kolei w meczu (żółte z drugą żółtą, czerwone z drugą żółtą; od 1970 r.).
      const cardColor: CardColor | null = measure === 'yellows' ? 'yellow' : measure === 'reds' ? 'red' : null
      const cardsIn = (match: PublicMatch) => (cardColor ? polandCardsOf(match, summaries?.get(match.idx), cardColor) : [])
      // Gole z zagranicy po kolei w meczu (kolejność goli z 089, gdy zgadza się z golami zawodników).
      const foreignGoals = new Map<number, ForeignGoal[]>()
      const foreignGoalsIn = (match: PublicMatch): ForeignGoal[] => {
        if (!clubData) return []
        let list = foreignGoals.get(match.idx)
        if (!list) {
          list = foreignGoalsInMatch(clubData.clubs.get(match.idx) ?? [], teamGoalScorers(teamGoals, match, goalsOfSide(match, match.polandSide)))
          foreignGoals.set(match.idx, list)
        }
        return list
      }
      const unitsOf = (match: PublicMatch) =>
        measure === 'matches' ? 1
          : measure === 'wins' ? (outcomeForSide(match, match.polandSide) === 'W' ? 1 : 0)
            : cardColor ? cardsIn(match).length
              : measure === 'foreignGoals' ? foreignGoalsIn(match).length
                : goalsIn(match)
      const counted = countMilestones(sequence, (match) => match, unitsOf, step)
      const list = counted.milestones.map((milestone) => ({ ...milestone, isLast: milestone.n === counted.total }))
      if (showLast && counted.last && !list.some((milestone) => milestone.isLast)) list.push({ ...counted.last, isLast: true })
      for (const milestone of list) {
        const { match } = milestone
        const foreignGoal = measure === 'foreignGoals' ? foreignGoalsIn(match)[milestone.inMatch - 1] : undefined
        const subjects = measure === 'goals' || conceded
          ? [scorerSubject(teamGoalScorer(scorersOf, match, milestone.inMatch, goalsIn(match)), scorersOf !== null, conceded, match)]
          : cardColor
            ? [cardSubject(cardsIn(match)[milestone.inMatch - 1])]
            : foreignGoal
              ? [personSubject(foreignGoal.scorer.player, [], null, undefined, clubRef(foreignGoal.club, match.date))]
              : []
        const referee = refereeByMatch.get(match.idx)
        entries.push({
          key: `${milestone.n}`,
          n: milestone.n,
          places: [milestone.n],
          isLast: showLast && milestone.isLast,
          match,
          subjects,
          range: null,
          inMatch: milestone.inMatch,
          age: null,
          search: normalizeText(`${subjects.map(subjectText).join(' ')} ${matchText(match)} ${referee ? displayName(referee) : ''}`),
        })
      }
      const recent = windowStart ? sequence.reduce((sum, match) => sum + (match.date > windowStart ? unitsOf(match) : 0), 0) : 0
      return { entries: entries.filter((entry) => shown[entry.match.idx] === 1), total: counted.total, recent }
    }

    // Kolejni nowi: osoby albo reprezentacje i miejsca.
    const placeKeyOf = (match: PublicMatch): string | null =>
      measure === 'rivals' ? opponentKeyOf(match) : measure === 'stadiums' ? match.venueStadiumId : measure === 'cities' ? match.venueCityId : match.venueCountryId

    let roundsOf: ((match: PublicMatch, isNew: (key: string) => boolean) => ReadonlyArray<ReadonlyArray<NewCandidate<PersonRef | MilestoneClub | MilestoneClubCountry | string>>>) | null = null
    if (measure === 'clubs' || measure === 'clubCountries' || measure === 'foreignPlayers') {
      if (!clubData) return null
      if (measure === 'clubs') {
        // Nowe kluby jednego meczu — jedna tura (jeden numer), alfabetycznie; z Polskie / Zagraniczne — tylko te kluby.
        roundsOf = (match) => {
          const clubs = (clubData.clubs.get(match.idx) ?? []).filter((club) => location === 'all' || club.location === location)
          return clubs.length > 0 ? [clubs.map((club) => ({ key: club.club.id, item: club }))] : []
        }
      } else if (measure === 'clubCountries') {
        roundsOf = (match) => {
          const countries = milestoneClubCountries(clubData.clubs.get(match.idx) ?? [])
          return countries.length > 0 ? [countries.map((country) => ({ key: country.key, item: country }))] : []
        }
      } else {
        // Jak Reprezentanci: moment wejścia na boisko wśród nowych (lib/public/players/debuts.ts).
        roundsOf = (match, isNew) => {
          const fresh = (clubData.foreign.get(match.idx) ?? []).filter((ref) => isNew(ref.person.id) && ref.row)
          return groupByEntry(fresh, (ref) => ref.row as PlayerRow).map((group) => group.map((ref) => ({ key: ref.person.id, item: ref })))
        }
      }
    } else if (measure === 'players') {
      if (!playersByMatch) return null
      // Moment wejścia jak w Debiutach (lib/public/players/debuts.ts) — wśród nowych w zakresie filtrów.
      roundsOf = (match, isNew) => {
        const fresh = (playersByMatch.debuts.get(match.idx) ?? []).filter((ref) => isNew(ref.person.id) && ref.row)
        return groupByEntry(fresh, (ref) => ref.row as PlayerRow).map((group) => group.map((ref) => ({ key: ref.person.id, item: ref })))
      }
    } else if (measure === 'scorers') {
      if (!playersByMatch) return null
      // Strzelcy przy znanej kolejności goli (migracja 089) — tura na gol; potem (albo bez tych danych) reszta strzelców
      // meczu jedną turą.
      roundsOf = (match) => {
        const ordered = teamGoalScorers(teamGoals, match, goalsOfSide(match, match.polandSide)) ?? []
        const rounds: Array<ReadonlyArray<NewCandidate<PersonRef>>> = []
        for (const scorer of ordered) if (scorer && scorer !== 'own') rounds.push([{ key: scorer.id, item: { person: scorer, flags: [] } }])
        return [...rounds, ...singleRound(playersByMatch.scorers.get(match.idx))]
      }
    } else if (measure === 'rivalScorers') {
      if (!rivalScorersByMatch) return null
      // Jak Strzelcy, po stronie rywala (kolejność goli z migracji 091).
      roundsOf = (match) => {
        const ordered = teamGoalScorers(rivalTeamGoals, match, goalsOfSide(match, otherSide(match.polandSide))) ?? []
        const rounds: Array<ReadonlyArray<NewCandidate<PersonRef>>> = []
        for (const scorer of ordered) if (scorer && scorer !== 'own') rounds.push([{ key: scorer.id, item: { person: scorer, flags: opponentFlags(match) } }])
        return [...rounds, ...singleRound(rivalScorersByMatch.get(match.idx))]
      }
    } else if (measure === 'coaches' || measure === 'rivalCoaches') {
      if (!coachesByMatch) return null
      const byMatch = measure === 'coaches' ? coachesByMatch.poland : coachesByMatch.rivals
      roundsOf = (match) => singleRound(byMatch.get(match.idx))
    } else if (measure === 'referees') {
      roundsOf = (match) => singleRound(refereesByMatch.get(match.idx))
    } else {
      roundsOf = (match) => {
        const key = placeKeyOf(match)
        return key ? [[{ key, item: key }]] : []
      }
    }

    const counted = countNewGroups(sequence, roundsOf, step)
    // Wiersz = grupa (numer ex aequo); miejsca z listy, które w niej wypadają — w dymku.
    const list = counted.milestones.map((milestone) => ({ ...milestone, isLast: counted.last !== null && milestone.group === counted.last.group }))
    if (showLast && counted.last && !list.some((milestone) => milestone.isLast)) list.push({ ...counted.last, isLast: true })

    for (const { places, group, isLast } of list) {
      const { match } = group
      let subjects: Subject[]
      let age: PersonAge | null = null
      if (isPersonal) {
        subjects = (group.items as PersonRef[]).map((ref) => personSubject(ref.person, ref.flags, ageOn(ref.person.birth_date, match.date), undefined, ref.club))
        if (subjects.length === 1 && subjects[0].kind === 'person') age = subjects[0].age
      } else if (measure === 'clubs') {
        subjects = (group.items as MilestoneClub[]).map((club) => clubSubject(club, match.date))
      } else if (measure === 'clubCountries') {
        subjects = (group.items as MilestoneClubCountry[]).map(clubCountrySubject)
      } else {
        const key = group.items[0] as string
        subjects = [placeSubject(match, key)]
      }
      entries.push({
        key: `${group.from}`,
        n: group.from,
        places,
        isLast: showLast && isLast,
        match,
        subjects,
        range: group.items.length > 1 ? { from: group.from, to: group.to } : null,
        inMatch: 1,
        age,
        search: normalizeText(`${subjects.map(subjectText).join(' ')} ${matchText(match)}`),
      })
    }
    // Nowi w oknie prognozy = wszyscy minus ci sprzed okna (to samo liczenie na meczach do `windowStart`).
    const before = windowStart ? countNewGroups(sequence.filter((match) => match.date <= windowStart), roundsOf, step).total : counted.total
    return { entries: entries.filter((entry) => shown[entry.match.idx] === 1), total: counted.total, recent: counted.total - before }

    function placeSubject(match: PublicMatch, key: string): Subject {
      if (measure === 'rivals') {
        const successor = match.opponentSuccessorName && match.opponentSuccessorName !== match.opponentCountryName ? match.opponentSuccessorName : null
        return {
          kind: 'place',
          name: match.opponentCountryName ?? '?',
          note: successor ? `dziś ${successor}` : null,
          flag: { name: match.opponentCountryName ?? '', fifa: match.opponentCountryFifa },
          href: `/countries/${key}`,
          title: successor ? `Mecze z tym krajem liczone razem z następcą: ${successor}` : null,
        }
      }
      const flag = { name: match.venueCountryName ?? '', fifa: match.venueCountryFifa }
      if (measure === 'stadiums') return { kind: 'place', name: match.venueStadiumName ?? '?', note: match.venueCityName, flag, href: null, title: null }
      if (measure === 'cities') return { kind: 'place', name: match.venueCityName ?? '?', note: null, flag, href: `/cities/${key}`, title: null }
      return { kind: 'place', name: match.venueCountryName ?? '?', note: null, flag, href: null, title: null }
    }
  }, [data, measure, step, showLast, location, sequence, windowStart, shown, players, teamGoals, rivalPlayers, rivalTeamGoals, summaries, refereeByMatch, playersByMatch, rivalScorersByMatch, coachesByMatch, refereesByMatch, clubData, isPersonal])

  // --- Wyszukiwanie i sortowanie ---

  const query = normalizeText(ui.q.trim())
  const sortKey: SortKey = ui.sort ?? 'n'
  const sortDir: KvSortDir = ui.sort ? ui.dir : firstDir(sortKey)

  const entries = useMemo(() => {
    if (!computed) return []
    const filtered = query ? computed.entries.filter((entry) => entry.search.includes(query)) : computed.entries
    return [...filtered].sort(compareEntries(sortKey, sortDir))
  }, [computed, query, sortKey, sortDir])

  // Dwa stany: nowa kolumna = kierunek na start tej kolumny, kolejne kliknięcia = odwrócenie. Stan domyślny nie trafia do URL.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? firstDir(key) : sortDir === 'desc' ? 'asc' : 'desc'
    if (key === 'n' && nextDir === firstDir(key)) update({ sort: null, dir: 'desc' })
    else update({ sort: key, dir: nextDir })
  }

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0)

  // -------------------------------------------------------------------------
  // Render: komórki
  // -------------------------------------------------------------------------

  function tieText(entry: Entry): string {
    if (!entry.range) return ''
    const count = entry.range.to - entry.range.from + 1
    const moment = TIE_MOMENT[measure]
    return `Numer ${formatNumber(entry.n)}. ex aequo: ${count} ${pluralPl(count, ...spec.words)}${moment ? ` (${moment})` : ''} — miejsca ${formatNumber(entry.range.from)}.–${formatNumber(entry.range.to)}.`
  }

  function numberTitle(entry: Entry): string {
    const lines = [`${formatNumber(entry.n)}. ${spec.unit} ${spec.of}${entry.range ? ' (ex aequo)' : ''}`]
    if (measure === 'goals') lines.push(`${entry.inMatch}. gol Polski w tym meczu`)
    if (measure === 'conceded') lines.push(`${entry.inMatch}. gol stracony w tym meczu`)
    if (measure === 'yellows' || measure === 'reds') lines.push(`${entry.inMatch}. ${spec.unit} Polski w tym meczu`)
    if (measure === 'foreignGoals') lines.push(`${entry.inMatch}. gol zawodnika klubu zagranicznego w tym meczu`)
    if (entry.range) {
      lines.push(tieText(entry))
      const inside = entry.places.filter((place) => place !== entry.n)
      if (inside.length > 0) lines.push(`W tej grupie wypada ${inside.map((place) => `${formatNumber(place)}.`).join(' i ')} miejsce`)
    }
    if (entry.isLast) {
      const label = lastLabel(spec)
      lines.push(`${label.charAt(0).toUpperCase()}${label.slice(1)} w danych — stan na dziś`)
    }
    return lines.join('\n')
  }

  function numberCell(entry: Entry) {
    return (
      <span className="flex min-w-0 items-baseline gap-1.5" data-tooltip={numberTitle(entry)}>
        <span className="w-[3.25rem] shrink-0 text-right text-[16px] font-bold tabular-nums max-md:w-auto">{formatNumber(entry.n)}.</span>
        <span className="truncate text-[12px] font-semibold text-[var(--kv-text-muted)] max-md:hidden">
          {entry.isLast ? lastLabel(spec) : entry.range ? 'ex aequo' : spec.short ?? spec.unit}
        </span>
      </span>
    )
  }

  // „+X” przy grupie kilku nowych w jednym meczu: rozwija wiersz z listą wszystkich (alfabetycznie).
  function moreButton(entry: Entry, open: boolean, toggle: () => void) {
    const others = entry.subjects.length - 1
    return (
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? 'Zwiń listę' : `Pokaż wszystkich (${entry.subjects.length}) alfabetycznie`}
        onClick={(event) => {
          event.stopPropagation()
          toggle()
        }}
        className="shrink-0 rounded-md px-1.5 py-0.5 text-[15px] font-bold text-[var(--kv-green-bright)] hover:underline"
        data-tooltip-info={`${tieText(entry)} Rozwiń: wszyscy alfabetycznie`}
      >
        {open ? '−' : `+${others}`}
      </button>
    )
  }

  function subjectCell(entry: Entry, open: boolean, toggle: () => void) {
    const subject = entry.subjects[0]
    if (!subject) return <span />
    const group = entry.subjects.length > 1
    const end = group ? moreButton(entry, open, toggle) : <KvExpandChevron open={open} />
    if (subject.kind === 'person') {
      // Z dopiskiem klubu: nazwisko się nie skraca, dopóki mieści się w kolumnie — skraca się dopisek.
      return (
        <span className="flex min-w-0 items-center gap-2">
          <SmartPrefetchLink
            href={`/people/${subject.id}`}
            onClick={(event) => event.stopPropagation()}
            className={`kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)] ${subject.club ? 'md:max-w-[calc(100%-3.5rem)] md:shrink-0' : ''}`}
          >
            <span className="md:hidden">{subject.short}</span>
            <span className="max-md:hidden">{subject.name}</span>
          </SmartPrefetchLink>
          {subject.flags.map((flag) => (
            <CountryFlag key={flag.name} fifaCode={flag.fifa} countryName={flag.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
          ))}
          {subject.card ? (
            <span className="inline-flex shrink-0" data-tooltip={subject.card.title}>
              <CardIcon kind={subject.card.kind} className="-mx-0.5 h-4 w-4" />
            </span>
          ) : null}
          {subject.club ? (
            <span className="flex min-w-0 items-center gap-1.5 max-md:hidden" data-tooltip={subject.club.title}>
              {subject.club.flag ? <CountryFlag fifaCode={subject.club.flag.fifa} countryName={subject.club.flag.name} tooltip={subject.club.title} glossy className="h-[12px] w-[18px] shrink-0" /> : null}
              <span className="min-w-0 truncate text-[13px] font-semibold text-[var(--kv-text-muted)]">{subject.club.name}</span>
            </span>
          ) : null}
          {end}
        </span>
      )
    }
    if (subject.kind === 'place') {
      // Klub / kraj klubów z dopiskiem (zawodnicy, kluby): nazwa się nie skraca, dopóki mieści się w kolumnie.
      const keepName = subject.clubs && subject.note ? 'md:max-w-[calc(100%-5rem)] md:shrink-0' : ''
      const name = subject.href ? (
        <SmartPrefetchLink href={subject.href} onClick={(event) => event.stopPropagation()} className={`truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)] ${keepName}`}>
          {subject.name}
        </SmartPrefetchLink>
      ) : (
        <span className={`truncate text-[16px] font-bold ${keepName}`}>{subject.name}</span>
      )
      return (
        <span className="flex min-w-0 items-center gap-2" data-tooltip={subject.title ?? undefined}>
          {subject.flag ? <CountryFlag fifaCode={subject.flag.fifa} countryName={subject.flag.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" /> : null}
          {name}
          {subject.note ? <span className="min-w-0 truncate text-[13px] font-semibold text-[var(--kv-text-muted)] max-md:hidden">{subject.note}</span> : null}
          {end}
        </span>
      )
    }
    if (subject.kind === 'own') {
      return (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[15px] font-semibold text-[var(--kv-text-muted)]" data-tooltip={subject.title}>samobójczy</span>
          {end}
        </span>
      )
    }
    return (
      <span className="flex min-w-0 items-center gap-2">
        <span className="text-[15px] text-[var(--kv-text-subtle)]" data-tooltip={subject.title}>–</span>
        {end}
      </span>
    )
  }

  // Mecz w wierszu (komputer): data · drużyny · wynik z flagami (ramka — wynik Polski). Komórka wypełnia kolumnę
  // (flex-1), drużyny zajmują resztę — wynik i flagi w każdym wierszu w tym samym miejscu.
  function matchCell(match: PublicMatch) {
    return (
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <span className="kv-chip inline-flex w-fit shrink-0 items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
        <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{match.homeTeamName} – {match.awayTeamName}</span>
        <KvScoreWithFlags match={match} outcome={outcomeForSide(match, match.polandSide)} />
      </span>
    )
  }

  function refereeOf(match: PublicMatch): ReactNode {
    const referee = refereeByMatch.get(match.idx)
    if (!referee) return <span className="text-[var(--kv-text-subtle)]">–</span>
    return (
      <SmartPrefetchLink href={`/people/${referee.id}`} onClick={(event) => event.stopPropagation()} className="truncate hover:text-[var(--kv-green-bright)]">
        {displayName(referee)}
      </SmartPrefetchLink>
    )
  }

  // Grupa ex aequo: wspólny numer, miejsca i wszyscy alfabetycznie (z wiekiem w dniu meczu).
  function groupList(entry: Entry) {
    if (!entry.range) return null
    return (
      <div className="border-b border-[var(--kv-row-border)]">
        <div className="px-3 pb-1 pt-2 text-[13px] text-[var(--kv-text-muted)] md:px-4">
          {tieText(entry)}; alfabetycznie.
        </div>
        {entry.subjects.map((subject) =>
          subject.kind === 'person' ? (
            <div key={subject.id} className="kv-row flex min-w-0 items-center gap-2 px-3 py-1.5 md:px-4">
              <SmartPrefetchLink href={`/people/${subject.id}`} className="kv-name truncate text-[15px] font-bold hover:text-[var(--kv-green-bright)]">
                {subject.name}
              </SmartPrefetchLink>
              {subject.flags.map((flag) => (
                <CountryFlag key={flag.name} fifaCode={flag.fifa} countryName={flag.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
              ))}
              {subject.club ? (
                <span className="flex min-w-0 items-center gap-1.5" data-tooltip={subject.club.title}>
                  {subject.club.flag ? <CountryFlag fifaCode={subject.club.flag.fifa} countryName={subject.club.flag.name} tooltip={subject.club.title} glossy className="h-[12px] w-[18px] shrink-0" /> : null}
                  <SmartPrefetchLink href={`/clubs/${subject.club.id}`} className="min-w-0 truncate text-[13px] font-semibold text-[var(--kv-text-muted)] hover:text-[var(--kv-green-bright)]">
                    {subject.club.name}
                  </SmartPrefetchLink>
                </span>
              ) : null}
              <span className="ml-auto shrink-0 text-[13px] tabular-nums text-[var(--kv-text-muted)]">{subject.age ? formatAge(subject.age) : ''}</span>
            </div>
          ) : null
        )}
      </div>
    )
  }

  // Klub w rozwinięciu (jak Kluby → Skład): flaga kraju klubu w dniu meczu, nazwa z dnia meczu (odnośnik do strony
  // klubu), liczba zawodników i zawodnicy w meczu (1. skład, potem wchodzący ▲) z golami.
  function clubLine(club: MilestoneClub, match: PublicMatch, nested: boolean) {
    const subs = club.players.filter((item) => !item.row.isStarting).length
    const goals = club.players.reduce((sum, item) => sum + item.row.goals, 0)
    const countTitle = `${club.players.length} ${pluralPl(club.players.length, 'zawodnik', 'zawodnicy', 'zawodników')} na boisku: ${club.players.length - subs} w 1. składzie${subs > 0 ? `, ${subs} z ławki` : ''}${goals > 0 ? `; gole: ${goals}` : ''}`
    const flag = clubFlag(club)
    return (
      <div key={club.club.id} className={`grid gap-x-3 py-1 md:grid-cols-[minmax(12rem,16rem)_minmax(0,1fr)] md:py-0.5 ${nested ? 'pl-[26px]' : ''}`}>
        <span className="flex min-w-0 items-center gap-2">
          {flag ? <CountryFlag fifaCode={flag.fifa} countryName={flag.name} tooltip={clubTitle(club, match.date)} glossy className="h-[12px] w-[18px] shrink-0" /> : <span className="w-[18px] shrink-0" />}
          <SmartPrefetchLink href={`/clubs/${club.club.id}`} className="min-w-0 truncate font-bold text-[var(--kv-text)] hover:text-[var(--kv-green-bright)]" data-tooltip={clubTitle(club, match.date)}>
            {club.name}
          </SmartPrefetchLink>
          <span className="shrink-0 font-bold tabular-nums text-[var(--kv-text-muted)]" data-tooltip={countTitle}>{club.players.length}</span>
        </span>
        <span className="min-w-0 pl-[26px] md:pl-0">
          <SquadPlayerList players={club.players} basePath="/people" />
        </span>
      </div>
    )
  }

  // Kluby / Kraje klubów: kluby z zawodnikami w meczu (kraje — z klubami tego kraju); grupa ex aequo — wszystkie
  // alfabetycznie, z numerem i miejscami grupy.
  function clubsDetails(entry: Entry, places: ReadonlyArray<Extract<Subject, { kind: 'place' }>>) {
    return (
      <div className="border-b border-[var(--kv-row-border)] px-3 py-2 text-[14px] md:px-4">
        {entry.range ? <div className="pb-1 text-[13px] text-[var(--kv-text-muted)]">{tieText(entry)}; alfabetycznie.</div> : null}
        {places.map((place) =>
          measure === 'clubCountries' ? (
            <div key={place.name} className="py-0.5">
              <div className="flex min-w-0 items-center gap-2 py-0.5 font-bold" data-tooltip={place.title ?? undefined}>
                {place.flag ? <CountryFlag fifaCode={place.flag.fifa} countryName={place.flag.name} glossy className="h-[12px] w-[18px] shrink-0" /> : null}
                <span className="truncate">{place.name}</span>
              </div>
              {(place.clubs ?? []).map((club) => clubLine(club, entry.match, true))}
            </div>
          ) : (
            <Fragment key={place.clubs?.[0]?.club.id ?? place.name}>{(place.clubs ?? []).map((club) => clubLine(club, entry.match, false))}</Fragment>
          )
        )}
      </div>
    )
  }

  function expansion(entry: Entry) {
    const items: Array<[string, ReactNode]> = []
    if (matchLayout) {
      items.push(['Trener', entry.match.polandCoach ?? '–'])
      items.push(['Sędzia', refereeOf(entry.match)])
    }
    if (entry.age) items.push(['Wiek', formatAge(entry.age)])
    const first = entry.subjects[0]
    if (first?.kind === 'person' && first.card) items.push(['Kartka', first.card.title])

    const phoneSummary = items.length > 0 ? (
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] md:hidden">
        {items.map(([label, value]) => (
          <span key={label} className="inline-flex min-w-0 items-center gap-1 text-[var(--kv-text-muted)]">
            {label}
            <span className="min-w-0 truncate font-bold text-[var(--kv-text)]">{value}</span>
          </span>
        ))}
      </div>
    ) : null
    const single = entry.subjects.length === 1 ? entry.subjects[0] : null
    let footer: ReactNode
    if (single?.kind === 'person') footer = <KvExpansionLink href={`/people/${single.id}`}>{PERSON_PAGE[measure] ?? 'Strona osoby'}</KvExpansionLink>
    else if (single?.kind === 'place' && single.href) footer = <KvExpansionLink href={single.href}>{measure === 'rivals' ? 'Strona kraju' : measure === 'clubs' ? 'Strona klubu' : 'Strona miasta'}</KvExpansionLink>
    const clubPlaces = entry.subjects.filter((subject): subject is Extract<Subject, { kind: 'place' }> => subject.kind === 'place' && Boolean(subject.clubs))
    // Z zagranicy / Gole z zagranicy (jedna osoba): klub z dnia meczu i jego zawodnicy w tym meczu.
    const personClub = single?.kind === 'person' && single.club ? (
      <div className="border-b border-[var(--kv-row-border)] px-3 py-2 text-[14px] md:px-4">{clubLine(single.club.source, entry.match, false)}</div>
    ) : null
    return (
      <KvExpansion
        items={[entry.match]}
        itemKey={(match) => match.id}
        renderItem={(match) => <KvMatchLine match={match} score={<KvScoreWithFlags match={match} outcome={outcomeForSide(match, match.polandSide)} />} cell={null} />}
        summary={
          <>
            {phoneSummary}
            {personClub}
            {clubPlaces.length > 0 ? clubsDetails(entry, clubPlaces) : groupList(entry)}
          </>
        }
        footer={footer}
      />
    )
  }

  // -------------------------------------------------------------------------
  // Render: tabela
  // -------------------------------------------------------------------------

  const ROW_CLASS = `kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4`

  function toggleRow(key: string) {
    setExpandedKey((current) => (current === key ? null : key))
  }

  function rowProps(key: string) {
    return {
      role: 'button',
      tabIndex: 0,
      'aria-expanded': expandedKey === key,
      onClick: () => toggleRow(key),
      onKeyDown: (event: KeyboardEvent) => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          toggleRow(key)
        }
      },
    } as const
  }

  const headSort = (key: string) => changeSort(key as SortKey)

  function renderList() {
    if (!computed) {
      const loadError = needsClubs ? playersError ?? clubsError : needsPlayers ? playersError : needsRivalPlayers ? rivalPlayersError : needsCoaches ? coachesError : needsSummary ? summariesError : error
      if (loadError) return <KvPanelMessage>{`Nie udało się wczytać danych (${loadError}). Odśwież stronę.`}</KvPanelMessage>
      return <KvPanelMessage>{needsClubs ? 'Wczytywanie klubów…' : needsPlayers ? 'Wczytywanie piłkarzy…' : needsRivalPlayers ? 'Wczytywanie piłkarzy rywali…' : needsCoaches ? 'Wczytywanie trenerów…' : needsSummary ? 'Wczytywanie kartek…' : 'Wczytywanie…'}</KvPanelMessage>
    }
    // Kartki: filtry kończą się przed 1970 r. — wyjaśnienie zamiast „Brak pozycji” (zasada wszystkich kart).
    if (needsSummary && !query && !anyCardMatch(milestoneMatches, shown)) return <KvPanelMessage>{NO_CARD_MATCHES_MESSAGE}</KvPanelMessage>
    if (entries.length === 0) {
      return (
        <KvPanelMessage>
          {query
            ? 'Brak pozycji pasujących do wyszukiwania.'
            : step > MILESTONE_STEPS[0]
              ? `Brak pozycji co ${step} w zakresie filtrów — wybierz mniejszy krok w „Co ile” albo zaznacz „Pokaż ${lastWord(spec)}”.`
              : `Brak pozycji w zakresie filtrów${showLast ? '' : ` — zaznacz „Pokaż ${lastWord(spec)}” w „Co ile”`}.`}
        </KvPanelMessage>
      )
    }

    const numberColumn: KvHeadColumn = { key: 'n', label: 'Nr', title: `Która to pozycja: ${spec.title.charAt(0).toLowerCase()}${spec.title.slice(1)}. Numer liczony w zakresie filtrów Rozgrywki, Rywal i Miejsce, od pierwszego meczu w danych — Okres tylko zawęża listę`, filters: 'applied' }
    // Kolumny bez sortowania (kolejność meczów = kolejność numerów) — ten sam nagłówek co sortowane, w jednej linii z „Nr”.
    const matchColumn: KvHeadColumn = {
      key: 'match',
      label: 'Mecz',
      title: measure === 'goals' || measure === 'conceded' || measure === 'foreignGoals' || needsSummary ? 'Mecz, w którym padła liczba (data, drużyny, wynik)' : 'Mecz, w którym pozycja pojawiła się pierwszy raz (data, drużyny, wynik)',
      sortable: false,
      filters: 'applied',
    }
    const coachColumn: KvHeadColumn = { key: 'coach', label: 'Trener', title: 'Trener (trenerzy) Polski w tym meczu', sortable: false }
    const refereeColumn: KvHeadColumn = { key: 'referee', label: 'Sędzia', title: 'Sędzia główny meczu', sortable: false }
    const yearColumn: KvHeadColumn = { key: 'year', label: 'Rok', title: 'Rok meczu', width: MOBILE_YEAR, sortable: false }
    const ageColumn: KvHeadColumn = { key: 'age', label: 'Wiek', title: 'Wiek w dniu meczu, w którym osoba pojawiła się pierwszy raz (kilka osób — w rozwinięciu)', width: '6.5rem', filters: 'applied' }
    const withAge = isPersonal

    // Komputer: Nr | Mecz | Trener | Sędzia (Mecze, Zwycięstwa) albo Nr | Kto / co | Mecz (| Wiek — Ludzie).
    // Telefon: Nr | Kto / co (albo drużyny) | Rok.
    const desktop = matchLayout
      ? '7.5rem minmax(22rem,1fr) minmax(9rem,13rem) minmax(9rem,13rem)'
      : `7.5rem minmax(${withAge ? 13 : 11}rem,1fr) minmax(22rem,1.35fr)${withAge ? ' 6.5rem' : ''}`
    const gridStyle = kvGridStyle(desktop, `3.75rem minmax(0,1fr) ${MOBILE_YEAR}`)
    const minRem = matchLayout ? 58 : withAge ? 56 : 47

    const header = (
      <>
        <KvHeadGroup columns={[numberColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        <KvHeadCount count={entries.length} words={spec.words} />
        {matchLayout ? (
          <>
            <KvHeadGroup columns={[coachColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
            <KvHeadGroup columns={[refereeColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
          </>
        ) : (
          <>
            <KvHeadGroup columns={[matchColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
            {withAge ? <KvHeadGroup columns={[ageColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" /> : null}
          </>
        )}
        <KvHeadGroup columns={[yearColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" />
      </>
    )

    const visible = entries.slice(0, visibleCount)
    const rows = visible.map((entry) => {
      const open = expandedKey === entry.key
      const toggle = () => toggleRow(entry.key)
      return (
        <Fragment key={entry.key}>
          <div {...rowProps(entry.key)} className={ROW_CLASS} style={gridStyle}>
            {numberCell(entry)}
            {matchLayout ? (
              <>
                <span className="flex min-w-0 items-center gap-2 max-md:hidden">
                  {matchCell(entry.match)}
                  <KvExpandChevron open={open} />
                </span>
                <span className="flex min-w-0 items-center gap-2 md:hidden">
                  <span className="truncate text-[15px] font-bold">{entry.match.homeFifa ?? entry.match.homeTeamName} – {entry.match.awayFifa ?? entry.match.awayTeamName}</span>
                  <span className="shrink-0 text-[14px] font-semibold tabular-nums text-[var(--kv-text-muted)]">{entry.match.finalScore ?? ''}</span>
                  <KvExpandChevron open={open} />
                </span>
                <span className="min-w-0 truncate text-[14px] font-semibold max-md:hidden">{entry.match.polandCoach ?? '–'}</span>
                <span className="flex min-w-0 text-[14px] font-semibold max-md:hidden">{refereeOf(entry.match)}</span>
              </>
            ) : (
              <>
                {subjectCell(entry, open, toggle)}
                <span className="min-w-0 max-md:hidden">{matchCell(entry.match)}</span>
                {withAge ? (
                  <span
                    className={`whitespace-nowrap text-center text-[15px] tabular-nums max-md:hidden ${sortKey === 'age' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}
                    data-tooltip={entry.age ? undefined : entry.range ? 'Kilka osób — wiek każdej w rozwinięciu' : 'Brak daty urodzenia'}
                  >
                    {entry.age ? formatAge(entry.age) : '–'}
                  </span>
                ) : null}
              </>
            )}
            <span className="text-center text-[15px] font-semibold tabular-nums text-[var(--kv-text-muted)] md:hidden">{entry.match.year}</span>
          </div>
          {open ? expansion(entry) : null}
        </Fragment>
      )
    })

    const mobileOptions: KvMobileSortOption<SortKey>[] = (['n', ...(withAge ? (['age'] as const) : [])] as SortKey[]).map((key) => ({ key, label: SORT_LABELS[key], order: ORDER_LABELS[key] }))

    return (
      <>
        <KvMobileSort options={mobileOptions} active={sortKey} dir={sortDir} onSelect={(key) => key !== sortKey && changeSort(key)} onToggleDir={() => changeSort(sortKey)} />
        <div className="kv-table-scroll kv-table-compact">
          <div className="md:min-w-[var(--kv-table-min)]" style={{ '--kv-table-min': `${minRem}rem` } as CSSProperties}>
            <div className="kv-table-clip rounded-xl">
              <div className={`kv-bar kv-sticky-head ${KV_RESPONSIVE_GRID} ${KV_HEAD_HEIGHT} items-end gap-x-1.5 rounded-t-xl pb-2 pl-2 pr-2 md:gap-x-3 md:pl-4 md:pr-4`} style={gridStyle}>
                {header}
              </div>
              <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">{rows}</div>
            </div>
            <KvShowMore remaining={entries.length - visible.length} onClick={() => setVisibleCount((count) => count + KV_PAGE_SIZE)} />
          </div>
        </div>
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Ramka statystyk
  // -------------------------------------------------------------------------

  // Ramka: ile jest · ile brakuje do kolejnej okrągłej liczby · kiedy padnie (prognoza; decyzja użytkownika 2026-12-15 —
  // wcześniej „Na liście”, liczba wierszy, która nie jest statystyką; jest w nagłówku tabeli).
  const total = computed?.total ?? null
  const next = total === null ? null : (Math.floor(total / step) + 1) * step
  const missing = total === null || next === null ? null : next - total
  const forecast = computed && anchor && next !== null ? forecastMilestone(computed.total, computed.recent, next, anchor) : null
  const nextName = next === null ? '' : `${formatNumber(next)}. ${spec.unit} ${spec.of}`
  const forecastTitle = !forecast || !anchor || !windowStart
    ? `Kiedy padnie kolejna okrągła liczba — w tempie z ostatnich ${FORECAST_YEARS} lat`
    : [
        forecast.year === null ? `${nextName} — bez prognozy: w ostatnich ${FORECAST_YEARS} latach nic nie przybyło` : `${nextName} — prognoza: ok. ${forecast.year}`,
        `Tempo z ${FORECAST_YEARS} lat przed ostatnim meczem w danych (${formatDate(windowStart)} – ${formatDate(anchor)}): ${formatNumber(forecast.recent)}, średnio ${forecast.perYear.toFixed(1).replace('.', ',')} rocznie`,
        'Szacunek, nie fakt — zmienia się z każdym meczem',
      ].join('\n')
  const stats: [KvStatsItem, KvStatsItem, KvStatsItem] = [
    {
      value: total === null ? '…' : formatNumber(total),
      label: spec.label,
      title: `${spec.title} — razem w zakresie filtrów (Okres nie zmienia numeracji)`,
      filters: 'applied',
    },
    {
      value: missing === null ? '…' : formatNumber(missing),
      label: next === null ? 'Do kolejnej' : `Do ${formatNumber(next)}.`,
      title: missing === null || next === null ? 'Ile brakuje do kolejnej okrągłej liczby' : `Do ${formatNumber(next)}. (${spec.unit}) brakuje: ${formatNumber(missing)}`,
      filters: 'applied',
    },
    {
      value: !forecast ? '…' : forecast.year === null ? '–' : String(forecast.year),
      label: 'Prognoza',
      title: forecastTitle,
      filters: 'applied',
    },
  ]

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const tabs: KvTab<Tab>[] = [
    { key: 'games', label: TAB_LABELS.games, icon: (cls) => <PitchIcon className={cls} /> },
    { key: 'people', label: TAB_LABELS.people, icon: (cls) => <PeopleIcon className={cls} /> },
    { key: 'rivals', label: TAB_LABELS.rivals, icon: (cls) => <FlagIcon className={cls} /> },
    { key: 'places', label: TAB_LABELS.places, icon: (cls) => <StadiumIcon className={cls} /> },
    { key: 'clubs', label: TAB_LABELS.clubs, icon: (cls) => <ShieldIcon className={cls} /> },
  ]

  const isDefaultView = measure === measuresOf(tab)[0].key && ui.step === null && !showLast && location === 'all'

  // Kluby → Kluby: Polskie / Zagraniczne (wykluczają się nawzajem — zaznaczenie jednego odznacza drugi).
  function selectLocation(next: ClubLocation) {
    setExpandedKey(null)
    update({ loc: location === next ? 'all' : next })
  }
  const locationToggles = measure === 'clubs'
    ? [
        {
          key: 'polish',
          label: 'Polskie',
          title: 'Tylko kluby z Polski — miasto klubu w Polsce w dniu meczu (Pogoń Lwów w 1921 r. to klub polski); numer wśród klubów polskich („40. klub polski”)',
          active: location === 'polish',
          onToggle: () => selectLocation('polish'),
        },
        {
          key: 'foreign',
          label: 'Zagraniczne',
          title: 'Tylko kluby zagraniczne — miasto klubu poza Polską w dniu meczu; numer wśród klubów zagranicznych („100. klub zagraniczny”)',
          active: location === 'foreign',
          onToggle: () => selectLocation('foreign'),
        },
      ]
    : undefined

  return (
    <KvCardLayout
      title="Okrągłe liczby"
      shortTitle="Okrągłe liczby"
      view={{ label: `${spec.label} · co ${step}`, isDefault: isDefaultView }}
      activeFilters={activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) })}
      statsIcon={<NumberIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={stats}
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: nazwisko, rywal…" ariaLabel="Szukaj w okrągłych liczbach" />
          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })} />
          <MatchFiltersPanel state={filters} options={filterOptions} onChange={(patch) => update(patch)} onVenueSelect={selectVenue} />
        </>
      }
      tabs={tabs}
      activeTab={tab}
      tabsAriaLabel="Zakładki karty Okrągłe liczby"
      activeFilterCount={activeFilterCount}
      onTabChange={(nextTab) => {
        setExpandedKey(null)
        update({ tab: nextTab, show: null, step: null, loc: 'all', sort: null, dir: 'desc' }, true)
      }}
    >
      <KvViewBar
        ariaLabel={`Pokaż — co liczymy (${TAB_LABELS[tab]})`}
        active={measure}
        onChange={(nextMeasure) => {
          setExpandedKey(null)
          update({ show: nextMeasure === measuresOf(tab)[0].key ? null : nextMeasure, step: null, loc: 'all' })
        }}
        options={measuresOf(tab).map(({ key, label, title }) => ({ key, label, title }))}
        toggles={locationToggles}
      />
      <KvViewBar
        label="Co ile"
        ariaLabel="Co ile — krok okrągłych liczb"
        active={String(step)}
        onChange={(nextStep) => {
          setExpandedKey(null)
          const value = Number(nextStep)
          update({ step: isMilestoneStep(value) && value !== spec.step ? value : null })
        }}
        options={STEP_OPTIONS}
        toggles={[
          {
            key: 'last',
            label: `Pokaż ${lastWord(spec)}`,
            title: `Dodaje na listę ${lastWord(spec)} ${spec.unitAcc ?? spec.unit} w danych — stan na dziś (np. ile już jest i ile brakuje do kolejnej okrągłej liczby)`,
            active: showLast,
            onToggle: () => update({ last: !showLast }),
          },
        ]}
      />
      {!data ? (
        <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie okrągłych liczb…'}</KvPanelMessage>
      ) : (
        renderList()
      )}
    </KvCardLayout>
  )
}
