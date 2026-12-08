// Mapa świata (karty V2: Sędziowie → Ogólne, później Kraje) — granice krajów i klasy koloru.
//
// Granice: world-atlas 1:50 mln (ok. 240 KB po kompresji) — moduł importują tylko komponenty ładowane dopiero po wyborze
// formy „Mapa” (next/dynamic), więc nie trafia do zwykłej paczki strony. Kraj ↔ kod FIFA jak w mapie Statystyk:
// numer ISO kształtu → kod flagi → bieżący kod FIFA. Wielka Brytania podzielona na Anglię, Szkocję, Walię i Irlandię
// Północną (`/maps/uk-home-nations.geojson`, pobierane osobno), Gujana Francuska oddzielona od Francji (inna drużyna).
// Kształty bez numeru ISO (Kosowo, Cypr Północny, Somaliland…) zostają jako ląd — dawniej znikały, a w Europie dziura
// na Bałkanach rzuca się w oczy; Kosowo dostaje swój kod FIFA (KOS).

import lookup from 'country-code-lookup'
import { feature } from 'topojson-client'
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon } from 'geojson'
import type { GeometryCollection, Topology } from 'topojson-specification'
import worldTopologyJson from 'world-atlas/countries-50m.json'
import { getCurrentFifaCodeForFlagAsset } from '@/lib/flags/fifaFlagMap'
import { mapClassBounds, type MapClassing } from '@/lib/public/maps/mapClasses'

export type WorldFeature = {
  key: string
  // Bieżący kod FIFA kraju (jak w danych publicznych), null — ląd bez drużyny.
  fifaCode: string | null
  feature: Feature<Geometry>
}

const ANTARCTICA = 10
const UNITED_KINGDOM = 826
const FRANCE = 250
const KOSOVO_NAME = 'Kosovo'

const HOME_NATION_FIFA_CODES: Record<string, string> = { ENG: 'ENG', NIR: 'NIR', SCT: 'SCO', WLS: 'WAL' }

function fifaCodeOf(mapFeature: Feature<Geometry>): string | null {
  if (mapFeature.id == null) return (mapFeature.properties as { name?: string } | null)?.name === KOSOVO_NAME ? 'KOS' : null
  const country = lookup.byIso(Number(mapFeature.id))
  return getCurrentFifaCodeForFlagAsset(country?.iso2?.toLowerCase())
}

// GeoJSON z pliku home nations ma pierścienie w odwrotnej kolejności niż oczekuje d3-geo.
export function normalizeD3PolygonWinding(geometry: Geometry): Geometry {
  if (geometry.type === 'Polygon') {
    return { ...geometry, coordinates: geometry.coordinates.map((ring) => [...ring].reverse()) } satisfies Polygon
  }
  if (geometry.type === 'MultiPolygon') {
    return { ...geometry, coordinates: geometry.coordinates.map((polygon) => polygon.map((ring) => [...ring].reverse())) } satisfies MultiPolygon
  }
  return geometry
}

export function splitFranceAndFrenchGuiana(mapFeature: Feature<Geometry>): WorldFeature[] {
  if (mapFeature.geometry.type !== 'MultiPolygon') return [{ key: 'world-250', fifaCode: 'FRA', feature: mapFeature }]
  const isGuiana = (polygon: number[][][]) => polygon[0]?.some(([longitude, latitude]) => longitude < -40 && latitude < 10) ?? false
  return [
    {
      key: 'world-250',
      fifaCode: 'FRA',
      feature: { ...mapFeature, geometry: { type: 'MultiPolygon', coordinates: mapFeature.geometry.coordinates.filter((polygon) => !isGuiana(polygon)) } },
    },
    {
      key: 'world-guf',
      fifaCode: 'GUF',
      feature: {
        ...mapFeature,
        id: 'GUF',
        properties: { ...mapFeature.properties, name: 'French Guiana' },
        geometry: { type: 'MultiPolygon', coordinates: mapFeature.geometry.coordinates.filter(isGuiana) },
      },
    },
  ]
}

let baseFeatures: WorldFeature[] | null = null

// Kraje świata bez Antarktydy i bez Wielkiej Brytanii (ta — z `loadHomeNations`).
export function worldBaseFeatures(): WorldFeature[] {
  if (baseFeatures) return baseFeatures
  const topology = worldTopologyJson as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>
  const collection = feature(topology, topology.objects.countries) as FeatureCollection<Geometry, { name: string }>
  baseFeatures = collection.features
    .filter((mapFeature) => Number(mapFeature.id) !== ANTARCTICA && Number(mapFeature.id) !== UNITED_KINGDOM)
    .flatMap((mapFeature, index) => (Number(mapFeature.id) === FRANCE
      ? splitFranceAndFrenchGuiana(mapFeature)
      : [{ key: `world-${String(mapFeature.id ?? mapFeature.properties?.name ?? index)}-${index}`, fifaCode: fifaCodeOf(mapFeature), feature: mapFeature }]))
  return baseFeatures
}

let homeNations: Promise<WorldFeature[]> | null = null

// Anglia, Szkocja, Walia, Irlandia Północna — osobne drużyny (pobierane raz na sesję).
export function loadHomeNations(): Promise<WorldFeature[]> {
  homeNations ??= fetch('/maps/uk-home-nations.geojson')
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.json() as Promise<FeatureCollection<Geometry, { gu_a3?: string }>>
    })
    .then((collection) => collection.features.flatMap((homeNation) => {
      const fifaCode = HOME_NATION_FIFA_CODES[homeNation.properties?.gu_a3?.trim().toUpperCase() ?? '']
      return fifaCode ? [{ key: `home-nation-${fifaCode}`, fifaCode, feature: { ...homeNation, geometry: normalizeD3PolygonWinding(homeNation.geometry) } }] : []
    }))
    .catch((error: unknown) => {
      homeNations = null
      throw error
    })
  return homeNations
}

// ---------------------------------------------------------------------------
// Klasy koloru (skala `--kv-map-1…5` jak na mapie Polski; 0 = brak danych)
// ---------------------------------------------------------------------------

// Górne granice klas dla wartości z danymi. Do 5 różnych wartości — każda osobno; więcej — 5 klas: liczby (Sędziowie,
// Mecze) w naturalnych przerwach, średnie (Pkt/mecz) w kwantylach (`mapClasses.ts` — zasada wspólna z mapą Polski).
// zeroCounts — zero jest wynikiem (Pkt/mecz 0,00 = same porażki), nie brakiem: należy do pierwszej klasy, a kolor
// „brak” mają tylko kraje bez danych. W liczbach (Sędziowie, Mecze) zero = brak.
// exact — granice to wszystkie występujące wartości (legenda podaje je wprost, bez przedziałów).
export function worldMapClasses(values: readonly number[], zeroCounts = false, classing: MapClassing = 'quantiles'): { bounds: number[]; exact: boolean } {
  const withData = values.filter((value) => (zeroCounts ? value >= 0 : value > 0))
  return { bounds: mapClassBounds(withData, classing), exact: new Set(withData).size <= 5 }
}

// Numer klasy: 0 = brak danych, 1..n = przedział (granica należy do niższej klasy).
export function worldMapClassOf(value: number | null, bounds: readonly number[], zeroCounts = false): number {
  if (value === null || bounds.length === 0) return 0
  if (!zeroCounts && value <= 0) return 0
  const index = bounds.findIndex((bound) => value <= bound)
  return index === -1 ? bounds.length : index + 1
}

// Kolory klas na skali 5 stopni (przy mniej niż 5 klasach — rozłożone równo, od jasnego do ciemnego).
const RAMP_STEPS: Record<number, number[]> = { 1: [3], 2: [2, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] }
export function worldMapRampStep(classIndex: number, classCount: number): number {
  if (classIndex === 0) return 0
  return RAMP_STEPS[classCount]?.[classIndex - 1] ?? 5
}

// Podpis klasy w legendzie. Do 5 różnych wartości (`exact`) — sama wartość; inaczej liczby całkowite „1–12”, „13–19”,
// ułamki „do 0,50”, „0,50–1,00” (granica należy do niższej klasy).
export function worldMapClassLabel(classIndex: number, bounds: readonly number[], format: (value: number) => string, integer: boolean, exact: boolean): string {
  const hi = bounds[classIndex - 1]
  if (exact) return format(hi)
  if (integer) {
    const lo = classIndex === 1 ? 1 : bounds[classIndex - 2] + 1
    return lo === hi ? format(hi) : `${format(lo)}–${format(hi)}`
  }
  return classIndex === 1 ? `do ${format(hi)}` : `${format(bounds[classIndex - 2])}–${format(hi)}`
}
