/**
 * Import meczu — etap 2b/3 (2026-12-03): z podglądu (`ImportPreview`) budujemy paczkę danych dla
 * formularza edycji meczu. Formularz (składy, trenerzy, sędzia, stadion) odbiera ją zdarzeniem
 * `MATCH_IMPORT_APPLY_EVENT` i ustawia swój stan — do bazy nic nie trafia przed „Zapisz”.
 *
 * Propozycje do założenia (osoba, miasto, klub, stadion) są tylko polskimi literami — konwencja bazy
 * („Döschner” → „Doschner”, „Sušić” → „Susić”); w ramkach widać pisownię z pliku.
 *
 * Osoby i kluby z bazy (✓) trafiają do wierszy od razu. Pozostałe („?” i „+”) dostają w wierszu
 * ramkę „do wyboru / do założenia”: kandydaci do kliknięcia albo okno „Dodaj osobę” / „Dodaj klub”
 * wypełnione danymi z pliku. Wycofanych pomijamy, kluby i osoby z „∅” zostają puste.
 */

import { foldText, toPolishLetters } from './normalize'
import type { Candidate, ClubPreview, ImportPreview, PersonPreview } from './match'

export const MATCH_IMPORT_APPLY_EVENT = 'match:import-apply'
export const MATCH_IMPORT_CLUB_CREATED_EVENT = 'match:import-club-created'

export type ImportPlayerPosition = 'GOALKEEPER' | 'DEFENDER' | 'MIDFIELDER' | 'ATTACKER'
export type ImportSquadRole = 'STARTING' | 'BENCH' | 'CALLED_UP'

/** Opcja osoby dla pól wyboru formularza (jak AdminMatchParticipantPersonOption). */
export type ImportPersonOption = { id: string; label: string; firstName: string; lastName: string; nickname: string; birth_date: string | null }

/** Dane z pliku do okna „Dodaj osobę” (nazwy już polskimi literami). */
export type PersonPrefill = {
  firstName: string
  lastName: string
  nickname: string
  birthDate: string
  /** Data śmierci ISO albo '' (żyje / nie wiadomo). */
  deathDate: string
  /** Miasto urodzenia z bazy (gdy dopasowane) albo nazwa i kraj nowego miasta. */
  birthCityId: string | null
  birthCityName: string | null
  birthCityCountry: string | null
  /** Województwo nowego miasta w Polsce (z sekcji [MIASTA]). */
  birthCityVoivodeship: string | null
  /** Link do artykułu o nowym mieście (z sekcji [MIASTA]) — okno „Nowe miasto” pobierze z niego współrzędne. */
  birthCityLink: string | null
  /** Kraj na liście krajów osoby: zawodnik — drużyna w meczu; trener i sędzia — null (okno podpowie kraj urodzenia;
   *  trener nie reprezentuje prowadzonej drużyny — np. Urugwajczyk prowadzący Kostarykę). */
  representedCountryId: string | null
  link: string | null
  notes: string[]
}

export type PendingPerson = {
  key: string
  mark: 'choose' | 'new'
  name: string
  birth: string | null
  birthPlace: string | null
  candidates: Array<{ option: ImportPersonOption; label: string; reason: string }>
  prefill: PersonPrefill
}

export type PendingClub = {
  /** Wspólny dla wszystkich wierszy z tym klubem — po założeniu klubu uzupełnią się naraz. */
  key: string
  mark: 'choose' | 'new'
  /** Nazwa z pliku (w ramce). */
  name: string
  /** Propozycje do okna „Dodaj klub” — polskimi literami. */
  proposedName: string
  proposedCityName: string | null
  cityVoivodeship: string | null
  cityLink: string | null
  cityName: string | null
  countryName: string | null
  cityId: string | null
  note: string | null
  candidates: Array<{ teamId: string; label: string; reason: string }>
  /** Identyfikator Wikidata z linku w pliku (tylko sprawdzony klub) — zapisuje się przy „Wybierz” i „Dodaj klub”. */
  wikidataId: string | null
}

export type ImportPersonSlot = {
  key: string
  personId: string | null
  option: ImportPersonOption | null
  pending: PendingPerson | null
}

export type ImportPlayerSlot = ImportPersonSlot & {
  squadRole: ImportSquadRole
  position: ImportPlayerPosition | ''
  clubTeamId: string | null
  clubLabel: string | null
  pendingClub: PendingClub | null
}

export type ImportTeamPayload = {
  players: ImportPlayerSlot[]
  coaches: ImportPersonSlot[]
  /** Klucz wiersza kapitana (`ImportPersonSlot.key`). */
  captainKey: string | null
}

export type ImportApplyPayload = {
  home: ImportTeamPayload
  away: ImportTeamPayload
  referee: ImportPersonSlot | null
  match: ImportPreview['apply']
}

export type ImportApplySummary = { found: number; pendingPeople: number; pendingClubs: number; skipped: number }

const POSITIONS: Record<string, ImportPlayerPosition> = { B: 'GOALKEEPER', O: 'DEFENDER', P: 'MIDFIELDER', N: 'ATTACKER' }
const ROLES: Record<string, ImportSquadRole> = { starting: 'STARTING', bench: 'BENCH', calledUp: 'CALLED_UP' }

const optionLabel = (p: { firstName: string | null; lastName: string | null; nickname: string | null }) => {
  const base = [p.firstName, p.lastName].filter(Boolean).join(' ')
  return p.nickname ? (base ? `${base} „${p.nickname}”` : p.nickname) : base
}

export function personOption(id: string, p: { firstName: string | null; lastName: string | null; nickname: string | null; birthDate: string | null }): ImportPersonOption {
  return {
    id,
    label: optionLabel(p),
    firstName: p.firstName ?? '',
    lastName: p.lastName ?? '',
    nickname: p.nickname ?? '',
    birth_date: p.birthDate,
  }
}

function personSlot(person: PersonPreview, representedCountryId: string | null): ImportPersonSlot {
  const key = `line-${person.line}`
  if (person.mark === 'found' && person.personId && person.dbPerson) {
    return { key, personId: person.personId, option: personOption(person.personId, person.dbPerson), pending: null }
  }
  const candidates = person.candidates
    .filter((c): c is Candidate & { person: NonNullable<Candidate['person']> } => Boolean(c.person))
    .map((c) => ({ option: personOption(c.id, c.person), label: c.label, reason: c.reason }))
  return {
    key,
    personId: null,
    option: null,
    pending: {
      key,
      mark: person.mark === 'choose' ? 'choose' : 'new',
      name: person.name,
      birth: person.birth,
      birthPlace: person.birthPlace.fileValue,
      candidates,
      prefill: {
        firstName: toPolishLetters(person.file.firstName ?? ''),
        lastName: toPolishLetters(person.file.lastName ?? ''),
        nickname: toPolishLetters(person.file.nickname ?? ''),
        birthDate: person.file.birthDate ?? '',
        deathDate: person.file.deathDate ?? '',
        // Miasto z bazy tylko przy pewnym dopasowaniu; „?” i nowe — nazwa i kraj do okna nowego miasta.
        birthCityId: person.birthPlace.mark === 'found' ? person.birthPlace.cityId : null,
        birthCityName: person.file.birthPlace ? toPolishLetters(person.file.birthPlace) : null,
        birthCityCountry: person.file.birthPlaceCountry,
        birthCityVoivodeship: person.file.birthPlaceVoivodeship,
        birthCityLink: person.file.birthPlaceLink,
        representedCountryId,
        link: person.link,
        notes: person.notes,
      },
    },
  }
}

function pendingClub(club: ClubPreview): PendingClub {
  return {
    key: `club-${foldText(club.fileValue ?? '')}`,
    mark: club.mark === 'choose' ? 'choose' : 'new',
    name: club.fileValue ?? '',
    proposedName: toPolishLetters(club.fileValue ?? ''),
    proposedCityName: club.city ? toPolishLetters(club.city) : null,
    cityVoivodeship: club.cityVoivodeship,
    cityLink: club.cityLink,
    cityName: club.city,
    countryName: club.country,
    cityId: club.cityId,
    note: club.note,
    candidates: club.candidates
      .filter((c): c is Candidate & { teamId: string } => Boolean(c.teamId))
      .map((c) => ({ teamId: c.teamId, label: c.label, reason: c.reason })),
    wikidataId: club.wikidata?.isClub ? club.wikidata.id : null,
  }
}

export function buildApplyPayload(preview: ImportPreview): { payload: ImportApplyPayload; summary: ImportApplySummary } {
  const { polandSide, polandCountryId, rivalCountryId } = preview.teams
  const sideOf = (team: string | null) => (team === 'Polska' ? polandSide : polandSide === 'home' ? 'away' : 'home')
  const countryOf = (team: string | null) => (team === 'Polska' ? polandCountryId : rivalCountryId)
  const clubsByName = new Map(preview.clubs.map((c) => [c.fileValue ?? '', c]))
  const summary: ImportApplySummary = { found: 0, pendingPeople: 0, pendingClubs: 0, skipped: 0 }
  const pendingClubKeys = new Set<string>()

  const team = (): ImportTeamPayload => ({ players: [], coaches: [], captainKey: null })
  const newStadium = preview.apply.newStadium
  const payload: ImportApplyPayload = {
    home: team(),
    away: team(),
    referee: null,
    match: {
      ...preview.apply,
      newStadium: newStadium ? { name: toPolishLetters(newStadium.name), city: newStadium.city ? toPolishLetters(newStadium.city) : null } : null,
    },
  }

  const count = (slot: ImportPersonSlot) => {
    if (slot.personId) summary.found += 1
    else summary.pendingPeople += 1
  }

  for (const player of preview.players) {
    if (player.section === 'withdrawn' || !player.section) {
      summary.skipped += 1
      continue
    }
    const slot = personSlot(player, countryOf(player.team))
    count(slot)
    const club = player.club?.fileValue ? clubsByName.get(player.club.fileValue) : undefined
    const clubFound = club && club.mark === 'found' && club.clubTeamId
    const clubPending = club && !clubFound && (club.mark === 'choose' || club.mark === 'new') ? pendingClub(club) : null
    if (clubPending) pendingClubKeys.add(clubPending.key)
    payload[sideOf(player.team)].players.push({
      ...slot,
      squadRole: ROLES[player.section],
      position: player.position ? POSITIONS[player.position] ?? '' : '',
      clubTeamId: clubFound ? club.clubTeamId : null,
      clubLabel: clubFound ? club.dbLabel : null,
      pendingClub: clubPending,
    })
  }
  // Trener: kraj osoby = jego własny (z miasta urodzenia w oknie), nie prowadzona drużyna — jak ręczne „Dodaj osobę”.
  for (const coach of preview.coaches) {
    const slot = personSlot(coach, null)
    count(slot)
    payload[sideOf(coach.team)].coaches.push(slot)
  }
  if (preview.referee) {
    payload.referee = personSlot(preview.referee, null)
    count(payload.referee)
  }

  // Kapitan: wiersz pierwszego składu o nazwie z pliku.
  const captains: Array<[string | null, string | null]> = [
    ['Polska', preview.fields.find((f) => f.label === 'Kapitan Polski')?.fileValue ?? null],
    ['Rywal', preview.fields.find((f) => f.label === 'Kapitan rywala')?.fileValue ?? null],
  ]
  for (const [teamName, captainName] of captains) {
    if (!captainName) continue
    const captain = preview.players.find(
      (p) => p.team === teamName && p.section === 'starting' && (p.name === captainName || p.file.nickname === captainName || `${p.file.firstName} ${p.file.lastName}` === captainName)
    )
    if (captain) payload[sideOf(teamName)].captainKey = `line-${captain.line}`
  }

  summary.pendingClubs = pendingClubKeys.size
  return { payload, summary }
}
