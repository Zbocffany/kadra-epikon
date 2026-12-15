// Przeglądarkowa część publicznych zbiorów danych: pobieranie, pamięć karty i prefetch „na zamiar”.
//
// * Pamięć: najnowsza znana wersja każdego zbioru — powrót na kartę nie pobiera ani nie dekoduje drugi raz.
// * Spójność: zbiory używane razem (np. katalog meczów + piłkarze) muszą mieć tę samą wersję danych,
//   bo fakty wskazują mecze numerami z katalogu. Gdy wersje się różnią (dane zmieniły się w trakcie),
//   brakujące zbiory są pobierane ponownie w najnowszej wersji.
// * Prefetch: tylko na zamiar (najechanie / fokus / dotyk linku w menu), z pominięciem trybu oszczędzania danych.

import { useEffect, useState } from 'react'
import { publicDatasetUrl, type PublicDatasetName } from '@/lib/public/data/registry'
import type { CoachesDataset } from '@/lib/public/coaches/coaches'
import type { MatchCatalogDataset } from '@/lib/public/matches/catalog'
import type { PlayersDataset } from '@/lib/public/players/players'
import type { RefereesDataset } from '@/lib/public/referees/referees'
import type { BirthplacesDataset } from '@/lib/public/venues/birthplaces'
import type { PlayerClubsDataset } from '@/lib/public/clubs/clubs'
import type { SearchIndexDataset } from '@/lib/public/search/search'
import type { CountriesDataset } from '@/lib/public/countries/countryNames'
import type { MatchSummaryDataset } from '@/lib/public/matches/summary'

// Typ każdego zbioru z rejestru (brak wpisu = błąd kompilacji, więc nowy zbiór trzeba tu dopisać).
export type PublicDatasetTypes = {
  'match-catalog': MatchCatalogDataset
  'players-poland': PlayersDataset
  'players-rivals': PlayersDataset
  coaches: CoachesDataset
  referees: RefereesDataset
  'player-birthplaces': BirthplacesDataset
  'player-clubs-poland': PlayerClubsDataset
  'player-clubs-rivals': PlayerClubsDataset
  'search-index': SearchIndexDataset
  countries: CountriesDataset
  'match-summary': MatchSummaryDataset
}

export type DatasetsOf<N extends PublicDatasetName> = { [K in N]: PublicDatasetTypes[K] }

type Versioned = { version: number }

const memory = new Map<PublicDatasetName, Versioned>()
const pending = new Map<string, Promise<Versioned>>()

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Jedna ponowna próba przy błędzie serwera (np. pierwsze wywołanie po dłuższej przerwie) — zanim pokażemy błąd.
async function fetchJson(url: string): Promise<Versioned> {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(url)
    if (response.ok) return (await response.json()) as Versioned
    if (attempt >= 1 || response.status < 500) throw new Error(`HTTP ${response.status}`)
    await sleep(1500)
  }
}

function remember(name: PublicDatasetName, data: Versioned): void {
  const known = memory.get(name)
  if (!known || data.version >= known.version) memory.set(name, data)
}

function fetchDataset(name: PublicDatasetName, version: number): Promise<Versioned> {
  const url = publicDatasetUrl(name, version)
  const running = pending.get(url)
  if (running) return running
  const promise = fetchJson(url)
    .then((data) => {
      remember(name, data)
      return data
    })
    .finally(() => {
      pending.delete(url)
    })
  pending.set(url, promise)
  return promise
}

// Zbiór w wersji co najmniej minVersion (z pamięci albo z sieci).
async function datasetAtLeast(name: PublicDatasetName, minVersion: number): Promise<Versioned> {
  const known = memory.get(name)
  if (known && known.version >= minVersion) return known
  return fetchDataset(name, minVersion)
}

export async function loadPublicDatasets<N extends PublicDatasetName>(names: readonly N[], version: number): Promise<DatasetsOf<N>> {
  let target = version
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const list = await Promise.all(names.map((name) => datasetAtLeast(name, target)))
    const newest = Math.max(...list.map((data) => data.version))
    if (list.every((data) => data.version === newest)) {
      return Object.fromEntries(names.map((name, index) => [name, list[index]])) as DatasetsOf<N>
    }
    // Któryś zbiór jest nowszy — dociągamy pozostałe w tej wersji (serwer może potrzebować chwili).
    target = newest
    if (attempt > 0) await sleep(1000)
  }
  throw new Error('Dane właśnie się zmieniają — odśwież stronę za chwilę.')
}

// Zbiory z pamięci, jeśli są w wersji co najmniej `version` i spójne ze sobą — bez czekania.
export function peekPublicDatasets<N extends PublicDatasetName>(names: readonly N[], version: number): DatasetsOf<N> | null {
  const list = names.map((name) => memory.get(name))
  const first = list[0]
  if (!first || first.version < version) return null
  if (!list.every((data) => data && data.version === first.version)) return null
  return Object.fromEntries(names.map((name, index) => [name, list[index]])) as DatasetsOf<N>
}

type DatasetsState<N extends PublicDatasetName> = { data: DatasetsOf<N> | null; error: string | null }

// Zbiory dla komponentu; `enabled = false` wstrzymuje pobieranie (np. Rywale przed przełączeniem).
export function usePublicDatasets<N extends PublicDatasetName>(names: readonly N[], version: number, enabled = true): DatasetsState<N> {
  const key = names.join(',')
  const [state, setState] = useState<DatasetsState<N> & { key: string }>(() => ({
    key: `${key}@${version}`,
    data: peekPublicDatasets(names, version),
    error: null,
  }))

  useEffect(() => {
    if (!enabled) return
    if (state.key === `${key}@${version}` && state.data) return
    let cancelled = false
    loadPublicDatasets(names, version)
      .then((data) => {
        if (!cancelled) setState({ key: `${key}@${version}`, data, error: null })
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ key: `${key}@${version}`, data: null, error: error instanceof Error ? error.message : 'Nieznany błąd' })
      })
    return () => {
      cancelled = true
    }
    // `names` wyznacza `key` — tablica może być tworzona przy każdym renderze.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version, enabled])

  if (state.key !== `${key}@${version}`) return { data: peekPublicDatasets(names, version), error: null }
  return { data: state.data ?? peekPublicDatasets(names, version), error: state.error }
}

// ---------------------------------------------------------------------------
// Prefetch „na zamiar”
// ---------------------------------------------------------------------------

let versionCache: { value: number; at: number } | null = null
let versionInFlight: Promise<number | null> | null = null
const VERSION_TTL_MS = 15_000

function currentVersion(): Promise<number | null> {
  if (versionCache && Date.now() - versionCache.at < VERSION_TTL_MS) return Promise.resolve(versionCache.value)
  versionInFlight ??= fetch('/api/public/cache-version', { cache: 'no-store' })
    .then((response) => (response.ok ? (response.json() as Promise<{ version: number }>) : null))
    .then((json) => {
      if (!json) return null
      versionCache = { value: json.version, at: Date.now() }
      return json.version
    })
    .catch(() => null)
    .finally(() => {
      versionInFlight = null
    })
  return versionInFlight
}

function saveDataEnabled(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return Boolean(connection?.saveData)
}

const warming = new Set<string>()

// Zbiory w aktualnej wersji danych — dla elementów spoza karty (np. wyszukiwarka w górnej belce),
// które nie dostają wersji od strony.
export async function loadCurrentPublicDatasets<N extends PublicDatasetName>(names: readonly N[]): Promise<DatasetsOf<N>> {
  const version = await currentVersion()
  if (version === null) throw new Error('Nie udało się pobrać wersji danych')
  return loadPublicDatasets(names, version)
}

export function warmPublicDatasets(names: readonly PublicDatasetName[]): void {
  if (names.length === 0 || typeof window === 'undefined' || saveDataEnabled()) return
  const key = names.join(',')
  if (warming.has(key)) return
  warming.add(key)
  void currentVersion()
    .then((version) => (version === null || peekPublicDatasets(names, version) ? undefined : loadPublicDatasets(names, version)))
    .catch(() => undefined)
    .finally(() => {
      warming.delete(key)
    })
}
