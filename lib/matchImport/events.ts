/**
 * Import meczu — etap 4 (2026-12-03): zdarzenia z pliku dopasowane do składu, który JEST W FORMULARZU
 * (nie do zapisanego). Przycisk „Wypełnij zdarzenia z pliku” w sekcji zdarzeń formularza: plik wczytany
 * raz w oknie importu, jedno „Zapisz” zapisuje składy i zdarzenia (saveMatchFull zapisuje składy przed zdarzeniami).
 *
 * Dopasowanie osoby: zdarzenie z pliku → linia zawodnika w pliku → wiersz formularza z tym kluczem importu
 * („line-<nr>”) → osoba w tym wierszu (także założona z ramki albo wybrana ręcznie). Nazwisko porównujemy
 * tylko dla wierszy bez klucza (dodanych ręcznie / zapisanych wcześniej).
 *
 * Konwencje bazy (API zdarzeń, migracje 023/027/044): zmiana — primary = SCHODZĄCY, secondary =
 * WCHODZĄCY (w pliku odwrotnie: Zawodnik = wchodzący); zejście bez zmiennika — secondary = null;
 * gol samobójczy — drużyna = beneficjent, primary = zawodnik przeciwnika; obroniony karny —
 * secondary = bramkarz przeciwnika; seria karnych — techniczna minuta 121.
 */

import { foldText, levenshtein, phoneticKey } from './normalize'
import type { ImportEvent, ImportEventType, ImportTeam } from './parse'

/** Okno importu → formularz: plik wczytany (zdarzenia, zawodnicy z pliku, drużyny meczu). */
export const MATCH_IMPORT_LOADED_EVENT = 'match:import-loaded'
/**
 * Formularz zdarzeń pyta formularze składów o bieżące wiersze: każdy formularz składu dopisuje swoje
 * wiersze do `detail.rows` (dispatchEvent jest synchroniczny — po nim lista jest kompletna).
 */
export const MATCH_IMPORT_SQUAD_REQUEST = 'match:import-squad-request'
export type SquadRequestDetail = { rows: FormSquadRow[] }
/** Formularz składu → formularz zdarzeń: skład się zmienił (ile osób w ramkach czeka na decyzję). */
export const MATCH_IMPORT_SQUAD_STATUS = 'match:import-squad-status'
export type SquadStatusDetail = { side: 'home' | 'away'; pending: number }

/** Wiersze składów obu drużyn z formularza (pusta lista, gdy formularzy składu nie ma). */
export function collectFormSquadRows(): FormSquadRow[] {
  const detail: SquadRequestDetail = { rows: [] }
  window.dispatchEvent(new CustomEvent<SquadRequestDetail>(MATCH_IMPORT_SQUAD_REQUEST, { detail }))
  return detail.rows
}

export type DbEventType =
  | 'GOAL'
  | 'OWN_GOAL'
  | 'PENALTY_GOAL'
  | 'YELLOW_CARD'
  | 'SECOND_YELLOW_CARD'
  | 'RED_CARD'
  | 'PENALTY_SHOOTOUT_SCORED'
  | 'PENALTY_SHOOTOUT_MISSED'
  | 'PENALTY_SHOOTOUT_SAVED'
  | 'MATCH_PENALTY_SAVED'
  | 'MATCH_PENALTY_MISSED'
  | 'SUBSTITUTION'

const TYPE_MAP: Record<ImportEventType, DbEventType> = {
  gol: 'GOAL',
  'gol karny': 'PENALTY_GOAL',
  'gol samobójczy': 'OWN_GOAL',
  'karny niewykorzystany': 'MATCH_PENALTY_MISSED',
  'karny obroniony': 'MATCH_PENALTY_SAVED',
  żółta: 'YELLOW_CARD',
  'druga żółta': 'SECOND_YELLOW_CARD',
  czerwona: 'RED_CARD',
  zmiana: 'SUBSTITUTION',
  'zejście bez zmiennika': 'SUBSTITUTION',
  'seria karnych gol': 'PENALTY_SHOOTOUT_SCORED',
  'seria karnych pudło': 'PENALTY_SHOOTOUT_MISSED',
  'seria karnych obroniony': 'PENALTY_SHOOTOUT_SAVED',
}

/** Zawodnik z pliku: linia (klucz wiersza importu) i nazwa, jakiej plik używa w zdarzeniach. */
export type FilePlayerRef = { line: number; team: ImportTeam; eventName: string }

/** Wiersz składu w formularzu (odpowiedź na MATCH_IMPORT_SQUAD_REQUEST). */
export type FormSquadRow = { side: 'home' | 'away'; importKey: string | null; personId: string; label: string; pending: boolean }

/** Paczka „plik wczytany” (MATCH_IMPORT_LOADED_EVENT). */
export type ImportLoadedDetail = {
  events: ImportEvent[]
  players: FilePlayerRef[]
  teams: { polandSide: 'home' | 'away'; polandTeamId: string; rivalTeamId: string }
}

/** Wiersz formularza zdarzeń (jak EventRow w MatchEventsForm). */
export type ImportEventRow = {
  minute: string
  minuteExtra: string
  eventType: DbEventType
  teamId: string
  primaryPersonId: string
  secondaryPersonId: string
}

export type EventPersonRef = { fileName: string; personId: string | null; label: string | null; problem: string | null }
export type PersonResolver = (fileName: string, team: ImportTeam) => EventPersonRef

export type EventPreview = {
  line: number
  minute: string
  team: ImportTeam
  type: ImportEventType
  player: EventPersonRef
  other: EventPersonRef | null
  ok: boolean
  row: ImportEventRow
}

/** Osoba z listy po nazwie z pliku: dokładnie (bez znaków diakrytycznych), potem podobnie (transkrypcja). */
export function findByName<T extends { label: string }>(fileName: string, list: readonly T[]): { item: T | null; problem: string | null } {
  const target = foldText(fileName)
  const exact = list.filter((p) => foldText(p.label.replace(/„[^”]*”/g, '')) === target || foldText(p.label) === target)
  if (exact.length === 1) return { item: exact[0], problem: null }
  if (exact.length > 1) return { item: null, problem: 'kilku zawodników o tej nazwie w składzie' }
  const key = phoneticKey(fileName)
  const similar = list.filter((p) => {
    const k = phoneticKey(p.label.replace(/„[^”]*”/g, ''))
    return k === key || levenshtein(k, key) <= 2
  })
  if (similar.length === 1) return { item: similar[0], problem: null }
  if (similar.length > 1) return { item: null, problem: 'kilku podobnych zawodników w składzie' }
  return { item: null, problem: 'nie ma w składzie formularza' }
}

/** Dopasowanie przez wiersze formularza: klucz wiersza importu, potem nazwa (wiersze dodane ręcznie). */
export function formResolver(
  players: readonly FilePlayerRef[],
  rows: readonly FormSquadRow[],
  teams: ImportLoadedDetail['teams']
): PersonResolver {
  const sideOf = (team: ImportTeam) => (team === 'Polska' ? teams.polandSide : teams.polandSide === 'home' ? 'away' : 'home')
  return (fileName, team) => {
    const side = sideOf(team)
    const filePlayer = players.find((p) => p.team === team && foldText(p.eventName) === foldText(fileName))
    const byKey = filePlayer ? rows.find((r) => r.side === side && r.importKey === `line-${filePlayer.line}`) : undefined
    if (byKey) {
      if (byKey.pending) return { fileName, personId: null, label: null, problem: 'osoba w ramce składu czeka na wybór lub dodanie' }
      if (!byKey.personId) return { fileName, personId: null, label: null, problem: 'wiersz składu jest pusty' }
      return { fileName, personId: byKey.personId, label: byKey.label, problem: null }
    }
    const { item, problem } = findByName(fileName, rows.filter((r) => r.side === side && r.personId && !r.pending))
    return { fileName, personId: item?.personId ?? null, label: item?.label ?? null, problem }
  }
}

export function buildEventRows(
  events: readonly ImportEvent[],
  resolve: PersonResolver,
  teamIds: { polska: string; rywal: string }
): { events: EventPreview[]; problems: number } {
  const opponent = (team: ImportTeam): ImportTeam => (team === 'Polska' ? 'Rywal' : 'Polska')

  const previews = events.map((event): EventPreview => {
    const eventType = TYPE_MAP[event.type]
    // Drużyna zawodnika: samobój — przeciwnik beneficjenta; reszta — drużyna zdarzenia.
    const player = resolve(event.player, event.type === 'gol samobójczy' ? opponent(event.team) : event.team)
    let other: EventPersonRef | null = null
    if (event.other && event.other !== '?' && (event.type === 'gol' || event.type === 'zmiana' || event.type === 'karny obroniony')) {
      other = resolve(event.other, event.type === 'karny obroniony' ? opponent(event.team) : event.team)
    }
    // Zmiana: w pliku Zawodnik = wchodzący, Drugi = schodzący; w bazie primary = schodzący.
    const isSub = event.type === 'zmiana'
    const primary = isSub ? other : player
    const secondary = isSub ? player : event.type === 'zejście bez zmiennika' ? null : other
    const row: ImportEventRow = {
      minute: event.shootout ? '121' : event.minute === null ? '?' : String(event.minute),
      minuteExtra: event.minuteExtra !== null ? String(event.minuteExtra) : '',
      eventType,
      teamId: teamIds[event.team === 'Polska' ? 'polska' : 'rywal'],
      primaryPersonId: primary?.personId ?? '',
      secondaryPersonId: secondary?.personId ?? '',
    }
    const refs = [player, other].filter((r): r is EventPersonRef => r !== null)
    return {
      line: event.line,
      minute: event.shootout ? 'K' : event.minute === null ? '?' : `${event.minute}${event.minuteExtra !== null ? `+${event.minuteExtra}` : ''}`,
      team: event.team,
      type: event.type,
      player,
      other,
      ok: refs.every((r) => r.personId !== null) && (!isSub || other !== null),
      row,
    }
  })
  return { events: previews, problems: previews.filter((e) => !e.ok).length }
}
