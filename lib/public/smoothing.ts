// Wygładzanie liczb na wykresach (2026-12-22, propozycja zaakceptowana przez użytkownika — najpierw Mecze → Skład,
// potem ewentualnie inne karty, gdzie pasuje). Bez zależności — liczone w przeglądarce z tej samej listy co tabela.
//
// - `movingAverageByX` — „średnia krocząca” zależności od liczby (np. punkty na mecz od doświadczenia 1. składu) bez
//   sztywnych przedziałów: punkty po kolei według x, okno `size` kolejnych punktów („średnia ze 100 meczów
//   o najbliższym doświadczeniu”); przy każdym oknie zakres niepewności średniej (1,96 × błąd standardowy — pasmo, w którym
//   mieściłaby się średnia, gdyby mecze potoczyły się trochę inaczej).
// - `pooledMovingAverage` — „Wygładź” na osi czasu: liczba roku z sąsiednimi latami (rok ± `radius`), liczona z sum
//   (np. występy ÷ zawodnicy), nie jako średnia średnich — rok z dwoma meczami nie waży tyle co rok z dziesięcioma.
// - `pooledSums` — to samo dla kilku sum naraz (np. mecze, gole Polski, gole rywali), gdy wykres sam liczy z nich
//   liczby na mecz (GoalsChart).
// Pole „Wygładź” (decyzja użytkownika 2026-12-22: „do wszystkich wykresów, w których ma to zastosowanie”) — wykresy Wg lat
// z liczbą na mecz albo średnią (nie liczby meczów, bilans ani udziały); wspólne teksty poniżej (`SMOOTH_*`).

export type XYPoint = { x: number; y: number }

// `x` — średnie x okna (pozycja na osi), `from` / `to` — najmniejsze i największe x w oknie, `mean` — średnie y,
// `margin` — połowa pasma niepewności (0 przy jednym punkcie), `count` — punkty w oknie.
export type MovingWindow = { x: number; from: number; to: number; mean: number; margin: number; count: number }

// Wielkość okna: 100 punktów, przy krótszej liście — co piąty punkt listy (co najmniej 10, najwyżej cała lista).
export function movingWindowSize(count: number): number {
  if (count <= 0) return 0
  return Math.min(count, Math.min(100, Math.max(10, Math.round(count / 5))))
}

export function movingAverageByX(points: readonly XYPoint[], size: number, maxWindows = 160): MovingWindow[] {
  const sorted = [...points].sort((a, b) => a.x - b.x)
  const n = sorted.length
  const k = Math.min(Math.max(1, Math.round(size)), n)
  if (n === 0) return []
  const last = n - k
  const step = Math.max(1, Math.ceil((last + 1) / maxWindows))
  const starts: number[] = []
  for (let start = 0; start <= last; start += step) starts.push(start)
  if (starts[starts.length - 1] !== last) starts.push(last)
  return starts.map((start) => {
    const window = sorted.slice(start, start + k)
    const mean = window.reduce((sum, point) => sum + point.y, 0) / k
    const x = window.reduce((sum, point) => sum + point.x, 0) / k
    const variance = k > 1 ? window.reduce((sum, point) => sum + (point.y - mean) ** 2, 0) / (k - 1) : 0
    return { x, from: window[0].x, to: window[k - 1].x, mean, margin: k > 1 ? 1.96 * Math.sqrt(variance / k) : 0, count: k }
  })
}

// `at` — pozycja na osi (np. rok), `sum` / `count` — licznik i mianownik liczby punktu. Wynik dla każdego `at`:
// wartość z sum punktów w odległości ≤ `radius` (null — mianownik 0) i lata, z których naprawdę policzono (z danymi).
export type PooledItem = { at: number; sum: number; count: number }
export type PooledValue = { value: number | null; from: number; to: number }

export function pooledMovingAverage(items: readonly PooledItem[], radius: number): Map<number, PooledValue> {
  const result = new Map<number, PooledValue>()
  for (const item of items) {
    let sum = 0
    let count = 0
    let from = Infinity
    let to = -Infinity
    for (const other of items) {
      if (Math.abs(other.at - item.at) > radius || other.count <= 0) continue
      sum += other.sum
      count += other.count
      from = Math.min(from, other.at)
      to = Math.max(to, other.at)
    }
    result.set(item.at, count > 0 ? { value: sum / count, from, to } : { value: null, from: item.at, to: item.at })
  }
  return result
}

// Sumy z lat w odległości ≤ `radius` od każdego `at` — tylko pozycje z danymi (`present`, domyślnie tak); `from` / `to` —
// lata, z których naprawdę policzono. Pozycja bez danych dostaje sumy sąsiadów (wykres i tak pokazuje ją jako pustą).
export type PooledSumsItem<K extends string> = { at: number; sums: Readonly<Record<K, number>>; present?: boolean }
export type PooledSums<K extends string> = { sums: Record<K, number>; from: number; to: number }

export function pooledSums<K extends string>(items: readonly PooledSumsItem<K>[], radius: number): Map<number, PooledSums<K>> {
  const result = new Map<number, PooledSums<K>>()
  for (const item of items) {
    const sums = Object.fromEntries(Object.keys(item.sums).map((key) => [key, 0])) as Record<K, number>
    let from = Infinity
    let to = -Infinity
    for (const other of items) {
      if (Math.abs(other.at - item.at) > radius || other.present === false) continue
      for (const key of Object.keys(sums) as K[]) sums[key] += other.sums[key] ?? 0
      from = Math.min(from, other.at)
      to = Math.max(to, other.at)
    }
    result.set(item.at, Number.isFinite(from) ? { sums, from, to } : { sums, from: item.at, to: item.at })
  }
  return result
}

// Pole „Wygładź”: rok ± 2 lata.
export const SMOOTH_RADIUS = 2
export const SMOOTH_LABEL = 'Wygładź'
// Dopisek tytułu wykresu, gdy pole jest zaznaczone.
export const SMOOTH_TITLE_SUFFIX = '; wygładzone (rok ± 2 lata)'

// Opis pola (dymek): `what` — z czego liczona jest liczba („gole i mecze”, „widzowie i mecze”).
export function smoothToggleTitle(what: string): string {
  return `Rok ± 2 lata: ${what} z pięciu lat razem (nie średnia średnich) — wyrównuje skoki z roku na rok; w dymku także liczba z samego roku`
}

// „lata 2014–2018” / „rok 1921” (dymki).
export function smoothYears(from: number, to: number): string {
  return from === to ? `rok ${from}` : `lata ${from}–${to}`
}
