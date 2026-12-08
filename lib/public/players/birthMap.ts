// Mapa „Skąd pochodzą” (Piłkarze → Ogólne, forma „Mapa”): zawodnicy z listy według miejsca urodzenia.
//
// Przypisanie (jak dawna strona Polska, sekcja 18 dokumentacji):
// - miasto z województwem → to województwo (dzisiejsze granice);
// - miasto poza dzisiejszą Polską, w dniu urodzenia w Polsce (Lwów 1930, Wilno) → „ówczesna Polska” (`former`),
//   grupa wg dzisiejszego kraju miasta — osobno od urodzonych za granicą (po meczach przedwojennych będzie ich więcej);
// - miasto poza dzisiejszą Polską, w dniu urodzenia inny kraj → „za granicą” (`abroad`), wg dzisiejszego kraju miasta;
// - bez miasta, kraj urodzenia inny niż Polska → „za granicą”: dzisiejszy kraj (następca), inaczej kraj z dnia urodzenia;
// - pozostali (miasto w Polsce bez województwa, brak miasta i kraju albo tylko „Polska”) → „brak danych”.

import { mapClassBounds, type MapClassing } from '@/lib/public/maps/mapClasses'
import type { PublicPlayer } from '@/lib/public/players/players'
import type { BirthCity } from '@/lib/public/venues/birthplaces'

const POLAND = 'Polska'

export type BirthPlaceKind = 'voivodeship' | 'former' | 'abroad' | 'unknown'

export type BirthPlace = {
  kind: BirthPlaceKind
  // Województwo: nazwa małymi literami (jak ścieżki mapy); ówczesna Polska: `former:<dzisiejszy kraj>`;
  // za granicą: `abroad:<kraj>`; brak danych: `unknown`.
  key: string
  name: string
  fifa: string | null
}

function capitalize(value: string): string {
  return value.charAt(0).toLocaleUpperCase('pl') + value.slice(1)
}

export function birthPlaceOf(player: PublicPlayer, city: BirthCity | null | undefined): BirthPlace {
  if (city?.voivodeship) {
    const key = city.voivodeship.toLocaleLowerCase('pl')
    return { kind: 'voivodeship', key, name: capitalize(key), fifa: null }
  }
  if (city?.countryName && city.countryName !== POLAND) {
    const kind = player.birth_country_name === POLAND ? 'former' : 'abroad'
    return { kind, key: `${kind}:${city.countryName}`, name: city.countryName, fifa: city.countryFifa }
  }
  if (!city && player.birth_country_name && player.birth_country_name !== POLAND) {
    const name = player.birth_country_current_name ?? player.birth_country_name
    const fifa = player.birth_country_current_name ? player.birth_country_current_fifa_code : player.birth_country_fifa_code
    return { kind: 'abroad', key: `abroad:${name}`, name, fifa }
  }
  return { kind: 'unknown', key: 'unknown', name: 'Brak danych', fifa: null }
}

export type BirthMapStats = Readonly<Record<string, number | null>>

export type BirthMapPerson = {
  player: PublicPlayer
  city: BirthCity | null
  appearances: number
  goals: number
  // Statystyki zawodnika z listy (po filtrach) — z nich mapa liczy wybraną miarę („Na mapie”).
  stats: BirthMapStats
}

// Miara mapy („Na mapie”): „Zawodnicy” albo kolumna tabeli. Suma — wartości zawodników dodane; średnia / procent —
// liczona z sum grupy (np. gole ÷ występy wszystkich zawodników z województwa), nie średnia ze średnich.
export type BirthMapMetric = {
  key: string
  label: string
  // Wartości całkowite (liczby, sumy) — podpisy legendy i skala: liczby w naturalnych przerwach, średnie i procenty
  // w kwantylach (`mapClasses.ts`).
  integer: boolean
  value: (people: readonly BirthMapPerson[]) => number | null
  // Wartość jednego zawodnika (lista po wyborze); null = lista pokazuje mecze i gole.
  personValue: ((person: BirthMapPerson) => number | null) | null
  // Kolumna listy, gdy wartość zawodnika to coś innego niż miara (np. „Gole na zawodnika” → u zawodnika „Gole”).
  personLabel?: string
  personFormat?: (value: number) => string
  format: (value: number) => string
  // Podstawa średniej (np. „z 180 meczów”) — do dymka i panelu; null przy sumach.
  basis: (people: readonly BirthMapPerson[]) => string | null
}

export type BirthMapGroup = {
  key: string
  kind: BirthPlaceKind
  name: string
  fifa: string | null
  people: BirthMapPerson[]
  appearances: number
  goals: number
}

export type BirthMap = {
  // Wszystkie województwa (także bez zawodników), od największej liczby zawodników.
  voivodeships: BirthMapGroup[]
  // Urodzeni w ówczesnej Polsce, w miastach dziś poza nią — wg dzisiejszego kraju.
  former: BirthMapGroup[]
  // Urodzeni za granicą — wg dzisiejszego kraju.
  abroad: BirthMapGroup[]
  unknown: BirthMapGroup | null
  total: number
}

function emptyGroup(place: Pick<BirthPlace, 'key' | 'kind' | 'name' | 'fifa'>): BirthMapGroup {
  return { key: place.key, kind: place.kind, name: place.name, fifa: place.fifa, people: [], appearances: 0, goals: 0 }
}

function byPeople(a: BirthMapGroup, b: BirthMapGroup): number {
  return b.people.length - a.people.length || b.appearances - a.appearances || a.name.localeCompare(b.name, 'pl')
}

// `people` — zawodnicy z listy (z dorobkiem po filtrach); `voivodeshipKeys` — województwa mapy (małe litery).
export function buildBirthMap(
  people: ReadonlyArray<{ player: PublicPlayer; appearances: number; goals: number; stats: BirthMapStats }>,
  cities: ReadonlyMap<string, BirthCity>,
  voivodeshipKeys: readonly string[],
): BirthMap {
  const groups = new Map<string, BirthMapGroup>()
  for (const key of voivodeshipKeys) groups.set(key, emptyGroup({ key, kind: 'voivodeship', name: capitalize(key), fifa: null }))
  for (const { player, appearances, goals, stats } of people) {
    const city = cities.get(player.id) ?? null
    const place = birthPlaceOf(player, city)
    let group = groups.get(place.key)
    if (!group) {
      group = emptyGroup(place)
      groups.set(place.key, group)
    }
    group.people.push({ player, city, appearances, goals, stats })
    group.appearances += appearances
    group.goals += goals
  }
  for (const group of groups.values()) {
    group.people.sort((a, b) => b.appearances - a.appearances || b.goals - a.goals || (a.player.last_name ?? '').localeCompare(b.player.last_name ?? '', 'pl'))
  }
  const all = [...groups.values()]
  return {
    voivodeships: all.filter((group) => group.kind === 'voivodeship').sort(byPeople),
    former: all.filter((group) => group.kind === 'former').sort(byPeople),
    abroad: all.filter((group) => group.kind === 'abroad').sort(byPeople),
    unknown: groups.get('unknown') ?? null,
    total: people.length,
  }
}

// Klasy koloru: górne granice przedziałów dla wartości > 0. Do 5 różnych wartości — każda osobno; więcej — 5 klas:
// liczby (Zawodnicy, Mecze, Gole) w naturalnych przerwach, średnie i procenty w kwantylach (`mapClasses.ts` — zasada
// wspólna z mapą świata). Zero ma osobny, neutralny kolor.
export function birthMapClasses(values: readonly number[], classing: MapClassing = 'quantiles'): number[] {
  return mapClassBounds(values.filter((value) => value > 0), classing)
}

// Numer klasy: 0 = zero, 1..n = przedział.
export function birthMapClassOf(value: number, bounds: readonly number[]): number {
  if (value <= 0) return 0
  const index = bounds.findIndex((bound) => value <= bound)
  return index === -1 ? bounds.length : index + 1
}

// Kolory klas na skali 5 stopni (przy mniej niż 5 klasach — rozłożone równo, od jasnego do ciemnego).
const RAMP_STEPS: Record<number, number[]> = { 1: [3], 2: [2, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] }
export function birthMapRampStep(classIndex: number, classCount: number): number {
  if (classIndex === 0) return 0
  return RAMP_STEPS[classCount]?.[classIndex - 1] ?? 5
}

// Podpis klasy w legendzie. Liczby całkowite: „1–12”, „13–19”… albo pojedyncza wartość; ułamki i procenty:
// „do 0,25”, „0,25–0,40”… (granica należy do niższej klasy).
export function birthMapClassLabel(classIndex: number, bounds: readonly number[], format: (value: number) => string = String, integer = true): string {
  const hi = bounds[classIndex - 1]
  if (integer) {
    const lo = classIndex === 1 ? 1 : bounds[classIndex - 2] + 1
    return lo === hi ? format(hi) : `${format(lo)}–${format(hi)}`
  }
  return classIndex === 1 ? `do ${format(hi)}` : `${format(bounds[classIndex - 2])}–${format(hi)}`
}
