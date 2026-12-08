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
