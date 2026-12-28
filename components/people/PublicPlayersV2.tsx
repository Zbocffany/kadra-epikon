'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import {
  AssistIcon,
  GoalIcon,
  MissedPenaltyIcon,
  OwnGoalIcon,
  PenaltyGoalIcon,
  RedCardIcon,
  SavedPenaltyIcon,
  SecondYellowCardIcon,
  StartingElevenIcon,
  SubOffPitchIcon,
  SubOnPitchIcon,
  YellowCardIcon,
} from '@/components/icons'
import BenchIcon from '@/components/icons/BenchIcon'
import ClockIcon from '@/components/icons/ClockIcon'
import { PitchIcon, ShirtIcon } from '@/components/kadra-v2/KadraV2Icons'
import { KvDivider, type KvStatsItem, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvModeSwitch, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { activeFilterChips, FilterChip, FilterPanelSection, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import { KvDecadeLegend, KvDecadesToggle, kvDecadeAttr, kvDecadesReason, kvPersonDecades, useKvDecades } from '@/components/kadra-v2/KadraV2Decades'
import { infoTooltip } from '@/components/kadra-v2/KadraV2Tooltip'
import { KvExpandChevron, KvExpansion, KvExpansionLink, kvGroupRowClass, KvMatchLine, kvOrderExpansion, KvSubOffArrow, KvSubOnArrow } from '@/components/kadra-v2/KadraV2Expand'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import type { CareerPlayer } from '@/components/people/CareersChart'
import type { DebutChartGroup } from '@/components/people/DebutsChart'
import type { BracketPlayer } from '@/components/people/AppsBracketsChart'
import type { SubGoalsDecade } from '@/components/people/SubGoalsChart'
import { buildBirthMap, type BirthMapMetric, type BirthMapPerson } from '@/lib/public/players/birthMap'
import { findComebacks, WAR_BREAK, type ComebackGap } from '@/lib/public/players/comebacks'
import { buildMatchExtremes, countExtremes, extremeNeighbours, isExtreme, type ExtremeKind, type MatchExtremes } from '@/lib/public/players/ageExtremes'
import { teamShare } from '@/lib/public/players/teamShare'
import { chartFormOptions, LINE_TITLE_SUFFIX, movingAverageByX, movingWindowSize, pooledMovingAverage, SMOOTH_LABEL, SMOOTH_RADIUS, smoothToggleTitle, type ChartForm, type MovingWindow, type XYPoint } from '@/lib/public/smoothing'
import { DAYS_PER_YEAR } from '@/lib/public/matches/age'
import type { CardsChartSlot } from '@/components/matches/CardsCharts'
import { DEFAULT_FASTEST_TARGET, FASTEST_TARGETS, fastestToGoals, isFastestTarget, type FastestGoal, type FastestTarget } from '@/lib/public/players/fastestGoals'
import { buildDuets, buildPairs, pairKeyOf, pitchSpell, type Duet, type Pair, type PitchPlayer } from '@/lib/public/players/duets'
import { careerDecade, careerDecades, decadeOfYear } from '@/lib/public/decades'
import { VOIVODESHIP_KEYS } from '@/lib/public/maps/voivodeshipKeys'
import type { BirthCity } from '@/lib/public/venues/birthplaces'
import { birthPlaceLabel, isBornInPoland } from '@/lib/public/players/bornInPoland'
import { goalSpeed, playerGoalClocks, type GoalSpeed } from '@/lib/public/players/goalSpeed'
import { rowsOfMode, type CoachRow, type PublicCoach } from '@/lib/public/coaches/coaches'
import { alsoCoachCountries, alsoCoachTooltip, dualTally, type DualTally } from '@/lib/public/dualRoles'
import { opponentHit, opponentTally, opponentValue, OPPONENT_MEASURES, type OpponentLine, type OpponentMeasure, type OpponentTally } from '@/lib/public/players/opponents'
import type { OpponentChartRow } from '@/components/people/PlayerOpponentsChart'
import { KV_HEAD_HEIGHT, KV_ORDER_AGE, KV_ORDER_DATE, KV_RESPONSIVE_GRID, KV_TONE_CLASS, KvBadge, kvGridStyle, KvHeadCount, KvHeadGroup, KvMobileSort, KvSortHintIcon, type KvMobileSortOption, type KvOrderLabels, type KvTone } from '@/components/kadra-v2/KadraV2Table'
import { formatDate } from '@/lib/matches/display'
import { matchCompetitionLabel, matchCompetitionTooltip } from '@/lib/public/matches/editions'
import {
  allowedMatches,
  buildMatchFilterOptions,
  cascadeVenueSelection,
  countActiveMatchFilters,
  EMPTY_MATCH_FILTERS,
  readMatchFilters,
  writeMatchFilters,
  type MatchFilterState,
  type Perspective,
} from '@/lib/public/filters/matchFilters'
import { outcomeForSide, scoreTooltip, teamFifaOfSide, teamNameOfSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { tournamentYears } from '@/lib/public/matches/tournaments'
import { polandGlobalStats, polandResultStats } from '@/lib/public/matches/stats'
import { formatGoalMinute, type MatchSummary, type SummaryGoal, type SummaryPerson } from '@/lib/public/matches/summary'
import { anyCardMatch, cardsCount, CARDS_SINCE_NOTE, NO_CARD_MATCHES_MESSAGE } from '@/lib/public/cards'
import { comparePeopleByName, displayName as getPersonDisplayName, POLISH_COLLATOR, shortDisplayName } from '@/lib/public/people'
import type { PlayerRow, PlayersMode, PublicPlayer } from '@/lib/public/players/players'
import { numberDebuts } from '@/lib/public/players/debuts'
import { matchRegularEnd } from '@/lib/matches/length'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

type Mode = PlayersMode
// Kolejność zakładek (2026-12-03): Ogólne (domyślna), Występy, Gole, Wiek, Kartki, Debiuty, Bramkarze, Karne i ET
// (Rywale: Ogólne, Gole, Wiek, Kartki, Bramkarze, Karne i ET).
type Tab = 'general' | 'apps' | 'goals' | 'penalties' | 'cards' | 'keepers' | 'age' | 'debuts'
type RankTab = Exclude<Tab, 'debuts'>
type SortDir = 'asc' | 'desc'

type StatKey =
  | 'appearances'
  | 'minutes'
  | 'bench'
  | 'goals'
  | 'assists'
  | 'yellow'
  | 'red'
  | 'redDirect'
  | 'redSecondYellow'
  // Wyliczane: żółte na mecz (żółte / występy) i co ile minut żółta (minuty / żółte; brak żółtych = null);
  // gole na mecz, co ile minut gol (brak goli = null), gole + asysty.
  | 'yellowPerMatch'
  | 'minutesPerYellow'
  | 'goalsPerMatch'
  | 'minutesPerGoal'
  | 'goalsAssists'
  // Procent meczów z golem (Polska → Gole → Wszyscy): mecze z co najmniej jednym golem / występy.
  | 'goalMatchesPct'
  // Z ławki (Gole, Polska, 2026-12-09): gole po wejściu z ławki, część wszystkich goli zawodnika strzelona z ławki.
  // Bez „Gol/min z ławki” (użytkownik 2026-12-09: niepotrzebne, a nawet mylące).
  | 'subGoals'
  | 'subGoalsPct'
  // Występy: w pierwszym składzie, wejścia z ławki, zmieniony (z pierwszego składu, zszedł przed końcem),
  // pełne mecze (od początku do końca, bez czerwonej kartki), minuty na mecz, mecze z opaską kapitana.
  | 'starts'
  | 'subIn'
  | 'subOff'
  | 'fullMatches'
  | 'minutesPerMatch'
  | 'captain'
  // Udziały: w 1. składzie / z ławki / jako kapitan (od wszystkich występów); gole w meczach z opaską.
  | 'startsPct'
  | 'subInPct'
  | 'captainGoals'
  | 'captainPct'
  // Gole samobójcze; karne w meczu (wykonane, gole, obronione, spudłowane, skuteczność) i w serii rzutów karnych.
  | 'ownGoals'
  | 'penTaken'
  | 'penGoals'
  | 'penSaved'
  | 'penMissed'
  | 'penRate'
  | 'soTaken'
  | 'soScored'
  | 'soSaved'
  | 'soMissed'
  | 'soRate'
  // Bramkarze (tylko występy w bramce): puszczone, puszczone na mecz, co ile minut puszczony gol, czyste konta;
  // karne przeciwnika w meczu / w serii: wykonane, obronione, puszczone, spudłowane, % obronionych.
  | 'gkConceded'
  | 'gkConcededPerMatch'
  | 'minutesPerConceded'
  | 'cleanSheets'
  | 'gkPenFaced'
  | 'gkPenSaved'
  | 'gkPenConceded'
  | 'gkPenMissed'
  | 'gkPenSaveRate'
  | 'gkSoFaced'
  | 'gkSoSaved'
  | 'gkSoConceded'
  | 'gkSoMissed'
  | 'gkSoSaveRate'
  // Dogrywki (zakładka Karne i ET): mecze, w których grał w dogrywce, wynik po dogrywce, minuty i gole w dogrywce.
  | 'etMatches'
  | 'etWins'
  | 'etDraws'
  | 'etLosses'
  | 'etMinutes'
  | 'etGoals'
  // Bilans (Ogólne): wynik drużyny w meczach, w których zagrał (seria karnych = remis; mecze z wynikiem), punkty,
  // bramki w czasie jego gry (+ / − / +/−, migracja 079). decided / points — tylko do średnich (mapa).
  | 'wins'
  | 'draws'
  | 'losses'
  | 'decided'
  | 'points'
  | 'ppm'
  | 'winPct'
  | 'pitchFor'
  | 'pitchAgainst'
  | 'pitchDiff'
  // Rozpiętość (Polska — Występy, Rywale — Wiek): okres gry (lata; kolumna bez sortowania) i rozpiętość od
  // pierwszego do ostatniego meczu (dni; jeden mecz = brak, na końcu).
  | 'period'
  | 'span'
  // Rozpiętość Polski (Występy, 2026-12-14): mecze kadry od debiutu do ostatniego meczu (oba włącznie; rozegrane, bez
  // walkowerów, w zakresie filtrów) i jaka ich część to jego występy (`lib/public/players/teamShare`) — od 3 występów,
  // inaczej null. Liczone tylko w tym widoku (`entries`).
  | 'teamMatches'
  | 'teamShare'
  // Wiek (zakładka Wiek): kolumna Wiek (▲ przy pierwszym takim meczu, ▼ przy ostatnim) i Mecz (bez sortowania) —
  // wartości z rekordu zawodnika (ageInfo), nie ze statystyk.
  | 'age'
  | 'ageMatch'
  // Urodzeni w Polsce (Rywale, Ogólne, 2026-12-21): miejsce urodzenia — tekst ze zbioru miast urodzenia (kolumna bez
  // sortowania), w statystykach zawsze null.
  | 'birthPlace'
  // Najmłodszy / najstarszy (Wiek, Polska, 2026-12-14): mecze, w których był najmłodszym / najstarszym zawodnikiem
  // Polski na boisku (`lib/public/players/ageExtremes`), i jaka to część jego meczów. Liczone tylko w tym widoku
  // (`entries`), poza nim — zera / null.
  | 'youngest'
  | 'youngestPct'
  | 'oldest'
  | 'oldestPct'
  // Też trener (Ogólne, 2026-12-14): mecze i Pkt/mecz jako trener (po tej samej stronie, `lib/public/dualRoles`) oraz
  // łącznie (każdy mecz raz). Jako piłkarz — Mecze, Gole i Pkt/mecz z bilansu. Liczone tylko w tym widoku (`entries`).
  | 'coachMatches'
  | 'coachPpm'
  | 'dualMatches'
  | 'dualPpm'
  // Przeciwnicy (Ogólne, Polska, 2026-12-28): przeciwnicy, z którymi zagrał (`oppCount`), i według belki „Przeciwnicy”
  // (`OpponentMeasure`) — liczba (gole / gole i asysty / zwycięstwa), przeciwnicy z tą miarą i jaka to część
  // (`lib/public/players/opponents`). Te same klucze przy każdym przycisku belki — sortowanie zostaje na kolumnie.
  // Liczone tylko w tym widoku (`entries`), poza nim — zera / null.
  | 'oppCount'
  | 'oppValue'
  | 'oppHit'
  | 'oppPct'
  // Powroty (Występy, Polska, 2026-12-07): najdłuższa przerwa między dwoma kolejnymi występami, co najmniej rok —
  // przerwa (dni; jedyna kolumna z sortowaniem), lata (rok odejścia → rok powrotu), opuszczone mecze kadry w czasie
  // przerwy, mecze i gole przed powrotem i po nim. Liczone tylko w tym widoku (`applyComeback`), poza nim — null.
  | 'cbGap'
  | 'cbYears'
  | 'cbMissed'
  | 'cbBeforeApps'
  | 'cbBeforeGoals'
  | 'cbAfterApps'
  | 'cbAfterGoals'
  // Widoki „2+” w Golach (Gole 2+, Asysty 2+, Punkty 2+), układ „Wg piłkarzy”: mecze z co najmniej 2 golami / asystami /
  // punktami (miara widoku) — 2+, 3+, 4+ (progi narastające); klasyczne hat-tricki (tylko gole, migracja 085).
  | MultiStatKey
  // Widok „2+” Gole, układ „Wg meczów” (2026-12-21): szybkość goli w meczu (`lib/public/players/goalSpeed`) — minuty od
  // 1. do N-tego gola (najszybsza seria) i minuta gry przy N-tym golu (tylko Polska); N = próg (2+, 3+, 4+). Wartości
  // z wiersza meczu (`MultiItem.speed`), w statystykach zawodnika zawsze null.
  | 'mSpan'
  | 'mEntry'
  // Najszybciej (Gole, Polska, 2026-12-14): do N-tego gola (10 / 20 / 30 / 50 — drugi pasek) — występy, minuty gry,
  // mecz z N-tym golem (dzień; bez sortowania) i wiek w nim (dni). Liczone tylko w tym widoku (`fastestToGoals`).
  | FastestStatKey
  // Duety (Gole, Polska, 2026-12-17): strzelec i asystent — mecze i gole duetu, jaka część goli strzelca (bez karnych)
  // i jaka część asyst asystenta; Razem — mecze razem na boisku, gole pary (w obie strony), jaka część goli Polski
  // w tym czasie, gole na mecz (`lib/public/players/duets`). Wiersz = duet albo para, nie zawodnik — wartości z listy
  // (`duetValue` / `pairValue`), w statystykach zawodnika zawsze null.
  | DuetStatKey

// Wartości, których może nie być (np. „co ile minut” bez goli, skuteczność bez karnych) — zawsze na końcu listy.
type ComebackKey = 'cbGap' | 'cbYears' | 'cbMissed' | 'cbBeforeApps' | 'cbBeforeGoals' | 'cbAfterApps' | 'cbAfterGoals'
const COMEBACK_KEYS: readonly ComebackKey[] = ['cbGap', 'cbYears', 'cbMissed', 'cbBeforeApps', 'cbBeforeGoals', 'cbAfterApps', 'cbAfterGoals']
type FastestStatKey = 'fgMatches' | 'fgMinutes' | 'fgMatch' | 'fgAge'
const FASTEST_STAT_KEYS: readonly FastestStatKey[] = ['fgMatches', 'fgMinutes', 'fgMatch', 'fgAge']
type DuetStatKey = 'dMatches' | 'dGoals' | 'dGoalShare' | 'dAssistShare' | 'pMatches' | 'pGoals' | 'pShare' | 'pPerMatch'
const DUET_STAT_KEYS: readonly DuetStatKey[] = ['dMatches', 'dGoals', 'dGoalShare', 'dAssistShare', 'pMatches', 'pGoals', 'pShare', 'pPerMatch']
type NullableStat = 'minutesPerYellow' | 'minutesPerGoal' | 'goalMatchesPct' | 'subGoalsPct' | 'penRate' | 'soRate' | 'minutesPerConceded' | 'gkPenSaveRate' | 'gkSoSaveRate' | 'startsPct' | 'subInPct' | 'captainPct' | 'ppm' | 'winPct' | 'period' | 'span' | 'teamMatches' | 'teamShare' | 'age' | 'ageMatch' | 'birthPlace' | 'mSpan' | 'mEntry' | 'youngestPct' | 'oldestPct' | 'coachPpm' | 'dualPpm' | 'oppPct' | ComebackKey | FastestStatKey | DuetStatKey
const NULLABLE_STATS: readonly StatKey[] = ['minutesPerYellow', 'minutesPerGoal', 'goalMatchesPct', 'subGoalsPct', 'penRate', 'soRate', 'minutesPerConceded', 'gkPenSaveRate', 'gkSoSaveRate', 'startsPct', 'subInPct', 'captainPct', 'ppm', 'winPct', 'period', 'span', 'teamMatches', 'teamShare', 'age', 'ageMatch', 'birthPlace', 'mSpan', 'mEntry', 'youngestPct', 'oldestPct', 'coachPpm', 'dualPpm', 'oppPct', ...COMEBACK_KEYS, ...FASTEST_STAT_KEYS, ...DUET_STAT_KEYS]
// firstDay / lastDay — pierwszy i ostatni zagrany mecz (dzień od 1970-01-01; okres, rozpiętość) — liczby, jak reszta (mapa).
// goalMatches — zagrane mecze z co najmniej jednym golem (licznik „% z golem”, do dymku).
// (Powroty — lista przerw w PlayerEntry.comebacks; tu tylko liczby, jak reszta — mapa liczy na statystykach.)
type PlayerStats = Record<Exclude<StatKey, NullableStat>, number> & Record<NullableStat, number | null> & { rows: number; firstDay: number | null; lastDay: number | null; goalMatches: number }
const DAY_MS = 86_400_000
const dayOf = (date: string) => Math.round(Date.parse(date) / DAY_MS)
const dateOfDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10)

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp) — wspólne dla kart V2.
type UiState = MatchFilterState & {
  mode: Mode
  tab: Tab
  q: string
  // Status: filtr (tylko aktywni) i osobno wyróżnienie aktywnych na liście (zielona ramka — nie filtr).
  status: 'all' | 'active'
  mark: boolean
  sort: StatKey | null
  dir: SortDir
  dsort: DebutSortKey | null
  ddir: SortDir
  dgroup: DebutGrouping
  // Debiuty i pożegnania → Pożegnania: pole „Z golem” — tylko zawodnicy z golem w ostatnim meczu w kadrze.
  dgoal: boolean
  // Debiuty → Wg lat → wykres Średni wiek: pole „Wygładź” (rok ± 2 lata; decyzja użytkownika 2026-12-22). W adresie tylko
  // na tym wykresie; wejście na wykres — wyłączone.
  smooth: boolean
  // Wiek → Wszyscy → wykres Gole na mecz: forma „Linia” (przyciski Słupki / Linia, `line=1`; 2026-12-23); wejście na
  // wykres — słupki.
  line: boolean
  // Widok listy (zakładki z rankingiem; progi „>1” / „>5” — przełącznik minApps). Tylko w Występach: „1. skład”,
  // „Ławka”, „Kapitan” (własne kolumny); „>0” = co najmniej jeden występ, „0” = bez występu, ale w kadrze
  // meczowej (na ławce); tylko w Kartkach: „Bez żółtej” = co najmniej jeden występ i żadnej żółtej kartki.
  // Liczone po filtrach.
  listView: ListView
  // Gole: „W polu” / „W bramce” — tylko mecze zagrane w polu / w bramce (pozycja w meczu). Do 2026-12-14 „Bez bramkarzy” /
  // „Bramkarze” — krótsze nazwy, żeby pasek „Pokaż” Goli zmieścił się w jednym rzędzie bez „+1”.
  keepers: Keepers
  // Próg występów „>1” / „>5” — przełącznik łączący się z każdym widokiem (Ogólne, Występy, Gole, Kartki, Bramkarze).
  minApps: MinApps
  // Telefon: statystyka w kolumnie zmiennej, gdy „Według” wskazuje kolumnę stałą (Mecze, Data debiutu, Rok…) —
  // ostatnio wybrana, żeby kolumna nie skakała; brak = domyślna dla zakładki.
  show: ShowKey | null
  // Forma prezentacji (`as=chart` / `as=map`): działa tylko tam, gdzie jest (Debiuty: Wg lat, Wg dekad — wykres;
  // Ogólne Polski — mapa „Skąd pochodzą”); gdzie indziej tabela.
  as: 'table' | 'chart' | 'map'
  // Mapa — „Na mapie”: wybrana miara (`mshow`): „Zawodnicy” albo kolumna; wybór kolumny ustawia też sortowanie tabeli.
  // Brak = jak sortowanie tabeli (Ogólne bez wybranego sortowania — „Zawodnicy”).
  mshow: MapShow | null
  // Wykres — „Na wykresie” (2026-12-14): druga miara wykresu, gdy jest wybór (Debiuty: `age` — średni wiek zamiast
  // liczby debiutantów; Gole → Z ławki: `share` — % goli z ławki zamiast goli); brak = pierwsza miara. W adresie tylko
  // przy formie „Wykres”.
  cshow: ChartShow | null
  // Widoki „2+” (Gole): układ listy — „Wg meczów” (`mg` brak) / „Wg piłkarzy” (`mg=player`) — i przycisk liczby
  // (`mc`: 3 / 4 / classic — progi narastające; brak = wszystkie mecze z co najmniej 2).
  mgroup: MultiGrouping
  mcount: MultiBucket
  // Widoki „2+” (Polska): „Z ławki” (`sub=1`) — tylko mecze, w których zawodnik wszedł z ławki; łączy się z przyciskiem
  // liczby (2026-12-09).
  msub: boolean
  // Najszybciej (Gole, Polska): do którego gola (`ng`: 20 / 30 / 50; brak = 10). Zmiana widoku albo zakładki — od nowa.
  fgoals: FastestTarget
  // Duety: druga belka — Kto komu (strzelec i asystent, `scorer`) albo Razem (`pair`, adres `dv=pair`); przełączniki „>1 gol”
  // / „>3 gole” (`dmin=1` / `dmin=3`) w obu. Zmiana widoku albo zakładki — od nowa.
  dview: DuetView
  dmin: DuetMin
  // Przeciwnicy: druga belka — Z golem (`goal`, bez parametru) · Z golem lub asystą (`om=involved`) · Pokonani
  // (`om=beaten`); przy wykresie ta sama belka jako „Na wykresie”. Zmiana widoku albo zakładki — od nowa.
  omeasure: OpponentMeasure
}

type ChartShow = 'age' | 'share'

// Pozycje tylko na mapie (nie ma ich w tabeli): mecze / gole na zawodnika, strzelcy.
// („Żółte na zawodnika” usunięte 2026-12-03 na prośbę użytkownika.)
type MapOnlyKey = 'appsPerPlayer' | 'scorersPct' | 'goalsPerPlayer'
const MAP_ONLY_KEYS: readonly MapOnlyKey[] = ['appsPerPlayer', 'scorersPct', 'goalsPerPlayer']
type MapShow = 'players' | StatKey | MapOnlyKey

// Mapa (ustalone z użytkownikiem 2026-12-07): tylko Polska, tylko widok „Wszyscy” i tylko o temacie zakładki — mapa ma
// sens przy dużych liczbach i geograficznym „dlaczego” (skąd zawodnicy, mecze, gole), nie przy udziałach i rzadkich
// zdarzeniach (karne, serie, kapitanowie, bilans). Pozostałe widoki tych zakładek i zakładki spoza listy (Wiek,
// Debiuty, Karne i ET) — bez ikonki mapy. Powtórzenia (Ogólne / Występy / Gole) celowe:
// w Golach mapa goli. „Na mapie” — osobna lista mapy (mogą być pozycje tylko na mapie). Tabele, nie funkcje.
const TAB_MAP_SHOW: Partial<Record<RankTab, MapShow[]>> = {
  general: ['players', 'appearances', 'goals'],
  apps: ['players', 'appearances', 'appsPerPlayer'],
  goals: ['goals', 'goalsPerPlayer', 'scorersPct'],
  cards: ['yellowPerMatch'],
  keepers: ['players', 'appearances'],
}
// Mapa na start (gdy sortowanie tabeli nie wskazuje pozycji z listy mapy) — zawsze z listy powyżej.
const TAB_MAP_DEFAULT: Partial<Record<RankTab, MapShow>> = { general: 'players', apps: 'appearances', goals: 'goals', cards: 'yellowPerMatch', keepers: 'appearances' }
// Nazwy na mapie (przycisk w „Na mapie”, nagłówek, legenda) — pełniejsze niż skróty z nagłówków tabeli, żeby legenda
// mówiła, co znaczy kolor (np. „Śr. na mecz” w Kartkach = „Żółte na mecz”). Brak — nazwa kolumny.
const MAP_LABELS: Partial<Record<MapShow, string>> = {
  yellowPerMatch: 'Żółte na mecz',
  appsPerPlayer: 'Mecze na zawodnika',
  scorersPct: '% strzelców',
  goalsPerPlayer: 'Gole na zawodnika',
}
const MAP_ONLY_TITLES: Record<MapOnlyKey, string> = {
  appsPerPlayer: 'Mecze na zawodnika — występy wszystkich zawodników z województwa ÷ liczba zawodników (średnia długość kariery w kadrze)',
  scorersPct: '% strzelców — jaka część zawodników z województwa strzeliła co najmniej jednego gola (mniej zależy od jednego rekordzisty niż gole na zawodnika)',
  goalsPerPlayer: 'Gole na zawodnika — gole wszystkich zawodników z województwa ÷ liczba zawodników',
}
function isMapOnlyKey(key: string): key is MapOnlyKey {
  return (MAP_ONLY_KEYS as readonly string[]).includes(key)
}

// Widoki: „all” = Wszyscy (Karne i ET: „W meczu”, Bramkarze: „Ogólne”). Karne i ET oraz Bramkarze — widoki
// zmieniają kolumny („Seria karnych”, „Dogrywki”, „Karne w meczu”).
type ListView = 'all' | 'balance' | 'opponents' | 'alsoCoach' | 'bornPoland' | 'span' | 'ageScorers' | 'ageKeepers' | 'ageFull' | 'ageCaptains' | 'ageRed' | 'ageExtremes' | 'starting' | 'subs' | 'captaincy' | 'zero' | 'comebacks' | 'noyellow' | 'nogoal' | 'subgoals' | 'fastest' | 'duets' | 'owngoals' | MultiView | 'shootout' | 'extratime' | 'gkpen' | 'gkshootout'
const LIST_VIEWS: readonly ListView[] = ['balance', 'opponents', 'alsoCoach', 'bornPoland', 'span', 'ageScorers', 'ageKeepers', 'ageFull', 'ageCaptains', 'ageRed', 'ageExtremes', 'starting', 'subs', 'captaincy', 'zero', 'comebacks', 'noyellow', 'nogoal', 'subgoals', 'fastest', 'duets', 'owngoals', 'goals2', 'assists2', 'points2', 'shootout', 'extratime', 'gkpen', 'gkshootout']
// Każdy widok poza „Wszyscy” ma własną listę, kolumny albo kolejność — wejście i wyjście z niego ustawia kolejność od nowa.
const SPECIAL_VIEWS: readonly ListView[] = LIST_VIEWS

// Który widok jest dostępny na której zakładce (i w którym trybie).
function viewAllowed(view: ListView, tab: Tab, mode: Mode): boolean {
  switch (view) {
    case 'all':
      return true
    case 'balance':
    // Też trener (2026-12-14): zawodnicy, którzy byli też trenerami po tej samej stronie — Polska i Rywale.
    case 'alsoCoach':
      return tab === 'general'
    // Przeciwnicy (2026-12-28): z kim zagrał i komu strzelił — tylko Polska (rywalem zawodnika rywali jest zawsze Polska).
    case 'opponents':
      return tab === 'general' && mode === 'poland'
    // Urodzeni w Polsce (2026-12-21): rywale urodzeni w Polsce — tylko Rywale.
    case 'bornPoland':
      return tab === 'general' && mode === 'rivals'
    // Rozpiętość: Polska — Występy (długość kariery, obok Powrotów i wykresu karier; 2026-12-07), Rywale — Wiek
    // (bez Występów).
    case 'span':
      return mode === 'poland' ? tab === 'apps' : tab === 'age'
    case 'ageScorers':
    case 'ageKeepers':
      return tab === 'age'
    case 'ageFull':
    case 'ageCaptains':
    case 'ageRed':
    // Najmłodszy / najstarszy — tylko Polska (u Rywali składy bywają niepełne).
    case 'ageExtremes':
      return tab === 'age' && mode === 'poland'
    case 'starting':
    case 'subs':
    case 'captaincy':
    case 'zero':
    case 'comebacks':
      return tab === 'apps' && mode === 'poland'
    case 'noyellow':
      return tab === 'cards' && mode === 'poland'
    case 'nogoal':
    // Z ławki (2026-12-09): gole po wejściu z ławki — tylko Polska (u Rywali składy bywają niepełne).
    case 'subgoals':
    // Najszybciej (2026-12-14): do 10 / 20 / 30 / 50 goli — tylko Polska (rywale mają po kilka meczów z Polską).
    case 'fastest':
    // Duety (2026-12-17): strzelec i asystent — tylko Polska (decyzja użytkownika).
    case 'duets':
      return tab === 'goals' && mode === 'poland'
    case 'owngoals':
    case 'goals2':
    case 'assists2':
    case 'points2':
      return tab === 'goals'
    case 'shootout':
    case 'extratime':
      return tab === 'penalties'
    case 'gkpen':
    case 'gkshootout':
      return tab === 'keepers'
  }
}
// Wiek — rodzaj rekordu: które zagrane mecze się liczą (Wszyscy — każdy). Jeden wiersz na zawodnika: ▲ wiek przy
// pierwszym takim meczu, ▼ przy ostatnim. 90 minut = co najmniej 90 minut na boisku (w dogrywce wystarczy 90).
const AGE_EVENTS: Partial<Record<ListView, (row: PlayerRow) => boolean>> = {
  ageScorers: (row) => row.goals > 0,
  ageKeepers: (row) => row.position === 'GK',
  ageFull: (row) => row.minutes >= 90,
  ageCaptains: (row) => row.isCaptain,
  ageRed: (row) => row.red > 0,
}
function ageEvent(view: ListView, row: PlayerRow): boolean {
  return row.played && (AGE_EVENTS[view]?.(row) ?? true)
}
// Rekordy w ramce i dymkach: „najmłodszy …” według widoku.
const AGE_RECORD_WORDS: Partial<Record<ListView, string>> = {
  all: 'zawodnik (występ)',
  ageScorers: 'strzelec gola',
  ageKeepers: 'bramkarz',
  ageFull: 'zawodnik z 90 minutami',
  ageCaptains: 'kapitan',
  ageRed: 'zawodnik z czerwoną kartką',
}

// Gole: przełączniki pozycji (łączą się z każdym widokiem) — liczone tylko mecze w polu albo tylko w bramce.
type Keepers = 'all' | 'outfield' | 'only'
// Próg występów (przełącznik): „>1” / „>5” (tylko reprezentanci Polski).
// „>0” (co najmniej jeden występ — bez zawodników tylko z ławką) tylko w Ogólnych Polski: na innych zakładkach lista
// i tak ma wyłącznie zawodników z występem, u Rywali nie ma danych o ławce.
type MinApps = 'all' | 'gt0' | 'gt1' | 'gt5'

// Gole — widoki „2+” (2026-12-07): mecze, w których zawodnik miał co najmniej 2 gole (także z karnych) / 2 asysty /
// 2 punkty (gol + asysta). Układ: „Wg meczów” — wiersz = jeden mecz zawodnika (liczba, mecz, wiek w dniu meczu);
// „Wg piłkarzy” — ranking: ile takich meczów (2+, 3+, 4+, klasyczne). Przyciski progu (jeden naraz; żaden = 2+):
// 3+, 4+ (narastająco — „3+ gole” obejmuje też mecze z 4 golami), „Klasyczne” (tylko gole — klasyczny hat-trick,
// migracja 085). Bez mapy, bez progów występów i przełączników bramkarzy.
type MultiView = 'goals2' | 'assists2' | 'points2'
const MULTI_VIEWS: readonly MultiView[] = ['goals2', 'assists2', 'points2']
function isMultiView(view: ListView): view is MultiView {
  return (MULTI_VIEWS as readonly string[]).includes(view)
}
type MultiGrouping = 'match' | 'player'
type MultiBucket = 'all' | 'three' | 'four' | 'classic'
type MultiStatKey = 'mMatches' | 'm3' | 'm4' | 'mClassic'
const MULTI_STAT_KEYS: readonly MultiStatKey[] = ['mMatches', 'm3', 'm4', 'mClassic']
// Liczba z jednego meczu według widoku (gole z karnych się liczą; samobójcze — nie).
const MULTI_MEASURE: Record<MultiView, (row: PlayerRow) => number> = {
  goals2: (row) => row.goals,
  assists2: (row) => row.assists,
  points2: (row) => row.goals + row.assists,
}
// „Z ławki” (przełącznik widoków „2+”, Polska): liczą się tylko mecze, w których zawodnik wszedł z ławki.
const MULTI_SUB_MEASURE: Record<MultiView, (row: PlayerRow) => number> = {
  goals2: (row) => (isSubEntry(row) ? row.goals : 0),
  assists2: (row) => (isSubEntry(row) ? row.assists : 0),
  points2: (row) => (isSubEntry(row) ? row.goals + row.assists : 0),
}
function multiMeasureOf(view: MultiView, sub: boolean): (row: PlayerRow) => number {
  return (sub ? MULTI_SUB_MEASURE : MULTI_MEASURE)[view]
}
// Występ po wejściu z ławki (zagrany, nie w pierwszym składzie; nieznany skład — nie).
function isSubEntry(row: PlayerRow): boolean {
  return row.played && row.isStarting === false
}
function inMultiBucket(value: number, row: PlayerRow, bucket: MultiBucket): boolean {
  if (value < 2) return false
  switch (bucket) {
    case 'three':
      return value >= 3
    case 'four':
      return value >= 4
    case 'classic':
      return row.classicHatTrick
    default:
      return true
  }
}
const MULTI_BUCKET_PARAM: Record<Exclude<MultiBucket, 'all'>, string> = { three: '3', four: '4', classic: 'classic' }
// Szybkość goli (Gole, Wg meczów): do którego gola według progu.
const MULTI_BUCKET_NTH: Record<MultiBucket, number> = { all: 2, three: 3, four: 4, classic: 3 }
const MULTI_BUCKETS = Object.keys(MULTI_BUCKET_PARAM) as Array<Exclude<MultiBucket, 'all'>>
// Wg piłkarzy: kolumna według przycisku liczby — lista tylko zawodników z takim meczem, kolejność według niej.
const MULTI_BUCKET_SORT: Record<MultiBucket, MultiStatKey> = { all: 'mMatches', three: 'm3', four: 'm4', classic: 'mClassic' }
// Wg meczów: kolumna liczby z meczu (klucze kolumn jak w rankingu — gole / asysty / gole + asysty).
const MULTI_COUNT_KEY: Record<MultiView, StatKey> = { goals2: 'goals', assists2: 'assists', points2: 'goalsAssists' }
// Progi narastające: two = „2+”, three = „3+”, four = „4+”.
const MULTI_WORDS: Record<MultiView, { label: string; of: string; two: string; three: string; four: string }> = {
  goals2: { label: 'Gole', of: 'golami', two: '2+ gole', three: '3+ gole', four: '4+ gole' },
  assists2: { label: 'Asysty', of: 'asystami', two: '2+ asysty', three: '3+ asysty', four: '4+ asysty' },
  points2: { label: 'Punkty', of: 'punktami (gol + asysta)', two: '2+ pkt', three: '3+ pkt', four: '4+ pkt' },
}
// Znaczek przy liczbie goli i w rozwinięciu — „klas.”, bo „K” jest na ikonie gola z karnego.
const CLASSIC_BADGE = 'klas.'
const CLASSIC_TITLE = 'Klasyczny hat-trick: trzy gole z rzędu w jednej połowie meczu, bez żadnego innego gola pomiędzy (także samobójczego); gole z karnych się liczą, dogrywka to osobne połowy'
// Opis zakresu: „z co najmniej 2 golami”, „z co najmniej 3 golami”, „z klasycznym hat-trickiem”…
// sub — przełącznik „Z ławki”: dopisek „po wejściu z ławki”.
function multiScopeText(view: MultiView, bucket: MultiBucket, sub = false): string {
  const of = MULTI_WORDS[view].of
  const tail = sub ? ' po wejściu z ławki' : ''
  switch (bucket) {
    case 'three':
      return `z co najmniej 3 ${of}${tail}`
    case 'four':
      return `z co najmniej 4 ${of}${tail}`
    case 'classic':
      return `z klasycznym hat-trickiem${tail}`
    default:
      return `z co najmniej 2 ${of}${tail}`
  }
}
// Przycisk liczby — samo „3+” / „4+”: co liczymy, mówi przycisk obok (Gole / Asysty / Punkty, 2026-12-14).
function multiBucketLabel(bucket: Exclude<MultiBucket, 'all'>): string {
  return bucket === 'classic' ? 'Klasyczne' : bucket === 'three' ? '3+' : '4+'
}
// Widoki „2+” w „Pokaż” — jeden przycisk (2026-12-14, decyzja użytkownika: pasek Goli bez „+1”); co liczyć (Gole /
// Asysty / Punkty) — drugi pasek, układ tabeli (mecze / piłkarze) — trzeci („W tabeli”). W kodzie i adresie dalej trzy
// widoki (`view=goals2|assists2|points2`) — stare odnośniki działają.
const MULTI_VIEW_LABEL = '2+ w meczu'
const MULTI_MEASURE_BAR: ReadonlyArray<{ key: MultiView; label: string; title: string }> = [
  { key: 'goals2', label: MULTI_WORDS.goals2.label, title: 'Mecze z co najmniej 2 golami (także z karnych; bez samobójczych) — dublety, hat-tricki, klasyczne hat-tricki' },
  { key: 'assists2', label: MULTI_WORDS.assists2.label, title: 'Mecze z co najmniej 2 asystami' },
  { key: 'points2', label: MULTI_WORDS.points2.label, title: 'Mecze z co najmniej 2 punktami — gole i asysty razem' },
]

// Kartki: zakładka liczy zawsze tylko mecze od 31 maja 1970 r. (MŚ w Meksyku; `lib/public/cards`) — Polska i Rywale.
// Do 2026-12-08 był przełącznik „Po 1970”; bez niego stare mecze zaniżały średnie, a „Bez żółtej” obejmowało wszystkich
// zawodników sprzed 1970 r. (decyzja użytkownika). Stary `since1970=1` w adresie pomijany.

// 'last' — Pożegnania (2026-12-21, uwaga testerów „gole w ostatnim meczu”): ta sama lista co Debiuty, ale z ostatnim
// meczem w kadrze zawodników, którzy zakończyli karierę piłkarską (znacznik „Aktywna osoba” w bazie odznaczony).
// Zasada użytkownika (2026-12-21): aktywny = jeszcze gra w piłkę, więc może dostać powołanie — rezygnacja z kadry
// (Grosicki, Szczęsny) nie odbiera aktywności; podział na aktywnych piłkarzy i reprezentantów — w innym module serwisu.
type DebutGrouping = 'none' | 'year' | 'decade' | 'match' | 'last'

type DebutSortKey = 'number' | 'year' | 'count' | 'age' | 'goals' | 'cards'
const DEBUT_SORT_KEYS: readonly DebutSortKey[] = ['number', 'year', 'count', 'age', 'goals', 'cards']

const STAT_KEYS: readonly StatKey[] = [
  'appearances', 'starts', 'startsPct', 'subIn', 'subInPct', 'subOff', 'fullMatches', 'minutesPerMatch', 'captain', 'captainGoals', 'captainPct', 'minutes', 'bench',
  'goals', 'goalsPerMatch', 'goalMatchesPct', 'minutesPerGoal', 'assists', 'goalsAssists', 'ownGoals', 'subGoals', 'subGoalsPct',
  'penTaken', 'penGoals', 'penSaved', 'penMissed', 'penRate', 'soTaken', 'soScored', 'soSaved', 'soMissed', 'soRate',
  'yellow', 'yellowPerMatch', 'minutesPerYellow', 'red', 'redDirect', 'redSecondYellow',
  'gkConceded', 'gkConcededPerMatch', 'minutesPerConceded', 'cleanSheets',
  'gkPenFaced', 'gkPenSaved', 'gkPenConceded', 'gkPenMissed', 'gkPenSaveRate',
  'gkSoFaced', 'gkSoSaved', 'gkSoConceded', 'gkSoMissed', 'gkSoSaveRate',
  'etMatches', 'etWins', 'etDraws', 'etLosses', 'etMinutes', 'etGoals',
  'wins', 'draws', 'losses', 'decided', 'points', 'ppm', 'winPct', 'pitchFor', 'pitchAgainst', 'pitchDiff', 'period', 'span', 'teamMatches', 'teamShare', 'age', 'ageMatch', 'birthPlace',
  'youngest', 'youngestPct', 'oldest', 'oldestPct', 'coachMatches', 'coachPpm', 'dualMatches', 'dualPpm',
  'oppCount', 'oppValue', 'oppHit', 'oppPct',
  ...COMEBACK_KEYS,
  ...MULTI_STAT_KEYS,
  'mSpan', 'mEntry',
  ...FASTEST_STAT_KEYS,
  ...DUET_STAT_KEYS,
]

// Debiuty — statystyki, które mogą stać w kolumnie zmiennej na telefonie.
type DebutStat = 'age' | 'goals' | 'cards'
const DEBUT_STATS: readonly DebutStat[] = ['age', 'goals', 'cards']
function isDebutStat(key: string): key is DebutStat {
  return (DEBUT_STATS as readonly string[]).includes(key)
}
type ShowKey = StatKey | DebutStat
const SHOW_KEYS: readonly ShowKey[] = [...STAT_KEYS, 'age', 'cards']

function parseList<T extends string>(raw: string | null, allowed: readonly T[]): T[] {
  if (!raw) return []
  return raw.split(',').filter((v): v is T => (allowed as readonly string[]).includes(v))
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const mode: Mode = params.get('playerMode') === 'rivals' ? 'rivals' : 'poland'
  const rawTab = params.get('tab')
  // Rywale: bez Występów i Debiutów. Dawne adresy Rywale → Ogólne → Wiek / Rozpiętość (2026-12-02) — zakładka Wiek.
  const rawView = params.get('view')
  const legacyAge = (rawTab === null || rawTab === 'general') && (rawView === 'age' || rawView === 'span')
  // Polska: Rozpiętość w Występach (2026-12-07) — dawne adresy Wiek → Rozpiętość prowadzą tam.
  const polandSpan = mode === 'poland' && rawView === 'span' && (legacyAge || rawTab === 'age')
  const tab: Tab = polandSpan
    ? 'apps'
    : legacyAge
    ? 'age'
    : rawTab === 'goals' || rawTab === 'penalties' || rawTab === 'cards' || rawTab === 'keepers' || rawTab === 'age'
      || ((rawTab === 'apps' || rawTab === 'debuts') && mode === 'poland')
      ? rawTab
      : 'general'
  const rawSort = params.get('sort')
  return {
    ...readMatchFilters(params),
    mode,
    tab,
    q: params.get('q') ?? '',
    status: params.get('status') === 'active' ? 'active' : 'all',
    // Dawny adres `status=mark` = samo wyróżnienie.
    mark: params.get('mark') === '1' || params.get('status') === 'mark',
    sort: rawSort && (STAT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as StatKey) : null,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    dsort: parseList(params.get('dsort'), DEBUT_SORT_KEYS)[0] ?? null,
    ddir: params.get('ddir') === 'asc' ? 'asc' : 'desc',
    dgroup: (['year', 'decade', 'match', 'last'] as const).find((value) => value === params.get('dgroup')) ?? 'none',
    dgoal: params.get('dgoal') === '1',
    smooth: params.get('smooth') === '1',
    line: params.get('line') === '1',
    listView: legacyAge && rawView === 'age' ? 'all' : LIST_VIEWS.find((view) => view === rawView) ?? 'all',
    keepers: params.get('gk') === 'outfield' ? 'outfield' : params.get('gk') === 'only' ? 'only' : 'all',
    // Dawne adresy `view=multi` / `view=over5` (gdy „>1” / „>5” były widokami).
    // Dawne adresy: `view=played` (gdy „>0” był widokiem Ogólnych), `view=multi` / `view=over5`.
    minApps: params.get('min') === '5' || params.get('view') === 'over5'
      ? 'gt5'
      : params.get('min') === '1' || params.get('view') === 'multi'
        ? 'gt1'
        : params.get('min') === '0' || params.get('view') === 'played' ? 'gt0' : 'all',
    show: SHOW_KEYS.find((key) => key === params.get('show')) ?? null,
    as: params.get('as') === 'chart' ? 'chart' : params.get('as') === 'map' ? 'map' : 'table',
    mshow: params.get('mshow') === 'players'
      ? 'players'
      : STAT_KEYS.find((key) => key === params.get('mshow')) ?? MAP_ONLY_KEYS.find((key) => key === params.get('mshow')) ?? null,
    cshow: params.get('cshow') === 'age' ? 'age' : params.get('cshow') === 'share' ? 'share' : null,
    mgroup: params.get('mg') === 'player' ? 'player' : 'match',
    mcount: MULTI_BUCKETS.find((bucket) => MULTI_BUCKET_PARAM[bucket] === params.get('mc')) ?? 'all',
    msub: params.get('sub') === '1',
    fgoals: FASTEST_TARGETS.find((target) => String(target) === params.get('ng')) ?? DEFAULT_FASTEST_TARGET,
    dview: params.get('dv') === 'pair' ? 'pair' : 'scorer',
    dmin: params.get('dmin') === '3' ? 'gt3' : params.get('dmin') === '1' ? 'gt1' : 'all',
    omeasure: OPPONENT_MEASURES.find((measure) => measure !== 'goal' && measure === params.get('om')) ?? 'goal',
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.mode === 'rivals') params.set('playerMode', 'rivals')
  if (state.tab !== 'general') params.set('tab', state.tab)
  if (state.q.trim()) params.set('q', state.q.trim())
  if (state.status !== 'all') params.set('status', state.status)
  if (state.mark) params.set('mark', '1')
  writeMatchFilters(params, state)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  if (state.dsort) params.set('dsort', state.dsort)
  if (state.dsort && state.ddir === 'asc') params.set('ddir', 'asc')
  if (state.mode === 'poland' && state.dgroup !== 'none') params.set('dgroup', state.dgroup)
  if (state.mode === 'poland' && state.dgroup === 'last' && state.dgoal) params.set('dgoal', '1')
  if (state.listView !== 'all') params.set('view', state.listView)
  if (state.keepers !== 'all') params.set('gk', state.keepers)
  if (state.minApps !== 'all') params.set('min', state.minApps === 'gt5' ? '5' : state.minApps === 'gt1' ? '1' : '0')
  if (state.show) params.set('show', state.show)
  if (state.as !== 'table') params.set('as', state.as)
  if (state.mshow) params.set('mshow', state.mshow)
  if (state.cshow && state.as === 'chart') params.set('cshow', state.cshow)
  if (state.smooth && state.as === 'chart' && state.tab === 'debuts' && state.dgroup === 'year' && state.cshow === 'age') params.set('smooth', '1')
  if (state.line && state.as === 'chart' && state.mode === 'poland' && state.tab === 'age' && state.listView === 'all') params.set('line', '1')
  if (state.mgroup !== 'match') params.set('mg', state.mgroup)
  if (state.mcount !== 'all') params.set('mc', MULTI_BUCKET_PARAM[state.mcount])
  if (state.msub) params.set('sub', '1')
  if (state.fgoals !== DEFAULT_FASTEST_TARGET) params.set('ng', String(state.fgoals))
  if (state.dview !== 'scorer') params.set('dv', state.dview)
  if (state.dmin !== 'all') params.set('dmin', state.dmin === 'gt3' ? '3' : '1')
  if (state.listView === 'opponents' && state.omeasure !== 'goal') params.set('om', state.omeasure)
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Logika filtrów (zgodna z dotychczasową listą piłkarzy)
// ---------------------------------------------------------------------------

// Perspektywa filtrów meczów: piłkarze Polski = Polska, rywale = przeciwnik Polski.
function perspectiveOf(mode: Mode): Perspective {
  return mode === 'poland' ? 'poland' : 'opponent'
}

function playerTeamName(row: PlayerRow): string | null {
  return teamNameOfSide(row.match, row.side)
}

// Rywal z perspektywy drużyny zawodnika (dla debiutów: rywal Polski).
function isPlayerHome(row: PlayerRow): boolean {
  return row.side === 1 ? true : row.side === 2 ? false : row.match.polandSide !== 2
}

function opponentName(row: PlayerRow): string {
  return isPlayerHome(row) ? row.match.awayTeamName : row.match.homeTeamName
}

function opponentFifa(row: PlayerRow): string | null {
  return isPlayerHome(row) ? row.match.awayFifa : row.match.homeFifa
}

function emptyStats(): PlayerStats {
  const stats: Record<string, number | null> = { rows: 0, firstDay: null, lastDay: null, goalMatches: 0 }
  for (const key of STAT_KEYS) stats[key] = NULLABLE_STATS.includes(key) ? null : 0
  return stats as PlayerStats
}

// Powroty (`findComebacks` — przerwy od roku, bez czasu wojny): liczby najdłuższej przerwy trafiają do statystyk
// (sortowanie, kolumny), lista przerw (od najdłuższej) — wynik funkcji (PlayerEntry.comebacks).
function applyComeback(stats: PlayerStats, rows: readonly PlayerRow[], scopeDates: readonly string[]): ComebackGap[] {
  const gaps = findComebacks(rows, scopeDates)
  const best = gaps[0]
  if (!best) return gaps
  stats.cbGap = best.days
  stats.cbYears = Number(best.back.match.date.slice(0, 4))
  stats.cbMissed = best.missed
  stats.cbBeforeApps = best.beforeApps
  stats.cbBeforeGoals = best.beforeGoals
  stats.cbAfterApps = best.afterApps
  stats.cbAfterGoals = best.afterGoals
  return gaps
}
const NO_COMEBACKS: readonly ComebackGap[] = []
// Przerwa jak Rozpiętość (lata i dni; telefon — lata z jednym miejscem po przecinku) — bez czasu wojny; lata odejścia
// i powrotu.
function formatComeback(gap: ComebackGap | undefined, key: 'cbGap' | 'cbYears', compact = false): string {
  if (!gap) return '–'
  if (key === 'cbYears') return `${gap.leave.match.date.slice(0, 4)} → ${gap.back.match.date.slice(0, 4)}`
  if (compact) return `${(gap.days / 365.2425).toFixed(1).replace('.', ',')} l.`
  const span = ageAt(gap.leave.match.date, gap.effectiveEnd)
  return span ? formatAge(span) : '–'
}
// Dopisek do dymków przy przerwie przez wojnę: pełny czas i czas bez meczów kadry (nie wliczony).
function comebackWarNote(gap: ComebackGap): string {
  if (gap.warDays === 0) return ''
  const total = ageAt(gap.leave.match.date, gap.back.match.date)
  return `\nPełny czas: ${total ? formatAge(total) : '–'} — bez ${formatNumber(gap.warDays)} dni wojny (kadra nie grała ${formatDate(WAR_BREAK.from)} – ${formatDate(WAR_BREAK.to)})`
}

// Koniec meczu w minutach: 120 po dogrywce, inaczej 90; mecz przerwany (wynik z boiska) — minuta przerwania, więc
// grający do końca to nie „zmieniony”, a pełny mecz (Malta 1980, 77 minut).
function regularEnd(match: PublicMatch): number {
  return matchRegularEnd(match.resultType, match.abandonedMinute)
}

// multi — miara widoku „2+” (Wg piłkarzy): liczy mecze z co najmniej 2 według niej; poza tymi widokami — null (zera).
function computeStats(rows: readonly PlayerRow[], multi: ((row: PlayerRow) => number) | null = null): PlayerStats {
  const stats = emptyStats()
  for (const row of rows) {
    stats.rows += 1
    if (row.played) {
      stats.appearances += 1
      const day = dayOf(row.match.date)
      if (stats.firstDay === null || day < stats.firstDay) stats.firstDay = day
      if (stats.lastDay === null || day > stats.lastDay) stats.lastDay = day
      if (row.outcome) {
        stats.decided += 1
        if (row.outcome === 'W') stats.wins += 1
        else if (row.outcome === 'D') stats.draws += 1
        else stats.losses += 1
      }
      stats.pitchFor += row.pitchGoalsFor
      stats.pitchAgainst += row.pitchGoalsAgainst
      if (row.goals > 0) stats.goalMatches += 1
      if (row.isStarting === true) {
        stats.starts += 1
        if (row.minutes < regularEnd(row.match)) stats.subOff += 1
        else if (row.red === 0) stats.fullMatches += 1
      } else if (row.isStarting === false) {
        stats.subIn += 1
        stats.subGoals += row.goals
      }
      if (row.isCaptain) {
        stats.captain += 1
        stats.captainGoals += row.goals
      }
      // Bramkarz: czyste konto = nie puścił gola przez czas, który grał (bez względu na minuty).
      if (row.position === 'GK') {
        stats.gkConceded += row.gkConceded
        if (row.gkConceded === 0) stats.cleanSheets += 1
      }
    }
    stats.ownGoals += row.ownGoals
    stats.penGoals += row.penGoals
    stats.penSaved += row.penSaved
    stats.penMissed += row.penMissed
    stats.soScored += row.soScored
    stats.soSaved += row.soSaved
    stats.soMissed += row.soMissed
    stats.gkPenSaved += row.gkPenSaved
    stats.gkPenConceded += row.gkPenConceded
    stats.gkPenMissed += row.gkPenMissed
    stats.gkSoSaved += row.gkSoSaved
    stats.gkSoConceded += row.gkSoConceded
    stats.gkSoMissed += row.gkSoMissed
    // Dogrywka: mecz liczy się, gdy zawodnik był na boisku w dogrywce; wynik — wynik meczu po dogrywce.
    if (row.etMinutes > 0) {
      stats.etMatches += 1
      if (row.outcome === 'W') stats.etWins += 1
      else if (row.outcome === 'D') stats.etDraws += 1
      else if (row.outcome === 'L') stats.etLosses += 1
    }
    stats.etMinutes += row.etMinutes
    stats.etGoals += row.etGoals
    if (row.bench) stats.bench += 1
    stats.minutes += row.minutes
    stats.goals += row.goals
    stats.assists += row.assists
    if (multi) {
      const value = multi(row)
      if (value >= 2) {
        stats.mMatches += 1
        if (value >= 3) stats.m3 += 1
        if (value >= 4) stats.m4 += 1
        if (row.classicHatTrick) stats.mClassic += 1
      }
    }
    // Żółte = wszystkie żółte kartoniki; druga żółta liczy się też jako czerwona.
    stats.yellow += row.yellow + row.secondYellow
    stats.red += row.red
    stats.redSecondYellow += row.secondYellow
    stats.redDirect += Math.max(0, row.red - row.secondYellow)
  }
  stats.yellowPerMatch = stats.appearances > 0 ? stats.yellow / stats.appearances : 0
  stats.minutesPerYellow = everyMinutes(stats.minutes, stats.yellow)
  stats.goalsPerMatch = stats.appearances > 0 ? stats.goals / stats.appearances : 0
  stats.goalMatchesPct = stats.appearances > 0 ? stats.goalMatches / stats.appearances : null
  stats.minutesPerGoal = everyMinutes(stats.minutes, stats.goals)
  stats.subGoalsPct = stats.goals > 0 ? stats.subGoals / stats.goals : null
  stats.goalsAssists = stats.goals + stats.assists
  stats.points = stats.wins * 3 + stats.draws
  stats.ppm = stats.decided > 0 ? stats.points / stats.decided : null
  stats.winPct = stats.decided > 0 ? stats.wins / stats.decided : null
  stats.pitchDiff = stats.pitchFor - stats.pitchAgainst
  stats.period = stats.firstDay !== null ? Number(dateOfDay(stats.firstDay).slice(0, 4)) : null
  stats.span = stats.firstDay !== null && stats.lastDay !== null && stats.lastDay > stats.firstDay ? stats.lastDay - stats.firstDay : null
  stats.minutesPerMatch = stats.appearances > 0 ? stats.minutes / stats.appearances : 0
  stats.startsPct = stats.appearances > 0 ? stats.starts / stats.appearances : null
  stats.subInPct = stats.appearances > 0 ? stats.subIn / stats.appearances : null
  stats.captainPct = stats.appearances > 0 ? stats.captain / stats.appearances : null
  stats.penTaken = stats.penGoals + stats.penSaved + stats.penMissed
  stats.penRate = stats.penTaken > 0 ? stats.penGoals / stats.penTaken : null
  stats.soTaken = stats.soScored + stats.soSaved + stats.soMissed
  stats.soRate = stats.soTaken > 0 ? stats.soScored / stats.soTaken : null
  stats.gkConcededPerMatch = stats.appearances > 0 ? stats.gkConceded / stats.appearances : 0
  stats.minutesPerConceded = everyMinutes(stats.minutes, stats.gkConceded)
  stats.gkPenFaced = stats.gkPenSaved + stats.gkPenConceded + stats.gkPenMissed
  stats.gkPenSaveRate = stats.gkPenFaced > 0 ? stats.gkPenSaved / stats.gkPenFaced : null
  stats.gkSoFaced = stats.gkSoSaved + stats.gkSoConceded + stats.gkSoMissed
  stats.gkSoSaveRate = stats.gkSoFaced > 0 ? stats.gkSoSaved / stats.gkSoFaced : null
  return stats
}

// „Co ile minut” (Żółta/min, Gol/min, Pusz./min): minuty ÷ zdarzenia. Bez zdarzenia przy rozegranych minutach —
// „nigdy” (decyzja użytkownika 2026-12-08): to najlepszy wynik, nie brak danych — dawniej „–” zawsze na końcu, więc
// bramkarz bez puszczonego gola był na dole także przy „najrzadziej” (najlepsi na górze). Zapis jako nieskończoność:
// przy „najrzadziej” na górze, przy „najczęściej” na dole, między sobą — po minutach. Bez minut — brak danych („–”).
const NEVER = Number.POSITIVE_INFINITY
const EVERY_MINUTES_KEYS: readonly StatKey[] = ['minutesPerYellow', 'minutesPerGoal', 'minutesPerConceded']
function everyMinutes(minutes: number, events: number): number | null {
  if (events > 0) return minutes / events
  return minutes > 0 ? NEVER : null
}
// Dymek przy „nigdy”: ile minut bez zdarzenia.
function neverTooltip(key: StatKey, minutes: number): string {
  const time = `${formatNumber(minutes)} min`
  if (key === 'minutesPerConceded') return `Nie puścił gola — ${time} w bramce`
  if (key === 'minutesPerGoal') return `Bez gola — ${time} na boisku`
  return `Bez żółtej kartki — ${time} na boisku (mecze od 1970 r.)`
}

// Wartość w komórce: średnia na mecz z dwoma miejscami po przecinku, minuty zaokrąglone, brak — „–”.
function formatStat(stats: PlayerStats, key: StatKey, compact = false): string {
  if (key === 'period') {
    if (stats.firstDay === null || stats.lastDay === null) return '–'
    const first = dateOfDay(stats.firstDay).slice(0, 4)
    const last = dateOfDay(stats.lastDay).slice(0, 4)
    return first === last ? first : `${first}–${last}`
  }
  if (key === 'span') {
    if (stats.span === null || stats.firstDay === null || stats.lastDay === null) return '–'
    // Telefon: poniżej roku — dni, dalej lata z jednym miejscem po przecinku.
    if (compact) return stats.span < 365 ? `${stats.span} ${stats.span === 1 ? 'dzień' : 'dni'}` : `${(stats.span / 365.2425).toFixed(1).replace('.', ',')} l.`
    const age = ageAt(dateOfDay(stats.firstDay), dateOfDay(stats.lastDay))
    return age ? formatAge(age) : '–'
  }
  // Powroty: przerwa i lata — z przerwy (`formatComeback`, z PlayerEntry.comebacks); tu tylko zapas.
  if (key === 'cbGap') return stats.cbGap === null ? '–' : `${(stats.cbGap / 365.2425).toFixed(1).replace('.', ',')} l.`
  if (key === 'cbYears') return '–'
  // Powroty: mecze i gole przed przerwą / od powrotu w jednej kolumnie — „mecze/gole” (bez sortowania).
  if (key === 'cbBeforeApps' || key === 'cbAfterApps') {
    const goals = key === 'cbBeforeApps' ? stats.cbBeforeGoals : stats.cbAfterGoals
    return stats[key] === null ? '–' : `${stats[key]}/${goals ?? 0}`
  }
  const value = stats[key]
  if (value === null) return '–'
  return formatStatValue(key, value)
}

function formatStatValue(key: StatKey, value: number): string {
  if (value === NEVER) return 'nigdy'
  if (key === 'yellowPerMatch' || key === 'goalsPerMatch' || key === 'gkConcededPerMatch') return value.toFixed(2).replace('.', ',')
  if (key === 'ppm' || key === 'coachPpm' || key === 'dualPpm') return value.toFixed(2).replace('.', ',')
  if (key === 'pitchDiff') return `${value > 0 ? '+' : ''}${formatNumber(value)}`
  if (key === 'penRate' || key === 'soRate' || key === 'gkPenSaveRate' || key === 'gkSoSaveRate' || key === 'startsPct' || key === 'subInPct' || key === 'captainPct' || key === 'winPct' || key === 'goalMatchesPct' || key === 'subGoalsPct' || key === 'youngestPct' || key === 'oldestPct' || key === 'teamShare' || key === 'oppPct') {
    return `${Math.round(value * 100)}%`
  }
  // Średnie minut — liczba całkowita.
  return formatNumber(Math.round(value))
}

// Duety: wartość kolumny dla wiersza duetu (sortowanie; komórki — `duetCell`).
function duetValue(duet: Duet<PublicMatch>, key: StatKey): number {
  if (key === 'dMatches') return duet.matches
  if (key === 'dGoalShare') return duet.goalShare
  if (key === 'dAssistShare') return duet.assistShare
  return duet.goals.length
}

// Razem: wartość kolumny dla wiersza pary (sortowanie; komórki — `pairCell`).
function pairValue(pair: Pair<PublicMatch>, key: StatKey): number {
  if (key === 'pMatches') return pair.matches
  if (key === 'pShare') return pair.share
  if (key === 'pPerMatch') return pair.perMatch
  return pair.goals.length
}

function normalizeText(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function ageAt(birthDate: string | null, date: string): { years: number; days: number } | null {
  if (!birthDate) return null
  const [by, bm, bd] = birthDate.split('-').map(Number)
  const [y, m, d] = date.split('-').map(Number)
  let years = y - by
  if (m < bm || (m === bm && d < bd)) years -= 1
  const lastBirthday = Date.UTC(by + years, bm - 1, bd)
  const days = Math.round((Date.UTC(y, m - 1, d) - lastBirthday) / 86_400_000)
  return { years, days }
}

function formatAge(age: { years: number; days: number }): string {
  return `${age.years} l. ${age.days} ${age.days === 1 ? 'dzień' : 'dni'}`
}

function debutantsWord(count: number): string {
  return count === 1 ? 'debiutant' : 'debiutantów'
}

// Liczba pozycji w belce nagłówkowej (KvHeadCount) — rzeczownik = czym jest wiersz.
const PLAYER_WORDS = ['zawodnik', 'zawodników', 'zawodników'] as const
const DEBUTANT_WORDS = ['debiutant', 'debiutantów', 'debiutantów'] as const

function pluralPl(count: number, one: string, few: string, many: string): string {
  if (count === 1) return one
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
}

function ageInDays(birthDate: string | null, date: string): number | null {
  if (!birthDate) return null
  const [by, bm, bd] = birthDate.split('-').map(Number)
  const [y, m, d] = date.split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(by, bm - 1, bd)) / 86_400_000)
}

// Kolumny wiersza debiutu: numer | data | nazwisko (trener) | wiek | gole | kartki | mecz | dorobek. Do 2026-12-08
// ostatnia kolumna była miejscem na okrągłą strzałkę belki grupy — teraz strzałka stoi przy roku / meczu (`kvGroupRowClass`).
const DEBUT_GRID = 'grid grid-cols-[2.25rem_6rem_minmax(11rem,1fr)_6.75rem_4rem_4rem_8.5rem_6.25rem] items-center gap-2'
// Wiersz meczu (widok „Wg meczu”): data | rywal (trener) | liczba debiutantów | rozgrywki | wynik | gole debiutantów.
const MATCH_GRID = 'grid grid-cols-[8.25rem_minmax(11rem,1fr)_8rem_7rem_8.5rem_6rem] items-center gap-2'


function formatNumber(value: number): string {
  return value.toLocaleString('pl-PL')
}

// Liczba na mecz z dwoma miejscami po przecinku („0,15”) — wykres Wiek → Gole na mecz.
function perMatchText(value: number): string {
  return value.toFixed(2).replace('.', ',')
}

// ---------------------------------------------------------------------------
// Kolumny rankingu
// ---------------------------------------------------------------------------

// width — szerokość kolumny na komputerze w rem (domyślnie COL_WIDTH_REM); węższe tam, gdzie napis jest krótki.
// pokaz — nazwa w „Według” na telefonie, gdy zależy od widoku (inaczej POKAZ_LABELS).
// summary — nazwa w pierwszej linijce rozwinięcia na telefonie, gdy sam napis kolumny nie wystarcza (np. „Mecze przed”).
// short — napis w nagłówku na telefonie (bez podpisów grup), gdy sam napis kolumny nie wystarcza (np. „Najmł.”).
type StatColumn = { key: StatKey; label: string; title: string; icon: ReactNode; width?: number; tone?: KvTone; sortable?: boolean; pokaz?: string; summary?: string; short?: string }
type StatGroup = { label: string; columns: StatColumn[] }

const ICON = 'h-4 w-4'
const COL_APPEARANCES: StatColumn = { key: 'appearances', label: 'Mecze', title: 'Występy', icon: <PitchIcon className={`${ICON} text-[var(--kv-icon)]`} /> }

const COL_MINUTES: StatColumn = { key: 'minutes', label: 'Minuty', title: 'Rozegrane minuty', icon: <ClockIcon className={`${ICON} text-[var(--kv-icon)]`} /> }
const COL_BENCH: StatColumn = { key: 'bench', label: 'W kadrze', title: 'W kadrze meczowej bez wejścia na boisko (na ławce)', icon: <BenchIcon className={`${ICON} text-[var(--kv-icon)]`} /> }
const COL_YELLOW: StatColumn = { key: 'yellow', label: 'Żółte', title: 'Żółte kartki', icon: <YellowCardIcon className={ICON} /> }
const COL_RED: StatColumn = { key: 'red', label: 'Czerwone', title: 'Czerwone kartki łącznie', icon: <RedCardIcon className={ICON} /> }

// Ogólne — przegląd: po dwie najważniejsze liczby z występów, goli i kartek.
const GENERAL_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES, COL_MINUTES] },
  {
    label: 'Gole',
    columns: [
      { key: 'goals', label: 'Gole', title: 'Gole', icon: <GoalIcon className={ICON} /> },
      { key: 'assists', label: 'Asysty', title: 'Asysty', icon: <AssistIcon className={ICON} /> },
    ],
  },
  { label: 'Kartki', columns: [COL_YELLOW, COL_RED] },
]
// Urodzeni w Polsce (Rywale, 2026-12-21): na początku miejsce urodzenia (wyjaśnia, czemu zawodnik jest na liście),
// dalej mecze, gole i kartki (jak w pomyśle użytkownika) — bez Minut i Asyst, żeby tabela miała szerokość „Wszyscy”
// (przy 1440 px nazwiska z okresem mieszczą się w całości). Liczby takie same jak w „Wszyscy”. Miejsce — do dwóch
// linijek. Telefon: miejsce w pierwszej linijce rozwinięcia.
const COL_BIRTH_PLACE: StatColumn = {
  key: 'birthPlace',
  label: 'Miejsce',
  title: 'Miejsce urodzenia: miasto, a gdy w dniu urodzenia albo dziś to nie Polska — kraj z dnia urodzenia i dzisiejszy („Wrocław, Niemcy (dziś Polska)”)',
  icon: null,
  width: 11,
  sortable: false,
  summary: 'Urodzony',
}
const BORN_POLAND_GROUPS: StatGroup[] = [
  { label: 'Urodzony', columns: [COL_BIRTH_PLACE] },
  { label: 'Występy', columns: [COL_APPEARANCES] },
  { label: 'Gole', columns: [{ key: 'goals', label: 'Gole', title: 'Gole przeciw Polsce (także z karnych; bez samobójczych)', icon: <GoalIcon className={ICON} /> }] },
  { label: 'Kartki', columns: [COL_YELLOW, COL_RED] },
]

// Występy (tylko reprezentanci Polski).
// Występy (tylko reprezentanci Polski): „Wszyscy” — Mecze, Minuty, Min/mecz; widoki z własnymi kolumnami:
// „1. skład”, „Ławka”, „Kapitan”, „0” (tylko ławka).
const APPS_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  {
    label: 'Minuty',
    columns: [
      COL_MINUTES,
      { key: 'minutesPerMatch', label: 'Min/mecz', title: 'Minut średnio na mecz (minuty / występy)', icon: null },
    ],
  },
]
const APPS_START_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  {
    label: 'Pierwszy skład',
    columns: [
      { key: 'starts', label: '1. skład', title: 'Mecze w pierwszym składzie', icon: <StartingElevenIcon className={ICON} /> },
      { key: 'startsPct', label: '% 1. skład', title: 'Procent meczów w pierwszym składzie (1. skład / mecze)', icon: null },
      { key: 'subOff', label: 'Zmieniony', title: 'Zmieniony — z pierwszego składu, zszedł przed końcem meczu', icon: <SubOffPitchIcon className={ICON} /> },
      { key: 'fullMatches', label: 'Pełne', title: 'Pełne mecze — od początku do końca (z dogrywką), bez czerwonej kartki', icon: null },
    ],
  },
]
const APPS_SUB_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  {
    label: 'Ławka',
    columns: [
      { key: 'subIn', label: 'Z ławki', title: 'Wszedł z ławki', icon: <SubOnPitchIcon className={ICON} /> },
      { key: 'subInPct', label: '% z ławki', title: 'Procent meczów z wejściem z ławki (z ławki / mecze)', icon: null },
      COL_BENCH,
    ],
  },
]
const APPS_CAPTAIN_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  {
    label: 'Kapitan',
    columns: [
      { key: 'captain', label: 'Kapitan', title: 'Mecze jako kapitan (z opaską)', icon: null },
      { key: 'captainGoals', label: 'Gole kap.', title: 'Gole w meczach jako kapitan', icon: <GoalIcon className={ICON} /> },
      { key: 'captainPct', label: '% kapitan', title: 'Procent meczów jako kapitan (kapitan / mecze)', icon: null },
    ],
  },
]
const APPS_ZERO_GROUPS: StatGroup[] = [{ label: 'W kadrze', columns: [COL_BENCH] }]
// Powroty: najdłuższa przerwa (co najmniej rok) — jedyna kolumna z sortowaniem; reszta opisuje tę przerwę.
// Bez „Mecze” razem (= przed + po). Mecze i gole przed / po — po jednej kolumnie „mecze/gole” (bez sortowania, więc
// można scalić; oszczędza miejsce — 2026-12-07).
const APPS_COMEBACK_GROUPS: StatGroup[] = [
  {
    label: 'Powrót',
    columns: [
      { key: 'cbGap', label: 'Przerwa', title: 'Najdłuższa przerwa między dwoma kolejnymi występami (co najmniej rok; bez czasu wojny, gdy kadra nie grała) — lata i dni', icon: null, width: 7.5 },
      { key: 'cbYears', label: 'Lata', title: 'Rok ostatniego meczu przed przerwą → rok powrotu (daty i rywale w dymku)', icon: null, width: 7, sortable: false },
      { key: 'cbMissed', label: 'Opuszczone', title: 'Mecze reprezentacji w czasie przerwy (w zakresie filtrów)', icon: null, width: 6, sortable: false },
    ],
  },
  {
    label: 'Mecze / gole',
    columns: [
      { key: 'cbBeforeApps', label: 'Przed', title: 'Mecze / gole przed przerwą (do ostatniego meczu przed nią)', icon: null, width: 4.75, sortable: false, summary: 'Mecze/gole przed' },
      { key: 'cbAfterApps', label: 'Po', title: 'Mecze / gole od meczu powrotu', icon: null, width: 4.75, sortable: false, summary: 'Mecze/gole po' },
    ],
  },
]

const COL_GOAL: StatColumn = { key: 'goals', label: 'Gole', title: 'Gole (także z rzutów karnych; bez samobójczych)', icon: <GoalIcon className={ICON} /> }
const COL_GOALS_PER_MATCH: StatColumn = { key: 'goalsPerMatch', label: 'Śr. na mecz', title: 'Gole średnio na mecz (gole / występy)', icon: null }
const GOAL_REST_COLUMNS: StatColumn[] = [
  { key: 'minutesPerGoal', label: 'Gol/min', title: 'Co ile rozegranych minut gol (minuty / gole); „nigdy” — bez gola', icon: null },
  { key: 'assists', label: 'Asysty', title: 'Asysty', icon: <AssistIcon className={ICON} /> },
  { key: 'goalsAssists', label: 'Gole+asysty', title: 'Gole i asysty razem', icon: null },
]
const GOAL_COLUMNS: StatColumn[] = [COL_GOAL, COL_GOALS_PER_MATCH, ...GOAL_REST_COLUMNS]
// „% z golem” — regularność (średnią na mecz zawyża jeden mecz z kilkoma golami). Tylko Polska → Wszyscy: rywale
// mają zwykle 1–3 mecze z Polską, w „Bez gola” zawsze 0%.
const COL_GOAL_MATCHES_PCT: StatColumn = { key: 'goalMatchesPct', label: '% z golem', title: 'Procent meczów z co najmniej jednym golem (mecze z golem / występy; gole z karnych się liczą, samobójcze nie)', icon: null, width: 6 }
const GOAL_POLAND_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  { label: 'Gole', columns: [COL_GOAL, COL_GOALS_PER_MATCH, COL_GOAL_MATCHES_PCT, ...GOAL_REST_COLUMNS] },
]
// Z ławki (Polska, decyzja użytkownika 2026-12-09): wejścia i gole po wejściu, potem wszystkie gole i jaka ich część
// padła z ławki. Bez „Gol/min z ławki” (użytkownik: niepotrzebne, a nawet mylące). Gole z 1. składu = różnica — bez
// osobnej kolumny. Lista: zawodnicy z co najmniej jednym wejściem z ławki. Wykres (forma „Wykres”): gole z 1. składu i z ławki według dekad.
const GOAL_SUB_GROUPS: StatGroup[] = [
  {
    label: 'Z ławki',
    columns: [
      { key: 'subIn', label: 'Wejścia', title: 'Wejścia z ławki (mecze, w których wszedł w trakcie gry)', icon: <SubOnPitchIcon className={ICON} />, pokaz: 'Wejścia z ławki' },
      { key: 'subGoals', label: 'Gole', title: 'Gole po wejściu z ławki (także z karnych; bez samobójczych)', icon: <GoalIcon className={ICON} />, pokaz: 'Gole z ławki', summary: 'Gole z ławki' },
    ],
  },
  {
    label: 'Wszystkie gole',
    columns: [
      { ...COL_GOAL, title: 'Wszystkie gole (z 1. składu i z ławki; także z karnych, bez samobójczych)', pokaz: 'Wszystkie gole', summary: 'Wszystkie gole' },
      { key: 'subGoalsPct', label: '% z ławki', title: 'Jaka część wszystkich goli zawodnika padła po wejściu z ławki (gole z ławki / wszystkie gole)', icon: null, width: 6, pokaz: '% z ławki (część wszystkich goli)' },
    ],
  },
]
const COL_OWN_GOALS: StatColumn = { key: 'ownGoals', label: 'Samob.', title: 'Gole samobójcze (Polska: dla rywali; Rywale: dla Polski)', icon: <OwnGoalIcon className={ICON} />, width: 5 }
// „Wszyscy” bez samobójów (mają osobny widok „Samobójcze”). Widoki tylko z kolumnami, które coś w nich mówią
// (2026-12-07): „Bez gola” — same Mecze (gole i średnie zawsze zerowe); „Samobójcze” — Mecze · Gole · Samob.
const GOAL_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  { label: 'Gole', columns: GOAL_COLUMNS },
]
const GOAL_NOGOAL_GROUPS: StatGroup[] = [{ label: 'Występy', columns: [COL_APPEARANCES] }]
// Najszybciej (Polska, 2026-12-14): kto najszybciej strzelił 10 / 20 / 30 / 50 goli — wg meczów (na start, rosnąco) i wg
// minut gry; mecz z N-tym golem (bez sortowania) i wiek w nim. Lista: zawodnicy z co najmniej N golami w zakresie
// filtrów. Kolumny według progu (podpisy mówią, o którego gola chodzi) — tabela, nie funkcja (React Compiler).
function fastestGroups(target: FastestTarget): StatGroup[] {
  return [
    {
      label: `Do ${target}. gola`,
      columns: [
        { key: 'fgMatches', label: 'Mecze', title: `Występy od debiutu do meczu z ${target}. golem włącznie (z uwzględnieniem filtrów: ${target}. gol w meczach z zakresu)`, icon: <PitchIcon className={`${ICON} text-[var(--kv-icon)]`} />, pokaz: `Mecze (do ${target}. gola)` },
        { key: 'fgMinutes', label: 'Minuty', title: `Minuty gry do ${target}. gola: wszystkie minuty we wcześniejszych meczach i minuty w meczu z golem do chwili gola (od wejścia na boisko, bez doliczonego czasu)`, icon: <ClockIcon className={`${ICON} text-[var(--kv-icon)]`} />, pokaz: `Minuty (do ${target}. gola)` },
        { key: 'fgMatch', label: 'Mecz', title: `Mecz, w którym strzelił ${target}. gola (data, wynik)`, icon: null, width: 14, sortable: false },
        { key: 'fgAge', label: 'Wiek', title: `Wiek w dniu meczu z ${target}. golem (lata i dni)`, icon: null, width: 8.5, pokaz: `Wiek (przy ${target}. golu)` },
      ],
    },
  ]
}
type FastestKey = `${FastestTarget}`
const FASTEST_BAR: ReadonlyArray<{ key: FastestKey; label: string; title: string }> = FASTEST_TARGETS.map((target) => ({
  key: `${target}`,
  label: `${target} goli`,
  title: `Kto najszybciej strzelił ${target} goli w kadrze — w ilu meczach i po ilu minutach gry (z uwzględnieniem filtrów)`,
}))
const FASTEST_GROUPS = Object.fromEntries(FASTEST_TARGETS.map((target) => [target, fastestGroups(target)])) as Record<FastestTarget, StatGroup[]>
// Duety (Polska, 2026-12-17, decyzja użytkownika): wiersz = strzelec i asystent (kolejność ma znaczenie). Mecze z golem
// duetu, gole duetu, jaka część goli strzelca (bez karnych — przy karnym nie ma asysty; napisane w dymku) i jaka część
// asyst asystenta. Bez progów i przełączników bramkarzy; kolejność na start — Gole.
const DUET_GROUPS: StatGroup[] = [
  {
    label: 'Duet',
    columns: [
      { key: 'dMatches', label: 'Mecze', title: 'Mecze, w których strzelec zdobył co najmniej jednego gola po podaniu asystenta (z uwzględnieniem filtrów)', icon: <PitchIcon className={`${ICON} text-[var(--kv-icon)]`} />, pokaz: 'Mecze (z golem duetu)' },
      { key: 'dGoals', label: 'Gole', title: 'Gole strzelca po podaniu asystenta (z uwzględnieniem filtrów)', icon: <GoalIcon className={ICON} />, pokaz: 'Gole duetu' },
    ],
  },
  {
    label: 'Część dorobku',
    columns: [
      { key: 'dGoalShare', label: '% goli strzelca', short: '% goli', summary: '% goli strzelca', title: 'Jaka część goli strzelca padła po podaniu tego asystenta: gole duetu / gole strzelca bez karnych (przy karnym nie ma asysty — z karnymi procent byłby zaniżony)', icon: null, width: 8, pokaz: '% goli strzelca (bez karnych)' },
      { key: 'dAssistShare', label: '% asyst asystenta', short: '% asyst', summary: '% asyst asystenta', title: 'Jaka część asyst asystenta trafiła do tego strzelca: gole duetu / wszystkie asysty asystenta', icon: null, width: 8.5, pokaz: '% asyst asystenta' },
    ],
  },
]
// Razem (Polska, 2026-12-17, decyzja użytkownika): para bez kolejności — gole jednego po podaniu drugiego w obie strony.
// Mecze razem na boisku (obaj jednocześnie), gole pary, jaka część goli Polski w tym czasie (także karne i samobóje
// rywala), gole pary na mecz razem.
const PAIR_GROUPS: StatGroup[] = [
  {
    label: 'Razem',
    columns: [
      { key: 'pMatches', label: 'Mecze', title: 'Mecze, w których obaj byli jednocześnie na boisku (z uwzględnieniem filtrów)', icon: <PitchIcon className={`${ICON} text-[var(--kv-icon)]`} />, pokaz: 'Mecze razem (obaj na boisku)' },
    ],
  },
  {
    label: 'Gole pary',
    columns: [
      { key: 'pGoals', label: 'Gole', title: 'Gole jednego po podaniu drugiego — w obie strony (z uwzględnieniem filtrów)', icon: <GoalIcon className={ICON} />, pokaz: 'Gole pary (z podania partnera)' },
      { key: 'pShare', label: '% goli Polski', short: '% goli', summary: '% goli Polski', title: 'Jaka część goli Polski padła z podania partnera: gole pary / wszystkie gole Polski, gdy obaj byli na boisku (także karne i samobóje rywala)', icon: null, width: 7.5, pokaz: '% goli Polski (gdy obaj na boisku)' },
      { key: 'pPerMatch', label: 'Gole/mecz', short: 'Na mecz', summary: 'Gole/mecz', title: 'Gole pary średnio na mecz razem (gole pary / mecze razem)', icon: null, width: 6.5, pokaz: 'Gole/mecz (gole pary na mecz razem)' },
    ],
  },
]
type DuetView = 'scorer' | 'pair'
type DuetMin = 'all' | 'gt1' | 'gt3'
const DUET_MIN_GOALS: Record<DuetMin, number> = { all: 0, gt1: 1, gt3: 3 }
const DUET_MIN_LABELS: Record<DuetMin, string> = { all: '', gt1: '>1 gol', gt3: '>3 gole' }
const DUET_BAR: ReadonlyArray<{ key: DuetView; label: string; title: string }> = [
  // „Kto komu” (2026-12-17): zatwierdzona nazwa „Strzelec i asystent” nie mieściła się z przełącznikami na telefonie
  // (390 px — „>3 gole” w „+1”); zamiana uzgodniona z góry.
  { key: 'scorer', label: 'Kto komu', title: 'Strzelec i asystent osobno — kto komu podał (kolejność ma znaczenie): mecze, gole, jaka część goli strzelca (bez karnych) i asyst asystenta' },
  { key: 'pair', label: 'Razem', title: 'Para bez kolejności: gole jednego po podaniu drugiego w obie strony — mecze razem na boisku, jaka część goli Polski w tym czasie, gole na mecz' },
]
const GOAL_OWN_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  { label: 'Gole', columns: [COL_GOAL, COL_OWN_GOALS] },
]

// Widoki „2+” — Wg meczów: liczba z meczu, mecz (bez sortowania) i wiek w dniu meczu (jak Wiek); Punkty: też G i A.
const MULTI_COL_MATCH: StatColumn = { key: 'ageMatch', label: 'Mecz', title: 'Mecz (data, wynik)', icon: null, width: 14, sortable: false }
const MULTI_COL_AGE: StatColumn = { key: 'age', label: 'Wiek', title: 'Wiek w dniu meczu (lata i dni)', icon: null, width: 8.5, pokaz: 'Wiek (w dniu meczu)' }
// Gole — grupa „Minuty do N. gola” (2026-12-21, uwaga testerów „najszybszy hat-trick, najszybsze 2 gole”, oba
// odczytania naraz): Od 1. gola (najszybsza seria N goli) · Od wejścia (minuta gry przy N-tym golu; tylko Polska —
// u Rywali nie ma minut wejścia z ławki). N = próg (2+ → 2, 3+ i Klasyczne → 3, 4+ → 4). Na start ▲ (najszybsi).
function multiSpeedGroup(nth: number, poland: boolean): StatGroup {
  return {
    label: `Minuty do ${nth}. gola`,
    columns: [
      {
        key: 'mSpan',
        label: 'Od 1. gola',
        title: `Ile minut od 1. do ${nth}. gola zawodnika w meczu — najszybsza seria ${nth} kolejnych goli (przy większej liczbie goli). Doliczony czas się liczy (90+3 = 93. minuta); gole przez przerwę — bez doliczonego czasu 1. połowy. Kolejność: ▲ od najszybszych`,
        icon: null,
        width: 6.5,
        short: 'Od 1. gola',
        summary: `Od 1. do ${nth}. gola`,
        pokaz: `Od 1. gola (minuty do ${nth}. gola)`,
      },
      ...(poland
        ? [{
            key: 'mEntry' as const,
            label: 'Od wejścia',
            title: `W której minucie swojej gry zawodnik strzelił ${nth}. gola w meczu: z 1. składu — od początku meczu, z ławki — od wejścia na boisko (wejście w 60. i gol w 60. = 1. minuta). Doliczony czas się liczy. Kolejność: ▲ od najszybszych`,
            icon: null,
            width: 6.5,
            short: 'Od wejścia',
            summary: `${nth}. gol w minucie gry`,
            pokaz: `Od wejścia (minuta gry przy ${nth}. golu)`,
          }]
        : []),
    ],
  }
}
const MULTI_MATCH_GROUPS: Record<MultiView, StatGroup[]> = {
  // Gole — szersza kolumna: obok liczby znaczek klasycznego hat-tricka.
  goals2: [{ label: '', columns: [{ key: 'goals', label: 'Gole', title: 'Gole w meczu (także z karnych; bez samobójczych)', icon: <GoalIcon className={ICON} />, width: 6.5, pokaz: 'Gole (w meczu)' }, MULTI_COL_MATCH, MULTI_COL_AGE] }],
  assists2: [{ label: '', columns: [{ key: 'assists', label: 'Asysty', title: 'Asysty w meczu', icon: <AssistIcon className={ICON} />, pokaz: 'Asysty (w meczu)' }, MULTI_COL_MATCH, MULTI_COL_AGE] }],
  points2: [
    {
      label: '',
      columns: [
        { key: 'goalsAssists', label: 'Pkt', title: 'Punkty w meczu: gole + asysty', icon: null, width: 4.5, pokaz: 'Pkt (gole + asysty w meczu)' },
        { key: 'goals', label: 'G', title: 'Gole w meczu (także z karnych)', icon: <GoalIcon className={ICON} />, width: 4, pokaz: 'G (gole w meczu)' },
        { key: 'assists', label: 'A', title: 'Asysty w meczu', icon: <AssistIcon className={ICON} />, width: 4, pokaz: 'A (asysty w meczu)' },
        MULTI_COL_MATCH,
        MULTI_COL_AGE,
      ],
    },
  ],
}
// Widoki „2+” — Wg piłkarzy: ile meczów z co najmniej 2 / 3 / 4 (progi narastające); Gole — także klasyczne hat-tricki.
function multiPlayerColumns(view: MultiView): StatColumn[] {
  const words = MULTI_WORDS[view]
  const of = words.of
  return [
    { key: 'mMatches', label: words.two, title: `Mecze z co najmniej 2 ${of}${view === 'goals2' ? ' (dublety i więcej)' : ''}`, icon: null, width: 6, pokaz: `Mecze z ${words.two}` },
    { key: 'm3', label: words.three, title: `Mecze z co najmniej 3 ${of}${view === 'goals2' ? ' (hat-tricki i więcej)' : ''}`, icon: null, width: 6, pokaz: `Mecze z ${words.three}` },
    { key: 'm4', label: words.four, title: `Mecze z co najmniej 4 ${of}`, icon: null, width: 6, pokaz: `Mecze z ${words.four}` },
    ...(view === 'goals2'
      ? [{ key: 'mClassic' as const, label: 'Klasyczne', title: CLASSIC_TITLE, icon: null, width: 6, pokaz: 'Klasyczne hat-tricki' }]
      : []),
  ]
}
const MULTI_PLAYER_GROUPS: Record<MultiView, StatGroup[]> = {
  goals2: [{ label: 'Mecze', columns: multiPlayerColumns('goals2') }],
  assists2: [{ label: 'Mecze', columns: multiPlayerColumns('assists2') }],
  points2: [{ label: 'Mecze', columns: multiPlayerColumns('points2') }],
}

// Karne — widok „W meczu” i „Seria karnych” (osobne kolumny).
const PENALTY_GROUPS: StatGroup[] = [
  {
    label: 'Karne w meczu',
    columns: [
      { key: 'penTaken', label: 'Karne', title: 'Karne wykonane w meczu (gol + obroniony + spudłowany)', icon: null },
      { key: 'penGoals', label: 'Gole', title: 'Gole z karnych', icon: <PenaltyGoalIcon className={ICON} /> },
      { key: 'penSaved', label: 'Obronione', title: 'Karne obronione przez bramkarza', icon: <SavedPenaltyIcon className={ICON} /> },
      { key: 'penMissed', label: 'Spudłowane', title: 'Karne spudłowane (obok, nad, słupek, poprzeczka)', icon: <MissedPenaltyIcon className={ICON} /> },
      { key: 'penRate', label: 'Skuteczność', title: 'Skuteczność: gole / karne', icon: null },
    ],
  },
]
// Wiek: wiek w latach i dniach (▲ najmłodsi — przy pierwszym takim meczu, ▼ najstarsi — przy ostatnim) i mecz,
// którego dotyczy (data, wynik); jak zakładka Wiek u Trenerów.
const AGE_GROUPS: StatGroup[] = [
  {
    label: '',
    columns: [
      { key: 'age', label: 'Wiek', title: 'Wiek w meczu: ▲ najmłodsi — przy pierwszym takim meczu, ▼ najstarsi — przy ostatnim', icon: null, width: 8.5 },
      { key: 'ageMatch', label: 'Mecz', title: 'Mecz, w którym zawodnik miał wiek z kolumny obok (data, wynik)', icon: null, width: 14, sortable: false },
    ],
  },
]
// Rozpiętość (Polska — Występy, Rywale — Wiek): okres gry — lata pierwszego i ostatniego meczu (bez sortowania) —
// i rozpiętość, jak u trenerów rywali. Pełny czas, także przez wojnę (mówi o czym innym niż Powroty).
const COL_PERIOD: StatColumn = { key: 'period', label: 'Okres', title: 'Lata pierwszego i ostatniego meczu (Rywale — przeciw Polsce)', icon: null, width: 7, sortable: false }
const COL_SPAN: StatColumn = { key: 'span', label: 'Rozpiętość', title: 'Od pierwszego do ostatniego meczu (lata i dni; jeden mecz — „–”, na końcu)', icon: null, width: 8.5 }
const SPAN_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  { label: 'Okres gry', columns: [COL_PERIOD, COL_SPAN] },
]
// Rozpiętość Polski (Występy, 2026-12-14): w „Okresie gry” także mecze kadry w tym czasie i jaka ich część to jego
// występy — Rozpiętość mówi, jak długo grał, „% zagranych”, jak często. Od 3 występów (mniej — „–”, na końcu).
// Kolejność na start bez zmian (wg rozpiętości): wg procentu na górze byłyby krótkie kariery (3 mecze z rzędu = 100%).
// Rywale (Wiek) — bez tych kolumn: mecze z Polską to nie wszystkie mecze ich reprezentacji.
const SPAN_POLAND_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  {
    label: 'Okres gry',
    columns: [
      COL_PERIOD,
      COL_SPAN,
      { key: 'teamMatches', label: 'Mecze kadry', title: 'Mecze reprezentacji od jego debiutu do ostatniego meczu, oba włącznie (rozegrane, bez walkowerów); od 3 występów — mniej: „–”, na końcu', icon: null, width: 6.5, short: 'M. kadry' },
      { key: 'teamShare', label: '% zagranych', title: 'Jaka część meczów kadry od jego debiutu do ostatniego meczu: występy / mecze kadry; od 3 występów — mniej: „–”, na końcu', icon: null, width: 6.5, short: '% zagr.' },
    ],
  },
]
// Najmłodszy / najstarszy (Wiek, Polska, 2026-12-14): występy, potem w ilu meczach był najmłodszym / najstarszym
// zawodnikiem Polski na boisku i jaka to część jego meczów. Na telefonie: Najmł. (stała) + Najst. (zmienna).
const EXTREME_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  {
    label: 'Najmłodszy',
    columns: [
      { key: 'youngest', label: 'Mecze', title: 'Mecze, w których był najmłodszym zawodnikiem Polski na boisku — wśród wszystkich, którzy zagrali (także po wejściu z ławki); ten sam dzień urodzenia — liczy się każdemu', icon: null, short: 'Najmł.', summary: 'Najmłodszy' },
      { key: 'youngestPct', label: '%', title: 'Jaka część jego meczów: mecze jako najmłodszy / wszystkie mecze', icon: null, width: 4.5, short: '% najmł.', summary: '% najmłodszy' },
    ],
  },
  {
    label: 'Najstarszy',
    columns: [
      { key: 'oldest', label: 'Mecze', title: 'Mecze, w których był najstarszym zawodnikiem Polski na boisku — wśród wszystkich, którzy zagrali (także po wejściu z ławki); ten sam dzień urodzenia — liczy się każdemu', icon: null, short: 'Najst.', summary: 'Najstarszy' },
      { key: 'oldestPct', label: '%', title: 'Jaka część jego meczów: mecze jako najstarszy / wszystkie mecze', icon: null, width: 4.5, short: '% najst.', summary: '% najstarszy' },
    ],
  },
]
// Sortowanie po liczbie — przy równych wyżej wyższy procent (mniej meczów); po procencie — więcej takich meczów.
const EXTREME_TIE: Partial<Record<StatKey, StatKey>> = { youngest: 'youngestPct', youngestPct: 'youngest', oldest: 'oldestPct', oldestPct: 'oldest' }
// Bilans (Ogólne, Polska i Rywale): wynik drużyny zawodnika w meczach, w których zagrał (seria karnych = remis),
// i bramki, gdy był na boisku (migracja 079).
const BALANCE_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  {
    label: 'Bilans',
    columns: [
      { key: 'wins', label: 'Z', title: 'Zwycięstwa drużyny w meczach, w których zagrał', icon: null, tone: 'win', width: 3.25 },
      { key: 'draws', label: 'R', title: 'Remisy (także mecze rozstrzygnięte w serii rzutów karnych)', icon: null, tone: 'draw', width: 3.25 },
      { key: 'losses', label: 'P', title: 'Porażki', icon: null, tone: 'loss', width: 3.25 },
      { key: 'ppm', label: 'Pkt/mecz', title: 'Średnia punktów na mecz (3 za zwycięstwo, 1 za remis; mecze z wynikiem)', icon: null },
      { key: 'winPct', label: '% zw.', title: 'Procent zwycięstw (zwycięstwa / mecze z wynikiem)', icon: null, width: 4.5 },
    ],
  },
  {
    label: 'Bramki na boisku',
    columns: [
      { key: 'pitchFor', label: '+', title: 'Gole drużyny zawodnika, gdy był na boisku (także samobóje przeciwnika; bez serii rzutów karnych)', icon: null, width: 3.25 },
      { key: 'pitchAgainst', label: '−', title: 'Gole przeciwnika, gdy był na boisku', icon: null, width: 3.25 },
      { key: 'pitchDiff', label: '+/−', title: 'Różnica bramek w czasie gry zawodnika', icon: null, width: 3.75 },
    ],
  },
]
// Przeciwnicy (Ogólne, Polska, 2026-12-28; pomysł i decyzje użytkownika — nazwa „Przeciwnicy”, miary w drugiej belce):
// Mecze · Grał z (przeciwnicy, z którymi zagrał) · grupa z belki „Przeciwnicy” — liczba (Gole / G+A / Zwycięstwa) ·
// Przeciwnicy (z tą miarą) · % (część przeciwników, z którymi grał). Przy każdym przycisku belki te same kolumny w tych
// samych miejscach i tej samej szerokości — zmienia się podpis grupy i napisy (nic nie skacze, sortowanie zostaje).
// Telefon: stała Grał z, zmienna — na start %.
const COL_OPP_COUNT: StatColumn = {
  key: 'oppCount',
  label: 'Grał z',
  title: 'Przeciwnicy (reprezentacje), z którymi zagrał — dawne państwa u następcy, jak na karcie Rywale (ZSRR w Rosji, RFN w Niemczech)',
  icon: null,
  width: 5.5,
  pokaz: 'Grał z (przeciwnicy)',
}
type OpponentColumnWords = { group: string; value: Pick<StatColumn, 'label' | 'title' | 'icon' | 'short' | 'pokaz'>; hit: Pick<StatColumn, 'title' | 'short' | 'summary' | 'pokaz'>; pct: Pick<StatColumn, 'title' | 'short' | 'pokaz'> }
const OPPONENT_COLUMN_WORDS: Record<OpponentMeasure, OpponentColumnWords> = {
  goal: {
    group: 'Z golem',
    value: { label: 'Gole', title: 'Gole (także z karnych; bez samobójczych)', icon: <GoalIcon className={ICON} />, short: 'Gole', pokaz: 'Gole' },
    hit: { title: 'Przeciwnicy, którym strzelił co najmniej jednego gola', short: 'Z golem', summary: 'Przeciwnicy z golem', pokaz: 'Przeciwnicy z golem' },
    pct: { title: 'Jaka część przeciwników, z którymi grał: przeciwnicy z golem ÷ wszyscy przeciwnicy', short: '% z golem', pokaz: '% przeciwników z golem' },
  },
  involved: {
    group: 'Z golem lub asystą',
    value: { label: 'G+A', title: 'Gole i asysty razem (gole także z karnych; bez samobójczych)', icon: null, short: 'G+A', pokaz: 'Gole i asysty' },
    hit: { title: 'Przeciwnicy, przeciw którym miał co najmniej jednego gola albo asystę', short: 'G lub A', summary: 'Przeciwnicy z golem lub asystą', pokaz: 'Przeciwnicy z golem lub asystą' },
    pct: { title: 'Jaka część przeciwników, z którymi grał: przeciwnicy z golem lub asystą ÷ wszyscy przeciwnicy', short: '% G lub A', pokaz: '% przeciwników z golem lub asystą' },
  },
  beaten: {
    group: 'Pokonani',
    value: { label: 'Zwycięstwa', title: 'Zwycięstwa drużyny w meczach, w których zagrał (seria karnych = remis)', icon: null, short: 'Zw.', pokaz: 'Zwycięstwa' },
    hit: { title: 'Przeciwnicy, z którymi wygrał co najmniej raz', short: 'Pokonani', summary: 'Pokonani przeciwnicy', pokaz: 'Pokonani przeciwnicy' },
    pct: { title: 'Jaka część przeciwników, z którymi grał: pokonani ÷ wszyscy przeciwnicy', short: '% pokon.', pokaz: '% pokonanych przeciwników' },
  },
}
function opponentGroups(measure: OpponentMeasure): StatGroup[] {
  const words = OPPONENT_COLUMN_WORDS[measure]
  return [
    { label: 'Występy', columns: [COL_APPEARANCES] },
    { label: 'Przeciwnicy', columns: [COL_OPP_COUNT] },
    {
      label: words.group,
      columns: [
        { key: 'oppValue', ...words.value, width: 5.5 },
        { key: 'oppHit', label: 'Przeciwnicy', ...words.hit, icon: null, width: 7 },
        { key: 'oppPct', label: '%', ...words.pct, icon: null, width: 4.5, summary: words.pct.short },
      ],
    },
  ]
}
const OPPONENT_GROUPS: Record<OpponentMeasure, StatGroup[]> = { goal: opponentGroups('goal'), involved: opponentGroups('involved'), beaten: opponentGroups('beaten') }
// Belka „Przeciwnicy” (pod „Pokaż”; przy wykresie — „Na wykresie”): co liczyć u przeciwników.
const OPPONENT_BAR: ReadonlyArray<{ key: OpponentMeasure; label: string; title: string }> = [
  { key: 'goal', label: 'Z golem', title: 'Przeciwnicy, którym strzelił co najmniej jednego gola (także z karnego; bez samobójczych) — ilu i jaka to część przeciwników, z którymi grał' },
  { key: 'involved', label: 'Z golem lub asystą', title: 'Przeciwnicy, przeciw którym miał co najmniej jednego gola albo asystę — ilu i jaka to część przeciwników, z którymi grał' },
  { key: 'beaten', label: 'Pokonani', title: 'Przeciwnicy, z którymi wygrał co najmniej raz (seria karnych = remis) — ilu i jaka to część przeciwników, z którymi grał' },
]
// Słowa miary: legenda wykresu (część / reszta), linijka pod listą w rozwinięciu, dymek.
const OPPONENT_WORDS: Record<OpponentMeasure, { part: string; rest: string; miss: string; value: string; more: string; order: string; total: string }> = {
  goal: { part: 'z golem', rest: 'bez gola', miss: 'Bez gola', value: 'Najwięcej goli', more: 'więcej przeciwników z golem', order: 'najwięcej goli', total: 'Gole' },
  involved: { part: 'z golem lub asystą', rest: 'bez gola i asysty', miss: 'Bez gola i asysty', value: 'Najwięcej goli i asyst', more: 'więcej przeciwników z golem lub asystą', order: 'najwięcej goli i asyst', total: 'Gole i asysty' },
  beaten: { part: 'pokonani', rest: 'bez zwycięstwa', miss: 'Bez zwycięstwa', value: 'Najwięcej zwycięstw', more: 'więcej pokonanych', order: 'najwięcej zwycięstw', total: 'Zwycięstwa' },
}
// Najwyższa wartość u przeciwników i kto ją ma (ex aequo — do trzech nazw, dalej „i jeszcze N”).
function topOpponents(lines: readonly OpponentLine[], value: (line: OpponentLine) => number): { names: string; value: number; tie: boolean } | null {
  let best = 0
  for (const line of lines) best = Math.max(best, value(line))
  if (best <= 0) return null
  const names = lines.filter((line) => value(line) === best).map((line) => line.name)
  const shown = names.length > 3
    ? `${names.slice(0, 3).join(', ')} i jeszcze ${names.length - 3}`
    : names.length > 1 ? `${names.slice(0, -1).join(', ')} i ${names[names.length - 1]}` : names[0]
  return { names: shown, value: best, tie: names.length > 1 }
}
// Dymki kolumn Przeciwników: z kim najczęściej, komu najwięcej, z ilu, wszystkie trzy procenty naraz.
function opponentTooltip(tally: OpponentTally, key: StatKey, measure: OpponentMeasure): string | undefined {
  if (key === 'oppCount') {
    const top = topOpponents(tally.lines, (line) => line.matches)
    return top ? `Najczęściej: ${top.names} — ${top.tie ? 'po ' : ''}${formatNumber(top.value)} ${pluralPl(top.value, 'mecz', 'mecze', 'meczów')}` : undefined
  }
  if (key === 'oppValue') {
    const top = topOpponents(tally.lines, (line) => opponentValue(line, measure))
    return top ? `${OPPONENT_WORDS[measure].value}: ${top.names} — ${top.tie ? 'po ' : ''}${formatNumber(top.value)}` : undefined
  }
  if (key === 'oppHit') return `${formatNumber(tally[measure])} z ${opponentsText(tally.opponents)} — lista w rozwinięciu wiersza`
  if (key === 'oppPct' && tally.opponents > 0) {
    return OPPONENT_BAR.map((option) => `${option.label}: ${formatNumber(tally[option.key])} z ${formatNumber(tally.opponents)} (${Math.round((tally[option.key] / tally.opponents) * 100)}%)`).join('\n')
  }
  return undefined
}

// Przeciwnicy — linijka rozwinięcia: przeciwnik (flaga, nazwa; dawne państwa w dymku), mecze, bilans, gole i asysty,
// lata. Przeciwnik z miarą belki — pogrubiony. Telefon: nazwa, mecze, gole i asysty.
function OpponentLineRow({ line, hit }: { line: OpponentLine; hit: boolean }) {
  const years = line.firstYear === line.lastYear ? String(line.firstYear) : `${line.firstYear}–${line.lastYear}`
  return (
    <div className="kv-row grid grid-cols-[minmax(0,1fr)_6.5rem_7.5rem_7rem_6.5rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[minmax(0,1fr)_auto_auto] max-md:gap-2 max-md:px-2">
      <SmartPrefetchLink
        href={`/countries/${line.id}`}
        onClick={(event) => event.stopPropagation()}
        className="group flex min-w-0 items-center gap-2 justify-self-start"
      >
        <CountryFlag fifaCode={line.fifa} countryName={line.name} glossy className="h-[14px] w-[21px] shrink-0" />
        <span
          className={`truncate group-hover:text-[var(--kv-green-bright)] ${hit ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
          data-tooltip={line.former.length > 0 ? `W tym mecze z: ${line.former.join(', ')}` : undefined}
        >
          {line.name}
        </span>
      </SmartPrefetchLink>
      <span className="text-right tabular-nums text-[var(--kv-text-muted)]">{formatNumber(line.matches)} {pluralPl(line.matches, 'mecz', 'mecze', 'meczów')}</span>
      <span className="text-center font-semibold tabular-nums max-md:hidden" data-tooltip="Zwycięstwa · remisy · porażki (seria karnych = remis)">
        <span className={KV_TONE_CLASS.win}>{line.wins}</span>
        <span className="text-[var(--kv-text-subtle)]"> · </span>
        <span className={KV_TONE_CLASS.draw}>{line.draws}</span>
        <span className="text-[var(--kv-text-subtle)]"> · </span>
        <span className={KV_TONE_CLASS.loss}>{line.losses}</span>
      </span>
      <span className="flex items-center justify-end gap-1.5 text-[13px] font-semibold tabular-nums">
        <Counted count={line.goals} icon={<GoalIcon className="h-4 w-4" />} title={`Gole: ${line.goals}`} />
        <Counted count={line.assists} icon={<AssistIcon className="h-4 w-4" />} title={`Asysty: ${line.assists}`} />
      </span>
      <span className="text-right text-[12px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip="Lata meczów z tym przeciwnikiem">{years}</span>
    </div>
  )
}
const opponentsText = (count: number) => `${formatNumber(count)} ${pluralPl(count, 'przeciwnik', 'przeciwników', 'przeciwników')}`

// Też trener (Ogólne, 2026-12-14; decyzja użytkownika): jako piłkarz — Mecze, Gole, Pkt/mecz; jako trener i łącznie —
// Mecze, Pkt/mecz (bez goli). Telefon: stała Mecze jako piłkarz („Piłkarz”), zmienna — na start Łącznie.
function alsoCoachGroups(mode: Mode): StatGroup[] {
  const poland = mode === 'poland'
  const points = '3 za zwycięstwo, 1 za remis; seria karnych = remis'
  return [
    {
      label: 'Jako piłkarz',
      columns: [
        { ...COL_APPEARANCES, title: poland ? 'Mecze, w których zagrał w reprezentacji Polski (sama ławka się nie liczy)' : 'Mecze, w których zagrał przeciw Polsce', width: 5, short: 'Piłkarz', summary: 'Jako piłkarz', pokaz: 'Jako piłkarz (mecze)' },
        { key: 'goals', label: 'Gole', title: poland ? 'Gole dla Polski (także z karnych; bez samobójczych)' : 'Gole przeciw Polsce (także z karnych; bez samobójczych)', icon: <GoalIcon className={ICON} />, width: 4.75, summary: 'Gole', pokaz: 'Jako piłkarz (gole)' },
        { key: 'ppm', label: 'Pkt/mecz', title: `Punkty ${poland ? 'Polski' : 'jego drużyny'} na mecz w meczach, w których zagrał (${points})`, icon: null, short: 'Pkt piłk.', summary: 'Pkt/mecz jako piłkarz', pokaz: 'Jako piłkarz (pkt/mecz)' },
      ],
    },
    {
      label: 'Jako trener',
      columns: [
        { key: 'coachMatches', label: 'Mecze', title: poland ? 'Mecze, w których prowadził reprezentację Polski (także wspólnie z innym trenerem i w zastępstwie)' : 'Mecze, w których prowadził rywala Polski (także wspólnie z innym trenerem)', icon: null, width: 5, short: 'Trener', summary: 'Jako trener' },
        { key: 'coachPpm', label: 'Pkt/mecz', title: `Punkty ${poland ? 'Polski' : 'prowadzonej drużyny'} na mecz w meczach, w których ją prowadził (${points})`, icon: null, short: 'Pkt tren.', summary: 'Pkt/mecz jako trener' },
      ],
    },
    {
      label: 'Łącznie',
      columns: [
        { key: 'dualMatches', label: 'Mecze', title: 'Mecze jako piłkarz i jako trener razem (mecz, w którym i grał, i prowadził drużynę — raz)', icon: null, width: 5, short: 'Łącznie', summary: 'Łącznie' },
        { key: 'dualPpm', label: 'Pkt/mecz', title: `Punkty na mecz ze wszystkich jego meczów — jako piłkarz i jako trener (${points})`, icon: null, short: 'Pkt łącz.', summary: 'Pkt/mecz łącznie' },
      ],
    },
  ]
}
const ALSO_COACH_GROUPS: Record<Mode, StatGroup[]> = { poland: alsoCoachGroups('poland'), rivals: alsoCoachGroups('rivals') }
// Dogrywki: mecze, w których zawodnik był na boisku w dogrywce (po 90. minucie), wynik meczu po dogrywce,
// minuty i gole w dogrywce (gole i minuty — migracja 078).
const EXTRA_TIME_GROUPS: StatGroup[] = [
  {
    label: 'Dogrywki',
    columns: [
      { key: 'etMatches', label: 'Dogrywki', title: 'Mecze, w których grał w dogrywce (był na boisku po 90. minucie; także złoty gol)', icon: null },
      { key: 'etWins', label: 'Z', title: 'Zwycięstwa po dogrywce', icon: null, tone: 'win', width: 3 },
      { key: 'etDraws', label: 'R', title: 'Remisy po dogrywce (dalej seria rzutów karnych)', icon: null, tone: 'draw', width: 3 },
      { key: 'etLosses', label: 'P', title: 'Porażki po dogrywce', icon: null, tone: 'loss', width: 3 },
    ],
  },
  {
    label: 'W dogrywce',
    columns: [
      { key: 'etMinutes', label: 'Minuty', title: 'Minuty rozegrane w dogrywce (91.–120. minuta)', icon: <ClockIcon className={`${ICON} text-[var(--kv-icon)]`} /> },
      { key: 'etGoals', label: 'Gole', title: 'Gole w dogrywce (także z karnego; bez samobójczych i serii rzutów karnych)', icon: <GoalIcon className={ICON} /> },
    ],
  },
]
const SHOOTOUT_GROUPS: StatGroup[] = [
  {
    label: 'Seria rzutów karnych',
    columns: [
      { key: 'soTaken', label: 'Karne', title: 'Karne wykonane w seriach rzutów karnych', icon: null },
      { key: 'soScored', label: 'Strzelone', title: 'Karne strzelone w seriach', icon: <PenaltyGoalIcon className={ICON} /> },
      { key: 'soSaved', label: 'Obronione', title: 'Karne obronione przez bramkarza w seriach', icon: <SavedPenaltyIcon className={ICON} /> },
      { key: 'soMissed', label: 'Spudłowane', title: 'Karne spudłowane w seriach', icon: <MissedPenaltyIcon className={ICON} /> },
      { key: 'soRate', label: 'Skuteczność', title: 'Skuteczność w seriach: strzelone / karne', icon: null },
    ],
  },
]

// Bramkarze — tylko występy w bramce (pozycja w meczu). Widoki: „Ogólne”, „Karne w meczu”, „Seria karnych”.
const GK_GROUPS: StatGroup[] = [
  {
    label: 'Występy w bramce',
    columns: [
      { ...COL_APPEARANCES, title: 'Mecze w bramce' },
      { ...COL_MINUTES, title: 'Minuty w bramce' },
      { key: 'cleanSheets', label: 'Czyste konta', title: 'Czyste konta — nie puścił gola przez czas, który grał (bez względu na minuty)', icon: null },
    ],
  },
  {
    label: 'Puszczone',
    columns: [
      { key: 'gkConceded', label: 'Puszczone', title: 'Puszczone gole (także samobóje kolegów; bez serii rzutów karnych)', icon: null },
      { key: 'gkConcededPerMatch', label: 'Pusz./mecz', title: 'Puszczone gole na mecz (gole / mecze, bez względu na minuty)', icon: null },
      { key: 'minutesPerConceded', label: 'Pusz./min', title: 'Co ile rozegranych minut puszczony gol (minuty / puszczone); „nigdy” — nie puścił gola (przy „najrzadziej” na górze)', icon: null },
    ],
  },
]
const GK_PEN_GROUPS: StatGroup[] = [
  {
    label: 'Karne przeciwnika w meczu',
    columns: [
      { key: 'gkPenFaced', label: 'Karne', title: 'Karne przeciwnika w czasie gry bramkarza', icon: null },
      { key: 'gkPenSaved', label: 'Obronione', title: 'Karne obronione', icon: <SavedPenaltyIcon className={ICON} /> },
      { key: 'gkPenConceded', label: 'Puszczone', title: 'Karne puszczone (gol)', icon: <PenaltyGoalIcon className={ICON} /> },
      { key: 'gkPenMissed', label: 'Spudłowane', title: 'Karne spudłowane przez strzelca', icon: <MissedPenaltyIcon className={ICON} /> },
      { key: 'gkPenSaveRate', label: '% obron.', title: 'Procent obronionych karnych (obronione / karne)', icon: null },
    ],
  },
]
const GK_SHOOTOUT_GROUPS: StatGroup[] = [
  {
    label: 'Seria rzutów karnych',
    columns: [
      { key: 'gkSoFaced', label: 'Karne', title: 'Karne przeciwnika w seriach rzutów karnych', icon: null },
      { key: 'gkSoSaved', label: 'Obronione', title: 'Karne obronione w seriach', icon: <SavedPenaltyIcon className={ICON} /> },
      { key: 'gkSoConceded', label: 'Puszczone', title: 'Karne puszczone w seriach', icon: <PenaltyGoalIcon className={ICON} /> },
      { key: 'gkSoMissed', label: 'Spudłowane', title: 'Karne spudłowane przez strzelca w seriach', icon: <MissedPenaltyIcon className={ICON} /> },
      { key: 'gkSoSaveRate', label: '% obron.', title: 'Procent obronionych karnych w seriach (obronione / karne)', icon: null },
    ],
  },
]

// Mecze na Kartkach — tylko występy od 1970 r. (u zawodników grających przed i po 1970 mniej niż w Ogólnych).
const COL_CARD_APPEARANCES: StatColumn = { ...COL_APPEARANCES, title: `Występy. ${CARDS_SINCE_NOTE}` }
const CARD_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_CARD_APPEARANCES] },
  {
    label: 'Kartki',
    columns: [
      COL_YELLOW,
      { key: 'yellowPerMatch', label: 'Śr. na mecz', title: 'Żółte kartki średnio na mecz (żółte / występy)', icon: null },
      { key: 'minutesPerYellow', label: 'Żółta/min', title: 'Co ile rozegranych minut żółta kartka (minuty / żółte); „nigdy” — bez żółtej kartki (przy „najrzadziej” na górze)', icon: null },
      COL_RED,
      { key: 'redDirect', label: 'Bezpośr.', title: 'Czerwone kartki bezpośrednie', icon: <RedCardIcon className={ICON} /> },
      { key: 'redSecondYellow', label: '2. żółta', title: 'Czerwone kartki za drugą żółtą', icon: <SecondYellowCardIcon className={ICON} /> },
    ],
  },
]
// „Bez żółtej” (2026-12-07): Mecze i Czerwone bez sortowania — żółte i średnie zawsze zerowe; czerwoną ma tu garstka
// zawodników (2 z 265), więc to informacja przy nazwisku, nie ranking.
const CARD_NOYELLOW_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_CARD_APPEARANCES] },
  { label: 'Kartki', columns: [{ ...COL_RED, sortable: false }] },
]

// Ogólne bez Ławki — także dla Rywali (dla rywali nie ma danych o ławce, zawsze zero).
const RANK_GROUPS: Record<RankTab, StatGroup[]> = {
  general: GENERAL_GROUPS,
  apps: APPS_GROUPS,
  goals: GOAL_GROUPS,
  penalties: PENALTY_GROUPS,
  cards: CARD_GROUPS,
  keepers: GK_GROUPS,
  age: AGE_GROUPS,
}

// Kolumny, kolumna stała (telefon), kolumna zmienna na start i kolejność domyślna — według zakładki i widoku.
function rankGroupsFor(tab: RankTab, view: ListView, mode: Mode, measure: OpponentMeasure): StatGroup[] {
  if (tab === 'apps') {
    return view === 'starting' ? APPS_START_GROUPS : view === 'subs' ? APPS_SUB_GROUPS : view === 'captaincy' ? APPS_CAPTAIN_GROUPS : view === 'zero' ? APPS_ZERO_GROUPS : view === 'comebacks' ? APPS_COMEBACK_GROUPS : view === 'span' ? SPAN_POLAND_GROUPS : APPS_GROUPS
  }
  if (tab === 'goals') return view === 'duets' ? DUET_GROUPS : view === 'owngoals' ? GOAL_OWN_GROUPS : view === 'nogoal' ? GOAL_NOGOAL_GROUPS : view === 'subgoals' ? GOAL_SUB_GROUPS : view === 'all' && mode === 'poland' ? GOAL_POLAND_GROUPS : GOAL_GROUPS
  if (tab === 'cards' && view === 'noyellow') return CARD_NOYELLOW_GROUPS
  if (tab === 'general' && view === 'balance') return BALANCE_GROUPS
  if (tab === 'general' && view === 'opponents') return OPPONENT_GROUPS[measure]
  if (tab === 'general' && view === 'alsoCoach') return ALSO_COACH_GROUPS[mode]
  if (tab === 'general' && view === 'bornPoland') return BORN_POLAND_GROUPS
  if (tab === 'age') return view === 'span' ? SPAN_GROUPS : view === 'ageExtremes' ? EXTREME_GROUPS : AGE_GROUPS
  if (tab === 'penalties') return view === 'shootout' ? SHOOTOUT_GROUPS : view === 'extratime' ? EXTRA_TIME_GROUPS : PENALTY_GROUPS
  if (tab === 'keepers') return view === 'gkpen' ? GK_PEN_GROUPS : view === 'gkshootout' ? GK_SHOOTOUT_GROUPS : GK_GROUPS
  return RANK_GROUPS[tab]
}
// Tabele (nie funkcje) — React Compiler zapamiętuje listę tylko przy wartościach z prostych odczytów.
// Najpierw według widoku (widoki zmieniające kolumny / kolejność), potem według zakładki.
const VIEW_FIXED: Partial<Record<ListView, StatKey>> = { subgoals: 'subIn', fastest: 'fgMatches', duets: 'dGoals', balance: 'appearances', opponents: 'oppCount', alsoCoach: 'appearances', span: 'appearances', ageExtremes: 'youngest', comebacks: 'cbGap', shootout: 'soTaken', extratime: 'etMatches', gkpen: 'gkPenFaced', gkshootout: 'gkSoFaced' }
const TAB_FIXED: Record<RankTab, StatKey> = { general: 'appearances', apps: 'appearances', goals: 'appearances', penalties: 'penTaken', cards: 'appearances', keepers: 'appearances', age: 'age' }
const VIEW_COMPANION: Partial<Record<ListView, StatKey>> = {
  starting: 'starts',
  subs: 'subIn',
  captaincy: 'captain',
  owngoals: 'ownGoals',
  subgoals: 'subGoals',
  fastest: 'fgMinutes',
  duets: 'dGoalShare',
  shootout: 'soScored',
  extratime: 'etMinutes',
  balance: 'wins',
  opponents: 'oppPct',
  alsoCoach: 'dualMatches',
  span: 'span',
  ageExtremes: 'oldest',
  comebacks: 'cbGap',
  gkpen: 'gkPenSaved',
  gkshootout: 'gkSoSaved',
}
const TAB_COMPANION: Record<RankTab, StatKey> = { general: 'goals', apps: 'minutes', goals: 'goals', penalties: 'penGoals', cards: 'yellow', keepers: 'cleanSheets', age: 'ageMatch' }
const VIEW_DEFAULT_SORT: Partial<Record<ListView, StatKey>> = {
  starting: 'starts',
  subs: 'subIn',
  captaincy: 'captain',
  noyellow: 'appearances',
  nogoal: 'appearances',
  zero: 'bench',
  owngoals: 'ownGoals',
  subgoals: 'subGoals',
  fastest: 'fgMatches',
  duets: 'dGoals',
  shootout: 'soScored',
  extratime: 'etMatches',
  balance: 'wins',
  opponents: 'oppCount',
  alsoCoach: 'dualMatches',
  span: 'span',
  ageExtremes: 'youngest',
  comebacks: 'cbGap',
  gkpen: 'gkPenSaved',
  gkshootout: 'gkSoSaved',
}
const TAB_DEFAULT_SORT: Record<RankTab, StatKey> = { general: 'appearances', apps: 'appearances', goals: 'goals', penalties: 'penGoals', cards: 'yellow', keepers: 'appearances', age: 'age' }

// Ikona obok napisu w jednej linii (np. „Czerwone ▼”) — kolumna 5,5 rem.
const COL_WIDTH_REM = 5.5
const colWidth = (column: StatColumn) => column.width ?? COL_WIDTH_REM

// Telefon (poniżej md): kolumna stała (VIEW_FIXED / TAB_FIXED — zwykle Mecze, w Karnych: Karne) + kolumna zmienna — statystyka
// wybrana w „Według” (według niej ułożona jest lista). Gdy „Według” wskazuje kolumnę stałą, zmienna zostaje przy
// ostatnio wybranej (`show`), na start — VIEW_COMPANION / TAB_COMPANION. Pozostałe liczby — w pierwszej linijce rozwinięcia wiersza.
const MOBILE_COL_REM = 3.25
// Kolumny z dłuższym napisem w nagłówku — gdy któraś jest widoczna, obie kolumny liczb są szersze.
const MOBILE_WIDE_KEYS: readonly StatKey[] = [
  'yellowPerMatch', 'minutesPerYellow', 'goalsPerMatch', 'goalMatchesPct', 'minutesPerGoal', 'goalsAssists', 'subGoals', 'subGoalsPct',
  'starts', 'subIn', 'subOff', 'minutesPerMatch', 'captain', 'ownGoals', 'startsPct', 'subInPct', 'captainGoals', 'captainPct', 'bench',
  'penSaved', 'penMissed', 'penRate', 'soScored', 'soSaved', 'soMissed', 'soRate',
  'cleanSheets', 'gkConceded', 'gkConcededPerMatch', 'minutesPerConceded',
  'gkPenSaved', 'gkPenConceded', 'gkPenMissed', 'gkPenSaveRate', 'gkSoSaved', 'gkSoConceded', 'gkSoMissed', 'gkSoSaveRate',
  'etMatches', 'etMinutes', 'ppm', 'span', 'teamMatches', 'teamShare', 'cbGap', 'youngest', 'youngestPct', 'oldest', 'oldestPct',
  'coachMatches', 'coachPpm', 'dualMatches', 'dualPpm',
  'oppCount', 'oppValue', 'oppHit', 'oppPct',
  ...MULTI_STAT_KEYS,
]
const MOBILE_WIDE_COL_REM = 4.75
// Pierwszy kierunek po wybraniu statystyki (domyślnie malejąco) i opis kolejności słowami (domyślnie najwięcej / najmniej).
// Żółta/min i Gol/min: mniej minut = częściej — rosnąco to „najczęściej”.
const FREQUENCY_ORDER: KvOrderLabels = { desc: 'najrzadziej', asc: 'najczęściej' }
// Bramkarze: Pusz./min — więcej minut = rzadziej (malejąco „najrzadziej”, najlepsi na górze); Pusz./mecz — rosnąco.
// Najszybciej: mniej meczów / minut = szybciej — rosnąco to „najszybciej”; wiek — od najmłodszego.
const FIRST_DIR: Partial<Record<StatKey, SortDir>> = { minutesPerYellow: 'asc', minutesPerGoal: 'asc', gkConcededPerMatch: 'asc', age: 'asc', fgMatches: 'asc', fgMinutes: 'asc', fgAge: 'asc', mSpan: 'asc', mEntry: 'asc' }
const FASTEST_ORDER: KvOrderLabels = { desc: 'najwolniej', asc: 'najszybciej' }

// Mapa: średnie i procenty województwa liczone z sum (licznik, mianownik, podstawa w dymku) — jak w `computeStats`,
// ale dla wszystkich zawodników z województwa razem (nie średnia ze średnich).
const MAP_RATIOS: Partial<Record<StatKey, [StatKey, StatKey, string]>> = {
  yellowPerMatch: ['yellow', 'appearances', 'meczów'],
  minutesPerYellow: ['minutes', 'yellow', 'żółtych kartek'],
  goalsPerMatch: ['goals', 'appearances', 'meczów'],
  minutesPerGoal: ['minutes', 'goals', 'goli'],
  minutesPerMatch: ['minutes', 'appearances', 'meczów'],
  startsPct: ['starts', 'appearances', 'meczów'],
  subInPct: ['subIn', 'appearances', 'meczów'],
  captainPct: ['captain', 'appearances', 'meczów'],
  penRate: ['penGoals', 'penTaken', 'karnych'],
  soRate: ['soScored', 'soTaken', 'karnych'],
  gkConcededPerMatch: ['gkConceded', 'appearances', 'meczów'],
  minutesPerConceded: ['minutes', 'gkConceded', 'puszczonych goli'],
  gkPenSaveRate: ['gkPenSaved', 'gkPenFaced', 'karnych'],
  gkSoSaveRate: ['gkSoSaved', 'gkSoFaced', 'karnych'],
  ppm: ['points', 'decided', 'meczów z wynikiem'],
  winPct: ['wins', 'decided', 'meczów z wynikiem'],
}

function sumStat(people: readonly BirthMapPerson[], key: StatKey): number {
  let total = 0
  for (const person of people) total += person.stats[key] ?? 0
  return total
}

// Miara mapy dla kolumny tabeli: suma albo średnia z sum (`MAP_RATIOS`).
function statMapMetric(key: StatKey, label: string): BirthMapMetric {
  const ratio = MAP_RATIOS[key]
  return {
    key,
    label,
    integer: !ratio,
    value: ratio
      ? (people) => {
          const den = sumStat(people, ratio[1])
          return den > 0 ? sumStat(people, ratio[0]) / den : null
        }
      : (people) => sumStat(people, key),
    personValue: (person) => person.stats[key] ?? null,
    format: (value) => formatStatValue(key, value),
    basis: ratio
      ? (people) => {
          const den = sumStat(people, ratio[1])
          return den > 0 ? `z ${formatNumber(den)} ${ratio[2]}` : null
        }
      : () => null,
  }
}

// Miary tylko na mapie: na zawodnika (suma ÷ liczba zawodników z województwa) i odsetek strzelców.
// Lista po wyborze pokazuje u zawodnika to, z czego liczona jest miara (gole).
const PER_PLAYER: Record<Exclude<MapOnlyKey, 'scorersPct'>, [StatKey, string | null]> = {
  appsPerPlayer: ['appearances', null],
  goalsPerPlayer: ['goals', 'Gole'],
}
function mapOnlyMetric(key: MapOnlyKey, label: string): BirthMapMetric {
  if (key === 'scorersPct') {
    const scorers = (people: readonly BirthMapPerson[]) => people.filter((person) => (person.stats.goals ?? 0) > 0).length
    return {
      key,
      label,
      integer: false,
      value: (people) => (people.length > 0 ? scorers(people) / people.length : null),
      personValue: (person) => person.stats.goals ?? 0,
      personLabel: 'Gole',
      personFormat: formatNumber,
      format: (value) => `${Math.round(value * 100)}%`,
      basis: (people) => `${formatNumber(scorers(people))} z ${formatNumber(people.length)} zawodników strzeliło gola`,
    }
  }
  const [stat, personLabel] = PER_PLAYER[key]
  return {
    key,
    label,
    integer: false,
    value: (people) => (people.length > 0 ? sumStat(people, stat) / people.length : null),
    personValue: personLabel ? (person) => person.stats[stat] ?? 0 : null,
    personLabel: personLabel ?? undefined,
    personFormat: formatNumber,
    format: (value) => value.toFixed(key === 'appsPerPlayer' ? 1 : 2).replace('.', ','),
    basis: (people) => `z ${formatNumber(people.length)} zawodników`,
  }
}

function playersMapMetric(label: string): BirthMapMetric {
  return { key: 'players', label, integer: true, value: (people) => people.length, personValue: null, format: formatNumber, basis: () => null }
}
const ORDER_LABELS: Partial<Record<StatKey, KvOrderLabels>> = {
  minutesPerYellow: FREQUENCY_ORDER,
  minutesPerGoal: FREQUENCY_ORDER,
  minutesPerConceded: FREQUENCY_ORDER,
  span: { desc: 'najdłuższa', asc: 'najkrótsza' },
  cbGap: { desc: 'najdłuższa', asc: 'najkrótsza' },
  age: KV_ORDER_AGE,
  fgMatches: FASTEST_ORDER,
  fgMinutes: FASTEST_ORDER,
  fgAge: KV_ORDER_AGE,
}
// Nazwy w „Według” — zaczynają się od napisu z nagłówka kolumny.
const POKAZ_LABELS: Record<StatKey, string> = {
  appearances: 'Mecze',
  starts: '1. skład (mecze od początku)',
  startsPct: '% 1. skład (część meczów)',
  subIn: 'Z ławki (wejścia na boisko)',
  subInPct: '% z ławki (część meczów)',
  subOff: 'Zmieniony (zszedł z boiska)',
  fullMatches: 'Pełne mecze',
  minutesPerMatch: 'Min/mecz (średnio minut)',
  captain: 'Kapitan (mecze z opaską)',
  captainGoals: 'Gole kap. (gole jako kapitan)',
  captainPct: '% kapitan (część meczów)',
  minutes: 'Minuty',
  bench: 'W kadrze (bez wejścia na boisko)',
  goals: 'Gole',
  goalsPerMatch: 'Śr. na mecz (gole)',
  goalMatchesPct: '% z golem (część meczów)',
  minutesPerGoal: 'Gol/min (co ile minut gol)',
  subGoals: 'Gole z ławki',
  subGoalsPct: '% z ławki (część wszystkich goli)',
  assists: 'Asysty',
  goalsAssists: 'Gole+asysty',
  ownGoals: 'Samob. (gole samobójcze)',
  wins: 'Z (zwycięstwa)',
  draws: 'R (remisy)',
  losses: 'P (porażki)',
  decided: 'Mecze z wynikiem',
  points: 'Punkty',
  ppm: 'Pkt/mecz',
  winPct: '% zw. (procent zwycięstw)',
  pitchFor: '+ (gole drużyny, gdy grał)',
  pitchAgainst: '− (gole przeciwnika, gdy grał)',
  pitchDiff: '+/− (bramki, gdy grał)',
  period: 'Okres',
  age: 'Wiek (w meczu)',
  ageMatch: 'Mecz',
  birthPlace: 'Miejsce urodzenia',
  youngest: 'Najmłodszy (mecze)',
  youngestPct: '% najmłodszy (część meczów)',
  oldest: 'Najstarszy (mecze)',
  oldestPct: '% najstarszy (część meczów)',
  coachMatches: 'Jako trener (mecze)',
  coachPpm: 'Jako trener (pkt/mecz)',
  dualMatches: 'Łącznie (mecze)',
  dualPpm: 'Łącznie (pkt/mecz)',
  oppCount: 'Grał z (przeciwnicy)',
  oppValue: 'Liczba (według belki)',
  oppHit: 'Przeciwnicy (według belki)',
  oppPct: '% przeciwników (według belki)',
  span: 'Rozpiętość (od pierwszego do ostatniego meczu)',
  teamMatches: 'Mecze kadry (od debiutu do ostatniego meczu)',
  teamShare: '% zagranych (część meczów kadry w okresie gry)',
  cbGap: 'Przerwa (najdłuższa)',
  cbYears: 'Lata',
  cbMissed: 'Opuszczone mecze',
  cbBeforeApps: 'Mecze / gole przed powrotem',
  cbBeforeGoals: 'Gole przed powrotem',
  cbAfterApps: 'Mecze / gole po powrocie',
  cbAfterGoals: 'Gole po powrocie',
  fgMatches: 'Mecze (do N-tego gola)',
  fgMinutes: 'Minuty (do N-tego gola)',
  fgMatch: 'Mecz z N-tym golem',
  fgAge: 'Wiek (przy N-tym golu)',
  dMatches: 'Mecze (z golem duetu)',
  dGoals: 'Gole duetu',
  dGoalShare: '% goli strzelca (bez karnych)',
  dAssistShare: '% asyst asystenta',
  pMatches: 'Mecze razem (obaj na boisku)',
  pGoals: 'Gole pary (z podania partnera)',
  pShare: '% goli Polski (gdy obaj na boisku)',
  pPerMatch: 'Gole/mecz (gole pary na mecz razem)',
  etMatches: 'Dogrywki (mecze, w których grał w dogrywce)',
  etWins: 'Z (zwycięstwa po dogrywce)',
  etDraws: 'R (remisy po dogrywce)',
  etLosses: 'P (porażki po dogrywce)',
  etMinutes: 'Minuty w dogrywce',
  etGoals: 'Gole w dogrywce',
  penTaken: 'Karne (wykonane)',
  penGoals: 'Gole z karnych',
  penSaved: 'Obronione (przez bramkarza)',
  penMissed: 'Spudłowane',
  penRate: 'Skuteczność',
  soTaken: 'Karne (wykonane w seriach)',
  soScored: 'Strzelone',
  soSaved: 'Obronione (przez bramkarza)',
  soMissed: 'Spudłowane',
  soRate: 'Skuteczność',
  gkConceded: 'Puszczone gole',
  gkConcededPerMatch: 'Pusz./mecz (puszczone na mecz)',
  minutesPerConceded: 'Pusz./min (co ile minut puszczony gol)',
  cleanSheets: 'Czyste konta',
  gkPenFaced: 'Karne (przeciwnika)',
  gkPenSaved: 'Obronione',
  gkPenConceded: 'Puszczone',
  gkPenMissed: 'Spudłowane przez strzelca',
  gkPenSaveRate: '% obronionych',
  gkSoFaced: 'Karne (przeciwnika w seriach)',
  gkSoSaved: 'Obronione',
  gkSoConceded: 'Puszczone',
  gkSoMissed: 'Spudłowane przez strzelca',
  gkSoSaveRate: '% obronionych',
  yellow: 'Żółte kartki',
  yellowPerMatch: 'Śr. na mecz (żółte kartki)',
  minutesPerYellow: 'Żółta/min (co ile minut żółta)',
  red: 'Czerwone kartki (łącznie)',
  redDirect: 'Bezpośrednie czerwone',
  redSecondYellow: '2. żółta (czerwona)',
  // Widoki „2+” — nazwy według widoku są w kolumnach (`pokaz`).
  mMatches: 'Mecze z 2+',
  m3: 'Mecze z 3+',
  m4: 'Mecze z 4+',
  mClassic: 'Klasyczne hat-tricki',
  mSpan: 'Od 1. gola (minuty)',
  mEntry: 'Od wejścia (minuta gry)',
}

// ---------------------------------------------------------------------------
// Drobne komponenty
// ---------------------------------------------------------------------------

// compact — na telefonie bez flag (w rozwinięciu są skróty FIFA, a miejsce potrzebne na komórkę zakładki).
// `row` — wiersz zawodnika albo trenera (Też trener): wystarczą mecz i wynik z perspektywy jego drużyny.
function ScoreWithFlags({ row, compact = false }: { row: { match: PublicMatch; outcome: 'W' | 'D' | 'L' | null }; compact?: boolean }) {
  const { match } = row
  const label = match.finalScore ?? '–'
  const borderColor = row.outcome === 'W' ? 'var(--kv-win)' : row.outcome === 'L' ? 'var(--kv-loss)' : 'var(--kv-chip-border)'
  const flagClass = 'h-[12px] w-[18px] md:h-[18px] md:w-[27px] ring-1 ring-neutral-500/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_1px_rgba(0,0,0,0.6),0_1px_2px_rgba(0,0,0,0.7),0_4px_8px_rgba(0,0,0,0.45)]'
  return (
    <span className="inline-flex items-center gap-1.5 md:gap-3">
      <CountryFlag fifaCode={match.homeFifa} countryName={match.homeTeamName} glossy className={`${flagClass} ${compact ? 'max-md:hidden' : ''}`} />
      <span
        className="inline-flex min-w-[2.75rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-1.5 py-0.5 text-[14px] font-bold tabular-nums md:min-w-[3rem] md:px-2"
        style={{ borderColor }}
        data-tooltip={scoreTooltip(match)}
      >
        {label}
      </span>
      <CountryFlag fifaCode={match.awayFifa} countryName={match.awayTeamName} glossy className={`${flagClass} ${compact ? 'max-md:hidden' : ''}`} />
    </span>
  )
}

// Okres gry przy nazwisku (Rywale): lata pierwszego i ostatniego meczu przeciw Polsce, dymek — daty.
type PlayerPeriod = { text: string; title: string }

// Rywale, zakładki z liczbami (bez Wieku — ma własne kolumny, a w Rozpiętości kolumnę Okres): jak u Trenerów i Sędziów —
// lata pierwszego i ostatniego zagranego meczu przeciw Polsce, według filtrów (decyzja użytkownika 2026-12-13).
// Bez występu (sama ławka) — bez okresu.
function playerPeriod(stats: PlayerStats): PlayerPeriod | null {
  if (stats.firstDay === null || stats.lastDay === null) return null
  const first = dateOfDay(stats.firstDay)
  const last = dateOfDay(stats.lastDay)
  const single = stats.firstDay === stats.lastDay
  return {
    text: formatStat(stats, 'period'),
    title: `${single ? 'Mecz' : 'Mecze'} przeciw Polsce:\n${single ? formatDate(first) : `${formatDate(first)} – ${formatDate(last)}`}`,
  }
}

// Najmłodszy / najstarszy — dymek znaczka w rozwinięciu: inni z tym samym dniem urodzenia i drugi w kolejności
// z różnicą wieku.
function extremeTooltip(info: MatchExtremes<PublicPlayer>, player: PublicPlayer, birthDate: string, kind: ExtremeKind): string {
  const { tied, next } = extremeNeighbours(info, player, birthDate, kind)
  const lines = [kind === 'young' ? 'Najmłodszy zawodnik Polski w tym meczu' : 'Najstarszy zawodnik Polski w tym meczu']
  if (tied.length > 0) lines.push(`Ex aequo (ten sam dzień urodzenia): ${tied.map((person) => getPersonDisplayName(person)).join(', ')}`)
  if (next) {
    const gap = kind === 'young' ? ageAt(next.birthDate, birthDate) : ageAt(birthDate, next.birthDate)
    lines.push(`${kind === 'young' ? 'Drugi najmłodszy' : 'Drugi najstarszy'}: ${getPersonDisplayName(next.person)} — ${kind === 'young' ? 'starszy' : 'młodszy'} o ${gap ? formatAge(gap) : '–'}`)
  }
  return lines.join('\n')
}

// Znaczek T przy nazwisku: zawodnik był też trenerem po tej samej stronie (z ról osoby — bez zbioru trenerów);
// zawsze ostatni (za flagami i okresem), przed strzałką rozwinięcia. W widoku „Też trener” — bez znaczka (każdy go ma).
function AlsoCoachBadge({ player, mode }: { player: PublicPlayer; mode: Mode }) {
  const countries = alsoCoachCountries(player, mode)
  return countries.length > 0 ? <KvBadge tooltip={alsoCoachTooltip(countries, mode)}>T</KvBadge> : null
}

// Też trener — dymek Pkt/mecz: bilans roli i punkty.
function roleBalanceTooltip(label: string, tally: DualTally['total']): string {
  if (tally.matches === 0) return `${label}: brak meczów w zakresie filtrów`
  const points = tally.wins * 3 + tally.draws
  return `${label}: ${formatNumber(tally.matches)} ${pluralPl(tally.matches, 'mecz', 'mecze', 'meczów')} — zwycięstwa ${tally.wins}, remisy ${tally.draws}, porażki ${tally.losses} (${formatNumber(points)} pkt)`
}

// period — na komputerze w nawiasie za flagami, mniejszą szarą czcionką (telefon — w rozwinięciu).
// badge — znaczek na końcu (T: był też trenerem).
function PlayerName({ player, basePath, flags, short, open, period = null, badge = null }: { player: PublicPlayer; basePath: string; flags?: Array<{ name: string; fifa: string | null }>; short: string; open: boolean; period?: PlayerPeriod | null; badge?: ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <SmartPrefetchLink
        href={`${basePath}/${player.id}`}
        onClick={(event) => event.stopPropagation()}
        className="kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
      >
        {/* Telefon: inicjał imienia i nazwisko. */}
        <span className="md:hidden">{short}</span>
        <span className="max-md:hidden">{getPersonDisplayName(player)}</span>
        {player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
      </SmartPrefetchLink>
      {flags?.map((flag) => (
        <CountryFlag key={flag.name} fifaCode={flag.fifa} countryName={flag.name} glossy className="h-[14px] w-[21px] shrink-0" />
      ))}
      {period ? (
        <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={period.title}>
          ({period.text})
        </span>
      ) : null}
      {badge}
      <KvExpandChevron open={open} />
    </span>
  )
}

// --- Rozwinięcie wiersza: komórka zakładki (to, co w tej zakładce ważne — także na telefonie) ---

// Minuty: zielona strzałka — wszedł z ławki, czerwona — zszedł przed końcem meczu; ławka — ikona.
function MinutesMark({ row }: { row: PlayerRow }) {
  if (!row.played) {
    return (
      <span data-tooltip="Na ławce, bez wejścia na boisko">
        <BenchIcon className="h-4 w-4 text-[var(--kv-text-subtle)]" />
      </span>
    )
  }
  const subOn = row.isStarting === false
  const subOff = row.isStarting === true && row.minutes < regularEnd(row.match)
  return (
    <span
      className="inline-flex items-center gap-0.5 text-[var(--kv-text-muted)]"
      data-tooltip={subOn ? `Wszedł z ławki — ${row.minutes} min` : subOff ? `Zmieniony — ${row.minutes} min` : `Cały mecz — ${row.minutes} min`}
    >
      {row.minutes}&apos;
      {subOn ? <KvSubOnArrow /> : null}
      {subOff ? <KvSubOffArrow /> : null}
    </span>
  )
}

// Ikona zdarzenia zawsze z liczbą — także „1” (wspólna zasada kart V2).
function Counted({ count, icon, title }: { count: number; icon: ReactNode; title: string }) {
  if (count <= 0) return null
  return (
    <span className="inline-flex items-center gap-0.5" data-tooltip={title}>
      {icon}
      <span>{count}</span>
    </span>
  )
}

// Gole (z karnego — osobna ikona), asysty, samobóje.
function GoalMarks({ row }: { row: PlayerRow }) {
  const regular = row.goals - row.penGoals
  return (
    <>
      <Counted count={regular} icon={<GoalIcon className="h-4 w-4" />} title={`Gole: ${regular}`} />
      <Counted count={row.penGoals} icon={<PenaltyGoalIcon className="h-4 w-4" />} title={`Gole z karnego: ${row.penGoals}`} />
      <Counted count={row.assists} icon={<AssistIcon className="h-4 w-4" />} title={`Asysty: ${row.assists}`} />
      <Counted count={row.ownGoals} icon={<OwnGoalIcon className="h-4 w-4" />} title={`Gole samobójcze: ${row.ownGoals}`} />
    </>
  )
}

function CardMarks({ row }: { row: PlayerRow }) {
  const direct = row.red - row.secondYellow
  return (
    <>
      <Counted count={row.yellow} icon={<YellowCardIcon className="h-4 w-4" />} title="Żółta kartka" />
      <Counted count={row.secondYellow} icon={<SecondYellowCardIcon className="h-4 w-4" />} title="Czerwona kartka za drugą żółtą" />
      <Counted count={direct} icon={<RedCardIcon className="h-4 w-4" />} title="Czerwona kartka" />
    </>
  )
}

// Karne: gol / obroniony / spudłowany — strzelca albo (keeper) bramkarza.
function PenaltyMarks({ goals, saved, missed, keeper = false }: { goals: number; saved: number; missed: number; keeper?: boolean }) {
  return (
    <>
      <Counted count={goals} icon={<PenaltyGoalIcon className="h-4 w-4" />} title={keeper ? `Puszczone karne: ${goals}` : `Gole z karnego: ${goals}`} />
      <Counted count={saved} icon={<SavedPenaltyIcon className="h-4 w-4" />} title={keeper ? `Obronione karne: ${saved}` : `Karne obronione przez bramkarza: ${saved}`} />
      <Counted count={missed} icon={<MissedPenaltyIcon className="h-4 w-4" />} title={keeper ? `Karne spudłowane przez strzelca: ${missed}` : `Karne spudłowane: ${missed}`} />
    </>
  )
}

// Dogrywka: minuty w dogrywce (strzałka — wszedł w trakcie / zszedł przed końcem) i gole w dogrywce.
function ExtraTimeMarks({ row }: { row: PlayerRow }) {
  const subOn = row.isStarting === false && row.minutes <= 30
  const subOff = row.etMinutes < 30 && !subOn
  return (
    <>
      <span
        className="inline-flex items-center gap-0.5 whitespace-nowrap text-[var(--kv-text-muted)]"
        data-tooltip={`W dogrywce — ${row.etMinutes} min${subOn ? ' (wszedł w dogrywce)' : subOff ? ' (zszedł w dogrywce)' : ''}`}
      >
        {row.etMinutes}&apos;
        {subOn ? <KvSubOnArrow /> : null}
        {subOff ? <KvSubOffArrow /> : null}
      </span>
      <Counted count={row.etGoals} icon={<GoalIcon className="h-4 w-4" />} title={`Gole w dogrywce: ${row.etGoals}`} />
    </>
  )
}

// Bramkarz: puszczone gole albo czyste konto.
function ConcededMark({ row }: { row: PlayerRow }) {
  if (!row.played) return null
  return row.gkConceded === 0 ? (
    <span className="inline-flex items-center gap-0.5 text-[var(--kv-win)]" data-tooltip="Czyste konto — nie puścił gola">
      0 ✓
    </span>
  ) : (
    <span className="text-[var(--kv-loss)]" data-tooltip={`Puszczone gole: ${row.gkConceded}`}>
      {row.gkConceded}
    </span>
  )
}

// Bilans: bramki w czasie gry zawodnika (jego drużyny / przeciwnika).
function PitchMark({ row }: { row: PlayerRow }) {
  if (!row.played) return null
  return (
    <span
      className="whitespace-nowrap tabular-nums text-[var(--kv-text-muted)]"
      data-tooltip={`Bramki, gdy był na boisku: ${row.pitchGoalsFor} ${pluralPl(row.pitchGoalsFor, 'strzelona', 'strzelone', 'strzelonych')}, ${row.pitchGoalsAgainst} ${pluralPl(row.pitchGoalsAgainst, 'stracona', 'stracone', 'straconych')}`}
    >
      +{row.pitchGoalsFor} −{row.pitchGoalsAgainst}
    </span>
  )
}

// Powroty — komórka meczu w rozwinięciu: „Przed przerwą” (ostatni mecz przed nią) / „Powrót po …”; w dymku przerwa
// w latach i dniach i opuszczone mecze kadry.
function comebackCell(gap: ComebackGap, back: boolean): ReactNode {
  return (
    <span
      className={`whitespace-nowrap ${back ? 'font-semibold text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}`}
      data-tooltip={`Przerwa: ${formatComeback(gap, 'cbGap')}; opuszczone mecze kadry: ${gap.missed}${comebackWarNote(gap)}`}
    >
      {back ? `Powrót po ${(gap.days / 365.2425).toFixed(1).replace('.', ',')} l.` : 'Przed przerwą'}
    </span>
  )
}

// Najszybciej — rozwinięcie: mecze z golem do meczu z N-tym golem włącznie (od niego w dół; w zakresie filtrów), przy
// każdym — które to gole zawodnika w kadrze; mecz z N-tym golem wyróżniony.
type FastestItem = { row: PlayerRow; from: number; to: number }
function fastestGoalRows(rows: readonly PlayerRow[], fastest: FastestGoal | null): FastestItem[] {
  if (!fastest) return []
  const items: FastestItem[] = []
  let goals = 0
  // Ta sama kolejność co w `fastestToGoals` (zagrane, rosnąco po dacie).
  for (const row of rows.filter((item) => item.played).sort((a, b) => a.match.date.localeCompare(b.match.date))) {
    if (row.goals > 0) {
      items.push({ row, from: goals + 1, to: goals + row.goals })
      goals += row.goals
    }
    if (row === fastest.row) break
  }
  return items.reverse()
}
function fastestCell(item: FastestItem, fastest: FastestGoal, target: FastestTarget): ReactNode {
  const reached = item.row === fastest.row
  const range = item.from === item.to ? `${item.from}.` : `${item.from}.–${item.to}.`
  return (
    <>
      <MinutesMark row={item.row} />
      <GoalMarks row={item.row} />
      <span
        className={`whitespace-nowrap ${reached ? 'font-semibold text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}`}
        data-tooltip={reached
          ? `${target}. gol w kadrze${fastest.minuteInMatch !== null ? ` — w ${fastest.minuteInMatch}. minucie gry w tym meczu` : ''}`
          : `Gole w kadrze: ${range}`}
      >
        {`${range} gol`}
      </span>
    </>
  )
}

function matchCell(row: PlayerRow, tab: Tab, view: ListView, birthDate: string | null = null): ReactNode {
  // Widoki „2+”: gole (z karnego — osobna ikona) i asysty, klasyczny hat-trick, wiek w dniu meczu.
  if (tab === 'goals' && isMultiView(view)) {
    const age = ageAt(birthDate, row.match.date)
    return (
      <>
        <MinutesMark row={row} />
        <GoalMarks row={row} />
        {row.classicHatTrick ? <KvBadge tooltip={CLASSIC_TITLE}>{CLASSIC_BADGE}</KvBadge> : null}
        <span className="whitespace-nowrap text-[var(--kv-text-muted)]" data-tooltip="Wiek w dniu meczu">{age ? formatAge(age) : '–'}</span>
      </>
    )
  }
  if (tab === 'age') {
    const age = ageAt(birthDate, row.match.date)
    const mark = view === 'ageScorers'
      ? <GoalMarks row={row} />
      : view === 'ageKeepers'
        ? <ConcededMark row={row} />
        : view === 'ageRed'
          ? <CardMarks row={row} />
          : view === 'ageCaptains'
            ? <KvBadge tooltip="Kapitan">C</KvBadge>
            : <MinutesMark row={row} />
    return (
      <>
        {mark}
        <span className="whitespace-nowrap text-[var(--kv-text-muted)]" data-tooltip="Wiek w dniu meczu">{age ? formatAge(age) : '–'}</span>
      </>
    )
  }
  if (tab === 'general' && view === 'balance') {
    return (
      <>
        <MinutesMark row={row} />
        <PitchMark row={row} />
      </>
    )
  }
  switch (tab) {
    case 'apps':
      return (
        <>
          <MinutesMark row={row} />
          {view === 'captaincy' ? <GoalMarks row={row} /> : null}
          {row.isCaptain ? <KvBadge tooltip="Kapitan">C</KvBadge> : null}
        </>
      )
    case 'goals':
      return (
        <>
          <MinutesMark row={row} />
          <GoalMarks row={row} />
        </>
      )
    case 'penalties':
      if (view === 'extratime') return <ExtraTimeMarks row={row} />
      return view === 'shootout'
        ? <PenaltyMarks goals={row.soScored} saved={row.soSaved} missed={row.soMissed} />
        : <PenaltyMarks goals={row.penGoals} saved={row.penSaved} missed={row.penMissed} />
    case 'cards':
      return <CardMarks row={row} />
    case 'keepers':
      if (view === 'gkpen') return <PenaltyMarks goals={row.gkPenConceded} saved={row.gkPenSaved} missed={row.gkPenMissed} keeper />
      if (view === 'gkshootout') return <PenaltyMarks goals={row.gkSoConceded} saved={row.gkSoSaved} missed={row.gkSoMissed} keeper />
      return (
        <>
          <MinutesMark row={row} />
          <ConcededMark row={row} />
        </>
      )
    default:
      return (
        <>
          <MinutesMark row={row} />
          <GoalMarks row={row} />
          <CardMarks row={row} />
        </>
      )
  }
}

// Mecze w rozwinięciu: w zakładkach „zdarzeń” tylko mecze ze zdarzeniem; od najnowszego.
// bucket — widoki „2+”: mecze z przycisku liczby (domyślnie wszystkie z co najmniej 2).
// sub — widoki „2+” z przełącznikiem „Z ławki”: tylko mecze po wejściu z ławki.
function expansionRows(rows: readonly PlayerRow[], tab: Tab, view: ListView, bucket: MultiBucket = 'all', sub = false): PlayerRow[] {
  let list: PlayerRow[]
  // Kartki — mecze z kartką; „Bez żółtej” — wszystkie zagrane (jak „Bez gola”; inaczej rozwinięcie byłoby puste).
  if (tab === 'cards' && view === 'noyellow') list = rows.filter((row) => row.played)
  else if (tab === 'cards') list = rows.filter((row) => row.yellow + row.secondYellow + row.red > 0)
  else if (tab === 'goals' && isMultiView(view)) list = rows.filter((row) => inMultiBucket(multiMeasureOf(view, sub)(row), row, bucket))
  // Z ławki — mecze, w których wszedł z ławki (z golem albo bez).
  else if (tab === 'goals' && view === 'subgoals') list = rows.filter(isSubEntry)
  else if (tab === 'penalties') {
    list = view === 'shootout'
      ? rows.filter((row) => row.soScored + row.soSaved + row.soMissed > 0)
      : view === 'extratime'
        ? rows.filter((row) => row.etMinutes > 0)
        : rows.filter((row) => row.penGoals + row.penSaved + row.penMissed > 0)
  } else if (tab === 'goals' && view === 'owngoals') list = rows.filter((row) => row.ownGoals > 0)
  else if (tab === 'keepers' && view === 'gkpen') list = rows.filter((row) => row.gkPenConceded + row.gkPenSaved + row.gkPenMissed > 0)
  else if (tab === 'keepers' && view === 'gkshootout') list = rows.filter((row) => row.gkSoConceded + row.gkSoSaved + row.gkSoMissed > 0)
  // Występy: mecze, których dotyczy widok (1. skład / wejścia i ławka / opaska / ławka).
  else if (tab === 'apps' && view === 'starting') list = rows.filter((row) => row.played && row.isStarting === true)
  else if (tab === 'apps' && view === 'subs') list = rows.filter((row) => (row.played && row.isStarting === false) || row.bench)
  else if (tab === 'apps' && view === 'captaincy') list = rows.filter((row) => row.played && row.isCaptain)
  else if (tab === 'apps' && view === 'zero') list = rows.filter((row) => row.bench)
  // Ogólne — także mecze na ławce (lista obejmuje zawodników tylko z ławką); pozostałe — tylko mecze zagrane.
  // Wiek — mecze danego rodzaju (Rozpiętość u Rywali — wszystkie zagrane; u Polski w Występach — jak niżej).
  else if (tab === 'age') list = rows.filter((row) => ageEvent(view === 'span' ? 'all' : view, row))
  // Bilans — tylko mecze zagrane (wynik drużyny i bramki w czasie gry).
  else if (tab === 'general' && view === 'balance') list = rows.filter((row) => row.played)
  else if (tab === 'general' || tab === 'debuts') list = [...rows]
  else list = rows.filter((row) => row.played)
  return list.sort((a, b) => b.match.date.localeCompare(a.match.date))
}

// Rozwinięcie według sortowania (kvOrderExpansion): wartość sortowanej statystyki w jednym meczu — na górze mecze
// z największą. Kolumny „co ile minut” i „na mecz” — zdarzenie, które liczą (gole, żółte, puszczone gole), skuteczność —
// skuteczność w meczu. null = brak odpowiednika w meczu (Mecze): kolejność od najnowszego.
function rowValueOf(key: StatKey): ((row: PlayerRow) => number) | null {
  switch (key) {
    case 'minutes':
    case 'minutesPerMatch':
      return (row) => row.minutes
    case 'bench': return (row) => (row.bench ? 1 : 0)
    case 'goals':
    case 'goalsPerMatch':
    case 'minutesPerGoal':
      return (row) => row.goals
    case 'goalMatchesPct': return (row) => (row.played && row.goals > 0 ? 1 : 0)
    case 'subGoals':
    case 'subGoalsPct':
      return (row) => (isSubEntry(row) ? row.goals : 0)
    case 'assists': return (row) => row.assists
    case 'goalsAssists': return (row) => row.goals + row.assists
    case 'yellow':
    case 'yellowPerMatch':
    case 'minutesPerYellow':
      return (row) => row.yellow + row.secondYellow
    case 'red': return (row) => row.red
    case 'redDirect': return (row) => Math.max(0, row.red - row.secondYellow)
    case 'redSecondYellow': return (row) => row.secondYellow
    case 'starts':
    case 'startsPct':
      return (row) => (row.played && row.isStarting === true ? 1 : 0)
    case 'subIn':
    case 'subInPct':
      return (row) => (row.played && row.isStarting === false ? 1 : 0)
    case 'subOff': return (row) => (row.played && row.isStarting === true && row.minutes < regularEnd(row.match) ? 1 : 0)
    case 'fullMatches': return (row) => (row.played && row.isStarting === true && row.minutes >= regularEnd(row.match) && row.red === 0 ? 1 : 0)
    case 'captain':
    case 'captainPct':
      return (row) => (row.played && row.isCaptain ? 1 : 0)
    case 'captainGoals': return (row) => (row.played && row.isCaptain ? row.goals : 0)
    case 'ownGoals': return (row) => row.ownGoals
    case 'penTaken': return (row) => row.penGoals + row.penSaved + row.penMissed
    case 'penGoals': return (row) => row.penGoals
    case 'penSaved': return (row) => row.penSaved
    case 'penMissed': return (row) => row.penMissed
    case 'penRate': return (row) => rate(row.penGoals, row.penGoals + row.penSaved + row.penMissed)
    case 'soTaken': return (row) => row.soScored + row.soSaved + row.soMissed
    case 'soScored': return (row) => row.soScored
    case 'soSaved': return (row) => row.soSaved
    case 'soMissed': return (row) => row.soMissed
    case 'soRate': return (row) => rate(row.soScored, row.soScored + row.soSaved + row.soMissed)
    case 'gkConceded':
    case 'gkConcededPerMatch':
    case 'minutesPerConceded':
      return (row) => row.gkConceded
    case 'cleanSheets': return (row) => (row.played && row.position === 'GK' && row.gkConceded === 0 ? 1 : 0)
    case 'gkPenFaced': return (row) => row.gkPenSaved + row.gkPenConceded + row.gkPenMissed
    case 'gkPenSaved': return (row) => row.gkPenSaved
    case 'gkPenConceded': return (row) => row.gkPenConceded
    case 'gkPenMissed': return (row) => row.gkPenMissed
    case 'gkPenSaveRate': return (row) => rate(row.gkPenSaved, row.gkPenSaved + row.gkPenConceded + row.gkPenMissed)
    case 'gkSoFaced': return (row) => row.gkSoSaved + row.gkSoConceded + row.gkSoMissed
    case 'gkSoSaved': return (row) => row.gkSoSaved
    case 'gkSoConceded': return (row) => row.gkSoConceded
    case 'gkSoMissed': return (row) => row.gkSoMissed
    case 'gkSoSaveRate': return (row) => rate(row.gkSoSaved, row.gkSoSaved + row.gkSoConceded + row.gkSoMissed)
    case 'wins':
    case 'winPct':
      return (row) => (row.played && row.outcome === 'W' ? 1 : 0)
    case 'draws': return (row) => (row.played && row.outcome === 'D' ? 1 : 0)
    case 'losses': return (row) => (row.played && row.outcome === 'L' ? 1 : 0)
    case 'ppm':
    case 'points':
      return (row) => (!row.played ? 0 : row.outcome === 'W' ? 3 : row.outcome === 'D' ? 1 : 0)
    case 'pitchFor': return (row) => row.pitchGoalsFor
    case 'pitchAgainst': return (row) => row.pitchGoalsAgainst
    case 'pitchDiff': return (row) => row.pitchGoalsFor - row.pitchGoalsAgainst
    case 'etWins': return (row) => (row.outcome === 'W' ? 1 : 0)
    case 'etDraws': return (row) => (row.outcome === 'D' ? 1 : 0)
    case 'etLosses': return (row) => (row.outcome === 'L' ? 1 : 0)
    case 'etMinutes': return (row) => row.etMinutes
    case 'etGoals': return (row) => row.etGoals
    default:
      return null
  }
}

function rate(part: number, total: number): number {
  return total > 0 ? part / total : 0
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

type PlayerEntry = {
  player: PublicPlayer
  modeRows: PlayerRow[]
  filteredRows: PlayerRow[]
  stats: PlayerStats
  teams: Array<{ name: string; fifa: string | null }>
  // Powroty: przerwy od roku, od najdłuższej (poza tym widokiem — pusta lista).
  comebacks: readonly ComebackGap[]
  // Też trener: mecze jako trener (wg filtrów) i liczby obu ról; poza tym widokiem i u zawodników, którzy nie byli
  // trenerami — null.
  dual: { coachRows: readonly CoachRow[]; tally: DualTally } | null
  // Najszybciej: mecz z N-tym golem, występy i minuty do niego (poza tym widokiem i bez N goli — null).
  fastest: FastestGoal | null
  // Przeciwnicy: przeciwnicy z liczbami (poza tym widokiem — null).
  opponents: OpponentTally | null
}

// Widoki „2+”, Wg meczów: jeden mecz zawodnika (liczba według widoku, wiek w dniu meczu w dniach).
type MultiItem = {
  entry: PlayerEntry
  row: PlayerRow
  value: number
  ageDays: number | null
  // Gole → Wg meczów: szybkość goli (null — poza tym widokiem, przed wczytaniem przebiegu albo bez minut goli).
  speed: GoalSpeed | null
}

type DebutGroup = {
  key: string
  label: string
  start: number
  entries: DebutEntry[]
  goals: number
  yellow: number
  red: number
  avgAgeDays: number | null
  // Tylko w widoku „Wg meczu”: mecz debiutu (z perspektywy Polski).
  match: PlayerRow | null
}

type DebutEntry = {
  player: PublicPlayer
  debut: PlayerRow
  // Kolejny numer debiutanta (chronologicznie, wszyscy reprezentanci, bez filtrów).
  number: number
  age: { years: number; days: number } | null
  ageDays: number | null
  debutGoals: number
  // Żółte = wszystkie żółte kartoniki (z drugą żółtą); czerwone = dowolna czerwona.
  debutYellow: number
  debutRed: number
  career: PlayerStats
}

export type PlayersDataStatus = 'loading' | 'ready' | 'error'

// Dane jednego trybu: zawodnicy + katalog meczów z tej samej wersji danych.
export type PlayersModeData = { players: readonly PublicPlayer[]; matches: readonly PublicMatch[] }

const NO_PLAYERS: readonly PublicPlayer[] = []
const NO_MATCHES: readonly PublicMatch[] = []

// Nazwy widoków (pasek „Pokaż” i pasek karty).
const LIST_VIEW_LABELS: Record<ListView, string> = {
  all: 'Wszyscy',
  opponents: 'Przeciwnicy',
  starting: '1. skład',
  subs: 'Ławka',
  captaincy: 'Kapitan',
  zero: 'Bez występu',
  comebacks: 'Powroty',
  noyellow: 'Bez żółtej',
  nogoal: 'Bez gola',
  subgoals: 'Z ławki',
  // „Najszybsi” (nie „Najszybciej” — krótsze o 9 px; pasek Goli mieści się bez „+1”, 2026-12-14).
  fastest: 'Najszybsi',
  duets: 'Duety',
  owngoals: 'Samobójcze',
  goals2: 'Gole 2+',
  assists2: 'Asysty 2+',
  points2: 'Punkty 2+',
  balance: 'Bilans',
  alsoCoach: 'Też trener',
  bornPoland: 'Urodzeni w Polsce',
  span: 'Rozpiętość',
  ageScorers: 'Strzelcy',
  ageKeepers: 'Bramkarze',
  ageFull: '90 minut',
  ageCaptains: 'Kapitanowie',
  ageRed: 'Czerwone kartki',
  ageExtremes: 'Najmłodszy / najstarszy',
  shootout: 'Seria karnych',
  extratime: 'Dogrywki',
  gkpen: 'Karne w meczu',
  gkshootout: 'Seria karnych',
}
function viewLabel(view: ListView, tab: Tab): string {
  if (view !== 'all') return LIST_VIEW_LABELS[view]
  return tab === 'penalties' ? 'W meczu' : tab === 'keepers' ? 'Ogólne' : tab === 'cards' ? 'Ukarani' : 'Wszyscy'
}
const KEEPERS_LABELS: Record<Keepers, string> = { all: '', outfield: 'W polu', only: 'W bramce' }
// Zakładka „Debiuty i pożegnania” (2026-12-21): „Wszyscy” → „Debiuty”, „Ostatni mecz” → „Pożegnania” — wiadomo, którego
// końca kariery dotyczy lista; Wg lat / Wg dekad / Wg meczu — debiuty.
const DEBUT_VIEW_LABELS: Record<DebutGrouping, string> = { none: 'Debiuty', year: 'Wg lat', decade: 'Wg dekad', match: 'Wg meczu', last: 'Pożegnania' }
// Napisy listy zawodników: debiut (Debiuty) albo ostatni mecz w kadrze (Pożegnania).
const CAREER_END_TEXT = {
  debut: {
    date: 'Data debiutu',
    dateSort: 'Data debiutu',
    age: 'Wiek w dniu debiutu',
    goals: 'Gole w debiucie',
    goalsHead: 'Gole w debiucie',
    goalsMatch: 'Gole w meczu debiutu',
    cards: 'Kartki w debiucie',
    cardsHead: 'Kartki w debiucie',
    cardsMatch: 'Kartki w meczu debiutu',
    coach: 'Trener przy debiucie',
    match: 'Mecz debiutu',
    period: 'Okres (rok debiutu)',
  },
  last: {
    date: 'Ostatni mecz',
    dateSort: 'Data ostatniego meczu',
    age: 'Wiek w ostatnim meczu',
    goals: 'Gole w ostatnim meczu',
    // Nagłówek kolumny (komputer) — krócej: kolumna 4 rem, „w ostatnim meczu” łamało się na 3 linijki i wychodziło
    // ponad belkę; o który mecz chodzi, mówi nagłówek „Ostatni mecz” i dymek.
    goalsHead: 'Gole w meczu',
    goalsMatch: 'Gole w ostatnim meczu w kadrze',
    cards: 'Kartki w ostatnim meczu',
    cardsHead: 'Kartki w meczu',
    cardsMatch: 'Kartki w ostatnim meczu w kadrze',
    coach: 'Trener w ostatnim meczu',
    match: 'Ostatni mecz w kadrze',
    period: 'Okres (rok ostatniego meczu)',
  },
} as const

// Wykres Debiutów — kod pobierany dopiero po wybraniu formy „Wykres” (tabela nie robi się cięższa).
const DebutsChart = dynamic(() => import('@/components/people/DebutsChart'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie wykresu…
    </div>
  ),
})
// Wykresy Występów (Polska; 2026-12-14, po uwagach testerów — zastąpiły nieczytelne „Kariery w kadrze” z kreską na każdy
// mecz): Wszyscy — ilu zawodników zagrało ile meczów (AppsBracketsChart); Rozpiętość — okres gry, pasek od debiutu do
// ostatniego meczu (CareersChart). Oba także na telefonie. Kod pobierany dopiero po wybraniu formy.
const AppsBracketsChart = dynamic(() => import('@/components/people/AppsBracketsChart'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie wykresu…
    </div>
  ),
})
const CareersChart = dynamic(() => import('@/components/people/CareersChart'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie wykresu…
    </div>
  ),
})
const APPS_CHART_TITLE = 'ilu zawodników zagrało ile meczów (przedziały 1, 2–5, 6–10, 11–25, 26–50, 51–99, 100+; ta sama lista co tabela)'
const SPAN_CHART_TITLE = 'okres gry: pasek od debiutu do ostatniego meczu (ta sama lista i kolejność co tabela)'
// Druga belka „Na wykresie” (2026-12-14, decyzja użytkownika po uwagach testerów): przy każdym wykresie — z wyborem,
// gdy wykres ma dwie miary, inaczej jeden zapalony przycisk z nazwą tego, co pokazuje (jak „Wszystkie” w Najbliższych).
type ChartBarKey = 'brackets' | 'span' | 'goals' | 'share' | 'count' | 'age' | 'ageGoals'
const APPS_CHART_BAR: ReadonlyArray<{ key: ChartBarKey; label: string; title: string }> = [
  { key: 'brackets', label: 'Zawodnicy wg liczby meczów', title: 'Ilu zawodników z listy zagrało 1 mecz, 2–5, 6–10, 11–25, 26–50, 51–99 i co najmniej 100 meczów' },
]
const SPAN_CHART_BAR: ReadonlyArray<{ key: ChartBarKey; label: string; title: string }> = [
  { key: 'span', label: 'Okres gry', title: 'Pasek od debiutu do ostatniego meczu (w zakresie filtrów), za nim długość; kolejność jak w tabeli' },
]
const SUB_GOALS_CHART_BAR: ReadonlyArray<{ key: ChartBarKey; label: string; title: string }> = [
  { key: 'goals', label: 'Gole', title: 'Gole według dekad: z 1. składu i po wejściu z ławki (% nad słupkiem)' },
  { key: 'share', label: '% z ławki', title: 'Jaka część goli dekady padła po wejściu z ławki' },
]
const AGE_GOALS_CHART_BAR: ReadonlyArray<{ key: ChartBarKey; label: string; title: string }> = [
  { key: 'ageGoals', label: 'Gole na mecz', title: 'Gole na mecz według wieku zawodnika w dniu meczu — występy w polu (bez meczów w bramce)' },
]
const DEBUT_CHART_BAR: ReadonlyArray<{ key: ChartBarKey; label: string; title: string }> = [
  { key: 'count', label: 'Debiutanci', title: 'Liczba debiutantów w roku / dekadzie' },
  { key: 'age', label: 'Średni wiek', title: 'Średni wiek debiutanta w roku / dekadzie (lata)' },
]
// Wykres Ogólne → Przeciwnicy: 20 zawodników z największą liczbą przeciwników — kod pobierany dopiero po wybraniu formy.
const PlayerOpponentsChart = dynamic(() => import('@/components/people/PlayerOpponentsChart'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie wykresu…
    </div>
  ),
})
const OPPONENTS_CHART_TITLE = 'przeciwnicy 20 zawodników z największą ich liczbą — część z miary belki „Przeciwnicy” (ta sama lista co tabela)'
const OPPONENTS_CHART_SIZE = 20
// Wykres Gole → Z ławki: gole z 1. składu i z ławki według dekad — kod pobierany dopiero po wybraniu formy.
const SubGoalsChart = dynamic(() => import('@/components/people/SubGoalsChart'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie wykresu…
    </div>
  ),
})
const SUB_GOALS_CHART_TITLE = 'gole z 1. składu i z ławki według dekad (gole wszystkich zawodników w zakresie filtrów)'
// Wiek → Wszyscy (Polska; decyzja użytkownika 2026-12-23 — z propozycji nowych wykresów zależności od wieku tylko ten):
// gole na mecz według wieku zawodnika w dniu meczu — przyciski Słupki / Linia: słupki lat życia (CardsBarsChart) albo
// płynna linia bez przedziałów (MovingAverageChart; ta sama zależność w innej formie — przełącznik, nie osobny wykres),
// oś y wspólna. Kod pobierany dopiero po wybraniu formy.
const CardsBarsChart = dynamic(() => import('@/components/matches/CardsCharts').then((module) => module.CardsBarsChart), {
  ssr: false,
  loading: () => (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie wykresu…
    </div>
  ),
})
const MovingAverageChart = dynamic(() => import('@/components/matches/MovingAverageChart').then((module) => module.MovingAverageChart), {
  ssr: false,
  loading: () => (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie wykresu…
    </div>
  ),
})
const AGE_GOALS_CHART_TITLE = 'gole na mecz według wieku zawodnika w dniu meczu (występy w polu zawodników z listy, ze znaną datą urodzenia)'
// Skrajne lata razem: poniżej 20 i 35 i więcej (pojedyncze lata na brzegach — po kilkadziesiąt występów).
const AGE_GOALS_FIRST = 20
const AGE_GOALS_LAST = 35
const AGE_GOALS_COLOR = 'var(--kv-chart-mark)'
// Widoki Debiutów z wykresem.
const DEBUT_CHART_VIEWS: readonly DebutGrouping[] = ['year', 'decade']
const DEBUT_CHART_TITLE = 'przy „Wg lat” i „Wg dekad”: liczba debiutantów i średni wiek'

// Mapa „Skąd pochodzą” (Ogólne, Polska) — kod i ścieżki województw pobierane dopiero po wybraniu formy „Mapa”.
const BirthMap = dynamic(() => import('@/components/people/BirthMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie mapy…
    </div>
  ),
})
const BIRTH_MAP_TITLE = 'skąd pochodzą zawodnicy z listy (województwa urodzenia; urodzeni za granicą obok mapy); liczbę na mapie wybierasz w pasku „Na mapie”'

export default function PublicPlayersV2({
  data,
  dataStatus,
  onModeNeeded,
  birthplaces = null,
  birthplacesStatus = 'loading',
  onBirthplacesNeeded,
  coaches = null,
  coachesStatus = 'loading',
  onCoachesNeeded,
  summaries = null,
  summariesStatus = 'loading',
  onSummariesNeeded,
  initialSearch,
  basePath = '/people',
}: {
  // Osobne zbiory Polski i Rywali (null = jeszcze nie wczytane).
  data: Record<Mode, PlayersModeData | null>
  dataStatus: Record<Mode, PlayersDataStatus>
  // Sygnał, że dane danego trybu będą potrzebne (przełączenie lub najechanie na przełącznik).
  onModeNeeded?: (mode: Mode) => void
  // Miasta urodzenia (mapa „Skąd pochodzą”) — pobierane dopiero po wybraniu mapy (`onBirthplacesNeeded`).
  birthplaces?: ReadonlyMap<string, BirthCity> | null
  birthplacesStatus?: PlayersDataStatus
  onBirthplacesNeeded?: () => void
  // Trenerzy (Ogólne → „Też trener”) — pobierani dopiero po wybraniu widoku (`onCoachesNeeded`).
  coaches?: readonly PublicCoach[] | null
  coachesStatus?: PlayersDataStatus
  onCoachesNeeded?: () => void
  // Przebieg meczów Polski (strzelec i asystent przy golach; Gole → „Duety”) — pobierany dopiero po wybraniu widoku
  // (`onSummariesNeeded`). Numery meczów jak w katalogu Polski.
  summaries?: ReadonlyMap<number, MatchSummary> | null
  summariesStatus?: PlayersDataStatus
  onSummariesNeeded?: () => void
  initialSearch: string
  basePath?: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch))
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null)
  const [expandedDebutId, setExpandedDebutId] = useState<string | null>(null)
  const [openBars, setOpenBars] = useState<Set<string>>(() => new Set())
  const [visibleCount, setVisibleCount] = useState(KV_PAGE_SIZE)

  useEffect(() => {
    onModeNeeded?.(ui.mode)
  }, [ui.mode, onModeNeeded])

  const modeDataStatus: PlayersDataStatus = dataStatus[ui.mode]
  const players = data[ui.mode]?.players ?? NO_PLAYERS
  // Telefon: inicjał imienia i nazwisko; gdy ten sam skrót ma kilku zawodników (np. Michał i Marcin Żewłakow) —
  // pełne imię i nazwisko.
  const ambiguousShortNames = useMemo(() => {
    const counts = new Map<string, number>()
    for (const player of players) {
      const short = shortDisplayName(player)
      counts.set(short, (counts.get(short) ?? 0) + 1)
    }
    return new Set([...counts].filter(([, count]) => count > 1).map(([name]) => name))
  }, [players])
  const mobileName = (player: PublicPlayer) => {
    const short = shortDisplayName(player)
    return ambiguousShortNames.has(short) ? getPersonDisplayName(player) : short
  }
  const catalog = data[ui.mode]?.matches ?? NO_MATCHES
  // Lata turniejów Polski (MŚ, ME, IO) — znaczniki pod osią wykresu Debiuty → Wg lat (decyzja użytkownika 2026-12-23).
  const tournamentMarks = useMemo(() => tournamentYears(catalog), [catalog])
  const perspective = perspectiveOf(ui.mode)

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

  function toggleBar(key: string) {
    setOpenBars((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  // Filtry meczów ze stanu strony (stabilny obiekt, dopóki filtry się nie zmienią).
  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp]
  )

  // Zawodnicy danego trybu z wierszami meczów tylko po „swojej” stronie.
  const modePlayers = useMemo(() => {
    const isPoland = ui.mode === 'poland'
    const result: Array<{ player: PublicPlayer; modeRows: PlayerRow[] }> = []
    for (const player of players) {
      if (!player.roles.includes('PLAYER')) continue
      if (isPoland ? !player.has_represented_poland : !player.has_played_against_poland) continue
      const modeRows = player.rows.filter((row) => row.isPolandPlayer === isPoland)
      if (modeRows.length > 0) result.push({ player, modeRows })
    }
    return result
  }, [players, ui.mode])

  // Mecze, w których zawodnicy trybu mają wiersze — z nich powstają listy wyboru filtrów.
  const modeMatches = useMemo(() => {
    const byIdx = new Map<number, PublicMatch>()
    for (const { modeRows } of modePlayers) for (const row of modeRows) byIdx.set(row.match.idx, row.match)
    return [...byIdx.values()]
  }, [modePlayers])

  const filterOptions = useMemo(() => buildMatchFilterOptions(modeMatches, filters, perspective), [modeMatches, filters, perspective])

  // Filtry liczone raz na mecz; wiersz zawodnika sprawdza tylko numer swojego meczu.
  const allowed = useMemo(() => allowedMatches(catalog, filters, perspective), [catalog, filters, perspective])

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(modeMatches, level, id))
  }

  // Pożegnania: lista z definicji tylko nieaktywnych — filtr Status nie dotyczy (wyszarzony).
  const lastMatchView = ui.mode === 'poland' && ui.tab === 'debuts' && ui.dgroup === 'last'
  const statusApplies = ui.status === 'active' && !lastMatchView

  const searchedPlayers = useMemo(() => {
    const q = normalizeText(ui.q.trim())
    const byStatus = statusApplies ? modePlayers.filter(({ player }) => player.is_active) : modePlayers
    if (!q) return byStatus
    return byStatus.filter(({ player }) =>
      normalizeText(getPersonDisplayName(player)).includes(q) || normalizeText(player.nickname ?? '').includes(q)
    )
  }, [modePlayers, ui.q, statusApplies])

  const cardsTab = ui.tab === 'cards'
  // Widoki „2+” (tylko Gole — tam aktywna zakładka i widok to zawsze te z adresu).
  const multiView: MultiView | null = ui.tab === 'goals' && isMultiView(ui.listView) ? ui.listView : null
  const multiGrouping: MultiGrouping = multiView ? ui.mgroup : 'match'
  const multiMatchList = multiView !== null && multiGrouping === 'match'
  // „Klasyczne” tylko w Gole 2+.
  const multiBucket: MultiBucket = !multiView || (ui.mcount === 'classic' && multiView !== 'goals2') ? 'all' : ui.mcount
  // „Z ławki” w widokach „2+” — tylko Polska.
  const multiSub = multiView !== null && ui.mode === 'poland' && ui.msub
  // Najszybciej (Gole, Polska): N-ty gol liczony tylko w tym widoku; bez przełączników bramkarzy i progów występów
  // (na liście i tak tylko zawodnicy z co najmniej 10 golami).
  const fastestView = ui.mode === 'poland' && ui.tab === 'goals' && ui.listView === 'fastest'
  const fastestTarget = ui.fgoals
  // Duety (Gole, Polska): wiersz = strzelec i asystent — z przebiegu meczów (pobieranego dopiero tutaj); bez progów
  // występów i przełączników bramkarzy (to nie lista zawodników).
  const duetsView = ui.mode === 'poland' && ui.tab === 'goals' && ui.listView === 'duets'
  const pairView = duetsView && ui.dview === 'pair'
  const duetMin: DuetMin = duetsView ? ui.dmin : 'all'
  // „2+ w meczu” → Gole → Mecze: szybkość goli (Minuty do N. gola) — z przebiegu meczów (pobieranego dopiero tutaj).
  const speedView = multiView === 'goals2' && multiMatchList
  const speedNth = MULTI_BUCKET_NTH[multiBucket]
  useEffect(() => {
    if (duetsView || speedView) onSummariesNeeded?.()
  }, [duetsView, speedView, onSummariesNeeded])
  const goalKeepers: Keepers = ui.mode === 'poland' && ui.tab === 'goals' && !multiView && !fastestView && !duetsView ? ui.keepers : 'all'
  // Bramkarze: liczą się tylko występy w bramce.
  const keepersTab = ui.tab === 'keepers'
  // Najmłodszy / najstarszy (Wiek, Polska): liczby liczone tylko w tym widoku (u Polski zakładka i widok to te z adresu).
  const extremesView = ui.mode === 'poland' && ui.tab === 'age' && ui.listView === 'ageExtremes'
  // Też trener (Ogólne, Polska i Rywale): liczby trenera ze zbioru trenerów, pobieranego dopiero tutaj.
  const alsoCoachView = ui.tab === 'general' && ui.listView === 'alsoCoach'
  useEffect(() => {
    if (alsoCoachView) onCoachesNeeded?.()
  }, [alsoCoachView, onCoachesNeeded])
  const coachById = useMemo(() => new Map((coaches ?? []).map((coach) => [coach.id, coach])), [coaches])
  // Przeciwnicy (Ogólne, Polska): liczby przeciwników tylko w tym widoku; miara — z belki „Przeciwnicy”.
  const opponentsView = ui.mode === 'poland' && ui.tab === 'general' && ui.listView === 'opponents'
  const opponentMeasure: OpponentMeasure = ui.omeasure
  // Urodzeni w Polsce (Ogólne, Rywale): miasto urodzenia ze zbioru miast urodzenia, pobieranego dopiero tutaj.
  const bornPolandView = ui.mode === 'rivals' && ui.tab === 'general' && ui.listView === 'bornPoland'
  useEffect(() => {
    if (bornPolandView) onBirthplacesNeeded?.()
  }, [bornPolandView, onBirthplacesNeeded])
  // Próg występów: Ogólne, Występy, Gole, Kartki, Bramkarze; „>5” tylko reprezentanci Polski; „>0” tylko Ogólne Polski;
  // bez progu w widoku „0”. Wiek — tylko „Najmłodszy / najstarszy” (kolumny procentów; małe próbki — przełącznikiem).
  // Też trener i Urodzeni w Polsce — bez progów (kilka osób na liście).
  const thresholdTab = ui.tab !== 'penalties' && ui.tab !== 'debuts' && (ui.tab !== 'age' || extremesView) && ui.listView !== 'zero' && !multiView && !alsoCoachView && !bornPolandView && !fastestView && !duetsView
  // „>0” — tylko Ogólne Polski bez widoków Bilans i Przeciwnicy (tam lista i tak ma tylko zawodników z występem).
  const gt0Tab = ui.tab === 'general' && ui.mode === 'poland' && ui.listView !== 'balance' && ui.listView !== 'opponents'
  const minApps: MinApps = !thresholdTab || (ui.minApps === 'gt5' && ui.mode !== 'poland') || (ui.minApps === 'gt0' && !gt0Tab) ? 'all' : ui.minApps
  // Czy działa któryś przełącznik paska „Pokaż” (łączący się z widokiem).
  const viewToggleOn = goalKeepers !== 'all' || minApps !== 'all'
  // Powroty (Występy, Polska): przerwy liczone tylko w tym widoku; opuszczone mecze — mecze kadry w zakresie filtrów
  // (rozegrane, bez walkowerów), rosnąco po dacie.
  const comebacksView = ui.mode === 'poland' && ui.tab === 'apps' && ui.listView === 'comebacks'
  // Rozpiętość (Występy, Polska): mecze kadry od debiutu do ostatniego meczu i „% zagranych” — te same daty co Powroty.
  const spanShareView = ui.mode === 'poland' && ui.tab === 'apps' && ui.listView === 'span'
  const scopeDates = useMemo(
    () => (comebacksView || spanShareView
      ? catalog.filter((match) => allowed[match.idx] === 1 && match.isStatsMatch && match.resultType !== 'WALKOVER').map((match) => match.date).sort()
      : []),
    [comebacksView, spanShareView, catalog, allowed],
  )
  // Najmłodszy / najstarszy: w każdym meczu wszyscy zawodnicy Polski, którzy zagrali — bez wyszukiwania i statusu
  // (rekord meczu nie zależy od tego, kogo widać na liście); filtry meczów wybierają tylko, które mecze się liczą.
  const matchExtremes = useMemo(
    () => (extremesView
      ? buildMatchExtremes(modePlayers.map(({ player, modeRows }) => ({ person: player, birthDate: player.birth_date, rows: modeRows })))
      : new Map<number, MatchExtremes<PublicPlayer>>()),
    [extremesView, modePlayers],
  )
  const entries = useMemo<PlayerEntry[]>(() => {
    return searchedPlayers.map(({ player, modeRows }) => {
      const filteredRows = modeRows.filter((row) =>
        allowed[row.match.idx] === 1
        && (!cardsTab || cardsCount(row.match.date))
        && (goalKeepers === 'all' || (goalKeepers === 'only') === (row.position === 'GK'))
        && (!keepersTab || row.position === 'GK')
      )
      const teams = new Map<string, string | null>()
      if (ui.mode === 'rivals') {
        for (const row of modeRows) {
          const name = playerTeamName(row)
          if (name && !teams.has(name)) teams.set(name, teamFifaOfSide(row.match, row.side))
        }
      }
      const stats = computeStats(filteredRows, multiView ? multiMeasureOf(multiView, multiSub) : null)
      const comebacks = comebacksView ? applyComeback(stats, filteredRows, scopeDates) : NO_COMEBACKS
      if (spanShareView) {
        const share = teamShare(
          stats.appearances,
          stats.firstDay === null ? null : dateOfDay(stats.firstDay),
          stats.lastDay === null ? null : dateOfDay(stats.lastDay),
          scopeDates,
        )
        stats.teamMatches = share?.teamMatches ?? null
        stats.teamShare = share?.share ?? null
      }
      const fastest = fastestView ? fastestToGoals(filteredRows, fastestTarget) : null
      if (fastest) {
        stats.fgMatches = fastest.matches
        stats.fgMinutes = fastest.minutes
        stats.fgMatch = dayOf(fastest.row.match.date)
        stats.fgAge = player.birth_date ? dayOf(fastest.row.match.date) - dayOf(player.birth_date) : null
      }
      if (extremesView) {
        const { young, old } = countExtremes(filteredRows, player.birth_date, matchExtremes)
        stats.youngest = young
        stats.oldest = old
        stats.youngestPct = stats.appearances > 0 ? young / stats.appearances : null
        stats.oldestPct = stats.appearances > 0 ? old / stats.appearances : null
      }
      // Też trener: mecze jako trener po tej samej stronie w zakresie filtrów (może być 0 — na liście są ci, którzy
      // grali w zakresie filtrów); łącznie — każdy mecz raz.
      let dual: PlayerEntry['dual'] = null
      if (alsoCoachView && alsoCoachCountries(player, ui.mode).length > 0) {
        const coach = coachById.get(player.id)
        const coachRows = coach ? rowsOfMode(coach, ui.mode).filter((row) => allowed[row.match.idx] === 1) : []
        const tally = dualTally(filteredRows, coachRows)
        stats.coachMatches = tally.coach.matches
        stats.coachPpm = tally.coach.pointsPerMatch
        stats.dualMatches = tally.total.matches
        stats.dualPpm = tally.total.pointsPerMatch
        dual = { coachRows, tally }
      }
      // Przeciwnicy: kraj-następca jak karta Rywale; miara z belki (gole / gole i asysty / zwycięstwa).
      const opponents = opponentsView ? opponentTally(filteredRows) : null
      if (opponents) {
        stats.oppCount = opponents.opponents
        stats.oppHit = opponents[opponentMeasure]
        stats.oppValue = opponents.lines.reduce((sum, line) => sum + opponentValue(line, opponentMeasure), 0)
        stats.oppPct = opponents.opponents > 0 ? opponents[opponentMeasure] / opponents.opponents : null
      }
      return {
        player,
        modeRows,
        filteredRows,
        stats,
        teams: [...teams.entries()].map(([name, fifa]) => ({ name, fifa })),
        comebacks,
        dual,
        fastest,
        opponents,
      }
    })
  }, [searchedPlayers, allowed, ui.mode, cardsTab, goalKeepers, keepersTab, multiView, multiSub, comebacksView, spanShareView, scopeDates, extremesView, matchExtremes, alsoCoachView, coachById, fastestView, fastestTarget, opponentsView, opponentMeasure])

  // Debiut = pierwszy występ w ogóle (bez filtrów); numer nadawany chronologicznie wszystkim reprezentantom (ex aequo).
  const allDebuts = useMemo<DebutEntry[]>(() => {
    if (ui.mode !== 'poland') return []
    const result: Omit<DebutEntry, 'number'>[] = []
    for (const { player, modeRows } of modePlayers) {
      let debut: PlayerRow | null = null
      for (const row of modeRows) {
        if (!row.played) continue
        if (!debut || row.match.date < debut.match.date) debut = row
      }
      if (!debut) continue
      result.push({
        player,
        debut,
        age: ageAt(player.birth_date, debut.match.date),
        ageDays: ageInDays(player.birth_date, debut.match.date),
        debutGoals: debut.goals,
        debutYellow: debut.yellow + debut.secondYellow,
        debutRed: debut.red,
        career: computeStats(modeRows),
      })
    }
    // Numer (zasada serwisu, lib/public/players/debuts.ts): ten sam moment wejścia — ten sam numer (1. skład razem,
    // z ławki według minuty zmiany); przy wspólnym numerze alfabetycznie po nazwisku.
    return numberDebuts(result, (entry) => entry.debut, (a, b) => comparePeopleByName(a.player, b.player))
      .map(({ item, number }) => ({ ...item, number }))
  }, [modePlayers, ui.mode])

  // Pożegnania: ostatni zagrany mecz w kadrze (bez filtrów — cała kariera) zawodników, którzy zakończyli karierę
  // piłkarską = odznaczony w bazie znacznik „Aktywna osoba” (decyzja użytkownika 2026-12-21: znacznik, nie reguła
  // „bez meczu od 2 lat”; kto jeszcze gra w piłkę, może wrócić do kadry — jego ostatni mecz nie jest ostateczny). Ten sam kształt co debiut (pole `debut` = ostatni
  // mecz), żeby lista, nagłówki, sortowanie i rozwinięcie były wspólne; `number` = kolejność ostatnich meczów
  // (chronologicznie, przy tym samym meczu — alfabetycznie), w wierszu zamiast numeru debiutanta — pozycja na liście.
  const allLastMatches = useMemo<DebutEntry[]>(() => {
    if (!lastMatchView) return []
    const result: Omit<DebutEntry, 'number'>[] = []
    for (const { player, modeRows } of modePlayers) {
      if (player.is_active) continue
      let last: PlayerRow | null = null
      for (const row of modeRows) {
        if (!row.played) continue
        if (!last || row.match.date > last.match.date || (row.match.date === last.match.date && row.match.idx > last.match.idx)) last = row
      }
      if (!last) continue
      result.push({
        player,
        debut: last,
        age: ageAt(player.birth_date, last.match.date),
        ageDays: ageInDays(player.birth_date, last.match.date),
        debutGoals: last.goals,
        debutYellow: last.yellow + last.secondYellow,
        debutRed: last.red,
        career: computeStats(modeRows),
      })
    }
    return result
      .sort((a, b) => a.debut.match.date.localeCompare(b.debut.match.date) || a.debut.match.idx - b.debut.match.idx || comparePeopleByName(b.player, a.player))
      .map((item, index) => ({ ...item, number: index + 1 }))
  }, [modePlayers, lastMatchView])

  // Filtry i wyszukiwarka decydują, które debiuty (ostatnie mecze) się wyświetlają; kolejność od najnowszych.
  // Pożegnania + „Z golem” — tylko zawodnicy z golem w tym meczu.
  const debuts = useMemo<DebutEntry[]>(() => {
    const searchedIds = new Set(searchedPlayers.map(({ player }) => player.id))
    return (lastMatchView ? allLastMatches : allDebuts)
      .filter((entry) => searchedIds.has(entry.player.id) && allowed[entry.debut.match.idx] === 1 && (!lastMatchView || !ui.dgoal || entry.debutGoals > 0))
      .sort((a, b) => b.number - a.number)
  }, [allDebuts, allLastMatches, lastMatchView, ui.dgoal, searchedPlayers, allowed])
  // Lista zawodników (Debiuty albo Pożegnania) — bez grup; napisy według widoku.
  const debutListView = ui.dgroup === 'none' || ui.dgroup === 'last'
  const endText = CAREER_END_TEXT[lastMatchView ? 'last' : 'debut']

  // Sortowanie debiutów (dwustanowe). Domyślnie: Data debiutu ▼ w liście, Rok ▼ w grupach.
  // W widoku grup nagłówek sortuje grupy po sumach i zawodników wewnątrz grup.
  // Klucze sensowne tylko w danym widoku: „number” (Data debiutu) w liście, „year”/„count” w grupach.
  const defaultDebutSortKey: DebutSortKey = debutListView ? 'number' : ui.dgroup === 'match' ? 'count' : 'year'
  const requestedDebutSort = debutListView
    ? (ui.dsort === 'year' || ui.dsort === 'count' ? null : ui.dsort)
    : ui.dgroup === 'match'
      ? (ui.dsort === 'count' || ui.dsort === 'goals' ? ui.dsort : null)
      : (ui.dsort === 'number' ? null : ui.dsort)
  const debutSortKey: DebutSortKey = requestedDebutSort ?? defaultDebutSortKey
  const debutSortDir: SortDir = requestedDebutSort ? ui.ddir : 'desc'
  const debutSummary = useMemo(() => {
    let goals = 0
    let scorers = 0
    let ageSum = 0
    let ageCount = 0
    for (const entry of debuts) {
      goals += entry.debutGoals
      if (entry.debutGoals > 0) scorers += 1
      if (entry.ageDays !== null) {
        ageSum += entry.ageDays
        ageCount += 1
      }
    }
    return { count: debuts.length, goals, scorers, avgAgeDays: ageCount > 0 ? Math.round(ageSum / ageCount) : null }
  }, [debuts])

  // Telefon: kolumna zmienna debiutów — statystyka z „Według”; gdy „Według” wskazuje kolumnę stałą (Data debiutu, Rok,
  // Liczba debiutantów) — ostatnio wybrana (`show`), na start Wiek. Widok „Wg meczu”: zawsze Gole debiutantów.
  const debutVariable: DebutStat = ui.dgroup === 'match'
    ? 'goals'
    : isDebutStat(debutSortKey) ? debutSortKey : DEBUT_STATS.find((stat) => stat === ui.show) ?? 'age'
  const mobileOnlyIf = (key: DebutStat) => (debutVariable === key ? '' : 'max-md:hidden')
  // Szerokości kolumn na telefonie (literalnie — Tailwind generuje tylko pełne nazwy klas).
  // Wiersz: data | nazwisko | zmienna; wiersz grupy: rok | liczba | zmienna; wiersz meczu: data | rywal | liczba | gole.
  const debutRowGrid = debutVariable === 'age' ? 'max-md:grid-cols-[5.25rem_minmax(0,1fr)_5rem]' : 'max-md:grid-cols-[5.25rem_minmax(0,1fr)_3.25rem]'
  const debutGroupGrid = debutVariable === 'age' ? 'max-md:grid-cols-[minmax(0,1fr)_3.25rem_5rem]' : 'max-md:grid-cols-[minmax(0,1fr)_3.25rem_3.25rem]'
  const DEBUT_MATCH_GRID_M = 'max-md:grid-cols-[5.25rem_minmax(0,1fr)_3.25rem_3.25rem] max-md:gap-1.5'

  const sortedDebuts = useMemo(() => {
    // Wewnątrz grup: Rok = chronologicznie, Liczba debiutantów = kolejność domyślna.
    const playerKey = debutSortKey === 'year' ? 'number' : debutSortKey === 'count' ? null : debutSortKey
    if (!playerKey) return debuts
    const factor = debutSortDir === 'asc' ? 1 : -1
    const value = (entry: DebutEntry): number | null => {
      if (playerKey === 'age') return entry.ageDays
      if (playerKey === 'goals') return entry.debutGoals
      // Czerwona waży więcej niż żółta.
      if (playerKey === 'cards') return entry.debutRed * 100 + entry.debutYellow
      return entry.number
    }
    return [...debuts].sort((a, b) => {
      const va = value(a)
      const vb = value(b)
      if (va === null && vb === null) return b.number - a.number
      if (va === null) return 1
      if (vb === null) return -1
      return factor * (va - vb) || b.number - a.number
    })
  }, [debuts, debutSortKey, debutSortDir])

  const debutGroups = useMemo<DebutGroup[]>(() => {
    if (debutListView) return []
    const byKey = new Map<string, { start: number; entries: DebutEntry[] }>()
    for (const entry of sortedDebuts) {
      const year = entry.debut.match.year
      // Dla meczu „start” = data jako liczba (rozstrzyga remisy: nowsze wyżej).
      const start = ui.dgroup === 'decade'
        ? Math.floor((year - 1) / 10) * 10 + 1
        : ui.dgroup === 'match'
          ? Number(entry.debut.match.date.replace(/-/g, ''))
          : year
      const key = ui.dgroup === 'match' ? entry.debut.match.id : String(start)
      const group = byKey.get(key)
      if (group) group.entries.push(entry)
      else byKey.set(key, { start, entries: [entry] })
    }
    const result: DebutGroup[] = [...byKey.entries()].map(([groupKey, { start, entries }]) => {
      let goals = 0
      let yellow = 0
      let red = 0
      let ageSum = 0
      let ageCount = 0
      for (const entry of entries) {
        goals += entry.debutGoals
        yellow += entry.debutYellow
        red += entry.debutRed
        if (entry.ageDays !== null) {
          ageSum += entry.ageDays
          ageCount += 1
        }
      }
      return {
        key: `${ui.dgroup}-${groupKey}`,
        label: ui.dgroup === 'decade' ? `${start}–${start + 9}` : ui.dgroup === 'match' ? opponentName(entries[0].debut) : String(start),
        start,
        entries,
        goals,
        yellow,
        red,
        avgAgeDays: ageCount > 0 ? Math.round(ageSum / ageCount) : null,
        match: ui.dgroup === 'match' ? entries[0].debut : null,
      }
    })
    const factor = debutSortDir === 'asc' ? 1 : -1
    const value = (group: DebutGroup): number | null => {
      if (debutSortKey === 'age') return group.avgAgeDays
      if (debutSortKey === 'goals') return group.goals
      if (debutSortKey === 'cards') return group.red * 100 + group.yellow
      if (debutSortKey === 'year') return group.start
      return group.entries.length
    }
    return result.sort((a, b) => {
      const va = value(a)
      const vb = value(b)
      if (va === null && vb === null) return b.start - a.start
      if (va === null) return 1
      if (vb === null) return -1
      return factor * (va - vb) || b.start - a.start
    })
  }, [sortedDebuts, ui.dgroup, debutListView, debutSortKey, debutSortDir])

  // Wykres (Wg lat / Wg dekad): te same debiuty co tabela, chronologicznie; nazwiska w kolejności debiutów.
  const debutChartView = DEBUT_CHART_VIEWS.includes(ui.dgroup)
  const activeTab: Tab = ui.mode === 'rivals' && (ui.tab === 'debuts' || ui.tab === 'apps') ? 'general' : ui.tab
  const listView: ListView = viewAllowed(ui.listView, activeTab, ui.mode) ? ui.listView : 'all'
  const rankTab: RankTab = activeTab === 'debuts' ? 'general' : activeTab
  // Mapa (TAB_MAP_SHOW): Polska, zakładki z listą mapy, tylko widok „Wszyscy” (z przełącznikami: progi, bramkarze —
  // ta sama lista co tabela; Kartki — mecze od 1970 r.). Ikonka tylko tam, gdzie mapa jest.
  const birthMapTab = ui.mode === 'poland' && activeTab !== 'debuts' && TAB_MAP_SHOW[rankTab] !== undefined && listView === 'all'
  // Wykresy Występów: Polska, Występy, widoki „Wszyscy” (przedziały liczby meczów) i „Rozpiętość” (okres gry) — od
  // 2026-12-14 także na telefonie (dawne „Kariery w kadrze” tylko na komputerze).
  const appsChartView = ui.mode === 'poland' && activeTab === 'apps' && (listView === 'all' || listView === 'span')
  // Gole → Z ławki (Polska): wykres goli z 1. składu i z ławki według dekad — także na telefonie (kilka dekad się mieści).
  const subGoalsView = ui.mode === 'poland' && activeTab === 'goals' && listView === 'subgoals'
  // Wiek → Wszyscy (Polska): gole na mecz według wieku zawodnika (u Rywali składy bywają niepełne — wykresu nie ma).
  const ageChartView = ui.mode === 'poland' && activeTab === 'age' && listView === 'all'
  const presentation: KvPresentation = ui.tab === 'debuts' && ui.mode === 'poland' && ui.as === 'chart' && debutChartView
    ? 'chart'
    : (appsChartView || subGoalsView || ageChartView || opponentsView) && ui.as === 'chart'
      ? 'chart'
      : birthMapTab && ui.as === 'map' ? 'map' : 'table'
  useEffect(() => {
    if (presentation === 'map') onBirthplacesNeeded?.()
  }, [presentation, onBirthplacesNeeded])
  // „Oznacz dekady kolorem” (KadraV2Decades.tsx): dekada zawodnika z zagranych meczów trybu, bez filtrów (tylko ławka —
  // z meczów w kadrze meczowej); wiersz z dwiema osobami (Duety, Razem) — z ich wspólnych goli, bez filtrów. Wszystkie
  // tabele zawodników (także „2+” Wg meczów — wiersz podpisany nazwiskiem); przy wykresie i mapie — wyszarzone.
  // Debiuty → Wg lat / Wg dekad / Wg meczu: wiersz grupy — dekada roku, dekady albo meczu debiutu (zasada „kiedy”,
  // 2026-12-18), debiutanci w rozwinięciu — dekada zawodnika.
  const decadesReason = kvDecadesReason(presentation)
  const decadesStored = useKvDecades()
  const decadesOn = decadesStored && !decadesReason
  const playerDecades = useMemo(() => (decadesOn
    ? careerDecades(modePlayers, ({ player }) => player.id, ({ modeRows }) => {
      const played = modeRows.filter((row) => row.played)
      return (played.length > 0 ? played : modeRows).map((row) => row.match.year)
    })
    : new Map<string, number>()), [decadesOn, modePlayers])
  const duetDecades = useMemo(() => {
    const result = new Map<string, number>()
    if (!decadesOn || !duetsView || !summaries) return result
    const years = new Map<string, number[]>()
    const add = (key: string, year: number) => {
      const list = years.get(key)
      if (list) list.push(year)
      else years.set(key, [year])
    }
    for (const duet of buildDuets(catalog, summaries, (match) => match.isStatsMatch)) {
      for (const { match } of duet.goals) {
        add(`duet:${duet.key}`, match.year)
        add(`pair:${pairKeyOf(duet.scorer.id, duet.assist.id)}`, match.year)
      }
    }
    for (const [key, list] of years) {
      const decade = careerDecade(list)
      if (decade !== null) result.set(key, decade)
    }
    return result
  }, [decadesOn, duetsView, summaries, catalog])
  const playerMeaning = kvPersonDecades('zawodnik rozegrał najwięcej meczów')
  const debutGrouping = activeTab === 'debuts' ? ui.dgroup : 'none'
  const decadesMeaning = duetsView
    ? kvPersonDecades('para zdobyła najwięcej wspólnych goli')
    : debutGrouping === 'none' || debutGrouping === 'last'
      ? playerMeaning
      : `${debutGrouping === 'year' ? 'dekada roku debiutu' : debutGrouping === 'decade' ? 'dekada wiersza' : 'dekada meczu debiutu'}; debiutanci w rozwinięciu — ${playerMeaning}`
  // ☑ Wygładź — tylko wykres Średni wiek Wg lat (liczba debiutantów to liczba, nie średnia).
  const debutSmoothAvailable = activeTab === 'debuts' && presentation === 'chart' && ui.dgroup === 'year' && ui.cshow === 'age'
  const debutSmoothOn = debutSmoothAvailable && ui.smooth
  const debutChartGroups = useMemo<DebutChartGroup[]>(() => {
    if (ui.dgroup !== 'year' && ui.dgroup !== 'decade') return []
    const byStart = new Map<number, { count: number; ageSum: number; ageCount: number; names: string[] }>()
    // `debuts` — od najnowszych; od końca = kolejność debiutów.
    for (let index = debuts.length - 1; index >= 0; index -= 1) {
      const entry = debuts[index]
      const year = entry.debut.match.year
      const start = ui.dgroup === 'decade' ? Math.floor((year - 1) / 10) * 10 + 1 : year
      const group = byStart.get(start) ?? { count: 0, ageSum: 0, ageCount: 0, names: [] }
      group.count += 1
      if (entry.ageDays !== null) {
        group.ageSum += entry.ageDays
        group.ageCount += 1
      }
      group.names.push(getPersonDisplayName(entry.player))
      byStart.set(start, group)
    }
    // ☑ Wygładź (Średni wiek Wg lat): suma wieku ÷ debiutanci ze znaną datą urodzenia z lat rok ± 2.
    const pooled = debutSmoothOn
      ? pooledMovingAverage([...byStart.entries()].map(([start, group]) => ({ at: start, sum: group.ageSum, count: group.ageCount })), SMOOTH_RADIUS)
      : null
    return [...byStart.entries()]
      .map(([start, group]) => {
        const window = group.ageCount > 0 ? pooled?.get(start) : undefined
        const pooledCount = window ? [...byStart.entries()].reduce((sum, [other, item]) => (Math.abs(other - start) <= SMOOTH_RADIUS ? sum + item.ageCount : sum), 0) : 0
        return {
          start,
          count: group.count,
          avgAgeDays: group.ageCount > 0 ? group.ageSum / group.ageCount : null,
          names: group.names,
          smooth: window && window.value !== null ? { avgAgeDays: window.value, from: window.from, to: window.to, count: pooledCount } : undefined,
        }
      })
      .sort((a, b) => a.start - b.start)
  }, [debuts, ui.dgroup, debutSmoothOn])

  // Słupek wykresu → tabela w tym samym widoku (Wg lat / Wg dekad) z rozwiniętą belką tego roku / dekady,
  // przewiniętą na środek ekranu. Filtry bez zmian. Wstecz w przeglądarce — z powrotem wykres.
  function selectDebutPeriod(start: number) {
    const key = `${ui.dgroup}-${start}`
    setOpenBars((prev) => new Set(prev).add(key))
    update({ as: 'table' }, true)
    // Po narysowaniu tabeli (dwie klatki — React zdąży podmienić wykres na tabelę).
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-bar="${key}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  // Dwa stany: kliknięcie nowej kolumny = jej pierwszy kierunek, kolejne = odwrócenie.
  function changeDebutSort(key: DebutSortKey) {
    const firstDir: SortDir = key === 'age' ? 'asc' : 'desc'
    const nextDir: SortDir = debutSortKey !== key ? firstDir : debutSortDir === 'desc' ? 'asc' : 'desc'
    // Przejście na kolumnę stałą (Data / Rok / Liczba debiutantów): kolumna zmienna zostaje przy tym, co pokazywała.
    const show = ui.dgroup === 'match' ? ui.show : isDebutStat(key) || debutVariable === 'age' ? null : debutVariable
    // Stan domyślny (Data debiutu / Rok malejąco) nie trafia do URL.
    if (key === defaultDebutSortKey && nextDir === 'desc') update({ dsort: null, ddir: 'desc', show })
    else update({ dsort: key, ddir: nextDir, show })
  }

  // Telefon: lista „Według” — te same klucze co nagłówki w danym widoku (z opisem kolejności).
  const debutSortOptions: KvMobileSortOption<DebutSortKey>[] = debutListView
    ? [
        { key: 'number', label: endText.dateSort, order: KV_ORDER_DATE },
        { key: 'age', label: endText.age, order: KV_ORDER_AGE },
        { key: 'goals', label: endText.goals },
        { key: 'cards', label: endText.cards },
      ]
    : ui.dgroup === 'match'
      ? [
          { key: 'count', label: 'Liczba debiutantów' },
          { key: 'goals', label: 'Gole debiutantów' },
        ]
      : [
          { key: 'year', label: ui.dgroup === 'decade' ? 'Dekada debiutu' : 'Rok debiutu', order: KV_ORDER_DATE },
          { key: 'count', label: 'Liczba debiutantów' },
          { key: 'age', label: 'Wiek debiutanta (średni)', order: KV_ORDER_AGE },
          { key: 'goals', label: 'Gole w debiucie' },
          { key: 'cards', label: 'Kartki w debiucie' },
        ]

  // Widoki „2+”: kolumny według układu; Wg meczów — kolumna stała = liczba z meczu (na telefonie: liczba i rok meczu),
  // Wg piłkarzy — Mecze z 2+, kolejność według przycisku liczby.
  const groups = multiView
    ? (multiMatchList
        ? (speedView ? [...MULTI_MATCH_GROUPS[multiView], multiSpeedGroup(speedNth, ui.mode === 'poland')] : MULTI_MATCH_GROUPS[multiView])
        : MULTI_PLAYER_GROUPS[multiView])
    : fastestView
      ? FASTEST_GROUPS[fastestTarget]
      : pairView
        ? PAIR_GROUPS
        : rankGroupsFor(rankTab, listView, ui.mode, opponentMeasure)
  const fixedKey: StatKey = multiView ? (multiMatchList ? MULTI_COUNT_KEY[multiView] : 'mMatches') : pairView ? 'pGoals' : VIEW_FIXED[listView] ?? TAB_FIXED[rankTab]
  const companionKey: StatKey = multiView ? (multiMatchList ? 'age' : 'm3') : pairView ? 'pShare' : VIEW_COMPANION[listView] ?? TAB_COMPANION[rankTab]
  const defaultSortKey: StatKey = multiView
    ? (multiMatchList ? MULTI_COUNT_KEY[multiView] : MULTI_BUCKET_SORT[multiBucket])
    : pairView ? 'pGoals' : VIEW_DEFAULT_SORT[listView] ?? TAB_DEFAULT_SORT[rankTab]
  const sortKey: StatKey = ui.sort && groups.some((g) => g.columns.some((c) => c.key === ui.sort && c.sortable !== false))
    ? ui.sort
    : defaultSortKey
  // Kierunek: Wiek na start od najmłodszego (▲), jak Wiek u Trenerów; pozostałe — z adresu (domyślnie malejąco).
  // Rozpiętość (Rywale) i Najmłodszy / najstarszy — własne kolumny liczb, bez rekordu wieku.
  const ageTab = activeTab === 'age' && listView !== 'span' && listView !== 'ageExtremes'
  // Najszybciej — na start od najmniejszej liczby meczów.
  const sortDir: SortDir = ui.sort ? ui.dir : ageTab || fastestView ? 'asc' : ui.dir
  // Wiek: rekord zawodnika w widoku — pierwszy i ostatni taki mecz (w zakresie filtrów) i wiek w nich (dni; brak
  // daty urodzenia = null, na końcu). Zawodnicy bez takiego meczu — poza listą.
  const ageInfo = useMemo(() => {
    const result = new Map<string, { first: PlayerRow; last: PlayerRow; ageFirst: number | null; ageLast: number | null }>()
    if (!ageTab) return result
    for (const entry of entries) {
      let first: PlayerRow | null = null
      let last: PlayerRow | null = null
      for (const row of entry.filteredRows) {
        if (!ageEvent(listView, row)) continue
        if (!first || row.match.date < first.match.date) first = row
        if (!last || row.match.date > last.match.date) last = row
      }
      if (!first || !last) continue
      const birth = entry.player.birth_date ? dayOf(entry.player.birth_date) : null
      result.set(entry.player.id, {
        first,
        last,
        ageFirst: birth === null ? null : dayOf(first.match.date) - birth,
        ageLast: birth === null ? null : dayOf(last.match.date) - birth,
      })
    }
    return result
  }, [entries, ageTab, listView])
  // Telefon: kolumna zmienna — statystyka z „Według”; przy sortowaniu po kolumnie stałej ostatnio wybrana (`show`).
  const mobileVariable: StatKey = sortKey !== fixedKey
    ? sortKey
    : groups.flatMap((group) => group.columns).find((column) => column.key === ui.show && column.key !== fixedKey)?.key ?? companionKey

  const ranking = useMemo(() => {
    if (activeTab === 'debuts') return []
    const list = entries.filter(({ stats, player, dual }) =>
      (activeTab === 'age'
        // Najmłodszy / najstarszy: zawodnicy, którzy choć raz byli najmłodszym albo najstarszym w meczu.
        ? listView === 'span' ? stats.appearances > 0 : listView === 'ageExtremes' ? stats.youngest + stats.oldest > 0 : ageInfo.has(player.id)
        : activeTab === 'cards'
        ? listView === 'noyellow' ? stats.appearances > 0 && stats.yellow === 0 : stats.yellow + stats.red > 0
        : activeTab === 'goals'
          // Gole: tylko zawodnicy z co najmniej jednym występem; „Samobójcze” — z co najmniej jednym samobójem.
          // Rywale: tylko zawodnicy z golem albo asystą przeciw Polsce (ponad 4 tys. rywali, większość bez gola).
          // Widoki „2+”: zawodnicy z co najmniej jednym meczem z przycisku liczby.
          ? multiView
            ? stats[MULTI_BUCKET_SORT[multiBucket]] > 0
            : listView === 'owngoals'
            ? stats.ownGoals > 0
            // Najszybciej: zawodnicy z co najmniej N golami w zakresie filtrów.
            : listView === 'fastest'
            ? stats.fgMatches !== null
            // Z ławki: zawodnicy z co najmniej jednym wejściem z ławki.
            : listView === 'subgoals'
            ? stats.subIn > 0
            : ui.mode === 'rivals'
              ? stats.goals + stats.assists > 0
              : stats.appearances > 0 && (listView !== 'nogoal' || stats.goals === 0)
          : activeTab === 'penalties'
            ? (listView === 'shootout' ? stats.soTaken : listView === 'extratime' ? stats.etMatches : stats.penTaken) > 0
            : activeTab === 'keepers'
              ? (listView === 'gkpen' ? stats.gkPenFaced : listView === 'gkshootout' ? stats.gkSoFaced : stats.appearances) > 0
              : activeTab === 'apps'
                // Występy: „Wszyscy” — z co najmniej jednym występem; widoki — zawodnicy, których dotyczą.
                ? listView === 'starting'
                  ? stats.starts > 0
                  : listView === 'subs'
                    ? stats.subIn + stats.bench > 0
                    : listView === 'captaincy'
                      ? stats.captain > 0
                      : listView === 'zero'
                        ? stats.rows > 0 && stats.appearances === 0
                        // Powroty: zawodnicy z co najmniej jedną przerwą od roku.
                        : listView === 'comebacks'
                          ? stats.cbGap !== null
                          : stats.appearances > 0
                : activeTab === 'general' && (listView === 'balance' || listView === 'opponents')
                  ? stats.appearances > 0
                  // Też trener: byli trenerami po tej samej stronie i zagrali w zakresie filtrów.
                  : activeTab === 'general' && listView === 'alsoCoach'
                    ? dual !== null && stats.appearances > 0
                    // Urodzeni w Polsce: w Polsce w dniu urodzenia albo w mieście dziś w Polsce.
                    : activeTab === 'general' && listView === 'bornPoland'
                      ? stats.rows > 0 && isBornInPoland(player)
                      : stats.rows > 0)
      && (minApps !== 'gt0' || stats.appearances > 0)
      && (minApps !== 'gt1' || stats.appearances > 1)
      && (minApps !== 'gt5' || stats.appearances > 5)
    )
    const factor = sortDir === 'asc' ? 1 : -1
    // Wiek: ▲ — wiek przy pierwszym takim meczu, ▼ — przy ostatnim (rekord z ageInfo).
    const valueOf = (entry: PlayerEntry): number | null => {
      if (sortKey !== 'age') return entry.stats[sortKey]
      const info = ageInfo.get(entry.player.id)
      return info ? (sortDir === 'asc' ? info.ageFirst : info.ageLast) : null
    }
    // Brak wartości (wiek bez daty urodzenia, skuteczność bez karnych) — zawsze na końcu. „Nigdy” (nieskończoność —
    // Pusz./min bez puszczonego gola itp.) — dalej niż każda liczba; między sobą po minutach (przy „najrzadziej”
    // więcej minut wyżej: 90 minut bez gola znaczy więcej niż 2).
    const compare = (a: PlayerEntry, b: PlayerEntry) => {
      const va = valueOf(a)
      const vb = valueOf(b)
      if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1
      if (va === vb) return va === NEVER ? factor * (a.stats.minutes - b.stats.minutes) : 0
      return factor * (va - vb)
    }
    // Widoki „2+” przy równej liczbie: więcej meczów z 2+, potem z 3+, potem z 4+.
    const multiTie = (a: PlayerEntry, b: PlayerEntry) =>
      multiView ? b.stats.mMatches - a.stats.mMatches || b.stats.m3 - a.stats.m3 || b.stats.m4 - a.stats.m4 : 0
    // Z ławki przy równej liczbie: mniej wejść wyżej (widoczna kolumna; bez minut — „Gol/min z ławki” usunięty jako mylący).
    const subTie = (a: PlayerEntry, b: PlayerEntry) => (listView === 'subgoals' ? a.stats.subIn - b.stats.subIn : 0)
    // Najmłodszy / najstarszy przy równej wartości — druga kolumna tej samej grupy (EXTREME_TIE).
    const extremeKey = listView === 'ageExtremes' ? EXTREME_TIE[sortKey] : undefined
    const extremeTie = (a: PlayerEntry, b: PlayerEntry) => (extremeKey ? factor * ((a.stats[extremeKey] ?? 0) - (b.stats[extremeKey] ?? 0)) : 0)
    // Najszybciej przy równej wartości: szybciej według drugiej miary (mecze ↔ minuty; brak minut — niżej), potem
    // wcześniejszy mecz z N-tym golem.
    const fastestTie = (a: PlayerEntry, b: PlayerEntry) => {
      if (!fastestView) return 0
      const byMatches = (a.stats.fgMatches ?? 0) - (b.stats.fgMatches ?? 0)
      const ma = a.stats.fgMinutes
      const mb = b.stats.fgMinutes
      const byMinutes = ma === null || mb === null ? (ma === mb ? 0 : ma === null ? 1 : -1) : ma - mb
      return (sortKey === 'fgMinutes' ? byMatches || byMinutes : byMinutes || byMatches) || (a.stats.fgMatch ?? 0) - (b.stats.fgMatch ?? 0)
    }
    // Przeciwnicy przy równej wartości: więcej przeciwników z miarą, potem więcej przeciwników.
    const opponentsTie = (a: PlayerEntry, b: PlayerEntry) => (listView === 'opponents' ? b.stats.oppHit - a.stats.oppHit || b.stats.oppCount - a.stats.oppCount : 0)
    return list.sort((a, b) =>
      compare(a, b)
      || opponentsTie(a, b)
      || multiTie(a, b)
      || subTie(a, b)
      || extremeTie(a, b)
      || fastestTie(a, b)
      || b.stats.appearances - a.stats.appearances
      || getPersonDisplayName(a.player).localeCompare(getPersonDisplayName(b.player), 'pl')
    )
  }, [entries, activeTab, sortKey, sortDir, listView, ui.mode, minApps, ageInfo, multiView, multiBucket, fastestView])

  // Duety: z meczów w zakresie filtrów (tylko mecze ze statystykami). Osoba z przebiegu meczu → zawodnik z listy Polski
  // (nazwisko, odnośnik, †, aktywny); brak (nie powinno się zdarzyć) — nazwisko z przebiegu, bez odnośnika.
  const playerById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players])
  const allDuets = useMemo<Duet<PublicMatch>[]>(
    () => (duetsView && !pairView && summaries ? buildDuets(catalog, summaries, (match) => allowed[match.idx] === 1 && match.isStatsMatch) : []),
    [duetsView, pairView, summaries, catalog, allowed],
  )
  // Razem: czas gry zawodników Polski w każdym meczu (bez filtrów — zakres wybiera `buildPairs`).
  const pitchByMatch = useMemo(() => {
    const result = new Map<number, PitchPlayer[]>()
    if (!pairView) return result
    for (const { player, modeRows } of modePlayers) {
      for (const row of modeRows) {
        const spell = pitchSpell(row)
        if (!spell) continue
        const list = result.get(row.match.idx) ?? []
        list.push({ id: player.id, spell })
        result.set(row.match.idx, list)
      }
    }
    return result
  }, [pairView, modePlayers])
  const allPairs = useMemo<Pair<PublicMatch>[]>(
    () => (pairView && summaries ? buildPairs(catalog, summaries, pitchByMatch, (match) => allowed[match.idx] === 1 && match.isStatsMatch) : []),
    [pairView, summaries, catalog, pitchByMatch, allowed],
  )
  // Wyszukiwarka — strzelec albo asystent; „Tylko aktywni” — obaj aktywni (duet, który może jeszcze coś dodać).
  // Kolejność: kolumna, przy równej wartości — druga liczba duetu (gole ↔ mecze), % goli strzelca, nazwiska.
  const duetRanking = useMemo(() => {
    if (!duetsView) return []
    const q = normalizeText(ui.q.trim())
    const found = (person: SummaryPerson) => normalizeText(getPersonDisplayName(person)).includes(q) || normalizeText(person.nickname ?? '').includes(q)
    const active = (id: string) => playerById.get(id)?.is_active === true
    const list = allDuets.filter((duet) =>
      duet.goals.length > DUET_MIN_GOALS[duetMin]
      && (!q || found(duet.scorer) || found(duet.assist))
      && (ui.status !== 'active' || (active(duet.scorer.id) && active(duet.assist.id)))
    )
    const factor = sortDir === 'asc' ? 1 : -1
    const value = (duet: Duet<PublicMatch>) => duetValue(duet, sortKey)
    return list.sort((a, b) =>
      factor * (value(a) - value(b))
      || (sortKey === 'dGoals' ? b.matches - a.matches : b.goals.length - a.goals.length)
      || b.goalShare - a.goalShare
      || comparePeopleByName(a.scorer, b.scorer)
      || comparePeopleByName(a.assist, b.assist)
    )
  }, [duetsView, allDuets, duetMin, ui.q, ui.status, playerById, sortKey, sortDir])
  // Razem: jak duety; przy równej wartości — druga liczba pary (gole ↔ % goli Polski), potem nazwiska.
  const pairRanking = useMemo(() => {
    if (!pairView) return []
    const q = normalizeText(ui.q.trim())
    const found = (person: SummaryPerson) => normalizeText(getPersonDisplayName(person)).includes(q) || normalizeText(person.nickname ?? '').includes(q)
    const active = (id: string) => playerById.get(id)?.is_active === true
    const list = allPairs.filter((pair) =>
      pair.goals.length > DUET_MIN_GOALS[duetMin]
      && (!q || found(pair.first) || found(pair.second))
      && (ui.status !== 'active' || (active(pair.first.id) && active(pair.second.id)))
    )
    const factor = sortDir === 'asc' ? 1 : -1
    return list.sort((a, b) =>
      factor * (pairValue(a, sortKey) - pairValue(b, sortKey))
      || (sortKey === 'pGoals' ? b.share - a.share : b.goals.length - a.goals.length)
      || comparePeopleByName(a.first, b.first)
      || comparePeopleByName(a.second, b.second)
    )
  }, [pairView, allPairs, duetMin, ui.q, ui.status, playerById, sortKey, sortDir])

  // Widoki „2+”: mecze zawodników z listy z przycisku liczby (Wg meczów — wiersze listy; liczby ramki w obu układach).
  const multiItems = useMemo<MultiItem[]>(() => {
    if (!multiView) return []
    const measure = multiMeasureOf(multiView, multiSub)
    const items: MultiItem[] = []
    for (const entry of ranking) {
      const birth = entry.player.birth_date ? dayOf(entry.player.birth_date) : null
      for (const row of entry.filteredRows) {
        const value = measure(row)
        if (!inMultiBucket(value, row, multiBucket)) continue
        const summary = speedView ? summaries?.get(row.match.idx) : undefined
        const speed = summary ? goalSpeed(playerGoalClocks(summary, entry.player.id), speedNth, row.isStarting, row.subOn) : null
        items.push({ entry, row, value, ageDays: birth === null ? null : dayOf(row.match.date) - birth, speed })
      }
    }
    return items
  }, [ranking, multiView, multiBucket, multiSub, speedView, speedNth, summaries])
  // Wg meczów: według sortowanej kolumny (wiek bez daty urodzenia — na końcu), przy równych — większa liczba z meczu,
  // potem od najnowszego meczu.
  const sortedMultiItems = useMemo<MultiItem[]>(() => {
    if (!multiMatchList) return []
    const factor = sortDir === 'asc' ? 1 : -1
    const valueOf = (item: MultiItem): number | null =>
      sortKey === 'age'
        ? item.ageDays
        : sortKey === 'mSpan'
          ? item.speed?.span ?? null
          : sortKey === 'mEntry'
            ? item.speed?.fromEntry ?? null
            : sortKey === 'goals' ? item.row.goals : sortKey === 'assists' ? item.row.assists : item.row.goals + item.row.assists
    return [...multiItems].sort((a, b) => {
      const va = valueOf(a)
      const vb = valueOf(b)
      if (va === null || vb === null) {
        if (va !== vb) return va === null ? 1 : -1
      } else if (va !== vb) return factor * (va - vb)
      return b.value - a.value
        || b.row.match.date.localeCompare(a.row.match.date)
        || POLISH_COLLATOR.compare(getPersonDisplayName(a.entry.player), getPersonDisplayName(b.entry.player))
    })
  }, [multiItems, multiMatchList, sortKey, sortDir])

  // Trzy liczby ramki statystyk — dla listy w aktywnej zakładce (pierwsza = liczba pozycji na liście).
  const listSummary = useMemo(() => {
    let goals = 0
    let yellow = 0
    let red = 0
    let bench = 0
    let benchOnly = 0
    let appearances = 0
    let assists = 0
    let scorers = 0
    // Bramkarz = choć raz zapisany na pozycji bramkarza (także na ławce); z pola = inna znana pozycja.
    let keepers = 0
    let outfield = 0
    const matchesByIdx = new Map<number, PublicMatch>()
    for (const entry of ranking) {
      if (entry.filteredRows.some((row) => row.position === 'GK')) keepers += 1
      else if (entry.filteredRows.some((row) => row.position !== null)) outfield += 1
      appearances += entry.stats.appearances
      assists += entry.stats.assists
      goals += entry.stats.goals
      if (entry.stats.goals > 0) scorers += 1
      bench += entry.stats.bench
      yellow += entry.stats.yellow
      red += entry.stats.red
      if (entry.stats.appearances === 0) benchOnly += 1
      for (const row of entry.filteredRows) matchesByIdx.set(row.match.idx, row.match)
    }
    return { players: ranking.length, benchOnly, matchCount: matchesByIdx.size, appearances, assists, goals, scorers, yellow, red, bench, keepers, outfield }
  }, [ranking])
  // Z ławki: gole z 1. składu i z ławki (ramka i wykres) — wszyscy zawodnicy w zakresie filtrów, wyszukiwania i progu,
  // nie tylko lista widoku (w procencie liczą się też gole tych, którzy nigdy nie wchodzili z ławki). Dekady jak
  // w Debiutach (1981–1990). Nieznany skład — poza obiema grupami.
  const goalSplit = useMemo(() => {
    if (!subGoalsView) return null
    let starters = 0
    let subs = 0
    const byDecade = new Map<number, { starters: number; subs: number }>()
    for (const { stats, filteredRows } of entries) {
      if (stats.appearances === 0 || (minApps === 'gt1' && stats.appearances <= 1) || (minApps === 'gt5' && stats.appearances <= 5)) continue
      for (const row of filteredRows) {
        if (!row.played || row.goals === 0 || row.isStarting === null) continue
        const start = Math.floor((row.match.year - 1) / 10) * 10 + 1
        const decade = byDecade.get(start) ?? { starters: 0, subs: 0 }
        if (row.isStarting) {
          starters += row.goals
          decade.starters += row.goals
        } else {
          subs += row.goals
          decade.subs += row.goals
        }
        byDecade.set(start, decade)
      }
    }
    const decades: SubGoalsDecade[] = [...byDecade].map(([start, decade]) => ({ start, ...decade })).sort((a, b) => a.start - b.start)
    return { starters, subs, decades }
  }, [subGoalsView, entries, minApps])

  // Mecze, w których zawodnicy trybu (po filtrach i wyszukiwaniu) mają wiersze — niezależnie od listy zakładki
  // i progu „>1” / „>5” (lista Rywali w Golach to tylko strzelcy — inaczej wypadałyby mecze bez straconego gola).
  const entryMatches = useMemo(() => {
    const matchesByIdx = new Map<number, PublicMatch>()
    for (const entry of entries) for (const row of entry.filteredRows) matchesByIdx.set(row.match.idx, row.match)
    return [...matchesByIdx.values()]
  }, [entries])
  // Bilans meczów w zakresie filtrów — tak samo jak ramka karty Mecze: rozegrane mecze statystyczne bez walkowerów,
  // gole z wyniku (z samobójami, z dogrywką, bez serii rzutów karnych). Liczy też mecze bez składu w danych
  // (Kuwejt – Polska 1991: brak składu Kuwejtu), więc Polska i Rywale mają tyle samo meczów.
  const scopeStats = useMemo(() => polandGlobalStats(catalog.filter((match) => allowed[match.idx] === 1)), [catalog, allowed])
  // Gole drużyny na mecz (Polski; u Rywali — przeciw Polsce) z wyniku meczów, w których zawodnicy trybu mają wiersze.
  const teamGoalsSummary = useMemo(() => {
    let goals = 0
    let matches = 0
    for (const match of entryMatches) {
      const own = match.polandSide === 1 ? match.homeGoals : match.polandSide === 2 ? match.awayGoals : null
      const other = match.polandSide === 1 ? match.awayGoals : match.polandSide === 2 ? match.homeGoals : null
      const value = ui.mode === 'rivals' ? other : own
      if (value === null) continue
      goals += value
      matches += 1
    }
    return { goals, matches }
  }, [entryMatches, ui.mode])
  // Lista niezawężona (cała drużyna w zakresie filtrów: bez wyszukiwania, statusu, progu, przełączników i widoku):
  // Mecze i Gole w ramce to liczby drużyny — zgodne z bilansem karty Mecze. Zawężona: liczby zawodników z listy.
  const teamScope = (activeTab === 'general' || activeTab === 'apps' || activeTab === 'goals')
    && (listView === 'all' || listView === 'balance') && !ui.q.trim() && ui.status === 'all' && (minApps === 'all' || minApps === 'gt0') && goalKeepers === 'all'
  const teamGoals = ui.mode === 'rivals' ? scopeStats.goalsConceded : scopeStats.goalsScored
  const goalsAverage = teamScope
    ? (scopeStats.totalMatches > 0 ? { goals: teamGoals, matches: scopeStats.totalMatches } : null)
    : (teamGoalsSummary.matches > 0 ? teamGoalsSummary : null)
  const teamSideName = ui.mode === 'rivals' ? 'rywala' : 'Polski'
  // Wiek w ramce (wersja A, 2026-12-03): rekordy — najmłodszy (▲, przy pierwszym takim meczu) i najstarszy (▼, przy
  // ostatnim) z listy; nazwisko, data i rywal w dymku.
  const ageRecord = (kind: 'young' | 'old') => {
    let best: { entry: PlayerEntry; row: PlayerRow; days: number } | null = null
    for (const entry of ranking) {
      const info = ageInfo.get(entry.player.id)
      const days = kind === 'young' ? info?.ageFirst : info?.ageLast
      if (!info || days === null || days === undefined) continue
      if (!best || (kind === 'young' ? days < best.days : days > best.days)) best = { entry, row: kind === 'young' ? info.first : info.last, days }
    }
    if (!best) return { value: '–', title: '' }
    const age = ageAt(best.entry.player.birth_date, best.row.match.date)
    const rival = teamNameOfSide(best.row.match, best.row.side === 1 ? 2 : 1)
    return {
      value: age ? formatAge(age) : '–',
      title: `${getPersonDisplayName(best.entry.player)} — ${formatDate(best.row.match.date)}${rival ? `, mecz z: ${rival}` : ''}`,
    }
  }
  const youngest = ageTab ? ageRecord('young') : { value: '–', title: '' }
  const oldest = ageTab ? ageRecord('old') : { value: '–', title: '' }
  const recordWord = AGE_RECORD_WORDS[listView] ?? 'zawodnik'
  // Rozpiętość w ramce: najdłuższa (nazwisko w dymku) i średnia (zawodnicy z co najmniej dwoma meczami).
  const spanRecord = (() => {
    if (listView !== 'span') return { longest: '–', title: '', average: '–' }
    let best: PlayerEntry | null = null
    let total = 0
    let count = 0
    for (const entry of ranking) {
      const span = entry.stats.span
      if (span === null) continue
      total += span
      count += 1
      if (!best || span > (best.stats.span ?? -1)) best = entry
    }
    return {
      longest: best ? formatStat(best.stats, 'span') : '–',
      title: best ? `${getPersonDisplayName(best.player)} — ${formatStat(best.stats, 'period')}` : '',
      average: count > 0 ? `${(total / count / 365.2425).toFixed(1).replace('.', ',')} l.` : '–',
    }
  })()
  // Powroty w ramce: liczba wszystkich powrotów (zawodnik może wracać kilka razy — w dymku ilu wracało więcej niż raz
  // i kto najczęściej) oraz najdłuższa przerwa (nazwisko i lata w dymku). Do 2026-12-10 zamiast liczby powrotów była
  // „Średnia” najdłuższych przerw — mało czytelna.
  const comebackRecord = (() => {
    if (!comebacksView) return { longest: '–', title: '', count: 0, repeaters: 0, mostTimes: 0, mostNames: [] as string[] }
    let best: PlayerEntry | null = null
    let count = 0
    let repeaters = 0
    let mostTimes = 0
    let mostNames: string[] = []
    for (const entry of ranking) {
      const times = entry.comebacks.length
      count += times
      if (times > 1) repeaters += 1
      if (times > mostTimes) {
        mostTimes = times
        mostNames = []
      }
      if (times === mostTimes) mostNames.push(getPersonDisplayName(entry.player))
      if (!best || (entry.stats.cbGap ?? 0) > (best.stats.cbGap ?? 0)) best = entry
    }
    return {
      longest: best ? formatComeback(best.comebacks[0], 'cbGap') : '–',
      title: best ? `${getPersonDisplayName(best.player)} — ${formatComeback(best.comebacks[0], 'cbYears')}` : '',
      count,
      repeaters,
      mostTimes,
      mostNames,
    }
  })()
  // Dymek liczby powrotów: kilka powrotów i rekordziści (najwyżej czterech z nazwiska).
  const comebackCountTitle = (() => {
    const { count, repeaters, mostTimes, mostNames } = comebackRecord
    const base = `Powroty do gry w kadrze po co najmniej roku przerwy — ${formatNumber(count)} ${pluralPl(count, 'powrót', 'powroty', 'powrotów')} u ${formatNumber(listSummary.players)} ${pluralPl(listSummary.players, 'zawodnika', 'zawodników', 'zawodników')}`
    if (repeaters === 0) return base
    const names = mostNames.length > 4 ? `${mostNames.slice(0, 4).join(', ')} i ${formatNumber(mostNames.length - 4)} innych` : mostNames.join(', ')
    return `${base}. Więcej niż raz wracało: ${formatNumber(repeaters)} · najwięcej razy (${mostTimes}): ${names}`
  })()
  // Najmłodszy / najstarszy w ramce: najwięcej takich meczów na liście; rekordziści w dymku (najwyżej czterech
  // z nazwiska).
  const extremeRecord = (key: 'youngest' | 'oldest') => {
    if (!extremesView) return { value: '–', title: '' }
    let best = 0
    let names: string[] = []
    for (const entry of ranking) {
      const value = entry.stats[key]
      if (value === 0 || value < best) continue
      if (value > best) {
        best = value
        names = []
      }
      const apps = entry.stats.appearances
      names.push(`${getPersonDisplayName(entry.player)} (${formatNumber(value)} z ${formatNumber(apps)} ${pluralPl(apps, 'meczu', 'meczów', 'meczów')})`)
    }
    if (best === 0) return { value: '–', title: '' }
    const list = names.length > 4 ? `${names.slice(0, 4).join(', ')} i ${formatNumber(names.length - 4)} innych` : names.join(', ')
    return { value: formatNumber(best), title: list }
  }
  const youngestRecord = extremeRecord('youngest')
  const oldestRecord = extremeRecord('oldest')
  // Bilans w ramce: drużyna (Polska; u Rywali — rywale przeciw Polsce) — mecze w zakresie filtrów, przy liście
  // zawężonej — mecze zagrane przez zawodników z listy.
  const teamBalance = (() => {
    if (listView !== 'balance') return { wins: 0, draws: 0, losses: 0, decided: 0 }
    const poland = teamScope
      ? scopeStats
      : polandResultStats([...new Map(ranking.flatMap((entry) => entry.filteredRows.filter((row) => row.played).map((row) => [row.match.idx, row.match] as const))).values()])
    const wins = ui.mode === 'rivals' ? poland.losses : poland.wins
    const losses = ui.mode === 'rivals' ? poland.wins : poland.losses
    return { wins, draws: poland.draws, losses, decided: wins + poland.draws + losses }
  })()
  const missingLineups = Math.max(0, scopeStats.totalMatches - entryMatches.length)
  const matchesStat = teamScope
    ? {
        value: formatNumber(scopeStats.totalMatches),
        label: 'Mecze',
        title: `Rozegrane mecze w zakresie filtrów — bez walkowerów, jak na karcie Mecze${missingLineups > 0 ? ` (w ${formatNumber(missingLineups)} ${pluralPl(missingLineups, 'meczu', 'meczach', 'meczach')} brak składu ${teamSideName} w danych)` : ''}`,
        filters: 'applied' as const,
      }
    : { value: formatNumber(listSummary.matchCount), label: 'Mecze', title: 'Mecze reprezentacji z udziałem zawodników z listy', filters: 'applied' as const }
  const goalsStat = teamScope
    ? {
        value: formatNumber(teamGoals),
        label: 'Gole',
        title: `${ui.mode === 'rivals' ? 'Gole rywali przeciw Polsce' : 'Gole Polski'} z wyniku meczów — z samobójczymi ${ui.mode === 'rivals' ? 'Polaków' : 'rywali'}, z dogrywką, bez serii rzutów karnych (zawodnicy z listy: ${formatNumber(listSummary.goals)})`,
        filters: 'applied' as const,
      }
    : {
        value: formatNumber(listSummary.goals),
        label: 'Gole',
        title: ui.mode === 'rivals'
          ? 'Gole przeciw Polsce zawodników z listy (także z karnych; bez samobójczych i serii rzutów karnych)'
          : 'Gole zawodników z listy (także z karnych; bez samobójczych i serii rzutów karnych)',
        filters: 'applied' as const,
      }
  // Mapa „Skąd pochodzą”: zawodnicy z listy zakładki z dorobkiem po filtrach, według miejsca urodzenia.
  // Kartki (Ukarani): wszyscy zawodnicy, którzy zagrali (te same filtry, mecze od 1970 r., progi) — lista tabeli ma tylko
  // ukaranych, a „na mecz” trzeba liczyć także z czystych (inaczej wynik zawyżony).
  const mapPlayedBase = activeTab === 'cards' && listView === 'all'
  const birthMap = useMemo(() => {
    if (presentation !== 'map' || !birthplaces) return null
    const source = mapPlayedBase
      ? entries.filter(({ stats }) => stats.appearances > 0 && (minApps !== 'gt1' || stats.appearances > 1) && (minApps !== 'gt5' || stats.appearances > 5))
      : ranking
    return buildBirthMap(
      source.map((entry) => ({ player: entry.player, appearances: entry.stats.appearances, goals: entry.stats.goals, stats: entry.stats })),
      birthplaces,
      VOIVODESHIP_KEYS,
    )
  }, [presentation, birthplaces, ranking, entries, mapPlayedBase, minApps])
  // Wykres Występów: ta sama lista i kolejność co tabela (filtry, progi, wyszukiwarka, sortowanie) — mecze zawodnika
  // w zakresie filtrów, rosnąco.
  const careerPlayers = useMemo<CareerPlayer[]>(
    () => (presentation === 'chart' && activeTab === 'apps' && listView === 'span'
      ? ranking.flatMap((entry) => {
          const { firstDay, lastDay } = entry.stats
          if (firstDay === null || lastDay === null) return []
          return [{
            id: entry.player.id,
            name: getPersonDisplayName(entry.player),
            short: ambiguousShortNames.has(shortDisplayName(entry.player)) ? getPersonDisplayName(entry.player) : shortDisplayName(entry.player),
            first: dateOfDay(firstDay),
            last: dateOfDay(lastDay),
            apps: entry.stats.appearances,
            teamShare: entry.stats.teamShare,
          }]
        })
      : []),
    [presentation, activeTab, listView, ranking, ambiguousShortNames],
  )
  // Przeciwnicy — ramka: przeciwnicy wszystkich zawodników z listy (każdy raz) i średnio na zawodnika.
  const opponentsSummary = useMemo(() => {
    if (!opponentsView) return null
    const ids = new Set<string>()
    let sum = 0
    for (const entry of ranking) {
      for (const line of entry.opponents?.lines ?? []) ids.add(line.id)
      sum += entry.stats.oppCount
    }
    return { opponents: ids.size, perPlayer: ranking.length > 0 ? sum / ranking.length : null }
  }, [opponentsView, ranking])
  // Wykres Przeciwników: 20 zawodników z listy z największą liczbą przeciwników (przy równej — więcej z miarą belki),
  // cały słupek — przeciwnicy, pełna część — z miarą.
  const opponentChartRows = useMemo<OpponentChartRow[]>(() => {
    if (presentation !== 'chart' || !opponentsView) return []
    const label = OPPONENT_BAR.find((option) => option.key === opponentMeasure)?.label ?? ''
    return [...ranking]
      .sort((a, b) =>
        b.stats.oppCount - a.stats.oppCount
        || b.stats.oppHit - a.stats.oppHit
        || b.stats.appearances - a.stats.appearances
        || getPersonDisplayName(a.player).localeCompare(getPersonDisplayName(b.player), 'pl'))
      .slice(0, OPPONENTS_CHART_SIZE)
      .map((entry) => {
        const { oppCount, oppHit, oppValue, appearances } = entry.stats
        return {
          id: entry.player.id,
          name: getPersonDisplayName(entry.player),
          short: ambiguousShortNames.has(shortDisplayName(entry.player)) ? getPersonDisplayName(entry.player) : shortDisplayName(entry.player),
          total: oppCount,
          part: oppHit,
          lines: [
            `Grał z ${opponentsText(oppCount)} w ${formatNumber(appearances)} ${pluralPl(appearances, 'meczu', 'meczach', 'meczach')}`,
            `${label}: ${formatNumber(oppHit)} (${oppCount > 0 ? Math.round((oppHit / oppCount) * 100) : 0}%)`,
            `${OPPONENT_WORDS[opponentMeasure].total}: ${formatNumber(oppValue)}`,
          ],
        }
      })
  }, [presentation, opponentsView, ranking, opponentMeasure, ambiguousShortNames])
  // Wykres Występów → Wszyscy: ta sama lista co tabela — liczba meczów każdego zawodnika.
  const bracketPlayers = useMemo<BracketPlayer[]>(
    () => (presentation === 'chart' && activeTab === 'apps' && listView === 'all'
      ? ranking.map((entry) => ({ id: entry.player.id, name: getPersonDisplayName(entry.player), apps: entry.stats.appearances }))
      : []),
    [presentation, activeTab, listView, ranking],
  )
  // Wiek → Wszyscy, wykres „Gole na mecz”: ta sama lista co tabela — występy w polu zawodników ze znaną datą urodzenia
  // (mecze w bramce pominięte: bramkarz goli nie strzela, a gra do starszego wieku — zaniżałby prawą część wykresu;
  // występy bez pozycji w danych — liczone). Słupki — pełne lata w dniu meczu; Linia — okno najbliższych wiekiem
  // występów: przy długiej liście 1/12 listy (ok. 7,8 tys. występów — okno ze 100, a nawet z 300 dawało poszarpaną linię:
  // gole na mecz wahają się od występu do występu bardziej niż punkty), przy krótszej jak w Meczach (movingWindowSize).
  const ageGoalsChart = useMemo(() => {
    if (presentation !== 'chart' || !ageChartView) return null
    type AgeBin = { apps: number; goals: number; scorers: Map<string, { player: PublicPlayer; goals: number }> }
    const bins = new Map<number, AgeBin>()
    const points: XYPoint[] = []
    let goals = 0
    for (const entry of ranking) {
      const birth = entry.player.birth_date
      if (!birth) continue
      for (const row of entry.filteredRows) {
        if (!row.played || row.position === 'GK') continue
        const age = ageAt(birth, row.match.date)
        if (!age) continue
        const key = Math.min(AGE_GOALS_LAST, Math.max(AGE_GOALS_FIRST - 1, age.years))
        const bin = bins.get(key) ?? { apps: 0, goals: 0, scorers: new Map() }
        bin.apps += 1
        bin.goals += row.goals
        if (row.goals > 0) {
          const scorer = bin.scorers.get(entry.player.id) ?? { player: entry.player, goals: 0 }
          scorer.goals += row.goals
          bin.scorers.set(entry.player.id, scorer)
        }
        bins.set(key, bin)
        points.push({ x: (dayOf(row.match.date) - dayOf(birth)) / DAYS_PER_YEAR, y: row.goals })
        goals += row.goals
      }
    }
    const nameOf = (player: PublicPlayer) => {
      const short = shortDisplayName(player)
      return ambiguousShortNames.has(short) ? getPersonDisplayName(player) : short
    }
    const leadersLine = (bin: AgeBin): string | null => {
      const top = Math.max(0, ...[...bin.scorers.values()].map((scorer) => scorer.goals))
      if (top === 0) return null
      const leaders = [...bin.scorers.values()].filter((scorer) => scorer.goals === top).map((scorer) => nameOf(scorer.player)).sort(POLISH_COLLATOR.compare)
      if (leaders.length === 1) return `Najwięcej goli w tym wieku: ${leaders[0]} (${top})`
      if (leaders.length <= 3) return `Najwięcej goli w tym wieku: ${leaders.join(', ')} (po ${top})`
      return `Najwięcej goli w tym wieku: ${leaders.length} zawodników, po ${top}`
    }
    const slots: CardsChartSlot[] = []
    for (let key = AGE_GOALS_FIRST - 1; key <= AGE_GOALS_LAST; key += 1) {
      const bin = bins.get(key)
      const leaders = bin ? leadersLine(bin) : null
      slots.push({
        id: String(key),
        label: key < AGE_GOALS_FIRST ? `<${AGE_GOALS_FIRST}` : key >= AGE_GOALS_LAST ? `${AGE_GOALS_LAST}+` : String(key),
        heading: key < AGE_GOALS_FIRST
          ? `Poniżej ${AGE_GOALS_FIRST} lat`
          : key >= AGE_GOALS_LAST ? `${AGE_GOALS_LAST} lat i więcej` : `${key} ${pluralPl(key, 'rok', 'lata', 'lat')}`,
        a: bin ? bin.goals / bin.apps : null,
        b: null,
        lines: bin
          ? [
              `${perMatchText(bin.goals / bin.apps)} gola na mecz`,
              `${formatNumber(bin.apps)} ${pluralPl(bin.apps, 'występ', 'występy', 'występów')}, ${formatNumber(bin.goals)} ${pluralPl(bin.goals, 'gol', 'gole', 'goli')}`,
              ...(leaders ? [leaders] : []),
            ]
          : ['Brak występów w tym wieku'],
      })
    }
    const size = points.length >= 1200 ? Math.round(points.length / 12) : movingWindowSize(points.length)
    const windows: MovingWindow[] = points.length ? movingAverageByX(points, size) : []
    // Oś y wspólna dla słupków i linii (przy zmianie formy nie skacze): od zera do najwyższego słupka z miejscem na liczbę
    // nad nim albo do górnej krawędzi pasma linii; krok 0,05 przy niskich liczbach.
    const top = Math.max(0.1, ...slots.map((slot) => (slot.a ?? 0) * 1.12), ...windows.map((window) => window.mean + window.margin))
    const step = top <= 0.3 ? 0.05 : 0.1
    const axis = { max: Math.round(Math.ceil(top / step - 1e-9) * step * 100) / 100, step }
    return { slots, apps: points.length, goals, average: points.length ? goals / points.length : null, size, windows, axis }
  }, [presentation, ageChartView, ranking, ambiguousShortNames])
  const ageGoalsOf = ageGoalsChart && ageGoalsChart.size >= 100 && ageGoalsChart.size < 200 ? 'ze' : 'z'
  // Kliknięcie zawodnika na wykresie → tabela z rozwiniętym jego wierszem, przewiniętym na środek. Wstecz — wykres.
  function selectCareerPlayer(id: string) {
    const index = ranking.findIndex((entry) => entry.player.id === id)
    update({ as: 'table' }, true)
    if (index >= KV_PAGE_SIZE) setVisibleCount(Math.ceil((index + 1) / KV_PAGE_SIZE) * KV_PAGE_SIZE)
    setExpandedPlayerId(id)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-player-row="${id}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }
  // Mapa — „Na mapie”: osobna lista mapy (TAB_MAP_SHOW). Wybór jawny (`mshow`), inaczej sortowanie tabeli,
  // jeśli jest na liście mapy, inaczej mapa na start (TAB_MAP_DEFAULT).
  const mapColumns = groups.flatMap((group) => group.columns)
  const mapList = TAB_MAP_SHOW[rankTab] ?? []
  const mapShowKey: MapShow = ui.mshow && mapList.includes(ui.mshow)
    ? ui.mshow
    : ui.sort && sortKey === ui.sort && mapList.includes(ui.sort)
      ? ui.sort
      : TAB_MAP_DEFAULT[rankTab] ?? 'players'
  const mapPlayersLabel = rankTab === 'keepers' ? 'Bramkarze' : 'Zawodnicy'
  const mapLabelOf = (key: MapShow) => (key === 'players' ? mapPlayersLabel : MAP_LABELS[key] ?? mapColumns.find((column) => column.key === key)?.label ?? key)
  const mapMetric: BirthMapMetric = mapShowKey === 'players'
    ? playersMapMetric(mapPlayersLabel)
    : isMapOnlyKey(mapShowKey)
      ? mapOnlyMetric(mapShowKey, mapLabelOf(mapShowKey))
      : statMapMetric(mapShowKey, mapLabelOf(mapShowKey))
  const mapShowOptions = mapList.map((key) => {
    const column = mapColumns.find((item) => item.key === key)
    const title = key === 'players'
      ? 'Liczba zawodników z listy urodzonych w województwie / kraju'
      : isMapOnlyKey(key)
        ? MAP_ONLY_TITLES[key]
        : `${column?.title ?? mapLabelOf(key)}${MAP_RATIOS[key] ? ' — w województwie liczone łącznie dla wszystkich jego zawodników' : ' — suma zawodników z województwa'}`
    return { key, label: mapLabelOf(key), title }
  })
  function selectMapShow(key: MapShow) {
    // Kolumna tabeli — także sortowanie tabeli (po powrocie do tabeli lista ułożona według niej); „Zawodnicy” i pozycje
    // tylko na mapie sortowania nie ruszają.
    if (key !== 'players' && !isMapOnlyKey(key) && mapColumns.some((column) => column.key === key)) {
      update({ mshow: key, sort: key, dir: FIRST_DIR[key] ?? 'desc', show: null })
    } else update({ mshow: key })
  }
  // Suma statystyki zawodników z listy (liczby karty w Karnych, Bramkarzach, Samobójczych).
  const sumOf = (key: StatKey) => ranking.reduce((sum, entry) => sum + (entry.stats[key] ?? 0), 0)
  // Dogrywki w ramce: różne mecze z dogrywką, w których grali zawodnicy z listy (każdy mecz raz).
  const extraTimeMatches = listView === 'extratime'
    ? new Set(ranking.flatMap((entry) => entry.filteredRows.filter((row) => row.etMinutes > 0).map((row) => row.match.idx))).size
    : 0

  // Najszybciej w ramce: zawodnicy z co najmniej N golami, najmniej meczów i najmniej minut do N-tego gola (w dymku —
  // kto; przy równych — wszyscy).
  const fastestStats = ((): [KvStatsItem, KvStatsItem, KvStatsItem] | null => {
    if (!fastestView) return null
    const best = (value: (fastest: FastestGoal) => number | null, unit: [string, string, string]) => {
      let min: number | null = null
      for (const entry of ranking) {
        const v = entry.fastest ? value(entry.fastest) : null
        if (v !== null && (min === null || v < min)) min = v
      }
      if (min === null) return { value: '–', title: '' }
      const names = ranking
        .filter((entry) => entry.fastest && value(entry.fastest) === min)
        .map((entry) => {
          const row = entry.fastest?.row
          return row ? `${getPersonDisplayName(entry.player)} (${formatDate(row.match.date)}, mecz z: ${opponentName(row)})` : getPersonDisplayName(entry.player)
        })
      return { value: formatNumber(min), title: `${formatNumber(min)} ${pluralPl(min, unit[0], unit[1], unit[2])} — ${names.join('; ')}` }
    }
    const byMatches = best((fastest) => fastest.matches, ['mecz', 'mecze', 'meczów'])
    const byMinutes = best((fastest) => fastest.minutes, ['minuta', 'minuty', 'minut'])
    return [
      { value: formatNumber(ranking.length), label: 'Zawodnicy', title: `Zawodnicy, którzy strzelili co najmniej ${fastestTarget} goli (z uwzględnieniem filtrów)`, filters: 'applied' },
      { value: byMatches.value, label: 'Najmniej meczów', title: `Najszybciej do ${fastestTarget}. gola wg meczów: ${byMatches.title || '–'}`, filters: 'applied' },
      { value: byMinutes.value, label: 'Najmniej minut', title: `Najszybciej do ${fastestTarget}. gola wg minut gry: ${byMinutes.title || '–'}`, filters: 'applied' },
    ]
  })()

  // Duety w ramce: liczba duetów na liście, gole z asystą (suma goli duetów) i najwięcej goli jednego duetu (w dymku kto).
  const duetStats = ((): [KvStatsItem, KvStatsItem, KvStatsItem] | null => {
    if (!duetsView) return null
    if (pairView) {
      let goals = 0
      let best = 0
      for (const pair of pairRanking) {
        goals += pair.goals.length
        best = Math.max(best, pair.goals.length)
      }
      const leaders = best > 0 ? pairRanking.filter((pair) => pair.goals.length === best).map((pair) => `${getPersonDisplayName(pair.first)} i ${getPersonDisplayName(pair.second)}`) : []
      return [
        { value: formatNumber(pairRanking.length), label: 'Pary', title: 'Pary z co najmniej jednym golem jednego po podaniu drugiego (z uwzględnieniem filtrów)', filters: 'applied' },
        { value: formatNumber(goals), label: 'Gole par', title: 'Gole par z listy — gole Polski z wpisanym asystentem (bez karnych i samobójczych)', filters: 'applied' },
        {
          value: best > 0 ? formatNumber(best) : '–',
          label: 'Najwięcej goli',
          title: best > 0 ? `Najwięcej goli jednej pary: ${formatNumber(best)} — ${leaders.join('; ')}` : 'Najwięcej goli jednej pary',
          filters: 'applied',
        },
      ]
    }
    let goals = 0
    let best = 0
    for (const duet of duetRanking) {
      goals += duet.goals.length
      best = Math.max(best, duet.goals.length)
    }
    const leaders = best > 0 ? duetRanking.filter((duet) => duet.goals.length === best).map((duet) => `${getPersonDisplayName(duet.scorer)} po podaniu: ${getPersonDisplayName(duet.assist)}`) : []
    return [
      { value: formatNumber(duetRanking.length), label: 'Duety', title: 'Pary strzelec i asystent z co najmniej jednym golem (z uwzględnieniem filtrów)', filters: 'applied' },
      { value: formatNumber(goals), label: 'Gole z asystą', title: 'Gole duetów z listy — gole Polski z wpisanym asystentem (bez karnych i samobójczych)', filters: 'applied' },
      {
        value: best > 0 ? formatNumber(best) : '–',
        label: 'Najwięcej goli',
        title: best > 0 ? `Najwięcej goli jednego duetu: ${formatNumber(best)} — ${leaders.join('; ')}` : 'Najwięcej goli jednego duetu',
        filters: 'applied',
      },
    ]
  })()

  // Widoki „2+” w ramce: Wg meczów — Występy (wiersze), Zawodnicy, suma liczby; Wg piłkarzy — Zawodnicy pierwsi.
  const multiStats = ((): [KvStatsItem, KvStatsItem, KvStatsItem] | null => {
    if (!multiView) return null
    const scope = multiScopeText(multiView, multiBucket, multiSub)
    const words = MULTI_WORDS[multiView]
    let total = 0
    const players = new Set<string>()
    for (const item of multiItems) {
      total += item.value
      players.add(item.entry.player.id)
    }
    const rowsStat = { value: formatNumber(multiItems.length), label: 'Występy', title: `Mecze zawodników ${scope} — każdy mecz zawodnika osobno (dwóch zawodników w jednym meczu = dwa występy)`, filters: 'applied' as const }
    const playersStat = { value: formatNumber(players.size), label: 'Zawodnicy', title: `Zawodnicy z co najmniej jednym meczem ${scope}`, filters: 'applied' as const }
    const totalStat = { value: formatNumber(total), label: words.label, title: `${words.label} w tych meczach (razem)`, filters: 'applied' as const }
    return multiMatchList ? [rowsStat, playersStat, totalStat] : [playersStat, rowsStat, totalStat]
  })()
  // Przyciski liczby (drugi pasek widoków „2+”): jeden naraz; ponowne kliknięcie — wszystkie z co najmniej 2.
  // Wg piłkarzy — kolejność według kolumny przycisku (sortowanie od nowa).
  function selectMultiBucket(bucket: Exclude<MultiBucket, 'all'>) {
    update({ mcount: multiBucket === bucket ? 'all' : bucket, ...(multiGrouping === 'player' ? { sort: null, dir: 'desc' as const, show: null } : {}) })
  }
  // „Z ławki” (Polska, 2026-12-09) — niezależny od przycisku liczby (łączy się z nim); Wg piłkarzy — kolejność od nowa.
  const multiToggles = multiView
    ? [
        ...MULTI_BUCKETS.filter((bucket) => bucket !== 'classic' || multiView === 'goals2').map((bucket) => ({
          key: bucket,
          label: multiBucketLabel(bucket),
          title: bucket === 'classic'
            ? `Tylko mecze z klasycznym hat-trickiem. ${CLASSIC_TITLE}.`
            : `Tylko mecze ${multiScopeText(multiView, bucket)}${multiView === 'goals2' && bucket === 'three' ? ' (hat-tricki i więcej)' : ''}`,
          active: multiBucket === bucket,
          onToggle: () => selectMultiBucket(bucket),
        })),
        ...(ui.mode === 'poland'
          ? [{
              key: 'sub',
              label: 'Z ławki',
              title: `Tylko mecze, w których zawodnik wszedł z ławki (${MULTI_WORDS[multiView].label.toLowerCase()} liczone tylko z tych meczów). Łączy się z przyciskami liczby.`,
              active: multiSub,
              onToggle: () => update({ msub: !multiSub, ...(multiGrouping === 'player' ? { sort: null, dir: 'desc' as const, show: null } : {}) }),
            }]
          : []),
      ]
    : []

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0) + (statusApplies ? 1 : 0)

  function clearFilters() {
    update({ ...EMPTY_MATCH_FILTERS, q: '', status: 'all' })
  }

  function changeSort(key: StatKey) {
    const dir: SortDir = key === sortKey ? (sortDir === 'desc' ? 'asc' : 'desc') : FIRST_DIR[key] ?? 'desc'
    // Sortowanie po kolumnie stałej (Mecze, Karne…): kolumna zmienna zostaje przy tym, co pokazywała.
    const show = key === fixedKey && mobileVariable !== companionKey ? mobileVariable : null
    // Widoki „2+”, Wg piłkarzy: przycisk liczby = zawężenie + kolejność wg jego kolumny — sortowanie po innej kolumnie
    // zdejmuje przycisk (lista wraca do wszystkich z 2+). Wg meczów przycisk zostaje (np. 3+ i kolejność wg wieku).
    const dropBucket = multiView && !multiMatchList && multiBucket !== 'all' && key !== MULTI_BUCKET_SORT[multiBucket]
    update({ sort: key, dir, show, mshow: null, ...(dropBucket ? { mcount: 'all' as const } : {}) })
  }

  const TAB_GENERAL: KvTab<Tab> = { key: 'general', label: 'Ogólne', icon: (cls) => <PitchIcon className={cls} /> }
  const TAB_GOALS: KvTab<Tab> = { key: 'goals', label: 'Gole', icon: (cls) => <GoalIcon className={cls} />, keepIconColors: true }
  const TAB_PENALTIES: KvTab<Tab> = { key: 'penalties', label: 'Karne i ET', icon: (cls) => <PenaltyGoalIcon className={cls} />, keepIconColors: true }
  const TAB_CARDS: KvTab<Tab> = { key: 'cards', label: 'Kartki', icon: (cls) => <YellowCardIcon className={cls} />, keepIconColors: true }
  const TAB_KEEPERS: KvTab<Tab> = { key: 'keepers', label: 'Bramkarze', icon: (cls) => <SavedPenaltyIcon className={cls} />, keepIconColors: true }
  const TAB_AGE: KvTab<Tab> = { key: 'age', label: 'Wiek', icon: (cls) => <ClockIcon className={cls} /> }
  const tabs: KvTab<Tab>[] = ui.mode === 'poland'
    ? [
        TAB_GENERAL,
        { key: 'apps', label: 'Występy', icon: (cls) => <StartingElevenIcon className={cls} />, keepIconColors: true },
        TAB_GOALS,
        TAB_AGE,
        TAB_CARDS,
        // Debiuty i pożegnania (2026-12-21; do tego dnia „Debiuty”): nazwa w dwóch linijkach mniejszą czcionką.
        { key: 'debuts', label: 'Debiuty i pożegnania', lines: ['Debiuty i', 'pożegnania'], icon: (cls) => <ShirtIcon className={cls} /> },
        TAB_KEEPERS,
        TAB_PENALTIES,
      ]
    : [TAB_GENERAL, TAB_GOALS, TAB_AGE, TAB_CARDS, TAB_KEEPERS, TAB_PENALTIES]

  // Przyciski paska „Pokaż” według zakładki.
  const viewOptions: Array<{ key: ListView; label: string; title?: string }> = activeTab === 'age'
    ? [
        { key: 'all', label: 'Wszyscy', title: 'Wiek w meczu: ▲ najmłodsi — w pierwszym meczu (debiut w zakresie filtrów), ▼ najstarsi — w ostatnim' },
        { key: 'ageScorers', label: 'Strzelcy', title: 'Wiek przy golu: ▲ najmłodsi — przy pierwszym golu, ▼ najstarsi — przy ostatnim' },
        { key: 'ageKeepers', label: 'Bramkarze', title: 'Wiek w meczu w bramce: ▲ najmłodsi, ▼ najstarsi' },
        ...(ui.mode === 'poland'
          ? [
              { key: 'ageFull' as const, label: '90 minut', title: 'Wiek w meczu, w którym grał co najmniej 90 minut (w dogrywce wystarczy 90)' },
              { key: 'ageCaptains' as const, label: 'Kapitanowie', title: 'Wiek w meczu z opaską kapitana' },
              { key: 'ageRed' as const, label: 'Czerwone kartki', title: 'Wiek w meczu z czerwoną kartką' },
              { key: 'ageExtremes' as const, label: 'Najmłodszy / najstarszy', title: 'Ile razy zawodnik był najmłodszym i najstarszym zawodnikiem Polski na boisku w meczu (wśród wszystkich, którzy zagrali — także po wejściu z ławki) i jaka to część jego meczów' },
            ]
          : [{ key: 'span' as const, label: 'Rozpiętość', title: 'Okres i rozpiętość gry przeciw Polsce — od pierwszego do ostatniego meczu' }]),
      ]
    : activeTab === 'penalties'
    ? [
        { key: 'all', label: 'W meczu', title: 'Karne w czasie meczu (także w dogrywce)' },
        { key: 'shootout', label: 'Seria karnych', title: 'Seria rzutów karnych po meczu' },
        { key: 'extratime', label: 'Dogrywki', title: 'Mecze z dogrywką (także złoty gol): ile razy grał w dogrywce, wynik po dogrywce, minuty i gole w dogrywce' },
      ]
    : activeTab === 'keepers'
      ? [
          { key: 'all', label: 'Ogólne', title: 'Mecze, minuty, czyste konta i puszczone gole — tylko występy w bramce' },
          { key: 'gkpen', label: 'Karne w meczu', title: 'Karne przeciwnika w czasie gry bramkarza' },
          { key: 'gkshootout', label: 'Seria karnych', title: 'Karne przeciwnika w seriach rzutów karnych' },
        ]
      : [
          // Kartki: lista ma tylko zawodników z kartką — „Ukarani”, nie „Wszyscy” (decyzja użytkownika 2026-12-08).
          activeTab === 'cards'
            ? { key: 'all', label: 'Ukarani', title: `Zawodnicy z co najmniej jedną kartką — żółtą albo czerwoną (z uwzględnieniem filtrów). ${CARDS_SINCE_NOTE}` }
            : { key: 'all', label: 'Wszyscy' },
          ...(activeTab === 'general'
            ? [
                { key: 'balance' as const, label: 'Bilans', title: 'Wynik drużyny w meczach, w których zawodnik zagrał (Z / R / P, Pkt/mecz, % zwycięstw) i bramki, gdy był na boisku (+ / − / +/−)' },
                ...(ui.mode === 'poland'
                  ? [{
                      key: 'opponents' as const,
                      label: LIST_VIEW_LABELS.opponents,
                      title: 'Z iloma przeciwnikami (reprezentacjami) zawodnik zagrał i jaka ich część to przeciwnicy, którym strzelił gola, przeciw którym miał gola lub asystę, z którymi wygrał — w belce „Przeciwnicy”',
                    }]
                  : []),
                {
                  key: 'alsoCoach' as const,
                  label: 'Też trener',
                  title: ui.mode === 'rivals'
                    ? 'Zawodnicy rywali, którzy prowadzili też rywala Polski jako trenerzy: mecze, gole i punkty na mecz jako piłkarz, mecze i punkty jako trener i łącznie'
                    : 'Reprezentanci Polski, którzy byli też trenerami reprezentacji: mecze, gole i punkty na mecz jako piłkarz, mecze i punkty jako trener i łącznie',
                },
                ...(ui.mode === 'rivals'
                  ? [{
                      key: 'bornPoland' as const,
                      label: LIST_VIEW_LABELS.bornPoland,
                      title: 'Zawodnicy rywali urodzeni w Polsce — w Polsce w dniu urodzenia albo w mieście, które dziś leży w Polsce: miejsce urodzenia, mecze, gole i kartki przeciw Polsce',
                    }]
                  : []),
              ]
            : []),
          ...(activeTab === 'apps' && ui.mode === 'poland'
            ? [
                { key: 'starting' as const, label: '1. skład', title: 'Zawodnicy, którzy zaczynali mecze w pierwszym składzie: ile razy, jaka część meczów, zmiany i pełne mecze' },
                { key: 'subs' as const, label: 'Ławka', title: 'Zawodnicy, którzy wchodzili z ławki albo siedzieli na ławce: wejścia, jaka część meczów, ławka' },
                { key: 'captaincy' as const, label: 'Kapitan', title: 'Zawodnicy, którzy grali z opaską kapitana: mecze, gole, jaka część meczów' },
                { key: 'zero' as const, label: 'Bez występu', title: 'Tylko zawodnicy bez występu, którzy byli w kadrze meczowej (na ławce) — z uwzględnieniem filtrów; kolejność wg ławki' },
                { key: 'span' as const, label: 'Rozpiętość', title: 'Okres i rozpiętość gry w kadrze — od pierwszego do ostatniego meczu (z uwzględnieniem filtrów); kolejność wg rozpiętości' },
                { key: 'comebacks' as const, label: 'Powroty', title: 'Zawodnicy, którzy wrócili do gry w kadrze po co najmniej roku przerwy (między dwoma kolejnymi występami, z uwzględnieniem filtrów); kolejność wg najdłuższej przerwy' },
              ]
            : []),
          ...(activeTab === 'cards' && ui.mode === 'poland'
            ? [{ key: 'noyellow' as const, label: 'Bez żółtej', title: `Tylko zawodnicy bez żółtej kartki — z co najmniej jednym występem (z uwzględnieniem filtrów); kolejność wg występów. ${CARDS_SINCE_NOTE}` }]
            : []),
          ...(activeTab === 'goals' && ui.mode === 'poland'
            ? [
                { key: 'nogoal' as const, label: 'Bez gola', title: 'Tylko zawodnicy bez gola — z co najmniej jednym występem (z uwzględnieniem filtrów); kolejność wg występów' },
                { key: 'subgoals' as const, label: 'Z ławki', title: 'Gole po wejściu z ławki: zawodnicy z co najmniej jednym wejściem — wejścia, gole z ławki, co ile minut, część wszystkich goli; na wykresie gole z 1. składu i z ławki według dekad' },
                { key: 'fastest' as const, label: LIST_VIEW_LABELS.fastest, title: 'Kto najszybciej strzelił 10, 20, 30 albo 50 goli w kadrze — w ilu meczach i po ilu minutach gry (z uwzględnieniem filtrów); liczbę goli wybiera pasek pod spodem' },
                { key: 'duets' as const, label: LIST_VIEW_LABELS.duets, title: 'Strzelec i asystent: ile goli strzelec zdobył po podaniu tego asystenta, w ilu meczach, jaka to część goli strzelca (bez karnych) i asyst asystenta (z uwzględnieniem filtrów)' },
              ]
            : []),
          ...(activeTab === 'goals'
            ? [
                { key: 'owngoals' as const, label: 'Samobójcze', title: ui.mode === 'poland' ? 'Tylko zawodnicy z golem samobójczym (dla rywali)' : 'Tylko rywale z golem samobójczym (dla Polski)' },
                { key: 'goals2' as const, label: MULTI_VIEW_LABEL, title: 'Mecze, w których zawodnik miał co najmniej 2 gole, 2 asysty albo 2 punkty (gol + asysta) — co liczyć, wybiera pasek pod spodem; lista meczów albo ranking piłkarzy; dublety, hat-tricki, klasyczne hat-tricki' },
              ]
            : []),
        ]
  // Przełączniki paska „Pokaż”: próg występów (wszędzie, gdzie liczą się występy) + przełączniki zakładki.
  const thresholdToggles = thresholdTab && (activeTab === 'general' || activeTab === 'apps' || activeTab === 'goals' || activeTab === 'cards' || activeTab === 'keepers' || extremesView)
    ? [
        ...(gt0Tab
          ? [{
              key: 'gt0',
              label: '>0',
              title: 'Tylko zawodnicy z co najmniej jednym występem — bez tych, którzy byli tylko na ławce (z uwzględnieniem filtrów). Łączy się z każdym wyborem w „Pokaż” i z mapą.',
              active: minApps === 'gt0',
              onToggle: () => update({ minApps: minApps === 'gt0' ? 'all' : 'gt0' }),
            }]
          : []),
        {
          key: 'gt1',
          label: '>1',
          title: 'Tylko zawodnicy z więcej niż jednym występem (z uwzględnieniem filtrów). Łączy się z każdym wyborem w „Pokaż”.',
          active: minApps === 'gt1',
          onToggle: () => update({ minApps: minApps === 'gt1' ? 'all' : 'gt1' }),
        },
        ...(ui.mode === 'poland'
          ? [{
              key: 'gt5',
              label: '>5',
              title: 'Tylko zawodnicy z więcej niż pięcioma występami (z uwzględnieniem filtrów). Łączy się z każdym wyborem w „Pokaż”.',
              active: minApps === 'gt5',
              onToggle: () => update({ minApps: minApps === 'gt5' ? 'all' : 'gt5' }),
            }]
          : []),
      ]
    : []

  const title = ui.mode === 'poland' ? 'Reprezentanci Polski' : 'Rywale'

  // -------------------------------------------------------------------------
  // Render: belka (Debiuty)
  // -------------------------------------------------------------------------

  // `position` — Pożegnania: pozycja na liście zamiast numeru debiutanta.
  function renderDebutRow(entry: DebutEntry, position?: number) {
    const coach = entry.debut.match.polandCoach
    const isOpen = expandedDebutId === entry.player.id
    const toggle = () => setExpandedDebutId(isOpen ? null : entry.player.id)
    return (
      <Fragment key={entry.player.id}>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        onClick={toggle}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            toggle()
          }
        }}
        className={`kv-row ${DEBUT_GRID} cursor-pointer py-2 pl-2 pr-3 text-[15px] ${debutRowGrid} max-md:pr-2 ${ui.mark && entry.player.is_active ? 'kv-marked' : ''}`}
        {...kvDecadeAttr(decadesOn, playerDecades.get(entry.player.id))}
      >
        {/* Telefon: data | nazwisko | kolumna zmienna („Według”). */}
        {lastMatchView ? (
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip-info="Pozycja na liście">{position !== undefined ? position + 1 : ''}</span>
        ) : (
          <span className="text-right text-[14px] font-bold tabular-nums text-[var(--kv-text-muted)] max-md:hidden" data-tooltip-info="Numer debiutanta w historii reprezentacji — kolejność wejścia na boisko: cały 1. skład ma ten sam numer, z ławki — według minuty zmiany (ta sama minuta — ten sam numer)">{entry.number}.</span>
        )}
        <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(entry.debut.match.date)}</span>
        <span className="flex min-w-0 items-center gap-1.5 leading-tight">
          <SmartPrefetchLink
            href={`${basePath}/${entry.player.id}`}
            onClick={(event) => event.stopPropagation()}
            className="kv-name min-w-0 truncate hover:text-[var(--kv-green-bright)]"
          >
            {/* Telefon: inicjał imienia i nazwisko. */}
            <span className="font-bold md:hidden">{mobileName(entry.player)}</span>
            <span className="font-bold max-md:hidden">{getPersonDisplayName(entry.player)}</span>
            {entry.player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
          </SmartPrefetchLink>
          {coach ? <span className="min-w-0 truncate text-[13px] text-[var(--kv-text-muted)] max-md:hidden" data-tooltip-info={endText.coach}>({coach})</span> : null}
          <AlsoCoachBadge player={entry.player} mode={ui.mode} />
          <KvExpandChevron open={isOpen} />
        </span>
        <span className={`whitespace-nowrap text-center text-[13px] tabular-nums text-[var(--kv-text-muted)] ${mobileOnlyIf('age')}`}>{entry.age !== null ? formatAge(entry.age) : '–'}</span>
        <span className={`flex items-center justify-center gap-0.5 ${mobileOnlyIf('goals')}`} data-tooltip={entry.debutGoals > 0 ? `${endText.goals}: ${entry.debutGoals}` : undefined}>
          {entry.debutGoals === 0 ? <span className="text-[var(--kv-text-subtle)] md:hidden">–</span> : null}
          {entry.debutGoals > 0 ? (
            <>
              <GoalIcon className="h-4 w-4" />
              <span className="text-[13px] font-bold tabular-nums">{entry.debutGoals}</span>
            </>
          ) : null}
        </span>
        <span className={`flex items-center justify-center gap-1.5 text-[13px] font-bold tabular-nums ${mobileOnlyIf('cards')}`}>
          {entry.debutYellow + entry.debutRed === 0 ? <span className="font-normal text-[var(--kv-text-subtle)] md:hidden">–</span> : null}
          <Counted count={entry.debutYellow} icon={<YellowCardIcon className="h-4 w-4" />} title={`Żółte kartki ${lastMatchView ? 'w ostatnim meczu' : 'w debiucie'}: ${entry.debutYellow}`} />
          <Counted count={entry.debutRed} icon={<RedCardIcon className="h-4 w-4" />} title={`Czerwone kartki ${lastMatchView ? 'w ostatnim meczu' : 'w debiucie'}: ${entry.debutRed}`} />
        </span>
        <span className="flex justify-center max-md:hidden"><ScoreWithFlags row={entry.debut} /></span>
        <span className="flex items-center justify-end gap-3 text-[14px] font-semibold tabular-nums max-md:hidden" data-tooltip-info="Dorobek w reprezentacji: mecze / gole">
          <span className="inline-flex items-center gap-1"><PitchIcon className="h-4 w-4 text-[var(--kv-icon)]" />{entry.career.appearances}</span>
          <span className="inline-flex items-center gap-1"><GoalIcon className="h-4 w-4" />{entry.career.goals}</span>
        </span>
      </div>
      {isOpen ? (
        // Mecz debiutu albo ostatni mecz (z tym, co zawodnik w nim zrobił) + dorobek w reprezentacji.
        <KvExpansion
          items={[entry.debut]}
          itemKey={(row) => row.match.id}
          renderItem={(row) => <KvMatchLine match={row.match} score={<ScoreWithFlags row={row} compact />} cell={matchCell(row, 'debuts', 'all')} />}
          summary={
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] text-[var(--kv-text-muted)] md:px-4">
              <span>{endText.match}{coach ? ` · trener: ${coach}` : ''}</span>
              <span>
                Dorobek w kadrze:{' '}
                <span className="font-bold tabular-nums text-[var(--kv-text)]">{formatNumber(entry.career.appearances)}</span> {pluralPl(entry.career.appearances, 'mecz', 'mecze', 'meczów')} ·{' '}
                <span className="font-bold tabular-nums text-[var(--kv-text)]">{formatNumber(entry.career.goals)}</span> {pluralPl(entry.career.goals, 'gol', 'gole', 'goli')}
              </span>
            </div>
          }
          footer={<KvExpansionLink href={`${basePath}/${entry.player.id}`}>Strona zawodnika</KvExpansionLink>}
        />
      ) : null}
      </Fragment>
    )
  }

  function renderDebutHeader(list: DebutEntry[]) {
    let goals = 0
    let yellow = 0
    let red = 0
    let ageSum = 0
    let ageCount = 0
    for (const entry of list) {
      goals += entry.debutGoals
      yellow += entry.debutYellow
      red += entry.debutRed
      if (entry.ageDays !== null) {
        ageSum += entry.ageDays
        ageCount += 1
      }
    }
    const avgDays = ageCount > 0 ? Math.round(ageSum / ageCount) : null
    const avgLabel = avgDays !== null ? `${Math.floor(avgDays / 365.2425)} l. ${Math.round(avgDays % 365.2425)} dni` : '–'

    const header = (key: DebutSortKey, label: string, title: string, className = '', shortLabel?: string) => {
      const isActive = debutSortKey === key
      return (
        <button
          type="button"
          {...infoTooltip(title, 'applied', activeFilterCount)}
          aria-label={`${label}: ${title}`}
          aria-pressed={isActive}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            changeDebutSort(key)
          }}
          className={`rounded-md py-0.5 pl-1 pr-3.5 text-center font-bold transition-colors hover:bg-[var(--kv-row-bg-hover)] ${isActive ? 'text-[var(--kv-green-bright)]' : 'text-[var(--kv-text-muted)]'} ${/(^|\s)justify-self-/.test(className) ? '' : 'justify-self-center'} ${className}`}
        >
          {/* Rozmiar na spanie: globalne `button { font: inherit }` nadpisuje klasy tekstu na <button>.
              Przycisk ma szerokość napisu, a strzałka stoi tuż za ostatnim słowem (bez zmiany wysokości belki). */}
          <span className="relative inline-block text-[13px] leading-tight">
            {shortLabel ? (
              <>
                <span className="md:hidden">{shortLabel}</span>
                <span className="max-md:hidden">{label}</span>
              </>
            ) : label}
            {isActive ? (
              <span aria-hidden className="pointer-events-none absolute bottom-[0.2em] left-full ml-1 text-[9px] leading-none">
                {debutSortDir === 'asc' ? '▲' : '▼'}
              </span>
            ) : (
              // Telefon: znak „można sortować” przy nieaktywnych nagłówkach.
              <span aria-hidden className="pointer-events-none absolute bottom-[0.15em] left-full ml-1 inline-flex md:hidden">
                <KvSortHintIcon />
              </span>
            )}
          </span>
        </button>
      )
    }

    // Liczba pozycji nad kolumną nazw (KvHeadCount) — napis 13 px jako inline-block w zwykłej linii tekstu, jak w przyciskach
    // `header` obok: linia ma wysokość czcionki belki, więc sam napis 13 px stałby ok. 1 px wyżej niż „Data debiutu”.
    const debutHeadCount = (count: number, words: readonly [string, string, string]) => (
      <span className="min-w-0">
        <KvHeadCount count={count} words={words} className="inline-block whitespace-nowrap text-[13px] leading-tight" />
      </span>
    )

    if (ui.dgroup === 'match') {
      return (
        <div className={`${MATCH_GRID} w-full ${DEBUT_MATCH_GRID_M}`}>
          <span />
          {debutHeadCount(debutGroups.length, ['mecz', 'mecze', 'meczów'])}
          {header('count', 'Liczba debiutantów', `Liczba debiutantów w meczu — razem ${formatNumber(list.length)} ${debutantsWord(list.length)}`, '', 'Liczba')}
          <span className="max-md:hidden" />
          <span className="max-md:hidden" />
          {header('goals', 'Gole debiutantów', `Gole debiutantów w meczu — razem ${formatNumber(goals)} ${pluralPl(goals, 'gol', 'gole', 'goli')}`, '', 'Gole')}
        </div>
      )
    }

    return (
      <div className={`${DEBUT_GRID} w-full ${debutListView ? debutRowGrid : debutGroupGrid}`}>
        {lastMatchView ? (
          <>
            {header('number', endText.date, `Data ostatniego meczu w kadrze — ${formatNumber(list.length)} ${pluralPl(list.length, ...PLAYER_WORDS)}, którzy zakończyli karierę piłkarską — ich ostatni mecz w kadrze jest już ostateczny`, 'col-span-2 max-md:col-span-1 max-md:justify-self-start')}
            {debutHeadCount(list.length, PLAYER_WORDS)}
          </>
        ) : ui.dgroup === 'none' ? (
          <>
            {header('number', 'Data debiutu', `Data debiutu (kolejność debiutantów) — ${formatNumber(list.length)} ${debutantsWord(list.length)}`, 'col-span-2 max-md:col-span-1 max-md:justify-self-start')}
            {debutHeadCount(list.length, DEBUTANT_WORDS)}
          </>
        ) : (
          <>
            {header('year', ui.dgroup === 'decade' ? 'Dekada' : 'Rok', ui.dgroup === 'decade' ? 'Dekada debiutu' : 'Rok debiutu', 'col-span-2 max-md:col-span-1 max-md:justify-self-start')}
            {header('count', 'Liczba debiutantów', `Liczba debiutantów — razem ${formatNumber(list.length)} ${debutantsWord(list.length)}`, 'justify-self-start max-md:justify-self-center', 'Liczba')}
          </>
        )}
        {header('age', 'Wiek', `${endText.age} — średnio ${avgLabel}`, mobileOnlyIf('age'))}
        {header('goals', endText.goalsHead, `${endText.goalsMatch} — razem ${formatNumber(goals)} ${pluralPl(goals, 'gol', 'gole', 'goli')}`, mobileOnlyIf('goals'), 'Gole')}
        {header('cards', endText.cardsHead, `${endText.cardsMatch} — razem ${formatNumber(yellow)} ${pluralPl(yellow, 'żółta', 'żółte', 'żółtych')} / ${formatNumber(red)} ${pluralPl(red, 'czerwona', 'czerwone', 'czerwonych')}`, mobileOnlyIf('cards'), 'Kartki')}
        {/* Kolumny Mecz i Dorobek — bez nagłówka (tylko komputer). */}
        <span className="max-md:hidden" />
        <span className="max-md:hidden" />
      </div>
    )
  }

  function formatAgeDays(days: number | null): string {
    if (days === null) return '–'
    const years = Math.floor(days / 365.2425)
    return `${years} l. ${Math.round(days - years * 365.2425)} dni`
  }

  // Wiersz grupy (rok / dekada) z sumami w tych samych kolumnach co wiersze zawodników; zwinięty — jak zwykły wiersz,
  // otwarty — tło belki (`kvGroupRowClass`, sekcja 18 dokumentacji „Wiersze grup”).
  function renderDebutGroup(group: DebutGroup) {
    const isOpen = openBars.has(group.key)
    return (
      <details key={group.key} open={isOpen} className="group">
        <summary
          data-bar={group.key}
          onClick={(event) => {
            event.preventDefault()
            toggleBar(group.key)
          }}
          className={`kv-row ${DEBUT_GRID} min-h-[44px] cursor-pointer list-none py-1.5 pl-1.5 pr-3 marker:content-none max-md:pr-2 ${debutGroupGrid} ${kvGroupRowClass(isOpen)}`}
          {...kvDecadeAttr(decadesOn && !isOpen, decadeOfYear(group.start))}
        >
          {/* Telefon: rok | liczba debiutantów | kolumna zmienna („Według”). */}
          <span className="col-span-2 flex items-center gap-1.5 whitespace-nowrap pl-2 text-[17px] font-bold tabular-nums max-md:col-span-1">
            {group.label}
            <KvExpandChevron open={isOpen} />
          </span>
          <span className="text-[14px] text-[var(--kv-text-muted)] max-md:text-center">
            <span className="text-[17px] font-bold tabular-nums text-[var(--kv-text)]">{group.entries.length}</span><span className="max-md:hidden"> {debutantsWord(group.entries.length)}</span>
          </span>
          <span className={`whitespace-nowrap text-center text-[13px] tabular-nums text-[var(--kv-text-muted)] ${mobileOnlyIf('age')}`} data-tooltip-info="Średni wiek debiutanta">
            {formatAgeDays(group.avgAgeDays)}
          </span>
          <span className={`text-center text-[15px] font-bold tabular-nums ${mobileOnlyIf('goals')}`} data-tooltip-info="Gole w debiucie">{group.goals}</span>
          <span className={`text-center text-[15px] font-bold tabular-nums ${mobileOnlyIf('cards')}`} data-tooltip-info="Kartki w debiucie: żółte / czerwone">
            {group.yellow} / {group.red}
          </span>
          <span className="max-md:hidden" />
          <span className="max-md:hidden" />
        </summary>
        {isOpen ? group.entries.map((entry) => renderDebutRow(entry)) : null}
      </details>
    )
  }

  // Wiersz meczu (widok „Wg meczu”, wygląd jak wiersz grupy); po rozwinięciu — debiutanci z tego meczu.
  function renderMatchGroup(group: DebutGroup) {
    const match = group.match
    if (!match) return null
    const isOpen = openBars.has(group.key)
    const coach = match.match.polandCoach
    return (
      <details key={group.key} open={isOpen} className="group">
        <summary
          onClick={(event) => {
            event.preventDefault()
            toggleBar(group.key)
          }}
          className={`kv-row ${MATCH_GRID} min-h-[44px] cursor-pointer list-none py-1.5 pl-1.5 pr-3 marker:content-none ${DEBUT_MATCH_GRID_M} max-md:pr-2 ${kvGroupRowClass(isOpen)}`}
          {...kvDecadeAttr(decadesOn && !isOpen, decadeOfYear(match.match.year))}
        >
          {/* Telefon: data | rywal | liczba debiutantów | gole debiutantów. */}
          <span className="pl-2 max-md:pl-0.5">
            <span className="kv-chip inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.match.date)}</span>
          </span>
          <span className="flex min-w-0 items-center gap-1.5 leading-tight">
            <span className="min-w-0 truncate text-[16px] font-bold max-md:hidden">{group.label}</span>
            {/* Telefon: flaga i skrót FIFA rywala zamiast pełnej nazwy. */}
            <span className="inline-flex min-w-0 items-center gap-1.5 text-[16px] font-bold md:hidden">
              <CountryFlag fifaCode={opponentFifa(match)} countryName={group.label} glossy className="h-[12px] w-[18px] shrink-0" />
              <span className="truncate">{opponentFifa(match) ?? group.label}</span>
            </span>
            {coach ? <span className="min-w-0 truncate text-[13px] text-[var(--kv-text-muted)] max-md:hidden" data-tooltip-info="Trener Polski">({coach})</span> : null}
            <KvExpandChevron open={isOpen} />
          </span>
          <span
            className="text-center text-[14px] text-[var(--kv-text-muted)]"
            data-tooltip={(() => {
              const starters = group.entries.filter((entry) => entry.debut.isStarting === true).length
              const subs = group.entries.filter((entry) => entry.debut.isStarting === false).length
              const unknown = group.entries.length - starters - subs
              return `W pierwszym składzie: ${starters}, z ławki: ${subs}${unknown > 0 ? `, brak danych: ${unknown}` : ''}`
            })()}
          >
            <span className="text-[17px] font-bold tabular-nums text-[var(--kv-text)]">{group.entries.length}</span><span className="max-md:hidden"> {debutantsWord(group.entries.length)}</span>
          </span>
          <span className="truncate text-center text-[12px] font-semibold text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={matchCompetitionTooltip(match.match)}>
            {matchCompetitionLabel(match.match)}
          </span>
          <span className="flex justify-center max-md:hidden"><ScoreWithFlags row={match} /></span>
          <span className="flex items-center justify-center gap-0.5" data-tooltip={`Gole debiutantów: ${group.goals}`}>
            {group.goals > 0 ? (
              <>
                <GoalIcon className="h-4 w-4" />
                <span className="text-[13px] font-bold tabular-nums">{group.goals}</span>
              </>
            ) : null}
          </span>
        </summary>
        {isOpen ? group.entries.map((entry) => renderDebutRow(entry)) : null}
      </details>
    )
  }

  // -------------------------------------------------------------------------
  // Render: ranking (Ogólne / Kartki)
  // -------------------------------------------------------------------------

  const gridTemplate = `2.5rem minmax(12rem,1fr) ${groups.map((g) => `${g.columns.reduce((sum, column) => sum + colWidth(column), 0)}rem`).join(' ')}`
  // Najmniejsza szerokość tabeli (poniżej — przewijanie w bok): pozycja + nazwisko + kolumny + odstępy + marginesy.
  const tableMinRem = Math.ceil(2.5 + 12 + groups.reduce((sum, g) => sum + g.columns.reduce((acc, column) => acc + colWidth(column), 0), 0) + 0.75 * (groups.length + 1) + 1.75)
  // Telefon: pozycja | nazwisko | kolumna stała (Mecze) | kolumna zmienna („Według”).
  const allColumns = groups.flatMap((group) => group.columns)
  // Widok „0”: występy i gole są zerowe — liczy się ławka; „Bez żółtej” / „Bez gola”: kartki / gole są zerowe —
  // liczą się występy.
  // Widoki „2+”, Wg meczów: sortowana liczba (albo wiek) i rok meczu — mecz zawsze widoczny.
  // Powroty: na telefonie sama Przerwa (jedyna kolumna z sortowaniem) — reszta w pierwszej linijce rozwinięcia.
  const mobileKeys: StatKey[] = multiMatchList
    ? [sortKey, 'ageMatch']
    : listView === 'comebacks'
    ? ['cbGap']
    : listView === 'zero'
    ? (sortKey === 'bench' ? ['bench'] : ['bench', sortKey])
    : listView === 'noyellow' || listView === 'nogoal'
      ? (sortKey === fixedKey ? [fixedKey] : [fixedKey, sortKey])
      : [fixedKey, mobileVariable]
  const mobileColumns = mobileKeys.map((key) => allColumns.find((column) => column.key === key) ?? COL_APPEARANCES)
  const mobileHidden = allColumns.filter((column) => !mobileKeys.includes(column.key))
  // Też trener: kolumna stała podpisana „Piłkarz” — zawsze szerokie.
  const mobileColRem = alsoCoachView || mobileKeys.some((key) => MOBILE_WIDE_KEYS.includes(key)) ? MOBILE_WIDE_COL_REM : MOBILE_COL_REM
  // Wiek i widoki „2+” (Wg meczów): na telefonie kolumny różnej szerokości (wiek w latach i dniach, rok meczu).
  // Najszybciej: wiek przy N-tym golu tak samo szeroki.
  const mobileWidths: Partial<Record<StatKey, number>> | null = ageTab || multiMatchList ? { age: 6.25, ageMatch: 3.5, mSpan: 4.75, mEntry: 4.75 } : fastestView ? { fgAge: 6.25 } : null
  const mobileTotalRem = mobileWidths ? mobileColumns.reduce((sum, column) => sum + (mobileWidths[column.key] ?? MOBILE_COL_REM), 0) : mobileColumns.length * mobileColRem
  const gridStyle = kvGridStyle(gridTemplate, `1.75rem minmax(0,1fr) ${mobileTotalRem}rem`)
  // Mecz, którego dotyczy Wiek: ▲ — pierwszy taki mecz w zakresie filtrów, ▼ — ostatni.
  const ageRow = (entry: PlayerEntry): PlayerRow | null => {
    const info = ageInfo.get(entry.player.id)
    return info ? (sortDir === 'asc' ? info.first : info.last) : null
  }
  const cellText = (entry: PlayerEntry, key: StatKey, compact = false): ReactNode => {
    // Urodzeni w Polsce: miejsce urodzenia (do wczytania zbioru miast — „…”); do dwóch linijek, dłuższe — w dymku.
    if (key === 'birthPlace') {
      if (!birthplaces) return '…'
      const label = birthPlaceLabel(entry.player, birthplaces.get(entry.player.id)) ?? '–'
      if (compact) return label
      return <span className="line-clamp-2 px-1 text-[14px] leading-tight" data-tooltip={label.length > 40 ? label : undefined}>{label}</span>
    }
    if (key === 'age') {
      const row = ageRow(entry)
      const age = row ? ageAt(entry.player.birth_date, row.match.date) : null
      return age ? formatAge(age) : '–'
    }
    if (key === 'ageMatch') {
      const row = ageRow(entry)
      if (!row) return '–'
      if (compact) return row.match.date.slice(0, 4)
      return (
        <span className="inline-flex items-center justify-center gap-2 text-[14px]">
          <span className="kv-chip inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(row.match.date)}</span>
          <ScoreWithFlags row={row} compact />
        </span>
      )
    }
    // Najszybciej: mecz z N-tym golem (data, wynik; telefon — rok), wiek w nim; w dymkach — skąd liczby.
    if (key === 'fgMatches' || key === 'fgMinutes' || key === 'fgMatch' || key === 'fgAge') {
      const fastest = entry.fastest
      if (!fastest) return '–'
      const { row } = fastest
      if (key === 'fgMatch') {
        if (compact) return row.match.date.slice(0, 4)
        return (
          <span className="inline-flex items-center justify-center gap-2 text-[14px]">
            <span className="kv-chip inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(row.match.date)}</span>
            <ScoreWithFlags row={row} compact />
          </span>
        )
      }
      if (key === 'fgAge') {
        const age = ageAt(entry.player.birth_date, row.match.date)
        return age ? formatAge(age) : '–'
      }
      if (key === 'fgMatches') {
        return (
          <span data-tooltip={`${fastestTarget}. gol w ${fastest.matches}. występie${fastest.goalInMatch > 1 ? ` (${fastest.goalInMatch}. gol w tym meczu)` : ''}`}>
            {formatNumber(fastest.matches)}
          </span>
        )
      }
      if (fastest.minutes === null || fastest.minuteInMatch === null) return '–'
      return (
        <span data-tooltip={`${formatNumber(fastest.minutes - fastest.minuteInMatch)} min we wcześniejszych meczach + ${fastest.minuteInMatch} min w meczu z golem (do chwili gola)`}>
          {formatNumber(fastest.minutes)}
        </span>
      )
    }
    // Powroty: Lata — daty i rywale obu meczów w dymku; Przerwa — ile przerw od roku (wszystkie w rozwinięciu).
    if ((key === 'cbYears' || key === 'cbGap') && entry.comebacks.length > 0) {
      const gap = entry.comebacks[0]
      const count = entry.comebacks.length
      const tooltip = key === 'cbYears'
        ? `Ostatni mecz przed przerwą: ${formatDate(gap.leave.match.date)}, mecz z: ${opponentName(gap.leave)}\nPowrót: ${formatDate(gap.back.match.date)}, mecz z: ${opponentName(gap.back)}${comebackWarNote(gap)}`
        : [count > 1 ? `Przerwy od roku: ${count} — wszystkie w rozwinięciu wiersza` : '', comebackWarNote(gap).trim()].filter(Boolean).join('\n') || undefined
      return <span data-tooltip={tooltip}>{formatComeback(gap, key, compact)}</span>
    }
    // Powroty: „mecze/gole” — w dymku słowami.
    if ((key === 'cbBeforeApps' || key === 'cbAfterApps') && entry.comebacks.length > 0) {
      const gap = entry.comebacks[0]
      const [apps, goals] = key === 'cbBeforeApps' ? [gap.beforeApps, gap.beforeGoals] : [gap.afterApps, gap.afterGoals]
      const tooltip = `${key === 'cbBeforeApps' ? 'Przed przerwą' : 'Od powrotu'}: ${formatNumber(apps)} ${pluralPl(apps, 'mecz', 'mecze', 'meczów')}, ${formatNumber(goals)} ${pluralPl(goals, 'gol', 'gole', 'goli')}`
      return <span data-tooltip={tooltip}>{formatStat(entry.stats, key, compact)}</span>
    }
    // „Nigdy” (Żółta/min, Gol/min, Pusz./min bez zdarzenia) — w dymku minuty.
    if (EVERY_MINUTES_KEYS.includes(key) && entry.stats[key] === NEVER) {
      return <span data-tooltip={neverTooltip(key, entry.stats.minutes)}>{formatStat(entry.stats, key, compact)}</span>
    }
    // Najmłodszy / najstarszy — procent: w dymku liczby, z których wyszedł.
    if ((key === 'youngestPct' || key === 'oldestPct') && entry.stats.appearances > 0) {
      const count = key === 'youngestPct' ? entry.stats.youngest : entry.stats.oldest
      return (
        <span data-tooltip={`${key === 'youngestPct' ? 'Najmłodszy' : 'Najstarszy'} w ${formatNumber(count)} z ${formatNumber(entry.stats.appearances)} ${pluralPl(entry.stats.appearances, 'meczu', 'meczów', 'meczów')}`}>
          {formatStat(entry.stats, key, compact)}
        </span>
      )
    }
    // Też trener — Pkt/mecz: w dymku bilans tej roli.
    if (entry.dual && (key === 'ppm' || key === 'coachPpm' || key === 'dualPpm')) {
      const tally = key === 'ppm' ? entry.dual.tally.player : key === 'coachPpm' ? entry.dual.tally.coach : entry.dual.tally.total
      return <span data-tooltip={roleBalanceTooltip(key === 'ppm' ? 'Jako piłkarz' : key === 'coachPpm' ? 'Jako trener' : 'Łącznie', tally)}>{formatStat(entry.stats, key, compact)}</span>
    }
    // „% zagranych” (Rozpiętość) — w dymku liczby, z których wyszedł procent.
    if (key === 'teamShare' && entry.stats.teamMatches !== null) {
      const team = entry.stats.teamMatches
      return (
        <span data-tooltip={`Zagrał w ${formatNumber(entry.stats.appearances)} z ${formatNumber(team)} ${pluralPl(team, 'meczu', 'meczów', 'meczów')} kadry od debiutu do ostatniego meczu`}>
          {formatStat(entry.stats, key, compact)}
        </span>
      )
    }
    // Przeciwnicy: z kim najczęściej, komu najwięcej, z ilu — i trzy procenty naraz (belka pokazuje jeden).
    if (entry.opponents && (key === 'oppCount' || key === 'oppValue' || key === 'oppHit' || key === 'oppPct')) {
      return <span data-tooltip={opponentTooltip(entry.opponents, key, opponentMeasure)}>{formatStat(entry.stats, key, compact)}</span>
    }
    // „% z golem” — w dymku liczby, z których wyszedł procent.
    if (key === 'goalMatchesPct' && entry.stats.appearances > 0) {
      return (
        <span data-tooltip={`Gol w ${formatNumber(entry.stats.goalMatches)} z ${formatNumber(entry.stats.appearances)} ${pluralPl(entry.stats.appearances, 'meczu', 'meczów', 'meczów')}`}>
          {formatStat(entry.stats, key, compact)}
        </span>
      )
    }
    return formatStat(entry.stats, key, compact)
  }

  // Szkielet tabeli (ranking i lista „Wg meczów”): „Według” (telefon), belka z nagłówkami kolumn (nad nazwiskami liczba
  // pozycji — `count`), wiersze, „Pokaż więcej”.
  function renderTable(body: ReactNode, remaining: number, count: ReactNode) {
    return (
      <>
        <KvMobileSort
          options={allColumns.filter((column) => column.sortable !== false).map((column) => ({ key: column.key, label: column.pokaz ?? POKAZ_LABELS[column.key], order: ORDER_LABELS[column.key] }))}
          active={sortKey}
          dir={sortDir}
          onSelect={(key) => {
            if (key !== sortKey) changeSort(key)
          }}
          onToggleDir={() => changeSort(sortKey)}
        />
        {decadesOn ? <KvDecadeLegend meaning={decadesMeaning} /> : null}
        <div className="kv-table-scroll kv-table-compact">
          <div className="md:min-w-[var(--kv-table-min)]" style={{ '--kv-table-min': `${tableMinRem}rem` } as CSSProperties}>
            <div className="kv-table-clip rounded-xl">
              {/* Górna belka bloku z nagłówkami kolumn — jak rozwinięta belka „Wszyscy” w Debiutach. */}
              <div className={`kv-bar kv-sticky-head ${KV_RESPONSIVE_GRID} ${KV_HEAD_HEIGHT} items-end gap-x-1.5 rounded-t-xl pb-2 pl-2 pr-2 md:gap-x-3 md:pl-3 md:pr-4`} style={gridStyle}>
                <span />
                {count}
                {groups.map((group) => (
                  <KvHeadGroup
                    key={group.label}
                    label={group.label}
                    columns={group.columns.map((column) => ({ ...column, width: `${colWidth(column)}rem`, filters: 'applied' as const }))}
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={(key) => changeSort(key as StatKey)}
                    className="max-md:hidden"
                  />
                ))}
                {/* Telefon: kolumna stała i zmienna (sam napis, bez ikon i podpisów grup; znak sortowania przy każdej). */}
                <KvHeadGroup
                  columns={mobileColumns.map((column) => ({
                    key: column.key,
                    label: column.key === 'ageMatch' ? 'Rok' : column.short ?? column.label,
                    title: column.title,
                    tone: column.tone,
                    sortable: column.sortable,
                    width: mobileWidths ? `${mobileWidths[column.key] ?? MOBILE_COL_REM}rem` : undefined,
                    filters: 'applied' as const,
                  }))}
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={(key) => changeSort(key as StatKey)}
                  className="md:hidden"
                  sortHint
                />
              </div>

              <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">{body}</div>
            </div>
            <KvShowMore remaining={remaining} onClick={() => setVisibleCount((count) => count + KV_PAGE_SIZE)} />
          </div>
        </div>
      </>
    )
  }

  // Wiersz tabeli: pozycja, nazwisko, liczby (komputer — wszystkie kolumny w grupach, telefon — kolumna stała i zmienna);
  // kliknięcie rozwija wiersz (`rowKey` — zawodnik albo zawodnik w meczu).
  function renderRow(
    rowKey: string,
    index: number,
    player: PublicPlayer,
    flags: Array<{ name: string; fifa: string | null }> | undefined,
    cell: (key: StatKey, compact: boolean) => ReactNode,
    expansion: () => ReactNode,
    period: PlayerPeriod | null = null,
  ) {
    const isExpanded = expandedPlayerId === rowKey
    const toggle = () => setExpandedPlayerId(isExpanded ? null : rowKey)
    return (
      <Fragment key={rowKey}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isExpanded}
          data-player-row={rowKey}
          onClick={toggle}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              toggle()
            }
          }}
          className={`kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4 ${ui.mark && player.is_active ? 'kv-marked' : ''}`}
          style={gridStyle}
          {...kvDecadeAttr(decadesOn, playerDecades.get(player.id))}
        >
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
          <PlayerName
            player={player}
            basePath={basePath}
            flags={flags}
            short={mobileName(player)}
            open={isExpanded}
            period={period}
            badge={alsoCoachView ? null : <AlsoCoachBadge player={player} mode={ui.mode} />}
          />
          {groups.map((group) => (
            <div key={group.label} className="flex max-md:hidden">
              {group.columns.map((column, colIndex) => (
                <Fragment key={column.key}>
                  {colIndex > 0 ? <KvDivider className="h-5 self-center" /> : null}
                  <span
                    className={`shrink-0 text-center text-[17px] tabular-nums ${column.key === sortKey ? 'font-bold' : 'font-semibold'} ${column.tone ? KV_TONE_CLASS[column.tone] : column.key === sortKey ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}`}
                    style={{ width: `${colWidth(column)}rem` }}
                  >
                    {cell(column.key, false)}
                  </span>
                </Fragment>
              ))}
            </div>
          ))}
          <div className="flex md:hidden">
            {mobileColumns.map((column, colIndex) => (
              <Fragment key={column.key}>
                {colIndex > 0 ? <KvDivider className="h-5 self-center" /> : null}
                <span
                  className={`${mobileWidths ? 'shrink-0' : 'flex-1'} text-center ${column.key === 'age' ? 'whitespace-nowrap text-[13px]' : 'text-[16px]'} tabular-nums ${column.key === sortKey ? 'font-bold' : 'font-semibold'} ${column.tone ? KV_TONE_CLASS[column.tone] : column.key === sortKey ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}`}
                  style={mobileWidths ? { width: `${mobileWidths[column.key] ?? MOBILE_COL_REM}rem` } : undefined}
                >
                  {cell(column.key, true)}
                </span>
              </Fragment>
            ))}
          </div>
        </div>
        {isExpanded ? expansion() : null}
      </Fragment>
    )
  }

  // Telefon: liczby z kolumn, które się nie mieszczą — pierwsza linijka rozwinięcia; na początku okres gry (Rywale —
  // na komputerze przy nazwisku).
  function renderMobileSummary(cell: (key: StatKey) => ReactNode, period: PlayerPeriod | null = null) {
    if (mobileHidden.length === 0 && !period) return null
    return (
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] md:hidden">
        {period ? (
          <span className="inline-flex items-center gap-1 text-[var(--kv-text-muted)]">
            Okres
            <span className="font-bold tabular-nums text-[var(--kv-text)]">{period.text}</span>
          </span>
        ) : null}
        {mobileHidden.map((column) => (
          <span key={column.key} className="inline-flex items-center gap-1 text-[var(--kv-text-muted)]">
            {column.summary ?? column.label}
            <span className="font-bold tabular-nums text-[var(--kv-text)]">{cell(column.key)}</span>
          </span>
        ))}
      </div>
    )
  }

  // Najmłodszy / najstarszy: kim był zawodnik w meczu (najmłodszy, najstarszy, oba — gdy wszyscy z jednego dnia).
  const extremeKindsOf = (row: PlayerRow, birthDate: string | null): ExtremeKind[] => {
    const info = row.played && birthDate ? matchExtremes.get(row.match.idx) : undefined
    if (!info || !birthDate) return []
    return (['young', 'old'] as const).filter((kind) => isExtreme(info, birthDate, kind))
  }
  // Rozwinięcie: mecze, w których był najmłodszy albo najstarszy — od najnowszego; przy sortowaniu po kolumnach
  // Najmłodszy / Najstarszy najpierw te mecze. Komórka: znaczek (w dymku drugi w kolejności i różnica wieku) i wiek.
  function renderExtremeExpansion(entry: PlayerEntry, period: PlayerPeriod | null) {
    const birth = entry.player.birth_date
    const rows = entry.filteredRows
      .filter((row) => extremeKindsOf(row, birth).length > 0)
      .sort((a, b) => b.match.date.localeCompare(a.match.date))
    const focus: ExtremeKind | null = sortKey === 'youngest' || sortKey === 'youngestPct' ? 'young' : sortKey === 'oldest' || sortKey === 'oldestPct' ? 'old' : null
    return (
      <KvExpansion
        key={`${sortKey}:${sortDir}`}
        items={kvOrderExpansion(rows, focus ? (row) => (extremeKindsOf(row, birth).includes(focus) ? 1 : 0) : null)}
        itemKey={(row) => row.match.id}
        renderItem={(row) => {
          const info = matchExtremes.get(row.match.idx)
          const age = ageAt(birth, row.match.date)
          return (
            <KvMatchLine
              match={row.match}
              score={<ScoreWithFlags row={row} compact />}
              cell={
                <>
                  {info && birth
                    ? extremeKindsOf(row, birth).map((kind) => (
                        <KvBadge key={kind} tooltip={extremeTooltip(info, entry.player, birth, kind)}>{kind === 'young' ? 'najmł.' : 'najst.'}</KvBadge>
                      ))
                    : null}
                  <span className="whitespace-nowrap text-[var(--kv-text-muted)]" data-tooltip="Wiek w dniu meczu">{age ? formatAge(age) : '–'}</span>
                </>
              }
            />
          )
        }}
        summary={renderMobileSummary((key) => cellText(entry, key), period)}
        footer={<KvExpansionLink href={`${basePath}/${entry.player.id}`}>Strona zawodnika</KvExpansionLink>}
      />
    )
  }

  // Też trener: mecze obu ról, od najnowszego — znaczek P (jako piłkarz: minuty, gole) albo T (jako trener: wspólnie,
  // w zastępstwie); mecz, w którym i grał, i prowadził drużynę — jeden wiersz z oboma znaczkami. Sortowanie po kolumnie
  // roli — najpierw mecze tej roli (Gole — z golami; Pkt/mecz — od zwycięstw); po Łącznie → Mecze — od najnowszego.
  function renderAlsoCoachExpansion(entry: PlayerEntry, period: PlayerPeriod | null) {
    type Item = { match: PublicMatch; outcome: PlayerRow['outcome']; player: PlayerRow | null; coach: CoachRow | null }
    const byMatch = new Map<number, Item>()
    for (const row of entry.filteredRows) if (row.played) byMatch.set(row.match.idx, { match: row.match, outcome: row.outcome, player: row, coach: null })
    for (const row of entry.dual?.coachRows ?? []) {
      const item = byMatch.get(row.match.idx)
      if (item) item.coach = row
      else byMatch.set(row.match.idx, { match: row.match, outcome: row.outcome, player: null, coach: row })
    }
    const items = [...byMatch.values()].sort((a, b) => b.match.date.localeCompare(a.match.date) || b.match.idx - a.match.idx)
    const points = (item: Item) => (item.outcome === 'W' ? 3 : item.outcome === 'D' ? 1 : 0)
    const value: ((item: Item) => number) | null = sortKey === 'appearances'
      ? (item) => (item.player ? 1 : 0)
      : sortKey === 'goals'
        ? (item) => item.player?.goals ?? 0
        : sortKey === 'ppm'
          ? (item) => (item.player ? 1 + points(item) : 0)
          : sortKey === 'coachMatches'
            ? (item) => (item.coach ? 1 : 0)
            : sortKey === 'coachPpm'
              ? (item) => (item.coach ? 1 + points(item) : 0)
              : sortKey === 'dualPpm' ? points : null
    return (
      <KvExpansion
        key={`${sortKey}:${sortDir}`}
        items={kvOrderExpansion(items, value)}
        itemKey={(item) => item.match.id}
        renderItem={(item) => {
          const coach = item.coach
          const coachTitle = coach
            ? [
                `Jako trener${coach.isSubstitute ? ' (w zastępstwie)' : ''}`,
                coach.partners.length > 0 ? `wspólnie z: ${coach.partners.map((partner) => partner.name).join(', ')}` : null,
              ].filter(Boolean).join(' — ')
            : ''
          return (
            <KvMatchLine
              match={item.match}
              score={<ScoreWithFlags row={item} compact />}
              cell={
                <>
                  {item.player ? (
                    <>
                      <KvBadge tooltip="Jako piłkarz">P</KvBadge>
                      <MinutesMark row={item.player} />
                      <GoalMarks row={item.player} />
                    </>
                  ) : null}
                  {coach ? <KvBadge tooltip={coachTitle}>T</KvBadge> : null}
                </>
              }
            />
          )
        }}
        summary={renderMobileSummary((key) => cellText(entry, key), period)}
        footer={<KvExpansionLink href={`${basePath}/${entry.player.id}`}>Strona zawodnika</KvExpansionLink>}
      />
    )
  }

  // Przeciwnicy: przeciwnicy zawodnika od najczęstszego (sortowanie po liczbie z belki — od największej, po
  // Przeciwnikach i % — najpierw ci z miarą); na dole ilu bez niej.
  function renderOpponentsExpansion(entry: PlayerEntry, period: PlayerPeriod | null) {
    const tally = entry.opponents
    if (!tally) return null
    const words = OPPONENT_WORDS[opponentMeasure]
    const value: ((line: OpponentLine) => number) | null = sortKey === 'oppValue'
      ? (line) => opponentValue(line, opponentMeasure)
      : sortKey === 'oppHit' || sortKey === 'oppPct' ? (line) => (opponentHit(line, opponentMeasure) ? 1 : 0) : null
    const order = sortKey === 'oppValue' ? `od ${words.order}` : value ? `najpierw ${words.part}` : 'od najczęstszego'
    const miss = tally.opponents - tally[opponentMeasure]
    return (
      <KvExpansion
        key={`${sortKey}:${sortDir}:${opponentMeasure}`}
        items={kvOrderExpansion(tally.lines, value)}
        itemKey={(line) => line.id}
        renderItem={(line) => <OpponentLineRow line={line} hit={opponentHit(line, opponentMeasure)} />}
        summary={
          <>
            {renderMobileSummary((key) => cellText(entry, key), period)}
            <div className="kv-row px-3 pb-1 pt-2.5 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] md:px-4">
              Przeciwnicy · {order}
            </div>
          </>
        }
        footer={
          <>
            {miss > 0 ? (
              <div className="kv-row px-3 py-2 text-[14px] text-[var(--kv-text-muted)] md:pl-6 md:pr-4">
                {words.miss}: {opponentsText(miss)}
              </div>
            ) : null}
            <KvExpansionLink href={`${basePath}/${entry.player.id}`}>Strona zawodnika</KvExpansionLink>
          </>
        }
      />
    )
  }

  function renderRanking() {
    const visible = ranking.slice(0, visibleCount)
    const withPeriod = ui.mode === 'rivals' && activeTab !== 'age'
    return renderTable(
      visible.map((entry, index) => {
        const period = withPeriod ? playerPeriod(entry.stats) : null
        return renderRow(
          entry.player.id,
          index,
          entry.player,
          ui.mode === 'rivals' ? entry.teams : undefined,
          (key, compact) => cellText(entry, key, compact),
          () => extremesView ? renderExtremeExpansion(entry, period) : alsoCoachView ? renderAlsoCoachExpansion(entry, period) : opponentsView && entry.opponents ? renderOpponentsExpansion(entry, period) : fastestView && entry.fastest ? (
            // Najszybciej: mecze z golem do meczu z N-tym golem (od niego) — które to gole w kadrze.
            <KvExpansion
              items={fastestGoalRows(entry.filteredRows, entry.fastest)}
              itemKey={(item) => item.row.match.id}
              renderItem={(item) => <KvMatchLine match={item.row.match} score={<ScoreWithFlags row={item.row} compact />} cell={entry.fastest ? fastestCell(item, entry.fastest, fastestTarget) : null} />}
              summary={renderMobileSummary((key) => cellText(entry, key), period)}
              footer={<KvExpansionLink href={`${basePath}/${entry.player.id}`}>Strona zawodnika</KvExpansionLink>}
            />
          ) : comebacksView ? (
            // Powroty: każda przerwa od roku (od najdłuższej) — ostatni mecz przed nią i mecz powrotu.
            <KvExpansion
              items={entry.comebacks.flatMap((gap) => [{ row: gap.leave, gap, back: false }, { row: gap.back, gap, back: true }])}
              itemKey={(item) => `${item.row.match.id}:${item.back ? 'back' : 'leave'}`}
              renderItem={(item) => <KvMatchLine match={item.row.match} score={<ScoreWithFlags row={item.row} compact />} cell={comebackCell(item.gap, item.back)} />}
              summary={renderMobileSummary((key) => cellText(entry, key), period)}
              footer={<KvExpansionLink href={`${basePath}/${entry.player.id}`}>Strona zawodnika</KvExpansionLink>}
            />
          ) : (
            // Mecze zawodnika (wspólna zasada rozwinięcia — KadraV2Expand): komórka zakładki, w zakładkach
            // „zdarzeń” tylko mecze ze zdarzeniem, od najnowszego — przy sortowaniu po statystyce z odpowiednikiem
            // w meczu na górze mecze z największą wartością; 10 na start, na dole odnośnik do strony zawodnika.
            // Widoki „2+”: mecze z przycisku liczby, od największej liczby.
            <KvExpansion
              key={`${sortKey}:${sortDir}`}
              // Wiek ▲ (najmłodsi): od najstarszego meczu — mecz z rekordem na górze (▼ — od najnowszego).
              items={multiView
                ? kvOrderExpansion(expansionRows(entry.filteredRows, activeTab, listView, multiBucket, multiSub), multiMeasureOf(multiView, multiSub))
                : ageTab && sortDir === 'asc'
                  ? expansionRows(entry.filteredRows, activeTab, listView).reverse()
                  : kvOrderExpansion(expansionRows(entry.filteredRows, activeTab, listView), rowValueOf(sortKey))}
              itemKey={(row) => row.match.id}
              renderItem={(row) => <KvMatchLine match={row.match} score={<ScoreWithFlags row={row} compact />} cell={matchCell(row, activeTab, listView, entry.player.birth_date)} />}
              summary={renderMobileSummary((key) => cellText(entry, key), period)}
              footer={<KvExpansionLink href={`${basePath}/${entry.player.id}`}>Strona zawodnika</KvExpansionLink>}
            />
          ),
          period,
        )
      }),
      ranking.length - visible.length,
      <KvHeadCount count={ranking.length} words={PLAYER_WORDS} />,
    )
  }

  // Widoki „2+”, Wg meczów: liczba z meczu (dymek: z karnego, klasyczny hat-trick; Punkty — gole i asysty), mecz
  // i wiek w dniu meczu.
  // Minuty do N. gola: liczba, w dymku minuty goli (seria / N-ty gol i wejście z ławki).
  const speedCell = (item: MultiItem, key: 'mSpan' | 'mEntry'): ReactNode => {
    const { speed } = item
    if (!summaries) return summariesStatus === 'error' ? '–' : '…'
    if (!speed) return <span data-tooltip="Brak minut goli w danych meczu">–</span>
    const nth = speed.nth
    const all = `Gole: ${speed.goals.map(formatGoalMinute).join(', ')}`
    if (key === 'mSpan') {
      const series = speed.goals.slice(speed.spanStart, speed.spanStart + nth)
      const range = `${formatGoalMinute(series[0])}–${formatGoalMinute(series[nth - 1])}`
      const time = speed.span === 0 ? 'w tej samej minucie' : `w ${speed.span} ${pluralPl(speed.span, 'minutę', 'minuty', 'minut')}`
      const label = speed.goals.length > nth ? `Najszybsze ${nth} gole` : `${nth} gole`
      return <span data-tooltip={`${all}\n${label}: ${range} — ${time}`}>{speed.span}</span>
    }
    const target = formatGoalMinute(speed.goals[nth - 1])
    if (speed.fromEntry === null) return <span data-tooltip={`${all}\nNie wiadomo, kiedy wszedł na boisko`}>–</span>
    const start = speed.subOn ? `Wszedł z ławki w ${formatGoalMinute(speed.subOn)}` : 'Grał od początku meczu'
    return <span data-tooltip={`${all}\n${start}\n${nth}. gol (${target}) — ${speed.fromEntry}. minuta jego gry`}>{speed.fromEntry}</span>
  }

  const multiCellText = (item: MultiItem, key: StatKey, compact = false): ReactNode => {
    const { row } = item
    if (key === 'age') {
      const age = ageAt(item.entry.player.birth_date, row.match.date)
      return age ? formatAge(age) : '–'
    }
    if (key === 'ageMatch') {
      if (compact) return row.match.date.slice(0, 4)
      return (
        <span className="inline-flex items-center justify-center gap-2 text-[14px]">
          <span className="kv-chip inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(row.match.date)}</span>
          <ScoreWithFlags row={row} compact />
        </span>
      )
    }
    if (key === 'mSpan' || key === 'mEntry') return speedCell(item, key)
    const value = key === 'goals' ? row.goals : key === 'assists' ? row.assists : row.goals + row.assists
    const tooltip = key === 'goals'
      ? `Gole: ${row.goals}${row.penGoals > 0 ? `, w tym z karnego: ${row.penGoals}` : ''}${row.classicHatTrick ? '\nKlasyczny hat-trick' : ''}`
      : key === 'assists'
        ? `Asysty: ${row.assists}`
        : `Punkty: ${value} (gole: ${row.goals}, asysty: ${row.assists})`
    const classic = multiView === 'goals2' && key === 'goals' && row.classicHatTrick && !compact
    return (
      <span className="relative inline-block" data-tooltip={tooltip}>
        {value}
        {/* Klasyczny hat-trick — znaczek obok liczby (liczba zostaje na środku kolumny). */}
        {classic ? <span className="absolute left-full top-1/2 ml-1.5 -translate-y-1/2"><KvBadge tooltip={CLASSIC_TITLE}>{CLASSIC_BADGE}</KvBadge></span> : null}
      </span>
    )
  }

  function renderMultiMatches() {
    const visible = sortedMultiItems.slice(0, visibleCount)
    return renderTable(
      visible.map((item, index) =>
        renderRow(
          `${item.entry.player.id}:${item.row.match.id}`,
          index,
          item.entry.player,
          ui.mode === 'rivals' ? item.entry.teams : undefined,
          (key, compact) => multiCellText(item, key, compact),
          () => (
            // Mecz z wiersza (z tym, co zawodnik w nim zrobił) i odnośnik do strony zawodnika.
            <KvExpansion
              items={[item.row]}
              itemKey={(row) => row.match.id}
              renderItem={(row) => (
                <KvMatchLine
                  match={row.match}
                  score={<ScoreWithFlags row={row} compact />}
                  cell={
                    <>
                      <MinutesMark row={row} />
                      <GoalMarks row={row} />
                      {row.classicHatTrick ? <KvBadge tooltip={CLASSIC_TITLE}>{CLASSIC_BADGE}</KvBadge> : null}
                    </>
                  }
                />
              )}
              summary={renderMobileSummary((key) => multiCellText(item, key))}
              footer={<KvExpansionLink href={`${basePath}/${item.entry.player.id}`}>Strona zawodnika</KvExpansionLink>}
            />
          ),
        )
      ),
      sortedMultiItems.length - visible.length,
      // Wiersz = występ zawodnika w meczu (dwóch zawodników z dubletem w jednym meczu to dwa wiersze).
      <KvHeadCount count={sortedMultiItems.length} words={['występ', 'występy', 'występów']} />,
    )
  }

  // Duety: liczby wiersza — procenty z liczbami w dymku (skąd procent; przy strzelcu — bez karnych).
  const duetCell = (duet: Duet<PublicMatch>, key: StatKey): ReactNode => {
    if (key === 'dGoalShare') {
      return (
        <span data-tooltip={`${formatNumber(duet.goals.length)} z ${formatNumber(duet.scorerGoals)} ${pluralPl(duet.scorerGoals, 'gola', 'goli', 'goli')} strzelca (bez karnych)`}>
          {Math.round(duet.goalShare * 100)}%
        </span>
      )
    }
    if (key === 'dAssistShare') {
      return (
        <span data-tooltip={`${formatNumber(duet.goals.length)} z ${formatNumber(duet.assistTotal)} ${pluralPl(duet.assistTotal, 'asysty', 'asyst', 'asyst')} asystenta`}>
          {Math.round(duet.assistShare * 100)}%
        </span>
      )
    }
    return formatNumber(duetValue(duet, key))
  }

  // Osoba duetu: odnośnik do strony zawodnika (telefon — inicjał imienia i nazwisko), † jak przy nazwisku w rankingu.
  const duetPerson = (person: SummaryPerson, compact: boolean) => {
    const player = playerById.get(person.id)
    const label = compact ? (player ? mobileName(player) : shortDisplayName(person)) : getPersonDisplayName(person)
    const content = (
      <>
        {label}
        {player?.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
      </>
    )
    if (!player) return <span className="min-w-0 truncate">{content}</span>
    return (
      <SmartPrefetchLink
        href={`${basePath}/${player.id}`}
        onClick={(event) => event.stopPropagation()}
        className="kv-name min-w-0 truncate hover:text-[var(--kv-green-bright)]"
      >
        {content}
      </SmartPrefetchLink>
    )
  }

  // Razem: liczby wiersza — w dymkach liczby, z których wyszły (Gole — kto ile strzelił po podaniu partnera).
  const pairCell = (pair: Pair<PublicMatch>, key: StatKey): ReactNode => {
    const goals = pair.goals.length
    if (key === 'pGoals') {
      return (
        <span data-tooltip={`Strzelił po podaniu partnera — ${getPersonDisplayName(pair.first)}: ${pair.firstGoals}, ${getPersonDisplayName(pair.second)}: ${pair.secondGoals}`}>
          {formatNumber(goals)}
        </span>
      )
    }
    if (key === 'pShare') {
      return (
        <span data-tooltip={`${formatNumber(goals)} z ${formatNumber(pair.teamGoals)} ${pluralPl(pair.teamGoals, 'gola', 'goli', 'goli')} Polski, gdy obaj byli na boisku`}>
          {Math.round(pair.share * 100)}%
        </span>
      )
    }
    if (key === 'pPerMatch') {
      return (
        <span data-tooltip={`${formatNumber(goals)} ${pluralPl(goals, 'gol', 'gole', 'goli')} w ${formatNumber(pair.matches)} ${pluralPl(pair.matches, 'meczu', 'meczach', 'meczach')} razem`}>
          {pair.perMatch.toFixed(2).replace('.', ',')}
        </span>
      )
    }
    return formatNumber(pair.matches)
  }

  // Duety i Razem — wspólny wiersz: pozycja, dwie osoby (komputer — w jednej linii, telefon — jedna pod drugą, oba
  // nazwiska w całości), liczby (komputer — wszystkie kolumny, telefon — stała i zmienna); kliknięcie rozwija.
  // Strzelec i asystent: ikony gola i asysty, asystent szary; Razem: bez ikon (para równorzędna), między nazwiskami „i”.
  function renderTwoPersonRow(
    index: number,
    rowKey: string,
    first: SummaryPerson,
    second: SummaryPerson,
    icons: [ReactNode, ReactNode] | null,
    cell: (key: StatKey) => ReactNode,
    expansion: () => ReactNode,
  ) {
    const isExpanded = expandedPlayerId === rowKey
    const toggle = () => setExpandedPlayerId(isExpanded ? null : rowKey)
    const active = (id: string) => playerById.get(id)?.is_active === true
    const secondTone = icons ? 'font-semibold text-[var(--kv-text-muted)]' : 'font-bold'
    return (
      <Fragment key={rowKey}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isExpanded}
          data-player-row={rowKey}
          onClick={toggle}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              toggle()
            }
          }}
          className={`kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4 ${ui.mark && active(first.id) && active(second.id) ? 'kv-marked' : ''}`}
          style={gridStyle}
          {...kvDecadeAttr(decadesOn, duetDecades.get(rowKey))}
        >
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
          {/* Komputer: obie osoby w jednej linii. */}
          <span className="flex min-w-0 items-center gap-3 max-md:hidden">
            <span className="flex min-w-0 items-center gap-1.5 text-[16px] font-bold">
              {icons?.[0]}
              {duetPerson(first, false)}
            </span>
            {icons ? null : <span className="shrink-0 text-[14px] font-semibold text-[var(--kv-text-subtle)]">i</span>}
            <span className={`flex min-w-0 items-center gap-1.5 ${icons ? 'text-[15px]' : 'text-[16px]'} ${secondTone}`}>
              {icons?.[1]}
              {duetPerson(second, false)}
            </span>
            <KvExpandChevron open={isExpanded} />
          </span>
          {/* Telefon: jedna pod drugą. */}
          <span className="flex min-w-0 flex-col md:hidden">
            <span className="flex min-w-0 items-center gap-1.5 text-[15px] font-bold leading-tight">
              {icons?.[0]}
              {duetPerson(first, true)}
              <KvExpandChevron open={isExpanded} />
            </span>
            <span className={`flex min-w-0 items-center gap-1.5 text-[13px] leading-tight ${secondTone}`}>
              {icons?.[1]}
              {duetPerson(second, true)}
            </span>
          </span>
          {groups.map((group) => (
            <div key={group.label} className="flex max-md:hidden">
              {group.columns.map((column, colIndex) => (
                <Fragment key={column.key}>
                  {colIndex > 0 ? <KvDivider className="h-5 self-center" /> : null}
                  <span
                    className={`shrink-0 text-center text-[17px] tabular-nums ${column.key === sortKey ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
                    style={{ width: `${colWidth(column)}rem` }}
                  >
                    {cell(column.key)}
                  </span>
                </Fragment>
              ))}
            </div>
          ))}
          <div className="flex md:hidden">
            {mobileColumns.map((column, colIndex) => (
              <Fragment key={column.key}>
                {colIndex > 0 ? <KvDivider className="h-5 self-center" /> : null}
                <span className={`flex-1 text-center text-[16px] tabular-nums ${column.key === sortKey ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}>
                  {cell(column.key)}
                </span>
              </Fragment>
            ))}
          </div>
        </div>
        {isExpanded ? expansion() : null}
      </Fragment>
    )
  }

  // Rozwinięcie duetu / pary: mecze z golami, od najnowszego; przy sortowaniu po Golach — najpierw mecze z największą
  // liczbą goli. `goalsCell` — komórka meczu (minuty; w Razem także kto strzelił).
  function renderGoalMatches(
    goals: ReadonlyArray<{ match: PublicMatch; goal: SummaryGoal }>,
    byGoals: boolean,
    goalsCell: (goals: SummaryGoal[]) => ReactNode,
    summary: ReactNode,
    footer: ReactNode,
  ) {
    const byMatch = new Map<number, { match: PublicMatch; goals: SummaryGoal[] }>()
    for (const { match, goal } of goals) {
      const item = byMatch.get(match.idx) ?? { match, goals: [] }
      item.goals.push(goal)
      byMatch.set(match.idx, item)
    }
    const items = [...byMatch.values()].reverse()
    return (
      <KvExpansion
        key={`${sortKey}:${sortDir}`}
        items={kvOrderExpansion(items, byGoals ? (item) => item.goals.length : null)}
        itemKey={(item) => item.match.id}
        renderItem={(item) => (
          <KvMatchLine
            match={item.match}
            score={<ScoreWithFlags row={{ match: item.match, outcome: outcomeForSide(item.match, item.match.polandSide) }} compact />}
            cell={goalsCell(item.goals)}
          />
        )}
        summary={summary}
        footer={footer}
      />
    )
  }

  // Odnośniki do stron obu osób na dole rozwinięcia (na telefonie łatwo pomylić dotknięcie nazwiska z wierszem).
  const twoPersonLinks = (links: Array<{ person: SummaryPerson; label: string }>) => (
    <div className="kv-row flex flex-wrap justify-end gap-x-5 gap-y-1 px-3 py-2 md:px-4">
      {links.map(({ person, label }) => (playerById.has(person.id) ? (
        <SmartPrefetchLink key={person.id} href={`${basePath}/${person.id}`} className="text-[14px] font-semibold text-[var(--kv-green-bright)] hover:underline">
          {label} →
        </SmartPrefetchLink>
      ) : null))}
    </div>
  )

  // Wiek → Wszyscy: wykres „Gole na mecz” — słupki lat życia albo (forma Linia) płynna linia; kliknięcie — tabela.
  function renderAgeGoalsChart() {
    if (!ageGoalsChart || ageGoalsChart.apps === 0) {
      return <KvPanelMessage>Brak występów w polu zawodników ze znaną datą urodzenia w zakresie filtrów.</KvPanelMessage>
    }
    const backToTable = () => update({ as: 'table' }, true)
    const { axis } = ageGoalsChart
    if (ui.line) {
      const { windows, size } = ageGoalsChart
      const years1 = (value: number) => value.toFixed(1).replace('.', ',')
      const describe = (window: MovingWindow) => [
        window.from === window.to ? `Występy zawodników w wieku ${years1(window.from)} l.` : `Występy zawodników w wieku ${years1(window.from)}–${years1(window.to)} l.`,
        `${perMatchText(window.mean)} gola na mecz — średnia ${ageGoalsOf} ${formatNumber(window.count)} występów`,
        window.margin > 0
          ? `Zakres niepewności: ${perMatchText(Math.max(0, window.mean - window.margin))}–${perMatchText(window.mean + window.margin)}`
          : 'Jeden występ — bez zakresu niepewności',
      ]
      const title = `Gole na mecz według wieku zawodnika (występy w polu)${LINE_TITLE_SUFFIX}`
      return (
        <MovingAverageChart
          title={title}
          legend={{ line: `Średnia ${ageGoalsOf} ${formatNumber(size)} występów zawodników w najbliższym wieku`, band: 'Zakres niepewności' }}
          windows={windows}
          average={ageGoalsChart.average}
          yMax={axis.max}
          yStep={axis.step}
          xStep={1}
          xFromData
          xCaption="Wiek zawodnika w dniu meczu (lata)"
          color={AGE_GOALS_COLOR}
          describe={describe}
          touchWord="linii"
          selectWhat="tabelę"
          onSelect={backToTable}
          ariaLabel={title}
        />
      )
    }
    const title = 'Gole na mecz według wieku zawodnika (występy w polu)'
    return (
      <CardsBarsChart
        title={title}
        mode="total"
        slots={ageGoalsChart.slots}
        series={[{ label: 'Gole na mecz', color: AGE_GOALS_COLOR }]}
        decimals={2}
        average={ageGoalsChart.average}
        time
        axis={axis}
        touchWord="słupka"
        selectWhat={null}
        onSelect={backToTable}
        ariaLabel={title}
      />
    )
  }

  // Strzelec i asystent: rozwinięcie — minuty goli duetu.
  function renderDuets() {
    const visible = duetRanking.slice(0, visibleCount)
    const icons: [ReactNode, ReactNode] = [
      <span key="scorer" className="inline-flex shrink-0" data-tooltip="Strzelec">
        <GoalIcon className={ICON} />
      </span>,
      <span key="assist" className="inline-flex shrink-0" data-tooltip="Asystent (podał przy golu)">
        <AssistIcon className={ICON} />
      </span>,
    ]
    return renderTable(
      visible.map((duet, index) => renderTwoPersonRow(
        index,
        `duet:${duet.key}`,
        duet.scorer,
        duet.assist,
        icons,
        (key) => duetCell(duet, key),
        () => renderGoalMatches(
          duet.goals,
          sortKey === 'dGoals',
          (goals) => (
            <span className="inline-flex items-center gap-1 whitespace-nowrap" data-tooltip={`${goals.length === 1 ? 'Gol' : 'Gole'} duetu: ${goals.map(formatGoalMinute).join(', ')}`}>
              <GoalIcon className={`${ICON} shrink-0`} />
              {goals.map(formatGoalMinute).join(', ')}
            </span>
          ),
          renderMobileSummary((key) => duetCell(duet, key)),
          twoPersonLinks([{ person: duet.scorer, label: 'Strona strzelca' }, { person: duet.assist, label: 'Strona asystenta' }]),
        ),
      )),
      duetRanking.length - visible.length,
      // Komputer: nad nazwiskami — co znaczą ikony w wierszach (na telefonie się nie mieści; dymki ikon zostają).
      <KvHeadCount count={duetRanking.length} words={['duet', 'duety', 'duetów']}>
        <span className="max-md:hidden">
          {' · '}
          <GoalIcon className="inline h-3.5 w-3.5 align-[-3px]" /> strzelec{' · '}
          <AssistIcon className="inline h-3.5 w-3.5 align-[-3px]" /> asystent
        </span>
      </KvHeadCount>,
    )
  }

  // Razem: rozwinięcie — przy każdym meczu, kto strzelił (nazwisko i minuty; dymki na telefonie nie działają), w dymku
  // także kto podał. Telefon: bez ikony gola, komórka węższa (nazwisko nad minutami, gdy się nie mieści; poniżej 380 px
  // zawsze) — inaczej ginęły skróty drużyn („LVA …”).
  function renderPairs() {
    const visible = pairRanking.slice(0, visibleCount)
    const surname = (person: SummaryPerson) => person.nickname?.trim() || person.last_name?.trim() || getPersonDisplayName(person)
    return renderTable(
      visible.map((pair, index) => {
        // Ten sam rodzinny przydomek (bracia) — z inicjałem imienia.
        const label = (person: SummaryPerson) => (surname(pair.first) === surname(pair.second) ? shortDisplayName(person) : surname(person))
        return renderTwoPersonRow(
          index,
          `pair:${pair.key}`,
          pair.first,
          pair.second,
          null,
          (key) => pairCell(pair, key),
          () => renderGoalMatches(
            pair.goals,
            sortKey === 'pGoals',
            (goals) => {
              const byScorer = new Map<string, { person: SummaryPerson; minutes: string[] }>()
              for (const goal of goals) {
                if (!goal.scorer) continue
                const entry = byScorer.get(goal.scorer.id) ?? { person: goal.scorer, minutes: [] }
                entry.minutes.push(formatGoalMinute(goal))
                byScorer.set(goal.scorer.id, entry)
              }
              return (
                <span
                  className="flex flex-wrap items-center justify-end gap-x-2.5 gap-y-0.5 max-md:max-w-[6.5rem] max-[380px]:max-w-[4.75rem]!"
                  data-tooltip={goals.map((goal) => `${formatGoalMinute(goal)} ${goal.scorer ? getPersonDisplayName(goal.scorer) : '–'} po podaniu: ${goal.assist ? getPersonDisplayName(goal.assist) : '–'}`).join('\n')}
                >
                  {[...byScorer.values()].map(({ person, minutes }) => (
                    <span key={person.id} className="inline-flex flex-wrap items-center justify-end gap-x-1">
                      <GoalIcon className={`${ICON} shrink-0 max-md:hidden`} />
                      <span className="whitespace-nowrap">{label(person)}</span>
                      <span className="whitespace-nowrap">{minutes.join(', ')}</span>
                    </span>
                  ))}
                </span>
              )
            },
            renderMobileSummary((key) => pairCell(pair, key)),
            twoPersonLinks([pair.first, pair.second].map((person) => {
              const player = playerById.get(person.id)
              return { person, label: player ? mobileName(player) : shortDisplayName(person) }
            })),
          ),
        )
      }),
      pairRanking.length - visible.length,
      <KvHeadCount count={pairRanking.length} words={['para', 'pary', 'par']}>
        <span className="max-md:hidden"> · gole jednego po podaniu drugiego, w obie strony</span>
      </KvHeadCount>,
    )
  }
  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <KvCardLayout
      title={title}
      shortTitle="Piłkarze"
      view={
        activeTab === 'debuts'
          ? { label: [DEBUT_VIEW_LABELS[ui.dgroup], lastMatchView && ui.dgoal ? 'Z golem' : null, kvPresentationLabel(presentation)].filter(Boolean).join(' · '), isDefault: ui.dgroup === 'none' }
          : {
              label: [
                multiView ? `${MULTI_VIEW_LABEL} · ${MULTI_WORDS[multiView].label}` : listView !== 'all' || !viewToggleOn ? viewLabel(listView, activeTab) : null,
                multiView && multiGrouping === 'player' ? 'Piłkarze' : null,
                multiView && multiBucket !== 'all' ? multiBucketLabel(multiBucket) : null,
                multiSub ? 'Z ławki' : null,
                fastestView ? `${fastestTarget} goli` : null,
                duetsView ? DUET_BAR.find((option) => option.key === ui.dview)?.label ?? null : null,
                opponentsView ? OPPONENT_BAR.find((option) => option.key === opponentMeasure)?.label ?? null : null,
                duetMin !== 'all' ? DUET_MIN_LABELS[duetMin] : null,
                minApps === 'gt0' ? '>0' : minApps === 'gt1' ? '>1' : minApps === 'gt5' ? '>5' : null,
                goalKeepers !== 'all' ? KEEPERS_LABELS[goalKeepers] : null,
                kvPresentationLabel(presentation),
              ].filter(Boolean).join(' · '),
              isDefault: listView === 'all' && !viewToggleOn && presentation === 'table',
            }
      }
      activeFilters={[
        ...activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) }),
        ...(statusApplies ? [{ key: 'status', label: 'Tylko aktywni', onRemove: () => update({ status: 'all' }) }] : []),
      ]}
      modeLabel={ui.mode === 'rivals' ? 'Rywale' : 'Polska'}
      modeSwitch={
        <KvModeSwitch
          ariaLabel="Polska / Rywale"
          active={ui.mode}
          onIntent={(mode) => onModeNeeded?.(mode)}
          onChange={(mode) => {
            setExpandedPlayerId(null)
            // Rywale nie mają Występów ani Debiutów — wracają do Ogólnych; widoki i „>5” niedostępne u rywali — do „Wszyscy”.
            // Rozpiętość zostaje — zmienia się zakładka (Polska — Występy, Rywale — Wiek).
            const tabPatch: { tab?: Tab } = listView === 'span'
              ? { tab: mode === 'rivals' ? 'age' : 'apps' }
              : mode === 'rivals' && (ui.tab === 'debuts' || ui.tab === 'apps') ? { tab: 'general' } : {}
            const keepView = viewAllowed(ui.listView, tabPatch.tab ?? ui.tab, mode)
            update({
              mode,
              ...tabPatch,
              ...(keepView ? {} : { listView: 'all' as const }),
              ...(mode === 'rivals' && (ui.minApps === 'gt5' || ui.minApps === 'gt0') ? { minApps: 'all' as const } : {}),
              sort: keepView && listView === 'zero' ? 'bench' : null,
              dir: 'desc',
              show: null,
              keepers: 'all',
              as: 'table',
              mshow: null,
              cshow: null,
              dview: 'scorer',
              dmin: 'all',
              omeasure: 'goal',
            }, true)
          }}
          options={[
            { key: 'poland', label: 'Polska' },
            { key: 'rivals', label: 'Rywale' },
          ]}
        />
      }
      statsIcon={<ShirtIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={
        activeTab === 'debuts' && lastMatchView
          ? [
              { value: formatNumber(debutSummary.count), label: 'Zawodnicy', title: `Zawodnicy na liście — zakończyli karierę piłkarską (kto jeszcze gra w piłkę, może wrócić do kadry — takich tu nie ma); ostatni mecz w kadrze w zakresie filtrów${ui.dgoal ? ', tylko z golem w tym meczu' : ''}`, filters: 'applied' },
              {
                value: debutSummary.avgAgeDays !== null ? `${(debutSummary.avgAgeDays / 365.2425).toFixed(1).replace('.', ',')} l.` : '–',
                label: 'Średni wiek',
                title: `Średni wiek w ostatnim meczu w kadrze: ${formatAgeDays(debutSummary.avgAgeDays)}`,
                filters: 'applied',
              },
              {
                value: formatNumber(debutSummary.scorers),
                label: 'Z golem',
                title: `Zawodnicy z golem w ostatnim meczu w kadrze: ${formatNumber(debutSummary.scorers)} z ${formatNumber(debutSummary.count)} — razem ${formatNumber(debutSummary.goals)} ${pluralPl(debutSummary.goals, 'gol', 'gole', 'goli')} (także z karnych; bez samobójczych)`,
                filters: 'applied',
              },
            ]
          : activeTab === 'debuts'
          ? [
              { value: formatNumber(debutSummary.count), label: 'Debiutanci', title: 'Debiutanci na liście', filters: 'applied' },
              {
                value: debutSummary.avgAgeDays !== null ? `${(debutSummary.avgAgeDays / 365.2425).toFixed(1).replace('.', ',')} l.` : '–',
                label: 'Średni wiek',
                title: `Średni wiek w dniu debiutu: ${formatAgeDays(debutSummary.avgAgeDays)}`,
                filters: 'applied',
              },
              { value: formatNumber(debutSummary.goals), label: 'Gole w debiucie', title: 'Gole debiutantów w meczu debiutu', filters: 'applied' },
            ]
          : activeTab === 'penalties' && listView === 'extratime'
            ? [
                { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy, którzy grali w dogrywce (z uwzględnieniem filtrów)', filters: 'applied' },
                { value: formatNumber(extraTimeMatches), label: 'Dogrywki', title: 'Mecze z dogrywką, w których grali zawodnicy z listy (każdy mecz raz)', filters: 'applied' },
                { value: formatNumber(sumOf('etGoals')), label: 'Gole w dogr.', title: 'Gole zawodników z listy w dogrywkach', filters: 'applied' },
              ]
          : activeTab === 'penalties'
            ? [
                { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Wykonawcy karnych na liście', filters: 'applied' },
                {
                  value: formatNumber(sumOf(listView === 'shootout' ? 'soTaken' : 'penTaken')),
                  label: 'Karne',
                  title: listView === 'shootout' ? 'Karne wykonane w seriach rzutów karnych' : 'Karne wykonane w meczu',
                  filters: 'applied',
                },
                {
                  value: formatNumber(sumOf(listView === 'shootout' ? 'soScored' : 'penGoals')),
                  label: listView === 'shootout' ? 'Strzelone' : 'Gole',
                  title: listView === 'shootout' ? 'Karne strzelone w seriach' : 'Gole z karnych',
                  filters: 'applied',
                },
              ]
          : activeTab === 'keepers'
            ? listView === 'all'
              ? [
                  { value: formatNumber(listSummary.players), label: 'Bramkarze', title: 'Bramkarze na liście (co najmniej jeden występ w bramce)', filters: 'applied' },
                  { value: formatNumber(sumOf('gkConceded')), label: 'Puszczone', title: 'Puszczone gole bramkarzy z listy', filters: 'applied' },
                  { value: formatNumber(sumOf('cleanSheets')), label: 'Czyste konta', title: 'Czyste konta bramkarzy z listy', filters: 'applied' },
                ]
              : [
                  { value: formatNumber(listSummary.players), label: 'Bramkarze', title: 'Bramkarze na liście', filters: 'applied' },
                  {
                    value: formatNumber(sumOf(listView === 'gkshootout' ? 'gkSoFaced' : 'gkPenFaced')),
                    label: 'Karne',
                    title: listView === 'gkshootout' ? 'Karne przeciwnika w seriach rzutów karnych' : 'Karne przeciwnika w meczu',
                    filters: 'applied',
                  },
                  {
                    value: formatNumber(sumOf(listView === 'gkshootout' ? 'gkSoSaved' : 'gkPenSaved')),
                    label: 'Obronione',
                    title: 'Karne obronione przez bramkarzy z listy',
                    filters: 'applied',
                  },
                ]
          : activeTab === 'goals' && multiStats
            ? multiStats
          : activeTab === 'goals' && fastestStats
            ? fastestStats
          : activeTab === 'goals' && duetStats
            ? duetStats
          : activeTab === 'goals' && listView === 'owngoals'
            ? [
                { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy z co najmniej jednym samobójem', filters: 'applied' },
                { value: formatNumber(listSummary.matchCount), label: 'Mecze', title: 'Mecze reprezentacji z udziałem zawodników z listy', filters: 'applied' },
                { value: formatNumber(sumOf('ownGoals')), label: 'Samobójcze', title: ui.mode === 'poland' ? 'Gole samobójcze zawodników Polski' : 'Gole samobójcze rywali (dla Polski)', filters: 'applied' },
              ]
          : activeTab === 'goals' && listView === 'subgoals' && goalSplit
            ? [
                { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy z co najmniej jednym wejściem z ławki (z uwzględnieniem filtrów)', filters: 'applied' },
                { value: formatNumber(goalSplit.subs), label: 'Gole z ławki', title: 'Gole strzelone po wejściu z ławki (także z karnych; bez samobójczych)', filters: 'applied' },
                {
                  value: goalSplit.starters + goalSplit.subs > 0 ? `${Math.round((100 * goalSplit.subs) / (goalSplit.starters + goalSplit.subs))}%` : '–',
                  // Czyta się razem z liczbą: „16% wszystkich goli” (podpis „% goli z ławki” dawał podwójny procent).
                  label: 'Wszystkich goli',
                  title: `Jaka część goli Polski padła po wejściu z ławki: ${formatNumber(goalSplit.subs)} z ${formatNumber(goalSplit.starters + goalSplit.subs)} (gole wszystkich zawodników w zakresie filtrów; bez samobójczych)`,
                  filters: 'applied',
                },
              ]
          : (activeTab === 'goals' && listView === 'nogoal')
            ? [
                { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy na liście — bez gola, co najmniej jeden występ', filters: 'applied' },
                { value: formatNumber(listSummary.matchCount), label: 'Mecze', title: 'Mecze reprezentacji z udziałem zawodników z listy', filters: 'applied' },
                { value: formatNumber(listSummary.appearances), label: 'Występy', title: 'Występy zawodników z listy (razem) — wszystkie bez gola', filters: 'applied' },
              ]
          : activeTab === 'goals'
            ? [
                {
                  value: formatNumber(listSummary.scorers),
                  label: 'Strzelcy',
                  title: ui.mode === 'rivals'
                    ? 'Zawodnicy z listy z co najmniej jednym golem przeciw Polsce (bez samobójczych)'
                    : 'Zawodnicy z listy z co najmniej jednym golem (bez samobójczych)',
                  filters: 'applied',
                },
                goalsStat,
                {
                  value: goalsAverage ? (goalsAverage.goals / goalsAverage.matches).toFixed(2).replace('.', ',') : '–',
                  label: 'Średnia na mecz',
                  title: `${ui.mode === 'rivals' ? 'Gole rywali przeciw Polsce' : 'Gole Polski'} na mecz — z samobójami, z dogrywką, bez serii rzutów karnych${goalsAverage ? ` (${formatNumber(goalsAverage.goals)} ${pluralPl(goalsAverage.goals, 'gol', 'gole', 'goli')} w ${formatNumber(goalsAverage.matches)} ${pluralPl(goalsAverage.matches, 'meczu', 'meczach', 'meczach')})` : ''}`,
                  filters: 'applied',
                },
              ]
          : activeTab === 'cards' && listView === 'noyellow'
            ? [
                { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: `Zawodnicy na liście — bez żółtej kartki, co najmniej jeden występ. ${CARDS_SINCE_NOTE}`, filters: 'applied' },
                { value: formatNumber(listSummary.matchCount), label: 'Mecze', title: `Mecze reprezentacji z udziałem zawodników z listy. ${CARDS_SINCE_NOTE}`, filters: 'applied' },
                { value: formatNumber(listSummary.appearances), label: 'Występy', title: `Występy zawodników z listy (razem) — wszystkie bez żółtej kartki. ${CARDS_SINCE_NOTE}`, filters: 'applied' },
              ]
          : activeTab === 'cards'
            ? [
                { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: `Zawodnicy na liście (z co najmniej jedną kartką). ${CARDS_SINCE_NOTE}`, filters: 'applied' },
                { value: formatNumber(listSummary.yellow), label: 'Żółte', title: 'Żółte kartki zawodników z listy (także druga żółta)', filters: 'applied' },
                { value: formatNumber(listSummary.red), label: 'Czerwone', title: 'Czerwone kartki zawodników z listy', filters: 'applied' },
              ]
            : listView === 'span'
              ? [
                  { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy z co najmniej jednym meczem (z uwzględnieniem filtrów)', filters: 'applied' },
                  { value: spanRecord.longest, label: 'Najdłuższa', title: `Najdłuższa rozpiętość: ${spanRecord.title}`, filters: 'applied' },
                  { value: spanRecord.average, label: 'Średnia', title: 'Średnia rozpiętość zawodników z co najmniej dwoma meczami', filters: 'applied' },
                ]
            : extremesView
              ? [
                  { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy, którzy choć raz byli najmłodszym albo najstarszym zawodnikiem Polski w meczu (z uwzględnieniem filtrów)', filters: 'applied' },
                  { value: youngestRecord.value, label: 'Najczęściej najmłodszy', title: `Najwięcej meczów jako najmłodszy: ${youngestRecord.title}`, filters: 'applied' },
                  { value: oldestRecord.value, label: 'Najczęściej najstarszy', title: `Najwięcej meczów jako najstarszy: ${oldestRecord.title}`, filters: 'applied' },
                ]
            : activeTab === 'age'
              ? [
                  { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy na liście (z uwzględnieniem filtrów); bez daty urodzenia — na końcu listy', filters: 'applied' },
                  { value: youngest.value, label: 'Najmłodszy', title: `Najmłodszy ${recordWord}: ${youngest.title}`, filters: 'applied' },
                  { value: oldest.value, label: 'Najstarszy', title: `Najstarszy ${recordWord}: ${oldest.title}`, filters: 'applied' },
                ]
            : activeTab === 'general' && listView === 'opponents' && opponentsSummary
              ? [
                  { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy z co najmniej jednym występem (z uwzględnieniem filtrów)', filters: 'applied' },
                  {
                    value: formatNumber(opponentsSummary.opponents),
                    label: 'Przeciwnicy',
                    title: 'Przeciwnicy (reprezentacje), z którymi zagrał co najmniej jeden zawodnik z listy — dawne państwa u następcy, jak na karcie Rywale',
                    filters: 'applied',
                  },
                  {
                    value: opponentsSummary.perPlayer !== null ? opponentsSummary.perPlayer.toFixed(1).replace('.', ',') : '–',
                    label: 'Przeciwnicy na zawodnika',
                    title: 'Z iloma przeciwnikami zagrał średnio zawodnik z listy',
                    filters: 'applied',
                  },
                ]
            : activeTab === 'general' && listView === 'alsoCoach'
              ? [
                  {
                    value: formatNumber(listSummary.players),
                    label: 'Zawodnicy',
                    title: `Zawodnicy, którzy byli też trenerami ${ui.mode === 'rivals' ? 'rywali Polski' : 'reprezentacji Polski'} — z co najmniej jednym występem w zakresie filtrów`,
                    filters: 'applied',
                  },
                  { value: formatNumber(sumOf('appearances')), label: 'Mecze jako piłkarz', title: 'Mecze zawodników z listy jako piłkarzy (razem, w zakresie filtrów)', filters: 'applied' },
                  { value: formatNumber(sumOf('coachMatches')), label: 'Mecze jako trener', title: 'Mecze zawodników z listy jako trenerów (razem, w zakresie filtrów)', filters: 'applied' },
                ]
            : activeTab === 'general' && listView === 'balance'
              ? [
                  { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy z co najmniej jednym występem (z uwzględnieniem filtrów)', filters: 'applied' },
                  matchesStat,
                  {
                    value: teamBalance.decided > 0 ? ((teamBalance.wins * 3 + teamBalance.draws) / teamBalance.decided).toFixed(2).replace('.', ',') : '–',
                    label: 'Pkt/mecz',
                    title: `Średnia punktów na mecz ${ui.mode === 'rivals' ? 'rywali w meczach z Polską' : 'Polski'}${teamScope ? ' (mecze w zakresie filtrów, jak na karcie Mecze)' : ' (mecze zawodników z listy)'}: ${teamBalance.wins}-${teamBalance.draws}-${teamBalance.losses}`,
                    filters: 'applied',
                  },
                ]
            : listView === 'zero'
              ? [
                  { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy bez występu — byli w kadrze meczowej (na ławce)', filters: 'applied' },
                  { value: formatNumber(listSummary.keepers), label: 'Bramkarze', title: 'Bramkarze wśród zawodników bez występu (pozycja zapisana przy meczu na ławce)', filters: 'applied' },
                  {
                    value: formatNumber(listSummary.outfield),
                    label: 'Z pola',
                    title: `Zawodnicy z pola wśród zawodników bez występu${listSummary.players - listSummary.keepers - listSummary.outfield > 0 ? ` (bez pozycji w danych: ${formatNumber(listSummary.players - listSummary.keepers - listSummary.outfield)})` : ''}`,
                    filters: 'applied',
                  },
                ]
              : activeTab === 'apps' && listView === 'comebacks'
                ? [
                    { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy, którzy wrócili do gry w kadrze po co najmniej roku przerwy', filters: 'applied' },
                    { value: formatNumber(comebackRecord.count), label: 'Powroty', title: comebackCountTitle, filters: 'applied' },
                    { value: comebackRecord.longest, label: 'Najdłuższa', title: `Najdłuższa przerwa: ${comebackRecord.title}`, filters: 'applied' },
                  ]
              : activeTab === 'apps' && listView === 'starting'
                ? [
                    { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy z co najmniej jednym meczem w pierwszym składzie', filters: 'applied' },
                    { value: formatNumber(sumOf('starts')), label: '1. skład', title: 'Mecze w pierwszym składzie zawodników z listy (razem)', filters: 'applied' },
                    { value: formatNumber(sumOf('fullMatches')), label: 'Pełne', title: 'Pełne mecze zawodników z listy (razem)', filters: 'applied' },
                  ]
              : activeTab === 'apps' && listView === 'subs'
                ? [
                    { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy, którzy wchodzili z ławki albo siedzieli na ławce', filters: 'applied' },
                    { value: formatNumber(sumOf('subIn')), label: 'Z ławki', title: 'Wejścia z ławki zawodników z listy (razem)', filters: 'applied' },
                    { value: formatNumber(sumOf('bench')), label: 'W kadrze', title: 'Mecze w kadrze meczowej bez wejścia na boisko zawodników z listy (razem)', filters: 'applied' },
                  ]
              : activeTab === 'apps' && listView === 'captaincy'
                ? [
                    { value: formatNumber(listSummary.players), label: 'Kapitanowie', title: 'Zawodnicy, którzy grali z opaską kapitana', filters: 'applied' },
                    { value: formatNumber(sumOf('captain')), label: 'Z opaską', title: 'Mecze z opaską kapitana zawodników z listy (razem)', filters: 'applied' },
                    { value: formatNumber(sumOf('captainGoals')), label: 'Gole', title: 'Gole w meczach z opaską kapitana', filters: 'applied' },
                  ]
              : activeTab === 'apps'
                ? [
                    { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy na liście (z co najmniej jednym występem)', filters: 'applied' },
                    matchesStat,
                    { value: formatNumber(listSummary.appearances), label: 'Występy', title: 'Występy zawodników z listy (razem)', filters: 'applied' },
                  ]
              : [
                {
                  value: formatNumber(listSummary.players),
                  label: 'Zawodnicy',
                  title: listSummary.benchOnly > 0
                    ? `Zawodnicy na liście — w tym ${formatNumber(listSummary.benchOnly)} bez występu (tylko na ławce)`
                    : 'Zawodnicy na liście',
                  filters: 'applied',
                },
                matchesStat,
                goalsStat,
              ]
      }
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: nazwisko…" ariaLabel="Szukaj zawodnika" />

          <KvClearFiltersButton count={activeFilterCount} onClick={clearFilters} />

          <MatchFiltersPanel
            state={filters}
            options={filterOptions}
            onChange={(patch) => update(patch)}
            onVenueSelect={selectVenue}
            periodTitle={activeTab === 'debuts' && debutListView ? endText.period : activeTab === 'debuts' ? 'Okres (rok debiutu)' : 'Okres'}
            periodPinned={<KvDecadesToggle meaning={decadesMeaning} disabledReason={decadesReason} />}
            opponentTitle={ui.mode === 'rivals' ? 'Reprezentacja' : 'Rywal'}
            extraSections={
              <FilterPanelSection
                id="status"
                title="Status"
                summary={[ui.status === 'active' ? 'tylko aktywni' : null, ui.mark ? 'wyróżnieni aktywni' : null].filter(Boolean).join(', ')}
                active={statusApplies}
                onClear={() => update({ status: 'all' })}
                forceOpen={ui.mark && !lastMatchView}
                disabledReason={lastMatchView ? 'Pożegnania: tylko zawodnicy, którzy zakończyli karierę piłkarską (nieaktywni)' : undefined}
                primary={
                  <div className="flex gap-1">
                    <FilterChip grow active={ui.status === 'all'} onClick={() => update({ status: 'all' })}>Wszyscy zawodnicy</FilterChip>
                    <FilterChip grow active={ui.status === 'active'} onClick={() => update({ status: 'active' })} title="Tylko osoby oznaczone w bazie jako aktywne">Tylko aktywni</FilterChip>
                  </div>
                }
              >
                <label className="flex cursor-pointer items-center gap-2 px-0.5" {...infoTooltip('Zielona ramka przy osobach oznaczonych w bazie jako aktywne — lista się nie zmienia', undefined, null)}>
                  <input type="checkbox" checked={ui.mark} onChange={(event) => update({ mark: event.target.checked })} className="h-4 w-4 accent-[var(--kv-green-bright)]" />
                  <span className="text-[13px] font-semibold">Wyróżnij aktywnych na liście</span>
                </label>
              </FilterPanelSection>
            }
          />
        </>
      }
      tabs={tabs}
      activeTab={activeTab}
      tabsAriaLabel="Zakładki karty piłkarzy"
      activeFilterCount={activeFilterCount}
      onTabChange={(tab) => {
        setExpandedPlayerId(null)
        // Widok niedostępny na nowej zakładce albo widok szczególny („0”, „Bez gola”, „Seria karnych”…) — wraca do
        // „Wszyscy” (w Karnych „W meczu”, w Bramkarzach „Ogólne”).
        update({ tab, sort: null, dir: 'desc', show: null, keepers: 'all', as: 'table', mshow: null, cshow: null, mgroup: 'match', mcount: 'all', msub: false, fgoals: DEFAULT_FASTEST_TARGET, dview: 'scorer', dmin: 'all', omeasure: 'goal', ...(viewAllowed(ui.listView, tab, ui.mode) && !SPECIAL_VIEWS.includes(ui.listView) ? {} : { listView: 'all' as const }) }, true)
      }}
    >
      {/* Pasek widoku na każdej zakładce: sposób ułożenia listy — zawsze w tym samym miejscu, także przy braku wyników
          (później także Tabela / Wykres / Mapa). */}
      {activeTab !== 'debuts' ? (
        <KvViewBar<ListView>
          ariaLabel="Pokaż — lista zawodników"
          // Ikonki form tylko w widokach, w których jest wybór (wykres, mapa); w pozostałych — bez przełącznika.
          presentation={appsChartView || birthMapTab || subGoalsView || ageChartView || opponentsView ? (
            <KvPresentationSwitch
              active={presentation}
              options={[
                ...(appsChartView ? [{ key: 'chart' as const, title: listView === 'span' ? SPAN_CHART_TITLE : APPS_CHART_TITLE }] : []),
                ...(subGoalsView ? [{ key: 'chart' as const, title: SUB_GOALS_CHART_TITLE }] : []),
                ...(ageChartView ? [{ key: 'chart' as const, title: AGE_GOALS_CHART_TITLE }] : []),
                ...(opponentsView ? [{ key: 'chart' as const, title: OPPONENTS_CHART_TITLE }] : []),
                ...(birthMapTab ? [{ key: 'map' as const, title: BIRTH_MAP_TITLE }] : []),
              ]}
              onChange={(next) => update({ as: next === 'map' ? 'map' : next === 'chart' ? 'chart' : 'table', cshow: null, mshow: null, line: false })}
            />
          ) : undefined}
          // Przełączniki („>1”, „W polu”… — pola wyboru) łączą się z każdym widokiem: „Wszyscy” świeci się także
          // przy nich i ich nie wyłącza (2026-12-08; wcześniej gasło i działało jak „wyczyść przełączniki”).
          // Widoki „2+” — jeden przycisk („2+ w meczu”) świeci się przy każdym z trzech.
          active={multiView ? 'goals2' : listView}
          onChange={(view) => {
            // „2+ w meczu” w widoku „2+” — bez zmian (Gole / Asysty / Punkty wybiera drugi pasek).
            if (multiView && isMultiView(view)) return
            // „0”: od razu kolejność wg ławki; „Bez żółtej” / „Bez gola”: wg występów (domyślna). Wyjście z nich —
            // kolejność domyślna.
            // Widoki „2+”: układ (Wg meczów / Wg piłkarzy) przechodzi między nimi, przycisk liczby — od nowa.
            // Nowy widok zaczyna się od tabeli (zasada serwisu, decyzja użytkownika 2026-12-16 po uwagach testerów);
            // wykres albo mapa — po kliknięciu ikonki, w trybie na start.
            const multi = {
              mgroup: isMultiView(view) ? ui.mgroup : ('match' as const),
              mcount: 'all' as const,
              // „Z ławki” zostaje między widokami „2+”; poza nimi — wyłączony.
              msub: isMultiView(view) ? ui.msub : false,
              // Najszybciej — próg od nowa (10 goli); Duety — od Strzelca i asystenta, bez progu.
              fgoals: DEFAULT_FASTEST_TARGET,
              dview: 'scorer' as const,
              dmin: 'all' as const,
              omeasure: 'goal' as const,
              as: 'table' as const,
              cshow: null,
              mshow: null,
            }
            setExpandedPlayerId(null)
            if (view === 'zero') update({ listView: 'zero', sort: 'bench', dir: 'desc', show: null, ...multi })
            else if (SPECIAL_VIEWS.includes(view) || SPECIAL_VIEWS.includes(listView)) update({ listView: view, sort: null, dir: 'desc', show: null, ...multi })
            else update({ listView: view, ...multi })
          }}
          options={viewOptions}
          toggles={[...thresholdToggles, ...(ui.mode === 'rivals'
            ? []
            : activeTab === 'goals' && !multiView && !fastestView && !duetsView
              ? [
                  {
                    key: 'outfield',
                    label: KEEPERS_LABELS.outfield,
                    title: 'Tylko mecze zagrane w polu — bez występów w bramce (pozycja w meczu). Łączy się z każdym wyborem w „Pokaż”.',
                    active: ui.keepers === 'outfield',
                    onToggle: () => update({ keepers: ui.keepers === 'outfield' ? 'all' : 'outfield' }),
                  },
                  {
                    key: 'only',
                    label: KEEPERS_LABELS.only,
                    title: 'Tylko mecze zagrane w bramce (pozycja w meczu). Łączy się z każdym wyborem w „Pokaż”.',
                    active: ui.keepers === 'only',
                    onToggle: () => update({ keepers: ui.keepers === 'only' ? 'all' : 'only' }),
                  },
                ]
              : [])]}
        />
      ) : null}
      {multiView ? (
        <>
          {/* Widoki „2+”: co liczyć (Gole / Asysty / Punkty) i przyciski liczby — pasek pod „Pokaż”, podpisany nazwą
              przycisku; zmiana — przycisk liczby zostaje (poza „Klasyczne” spoza Goli), kolejność od nowa. */}
          <KvViewBar<MultiView>
            label={MULTI_VIEW_LABEL}
            ariaLabel={`${MULTI_VIEW_LABEL} — co liczyć`}
            active={multiView}
            onChange={(view) => {
              if (view === multiView) return
              setExpandedPlayerId(null)
              update({ listView: view, sort: null, dir: 'desc', show: null, mshow: null, ...(ui.mcount === 'classic' && view !== 'goals2' ? { mcount: 'all' as const } : {}) })
            }}
            options={MULTI_MEASURE_BAR}
            toggles={multiToggles}
          />
          {/* Układ tabeli — „W tabeli” (jak Mecze → Wg lat / Wg rozgrywek): wiersz = mecz zawodnika albo piłkarz. */}
          <KvViewBar<MultiGrouping>
            label="W tabeli"
            ariaLabel="W tabeli — wiersz to mecz albo piłkarz"
            active={multiGrouping}
            onChange={(mgroup) => {
              setExpandedPlayerId(null)
              update({ mgroup, sort: null, dir: 'desc', show: null })
            }}
            options={[
              { key: 'match', label: 'Mecze', title: `Lista meczów: jeden wiersz = jeden mecz zawodnika ${multiScopeText(multiView, 'all')} — liczba, mecz, wiek w dniu meczu` },
              { key: 'player', label: 'Piłkarze', title: `Ranking: ile meczów ${multiScopeText(multiView, 'all')} miał zawodnik — razem i według liczby` },
            ]}
          />
        </>
      ) : null}
      {fastestView ? (
        // Najszybciej: do którego gola — pasek pod „Pokaż”, podpisany nazwą widoku (jak widoki „2+”).
        <KvViewBar<FastestKey>
          label={LIST_VIEW_LABELS.fastest}
          ariaLabel="Najszybsi — do którego gola"
          active={`${fastestTarget}`}
          onChange={(next) => {
            const target = Number(next)
            if (!isFastestTarget(target)) return
            setExpandedPlayerId(null)
            update({ fgoals: target })
          }}
          options={FASTEST_BAR}
        />
      ) : null}
      {duetsView ? (
        // Duety: Kto komu (strzelec i asystent) albo Razem — pasek pod „Pokaż”, podpisany nazwą widoku (jak Najszybsi); progi goli
        // łączą się z oboma.
        <KvViewBar<DuetView>
          label={LIST_VIEW_LABELS.duets}
          ariaLabel="Duety — kto komu podał albo razem"
          active={ui.dview}
          onChange={(dview) => {
            if (dview === ui.dview) return
            setExpandedPlayerId(null)
            update({ dview, sort: null, dir: 'desc', show: null })
          }}
          options={DUET_BAR}
          toggles={(['gt1', 'gt3'] as const).map((key) => ({
            key,
            label: DUET_MIN_LABELS[key],
            title: `Tylko ${pairView ? 'pary' : 'duety'} z więcej niż ${DUET_MIN_GOALS[key] === 1 ? '1 golem' : `${DUET_MIN_GOALS[key]} golami`} (z uwzględnieniem filtrów). Łączy się z oboma widokami.`,
            active: ui.dmin === key,
            onToggle: () => update({ dmin: ui.dmin === key ? 'all' : key }),
          }))}
        />
      ) : null}
      {opponentsView ? (
        // Przeciwnicy: co liczyć — pasek pod „Pokaż”, podpisany nazwą widoku (jak Duety); przy wykresie ta sama belka
        // jako „Na wykresie” (wybór zmienia wykres). Zmiana — kolumny w tych samych miejscach, kolejność zostaje.
        <KvViewBar<OpponentMeasure>
          label={presentation === 'chart' ? 'Na wykresie' : LIST_VIEW_LABELS.opponents}
          ariaLabel={presentation === 'chart' ? 'Na wykresie — co pokazać' : 'Przeciwnicy — co liczyć'}
          active={opponentMeasure}
          onChange={(omeasure) => {
            if (omeasure !== opponentMeasure) update({ omeasure })
          }}
          options={OPPONENT_BAR}
        />
      ) : null}
      {activeTab !== 'debuts' && presentation === 'chart' && !opponentsView ? (
        <KvViewBar<ChartBarKey>
          label="Na wykresie"
          ariaLabel="Na wykresie — co pokazać"
          active={subGoalsView ? (ui.cshow === 'share' ? 'share' : 'goals') : ageChartView ? 'ageGoals' : listView === 'span' ? 'span' : 'brackets'}
          onChange={(next) => { if (subGoalsView) update({ cshow: next === 'share' ? 'share' : null }) }}
          options={subGoalsView ? SUB_GOALS_CHART_BAR : ageChartView ? AGE_GOALS_CHART_BAR : listView === 'span' ? SPAN_CHART_BAR : APPS_CHART_BAR}
          // Wiek: Słupki / Linia — ta sama zależność w dwóch formach.
          forms={ageChartView && ageGoalsChart ? {
            options: chartFormOptions(
              'gole na mecz z występów w danym wieku (pełne lata w dniu meczu; skrajne razem — poniżej 20, 35 i więcej)',
              `${ageGoalsOf} ${formatNumber(ageGoalsChart.size)} występów zawodników w najbliższym wieku (im dłuższa lista, tym więcej występów)`,
            ),
            active: ui.line ? 'line' : 'bars',
            onChange: (next) => update({ line: (next as ChartForm) === 'line' }),
          } : undefined}
        />
      ) : null}
      {activeTab !== 'debuts' && presentation === 'map' ? (
        <KvViewBar<MapShow>
          label="Na mapie"
          ariaLabel="Pokaż na mapie"
          active={mapShowKey}
          onChange={selectMapShow}
          options={mapShowOptions}
        />
      ) : null}
      {activeTab === 'debuts' ? (
        <KvViewBar
          ariaLabel="Pokaż — debiuty"
          active={ui.dgroup}
          // Nowy widok zaczyna się od tabeli (zasada serwisu, 2026-12-16) — także Wg lat ↔ Wg dekad.
          onChange={(dgroup) => update({ dgroup, as: 'table', cshow: null, dgoal: false })}
          // Wykres tylko Wg lat / Wg dekad; Debiuty, Wg meczu, Pożegnania — bez przełącznika.
          presentation={debutChartView ? (
            <KvPresentationSwitch
              active={presentation}
              options={[{ key: 'chart', title: DEBUT_CHART_TITLE }]}
              onChange={(next) => update({ as: next === 'chart' ? 'chart' : 'table', cshow: null, smooth: false })}
            />
          ) : undefined}
          options={[
            { key: 'none', label: DEBUT_VIEW_LABELS.none, title: 'Debiutanci: data debiutu, wiek, gole i kartki w debiucie, dorobek w kadrze' },
            { key: 'year', label: 'Wg lat', title: 'Debiutanci według roku debiutu' },
            { key: 'decade', label: 'Wg dekad', title: 'Debiutanci według dekady debiutu' },
            { key: 'match', label: 'Wg meczu', title: 'Mecze z debiutami — ilu debiutantów i ich gole' },
            {
              key: 'last',
              label: DEBUT_VIEW_LABELS.last,
              title: 'Pożegnania z kadrą: ostatni mecz w reprezentacji zawodników, którzy zakończyli karierę piłkarską (kto jeszcze gra w piłkę, może wrócić do kadry) — data, wiek, gole i kartki w tym meczu, dorobek w kadrze',
            },
          ]}
          // Pożegnania: „Z golem” — tylko ci, którzy w ostatnim meczu strzelili gola.
          toggles={lastMatchView ? [{
            key: 'dgoal',
            label: 'Z golem',
            title: 'Tylko zawodnicy, którzy w ostatnim meczu w kadrze strzelili gola (także z karnego; bez samobójczych)',
            active: ui.dgoal,
            onToggle: () => update({ dgoal: !ui.dgoal }),
          }] : undefined}
        />
      ) : null}
      {activeTab === 'debuts' && presentation === 'chart' ? (
        <KvViewBar<ChartBarKey>
          label="Na wykresie"
          ariaLabel="Na wykresie — co pokazać"
          active={ui.cshow === 'age' ? 'age' : 'count'}
          onChange={(next) => update({ cshow: next === 'age' ? 'age' : null })}
          options={DEBUT_CHART_BAR}
          toggles={debutSmoothAvailable ? [{ key: 'smooth', label: SMOOTH_LABEL, title: smoothToggleTitle('wiek debiutantów i ich liczba'), active: ui.smooth, onToggle: () => update({ smooth: !ui.smooth }) }] : undefined}
        />
      ) : null}

      {modeDataStatus !== 'ready' ? (
        <KvPanelMessage>
          {modeDataStatus === 'error'
            ? 'Nie udało się wczytać danych. Odśwież stronę.'
            : ui.mode === 'rivals' ? 'Wczytywanie rywali…' : 'Wczytywanie piłkarzy…'}
        </KvPanelMessage>
      ) : activeTab === 'debuts' ? (
        debuts.length === 0 ? (
          <KvPanelMessage>{lastMatchView ? 'Brak zawodników pasujących do filtrów.' : 'Brak debiutów pasujących do filtrów.'}</KvPanelMessage>
        ) : presentation === 'chart' && (ui.dgroup === 'year' || ui.dgroup === 'decade') ? (
          <DebutsChart grouping={ui.dgroup} groups={debutChartGroups} show={ui.cshow === 'age' ? 'age' : 'count'} onSelect={selectDebutPeriod} marks={ui.mode === 'poland' ? tournamentMarks : null} />
        ) : (
          <>
          <KvMobileSort
            options={debutSortOptions}
            active={debutSortKey}
            dir={debutSortDir}
            onSelect={(key) => {
              if (key !== debutSortKey) changeDebutSort(key)
            }}
            onToggleDir={() => changeDebutSort(debutSortKey)}
          />
          {decadesOn ? <KvDecadeLegend meaning={decadesMeaning} /> : null}
          <div className="kv-table-scroll kv-table-compact">
            <div className="md:min-w-[52rem]">
              <div className="kv-table-clip rounded-xl">
                <div className={`kv-bar kv-sticky-head flex ${KV_HEAD_HEIGHT} items-end rounded-t-xl pb-1.5 pl-1.5 pr-3 max-md:pr-2`}>{renderDebutHeader(debuts)}</div>
                <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">
                  {debutListView ? (
                    <>
                      {sortedDebuts.slice(0, visibleCount).map((entry, index) => renderDebutRow(entry, index))}
                      {debuts.length > visibleCount ? (
                        <div className="kv-row pb-3">
                          <KvShowMore remaining={debuts.length - visibleCount} onClick={() => setVisibleCount((count) => count + KV_PAGE_SIZE)} />
                        </div>
                      ) : null}
                    </>
                  ) : (
                    debutGroups.map((group) => (ui.dgroup === 'match' ? renderMatchGroup(group) : renderDebutGroup(group)))
                  )}
                </div>
              </div>
            </div>
          </div>
          </>
        )
      ) : alsoCoachView && !coaches ? (
        <KvPanelMessage>{coachesStatus === 'error' ? 'Nie udało się wczytać trenerów. Odśwież stronę.' : 'Wczytywanie trenerów…'}</KvPanelMessage>
      ) : duetsView ? (
        !summaries ? (
          <KvPanelMessage>{summariesStatus === 'error' ? 'Nie udało się wczytać przebiegu meczów. Odśwież stronę.' : 'Wczytywanie goli i asyst…'}</KvPanelMessage>
        ) : (pairView ? pairRanking : duetRanking).length === 0 ? (
          <KvPanelMessage>
            {duetMin !== 'all'
              ? `Brak ${pairView ? 'par' : 'duetów'} z więcej niż ${DUET_MIN_GOALS[duetMin] === 1 ? '1 golem' : `${DUET_MIN_GOALS[duetMin]} golami`} w zakresie filtrów.`
              : pairView ? 'Brak goli z podania partnera w zakresie filtrów.' : 'Brak goli z asystą w zakresie filtrów.'}
          </KvPanelMessage>
        ) : pairView ? (
          renderPairs()
        ) : (
          renderDuets()
        )
      ) : ranking.length === 0 ? (
        <KvPanelMessage>{multiView ? `Brak meczów ${multiScopeText(multiView, multiBucket, multiSub)} w zakresie filtrów.` : fastestView ? `Żaden zawodnik nie strzelił ${fastestTarget} goli w zakresie filtrów.` : activeTab === 'cards' && !anyCardMatch(catalog, allowed) ? NO_CARD_MATCHES_MESSAGE : 'Brak zawodników pasujących do filtrów.'}</KvPanelMessage>
      ) : presentation === 'chart' && ageChartView ? (
        renderAgeGoalsChart()
      ) : presentation === 'chart' && subGoalsView ? (
        <SubGoalsChart decades={goalSplit?.decades ?? []} show={ui.cshow === 'share' ? 'share' : 'goals'} />
      ) : presentation === 'chart' && opponentsView ? (
        <PlayerOpponentsChart
          rows={opponentChartRows}
          title={`Przeciwnicy ${OPPONENT_WORDS[opponentMeasure].part} i ${OPPONENT_WORDS[opponentMeasure].rest} — zawodnicy z największą liczbą przeciwników`}
          partLabel={OPPONENT_WORDS[opponentMeasure].part}
          restLabel={OPPONENT_WORDS[opponentMeasure].rest}
          note={`${opponentChartRows.length < OPPONENTS_CHART_SIZE ? 'Wszyscy zawodnicy z listy' : `${OPPONENTS_CHART_SIZE} zawodników z listy z największą liczbą przeciwników`} — od największej liczby przeciwników (przy równej — ${OPPONENT_WORDS[opponentMeasure].more}); filtry i przełączniki jak w tabeli.`}
          onSelect={selectCareerPlayer}
          ariaLabel={`Przeciwnicy ${OPPONENT_WORDS[opponentMeasure].part} i ${OPPONENT_WORDS[opponentMeasure].rest}`}
        />
      ) : presentation === 'chart' && listView === 'span' ? (
        <CareersChart players={careerPlayers} onSelect={selectCareerPlayer} />
      ) : presentation === 'chart' ? (
        <AppsBracketsChart players={bracketPlayers} />
      ) : presentation === 'map' ? (
        birthMap ? (
          <BirthMap map={birthMap} metric={mapMetric} basePath={basePath} />
        ) : (
          <KvPanelMessage>{birthplacesStatus === 'error' ? 'Nie udało się wczytać miejsc urodzenia. Odśwież stronę.' : 'Wczytywanie miejsc urodzenia…'}</KvPanelMessage>
        )
      ) : multiMatchList ? (
        renderMultiMatches()
      ) : (
        renderRanking()
      )}
    </KvCardLayout>
  )
}
