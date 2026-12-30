// Wspólny katalog meczów (get_public_match_catalog, migracja 063) i jego dekodowanie.
// Jeden obiekt PublicMatch na mecz; inne zbiory (np. występy piłkarzy) wskazują mecz numerem (idx),
// więc opis meczu jest pobierany i trzymany w pamięci tylko raz dla wszystkich kart.

import { mapCompetitionNameToFilterKey, mapLevelNameToStageKey, type CompetitionKey, type StageKey } from '@/lib/public/matches/competition'
import { abandonedNote } from '@/lib/matches/length'
import { stadiumNamesOn, type StadiumNamePeriod } from '@/lib/stadiums/stadiumName'

export type PublicMatchStatus = 'SCHEDULED' | 'FINISHED' | 'ABANDONED' | 'CANCELLED'
export type PublicResultType = 'REGULAR_TIME' | 'EXTRA_TIME' | 'PENALTIES' | 'EXTRA_TIME_AND_PENALTIES' | 'GOLDEN_GOAL' | 'WALKOVER'
export type PublicEditorialStatus = 'DRAFT' | 'PARTIAL' | 'COMPLETE' | 'VERIFIED'
export type Side = 0 | 1 | 2
export type VenueType = 'HOME' | 'AWAY' | 'NEUTRAL'

// [id, date, time, match_status, result_type, editorial_status, competitionIdx, levelIdx, homeTeamIdx, awayTeamIdx,
//  polandSide, home_goals, away_goals, home_shootout_goals, away_shootout_goals, walkoverWinnerSide,
//  cityIdx, stadiumIdx, venueCountryIdx, polandVenue, attendance, polandCoachNames, isStatsMatch,
//  opponentCountryIdx, opponentSuccessorIdx, opponentFederationIdx,   ← trzy od formatu 3 (070)
//  abandonedMinute,                                                   ← od formatu 5 (098)
//  editionYear]                                                       ← od formatu 6 (101)
export type MatchCatalogTuple = [
  string,
  string,
  string | null,
  string,
  string | null,
  string,
  number | null,
  number | null,
  number | null,
  number | null,
  number,
  number | null,
  number | null,
  number | null,
  number | null,
  number,
  number | null,
  number | null,
  number | null,
  number,
  number | null,
  string | null,
  boolean,
  (number | null)?,
  (number | null)?,
  (number | null)?,
  (number | null)?,
  (number | null)?,
]

// [name, short_name, valid_from, valid_to, note] — dawna nazwa stadionu z okresem (format 7, migracja 103).
export type CatalogStadiumPeriod = [string, string | null, string | null, string, string | null]

export type MatchCatalogDataset = {
  version: number
  // [id, name, fifa_code] — kod FIFA od formatu 2 (migracja 069); starsze odpowiedzi mają tylko [id, name].
  countries: Array<[string, string, (string | null)?]>
  // [short_name, full_name] — konfederacje rywali z dnia meczu (od formatu 3).
  federations?: Array<[string, string]>
  // [id, name, voivodeship, todayCountryIdx] — dwa ostatnie od formatu 4 (086): dzisiejsze województwo (null = poza
  // Polską albo nie wpisane) i dzisiejszy kraj miasta (numer w `countries`; kraj w krotce meczu jest z dnia meczu).
  // Od formatu 8 (108) na końcu latitude, longitude (null = brak współrzędnych) — mapa miast.
  cities: Array<[string, string, (string | null)?, (number | null)?, (number | null)?, (number | null)?]>
  // [id, name, short_name, periods] — dwa ostatnie od formatu 7 (103): krótka nazwa (null = pełna) i dawne nazwy
  // z okresami (null = brak); starsze odpowiedzi mają tylko [id, name].
  stadiums: Array<[string, string, (string | null)?, (CatalogStadiumPeriod[] | null)?]>
  teams: Array<[string, string | null]>
  competitions: string[]
  levels: string[]
  matches: MatchCatalogTuple[]
}

export type PublicMatch = {
  idx: number
  id: string
  date: string
  year: number
  time: string | null
  status: PublicMatchStatus
  resultType: PublicResultType | null
  editorialStatus: PublicEditorialStatus
  competitionName: string
  competitionKey: CompetitionKey
  levelName: string | null
  stageKey: StageKey
  homeTeamName: string
  awayTeamName: string
  homeFifa: string | null
  awayFifa: string | null
  // Strona Polski: 1 = gospodarz, 2 = gość, 0 = mecz bez Polski.
  polandSide: Side
  homeGoals: number | null
  awayGoals: number | null
  homeShootoutGoals: number | null
  awayShootoutGoals: number | null
  walkoverWinnerSide: Side
  // Jak dotychczasowe final_score / shootout_score z listy meczów.
  finalScore: string | null
  shootoutScore: string | null
  venueCountryId: string | null
  venueCountryName: string | null
  venueCountryFifa: string | null
  venueCityId: string | null
  venueCityName: string | null
  // Dzisiejsze województwo miasta meczu (np. 'Śląskie'; null = poza Polską albo nie wpisane; od formatu 4).
  venueVoivodeship: string | null
  // Współrzędne miasta meczu (od formatu 8; null = brak) — mapa miast.
  venueCityLat: number | null
  venueCityLon: number | null
  // Dzisiejszy kraj miasta meczu (Lipsk 1974 — Niemcy, nie NRD); bez danych — kraj z dnia meczu.
  venueTodayCountryName: string | null
  venueTodayCountryFifa: string | null
  venueStadiumId: string | null
  // Nazwa stadionu z dnia meczu (Népstadion w 1977 r.) i jej krótka wersja (bez krótkiej — pełna; od formatu 7) —
  // do wyświetlania meczu. Uwaga o obiekcie z tego okresu (np. stary Wembley).
  venueStadiumName: string | null
  venueStadiumShortName: string | null
  venueStadiumNote: string | null
  // Obecna nazwa stadionu i jej krótka wersja — do grupowania meczów według stadionu (listy, filtry).
  venueStadiumCurrentName: string | null
  venueStadiumCurrentShortName: string | null
  // Miejsce z perspektywy Polski (dla rywali odwrotnie — patrz venueTypeFor w filtrach).
  polandVenue: VenueType | null
  attendance: number | null
  polandCoach: string | null
  // Mecz liczony do statystyk (COMPLETE/VERIFIED i już nie zaplanowany).
  isStatsMatch: boolean
  // Rywal Polski jako kraj z dnia meczu (np. ZSRR); null = mecz bez Polski albo z klubem.
  opponentCountryId: string | null
  opponentCountryName: string | null
  opponentCountryFifa: string | null
  // Następca, do którego doliczane są mecze z tym krajem (ZSRR → Rosja); dla kraju bez następcy — on sam.
  opponentSuccessorId: string | null
  opponentSuccessorName: string | null
  opponentSuccessorFifa: string | null
  // Konfederacja rywala z dnia meczu (skrót, np. UEFA); null = poza konfederacjami albo brak danych.
  opponentFederation: string | null
  // Mecz przerwany, w którym zaliczono wynik z boiska: minuta przerwania (null = rozegrany do końca; od formatu 5).
  // Długość meczu i minuty gry — `matchRegularEnd` (lib/matches/length.ts).
  abandonedMinute: number | null
  // Rok edycji MŚ / ME / LN (Euro 2020 = 2020, LN 2024/25 = 2024; od formatu 6, migracja 101); null = mecz bez edycji.
  // Nazwy i faza — lib/public/matches/editions.ts.
  editionYear: number | null
}

const POLAND_VENUE: Array<VenueType | null> = [null, 'HOME', 'AWAY', 'NEUTRAL']

function asSide(value: number): Side {
  return value === 1 || value === 2 ? value : 0
}

function joinScore(a: number | null, b: number | null): string | null {
  return a === null || b === null ? null : `${a}:${b}`
}

function finalScoreOf(status: string, resultType: string | null, walkoverWinnerSide: Side, homeGoals: number | null, awayGoals: number | null): string | null {
  // Jak final_score w get_admin_matches_list (055): walkower ze zwycięzcą = 3:0 / 0:3, potem wynik meczu zakończonego.
  if (resultType === 'WALKOVER' && walkoverWinnerSide === 1) return '3:0'
  if (resultType === 'WALKOVER' && walkoverWinnerSide === 2) return '0:3'
  return status === 'FINISHED' ? joinScore(homeGoals, awayGoals) : null
}

const decodedCatalogs = new WeakMap<MatchCatalogDataset, PublicMatch[]>()

// Dekodowanie jest zapamiętane per obiekt zbioru — powrót na kartę nie dekoduje drugi raz.
export function decodeMatchCatalog(catalog: MatchCatalogDataset): PublicMatch[] {
  const cached = decodedCatalogs.get(catalog)
  if (cached) return cached

  const at = <T,>(list: T[], idx: number | null): T | null => (idx === null ? null : list[idx] ?? null)
  const stadiumPeriods = catalog.stadiums.map(([, , , periods]) => (periods ?? []).map(([name, shortName, validFrom, validTo, note]): StadiumNamePeriod => ({
    name,
    short_name: shortName,
    valid_from: validFrom,
    valid_to: validTo,
    note,
  })))
  const matches = catalog.matches.map((row, idx): PublicMatch => {
    const [
      id, date, time, status, resultType, editorialStatus, competitionIdx, levelIdx, homeTeamIdx, awayTeamIdx,
      polandSide, homeGoals, awayGoals, homeShootoutGoals, awayShootoutGoals, walkoverWinnerSide,
      cityIdx, stadiumIdx, venueCountryIdx, polandVenue, attendance, polandCoach, isStatsMatch,
      opponentCountryIdx = null, opponentSuccessorIdx = null, opponentFederationIdx = null, abandonedMinute = null, editionYear = null,
    ] = row
    const competitionName = at(catalog.competitions, competitionIdx) ?? ''
    const levelName = at(catalog.levels, levelIdx)
    const home = at(catalog.teams, homeTeamIdx)
    const away = at(catalog.teams, awayTeamIdx)
    const city = at(catalog.cities, cityIdx)
    const stadium = at(catalog.stadiums, stadiumIdx)
    const stadiumCurrent = stadium ? { name: stadium[1], shortName: stadium[2] ?? null } : null
    const stadiumOnDate = stadiumCurrent && stadiumIdx !== null ? stadiumNamesOn(stadiumCurrent, stadiumPeriods[stadiumIdx] ?? [], date) : null
    const venueCountry = at(catalog.countries, venueCountryIdx)
    const todayCountry = at(catalog.countries, city?.[3] ?? null) ?? venueCountry
    const opponentCountry = at(catalog.countries, opponentCountryIdx)
    const opponentSuccessor = at(catalog.countries, opponentSuccessorIdx) ?? opponentCountry
    const opponentFederation = at(catalog.federations ?? [], opponentFederationIdx)
    const winnerSide = asSide(walkoverWinnerSide)
    return {
      idx,
      id,
      date,
      year: Number(date.slice(0, 4)),
      time,
      status: status as PublicMatchStatus,
      resultType: resultType as PublicResultType | null,
      editorialStatus: editorialStatus as PublicEditorialStatus,
      competitionName,
      competitionKey: mapCompetitionNameToFilterKey(competitionName || null),
      levelName,
      stageKey: mapLevelNameToStageKey(levelName),
      homeTeamName: home?.[0] ?? '—',
      awayTeamName: away?.[0] ?? '—',
      homeFifa: home?.[1] ?? null,
      awayFifa: away?.[1] ?? null,
      polandSide: asSide(polandSide),
      homeGoals,
      awayGoals,
      homeShootoutGoals,
      awayShootoutGoals,
      walkoverWinnerSide: winnerSide,
      finalScore: finalScoreOf(status, resultType, winnerSide, homeGoals, awayGoals),
      shootoutScore: resultType === 'PENALTIES' || resultType === 'EXTRA_TIME_AND_PENALTIES'
        ? joinScore(homeShootoutGoals, awayShootoutGoals)
        : null,
      venueCountryId: venueCountry?.[0] ?? null,
      venueCountryName: venueCountry?.[1] ?? null,
      venueCountryFifa: venueCountry?.[2] ?? null,
      venueCityId: city?.[0] ?? null,
      venueCityName: city?.[1] ?? null,
      venueVoivodeship: city?.[2] ?? null,
      venueCityLat: city?.[4] ?? null,
      venueCityLon: city?.[5] ?? null,
      venueTodayCountryName: todayCountry?.[1] ?? null,
      venueTodayCountryFifa: todayCountry?.[2] ?? null,
      venueStadiumId: stadium?.[0] ?? null,
      venueStadiumName: stadiumOnDate?.name ?? null,
      venueStadiumShortName: stadiumOnDate?.shortName ?? null,
      venueStadiumNote: stadiumOnDate?.note ?? null,
      venueStadiumCurrentName: stadiumCurrent?.name ?? null,
      venueStadiumCurrentShortName: stadiumCurrent ? stadiumCurrent.shortName || stadiumCurrent.name : null,
      polandVenue: POLAND_VENUE[polandVenue] ?? null,
      attendance,
      polandCoach,
      isStatsMatch,
      opponentCountryId: opponentCountry?.[0] ?? null,
      opponentCountryName: opponentCountry?.[1] ?? null,
      opponentCountryFifa: opponentCountry?.[2] ?? null,
      opponentSuccessorId: opponentSuccessor?.[0] ?? null,
      opponentSuccessorName: opponentSuccessor?.[1] ?? null,
      opponentSuccessorFifa: opponentSuccessor?.[2] ?? null,
      opponentFederation: opponentFederation?.[0] ?? null,
      abandonedMinute,
      editionYear,
    }
  })
  decodedCatalogs.set(catalog, matches)
  return matches
}

// Gole drużyny z danej strony (1 = gospodarz, 2 = gość).
export function goalsOfSide(match: PublicMatch, side: Side): number {
  if (side === 1) return match.homeGoals ?? 0
  if (side === 2) return match.awayGoals ?? 0
  return 0
}

export function otherSide(side: Side): Side {
  return side === 1 ? 2 : side === 2 ? 1 : 0
}

// Wynik z perspektywy drużyny po stronie `side` (karne liczone jako remis — jak dotychczas).
export function outcomeForSide(match: PublicMatch, side: Side): 'W' | 'D' | 'L' | null {
  if (match.status !== 'FINISHED' || side === 0) return null
  if (match.resultType === 'PENALTIES' || match.resultType === 'EXTRA_TIME_AND_PENALTIES') return 'D'
  const goalsFor = goalsOfSide(match, side)
  const goalsAgainst = goalsOfSide(match, otherSide(side))
  if (goalsFor > goalsAgainst) return 'W'
  if (goalsFor < goalsAgainst) return 'L'
  return 'D'
}

// Dymek wyniku na listach: seria karnych, walkower, mecz przerwany (wynik z boiska); undefined — bez dymka.
export function scoreTooltip(match: PublicMatch): string | undefined {
  if (match.shootoutScore) return `Karne ${match.shootoutScore}`
  const abandoned = abandonedNote(match.abandonedMinute, match.resultType)
  if (abandoned) return abandoned
  if (match.resultType === 'WALKOVER') return 'Mecz zakończony walkowerem'
  return undefined
}

export function teamNameOfSide(match: PublicMatch, side: Side): string | null {
  if (side === 1) return match.homeTeamName
  if (side === 2) return match.awayTeamName
  return null
}

export function teamFifaOfSide(match: PublicMatch, side: Side): string | null {
  if (side === 1) return match.homeFifa
  if (side === 2) return match.awayFifa
  return null
}
