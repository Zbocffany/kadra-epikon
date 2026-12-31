/**
 * Wikidata dla klubów (2026-12-04). Identyfikator Wikidata (Q…) jest ten sam, jakkolwiek ChatGPT zapisze nazwę klubu,
 * więc dopasowuje klub z pliku importu do bazy na pewno („Racing Mechelen” = „KRC Mechelen”).
 *
 * - Link do Wikipedii z pliku → identyfikator (API Wikipedii: pageprops.wikibase_item, z przekierowaniami).
 * - Opis identyfikatora (nazwy, kraj, czy to klub) → sprawdzenie, czy pasuje do klubu z bazy, zanim zapiszemy
 *   identyfikator przy klubie (zły link od ChatGPT nie może przypiąć się do złego klubu).
 *
 * Zapytania tylko do publicznych API Wikipedii i Wikidata (tytuły artykułów, identyfikatory), z limitem czasu.
 * Błąd sieci nie psuje importu — wywołujący łapie wyjątek i dopasowuje po nazwie.
 */

import { foldText } from '@/lib/matchImport/normalize'

export const WIKIDATA_ID = /^Q[1-9][0-9]*$/
const USER_AGENT = 'match-import/1.0 (admin tool)'
const TIMEOUT_MS = 6000
const BATCH = 50

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>
export type WikiLink = { kind: 'wikipedia'; lang: string; title: string } | { kind: 'wikidata'; id: string }

/** Typy (P31) uznawane za klub: piłkarski (także kobiecy i rozwiązany), sportowy / wielosekcyjny, drużyna. */
const CLUB_TYPES = new Set([
  'Q476028', // association football club
  'Q103229495', // women's association football club
  'Q94579592', // defunct association football club
  'Q15944511', // association football team
  'Q847017', // sports club
  'Q13580678', // multi-sport club
  'Q12973014', // sports team
])

/** Link do Wikipedii albo Wikidata → tytuł artykułu (z językiem) albo identyfikator. Inne adresy → null. */
export function parseWikiLink(url: string | null | undefined): WikiLink | null {
  if (!url) return null
  let parsed: URL
  try {
    parsed = new URL(url.trim())
  } catch {
    return null
  }
  const host = parsed.hostname.toLowerCase()
  if (host === 'www.wikidata.org' || host === 'wikidata.org' || host === 'm.wikidata.org') {
    const id = parsed.pathname.match(/\/(?:wiki|entity)\/(Q[1-9][0-9]*)$/)?.[1]
    return id ? { kind: 'wikidata', id } : null
  }
  const lang = host.match(/^([a-z][a-z-]{1,11})\.(?:m\.)?wikipedia\.org$/)?.[1]
  if (!lang) return null
  let title: string | null = null
  try {
    if (parsed.pathname.startsWith('/wiki/')) title = decodeURIComponent(parsed.pathname.slice('/wiki/'.length))
    else title = parsed.searchParams.get('title')
  } catch {
    return null
  }
  title = title?.replace(/_/g, ' ').trim() ?? null
  // „…” — wzór z promptu, nie prawdziwy artykuł.
  if (!title || title.includes('…')) return null
  return { kind: 'wikipedia', lang, title }
}

/** „Q123”, „q123” albo adres strony Wikidata → „Q123”; inne → null. */
export function normalizeWikidataId(value: string | null | undefined): string | null {
  const text = (value ?? '').trim()
  if (!text) return null
  const upper = text.toUpperCase()
  if (WIKIDATA_ID.test(upper)) return upper
  const link = parseWikiLink(text)
  return link?.kind === 'wikidata' ? link.id : null
}

/** Zapytanie JSON do API Wikipedii / Wikidata z limitem czasu (wspólne dla klubów i miast). */
export async function getJson<T>(url: string, fetchImpl: FetchLike): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetchImpl(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return (await response.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

type PagePropsResponse = {
  query?: {
    normalized?: Array<{ from: string; to: string }>
    redirects?: Array<{ from: string; to: string }>
    pages?: Array<{ title: string; missing?: boolean; pageprops?: { wikibase_item?: string } }>
  }
}

/** Linki (Wikipedia / Wikidata) → identyfikatory Wikidata. Linki bez artykułu albo nie do Wikipedii są pomijane. */
export async function resolveWikidataIds(links: readonly string[], fetchImpl: FetchLike = fetch): Promise<Map<string, string>> {
  const result = new Map<string, string>()
  const byLang = new Map<string, Map<string, string[]>>()
  for (const link of new Set(links)) {
    const parsed = parseWikiLink(link)
    if (!parsed) continue
    if (parsed.kind === 'wikidata') {
      result.set(link, parsed.id)
      continue
    }
    const titles = byLang.get(parsed.lang) ?? new Map<string, string[]>()
    titles.set(parsed.title, [...(titles.get(parsed.title) ?? []), link])
    byLang.set(parsed.lang, titles)
  }
  for (const [lang, titles] of byLang) {
    const list = [...titles.keys()]
    for (let i = 0; i < list.length; i += BATCH) {
      const chunk = list.slice(i, i + BATCH)
      const params = new URLSearchParams({
        action: 'query',
        format: 'json',
        formatversion: '2',
        prop: 'pageprops',
        ppprop: 'wikibase_item',
        redirects: '1',
        titles: chunk.join('|'),
      })
      const data = await getJson<PagePropsResponse>(`https://${lang}.wikipedia.org/w/api.php?${params}`, fetchImpl)
      const normalized = new Map((data.query?.normalized ?? []).map((n) => [n.from, n.to]))
      const redirects = new Map((data.query?.redirects ?? []).map((r) => [r.from, r.to]))
      const idByTitle = new Map(
        (data.query?.pages ?? []).filter((p) => p.pageprops?.wikibase_item).map((p) => [p.title, p.pageprops!.wikibase_item!])
      )
      for (const title of chunk) {
        const normalizedTitle = normalized.get(title) ?? title
        const id = idByTitle.get(redirects.get(normalizedTitle) ?? normalizedTitle)
        if (id && WIKIDATA_ID.test(id)) for (const link of titles.get(title) ?? []) result.set(link, id)
      }
    }
  }
  return result
}

export type WikidataInfo = {
  id: string
  /** Nazwa do wyświetlenia (polska, angielska albo pierwsza dostępna). */
  label: string | null
  /** Etykiety, aliasy i tytuły artykułów — do porównania nazw. */
  names: string[]
  /** Kraj (P17) — polskie nazwy. */
  countries: string[]
  isClub: boolean
}

type Snak = { mainsnak?: { datavalue?: { value?: { id?: string } } } }
type Entity = {
  id?: string
  missing?: string
  redirects?: { from: string; to: string }
  labels?: Record<string, { value: string }>
  aliases?: Record<string, Array<{ value: string }>>
  sitelinks?: Record<string, { title: string }>
  claims?: Record<string, Snak[]>
}
const LANGUAGES = 'pl|en|de|fr|es|it|nl|pt'

async function getEntities(ids: readonly string[], props: string, fetchImpl: FetchLike, extra: Record<string, string> = {}) {
  const out: Record<string, Entity> = {}
  for (let i = 0; i < ids.length; i += BATCH) {
    const params = new URLSearchParams({ action: 'wbgetentities', format: 'json', ids: ids.slice(i, i + BATCH).join('|'), props, languages: LANGUAGES, ...extra })
    const data = await getJson<{ entities?: Record<string, Entity>; error?: unknown }>(`https://www.wikidata.org/w/api.php?${params}`, fetchImpl)
    if (data.error) throw new Error('Wikidata: błąd zapytania')
    Object.assign(out, data.entities ?? {})
  }
  return out
}

const claimIds = (entity: Entity, property: string) =>
  (entity.claims?.[property] ?? []).map((st) => st.mainsnak?.datavalue?.value?.id).filter((id): id is string => Boolean(id))

/** Opis identyfikatorów: nazwy, kraj, czy to klub. Identyfikatory nieistniejące są pomijane. */
export async function fetchWikidataInfo(ids: readonly string[], fetchImpl: FetchLike = fetch): Promise<Map<string, WikidataInfo>> {
  const valid = [...new Set(ids.filter((id) => WIKIDATA_ID.test(id)))]
  if (!valid.length) return new Map()
  const entities = await getEntities(valid, 'labels|aliases|claims|sitelinks', fetchImpl, { sitefilter: 'plwiki|enwiki' })
  const countryIds = [...new Set(Object.values(entities).flatMap((e) => claimIds(e, 'P17')))]
  const countries = countryIds.length ? await getEntities(countryIds, 'labels', fetchImpl) : {}
  const countryName = (id: string) => countries[id]?.labels?.pl?.value ?? countries[id]?.labels?.en?.value ?? null

  const result = new Map<string, WikidataInfo>()
  for (const [key, entity] of Object.entries(entities)) {
    if (entity.missing !== undefined || !entity.id) continue
    const labels = entity.labels ?? {}
    const names = [
      ...Object.values(labels).map((l) => l.value),
      ...Object.values(entity.aliases ?? {}).flatMap((list) => list.map((a) => a.value)),
      ...Object.values(entity.sitelinks ?? {}).map((s) => s.title),
    ]
    const info: WikidataInfo = {
      id: entity.id,
      label: labels.pl?.value ?? labels.en?.value ?? Object.values(labels)[0]?.value ?? null,
      names: [...new Set(names)],
      countries: claimIds(entity, 'P17').map(countryName).filter((n): n is string => Boolean(n)),
      isClub: claimIds(entity, 'P31').some((type) => CLUB_TYPES.has(type)),
    }
    result.set(key, info)
    result.set(entity.id, info)
    if (entity.redirects) result.set(entity.redirects.from, info)
  }
  return result
}

// Kraj klubu w bazie (dzisiejszy kraj miasta) i kraj w Wikidata bywają nazwane inaczej.
const COUNTRY_ALIASES: Record<string, string[]> = {
  anglia: ['wielka brytania'],
  szkocja: ['wielka brytania'],
  walia: ['wielka brytania'],
  'irlandia polnocna': ['wielka brytania'],
  chiny: ['chinska republika ludowa'],
  'republika poludniowej afryki': ['poludniowa afryka'],
  usa: ['stany zjednoczone'],
}

export function countryMatches(dbCountry: string, wikidataCountries: readonly string[]): boolean {
  const db = foldText(dbCountry)
  const accepted = new Set([db, ...(COUNTRY_ALIASES[db] ?? [])])
  return wikidataCountries.some((c) => accepted.has(foldText(c)))
}

const NAME_STOP = new Set(['fc', 'fk', 'sc', 'ac', 'as', 'cf', 'cd', 'sk', 'ks', 'club', 'klub', 'football', 'futbol', 'futebol', 'calcio', 'sport', 'sports', 'the', 'and', 'de', 'of', 'pilka', 'nozna'])
// Kropki znikają („K.R.C. Mechelen” → „krc mechelen”); skróty od 2 liter to słowa („KV” odróżnia KV od KRC Mechelen).
const nameTokens = (name: string) =>
  foldText(name.replace(/\./g, ''))
    .split(' ')
    .filter((t) => t.length >= 2 && !NAME_STOP.has(t))

/**
 * Czy identyfikator opisuje ten klub? null = pasuje; inaczej powód (do komunikatu).
 * Klub: musi być klubem; kraj zgodny (gdy obie strony go znają); nazwa — co najmniej dwa wspólne słowa
 * (jedno, gdy nazwa ma jedno słowo) z którąkolwiek nazwą klubu (obecna, dawne, z pliku).
 * „Dinamo Tbilisi” ≠ „Dinamo Batumi” (jedno wspólne słowo z dwóch).
 */
export function wikidataMismatch(info: WikidataInfo, club: { names: readonly string[]; country: string | null }): string | null {
  const label = info.label ? `„${info.label}”` : info.id
  if (!info.isClub) return `${info.id} (${label}) to nie klub`
  if (club.country && info.countries.length && !countryMatches(club.country, info.countries)) {
    return `${info.id} (${label}) to klub z kraju: ${info.countries.join(', ')}`
  }
  const known = new Set(info.names.flatMap(nameTokens))
  const fits = club.names.some((name) => {
    const tokens = [...new Set(nameTokens(name))]
    if (!tokens.length) return false
    const common = tokens.filter((t) => known.has(t)).length
    return common >= Math.min(2, tokens.length)
  })
  return fits ? null : `${info.id} (${label}) — nazwa nie pasuje`
}
