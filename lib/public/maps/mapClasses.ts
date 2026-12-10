// Klasy koloru map kart V2 (mapa Polski w Piłkarzach, mapa świata) — wspólna zasada (decyzja użytkownika 2026-12-08):
// - liczby (sumy: zawodnicy, mecze, gole, sędziowie) — naturalne przerwy: granice tam, gdzie w liczbach są największe
//   odstępy. Liczby mają długi ogon małych wartości (na mapie sędziów 32 z 71 krajów ma 1–2 sędziów); kwantyle (tyle
//   samo obszarów w każdym kolorze) dawały trzy kolory na 1–4, a 10–21 w jednym — Hiszpania (21) jak Turcja (10).
//   Po dopisaniu starszych meczów czołówka urośnie, a ogon zostanie — kwantyle byłyby coraz gorsze. Cena: najjaśniejszy
//   kolor obejmuje więcej obszarów (mapa Polski, Gole: 8 z 16 województw) — dokładna liczba stoi w każdym obszarze;
// - średnie i procenty (Pkt/mecz, na mecz, na zawodnika, % strzelców) — kwantyle: wartości ograniczone i rozłożone
//   równiej; naturalne przerwy wydzielałyby tam skrajne 0,00 i 3,00 obszarów z jednym meczem.
// Do 5 różnych wartości — każda w swoim kolorze (obie metody). Lekki moduł (bez granic krajów) — importują go obie mapy.

export type MapClassing = 'breaks' | 'quantiles'

export const MAP_CLASS_COUNT = 5

// Liczba (suma) — naturalne przerwy; średnia albo procent — kwantyle.
export function mapClassingOf(integer: boolean): MapClassing {
  return integer ? 'breaks' : 'quantiles'
}

// Górne granice klas (rosnąco) dla wartości z danymi — granica należy do niższej klasy.
export function mapClassBounds(values: readonly number[], classing: MapClassing, count = MAP_CLASS_COUNT): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  const unique = [...new Set(sorted)]
  if (unique.length <= count) return unique
  return classing === 'breaks' ? naturalBreaks(sorted, count) : quantileBreaks(sorted, count)
}

// Kwantyle: granica klasy i — wartość na pozycji i/count posortowanej listy (granice bez powtórzeń).
export function quantileBreaks(sorted: readonly number[], count = MAP_CLASS_COUNT): number[] {
  const bounds: number[] = []
  for (let index = 1; index <= count; index += 1) {
    const value = sorted[Math.ceil((index * sorted.length) / count) - 1]
    if (bounds.length === 0 || value > bounds[bounds.length - 1]) bounds.push(value)
  }
  return bounds
}

// Naturalne przerwy (Jenks — najmniejsza suma kwadratów odchyleń od średniej w klasach), liczone na różnych wartościach
// z wagą = liczba obszarów: równe wartości zawsze w jednej klasie. Programowanie dynamiczne O(klasy · n²) z sumami
// prefiksowymi — przy kilkuset obszarach natychmiast.
export function naturalBreaks(sorted: readonly number[], count = MAP_CLASS_COUNT): number[] {
  const xs: number[] = []
  const ws: number[] = []
  for (const value of sorted) {
    if (xs.length > 0 && xs[xs.length - 1] === value) ws[ws.length - 1] += 1
    else {
      xs.push(value)
      ws.push(1)
    }
  }
  const n = xs.length
  if (n <= count) return xs
  const weight = [0]
  const sum = [0]
  const squares = [0]
  for (let index = 0; index < n; index += 1) {
    weight.push(weight[index] + ws[index])
    sum.push(sum[index] + ws[index] * xs[index])
    squares.push(squares[index] + ws[index] * xs[index] * xs[index])
  }
  // Suma kwadratów odchyleń wartości od i do j (włącznie).
  const cost = (i: number, j: number) => {
    const w = weight[j + 1] - weight[i]
    const s = sum[j + 1] - sum[i]
    return squares[j + 1] - squares[i] - (s * s) / w
  }
  // best[c][j] — najmniejszy koszt podziału wartości 0..j na c+1 klas; start[c][j] — początek ostatniej klasy.
  const best: number[][] = [Array.from({ length: n }, (_, j) => cost(0, j))]
  const start: number[][] = [new Array<number>(n).fill(0)]
  for (let c = 1; c < count; c += 1) {
    best.push(new Array<number>(n).fill(Number.POSITIVE_INFINITY))
    start.push(new Array<number>(n).fill(0))
    for (let j = c; j < n; j += 1) {
      for (let i = c; i <= j; i += 1) {
        const value = best[c - 1][i - 1] + cost(i, j)
        if (value < best[c][j]) {
          best[c][j] = value
          start[c][j] = i
        }
      }
    }
  }
  const bounds: number[] = []
  let end = n - 1
  for (let c = count - 1; c >= 0; c -= 1) {
    bounds.unshift(xs[end])
    end = start[c][end] - 1
  }
  return bounds
}

// ---------------------------------------------------------------------------
// Klasy obszarów map z danymi (mapa świata, mapa województw w Meczach → Frekwencja): obszar bez danych = kolor „brak”.
// ---------------------------------------------------------------------------

// Górne granice klas dla wartości z danymi. Do 5 różnych wartości — każda osobno; więcej — 5 klas: liczby (Sędziowie,
// Mecze) w naturalnych przerwach, średnie (Pkt/mecz, widzowie na mecz) w kwantylach.
// zeroCounts — zero jest wynikiem (Pkt/mecz 0,00 = same porażki), nie brakiem: należy do pierwszej klasy, a kolor
// „brak” mają tylko kraje bez danych. W liczbach (Sędziowie, Mecze) zero = brak.
// exact — granice to wszystkie występujące wartości (legenda podaje je wprost, bez przedziałów).
// Wartość odstająca (decyzja użytkownika 2026-12-10, po mapie Meczów: Polska 219 meczów u siebie, następne Niemcy 14):
// w liczbach (przerwy) największa wartość ponad `MAP_OUTLIER_RATIO` razy większa od następnej nie wyznacza klas —
// inaczej zajmuje sama najciemniejszy kolor, a pozostałym obszarom zostają cztery. Trafia do najwyższej klasy, która
// w legendzie jest otwarta („od 10”, `openTop`); dokładna liczba — w polu pod mapą i w zestawieniu. Tylko gdy wartości
// i tak trzeba grupować (więcej niż 5 różnych). Średnie (kwantyle) — bez tej zasady: kwantyle nie oddają koloru
// pojedynczej wartości. `coreMax` — największa wartość bez odstających (skala pasków zestawienia).
export const MAP_OUTLIER_RATIO = 3

export type RegionMapClasses = { bounds: number[]; exact: boolean; openTop: boolean; coreMax: number }

export function regionMapClasses(values: readonly number[], zeroCounts = false, classing: MapClassing = 'quantiles'): RegionMapClasses {
  const withData = values.filter((value) => (zeroCounts ? value >= 0 : value > 0))
  const sorted = [...withData].sort((a, b) => b - a)
  let cut = 0
  if (classing === 'breaks') {
    while (cut + 1 < sorted.length && new Set(sorted.slice(cut)).size > MAP_CLASS_COUNT && sorted[cut] > MAP_OUTLIER_RATIO * sorted[cut + 1]) cut += 1
  }
  const core = sorted.slice(cut)
  return {
    bounds: mapClassBounds(core, classing),
    exact: new Set(core).size <= MAP_CLASS_COUNT,
    openTop: cut > 0,
    coreMax: core.length ? core[0] : 0,
  }
}

// Numer klasy: 0 = brak danych, 1..n = przedział (granica należy do niższej klasy).
export function regionMapClassOf(value: number | null, bounds: readonly number[], zeroCounts = false): number {
  if (value === null || bounds.length === 0) return 0
  if (!zeroCounts && value <= 0) return 0
  const index = bounds.findIndex((bound) => value <= bound)
  return index === -1 ? bounds.length : index + 1
}

// Kolory klas na skali 5 stopni (przy mniej niż 5 klasach — rozłożone równo, od jasnego do ciemnego).
const RAMP_STEPS: Record<number, number[]> = { 1: [3], 2: [2, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] }
export function regionMapRampStep(classIndex: number, classCount: number): number {
  if (classIndex === 0) return 0
  return RAMP_STEPS[classCount]?.[classIndex - 1] ?? 5
}

// Kolor klasy z uwzględnieniem miary „mniej = więcej” (`lowerFirst`, np. rok pierwszego meczu w kraju — wcześniej =
// ciemniej): skala odwrócona, pierwsza klasa najciemniejsza. Klasa 0 (brak danych) bez zmian.
export function regionMapStep(classIndex: number, classCount: number, lowerFirst = false): number {
  return regionMapRampStep(lowerFirst && classIndex > 0 ? classCount + 1 - classIndex : classIndex, classCount)
}

// Podpis klasy w legendzie. Do 5 różnych wartości (`exact`) — sama wartość; inaczej liczby całkowite „1–12”, „13–19”,
// ułamki „do 0,50”, „0,50–1,00” (granica należy do niższej klasy). Otwarta najwyższa klasa (`openTop` — z wartością
// odstającą) — „od 10”.
export function regionMapClassLabel(classIndex: number, bounds: readonly number[], format: (value: number) => string, integer: boolean, exact: boolean, openTop = false): string {
  const hi = bounds[classIndex - 1]
  const top = openTop && classIndex === bounds.length
  if (exact) return top ? `od ${format(hi)}` : format(hi)
  if (integer) {
    const lo = classIndex === 1 ? 1 : bounds[classIndex - 2] + 1
    if (top) return `od ${format(lo)}`
    return lo === hi ? format(hi) : `${format(lo)}–${format(hi)}`
  }
  if (top) return `od ${format(bounds[classIndex - 2] ?? 0)}`
  return classIndex === 1 ? `do ${format(hi)}` : `${format(bounds[classIndex - 2])}–${format(hi)}`
}
