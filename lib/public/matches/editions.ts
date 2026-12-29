// Edycje MŚ, ME i Ligi Narodów (migracja 101, decyzje użytkownika 2026-12-22).
//
// W bazie edycja to tylko rozgrywki + oficjalny rok (Euro 2020 = 2020, Liga Narodów 2024/25 = 2024); nazwy i skróty
// buduje ten moduł — te same skróty co `getCompetitionDisplay` (lib/matches/display.ts): MŚ, ME, LN.
// Jedna edycja MŚ / ME obejmuje eliminacje, baraże i turniej finałowy; w rotacji „w edycji” to dwie fazy
// (eliminacje z barażami / turniej), więc pierwszy mecz turnieju nie porównuje się z ostatnim meczem eliminacji.
// Liga Narodów ma jedną fazę (grupa, baraż o utrzymanie i turniej finałowy razem). Towarzyskie, Nieoficjalne
// i Igrzyska Olimpijskie są bez edycji (IO: dokumentacja „Igrzyska Olimpijskie”).

import type { CompetitionKey, StageKey } from '@/lib/public/matches/competition'
import { getCompetitionDisplay, getCompetitionLevelTooltip, shouldShowMatchLevel } from '@/lib/matches/display'

export type EditionCompetitionKey = 'WORLD_CUP' | 'EURO' | 'NATIONS_LEAGUE'
export type EditionPhase = 'QUALIFYING' | 'FINALS'

export type EditionMatch = {
  competitionKey: CompetitionKey
  stageKey: StageKey
  editionYear: number | null
}

const SHORT: Record<EditionCompetitionKey, string> = { WORLD_CUP: 'MŚ', EURO: 'ME', NATIONS_LEAGUE: 'LN' }
const FULL: Record<EditionCompetitionKey, string> = {
  WORLD_CUP: 'Mistrzostwa Świata',
  EURO: 'Mistrzostwa Europy',
  NATIONS_LEAGUE: 'Liga Narodów',
}
const GENITIVE: Record<EditionCompetitionKey, string> = {
  WORLD_CUP: 'Mistrzostw Świata',
  EURO: 'Mistrzostw Europy',
  NATIONS_LEAGUE: 'Ligi Narodów',
}

export function isEditionCompetition(key: CompetitionKey): key is EditionCompetitionKey {
  return key === 'WORLD_CUP' || key === 'EURO' || key === 'NATIONS_LEAGUE'
}

// „2024” albo dla Ligi Narodów „2024/25” (sezon jesień–wiosna).
export function editionYearText(key: EditionCompetitionKey, year: number): string {
  return key === 'NATIONS_LEAGUE' ? `${year}/${String(year + 1).slice(-2)}` : String(year)
}

// „ME 2024”, „MŚ 2022”, „LN 2024/25”; null = mecz bez edycji.
export function editionShortName(match: Pick<EditionMatch, 'competitionKey' | 'editionYear'>): string | null {
  const { competitionKey: key, editionYear: year } = match
  if (year == null || !isEditionCompetition(key)) return null
  return `${SHORT[key]} ${editionYearText(key, year)}`
}

// „Mistrzostwa Europy 2024”, „Liga Narodów 2024/25”.
export function editionFullName(match: Pick<EditionMatch, 'competitionKey' | 'editionYear'>): string | null {
  const { competitionKey: key, editionYear: year } = match
  if (year == null || !isEditionCompetition(key)) return null
  return `${FULL[key]} ${editionYearText(key, year)}`
}

// Dopełniacz do zdań („eliminacji Mistrzostw Europy 2024”).
export function editionGenitiveName(match: Pick<EditionMatch, 'competitionKey' | 'editionYear'>): string | null {
  const { competitionKey: key, editionYear: year } = match
  if (year == null || !isEditionCompetition(key)) return null
  return `${GENITIVE[key]} ${editionYearText(key, year)}`
}

// Faza edycji MŚ / ME: eliminacje i baraże albo turniej finałowy. Liga Narodów — zawsze jedna faza (FINALS).
export function editionPhase(match: Pick<EditionMatch, 'competitionKey' | 'stageKey'>): EditionPhase {
  if (match.competitionKey === 'NATIONS_LEAGUE') return 'FINALS'
  return match.stageKey === 'QUALIFIERS' || match.stageKey === 'PLAYOFFS' ? 'QUALIFYING' : 'FINALS'
}

// Granica rotacji „w edycji”: mecze z tym samym kluczem porównują się między sobą; null = mecz bez edycji
// (towarzyski, IO, nieoficjalny) — porównanie z poprzednim meczem, jak w rotacji mecz po meczu.
export function rotationEditionKey(match: EditionMatch): string | null {
  if (match.editionYear == null || !isEditionCompetition(match.competitionKey)) return null
  return `${match.competitionKey}:${match.editionYear}:${editionPhase(match)}`
}

// Opis fazy do dymków: „ME 2024 / eliminacje”, „ME 2024 / turniej”, „LN 2024/25”.
export function editionPhaseLabel(match: EditionMatch): string | null {
  const short = editionShortName(match)
  if (!short) return null
  if (match.competitionKey === 'NATIONS_LEAGUE') return short
  return `${short} / ${editionPhase(match) === 'QUALIFYING' ? 'eliminacje' : 'turniej'}`
}

// Rozgrywki w wierszu meczu (druga linijka, rozwinięcia, listy miejsc — decyzja użytkownika 2026-12-22): edycja z etapem
// („ME 2024 / Eliminacje”, „LN 2024/25 / Faza grupowa”), bez edycji — skrót jak dotąd („IO / Finał”, „Towarzyski”).
export type MatchCompetitionInput = EditionMatch & { competitionName: string; levelName: string | null }

export function matchCompetitionLabel(match: MatchCompetitionInput): string {
  const short = editionShortName(match) ?? getCompetitionDisplay(match.competitionName).label
  return shouldShowMatchLevel(match.competitionName, match.levelName) ? `${short} / ${match.levelName}` : short
}

// Rozgrywki meczu krótko — kolumna ok. 7 rem w liście kraju na mapie (Mecze, Rywale): MŚ / ME (turniej), eliminacje,
// baraże, Liga Narodów, towarzyski; inne — skrót (IO) albo nazwa.
export function matchCompetitionShort(match: { competitionKey: CompetitionKey; stageKey: StageKey; competitionName: string | null }): string {
  const key = match.competitionKey
  if (key === 'WORLD_CUP' || key === 'EURO') {
    const name = key === 'WORLD_CUP' ? 'MŚ' : 'ME'
    return match.stageKey === 'QUALIFIERS' ? `eliminacje ${name}` : match.stageKey === 'PLAYOFFS' ? `baraże ${name}` : name
  }
  if (key === 'NATIONS_LEAGUE') return match.stageKey === 'PLAYOFFS' ? 'baraże LN' : 'Liga Narodów'
  if (key === 'FRIENDLY') return 'towarzyski'
  return match.competitionName ? getCompetitionDisplay(match.competitionName).label : 'inne'
}

// Dymek: pełna nazwa edycji z etapem („Mistrzostwa Europy 2024 - Eliminacje”).
export function matchCompetitionTooltip(match: MatchCompetitionInput): string {
  return getCompetitionLevelTooltip(editionFullName(match) ?? match.competitionName, match.levelName)
}
