// Wspólny silnik filtrów meczów dla publicznych kart (Kadra V2).
//
// Prawie każda statystyka to „fakty z pewnych meczów”, więc filtry działają na poziomie meczu:
// karta liczy raz, które mecze przechodzą (allowedMatches), a potem bierze tylko fakty z tych meczów.
// Stan filtrów żyje w adresie strony (te same nazwy parametrów na każdej karcie).
//
// Perspektywa decyduje, czyja to drużyna: 'poland' (Polska, np. piłkarze i trenerzy Polski)
// albo 'opponent' (rywal Polski, np. piłkarze rywali) — od niej zależy dom / wyjazd i nazwa reprezentacji.

import { POLISH_COLLATOR } from '@/lib/public/people'
import { otherSide, teamNameOfSide, type PublicMatch, type VenueType } from '@/lib/public/matches/catalog'
import type { CompetitionKey, StageKey } from '@/lib/public/matches/competition'

export type Perspective = 'poland' | 'opponent'

// Filtr rozgrywek ma dwa poziomy: „O stawkę” (COMPETITIVE — wszystkie mecze poza towarzyskimi, także rozgrywki
// bez własnego przycisku, np. turnieje olimpijskie) z zawężeniem do MŚ / ME / LN, oraz „Towarzyskie”.
// Zaznaczona cała grupa = COMPETITIVE (bez kluczy MŚ / ME / LN); zawężenie = same klucze MŚ / ME / LN.
export type CompetitiveCompetitionKey = Exclude<CompetitionKey, 'OTHER' | 'FRIENDLY'>
export type FilterCompetitionKey = CompetitiveCompetitionKey | 'FRIENDLY' | 'COMPETITIVE'

// Konfederacja rywala Polski z dnia meczu (070). Mecze z okresów „poza konfederacjami” nie pasują do żadnej.
export type FederationKey = 'UEFA' | 'CONMEBOL' | 'CONCACAF' | 'CAF' | 'AFC' | 'OFC'

export type MatchFilterState = {
  comp: FilterCompetitionKey[]
  stage: StageKey[]
  from: string
  to: string
  venue: VenueType[]
  vcountry: string | null
  vcity: string | null
  vstadium: string | null
  // Konfederacja rywala Polski (z dnia meczu).
  conf: FederationKey[]
  // Rywal Polski: kraj-następca (id z tbl_Countries) — „Rosja” obejmuje też mecze z ZSRR (jak karta Kraje).
  // Ta sama definicja w obu perspektywach: w perspektywie rywala to kraj pokazanych zawodników / trenerów.
  opp: string | null
}

export type MatchFilterKey = keyof MatchFilterState
// Filtry nieaktywne na danej karcie / zakładce (wyszarzone w panelu): klucz → powód (dymek).
export type DisabledMatchFilters = Partial<Record<MatchFilterKey, string>>

export const EMPTY_MATCH_FILTERS: MatchFilterState = {
  comp: [],
  stage: [],
  from: '',
  to: '',
  venue: [],
  vcountry: null,
  vcity: null,
  vstadium: null,
  conf: [],
  opp: null,
}

// Zawężenie grupy „O stawkę” (drugi rząd przycisków).
export const COMPETITIVE_OPTIONS: Array<{ key: CompetitiveCompetitionKey; label: string; title: string }> = [
  { key: 'WORLD_CUP', label: 'MŚ', title: 'Mistrzostwa Świata' },
  { key: 'EURO', label: 'ME', title: 'Mistrzostwa Europy' },
  { key: 'NATIONS_LEAGUE', label: 'LN', title: 'Liga Narodów' },
]
const COMPETITIVE_KEYS: readonly CompetitiveCompetitionKey[] = COMPETITIVE_OPTIONS.map((option) => option.key)
const COMPETITION_FILTER_KEYS: readonly FilterCompetitionKey[] = ['COMPETITIVE', ...COMPETITIVE_KEYS, 'FRIENDLY']
// Etap = tylko MŚ i ME (towarzyskie, Liga Narodów i turnieje olimpijskie odpadają — makeMatchPredicate).
export const STAGE_OPTIONS: Array<{ key: StageKey; label: string; title: string }> = [
  { key: 'TOURNAMENT', label: 'Turniej', title: 'Turnieje finałowe MŚ i ME (bez turniejów olimpijskich)' },
  { key: 'QUALIFIERS', label: 'Eliminacje', title: 'Eliminacje MŚ i ME (bez baraży i eliminacji olimpijskich)' },
  { key: 'PLAYOFFS', label: 'Baraże', title: 'Baraże MŚ i ME' },
]
export const VENUE_OPTIONS: Array<{ key: VenueType; label: string }> = [
  { key: 'HOME', label: 'Dom' },
  { key: 'AWAY', label: 'Wyjazd' },
  { key: 'NEUTRAL', label: 'Neutralny' },
]
// Kolejność przycisków i grup widoku „Wg konfederacji”; region = krótki opis dla kibica.
export const FEDERATION_OPTIONS: ReadonlyArray<{ key: FederationKey; region: string; title: string }> = [
  { key: 'UEFA', region: 'Europa', title: 'UEFA — Unia Europejskich Związków Piłkarskich' },
  { key: 'CONMEBOL', region: 'Ameryka Południowa', title: 'CONMEBOL — Południowoamerykańska Konfederacja Piłki Nożnej' },
  { key: 'CONCACAF', region: 'Ameryka Północna, Środkowa i Karaiby', title: 'CONCACAF — Konfederacja Piłki Nożnej Ameryki Północnej, Środkowej i Karaibów' },
  { key: 'CAF', region: 'Afryka', title: 'CAF — Afrykańska Konfederacja Piłki Nożnej' },
  { key: 'AFC', region: 'Azja', title: 'AFC — Azjatycka Konfederacja Piłki Nożnej' },
  { key: 'OFC', region: 'Oceania', title: 'OFC — Konfederacja Piłki Nożnej Oceanii' },
]
const FEDERATION_KEYS: readonly FederationKey[] = FEDERATION_OPTIONS.map((option) => option.key)

// ---------------------------------------------------------------------------
// Adres strony
// ---------------------------------------------------------------------------

function parseList<T extends string>(raw: string | null, allowed: readonly T[]): T[] {
  if (!raw) return []
  return raw.split(',').filter((value): value is T => (allowed as readonly string[]).includes(value))
}

function parseYear(raw: string | null): string {
  return raw && /^\d{4}$/.test(raw) ? raw : ''
}

// ---------------------------------------------------------------------------
// Filtr rozgrywek (dwa poziomy)
// ---------------------------------------------------------------------------

// Postać kanoniczna: cała grupa = sam COMPETITIVE; wszystkie trzy zawężenia naraz = cała grupa; bez powtórzeń.
export function normalizeCompetitions(comp: readonly FilterCompetitionKey[]): FilterCompetitionKey[] {
  const set = new Set(comp)
  const wholeGroup = set.has('COMPETITIVE') || COMPETITIVE_KEYS.every((key) => set.has(key))
  return COMPETITION_FILTER_KEYS.filter((key) =>
    key === 'COMPETITIVE' ? wholeGroup : key === 'FRIENDLY' ? set.has(key) : !wholeGroup && set.has(key)
  )
}

// Stan przycisku „O stawkę”: cała grupa / tylko część (zawężenie) / nic.
export function competitiveGroupState(comp: readonly FilterCompetitionKey[]): 'all' | 'partial' | 'none' {
  if (comp.includes('COMPETITIVE')) return 'all'
  return COMPETITIVE_KEYS.some((key) => comp.includes(key)) ? 'partial' : 'none'
}

// Czy przycisk rozgrywek ma być zaznaczony (MŚ / ME / LN świecą też przy całej grupie).
export function isCompetitionSelected(comp: readonly FilterCompetitionKey[], key: CompetitiveCompetitionKey | 'FRIENDLY'): boolean {
  return comp.includes(key) || (key !== 'FRIENDLY' && comp.includes('COMPETITIVE'))
}

// „O stawkę”: zaznacza całą grupę, a gdy jest już zaznaczona w całości — odznacza ją (towarzyskie bez zmian).
export function toggleCompetitiveGroup(comp: readonly FilterCompetitionKey[]): FilterCompetitionKey[] {
  const friendly: FilterCompetitionKey[] = comp.includes('FRIENDLY') ? ['FRIENDLY'] : []
  return normalizeCompetitions(comp.includes('COMPETITIVE') ? friendly : ['COMPETITIVE', ...friendly])
}

// MŚ / ME / LN: przy zaznaczonej całej grupie kliknięcie zawęża wybór do tych rozgrywek,
// w pozostałych przypadkach przełącza je; Towarzyskie zawsze przełącza.
export function toggleCompetition(comp: readonly FilterCompetitionKey[], key: CompetitiveCompetitionKey | 'FRIENDLY'): FilterCompetitionKey[] {
  if (key !== 'FRIENDLY' && comp.includes('COMPETITIVE')) {
    return normalizeCompetitions([...comp.filter((value) => value !== 'COMPETITIVE'), key])
  }
  return normalizeCompetitions(comp.includes(key) ? comp.filter((value) => value !== key) : [...comp, key])
}

// „O stawkę” + „Towarzyskie” = wszystkie mecze — filtr rozgrywek niczego nie zawęża.
function competitionsNarrow(comp: readonly FilterCompetitionKey[]): boolean {
  return comp.length > 0 && !(comp.includes('COMPETITIVE') && comp.includes('FRIENDLY'))
}

// Konfederacje zawsze w kolejności przycisków, bez powtórzeń.
function normalizeFederations(conf: readonly FederationKey[]): FederationKey[] {
  return FEDERATION_KEYS.filter((key) => conf.includes(key))
}

export function toggleFederation(conf: readonly FederationKey[], key: FederationKey): FederationKey[] {
  return normalizeFederations(conf.includes(key) ? conf.filter((value) => value !== key) : [...conf, key])
}

export function readMatchFilters(params: URLSearchParams): MatchFilterState {
  return {
    comp: normalizeCompetitions(parseList(params.get('comp'), COMPETITION_FILTER_KEYS)),
    stage: parseList(params.get('stage'), STAGE_OPTIONS.map((s) => s.key)),
    from: parseYear(params.get('from')),
    to: parseYear(params.get('to')),
    venue: parseList(params.get('venue'), VENUE_OPTIONS.map((v) => v.key)),
    vcountry: params.get('vcountry'),
    vcity: params.get('vcity'),
    vstadium: params.get('vstadium'),
    conf: normalizeFederations(parseList(params.get('conf'), FEDERATION_KEYS)),
    opp: params.get('opp'),
  }
}

export function writeMatchFilters(params: URLSearchParams, state: MatchFilterState): void {
  if (state.comp.length) params.set('comp', state.comp.join(','))
  if (state.stage.length) params.set('stage', state.stage.join(','))
  if (state.from) params.set('from', state.from)
  if (state.to) params.set('to', state.to)
  if (state.venue.length) params.set('venue', state.venue.join(','))
  if (state.vcountry) params.set('vcountry', state.vcountry)
  if (state.vcity) params.set('vcity', state.vcity)
  if (state.vstadium) params.set('vstadium', state.vstadium)
  if (state.conf.length) params.set('conf', state.conf.join(','))
  if (state.opp) params.set('opp', state.opp)
}

export function countActiveMatchFilters(state: MatchFilterState): number {
  return (competitionsNarrow(state.comp) ? state.comp.length : 0) + state.stage.length + (state.from ? 1 : 0) + (state.to ? 1 : 0) + state.venue.length
    + (state.vcountry ? 1 : 0) + (state.vcity ? 1 : 0) + (state.vstadium ? 1 : 0) + state.conf.length + (state.opp ? 1 : 0)
}

// Stan bez filtrów nieaktywnych na danej karcie / zakładce: wartość zostaje w adresie (wraca po powrocie
// do zakładki, w której działa), ale nie zawęża meczów i nie liczy się do „Skasuj filtry”.
export function withoutDisabled(state: MatchFilterState, disabled: DisabledMatchFilters | undefined): MatchFilterState {
  if (!disabled) return state
  const next = { ...state }
  for (const key of Object.keys(disabled) as MatchFilterKey[]) {
    ;(next as Record<MatchFilterKey, unknown>)[key] = EMPTY_MATCH_FILTERS[key]
  }
  return next
}

// Rywal Polski w meczu: kraj-następca (bez następcy — sam kraj).
export function opponentKeyOf(match: PublicMatch): string | null {
  return match.opponentSuccessorId ?? match.opponentCountryId
}

// ---------------------------------------------------------------------------
// Perspektywa
// ---------------------------------------------------------------------------

const FLIPPED_VENUE: Record<VenueType, VenueType> = { HOME: 'AWAY', AWAY: 'HOME', NEUTRAL: 'NEUTRAL' }

// Dom / wyjazd / neutralny z perspektywy drużyny (Polski albo jej rywala).
export function venueTypeFor(match: PublicMatch, perspective: Perspective): VenueType | null {
  if (!match.polandVenue) return null
  return perspective === 'poland' ? match.polandVenue : FLIPPED_VENUE[match.polandVenue]
}

// Nazwa drużyny z danej perspektywy (dla rywala: przeciwnik Polski).
export function teamNameFor(match: PublicMatch, perspective: Perspective): string | null {
  if (match.polandSide === 0) return null
  return teamNameOfSide(match, perspective === 'poland' ? match.polandSide : otherSide(match.polandSide))
}

// ---------------------------------------------------------------------------
// Filtrowanie
// ---------------------------------------------------------------------------

export type MatchPredicate = (match: PublicMatch) => boolean

// skipCascade: bez filtrów kraj / miasto / stadion — do budowania list wyboru kaskady.
export function makeMatchPredicate(state: MatchFilterState, perspective: Perspective, options: { skipCascade?: boolean } = {}): MatchPredicate {
  const compSet = new Set<string>(state.comp)
  const filterCompetitions = competitionsNarrow(state.comp)
  const stageSet = new Set<string>(state.stage)
  const fromYear = state.from ? Number(state.from) : null
  const toYear = state.to ? Number(state.to) : null
  const venueSet = new Set<string>(state.venue)
  const confSet = new Set<string>(state.conf)

  return (match) => {
    if (filterCompetitions) {
      // Towarzyskie tylko przez „Towarzyskie”; pozostałe (także bez własnego przycisku) przez „O stawkę”
      // albo zawężenie do ich rozgrywek.
      const allowed = match.competitionKey === 'FRIENDLY'
        ? compSet.has('FRIENDLY')
        : compSet.has('COMPETITIVE') || compSet.has(match.competitionKey)
      if (!allowed) return false
    }
    if (stageSet.size > 0) {
      // Towarzyskie, LN i inne rozgrywki (turnieje olimpijskie) nie mają etapów — przy aktywnym filtrze etapu odpadają.
      // „Turniej” / „Eliminacje” = tylko MŚ i ME: IO z niepełnymi danymi (część meczów PZPN uznaje za nieoficjalne) nie
      // wchodzi do turniejów ani eliminacji (decyzja użytkownika 2026-12-19).
      const phaseless = match.competitionKey === 'FRIENDLY' || match.competitionKey === 'NATIONS_LEAGUE' || match.competitionKey === 'OTHER'
      if (phaseless || !stageSet.has(match.stageKey)) return false
    }
    if (fromYear !== null && match.year < fromYear) return false
    if (toYear !== null && match.year > toYear) return false
    if (venueSet.size > 0) {
      const venue = venueTypeFor(match, perspective)
      if (!venue || !venueSet.has(venue)) return false
    }
    if (confSet.size > 0 && (!match.opponentFederation || !confSet.has(match.opponentFederation))) return false
    if (state.opp && opponentKeyOf(match) !== state.opp) return false
    if (!options.skipCascade) {
      if (state.vcountry && match.venueCountryId !== state.vcountry) return false
      if (state.vcity && match.venueCityId !== state.vcity) return false
      if (state.vstadium && match.venueStadiumId !== state.vstadium) return false
    }
    return true
  }
}

// Które mecze przechodzą filtry: tablica po numerze meczu (idx) — sprawdzenie faktu to jeden odczyt.
export function allowedMatches(matches: readonly PublicMatch[], state: MatchFilterState, perspective: Perspective): Uint8Array {
  const allowed = new Uint8Array(matches.length)
  const predicate = makeMatchPredicate(state, perspective)
  for (const match of matches) if (predicate(match)) allowed[match.idx] = 1
  return allowed
}

export type FilterOption = { id: string; name: string }

export type MatchFilterOptions = {
  // Lata od najnowszego do najstarszego.
  years: string[]
  countries: FilterOption[]
  cities: FilterOption[]
  stadiums: FilterOption[]
  // Rywale Polski (kraje-następcy, np. „Rosja (w tym ZSRR)”); lista nie zależy od filtrów.
  opponents: FilterOption[]
}

const byName = (a: FilterOption, b: FilterOption) => POLISH_COLLATOR.compare(a.name, b.name)
const toOptions = (map: Map<string, string>) => [...map.entries()].map(([id, name]) => ({ id, name })).sort(byName)

// Listy wyboru z meczów, które mają fakty na danej karcie (np. mecze z występami w trybie).
// Kraj → miasto → stadion zawężają się kaskadowo; pozostałe filtry zawężają wszystkie trzy listy.
export function buildMatchFilterOptions(matches: Iterable<PublicMatch>, state: MatchFilterState, perspective: Perspective): MatchFilterOptions {
  const predicate = makeMatchPredicate(state, perspective, { skipCascade: true })
  const countries = new Map<string, string>()
  const cities = new Map<string, string>()
  const stadiums = new Map<string, string>()
  const opponents = new Map<string, { name: string; predecessors: Set<string> }>()
  let minYear = Infinity
  let maxYear = -Infinity
  for (const match of matches) {
    if (match.year < minYear) minYear = match.year
    if (match.year > maxYear) maxYear = match.year
    const opponentKey = opponentKeyOf(match)
    if (opponentKey) {
      const name = match.opponentSuccessorName ?? match.opponentCountryName ?? '—'
      const entry = opponents.get(opponentKey) ?? { name, predecessors: new Set<string>() }
      if (match.opponentCountryName && match.opponentCountryName !== name) entry.predecessors.add(match.opponentCountryName)
      opponents.set(opponentKey, entry)
    }
    if (!predicate(match)) continue
    if (match.venueCountryId && match.venueCountryName) countries.set(match.venueCountryId, match.venueCountryName)
    if (state.vcountry && match.venueCountryId !== state.vcountry) continue
    if (match.venueCityId && match.venueCityName) cities.set(match.venueCityId, match.venueCityName)
    if (state.vcity && match.venueCityId !== state.vcity) continue
    // Stadion pod obecną krótką nazwą (103) — jedna pozycja na obiekt, niezależnie od nazwy z dnia meczu.
    if (match.venueStadiumId && match.venueStadiumCurrentShortName) stadiums.set(match.venueStadiumId, match.venueStadiumCurrentShortName)
  }
  const years: string[] = []
  for (let year = maxYear; Number.isFinite(year) && year >= minYear; year -= 1) years.push(String(year))
  const opponentOptions = [...opponents.entries()]
    .map(([id, { name, predecessors }]) => ({
      id,
      name: predecessors.size > 0 ? `${name} (w tym ${[...predecessors].sort((a, b) => POLISH_COLLATOR.compare(a, b)).join(', ')})` : name,
    }))
    .sort(byName)
  return { years, countries: toOptions(countries), cities: toOptions(cities), stadiums: toOptions(stadiums), opponents: opponentOptions }
}

// ---------------------------------------------------------------------------
// Opis włączonych filtrów (linijka „Włączone” i podsumowania w nagłówkach sekcji panelu)
// ---------------------------------------------------------------------------

export type MatchFilterSectionId = 'period' | 'competition' | 'opponent' | 'venue'

// Jeden włączony filtr: etykieta + zmiana stanu, która go wyłącza.
export type ActiveMatchFilter = { key: string; section: MatchFilterSectionId; label: string; clear: Partial<MatchFilterState> }

const COMPETITION_LABELS: Record<FilterCompetitionKey, string> = {
  COMPETITIVE: 'O stawkę',
  WORLD_CUP: 'MŚ',
  EURO: 'ME',
  NATIONS_LEAGUE: 'LN',
  FRIENDLY: 'Towarzyskie',
}

const nameOf = (list: readonly FilterOption[], id: string, fallback: string) => list.find((option) => option.id === id)?.name ?? fallback

export function activeMatchFilters(state: MatchFilterState, options: MatchFilterOptions): ActiveMatchFilter[] {
  const out: ActiveMatchFilter[] = []
  if (state.from || state.to) {
    const label = state.from && state.to ? (state.from === state.to ? state.from : `${state.from}–${state.to}`) : state.from ? `od ${state.from}` : `do ${state.to}`
    out.push({ key: 'period', section: 'period', label, clear: { from: '', to: '' } })
  }
  if (competitionsNarrow(state.comp)) {
    for (const key of state.comp) {
      out.push({ key: `comp-${key}`, section: 'competition', label: COMPETITION_LABELS[key], clear: { comp: normalizeCompetitions(state.comp.filter((value) => value !== key)) } })
    }
  }
  for (const stage of STAGE_OPTIONS) {
    if (state.stage.includes(stage.key)) {
      out.push({ key: `stage-${stage.key}`, section: 'competition', label: stage.label, clear: { stage: state.stage.filter((value) => value !== stage.key) } })
    }
  }
  if (state.opp) out.push({ key: 'opp', section: 'opponent', label: nameOf(options.opponents, state.opp, 'rywal'), clear: { opp: null } })
  for (const federation of state.conf) {
    out.push({ key: `conf-${federation}`, section: 'opponent', label: federation, clear: { conf: state.conf.filter((value) => value !== federation) } })
  }
  for (const venue of VENUE_OPTIONS) {
    if (state.venue.includes(venue.key)) {
      out.push({ key: `venue-${venue.key}`, section: 'venue', label: venue.label, clear: { venue: state.venue.filter((value) => value !== venue.key) } })
    }
  }
  // Kaskada: wyłączenie kraju wyłącza też miasto i stadion, miasta — stadion.
  if (state.vcountry) out.push({ key: 'vcountry', section: 'venue', label: nameOf(options.countries, state.vcountry, 'kraj'), clear: { vcountry: null, vcity: null, vstadium: null } })
  if (state.vcity) out.push({ key: 'vcity', section: 'venue', label: nameOf(options.cities, state.vcity, 'miasto'), clear: { vcity: null, vstadium: null } })
  if (state.vstadium) out.push({ key: 'vstadium', section: 'venue', label: nameOf(options.stadiums, state.vstadium, 'stadion'), clear: { vstadium: null } })
  return out
}

// Wybór miasta / stadionu ustawia też wyższe poziomy kaskady (kraj, miasto).
export function cascadeVenueSelection(
  matches: Iterable<PublicMatch>,
  level: 'country' | 'city' | 'stadium',
  id: string | null
): Partial<Pick<MatchFilterState, 'vcountry' | 'vcity' | 'vstadium'>> {
  if (level === 'country') return { vcountry: id, vcity: null, vstadium: null }
  if (!id) return level === 'city' ? { vcity: null, vstadium: null } : { vstadium: null }
  let found: PublicMatch | null = null
  for (const match of matches) {
    if (level === 'city' ? match.venueCityId === id : match.venueStadiumId === id) {
      found = match
      break
    }
  }
  if (level === 'city') {
    return { vcity: id, vstadium: null, ...(found?.venueCountryId ? { vcountry: found.venueCountryId } : {}) }
  }
  return {
    vstadium: id,
    ...(found?.venueCityId ? { vcity: found.venueCityId } : {}),
    ...(found?.venueCountryId ? { vcountry: found.venueCountryId } : {}),
  }
}
