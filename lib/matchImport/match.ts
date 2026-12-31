/**
 * Dopasowanie pliku importu meczu do bazy (2026-12-03, etap 2a: podgląd, bez zapisu).
 *
 * Wejście: wynik `parseKadraImport` + migawka potrzebnych tabel (ładuje ją akcja serwera
 * `analyzeMatchImport`). Wyjście: `ImportPreview` — każda osoba, klub, miasto i pole meczu z oceną:
 *   found     ✓ jest w bazie (pewne dopasowanie),
 *   choose    ? do wyboru (kandydaci: podobne nazwisko, ta sama data, …),
 *   new       + nie ma w bazie (do założenia) / puste pole w bazie, plik je uzupełni,
 *   missing   ∅ brak danych w pliku,
 *   different ≠ w bazie jest inna wartość (import nie nadpisze jej po cichu),
 *   info      ℹ tylko informacja (pole meczu, którego baza nie przechowuje albo liczy ze zdarzeń).
 *
 * Osoba jest „pewna”, gdy zgadzają się data urodzenia, nazwisko i imię (bez znaków diakrytycznych) —
 * sama data nie wystarcza (np. Dziekanowski i Rijkaard urodzili się tego samego dnia), samo nazwisko
 * też nie (bracia Żewłakowowie mają tę samą datę i nazwisko).
 */

import { foldText, levenshtein, phoneticKey, withoutQualifier } from './normalize'
import {
  type ImportClub,
  type ImportEvent,
  type ImportPerson,
  type ImportSection,
  type ImportTeam,
  type ParsedImport,
  type ImportIssue,
} from './parse'

export type Mark = 'found' | 'choose' | 'new' | 'missing' | 'different' | 'info'

export type DbPerson = {
  id: string
  firstName: string | null
  lastName: string | null
  nickname: string | null
  birthDate: string | null
  birthCityId: string | null
  /** Kody FIFA reprezentowanych krajów (np. ['POL']). */
  countryCodes: string[]
}
export type DbCity = { id: string; name: string; countryName: string | null }
/** teamId: drużyna klubowa (tbl_Teams) — tej używa skład meczu. wikidataId: identyfikator Wikidata (migracja 080). */
export type DbClub = { id: string; name: string; cityId: string | null; otherNames: string[]; teamId: string | null; wikidataId?: string | null }
/**
 * Identyfikator Wikidata z linku klubu w pliku. isClub: czy Wikidata opisuje go jako klub (null = nie sprawdzano,
 * bo identyfikator jest już przy klubie w bazie). Tylko sprawdzony klub trafia do bazy przy „Wybierz” / „Dodaj klub”.
 */
export type WikidataRef = { id: string; label: string | null; isClub: boolean | null }
// otherNames — dawne nazwy stadionu (103): stara relacja pisze „Nepstadion”, w bazie jest Puskas Ferenc Stadion.
export type DbStadium = { id: string; name: string; cityId: string | null; otherNames?: string[] }
/** Występ zawodnika z klubem (do porównania klubu z poprzednim i następnym meczem). */
export type DbClubAppearance = { personId: string; date: string; clubId: string | null }

export type MatchContext = {
  matchDate: string
  matchTime: string | null
  attendance: number | null
  stadiumId: string | null
  cityId: string | null
  homeTeamName: string
  awayTeamName: string
  homeFifa: string | null
  competitionName: string | null
  finalScore: string | null
  existingParticipants: number
  /** Kraje drużyn meczu (reprezentowany kraj nowych osób). */
  homeCountryId: string | null
  awayCountryId: string | null
  /** Drużyny meczu (zdarzenia z pliku w formularzu zdarzeń). */
  homeTeamId: string
  awayTeamId: string
}

export type ImportDb = {
  people: DbPerson[]
  cities: DbCity[]
  clubs: DbClub[]
  stadiums: DbStadium[]
  appearances: DbClubAppearance[]
  /** Link klubu z pliku → identyfikator Wikidata (brak = dopasowanie tylko po nazwie). */
  clubWikidata?: ReadonlyMap<string, WikidataRef>
}

export type PersonData = { firstName: string | null; lastName: string | null; nickname: string | null; birthDate: string | null }
/** Kandydat: osoba (person — dane do etykiety w formularzu), klub (teamId — drużyna klubowa) albo miasto. */
export type Candidate = { id: string; label: string; reason: string; teamId?: string | null; person?: PersonData }

export type PlaceMatch = { mark: Mark; fileValue: string | null; dbValue: string | null; cityId: string | null; note: string | null; candidates: Candidate[] }
export type ClubMatch = {
  mark: Mark
  fileValue: string | null
  clubId: string | null
  clubTeamId: string | null
  dbLabel: string | null
  note: string | null
  candidates: Candidate[]
  wikidata?: WikidataRef | null
}

export type PersonPreview = {
  line: number
  role: 'referee' | 'coach' | 'player'
  team: ImportTeam | null
  section: ImportSection | null
  name: string
  birth: string | null
  mark: Mark
  personId: string | null
  /** Dane osoby z bazy (przy ✓) — etykieta w formularzu. */
  dbPerson: PersonData | null
  /** Dane z pliku — wypełniają okno „Dodaj osobę” dla nowych. */
  file: PersonData & {
    birthYear: number | null
    deathDate: string | null
    birthPlace: string | null
    birthPlaceCountry: string | null
    /** Województwo miasta urodzenia z sekcji [MIASTA] (nowe miasta w Polsce). */
    birthPlaceVoivodeship: string | null
    /** Link do artykułu o mieście urodzenia z sekcji [MIASTA] — współrzędne nowego miasta z Wikidata. */
    birthPlaceLink: string | null
  }
  /** Opis osoby z bazy przy dopasowaniu (np. inna pisownia). */
  note: string | null
  candidates: Candidate[]
  birthPlace: PlaceMatch
  club: (ClubMatch & { previous: string | null; next: string | null; differsFromNeighbours: boolean }) | null
  position: string | null
  link: string | null
  notes: string[]
}

export type FieldPreview = { label: string; fileValue: string | null; dbValue: string | null; mark: Mark; note: string | null }
export type ClubPreview = ClubMatch & {
  line: number
  city: string | null
  country: string | null
  cityId: string | null
  cityVoivodeship: string | null
  /** Link do artykułu o mieście klubu z sekcji [MIASTA] (współrzędne nowego miasta). */
  cityLink: string | null
  usedBy: number
}
export type NewCity = { name: string; country: string | null; usedBy: string[] }

export type ImportPreview = {
  fields: FieldPreview[]
  referee: PersonPreview | null
  coaches: PersonPreview[]
  players: PersonPreview[]
  clubs: ClubPreview[]
  newCities: NewCity[]
  events: { total: number; polska: number; rywal: number }
  /** Zdarzenia z pliku — formularz zdarzeń dopasowuje je do składu w formularzu (etap 4). */
  eventList: ImportEvent[]
  warnings: ImportIssue[]
  remarks: string[]
  counts: { found: number; choose: number; new: number; clubsFound: number; clubsChoose: number; clubsNew: number; newCities: number }
  /** Strona Polski i kraje drużyn (reprezentowany kraj nowych osób). */
  teams: { polandSide: 'home' | 'away'; polandCountryId: string | null; rivalCountryId: string | null; polandTeamId: string; rivalTeamId: string }
  /** Pola meczu do uzupełnienia (tylko puste w bazie) — etap 2b. */
  apply: { matchTime: string | null; attendance: number | null; stadiumId: string | null; cityId: string | null; newStadium: { name: string; city: string | null } | null }
  existingParticipants: number
}

// ---------------------------------------------------------------------------------------------------
const DAY_MS = 24 * 60 * 60 * 1000
const NEIGHBOUR_DAYS = 183
const formatDay = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : null)
const fullName = (p: { firstName: string | null; lastName: string | null; nickname: string | null }) => {
  const base = [p.firstName, p.lastName].filter(Boolean).join(' ')
  return p.nickname ? (base ? `${base} (${p.nickname})` : p.nickname) : base
}

type IndexedPerson = DbPerson & { lastFold: string; firstFold: string; nickFold: string; lastKey: string; firstKey: string }

export function indexPeople(people: readonly DbPerson[]): IndexedPerson[] {
  return people.map((p) => ({
    ...p,
    lastFold: foldText(p.lastName ?? ''),
    firstFold: foldText(p.firstName ?? ''),
    nickFold: foldText(p.nickname ?? ''),
    lastKey: phoneticKey(p.lastName ?? ''),
    firstKey: phoneticKey(p.firstName ?? ''),
  }))
}

function personLabel(p: DbPerson, cityName: (id: string | null) => string | null): string {
  const parts = [formatDay(p.birthDate) ?? 'brak daty', cityName(p.birthCityId), p.countryCodes.join('/') || null].filter(Boolean)
  return `${fullName(p)} (${parts.join(', ')})`
}

export function matchPerson(
  file: ImportPerson,
  people: readonly IndexedPerson[],
  cityName: (id: string | null) => string | null
): { mark: Mark; personId: string | null; note: string | null; candidates: Candidate[] } {
  const last = foldText(file.lastName ?? '')
  const first = foldText(file.firstName ?? '')
  const nick = foldText(file.nickname ?? '')
  const lastKey = phoneticKey(file.lastName ?? '')
  const firstKey = phoneticKey(file.firstName ?? '')

  const nameEqual = (p: IndexedPerson) =>
    (last !== '' && p.lastFold === last && (first === '' || p.firstFold === first)) || (nick !== '' && (p.nickFold === nick || p.lastFold === nick))
  const exact = file.birthDate ? people.filter((p) => p.birthDate === file.birthDate && nameEqual(p)) : []

  if (exact.length === 1) {
    const p = exact[0]
    const dbName = fullName(p)
    const fileName = fullName(file)
    return { mark: 'found', personId: p.id, note: dbName !== fileName && !file.nickname ? `w bazie: ${dbName}` : null, candidates: [] }
  }

  const candidates: Array<Candidate & { score: number }> = []
  const seen = new Set<string>()
  const add = (p: IndexedPerson, reason: string, score: number) => {
    if (seen.has(p.id)) return
    seen.add(p.id)
    candidates.push({
      id: p.id,
      label: personLabel(p, cityName),
      reason,
      score,
      person: { firstName: p.firstName, lastName: p.lastName, nickname: p.nickname, birthDate: p.birthDate },
    })
  }
  if (exact.length > 1) exact.forEach((p) => add(p, 'ta sama osoba w bazie więcej niż raz', 0))

  const fileYear = file.birthYear ?? (file.birthDate ? Number(file.birthDate.slice(0, 4)) : null)
  for (const p of people) {
    if (!p.lastKey || !lastKey) continue
    const lastDistance = p.lastKey === lastKey ? 0 : levenshtein(p.lastKey, lastKey)
    const sameDate = Boolean(file.birthDate) && p.birthDate === file.birthDate
    if (sameDate && lastDistance <= 2) {
      add(p, p.firstFold === first ? 'ta sama data, inna pisownia nazwiska' : 'ta sama data i podobne nazwisko, inne imię', 1 + lastDistance)
      continue
    }
    if (lastDistance > 1) continue
    const firstSimilar = !firstKey || !p.firstKey || p.firstKey === firstKey || levenshtein(p.firstKey, firstKey) <= 2
    if (!firstSimilar) continue
    const dbYear = p.birthDate ? Number(p.birthDate.slice(0, 4)) : null
    if (fileYear !== null && dbYear !== null && Math.abs(fileYear - dbYear) > 2) continue
    const reason = !p.birthDate
      ? 'podobne imię i nazwisko, w bazie brak daty'
      : !file.birthDate
        ? 'podobne imię i nazwisko, w pliku brak daty'
        : `podobne imię i nazwisko, inna data (w bazie ${formatDay(p.birthDate)})`
    add(p, reason, 4 + lastDistance)
  }

  if (!candidates.length) return { mark: 'new', personId: null, note: null, candidates: [] }
  candidates.sort((a, b) => a.score - b.score || a.label.localeCompare(b.label, 'pl'))
  return { mark: 'choose', personId: null, note: null, candidates: candidates.slice(0, 5).map((c) => ({ id: c.id, label: c.label, reason: c.reason, person: c.person })) }
}

// ---------------------------------------------------------------------------------------------------
export function matchCity(name: string | null, countryName: string | null, cities: readonly DbCity[]): PlaceMatch {
  if (!name) return { mark: 'missing', fileValue: null, dbValue: null, cityId: null, note: null, candidates: [] }
  const fileValue = countryName ? `${name} (${countryName})` : name
  const target = foldText(name)
  const sameName = cities.filter((c) => foldText(withoutQualifier(c.name)) === target || foldText(c.name) === target)
  const country = countryName ? foldText(countryName) : null
  const inCountry = country ? sameName.filter((c) => foldText(c.countryName ?? '') === country) : sameName
  const pick = inCountry.length ? inCountry : []
  const label = (c: DbCity) => (c.countryName ? `${c.name} (${c.countryName})` : c.name)
  if (pick.length === 1) {
    const c = pick[0]
    return { mark: 'found', fileValue, dbValue: label(c), cityId: c.id, note: c.name !== name ? `w bazie: ${c.name}` : null, candidates: [] }
  }
  const candidates = (pick.length > 1 ? pick : sameName).map((c) => ({
    id: c.id,
    label: label(c),
    reason: pick.length > 1 ? 'kilka miast o tej nazwie' : 'ta sama nazwa, inny kraj',
  }))
  if (candidates.length) return { mark: 'choose', fileValue, dbValue: null, cityId: null, note: null, candidates }
  return { mark: 'new', fileValue, dbValue: null, cityId: null, note: null, candidates: [] }
}

// ---------------------------------------------------------------------------------------------------
// Przedrostki i skróty pomijane przy porównaniu nazw klubów („FK Partizan” = „Partizan Belgrad”).
const CLUB_STOPWORDS = new Set([
  'fk', 'fc', 'ca', 'rcd', 'ac', 'as', 'sc', 'cp', 'sk', 'ks', 'bfc', 'sg', 'sv', 'vfb', 'vfl', 'tsv', 'cf', 'cd', 'ud',
  'sd', 'afc', 'nk', 'hnk', 'pfk', 'ofk', 'ssc', 'us', 'if', 'ik', 'bk', 'club', 'de', '1',
])

function clubCore(name: string, cityNames: Array<string | null>): string[] {
  const cityTokens = new Set(cityNames.filter(Boolean).flatMap((c) => foldText(withoutQualifier(c as string)).split(' ')))
  const tokens = foldText(name)
    .split(' ')
    .filter((t) => t && !CLUB_STOPWORDS.has(t))
  const withoutCity = tokens.filter((t) => !cityTokens.has(t))
  // Klub nazwany od miasta („AC Cesena”, „Karl-Marx-Stadt”): bez nazwy miasta nic by nie zostało.
  return withoutCity.length ? withoutCity : tokens
}

// Skrót z pierwszych liter: „Paris Saint-Germain” → „psg”.
const initials = (name: string) =>
  foldText(name)
    .split(' ')
    .filter((t) => t && !CLUB_STOPWORDS.has(t))
    .map((t) => t[0])
    .join('')

// Skróty klubów pisane wielkimi literami (AJ, HSC, KRC, KV; bez FC/AC itp. — te pomija clubCore) i słowa nazwy
// bez nazwy miasta. „K.R.C. Mechelen” → skrót „krc”, słowa [].
function abbreviationParts(name: string, cityNames: Array<string | null>) {
  const cityTokens = new Set(cityNames.filter(Boolean).flatMap((c) => foldText(withoutQualifier(c as string)).split(' ')))
  const abbr: string[] = []
  const words: string[] = []
  for (const raw of name.replace(/\./g, '').split(/\s+/)) {
    if (!raw) continue
    const folded = foldText(raw)
    if (!folded || CLUB_STOPWORDS.has(folded)) continue
    if (/^(?=.*\p{Lu})[\p{Lu}0-9]{2,5}$/u.test(raw)) abbr.push(folded)
    else words.push(...folded.split(' ').filter((t) => t && !cityTokens.has(t) && !CLUB_STOPWORDS.has(t)))
  }
  return { abbr, words }
}
type AbbrParts = ReturnType<typeof abbreviationParts>

// „Auxerre” = „AJ Auxerre”: te same słowa, skrót tylko po jednej stronie (albo ten sam).
function sameWithoutAbbreviation(a: AbbrParts, b: AbbrParts) {
  const sameWords = a.words.length === b.words.length && a.words.every((w) => b.words.includes(w))
  const abbrOk = !a.abbr.length || !b.abbr.length || a.abbr.some((x) => b.abbr.includes(x))
  return sameWords && abbrOk && (a.abbr.length > 0 || b.abbr.length > 0)
}

// „Racing Mechelen” = „KRC Mechelen”: pierwsze litery słów jednej nazwy są po kolei w skrócie drugiej
// (która poza skrótem ma tylko nazwę miasta). KV Mechelen nie pasuje (brak „r”).
function expandsAbbreviation(full: AbbrParts, short: AbbrParts) {
  if (!full.words.length || short.words.length || !short.abbr.length) return false
  const initials = full.words.map((w) => w[0]).join('')
  return short.abbr.some((abbr) => {
    let i = 0
    for (const ch of abbr) if (ch === initials[i]) i += 1
    return i === initials.length
  })
}

/**
 * Klub z pliku → klub z bazy. Najpierw identyfikator Wikidata z linku (pewny, niezależnie od nazwy),
 * potem nazwa (dokładna, dawne nazwy, bez przedrostków, skróty) w tym samym mieście.
 */
export function matchClub(
  club: ImportClub,
  clubs: readonly DbClub[],
  cityName: (id: string | null) => string | null,
  wikidata: WikidataRef | null = null
): ClubMatch {
  const byName = matchClubByName(club, clubs, cityName)
  if (!wikidata) return byName
  const label = (c: DbClub) => (cityName(c.cityId) ? `${c.name} (${cityName(c.cityId)})` : c.name)
  const byId = clubs.find((c) => c.wikidataId === wikidata.id)
  if (byId) {
    const named = byName.mark === 'found' && byName.clubId ? clubs.find((c) => c.id === byName.clubId) : undefined
    if (named && named.id !== byId.id) {
      // Link wskazuje inny klub niż nazwa — zły link albo zły identyfikator w bazie; decyzja Twoja.
      return {
        mark: 'choose',
        fileValue: club.name,
        clubId: null,
        clubTeamId: null,
        dbLabel: null,
        note: 'link z pliku wskazuje inny klub niż nazwa — sprawdź',
        candidates: [
          { id: byId.id, label: label(byId), reason: `ten sam identyfikator Wikidata (${wikidata.id})`, teamId: byId.teamId },
          { id: named.id, label: label(named), reason: 'ta sama nazwa', teamId: named.teamId },
        ],
        wikidata,
      }
    }
    const note = byId.name !== club.name ? `w bazie: ${byId.name} (ten sam identyfikator Wikidata)` : null
    return { mark: 'found', fileValue: club.name, clubId: byId.id, clubTeamId: byId.teamId, dbLabel: label(byId), note, candidates: [], wikidata }
  }
  if (byName.mark === 'found' && byName.clubId) {
    const named = clubs.find((c) => c.id === byName.clubId)
    if (named?.wikidataId && named.wikidataId !== wikidata.id) {
      const warning = `link z pliku: ${wikidata.id}${wikidata.label ? ` („${wikidata.label}”)` : ''}, w bazie: ${named.wikidataId} — sprawdź, czy to ten klub`
      return { ...byName, note: [byName.note, warning].filter(Boolean).join('; '), wikidata }
    }
  }
  return { ...byName, wikidata }
}

function matchClubByName(club: ImportClub, clubs: readonly DbClub[], cityName: (id: string | null) => string | null): ClubMatch {
  const fileValue = club.name
  if (foldText(club.name) === 'brak klubu') {
    const none = clubs.find((c) => foldText(c.name) === 'brak klubu')
    return none
      ? { mark: 'found', fileValue, clubId: none.id, clubTeamId: none.teamId, dbLabel: none.name, note: null, candidates: [] }
      : { mark: 'new', fileValue, clubId: null, clubTeamId: null, dbLabel: null, note: 'w bazie nie ma klubu „brak klubu”', candidates: [] }
  }
  const label = (c: DbClub) => (cityName(c.cityId) ? `${c.name} (${cityName(c.cityId)})` : c.name)
  const fold = foldText(club.name)
  const byName = clubs.filter((c) => foldText(c.name) === fold || c.otherNames.some((n) => foldText(n) === fold))
  if (byName.length === 1) {
    const c = byName[0]
    const note = foldText(c.name) !== fold ? `w bazie: ${c.name} (dawna nazwa: ${club.name})` : c.name !== club.name ? `w bazie: ${c.name}` : null
    return { mark: 'found', fileValue, clubId: c.id, clubTeamId: c.teamId, dbLabel: label(c), note, candidates: [] }
  }

  const fileCity = club.city ? foldText(club.city) : null
  const sameCity = (c: DbClub) => fileCity !== null && foldText(withoutQualifier(cityName(c.cityId) ?? '')) === fileCity
  const fileCore = clubCore(club.name, [club.city])
  const coreEqual: DbClub[] = []
  const coreOverlap: DbClub[] = []
  for (const c of clubs) {
    const core = clubCore(c.name, [cityName(c.cityId), club.city])
    if (!core.length || !fileCore.length) continue
    const equal = core.length === fileCore.length && core.every((t) => fileCore.includes(t))
    if (equal && (sameCity(c) || !fileCity || !c.cityId)) coreEqual.push(c)
    else if (core.some((t) => t.length >= 4 && fileCore.includes(t))) coreOverlap.push(c)
  }
  if (coreEqual.length === 1 && byName.length === 0) {
    const c = coreEqual[0]
    return { mark: 'found', fileValue, clubId: c.id, clubTeamId: c.teamId, dbLabel: label(c), note: `w bazie: ${c.name}`, candidates: [] }
  }
  const candidates: Candidate[] = []
  const seen = new Set<string>()
  const add = (c: DbClub, reason: string) => {
    if (seen.has(c.id)) return
    seen.add(c.id)
    candidates.push({ id: c.id, label: label(c), reason, teamId: c.teamId })
  }
  byName.forEach((c) => add(c, 'ta sama nazwa'))
  coreEqual.forEach((c) => add(c, 'ta sama nazwa bez przedrostków'))
  const fileInitials = initials(club.name)
  if (fileInitials.length >= 2) {
    clubs.filter((c) => foldText(c.name).replace(/ /g, '') === fileInitials && (!fileCity || sameCity(c))).forEach((c) => add(c, 'skrót nazwy'))
  }
  coreOverlap.filter(sameCity).forEach((c) => add(c, 'podobna nazwa, to samo miasto'))
  // Skróty (2026-12-04): „Auxerre” / „AJ Auxerre”, „Montpellier” / „Montpellier HSC”, „Racing Mechelen” / „KRC Mechelen” —
  // kandydaci „?”, nie ✓ (PSV Eindhoven ≠ FC Eindhoven).
  if (fileCity) {
    const fileParts = abbreviationParts(club.name, [club.city])
    for (const c of clubs.filter(sameCity)) {
      const dbParts = abbreviationParts(c.name, [cityName(c.cityId), club.city])
      if (sameWithoutAbbreviation(fileParts, dbParts)) add(c, 'ta sama nazwa bez skrótu')
      else if (expandsAbbreviation(fileParts, dbParts) || expandsAbbreviation(dbParts, fileParts)) add(c, 'skrót nazwy')
    }
  }
  // Gdy plik podaje miasto, kluby z innych miast nie są kandydatami (np. „Dynamo Berlin” ≠ „Dynamo Kijów”).
  if (!fileCity) coreOverlap.slice(0, 3).forEach((c) => add(c, 'podobna nazwa'))
  // „?” tylko przy podobnej nazwie albo skrócie. Inne kluby z tego miasta to sama podpowiedź przy „+ nowe”
  // (żeby przy zakładaniu nie powstał duplikat), nie kandydaci — 2026-12-03.
  if (candidates.length) return { mark: 'choose', fileValue, clubId: null, clubTeamId: null, dbLabel: null, note: null, candidates: candidates.slice(0, 10) }
  const cityClubs = fileCity ? clubs.filter(sameCity).map((c) => c.name).sort((a, b) => a.localeCompare(b, 'pl')) : []
  const note = cityClubs.length
    ? `w tym mieście w bazie: ${cityClubs.slice(0, 6).join(', ')}${cityClubs.length > 6 ? ` i ${cityClubs.length - 6} innych` : ''}`
    : null
  return { mark: 'new', fileValue, clubId: null, clubTeamId: null, dbLabel: null, note, candidates: [] }
}

// ---------------------------------------------------------------------------------------------------
export function buildImportPreview(parsed: ParsedImport, parseWarnings: ImportIssue[], db: ImportDb, ctx: MatchContext): ImportPreview {
  const people = indexPeople(db.people)
  const cityById = new Map(db.cities.map((c) => [c.id, c]))
  const cityName = (id: string | null) => (id ? cityById.get(id)?.name ?? null : null)
  const cityLabel = (id: string | null) => {
    const c = id ? cityById.get(id) : undefined
    return c ? (c.countryName ? `${c.name} (${c.countryName})` : c.name) : null
  }
  const clubById = new Map(db.clubs.map((c) => [c.id, c]))
  const warnings: ImportIssue[] = [...parseWarnings]
  // Województwo i link z sekcji [MIASTA] (opcjonalnej) — dla nowych miast (województwo — w Polsce; link — Wikidata).
  const fileCity = (name: string | null, country: string | null) =>
    name
      ? parsed.cities.find(
          (c) => foldText(c.name) === foldText(name) && (!country || !c.country || foldText(c.country) === foldText(country))
        ) ?? null
      : null
  const voivodeshipOf = (name: string | null, country: string | null) => fileCity(name, country)?.voivodeship ?? null
  const cityLinkOf = (name: string | null, country: string | null) => fileCity(name, country)?.link ?? null

  // Kluby z [KLUBY] — każdy dopasowany raz.
  const clubMatches = new Map<string, ClubPreview>()
  for (const club of parsed.clubs) {
    const city = matchCity(club.city, club.country, db.cities)
    const wikidata = club.link ? db.clubWikidata?.get(club.link) ?? null : null
    clubMatches.set(club.name, { ...matchClub(club, db.clubs, cityName, wikidata), line: club.line, city: club.city, country: club.country, cityId: city.cityId, cityVoivodeship: voivodeshipOf(club.city, club.country), cityLink: cityLinkOf(club.city, club.country), usedBy: 0 })
  }

  const appearancesByPerson = new Map<string, DbClubAppearance[]>()
  for (const a of db.appearances) {
    const list = appearancesByPerson.get(a.personId) ?? []
    list.push(a)
    appearancesByPerson.set(a.personId, list)
  }
  const clubText = (a: DbClubAppearance | undefined) =>
    a ? `${formatDay(a.date)}: ${a.clubId ? clubById.get(a.clubId)?.name ?? '?' : 'brak klubu w bazie'}` : null

  const newCities = new Map<string, NewCity>()
  const noteNewCity = (place: PlaceMatch, name: string | null, country: string | null, usedBy: string) => {
    if (place.mark !== 'new' || !name) return
    const key = `${foldText(name)}|${foldText(country ?? '')}`
    const entry = newCities.get(key) ?? { name, country, usedBy: [] }
    entry.usedBy.push(usedBy)
    newCities.set(key, entry)
  }

  for (const club of parsed.clubs) {
    const entry = clubMatches.get(club.name)
    if (entry?.mark === 'new') noteNewCity(matchCity(club.city, club.country, db.cities), club.city, club.country, `klub ${club.name}`)
  }

  const previewPerson = (
    file: ImportPerson,
    role: PersonPreview['role'],
    team: ImportTeam | null,
    section: ImportSection | null,
    club: string | null,
    position: string | null
  ): PersonPreview => {
    // Pełne imię i nazwisko (z przydomkiem) — do wyświetlenia; w zdarzeniach plik używa importPersonName.
    const name = fullName(file)
    const person = matchPerson(file, people, cityName)
    const matched = person.personId ? db.people.find((p) => p.id === person.personId) ?? null : null

    // Miejsce urodzenia: dla osoby z bazy porównujemy z jej miastem urodzenia.
    let birthPlace = matchCity(file.birthPlace, file.birthPlaceCountry, db.cities)
    if (matched) {
      const dbCity = cityLabel(matched.birthCityId)
      if (!matched.birthCityId) {
        birthPlace = { ...birthPlace, dbValue: null, note: [birthPlace.note, 'w bazie brak miejsca urodzenia'].filter(Boolean).join('; ') }
      } else if (birthPlace.mark === 'found' && birthPlace.cityId === matched.birthCityId) {
        birthPlace = { ...birthPlace, dbValue: dbCity }
      } else if (birthPlace.mark === 'missing') {
        birthPlace = { ...birthPlace, mark: 'found', dbValue: dbCity, cityId: matched.birthCityId, note: 'w pliku brak, w bazie jest' }
      } else {
        birthPlace = { ...birthPlace, mark: 'different', dbValue: dbCity, note: 'import nie zmieni miejsca urodzenia osoby z bazy' }
      }
    }
    // Wycofani nie trafiają do meczu — ich miast nie zakładamy.
    if (section !== 'withdrawn') noteNewCity(birthPlace, file.birthPlace, file.birthPlaceCountry, name)

    let clubPreview: PersonPreview['club'] = null
    if (role === 'player' && club && !clubMatches.has(club)) {
      // „brak klubu” nie musi być w [KLUBY] — dopasowujemy osobno (raz).
      const synthetic: ImportClub = { line: file.line, name: club, city: null, country: null, link: null, notes: [] }
      clubMatches.set(club, { ...matchClub(synthetic, db.clubs, cityName), line: file.line, city: null, country: null, cityId: null, cityVoivodeship: null, cityLink: null, usedBy: 0 })
    }
    if (role === 'player') {
      const base: ClubMatch = club
        ? clubMatches.get(club) ?? { mark: 'missing', fileValue: club, clubId: null, clubTeamId: null, dbLabel: null, note: null, candidates: [] }
        : { mark: 'missing', fileValue: null, clubId: null, clubTeamId: null, dbLabel: null, note: null, candidates: [] }
      const entry = club ? clubMatches.get(club) : undefined
      if (entry) entry.usedBy += 1
      const history = matched ? (appearancesByPerson.get(matched.id) ?? []).slice().sort((a, b) => a.date.localeCompare(b.date)) : []
      const previous = [...history].reverse().find((a) => a.date < ctx.matchDate)
      const next = history.find((a) => a.date > ctx.matchDate)
      // Porównujemy tylko z meczami w promieniu pół roku — dalsze różnice to zwykle transfer.
      const near = [previous, next].filter(
        (a): a is DbClubAppearance => Boolean(a && a.clubId) && Math.abs(Date.parse(a!.date) - Date.parse(ctx.matchDate)) <= NEIGHBOUR_DAYS * DAY_MS
      )
      const differs = base.clubId !== null && near.length > 0 && near.every((a) => a.clubId !== base.clubId)
      clubPreview = { ...base, previous: clubText(previous), next: clubText(next), differsFromNeighbours: differs }
    }

    return {
      line: file.line,
      role,
      team,
      section,
      name,
      birth: file.birthDate ? formatDay(file.birthDate) : file.birthYear ? String(file.birthYear) : null,
      mark: person.mark,
      personId: person.personId,
      dbPerson: matched
        ? { firstName: matched.firstName, lastName: matched.lastName, nickname: matched.nickname, birthDate: matched.birthDate }
        : null,
      file: {
        firstName: file.firstName,
        lastName: file.lastName,
        nickname: file.nickname,
        birthDate: file.birthDate,
        birthYear: file.birthYear,
        deathDate: file.deathDate,
        birthPlace: file.birthPlace,
        birthPlaceCountry: file.birthPlaceCountry,
        birthPlaceVoivodeship: voivodeshipOf(file.birthPlace, file.birthPlaceCountry),
        birthPlaceLink: cityLinkOf(file.birthPlace, file.birthPlaceCountry),
      },
      note: person.note,
      candidates: person.candidates,
      birthPlace,
      club: clubPreview,
      position,
      link: file.link,
      notes: file.notes,
    }
  }

  const referee = parsed.referee ? previewPerson(parsed.referee, 'referee', null, null, null, null) : null
  const coaches = parsed.coaches.map((c) => previewPerson(c, 'coach', c.team, null, null, null))
  const players = parsed.players.map((p) => previewPerson(p, 'player', p.team, p.section, p.club, p.position))

  // --- pola meczu ---
  const polandHome = (ctx.homeFifa ?? '').toUpperCase() === 'POL'
  const fields: FieldPreview[] = []
  const field = (label: string, fileValue: string | null, dbValue: string | null, mark: Mark, note: string | null = null) =>
    fields.push({ label, fileValue, dbValue, mark, note })
  const compare = (label: string, fileValue: string | null, dbValue: string | null, same: boolean) => {
    if (!fileValue) field(label, null, dbValue, 'missing')
    else if (!dbValue) field(label, fileValue, null, 'new', 'w bazie puste — plik uzupełni')
    else field(label, fileValue, dbValue, same ? 'found' : 'different', same ? null : 'import nie nadpisze bez potwierdzenia')
  }

  const m = parsed.match
  const apply: ImportPreview['apply'] = {
    matchTime: m.time && !ctx.matchTime ? m.time : null,
    attendance: m.attendance !== null && ctx.attendance === null ? m.attendance : null,
    stadiumId: null,
    cityId: null,
    newStadium: null,
  }
  compare('Data', formatDay(m.date), formatDay(ctx.matchDate), m.date === ctx.matchDate)
  if (m.date && m.date !== ctx.matchDate) {
    warnings.push({ line: null, message: `data w pliku (${formatDay(m.date)}) różni się od daty meczu (${formatDay(ctx.matchDate)}) — czy to plik do tego meczu?` })
  }
  const teamSame = (fileTeam: string | null, dbTeam: string) => !fileTeam || foldText(fileTeam) === foldText(dbTeam)
  compare('Gospodarz', m.home, ctx.homeTeamName, teamSame(m.home, ctx.homeTeamName))
  compare('Gość', m.away, ctx.awayTeamName, teamSame(m.away, ctx.awayTeamName))
  if ((m.home && !teamSame(m.home, ctx.homeTeamName)) || (m.away && !teamSame(m.away, ctx.awayTeamName))) {
    warnings.push({ line: null, message: `drużyny w pliku (${m.home} – ${m.away}) różnią się od meczu w bazie (${ctx.homeTeamName} – ${ctx.awayTeamName})` })
  }
  const compSame = Boolean(m.competition && ctx.competitionName) &&
    (foldText(m.competition ?? '').includes(foldText(ctx.competitionName ?? '')) || foldText(ctx.competitionName ?? '').includes(foldText(m.competition ?? '')))
  compare('Rozgrywki', m.competition, ctx.competitionName, compSame)
  compare('Godzina (czas polski)', m.time, ctx.matchTime ? ctx.matchTime.slice(0, 5) : null, m.time === (ctx.matchTime?.slice(0, 5) ?? null))
  compare('Frekwencja', m.attendance !== null ? String(m.attendance) : null, ctx.attendance !== null ? String(ctx.attendance) : null, m.attendance === ctx.attendance)

  // Stadion i miasto meczu
  if (m.stadium) {
    const city = matchCity(m.stadium.city, m.stadium.country, db.cities)
    noteNewCity(city, m.stadium.city, m.stadium.country, `stadion ${m.stadium.name}`)
    const stadiums = city.cityId ? db.stadiums.filter((s) => s.cityId === city.cityId) : []
    const fileName = foldText(m.stadium.name)
    const exact = stadiums.filter((s) => foldText(s.name) === fileName || (s.otherNames ?? []).some((other) => foldText(other) === fileName))
    const dbStadium = ctx.stadiumId ? db.stadiums.find((s) => s.id === ctx.stadiumId) ?? null : null
    const fileStadium = `${m.stadium.name}${m.stadium.city ? ` (${m.stadium.city})` : ''}`
    if (dbStadium) {
      const same = exact.some((s) => s.id === dbStadium.id)
      field('Stadion', fileStadium, `${dbStadium.name}${cityName(dbStadium.cityId) ? ` (${cityName(dbStadium.cityId)})` : ''}`, same ? 'found' : 'different', same ? null : 'import nie nadpisze bez potwierdzenia')
    } else if (exact.length === 1) {
      field('Stadion', fileStadium, null, 'new', `w bazie puste — stadion jest w bazie: ${exact[0].name}`)
      apply.stadiumId = exact[0].id
    } else {
      apply.newStadium = { name: m.stadium.name, city: m.stadium.city }
      const inCity = stadiums.map((s) => s.name).join(', ')
      field('Stadion', fileStadium, null, 'new', `stadionu nie ma w bazie${inCity ? ` (w tym mieście: ${inCity})` : ''} — trzeba będzie go dodać`)
    }
    compare('Miasto meczu', city.fileValue, cityLabel(ctx.cityId), Boolean(city.cityId) && city.cityId === ctx.cityId)
    if (!ctx.cityId && city.cityId) apply.cityId = city.cityId
  } else {
    field('Stadion', null, ctx.stadiumId ? db.stadiums.find((s) => s.id === ctx.stadiumId)?.name ?? null : null, 'missing')
  }

  const score = m.score ? `${m.score[0]}:${m.score[1]}` : null
  const dbScore = ctx.finalScore
    ? polandHome
      ? ctx.finalScore
      : ctx.finalScore.split(':').reverse().join(':')
    : null
  // Wynik w bazie liczy się ze zdarzeń — bez zdarzeń (finalScore = null) nie ma z czym porównać.
  if (dbScore) compare('Wynik (Polska–rywal)', score, dbScore, score === dbScore)
  else field('Wynik (Polska–rywal)', score, null, score ? 'info' : 'missing', 'w bazie wynik liczy się ze zdarzeń (import zdarzeń: etap 4)')
  field('Do przerwy (Polska–rywal)', m.halfTime ? `${m.halfTime[0]}:${m.halfTime[1]}` : null, null, m.halfTime ? 'info' : 'missing', 'liczy się ze zdarzeń')
  field('Kapitan Polski', m.captainPoland, null, m.captainPoland ? 'new' : 'missing', m.captainPoland ? 'zaznaczy się w składzie' : null)
  field('Kapitan rywala', m.captainRival, null, m.captainRival ? 'new' : 'missing', m.captainRival ? 'zaznaczy się w składzie' : null)
  field('Mecz oficjalny', m.official, null, m.official ? 'info' : 'missing', m.official && m.official !== 'tak' ? 'sprawdź uwagi w pliku' : 'baza tego nie przechowuje')

  if (ctx.existingParticipants > 0) {
    warnings.push({ line: null, message: `mecz ma już w bazie ${ctx.existingParticipants} uczestników (składy, trenerzy, sędzia) — import ich nie nadpisze bez potwierdzenia` })
  }

  const everyone = [referee, ...coaches, ...players].filter((p): p is PersonPreview => p !== null && !(p.role === 'player' && p.section === 'withdrawn'))
  const clubs = [...clubMatches.values()]
  return {
    fields,
    referee,
    coaches,
    players,
    clubs,
    newCities: [...newCities.values()],
    events: {
      total: parsed.events.length,
      polska: parsed.events.filter((e) => e.team === 'Polska').length,
      rywal: parsed.events.filter((e) => e.team === 'Rywal').length,
    },
    eventList: parsed.events,
    warnings,
    remarks: parsed.remarks,
    teams: {
      polandSide: polandHome ? 'home' : 'away',
      polandCountryId: polandHome ? ctx.homeCountryId : ctx.awayCountryId,
      rivalCountryId: polandHome ? ctx.awayCountryId : ctx.homeCountryId,
      polandTeamId: polandHome ? ctx.homeTeamId : ctx.awayTeamId,
      rivalTeamId: polandHome ? ctx.awayTeamId : ctx.homeTeamId,
    },
    apply,
    existingParticipants: ctx.existingParticipants,
    counts: {
      found: everyone.filter((p) => p.mark === 'found').length,
      choose: everyone.filter((p) => p.mark === 'choose').length,
      new: everyone.filter((p) => p.mark === 'new').length,
      clubsFound: clubs.filter((c) => c.mark === 'found').length,
      clubsChoose: clubs.filter((c) => c.mark === 'choose').length,
      clubsNew: clubs.filter((c) => c.mark === 'new').length,
      newCities: newCities.size,
    },
  }
}
