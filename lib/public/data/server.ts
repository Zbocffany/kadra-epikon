// Serwerowa część publicznych zbiorów danych: źródła (funkcje SQL) i cache.
// Tylko dla serwera (route handler / server component / akcje admina) — używa klucza service_role.
//
// Cache:
//   * klucz = nazwa zbioru + format + wersja public cache (getPublicCacheKey) — zmiana danych = nowy klucz;
//   * zbiór jest zapisywany w kawałkach (≤ CHUNK_CHARS znaków), więc limit 2 MB na wpis unstable_cache
//     nie ogranicza rozmiaru zbioru; kawałki mają w kluczu skrót treści, więc nie mieszają się między przeliczeniami;
//   * przekroczenie progów rozmiaru zapisuje ostrzeżenie w logu (raz na wersję zbioru).

import { createHash } from 'node:crypto'
import { unstable_cache } from 'next/cache'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { getPublicCacheKey } from '@/lib/db/publicCache'
import { PUBLIC_DATASETS, type PublicDatasetName } from '@/lib/public/data/registry'
import type { CoachesDataset } from '@/lib/public/coaches/coaches'
import type { MatchCatalogDataset } from '@/lib/public/matches/catalog'
import type { PlayersDataset } from '@/lib/public/players/players'
import type { RefereesDataset } from '@/lib/public/referees/referees'
import type { BirthplacesDataset } from '@/lib/public/venues/birthplaces'
import type { PlayerClubsDataset } from '@/lib/public/clubs/clubs'
import type { SearchIndexDataset } from '@/lib/public/search/search'
import type { CountriesDataset } from '@/lib/public/countries/countryNames'
import type { MatchSummaryDataset } from '@/lib/public/matches/summary'

// ---------------------------------------------------------------------------
// Źródła: jedna funkcja SQL może zasilać kilka zbiorów (piłkarze Polski i rywali).
// ---------------------------------------------------------------------------

type PlayersPartKey = 'people' | 'facts' | 'extras' | 'hatTricks' | 'goalMinutes' | 'teamGoals' | 'subOn'
type PlayersSourceData = Omit<PlayersDataset, PlayersPartKey> & {
  poland: Pick<PlayersDataset, PlayersPartKey>
  rivals: Pick<PlayersDataset, PlayersPartKey>
}

type SourceDef = {
  rpc: string
  split: (raw: unknown) => Partial<Record<PublicDatasetName, { version: number }>>
}

const SOURCES = {
  catalog: {
    rpc: 'get_public_match_catalog',
    split: (raw) => {
      const catalog = raw as MatchCatalogDataset
      // Format 3 wymaga migracji 070. Bez niej błąd zamiast zapisania w cache zbioru bez nowych pól
      // (cache trzyma go do zmiany wersji danych, a sama migracja wersji nie zmienia).
      if (!Array.isArray(catalog.federations)) {
        throw new Error('get_public_match_catalog zwraca katalog bez konfederacji — nałóż migrację 070')
      }
      // Format 4 (086): miasto z województwem i dzisiejszym krajem — [id, name, voivodeship, todayCountryIdx].
      if (catalog.cities.some((city) => city.length < 4)) {
        throw new Error('get_public_match_catalog zwraca miasta bez województwa i dzisiejszego kraju — nałóż migrację 086')
      }
      // Format 5 (098): minuta przerwania na końcu krotki meczu (null = mecz rozegrany do końca).
      if (catalog.matches.some((match) => match.length < 27)) {
        throw new Error('get_public_match_catalog zwraca mecze bez minuty przerwania — nałóż migrację 098')
      }
      // Format 6 (101): rok edycji MŚ / ME / LN na końcu krotki meczu (null = mecz bez edycji).
      if (catalog.matches.some((match) => match.length < 28)) {
        throw new Error('get_public_match_catalog zwraca mecze bez roku edycji — nałóż migrację 101')
      }
      // Format 8 (108): współrzędne na końcu krotki miasta — [id, name, voivodeship, todayCountryIdx, lat, lon].
      if (catalog.cities.some((city) => city.length < 6)) {
        throw new Error('get_public_match_catalog zwraca miasta bez współrzędnych — nałóż migrację 108')
      }
      return { 'match-catalog': catalog }
    },
  },
  players: {
    rpc: 'get_public_players_data',
    split: (raw) => {
      const data = raw as PlayersSourceData
      const part = (key: 'poland' | 'rivals'): PlayersDataset => ({
        version: data.version,
        countries: data.countries,
        people: data[key].people,
        facts: data[key].facts,
        // Od migracji 076 (karne, samobóje, bramkarze); wcześniej brak — dekoder przyjmuje zera.
        extras: data[key].extras ?? [],
        // Od migracji 085 (klasyczne hat-tricki); wcześniej brak — dekoder przyjmuje, że żadnego.
        hatTricks: data[key].hatTricks ?? [],
        // Od migracji 088 (minuty goli, tylko Polska); wcześniej brak — widok „Najszybciej” bez minut.
        goalMinutes: data[key].goalMinutes ?? [],
        // Od migracji 089 (gole Polski po kolei, tylko Polska); wcześniej brak — Okrągłe liczby bez strzelca N-tego gola.
        teamGoals: data[key].teamGoals ?? [],
        // Od migracji 090 (minuty wejść z ławki, tylko Polska); wcześniej brak — numer debiutanta z ławki wspólny w meczu.
        subOn: data[key].subOn ?? [],
      })
      return { 'players-poland': part('poland'), 'players-rivals': part('rivals') }
    },
  },
  coaches: {
    rpc: 'get_public_coaches_data',
    split: (raw) => ({ coaches: raw as CoachesDataset }),
  },
  referees: {
    rpc: 'get_public_referees_data',
    split: (raw) => ({ referees: raw as RefereesDataset }),
  },
  birthplaces: {
    rpc: 'get_public_player_birthplaces',
    split: (raw) => {
      const birthplaces = raw as BirthplacesDataset
      // Format 3 (108): współrzędne na końcu krotki miasta — bez nich błąd zamiast zapisania w cache starego kształtu.
      if (birthplaces.cities.some((city) => city.length < 7)) {
        throw new Error('get_public_player_birthplaces zwraca miasta bez współrzędnych — nałóż migrację 108')
      }
      return { 'player-birthplaces': birthplaces }
    },
  },
  searchIndex: {
    rpc: 'get_public_search_index',
    split: (raw) => {
      const index = raw as SearchIndexDataset
      // Format 2 wymaga migracji 074 (wagi krajów, miast, stadionów). Bez niej błąd zamiast zapisania w cache
      // indeksu bez wag (cache trzyma go do zmiany wersji danych, a sama migracja wersji nie zmienia).
      if (index.countries.some((row) => row.length < 4) || index.stadiums.some((row) => row.length < 5)) {
        throw new Error('get_public_search_index zwraca indeks bez wag krajów / stadionów — nałóż migrację 074')
      }
      return { 'search-index': index }
    },
  },
  countries: {
    rpc: 'get_public_countries',
    split: (raw) => ({ countries: raw as CountriesDataset }),
  },
  matchSummary: {
    rpc: 'get_public_match_summary',
    split: (raw) => {
      const summary = raw as MatchSummaryDataset
      // Format 6 wymaga migracji 095 (kolejność zdarzeń, kartki, zmiany, wyjściowe składy, sędzia), 096 (wejście
      // i zejście zmienników), 100 (skład Polski) i 102 (wiek 1. składu rywala). Bez nich błąd zamiast zapisania w cache
      // zbioru w starym kształcie pod kluczem nowego formatu.
      if (
        !Array.isArray(summary.countries) ||
        summary.matches.some((row) => row.length < 11 || row[3].some((goal) => goal.length < 7) || row[5].some((card) => card.length < 9) || row[6].some((sub) => sub.length < 6))
      ) {
        throw new Error('get_public_match_summary zwraca zbiór bez kartek / zmian / wejść zmienników / składu Polski / wieku rywala — nałóż migracje 095, 096, 100 i 102')
      }
      return { 'match-summary': summary }
    },
  },
  playerClubs: {
    rpc: 'get_public_player_clubs',
    split: (raw) => {
      const data = raw as { version: number; poland: Omit<PlayerClubsDataset, 'version'>; rivals: Omit<PlayerClubsDataset, 'version'> }
      // Format 2 wymaga migracji 104 (miasto klubu i kraj miasta w okresach) — bez niej błąd zamiast zapisania w cache
      // zbioru w starym kształcie pod kluczem nowego formatu.
      if (!Array.isArray(data.poland?.countries) || !Array.isArray(data.rivals?.countries)) {
        throw new Error('get_public_player_clubs zwraca zbiór bez kraju miasta klubu w okresach — nałóż migrację 104')
      }
      // Format 3 wymaga migracji 105 (konfederacje krajów klubów).
      if (!Array.isArray(data.poland?.federations) || !Array.isArray(data.rivals?.federations)) {
        throw new Error('get_public_player_clubs zwraca zbiór bez konfederacji krajów klubów — nałóż migrację 105')
      }
      return {
        'player-clubs-poland': { version: data.version, ...data.poland },
        'player-clubs-rivals': { version: data.version, ...data.rivals },
      }
    },
  },
} satisfies Record<string, SourceDef>

type SourceName = keyof typeof SOURCES

// Źródło i tagi cache każdego zbioru (tagi wg konwencji public-<domena>, patrz .github/copilot-instructions.md).
const DATASET_SOURCES: Record<PublicDatasetName, { source: SourceName; tags: string[] }> = {
  'match-catalog': { source: 'catalog', tags: ['public-matches', 'public-people', 'public-countries', 'public-cities', 'public-stadiums', 'public-clubs'] },
  'players-poland': { source: 'players', tags: ['public-matches', 'public-people', 'public-countries', 'public-cities'] },
  'players-rivals': { source: 'players', tags: ['public-matches', 'public-people', 'public-countries', 'public-cities'] },
  coaches: { source: 'coaches', tags: ['public-matches', 'public-people', 'public-countries', 'public-cities'] },
  referees: { source: 'referees', tags: ['public-matches', 'public-people', 'public-countries', 'public-cities'] },
  'player-birthplaces': { source: 'birthplaces', tags: ['public-matches', 'public-people', 'public-cities'] },
  'player-clubs-poland': { source: 'playerClubs', tags: ['public-matches', 'public-people', 'public-clubs', 'public-cities', 'public-countries'] },
  'player-clubs-rivals': { source: 'playerClubs', tags: ['public-matches', 'public-people', 'public-clubs', 'public-cities', 'public-countries'] },
  'search-index': { source: 'searchIndex', tags: ['public-matches', 'public-people', 'public-clubs', 'public-countries', 'public-cities', 'public-stadiums'] },
  countries: { source: 'countries', tags: ['public-countries'] },
  'match-summary': { source: 'matchSummary', tags: ['public-matches', 'public-people'] },
}

type BuiltDataset = { json: string; version: number; hash: string }

const sourceInFlight = new Map<SourceName, Promise<Map<PublicDatasetName, BuiltDataset>>>()

function hashOf(json: string): string {
  return createHash('sha1').update(json).digest('base64url').slice(0, 16)
}

// Jedno trwające wywołanie funkcji SQL na źródło w tej instancji (np. Polska i Rywale naraz = jedno RPC).
function buildSource(source: SourceName): Promise<Map<PublicDatasetName, BuiltDataset>> {
  const running = sourceInFlight.get(source)
  if (running) return running
  const promise = (async () => {
    const def: SourceDef = SOURCES[source]
    const supabase = createServiceRoleClient()
    const { data, error } = await supabase.rpc(def.rpc)
    if (error) throw new Error(`${def.rpc}: ${error.message}`)
    const result = new Map<PublicDatasetName, BuiltDataset>()
    for (const [name, value] of Object.entries(def.split(data)) as Array<[PublicDatasetName, { version: number }]>) {
      const json = JSON.stringify(value)
      result.set(name, { json, version: Number(value.version), hash: hashOf(json) })
    }
    return result
  })().finally(() => {
    sourceInFlight.delete(source)
  })
  sourceInFlight.set(source, promise)
  return promise
}

async function buildDataset(name: PublicDatasetName): Promise<BuiltDataset> {
  const built = (await buildSource(DATASET_SOURCES[name].source)).get(name)
  if (!built) throw new Error(`Źródło ${DATASET_SOURCES[name].source} nie zwróciło zbioru ${name}`)
  return built
}

// ---------------------------------------------------------------------------
// Rozmiar
// ---------------------------------------------------------------------------

// Kawałek cache: JSON tekstu w JSON-ie dokłada znaki ucieczki, polskie litery to 2 bajty —
// 600 tys. znaków zostawia duży zapas do limitu 2 MB na wpis.
const CHUNK_CHARS = 600_000
// Powyżej tego rozmiaru zbiór robi się ciężki dla przeglądarki (zwłaszcza na telefonie) — czas go podzielić.
const WARN_CLIENT_CHARS = 1_500_000
// Limit odpowiedzi funkcji Vercela to 4,5 MB — ostrzegamy wcześniej.
const WARN_RESPONSE_CHARS = 3_500_000

const warnedVersions = new Set<string>()

function warnAboutSize(name: PublicDatasetName, version: number, length: number): void {
  if (length < WARN_CLIENT_CHARS) return
  const key = `${name}@${version}`
  if (warnedVersions.has(key)) return
  warnedVersions.add(key)
  const mb = (length / 1_000_000).toFixed(2)
  if (length >= WARN_RESPONSE_CHARS) {
    console.warn(`[public-data] Zbiór ${name} ma ${mb} MB — blisko limitu odpowiedzi Vercela (4,5 MB). Podziel go na mniejsze zbiory.`)
  } else {
    console.warn(`[public-data] Zbiór ${name} ma ${mb} MB — ciężki dla przeglądarki. Rozważ podział albo pobieranie na żądanie.`)
  }
}

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

class StaleChunkError extends Error {}

export type PublicDatasetPayload = {
  json: string
  version: number
}

export async function getPublicDataset(name: PublicDatasetName): Promise<PublicDatasetPayload> {
  const { tags } = DATASET_SOURCES[name]
  const keyBase = await getPublicCacheKey('public-data', name, `f${PUBLIC_DATASETS[name].format}`)
  const options = { revalidate: 3600, tags: ['public-data', `public-data:${name}`, ...tags] }

  let builtHere: Promise<BuiltDataset> | null = null
  const build = () => (builtHere ??= buildDataset(name))

  const meta = await unstable_cache(
    async () => {
      const built = await build()
      return {
        version: built.version,
        hash: built.hash,
        length: built.json.length,
        chunks: Math.max(1, Math.ceil(built.json.length / CHUNK_CHARS)),
      }
    },
    [...keyBase, 'meta'],
    options
  )()

  try {
    const chunks = await Promise.all(
      Array.from({ length: meta.chunks }, (_, index) =>
        unstable_cache(
          async () => {
            const built = await build()
            // Kawałka nie ma w cache, a przeliczenie dało inną treść niż opis — nie składamy mieszanki.
            if (built.hash !== meta.hash) throw new StaleChunkError()
            return built.json.slice(index * CHUNK_CHARS, (index + 1) * CHUNK_CHARS)
          },
          [...keyBase, 'chunk', meta.hash, String(index)],
          options
        )()
      )
    )
    warnAboutSize(name, meta.version, meta.length)
    return { json: chunks.join(''), version: meta.version }
  } catch (error) {
    if (!(error instanceof StaleChunkError)) throw error
    // Rzadki przypadek: zwracamy świeże przeliczenie bez zapisu (następna wersja danych naprawi cache).
    const built = await build()
    return { json: built.json, version: built.version }
  }
}

// Zbiór jako obiekt — dla stron renderowanych na serwerze (np. pierwsza dekada na karcie Mecze).
export async function getPublicDatasetValue<T>(name: PublicDatasetName): Promise<T> {
  const { json } = await getPublicDataset(name)
  return JSON.parse(json) as T
}
