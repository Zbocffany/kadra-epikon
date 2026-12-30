// Miasta urodzenia reprezentantów Polski (karta Miasta i stadiony — zakładka Urodzeni; Piłkarze — mapa „Skąd pochodzą”).
// Zbiór „player-birthplaces” (migracja 069, format 2 od 077) wiąże osobę z miastem; występy i gole pochodzą ze zbioru
// piłkarzy Polski, kraj urodzenia — z krotki osoby (historyczny, z dnia urodzenia: np. Lwów 1930 = Polska).
// Od 077 miasto ma też województwo (dzisiejsze) i — gdy leży poza dzisiejszą Polską — dzisiejszy kraj.
// Od 108 (format 3) — współrzędne miasta (mapa miejsc urodzenia).

import type { PublicPlayer } from '@/lib/public/players/players'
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
    for (const row of player.rows) {
      if (!row.isPolandPlayer || allowed[row.match.idx] !== 1) continue
      if (row.played) appearances += 1
      goals += row.goals
    }
    if (appearances === 0) continue
    entries.push({
      player,
      city,
      country: player.birth_country_name ? { name: player.birth_country_name, fifa: player.birth_country_fifa_code } : null,
      appearances,
      goals,
    })
  }
  return entries
}

export type BirthplaceStats = { players: number; appearances: number; goals: number }

export type BirthplaceRow = {
  key: string
  name: string
  // Kraje urodzenia (z dnia urodzenia) zawodników z tego miasta — zwykle jeden.
  flags: VenueFlag[]
  entries: BirthEntry[]
  stats: BirthplaceStats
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
