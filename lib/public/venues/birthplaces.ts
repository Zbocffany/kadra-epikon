// Miasta urodzenia reprezentantów Polski (karta Miasta i stadiony — zakładka Urodzeni; Piłkarze — mapa „Skąd pochodzą”).
// Zbiór „player-birthplaces” (migracja 069, format 2 od 077) wiąże osobę z miastem; występy i gole pochodzą ze zbioru
// piłkarzy Polski, kraj urodzenia — z krotki osoby (historyczny, z dnia urodzenia: np. Lwów 1930 = Polska).
// Od 077 miasto ma też województwo (dzisiejsze) i — gdy leży poza dzisiejszą Polską — dzisiejszy kraj.
// Od 108 (format 3) — współrzędne miasta (mapa miejsc urodzenia).
// Zakładka Urodzeni (tabela 9 punktów zaakceptowana przez użytkownika 2026-12-31): lata gry w kadrze (wiersz miasta,
// rozwinięcie), Polskie / Zagraniczne — zasada „Urodzeni w Polsce” (`isBornInPoland`: Polska w dniu urodzenia albo
// miasto dziś w Polsce; działa na piłkarzy), Wg województw — dzisiejsze województwo, na końcu „Poza dzisiejszą Polską”.

import type { PublicPlayer } from '@/lib/public/players/players'
import { isBornInPoland } from '@/lib/public/players/bornInPoland'
import type { VenueFlag } from '@/lib/public/venues/venues'

export type BirthplacesDataset = {
  version: number
  // [id, name, voivodeship, countryName, countryFifa, latitude, longitude] — trzy po nazwie od 077 (starsze dane: tylko
  // [id, name]), współrzędne od 108 (null = brak). voivodeship np. 'Śląskie'; countryName / countryFifa tylko dla miast
  // bez województwa (dzisiejszy kraj miasta).
  cities: Array<[string, string, (string | null)?, (string | null)?, (string | null)?, (number | null)?, (number | null)?]>
  // [personId, cityIdx]
  people: Array<[string, number]>
}

export type BirthCity = {
  id: string
  name: string
  // Dzisiejsze województwo (null = poza dzisiejszą Polską albo nie wpisane).
  voivodeship: string | null
  // Dzisiejszy kraj miasta — tylko dla miast bez województwa (np. Lwów → Ukraina).
  countryName: string | null
  countryFifa: string | null
  // Współrzędne miasta (od 108; null = brak).
  lat: number | null
  lon: number | null
}

const decoded = new WeakMap<BirthplacesDataset, Map<string, BirthCity>>()

// Osoba → miasto urodzenia (zapamiętane per obiekt zbioru).
export function decodeBirthplaces(dataset: BirthplacesDataset): Map<string, BirthCity> {
  const cached = decoded.get(dataset)
  if (cached) return cached
  const cities = dataset.cities.map(([id, name, voivodeship, countryName, countryFifa, lat, lon]): BirthCity => ({
    id,
    name,
    voivodeship: voivodeship ?? null,
    countryName: countryName ?? null,
    countryFifa: countryFifa ?? null,
    lat: lat ?? null,
    lon: lon ?? null,
  }))
  const result = new Map<string, BirthCity>()
  for (const [personId, cityIdx] of dataset.people) {
    const city = cities[cityIdx]
    if (city) result.set(personId, city)
  }
  decoded.set(dataset, result)
  return result
}

// Reprezentant z miastem urodzenia i dorobkiem w meczach objętych filtrami.
export type BirthEntry = {
  player: PublicPlayer
  city: BirthCity
  country: VenueFlag | null
  appearances: number
  goals: number
  // Lata pierwszego i ostatniego występu w meczach objętych filtrami.
  firstYear: number
  lastYear: number
  // „Urodzony w Polsce” (Polskie / Zagraniczne): Polska w dniu urodzenia albo miasto, które dziś leży w Polsce.
  bornInPoland: boolean
}

// Tylko zawodnicy z co najmniej jednym występem w meczach dozwolonych przez filtry (jak licznik na karcie Piłkarze).
export function buildBirthEntries(players: readonly PublicPlayer[], cities: ReadonlyMap<string, BirthCity>, allowed: Uint8Array): BirthEntry[] {
  const entries: BirthEntry[] = []
  for (const player of players) {
    if (!player.has_represented_poland) continue
    const city = cities.get(player.id)
    if (!city) continue
    let appearances = 0
    let goals = 0
    let firstYear = Infinity
    let lastYear = -Infinity
    for (const row of player.rows) {
      if (!row.isPolandPlayer || allowed[row.match.idx] !== 1) continue
      if (row.played) {
        appearances += 1
        firstYear = Math.min(firstYear, row.match.year)
        lastYear = Math.max(lastYear, row.match.year)
      }
      goals += row.goals
    }
    if (appearances === 0) continue
    entries.push({
      player,
      city,
      country: player.birth_country_name ? { name: player.birth_country_name, fifa: player.birth_country_fifa_code } : null,
      appearances,
      goals,
      firstYear,
      lastYear,
      bornInPoland: isBornInPoland(player),
    })
  }
  return entries
}

// Polskie / Zagraniczne — na piłkarzach (to samo miasto bywa w obu: Lwów 1930 — Polska, Lwów 1960 — ZSRR, dziś Ukraina).
export type BirthLocation = 'polish' | 'foreign'

export function filterBirthEntries(entries: readonly BirthEntry[], location: BirthLocation | null): readonly BirthEntry[] {
  if (!location) return entries
  return entries.filter((entry) => entry.bornInPoland === (location === 'polish'))
}

export type BirthplaceStats = { players: number; appearances: number; goals: number }

export type BirthplaceRow = {
  key: string
  name: string
  // Kraje urodzenia (z dnia urodzenia) zawodników z tego miasta — zwykle jeden.
  flags: VenueFlag[]
  entries: BirthEntry[]
  stats: BirthplaceStats
  // Lata gry w kadrze piłkarzy z miasta (pierwszy i ostatni występ w zakresie filtrów).
  fromYear: number
  toYear: number
}

function statsOf(entries: readonly BirthEntry[]): BirthplaceStats {
  return entries.reduce((acc, entry) => ({ players: acc.players + 1, appearances: acc.appearances + entry.appearances, goals: acc.goals + entry.goals }), { players: 0, appearances: 0, goals: 0 })
}

export function buildBirthplaceRows(entries: readonly BirthEntry[]): BirthplaceRow[] {
  const byCity = new Map<string, { name: string; entries: BirthEntry[]; flags: Map<string, string | null> }>()
  for (const entry of entries) {
    let row = byCity.get(entry.city.id)
    if (!row) {
      row = { name: entry.city.name, entries: [], flags: new Map() }
      byCity.set(entry.city.id, row)
    }
    row.entries.push(entry)
    if (entry.country && !row.flags.has(entry.country.name)) row.flags.set(entry.country.name, entry.country.fifa)
  }
  return [...byCity.entries()].map(([key, row]) => ({
    key,
    name: row.name,
    flags: [...row.flags.entries()].map(([name, fifa]) => ({ name, fifa })),
    entries: [...row.entries].sort((a, b) => b.appearances - a.appearances || b.goals - a.goals),
    stats: statsOf(row.entries),
    fromYear: Math.min(...row.entries.map((entry) => entry.firstYear)),
    toYear: Math.max(...row.entries.map((entry) => entry.lastYear)),
  }))
}

export type BirthCountryGroup = { key: string; name: string; fifa: string | null; rows: BirthplaceRow[]; stats: BirthplaceStats }

// Widok „Wg krajów”: kraj urodzenia (z dnia urodzenia), w środku miasta.
export function groupBirthplacesByCountry(entries: readonly BirthEntry[]): BirthCountryGroup[] {
  const byCountry = new Map<string, { fifa: string | null; entries: BirthEntry[] }>()
  for (const entry of entries) {
    const name = entry.country?.name ?? 'Kraj nieznany'
    let group = byCountry.get(name)
    if (!group) {
      group = { fifa: entry.country?.fifa ?? null, entries: [] }
      byCountry.set(name, group)
    }
    group.entries.push(entry)
  }
  return [...byCountry.entries()].map(([name, group]) => ({
    key: name,
    name,
    fifa: group.fifa,
    rows: buildBirthplaceRows(group.entries),
    stats: statsOf(group.entries),
  }))
}

// Widok „Wg województw”: dzisiejsze województwo miasta (klucz małymi literami — jak obszary mapy Polski), w środku
// miasta. Miasta dziś poza Polską — grupa „Poza dzisiejszą Polską” (`abroad`, w tabeli zawsze na końcu); miasto
// w dzisiejszej Polsce bez wpisanego województwa — „Bez województwa” (brak danych, dziś żadne).
export const BIRTH_ABROAD_KEY = 'abroad'
export const BIRTH_NO_VOIVODESHIP_KEY = 'none'
export type BirthVoivodeshipGroup = { key: string; name: string; rows: BirthplaceRow[]; stats: BirthplaceStats }

function todayInPoland(entry: BirthEntry): boolean {
  if (entry.city.voivodeship) return true
  return (entry.city.countryName ?? entry.player.birth_country_current_name) === 'Polska'
}

export function groupBirthplacesByVoivodeship(entries: readonly BirthEntry[]): BirthVoivodeshipGroup[] {
  const byKey = new Map<string, { name: string; entries: BirthEntry[] }>()
  for (const entry of entries) {
    const voivodeship = entry.city.voivodeship
    const key = voivodeship ? voivodeship.toLocaleLowerCase('pl') : todayInPoland(entry) ? BIRTH_NO_VOIVODESHIP_KEY : BIRTH_ABROAD_KEY
    const name = voivodeship ?? (key === BIRTH_ABROAD_KEY ? 'Poza dzisiejszą Polską' : 'Bez województwa')
    let group = byKey.get(key)
    if (!group) {
      group = { name, entries: [] }
      byKey.set(key, group)
    }
    group.entries.push(entry)
  }
  return [...byKey.entries()].map(([key, group]) => ({ key, name: group.name, rows: buildBirthplaceRows(group.entries), stats: statsOf(group.entries) }))
}
