/**
 * Wikidata dla miast (2026-12-30, prośba użytkownika): współrzędne nowego miasta w adminie (formularz Miasta, okienka
 * „Nowe miasto” w meczu, klubie, osobie i imporcie) i przycisk „Pobierz z Wikidata” na stronie miasta. Kolejność:
 *
 * 1. identyfikator zapisany przy mieście (strona miasta) — tylko on, bez szukania;
 * 2. link z pliku importu (sekcja [MIASTA]: artykuł Wikipedii albo strona Wikidata);
 * 3. artykuł polskiej Wikipedii o nazwie z bazy (jak przy wypełnieniu 107);
 * 4. wyszukiwanie w Wikidata (pl, en): ta sama nazwa, ten sam kraj, współrzędne.
 *
 * Każdy kandydat przechodzi sprawdzenie: nie kraj / stan / prowincja / strona ujednoznaczniająca / klub / stadion
 * (P31 — przy 107 „Luksemburg” i „Andora” dawały kraj, „Querétaro” — stan), współrzędne na Ziemi (P625), kraj (P17)
 * zgodny z dzisiejszym krajem miasta, w Polsce — województwo z opisu zgodne z bazą. Przy kilku pasujących
 * miejscach rozstrzyga województwo, potem artykuł w polskiej Wikipedii; dalej — nic nie zapisujemy (komunikat).
 * Artykuł o tej nazwie bywa innym miejscem (test 2026-12-30: „Hershey” w polskiej Wikipedii to wieś w Nebrasce, mecz
 * był w Pensylwanii) — przy trafieniu z artykułu albo z rozstrzygnięcia przez artykuł wynik niesie też inne pasujące
 * miejsca (`others`), a komunikat w adminie ostrzega, żeby sprawdzić.
 * Zapytania tylko do publicznych API (nazwa i kraj miasta), z limitem czasu; błąd sieci łapie wywołujący.
 */

import { foldText } from '@/lib/matchImport/normalize'
import { countryMatches, getJson, resolveWikidataIds, WIKIDATA_ID, type FetchLike } from '@/lib/wikidata/clubs'

export type CityPlace = { id: string; label: string | null; description: string | null; lat: number; lon: number }
export type CityLookup =
  // others — inne miejsca o tej nazwie w tym kraju (do sprawdzenia przez admina); puste, gdy wybór był pewny.
  | { status: 'found'; place: CityPlace; source: 'id' | 'link' | 'article' | 'search'; others: CityPlace[] }
  | { status: 'none'; message: string }
  | { status: 'ambiguous'; message: string; ids: string[] }
export type CityQuery = {
  name: string
  // Dzisiejszy kraj miasta (nazwa z bazy, np. „Anglia”); null — bez sprawdzenia kraju.
  country: string | null
  // Województwo z bazy („Kujawsko-pomorskie”) — tylko miasta w Polsce.
  voivodeship?: string | null
  link?: string | null
  wikidataId?: string | null
}

// Typy (P31), które nie są miastem — z nazwą do komunikatu.
const NOT_CITY_TYPES: Record<string, string> = {
  Q6256: 'kraj',
  Q3624078: 'kraj',
  Q7275: 'państwo',
  Q35657: 'stan USA',
  Q107390: 'kraj związkowy / stan',
  Q1221156: 'kraj związkowy Niemiec',
  Q15149663: 'stan Meksyku',
  Q10864048: 'region (stan, prowincja)',
  Q34876: 'prowincja',
  Q4167410: 'strona ujednoznaczniająca',
  Q5: 'osoba',
  Q476028: 'klub piłkarski',
  Q483110: 'stadion',
  Q1248784: 'lotnisko',
  Q55488: 'stacja kolejowa',
}
// Opis zaczynający się od rodzaju obiektu innego niż miejscowość (wyszukiwanie zwraca też jeziora, zamki, lotniska
// i jednostki administracyjne o nazwie miasta — kanton „Luksemburg”, powiat). „Commune” zostaje (gminy we Francji
// to miasta: „commune in Seine-Saint-Denis”).
const NOT_SETTLEMENT_DESCRIPTION =
  /^(stadion|stadium|lotnisko|airport|port lotniczy|klub|club|football club|stacja|station|railway station|jezioro|lake|rzeka|river|góra|szczyt|mountain|zamek|castle|parafia|parish|kanton|canton|powiat|county|okręg|dystrykt|district|prowincja|province|region|województwo)\b/i
const LANGUAGES = 'pl|en|de|fr|es|it|nl|pt'
const SEARCH_LIMIT = '12'
// Wikimedia ogranicza serie zapytań (HTTP 429 z Retry-After, przy próbach 2026-12-30 — 7 s): zapytania jedno po
// drugim z przerwą, przy 429 jedno ponowienie po czasie z nagłówka (najwyżej 8 s) — raz na całe wyszukiwanie, bo admin
// czeka na zapis miasta; kolejne 429 kończy wyszukiwanie błędem („Wikidata nie odpowiada”).
const GAP_MS = 250
const MAX_WAIT_MS = 8000
const TIMEOUT_MS = 6000
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** `fetch` z przerwą między zapytaniami i jednym ponowieniem po 429 na całość (każda próba z własnym limitem czasu). */
export function politeFetch(fetchImpl: FetchLike, gapMs = GAP_MS): FetchLike {
  let last = 0
  let retried = false
  return async (url, init) => {
    const { signal: _outer, ...rest } = init ?? {}
    void _outer
    for (let attempt = 0; ; attempt++) {
      const wait = last + gapMs - Date.now()
      if (wait > 0) await sleep(wait)
      last = Date.now()
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
      let response: Response
      try {
        response = await fetchImpl(url, { ...rest, signal: controller.signal })
      } finally {
        clearTimeout(timer)
      }
      if (response.status !== 429 || attempt > 0 || retried) return response
      retried = true
      const header = response.headers.get('retry-after')
      const seconds = header === null ? Number.NaN : Number(header)
      await sleep(Math.min(MAX_WAIT_MS, Number.isFinite(seconds) ? seconds * 1000 : 2000))
    }
  }
}

type Claim = { rank?: string; mainsnak?: { datavalue?: { value?: { id?: string; latitude?: number; longitude?: number; globe?: string } } } }
type Entity = {
  id?: string
  missing?: string
  labels?: Record<string, { value: string }>
  aliases?: Record<string, Array<{ value: string }>>
  descriptions?: Record<string, { value: string }>
  sitelinks?: Record<string, { title: string }>
  claims?: Record<string, Claim[]>
}

const claimIds = (entity: Entity, property: string) =>
  (entity.claims?.[property] ?? [])
    .filter((claim) => claim.rank !== 'deprecated')
    .map((claim) => claim.mainsnak?.datavalue?.value?.id)
    .filter((id): id is string => Boolean(id))

// Współrzędne (P625): ranga „preferowana”, inaczej pierwsza; tylko na Ziemi (Q2); 5 miejsc po przecinku (kolumny 106).
function coordinatesOf(entity: Entity): { lat: number; lon: number } | null {
  const claims = (entity.claims?.P625 ?? []).filter((claim) => claim.rank !== 'deprecated' && claim.mainsnak?.datavalue?.value)
  const value = (claims.find((claim) => claim.rank === 'preferred') ?? claims[0])?.mainsnak?.datavalue?.value
  if (!value || typeof value.latitude !== 'number' || typeof value.longitude !== 'number') return null
  if (value.globe && !value.globe.endsWith('/Q2')) return null
  const round = (x: number) => Math.round(x * 1e5) / 1e5
  return { lat: round(value.latitude), lon: round(value.longitude) }
}

const labelOf = (entity: Entity) => entity.labels?.pl?.value ?? entity.labels?.en?.value ?? Object.values(entity.labels ?? {})[0]?.value ?? null
const descriptionOf = (entity: Entity) => entity.descriptions?.pl?.value ?? entity.descriptions?.en?.value ?? null
// Tytuł artykułu bez dopisku w nawiasie („Walentynowo (powiat sępoleński)” → „Walentynowo”).
const plainTitle = (title: string) => title.replace(/\s*\([^)]*\)\s*$/, '')

function namesOf(entity: Entity): string[] {
  return [
    ...Object.values(entity.labels ?? {}).map((label) => label.value),
    ...Object.values(entity.aliases ?? {}).flatMap((list) => list.map((alias) => alias.value)),
    ...Object.values(entity.sitelinks ?? {}).map((link) => plainTitle(link.title)),
  ]
}

// Województwo z polskiego opisu („wieś w Polsce położona w województwie kujawsko-pomorskim, …”): null = opis go nie
// podaje; inaczej — czy zgodne z bazą (porównanie rdzeni: „kujawsko-pomorsk”, nie myli z „pomorskim”).
export function voivodeshipFits(voivodeship: string | null | undefined, description: string | null): boolean | null {
  if (!voivodeship || !description) return null
  const found = description.toLowerCase().match(/wojew[óo]dztwie\s+([a-ząćęłńóśźż-]+)/)
  if (!found) return null
  const stem = (word: string) => word.toLowerCase().replace(/(ie|im|iego)$/, '')
  return stem(found[1]) === stem(voivodeship)
}

type Checked = { ok: true; place: CityPlace } | { ok: false; reason: string }

/** Czy pozycja Wikidata to to miasto (typ, współrzędne, kraj, województwo)? Kraje — nazwy polskie z `countryNames`. */
export function checkCityEntity(entity: Entity | undefined, query: CityQuery, countryNames: ReadonlyMap<string, string>): Checked {
  if (!entity || entity.missing !== undefined || !entity.id) return { ok: false, reason: 'nie ma takiej pozycji w Wikidata' }
  const label = labelOf(entity)
  const name = label ? `${entity.id} „${label}”` : entity.id
  const wrongType = claimIds(entity, 'P31').map((type) => NOT_CITY_TYPES[type]).find(Boolean)
  if (wrongType) return { ok: false, reason: `${name} to ${wrongType}, nie miasto` }
  const description = descriptionOf(entity)
  if (description && NOT_SETTLEMENT_DESCRIPTION.test(description)) return { ok: false, reason: `${name} to „${description}”, nie miasto` }
  const coordinates = coordinatesOf(entity)
  if (!coordinates) return { ok: false, reason: `${name} nie ma współrzędnych w Wikidata` }
  const countries = claimIds(entity, 'P17').map((id) => countryNames.get(id)).filter((country): country is string => Boolean(country))
  if (query.country && countries.length > 0 && !countryMatches(query.country, countries)) {
    return { ok: false, reason: `${name} leży w kraju: ${countries.join(', ')}` }
  }
  if (voivodeshipFits(query.voivodeship, entity.descriptions?.pl?.value ?? null) === false) {
    return { ok: false, reason: `${name} leży w innym województwie (${entity.descriptions?.pl?.value})` }
  }
  return { ok: true, place: { id: entity.id, label, description, ...coordinates } }
}

async function fetchEntities(ids: readonly string[], fetchImpl: FetchLike): Promise<Record<string, Entity>> {
  const valid = [...new Set(ids.filter((id) => WIKIDATA_ID.test(id)))]
  if (valid.length === 0) return {}
  const params = new URLSearchParams({
    action: 'wbgetentities',
    format: 'json',
    ids: valid.slice(0, 50).join('|'),
    props: 'labels|aliases|descriptions|claims|sitelinks',
    languages: LANGUAGES,
    sitefilter: 'plwiki',
  })
  const data = await getJson<{ entities?: Record<string, Entity>; error?: unknown }>(`https://www.wikidata.org/w/api.php?${params}`, fetchImpl)
  if (data.error) throw new Error('Wikidata: błąd zapytania')
  return data.entities ?? {}
}

// Polskie nazwy krajów (P17) wszystkich kandydatów — jedno zapytanie.
async function fetchCountryNames(entities: readonly Entity[], fetchImpl: FetchLike): Promise<Map<string, string>> {
  const ids = [...new Set(entities.flatMap((entity) => claimIds(entity, 'P17')))].slice(0, 50)
  if (ids.length === 0) return new Map()
  const params = new URLSearchParams({ action: 'wbgetentities', format: 'json', ids: ids.join('|'), props: 'labels', languages: 'pl|en' })
  const data = await getJson<{ entities?: Record<string, Entity> }>(`https://www.wikidata.org/w/api.php?${params}`, fetchImpl)
  const names = new Map<string, string>()
  for (const [id, entity] of Object.entries(data.entities ?? {})) {
    const name = entity.labels?.pl?.value ?? entity.labels?.en?.value
    if (name) names.set(id, name)
  }
  return names
}

async function checkIds(ids: readonly string[], query: CityQuery, fetchImpl: FetchLike) {
  const entities = await fetchEntities(ids, fetchImpl)
  const countryNames = await fetchCountryNames(Object.values(entities), fetchImpl)
  return ids.map((id) => ({ id, entity: entities[id], check: checkCityEntity(entities[id], query, countryNames) }))
}

// Artykuł polskiej Wikipedii o tytule = nazwa z bazy → identyfikator (strona ujednoznaczniająca — null).
async function plwikiArticleId(name: string, fetchImpl: FetchLike): Promise<string | null> {
  const params = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', prop: 'pageprops', ppprop: 'wikibase_item|disambiguation', redirects: '1', titles: name })
  const data = await getJson<{ query?: { pages?: Array<{ missing?: boolean; pageprops?: { wikibase_item?: string; disambiguation?: string } }> } }>(
    `https://pl.wikipedia.org/w/api.php?${params}`,
    fetchImpl,
  )
  const page = data.query?.pages?.[0]
  if (!page || page.missing || !page.pageprops || page.pageprops.disambiguation !== undefined) return null
  const id = page.pageprops.wikibase_item
  return id && WIKIDATA_ID.test(id) ? id : null
}

async function searchIds(name: string, language: 'pl' | 'en', fetchImpl: FetchLike): Promise<string[]> {
  const params = new URLSearchParams({ action: 'wbsearchentities', format: 'json', type: 'item', limit: SEARCH_LIMIT, language, uselang: 'pl', search: name })
  const data = await getJson<{ search?: Array<{ id: string }> }>(`https://www.wikidata.org/w/api.php?${params}`, fetchImpl)
  return [...new Set((data.search ?? []).map((hit) => hit.id).filter((id) => WIKIDATA_ID.test(id)))]
}

const where = (query: CityQuery) => `„${query.name}”${query.country ? ` (${query.country})` : ''}`

/** Współrzędne miasta z Wikidata — patrz opis pliku. `gapMs` — przerwa między zapytaniami (testy: 0). */
export async function lookupCityCoordinates(query: CityQuery, fetchBase: FetchLike = fetch, gapMs = GAP_MS): Promise<CityLookup> {
  const fetchImpl = politeFetch(fetchBase, gapMs)
  const reasons: string[] = []

  // 1. Identyfikator zapisany przy mieście — tylko on.
  if (query.wikidataId) {
    const [result] = await checkIds([query.wikidataId], query, fetchImpl)
    return result.check.ok ? { status: 'found', place: result.check.place, source: 'id', others: [] } : { status: 'none', message: result.check.reason }
  }

  // 2. Link z pliku importu — tylko do miejsca o tej nazwie (w okienku można wpisać inne miasto niż w pliku).
  const wanted = foldText(query.name)
  if (query.link) {
    const id = (await resolveWikidataIds([query.link], fetchImpl)).get(query.link)
    if (id) {
      const [result] = await checkIds([id], query, fetchImpl)
      const sameName = result.entity ? namesOf(result.entity).some((name) => foldText(name) === wanted) : false
      if (result.check.ok && sameName) return { status: 'found', place: result.check.place, source: 'link', others: [] }
      reasons.push(`link z pliku: ${result.check.ok ? `${describePlace(result.check.place)} — inna nazwa niż „${query.name}”` : result.check.reason}`)
    } else {
      reasons.push('link z pliku nie prowadzi do artykułu z Wikidata')
    }
  }

  // Wyszukiwanie: ta sama nazwa (etykieta, alias albo tytuł artykułu), pozycja przechodzi sprawdzenie.
  const fitting = async (language: 'pl' | 'en', skip: string | null) =>
    (await checkIds((await searchIds(query.name, language, fetchImpl)).filter((id) => id !== skip), query, fetchImpl)).filter(
      (result): result is typeof result & { check: { ok: true; place: CityPlace } } =>
        result.check.ok && Boolean(result.entity) && namesOf(result.entity!).some((name) => foldText(name) === wanted),
    )

  // 3. Artykuł polskiej Wikipedii o tej nazwie; inne pasujące miejsca z wyszukiwania (po polsku) — do ostrzeżenia
  // (błąd tego dodatkowego zapytania nie psuje wyniku). W Polsce z województwem — tylko w tym województwie.
  const articleId = await plwikiArticleId(query.name, fetchImpl)
  if (articleId) {
    const [result] = await checkIds([articleId], query, fetchImpl)
    if (result.check.ok) {
      const others = await fitting('pl', articleId).catch(() => [])
      const sameArea = query.voivodeship
        ? others.filter((other) => voivodeshipFits(query.voivodeship, other.entity?.descriptions?.pl?.value ?? null) !== false)
        : others
      return { status: 'found', place: result.check.place, source: 'article', others: sameArea.map((other) => other.check.place) }
    }
    reasons.push(`artykuł Wikipedii: ${result.check.reason}`)
  }

  // 4. Wyszukiwanie po polsku, a gdy nic nie pasuje — po angielsku (mniej zapytań).
  let found = await fitting('pl', articleId)
  if (found.length === 0) found = await fitting('en', articleId)
  if (found.length === 1) return { status: 'found', place: found[0].check.place, source: 'search', others: [] }
  if (found.length > 1) {
    // Kilka miejsc: województwo z opisu (pewne), potem artykuł w polskiej Wikipedii (z ostrzeżeniem).
    const byVoivodeship = found.filter((result) => voivodeshipFits(query.voivodeship, result.entity?.descriptions?.pl?.value ?? null) === true)
    if (byVoivodeship.length === 1) return { status: 'found', place: byVoivodeship[0].check.place, source: 'search', others: [] }
    const pool = byVoivodeship.length > 1 ? byVoivodeship : found
    const withArticle = pool.filter((result) => result.entity?.sitelinks?.plwiki)
    if (withArticle.length === 1) {
      const others = pool.filter((result) => result !== withArticle[0]).map((result) => result.check.place)
      return { status: 'found', place: withArticle[0].check.place, source: 'search', others }
    }
    const ids = pool.map((result) => result.id)
    return { status: 'ambiguous', ids, message: `w Wikidata jest kilka miejsc ${where(query)}: ${ids.slice(0, 5).join(', ')}${ids.length > 5 ? '…' : ''}` }
  }
  return { status: 'none', message: [`w Wikidata nie ma pasującego miejsca ${where(query)}`, ...reasons].join('; ') }
}

/** Opis znalezionego miejsca do komunikatu: „Q31487 „Kraków” — miasto na prawach powiatu…”. */
export function describePlace(place: CityPlace): string {
  return `${place.id}${place.label ? ` „${place.label}”` : ''}${place.description ? ` — ${place.description}` : ''}`
}

/** Ostrzeżenie o innych miejscach o tej nazwie (pusty napis, gdy ich nie ma) — do komunikatu po zapisie. */
export function otherPlacesWarning(others: readonly CityPlace[]): string {
  if (others.length === 0) return ''
  const shown = others.slice(0, 3).map(describePlace).join('; ')
  return `Sprawdź, czy to właściwe miejsce — w tym kraju jest też: ${shown}${others.length > 3 ? ` i ${others.length - 3} innych` : ''}. Inne miejsce: wpisz jego identyfikator Wikidata na stronie miasta (Edytuj) i kliknij „Pobierz z Wikidata”.`
}
