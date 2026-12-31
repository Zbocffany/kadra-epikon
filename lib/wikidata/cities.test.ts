import { describe, expect, it } from 'vitest'
import { checkCityEntity, describePlace, lookupCityCoordinates, otherPlacesWarning, politeFetch, voivodeshipFits, type CityQuery } from './cities'
import type { FetchLike } from './clubs'

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

type FakeEntity = {
  label: string
  description?: string
  types?: string[]
  country?: string
  coords?: [number, number] | null
  globe?: string
  plwiki?: string
  aliases?: string[]
}
const COUNTRIES: Record<string, string> = { Q36: 'Polska', Q32: 'Luksemburg', Q96: 'Meksyk', Q183: 'Niemcy', Q30: 'Stany Zjednoczone' }

function entity(id: string, e: FakeEntity) {
  const claim = (value: { id?: string; latitude?: number; longitude?: number; globe?: string }) => [{ rank: 'normal', mainsnak: { datavalue: { value } } }]
  return {
    id,
    labels: { pl: { value: e.label } },
    aliases: e.aliases ? { pl: e.aliases.map((value) => ({ value })) } : undefined,
    descriptions: e.description ? { pl: { value: e.description } } : undefined,
    sitelinks: e.plwiki ? { plwiki: { title: e.plwiki } } : undefined,
    claims: {
      P31: (e.types ?? ['Q515']).flatMap((type) => claim({ id: type })),
      ...(e.country ? { P17: claim({ id: e.country }) } : {}),
      ...(e.coords ? { P625: claim({ latitude: e.coords[0], longitude: e.coords[1], globe: e.globe ?? 'http://www.wikidata.org/entity/Q2' }) } : {}),
    },
  }
}

/** Udawane API: artykuły polskiej Wikipedii (tytuł → identyfikator albo „disambiguation”), wyszukiwanie, pozycje. */
function fakeApi(options: {
  articles?: Record<string, string | 'disambiguation'>
  search?: Record<string, string[]>
  entities: Record<string, FakeEntity>
}) {
  const calls: string[] = []
  const fetchImpl: FetchLike = async (url) => {
    calls.push(url)
    const parsed = new URL(url)
    const params = parsed.searchParams
    if (parsed.hostname.endsWith('wikipedia.org')) {
      const title = params.get('titles') ?? ''
      const hit = options.articles?.[title]
      if (!hit) return json({ query: { pages: [{ title, missing: true }] } })
      return json({ query: { pages: [{ title, pageprops: hit === 'disambiguation' ? { disambiguation: '' } : { wikibase_item: hit } }] } })
    }
    if (params.get('action') === 'wbsearchentities') {
      return json({ search: (options.search?.[`${params.get('language')}:${params.get('search')}`] ?? []).map((id) => ({ id })) })
    }
    const ids = (params.get('ids') ?? '').split('|')
    if (params.get('props') === 'labels') {
      return json({ entities: Object.fromEntries(ids.map((id) => [id, { id, labels: { pl: { value: COUNTRIES[id] ?? id } } }])) })
    }
    return json({ entities: Object.fromEntries(ids.map((id) => [id, options.entities[id] ? entity(id, options.entities[id]) : { id, missing: '' }])) })
  }
  return { fetchImpl, calls }
}

const lookup = (query: CityQuery, api: ReturnType<typeof fakeApi>) => lookupCityCoordinates(query, api.fetchImpl, 0)

describe('voivodeshipFits', () => {
  it('rdzeń województwa z polskiego opisu; „pomorskie” ≠ „kujawsko-pomorskie”', () => {
    expect(voivodeshipFits('Kujawsko-pomorskie', 'wieś w Polsce położona w województwie kujawsko-pomorskim, w powiecie')).toBe(true)
    expect(voivodeshipFits('Pomorskie', 'wieś w Polsce położona w województwie kujawsko-pomorskim')).toBe(false)
    expect(voivodeshipFits('Śląskie', 'miasto w województwie śląskim, na prawach powiatu')).toBe(true)
    expect(voivodeshipFits('Śląskie', 'stolica Litwy')).toBeNull()
    expect(voivodeshipFits(null, 'miasto w województwie śląskim')).toBeNull()
  })
})

describe('checkCityEntity', () => {
  const countries = new Map(Object.entries(COUNTRIES))
  const query = { name: 'Kraków', country: 'Polska' }
  it('miasto: współrzędne zaokrąglone do 5 miejsc', () => {
    const result = checkCityEntity(entity('Q31487', { label: 'Kraków', country: 'Q36', coords: [50.0613888, 19.9372222] }), query, countries)
    expect(result).toEqual({ ok: true, place: { id: 'Q31487', label: 'Kraków', description: null, lat: 50.06139, lon: 19.93722 } })
  })
  it('kraj, stan, brak współrzędnych, współrzędne spoza Ziemi, inny kraj', () => {
    const reason = (e: FakeEntity, q = query) => {
      const result = checkCityEntity(entity('Q1', e), q, countries)
      return result.ok ? null : result.reason
    }
    expect(reason({ label: 'Luksemburg', types: ['Q3624078', 'Q6256'], country: 'Q32', coords: [49.6, 6.1] }, { name: 'Luksemburg', country: 'Luksemburg' })).toContain('to kraj')
    expect(reason({ label: 'Querétaro', types: ['Q15149663'], country: 'Q96', coords: [20.6, -100.4] })).toContain('stan Meksyku')
    expect(reason({ label: 'Kraków', country: 'Q36', coords: null })).toContain('nie ma współrzędnych')
    expect(reason({ label: 'Kraków', country: 'Q36', coords: [1, 2], globe: 'http://www.wikidata.org/entity/Q405' })).toContain('nie ma współrzędnych')
    expect(reason({ label: 'Kraków', country: 'Q183', coords: [53.8, 12.1] })).toContain('leży w kraju: Niemcy')
    expect(reason({ label: 'Kraków', description: 'jezioro w Polsce', country: 'Q36', coords: [50, 20] })).toContain('nie miasto')
    expect(reason({ label: 'Luksemburg', description: 'kanton w Luksemburgu', country: 'Q32', coords: [49.6, 6.1] }, { name: 'Luksemburg', country: 'Luksemburg' })).toContain('nie miasto')
  })
})

describe('lookupCityCoordinates', () => {
  it('artykuł polskiej Wikipedii o tej nazwie; w wyszukiwaniu nie ma innego takiego miejsca — bez ostrzeżenia', async () => {
    const api = fakeApi({
      articles: { Kraków: 'Q31487' },
      search: { 'pl:Kraków': ['Q31487', 'Q1500'] },
      entities: {
        Q31487: { label: 'Kraków', description: 'miasto w Polsce', country: 'Q36', coords: [50.06139, 19.93722] },
        Q1500: { label: 'Kraków Główny', description: 'stacja kolejowa w Krakowie', country: 'Q36', coords: [50.07, 19.95] },
      },
    })
    const result = await lookup({ name: 'Kraków', country: 'Polska', voivodeship: 'Małopolskie' }, api)
    expect(result).toEqual(expect.objectContaining({ status: 'found', source: 'article', others: [] }))
    expect(result).toMatchObject({ place: { id: 'Q31487', lat: 50.06139 } })
  })

  it('artykuł o tej nazwie to inne miejsce w tym kraju (Hershey) — zapis z ostrzeżeniem o pozostałych', async () => {
    const api = fakeApi({
      articles: { Hershey: 'Q2177405' },
      search: { 'pl:Hershey': ['Q2177405', 'Q1027470', 'Q1150'] },
      entities: {
        Q2177405: { label: 'Hershey', description: 'village in Nebraska, USA', country: 'Q30', coords: [41.15806, -101.00167] },
        Q1027470: { label: 'Hershey', description: 'census-designated place in Pennsylvania', country: 'Q30', coords: [40.28583, -76.65028] },
        Q1150: { label: 'The Hershey Company', description: 'amerykański producent czekolady', country: 'Q30', coords: [40.28, -76.65] },
      },
    })
    const result = await lookup({ name: 'Hershey', country: 'Stany Zjednoczone' }, api)
    expect(result).toMatchObject({ status: 'found', source: 'article', place: { id: 'Q2177405' }, others: [{ id: 'Q1027470' }] })
    if (result.status !== 'found') throw new Error('found expected')
    expect(otherPlacesWarning(result.others)).toContain('Q1027470 „Hershey” — census-designated place in Pennsylvania')
    expect(otherPlacesWarning([])).toBe('')
  })

  it('artykuł o tej nazwie; błąd dodatkowego wyszukiwania nie psuje wyniku', async () => {
    const api = fakeApi({ articles: { Kraków: 'Q31487' }, entities: { Q31487: { label: 'Kraków', country: 'Q36', coords: [50.06, 19.94] } } })
    const failingSearch: FetchLike = async (url, init) => (url.includes('wbsearchentities') ? json({}, 500) : api.fetchImpl(url, init))
    expect(await lookupCityCoordinates({ name: 'Kraków', country: 'Polska' }, failingSearch, 0)).toMatchObject({ status: 'found', place: { id: 'Q31487' }, others: [] })
  })

  it('artykuł o kraju (Luksemburg) → wyszukiwanie; przy dwóch miejscach wygrywa to z artykułem w polskiej Wikipedii', async () => {
    const api = fakeApi({
      articles: { Luksemburg: 'Q32' },
      search: { 'pl:Luksemburg': ['Q32', 'Q1842', 'Q2000', 'Q2001'] },
      entities: {
        Q32: { label: 'Luksemburg', types: ['Q3624078'], country: 'Q32', coords: [49.77, 6.09] },
        Q1842: { label: 'Luksemburg', description: 'stolica Luksemburga', country: 'Q32', coords: [49.61, 6.13], plwiki: 'Luksemburg (miasto)' },
        Q2000: { label: 'Luksemburg', description: 'osada w Luksemburgu', country: 'Q32', coords: [49.9, 6.0] },
        Q2001: { label: 'Luksemburg', description: 'kanton w Luksemburgu', types: ['Q1146429'], country: 'Q32', coords: [49.6, 6.12] },
      },
    })
    const result = await lookup({ name: 'Luksemburg', country: 'Luksemburg' }, api)
    expect(result).toMatchObject({ status: 'found', source: 'search', place: { id: 'Q1842' }, others: [{ id: 'Q2000' }] })
  })

  it('kilka wsi o tej nazwie: rozstrzyga województwo; bez województwa — nic nie zapisujemy', async () => {
    const villages: Parameters<typeof fakeApi>[0] = {
      articles: { Walentynowo: 'disambiguation' },
      search: { 'pl:Walentynowo': ['Q7961713', 'Q7961714'] },
      entities: {
        Q7961713: { label: 'Walentynowo', description: 'wieś w Polsce położona w województwie wielkopolskim', country: 'Q36', coords: [52.6, 17.1], plwiki: 'Walentynowo (województwo wielkopolskie)' },
        Q7961714: { label: 'Walentynowo', description: 'wieś w województwie kujawsko-pomorskim', country: 'Q36', coords: [52.7686, 18.5994], plwiki: 'Walentynowo (województwo kujawsko-pomorskie)' },
      },
    }
    expect(await lookup({ name: 'Walentynowo', country: 'Polska', voivodeship: 'Kujawsko-pomorskie' }, fakeApi(villages))).toMatchObject({ status: 'found', place: { id: 'Q7961714' } })
    const ambiguous = await lookup({ name: 'Walentynowo', country: 'Polska' }, fakeApi(villages))
    expect(ambiguous).toMatchObject({ status: 'ambiguous', ids: ['Q7961713', 'Q7961714'] })
  })

  it('link z pliku importu ma pierwszeństwo przed nazwą; link do miejsca o innej nazwie — szukanie po nazwie', async () => {
    const link = 'https://pl.wikipedia.org/wiki/Ostrowiec_%C5%9Awi%C4%99tokrzyski'
    const ostrowiec = { label: 'Ostrowiec Świętokrzyski', description: 'miasto w województwie świętokrzyskim', country: 'Q36', coords: [50.93, 21.39] as [number, number] }
    // Artykuł pod tytułem z linku (tytuł inny niż nazwa w bazie — znaleziony tylko przez link).
    const viaLink = fakeApi({ articles: { 'Ostrowiec Świętokrzyski': 'Q105040' }, entities: { Q105040: { ...ostrowiec, aliases: ['Ostrowiec'] } } })
    expect(await lookup({ name: 'Ostrowiec', country: 'Polska', voivodeship: 'Świętokrzyskie', link }, viaLink)).toMatchObject({ status: 'found', source: 'link', place: { id: 'Q105040' } })
    // W okienku wpisano inne miasto — link pominięty, Kielce z artykułu o tej nazwie.
    const otherCity = fakeApi({
      articles: { 'Ostrowiec Świętokrzyski': 'Q105040', Kielce: 'Q102317' },
      entities: { Q105040: ostrowiec, Q102317: { label: 'Kielce', description: 'miasto w województwie świętokrzyskim', country: 'Q36', coords: [50.87, 20.63] } },
    })
    expect(await lookup({ name: 'Kielce', country: 'Polska', voivodeship: 'Świętokrzyskie', link }, otherCity)).toMatchObject({ status: 'found', source: 'article', place: { id: 'Q102317' } })
  })

  it('identyfikator zapisany przy mieście — tylko on, bez szukania', async () => {
    const api = fakeApi({ articles: { Kraków: 'Q31487' }, entities: { Q999: { label: 'Kraków', country: 'Q36', coords: null } } })
    const result = await lookup({ name: 'Kraków', country: 'Polska', wikidataId: 'Q999' }, api)
    expect(result).toMatchObject({ status: 'none' })
    expect(api.calls.every((url) => url.includes('wbgetentities'))).toBe(true)
  })

  it('nic nie pasuje — komunikat z nazwą i krajem', async () => {
    const result = await lookup({ name: 'Xyz', country: 'Polska' }, fakeApi({ entities: {} }))
    expect(result).toMatchObject({ status: 'none' })
    expect(result.status === 'none' && result.message).toContain('„Xyz” (Polska)')
  })
})

describe('politeFetch', () => {
  it('po 429 jedno ponowienie po czasie z nagłówka Retry-After', async () => {
    let calls = 0
    const base: FetchLike = async () => (++calls === 1 ? json({}, 429, { 'retry-after': '0' }) : json({ ok: true }))
    const response = await politeFetch(base, 0)('https://www.wikidata.org/w/api.php')
    expect(response.status).toBe(200)
    expect(calls).toBe(2)
  })
  it('czekanie po 429 tylko raz na całe wyszukiwanie — kolejne 429 wraca od razu', async () => {
    let calls = 0
    const base: FetchLike = async () => (++calls === 2 ? json({ ok: true }) : json({}, 429, { 'retry-after': '0' }))
    const polite = politeFetch(base, 0)
    expect((await polite('https://www.wikidata.org/w/api.php?a')).status).toBe(200)
    expect((await polite('https://www.wikidata.org/w/api.php?b')).status).toBe(429)
    expect(calls).toBe(3)
  })
})

describe('describePlace', () => {
  it('identyfikator, nazwa i opis', () => {
    expect(describePlace({ id: 'Q84', label: 'Londyn', description: 'stolica Wielkiej Brytanii', lat: 51.5, lon: -0.13 })).toBe('Q84 „Londyn” — stolica Wielkiej Brytanii')
  })
})
