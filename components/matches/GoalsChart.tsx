'use client'

// Wykres zakładki Mecze → Gole (forma „Wykres”) — ładowany dopiero po wybraniu formy. Decyzje użytkownika 2026-12-16:
// - Wg minut: oś pozioma — przedziały minut (1–15 … 76–90+, dogrywka, gdy na liście są mecze z dogrywką); pasek „Na
//   wykresie”: Strzelone (słupki gole Polski) · Stracone (słupki goli rywali; ta sama skala co Strzelone — przełączanie
//   porównuje wielkości) · Różnica (słupki od osi zera: więcej zdobytych w górę, więcej straconych w dół);
// - Wg lat (komputer) / Wg dekad: pasek „Na wykresie” (nazwy — decyzja użytkownika 2026-12-16): PL/rywal na mecz
//   (słupki nałożone — propozycja testerów, decyzja użytkownika 2026-12-20; wcześniej dwie linie: zielony słupek goli
//   Polski na mecz, na nim słupek goli rywali tej samej szerokości — półprzezroczysty, blady czerwony, z czerwoną kreską
//   na górze. Część wspólna — zieleń przyciemniona czerwienią, czubek kolumny w kolorze tego, kto strzelał więcej;
//   przyciemnienie od zera pokazuje, że słupek jest nałożony, nie dołożony. Ta sama szerokość, bo przy całej historii
//   słupek ma ok. 6 px — węższy byłby nieczytelny. Lata bez meczów — puste miejsce; z meczami bez goli — kreska na osi.
//   Bez osobnego znaku dla daltonistów — decyzja użytkownika) · Średnia goli (prośba użytkownika — „średnia ogółem”: słupki goli obu drużyn na
//   mecz, ciepła szarość — ani zdobyte, ani stracone; przerywana linia — średnia całej listy, bramki ÷ mecze, nie średnia
//   lat, jak Pkt/mecz w Meczach) · +/− na mecz (różnica bramek na mecz jak Różnica w minutach: dodatnia — zielony
//   w górę, ujemna — czerwony w dół; zastąpiła słupki liczb goli w górę i w dół);
// - Wg rozgrywek / Dom / wyjazd (2026-12-16, pomysł zaakceptowany przez użytkownika): oś — wiersze tabeli w stałej
//   kolejności (rozgrywki „MŚ i ME razem”; Dom, Wyjazd, Neutralny), te same trzy tryby; PL/rywal na mecz — zamiast linii
//   (kategorie to nie czas) dwa słupki obok siebie: Polska z lewej, rywale z prawej, liczby nad słupkami (decyzja
//   użytkownika po przeglądzie — wcześniej znaczniki połączone kreską).
// Zielony — gole Polski, czerwony — stracone (jak u Trenerów); kolor wspiera położenie (nad / pod osią, lewy / prawy
// słupek) — poza słupkami nałożonymi PL/rywal na mecz w latach i dekadach. Ta sama lista co tabela (filtry, szukaj), bez walkowerów.
// Najechanie (telefon: dotknięcie) — liczby; kliknięcie (telefon: drugie dotknięcie) — tabela w tym samym widoku
// z rozwiniętym wierszem (`onSelect`). Klawiatura: strzałki, Enter, Escape.
// Wygładź (Wg lat, decyzja użytkownika 2026-12-22): slot z `smooth` — słupki z sum lat rok ± 2 (gole ÷ mecze z pięciu
// lat, nie średnia lat), dymek — wygładzone i z samego roku; średnia całej listy i bramki roku — bez zmian.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { formatNumber, pluralPl } from '@/lib/public/format'
import { SMOOTH_TITLE_SUFFIX, smoothYears } from '@/lib/public/smoothing'
import { markBandOf, TournamentDetails, TournamentLegend, TournamentTick, type TournamentMarks } from '@/components/matches/TournamentMarks'

export type GoalsChartShow = 'scored' | 'conceded' | 'diff' | 'perMatch' | 'total' | 'diffPerMatch'
export type GoalsChartAxis = 'minutes' | 'year' | 'decade' | 'competition' | 'venue'
export type GoalsChartData = { matches: number; scored: number; conceded: number; stoppageScored: number; stoppageConceded: number }
// id — wiersz tabeli (`onSelect`); short — podpis osi, gdy pełny się nie mieści (dekady); data null — okres bez meczów.
// smooth — Wygładź: sumy z lat `from`–`to` (słupek); `data` zostaje liczbą samego roku (dymek, średnia listy).
export type GoalsChartSlot = { id: string; label: string; short?: string; title?: string; data: GoalsChartData | null; smooth?: { data: GoalsChartData; from: number; to: number } }

// Sumy na słupku: wygładzone, gdy są.
const shown = (slot: GoalsChartSlot) => (slot.data ? slot.smooth?.data ?? slot.data : null)

const SCORED = 'var(--kv-chart-win)'
const CONCEDED = 'var(--kv-chart-loss)'
// Gole obu drużyn — bez barwy (kolor „wszystkich” jak na wykresie frekwencji; kontrast z tłem sprawdzony walidatorem).
const TOTAL = 'var(--kv-chart-all)'
// Słupek rywali nałożony na słupek Polski: krycie wypełnienia zależy od motywu (globals.css; ciemny 0,3, jasny 0,25 —
// przy większym część wspólna robi się oliwkowa i przeważa nad zielenią); poziom pokazuje kreska w pełnym kolorze.
const OVERLAY_OPACITY = 'var(--kv-chart-overlay-opacity, 0.3)'
const CAP = 2

const TITLES: Record<GoalsChartAxis, Partial<Record<GoalsChartShow, string>>> = {
  minutes: {
    scored: 'Gole Polski w przedziałach minut',
    conceded: 'Gole stracone w przedziałach minut',
    diff: 'Różnica bramek w przedziałach minut',
  },
  year: { perMatch: 'Gole Polski i rywali na mecz — w roku', total: 'Średnia goli w meczu (obie drużyny) — w roku', diffPerMatch: 'Średnia różnica bramek na mecz — w roku' },
  decade: { perMatch: 'Gole Polski i rywali na mecz — w dekadzie', total: 'Średnia goli w meczu (obie drużyny) — w dekadzie', diffPerMatch: 'Średnia różnica bramek na mecz — w dekadzie' },
  competition: { perMatch: 'Gole Polski i rywali na mecz — wg rozgrywek', total: 'Średnia goli w meczu (obie drużyny) — wg rozgrywek', diffPerMatch: 'Średnia różnica bramek na mecz — wg rozgrywek' },
  venue: { perMatch: 'Gole Polski i rywali na mecz — dom / wyjazd', total: 'Średnia goli w meczu (obie drużyny) — dom / wyjazd', diffPerMatch: 'Średnia różnica bramek na mecz — dom / wyjazd' },
}
// Słowa osi: dymek („Kliknij, aby zobaczyć mecze z tego roku”), telefon („Dotknij roku”), opis dla czytnika.
const WORDS: Record<GoalsChartAxis, { what: string; touch: string; axis: string; next: string }> = {
  minutes: { what: 'mecze z golem w tych minutach', touch: 'przedziału', axis: 'wg minut', next: 'kolejne przedziały' },
  year: { what: 'mecze z tego roku', touch: 'roku', axis: 'wg lat', next: 'kolejne lata' },
  decade: { what: 'mecze z tej dekady', touch: 'dekady', axis: 'wg dekad', next: 'kolejne dekady' },
  competition: { what: 'mecze tych rozgrywek', touch: 'rozgrywek', axis: 'wg rozgrywek', next: 'kolejne rozgrywki' },
  venue: { what: 'te mecze', touch: 'miejsca', axis: 'dom / wyjazd', next: 'kolejne miejsca' },
}

const PAD_LEFT = 40
const PAD_RIGHT = 10
// Razem na mecz: miejsce z prawej na podpis średniej.
const PAD_RIGHT_AVERAGE = 64
// Miejsce nad najwyższym słupkiem na podpis liczby.
const TOP_BAND = 22
const AXIS_BAND = 24
const MAX_BAR = 36
// Przedziały minut — kilka słupków, szersze.
const MAX_BAR_FEW = 56
// Para słupków (Wg rozgrywek, Dom / wyjazd): szerokość jednego i odstęp między nimi.
const MAX_PAIR_BAR = 44
const PAIR_GAP = 2

function formatDecimal(value: number, digits = 2): string {
  return value.toFixed(digits).replace('.', ',')
}

function signed(value: number): string {
  return value > 0 ? `+${formatNumber(value)}` : value < 0 ? `−${formatNumber(-value)}` : '0'
}

// „+0,75” / „−0,20” / „0”.
function signedDecimal(value: number, digits = 2): string {
  const rounded = Number(value.toFixed(digits))
  return rounded > 0 ? `+${formatDecimal(rounded, digits)}` : rounded < 0 ? `−${formatDecimal(-rounded, digits)}` : '0'
}

// Skok podziałki (liczby całkowite): 1 / 2 / 5 × 10^n, najwyżej `maxTicks` odstępów.
function niceStep(range: number, maxTicks: number): number {
  const raw = Math.max(range, 1) / maxTicks
  const power = 10 ** Math.floor(Math.log10(raw))
  for (const factor of [1, 2, 5, 10]) {
    if (factor * power >= raw) return Math.max(1, factor * power)
  }
  return Math.max(1, 10 * power)
}

// Skok podziałki ułamków (+/− na mecz): 1 / 2 / 2,5 / 5 × 10^n.
function niceDecimalStep(range: number, maxTicks: number): number {
  const raw = Math.max(range, 0.1) / maxTicks
  const power = 10 ** Math.floor(Math.log10(raw))
  return ([1, 2, 2.5, 5, 10].find((factor) => factor * power >= raw - 1e-12) ?? 10) * power
}

// Miejsca po przecinku podpisu podziałki: 0,25 — dwa, 0,5 — jedno, 1 — żadne.
function stepDigits(step: number): number {
  if (Math.abs(step - Math.round(step)) < 1e-9) return 0
  return Math.abs(step * 10 - Math.round(step * 10)) < 1e-9 ? 1 : 2
}

// Słupek z zaokrąglonym końcem u góry, prosto przy osi.
function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

// Słupek z zaokrąglonym końcem u dołu (pod osią).
function roundedBottom(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y}V${y + h - rr}Q${x},${y + h} ${x + rr},${y + h}H${x + w - rr}Q${x + w},${y + h} ${x + w},${y + h - rr}V${y}Z`
}

// Kreska na górze słupka (grubość CAP, wewnątrz obrysu) — po zaokrągleniu narożników, gdy słupek je ma.
function capPath(x: number, top: number, w: number, h: number, r: number): string {
  const inset = CAP / 2
  const rr = Math.max(0, Math.min(r, h, w / 2) - inset)
  const left = x + inset
  const right = x + w - inset
  const yy = top + inset
  return rr > 0
    ? `M${left},${yy + rr}Q${left},${yy} ${left + rr},${yy}H${right - rr}Q${right},${yy} ${right},${yy + rr}`
    : `M${x},${yy}H${x + w}`
}

function perMatch(data: GoalsChartData | null, key: 'scored' | 'conceded' | 'total' | 'diff'): number | null {
  if (!data || data.matches === 0) return null
  const goals = key === 'total' ? data.scored + data.conceded : key === 'diff' ? data.scored - data.conceded : data[key]
  return goals / data.matches
}

export default function GoalsChart({
  axis,
  slots,
  show,
  onSelect,
  marks = null,
}: {
  axis: GoalsChartAxis
  slots: readonly GoalsChartSlot[]
  show: GoalsChartShow
  onSelect: (id: string) => void
  // Oś lat: lata turniejów (MŚ, ME, IO) — znacznik pod osią, linijka w dymku.
  marks?: TournamentMarks | null
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1024 : Math.min(window.innerWidth, 1200)))
  const [active, setActive] = useState<number | null>(null)
  // Dotyk (telefon): pierwsze dotknięcie = liczby, drugie = tabela. Mysz: najechanie = dymek, kliknięcie = tabela.
  const [touch, setTouch] = useState(false)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setWidth(box.clientWidth))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  // Wiersze tabeli zamiast czasu (Wg rozgrywek, Dom / wyjazd).
  const categorical = axis === 'competition' || axis === 'venue'
  // PL/rywal na mecz: lata / dekady — słupki nałożone, wiersze — para słupków.
  const perMatchMode = show === 'perMatch'
  const overlay = perMatchMode && !categorical
  const totalBars = show === 'total'
  // Skala z ułamkami od zera (gole na mecz): PL/rywal na mecz i Średnia goli.
  const ratio = perMatchMode || totalBars
  // Słupki od osi zera w obie strony: Różnica (minuty) i +/− na mecz.
  const twoWay = show === 'diff' || show === 'diffPerMatch'
  const narrow = width < 640
  const plotH = narrow ? 210 : 270
  const plotW = Math.max(width - PAD_LEFT - (totalBars ? PAD_RIGHT_AVERAGE : PAD_RIGHT), 40)
  const n = Math.max(slots.length, 1)
  const slotW = plotW / n
  const plotTop = TOP_BAND
  const plotBottom = plotTop + plotH
  const markBand = axis === 'year' ? markBandOf(marks) : 0
  const height = plotBottom + AXIS_BAND + markBand
  const markOf = (slot: GoalsChartSlot) => (markBand ? marks?.get(Number(slot.id)) : undefined)

  const xCenter = (index: number) => PAD_LEFT + (index + 0.5) * slotW
  const gap = Math.min(2, slotW * 0.25)
  const barW = Math.min(axis === 'minutes' || categorical ? MAX_BAR_FEW : MAX_BAR, Math.max(1, slotW - gap - (slotW > 24 ? slotW * 0.3 : 0)))
  // Podpis liczby nad słupkiem — tylko gdy się mieści (ułamek „2,68”, „+0,75” — szerszy).
  const valueLabels = slotW >= (totalBars ? 34 : show === 'diffPerMatch' ? 40 : 22)
  const rounded = barW >= 8

  // Skala: Strzelone / Stracone — wspólna (największa z obu serii); Różnica i +/− na mecz — od najniższej do najwyższej
  // wartości (oś zera tam, gdzie wypada: bez ujemnych — na dole, bez pustej połowy), z miejscem na podpisy. PL/rywal na
  // mecz i Średnia goli — od zera, podziałka co 0,5 (powyżej 3 — co 1).
  // Skala z liczb samych okresów, także przy ☑ Wygładź: liczba wygładzona to średnia ważona lat z okna, więc nie wychodzi poza ich zakres — pole zmienia słupki, nie oś (uwaga
  // użytkownika 2026-12-22).
  const filled = slots.flatMap((slot) => (slot.data ? [slot.data] : []))
  const maxGoals = Math.max(1, ...filled.map((data) => Math.max(data.scored, data.conceded)))
  const diffs = filled.map((data) => (show === 'diffPerMatch' ? perMatch(data, 'diff') ?? 0 : data.scored - data.conceded))
  const maxPerMatch = totalBars
    ? Math.max(0.5, ...filled.map((data) => perMatch(data, 'total') ?? 0)) * (valueLabels ? 1.1 : 1)
    : Math.max(0.5, ...filled.flatMap((data) => [perMatch(data, 'scored') ?? 0, perMatch(data, 'conceded') ?? 0])) * (categorical && valueLabels ? 1.1 : 1)
  const labelRoom = valueLabels ? 1.2 : 1
  const diffHigh = Math.max(0, ...diffs) * labelRoom
  const diffLow = Math.min(0, ...diffs) * labelRoom
  const tickStep = ratio
    ? (maxPerMatch > 3 ? 1 : 0.5)
    : show === 'diffPerMatch'
      ? niceDecimalStep(Math.max(0.5, diffHigh - diffLow), narrow ? 4 : 6)
      : show === 'diff'
        ? niceStep(Math.max(1, diffHigh - diffLow), narrow ? 4 : 5)
        : niceStep(maxGoals, narrow ? 4 : 5)
  const roundUp = (value: number) => Math.ceil(value / tickStep - 1e-9) * tickStep
  // Zakres osi [dół, góra].
  const [yLow, yHigh] = ratio
    ? [0, roundUp(maxPerMatch)]
    : twoWay
      ? [-roundUp(-diffLow), Math.max(tickStep, roundUp(diffHigh))]
      : [0, roundUp(maxGoals)]
  const ticks: number[] = []
  for (let value = yLow; value <= yHigh + 1e-9; value += tickStep) ticks.push(Math.round(value * 100) / 100)
  const y = (value: number) => plotBottom - ((value - yLow) / (yHigh - yLow)) * plotH
  const tickLabel = (value: number) => (ratio
    ? formatDecimal(value, tickStep < 1 ? 1 : 0)
    : show === 'diffPerMatch' ? signedDecimal(value, stepDigits(tickStep)) : show === 'diff' ? signed(value) : formatNumber(Math.abs(value)))

  // Podpisy osi X: przedziały i wiersze — wszystkie (wąsko — skrót nazwy); lata — co 1 / 2 / 5 / 10 / 20; dekady — pełny
  // zakres albo sam rok początku.
  const decadeFull = axis === 'decade' && slotW >= 64
  const labelWidth = axis === 'decade' && decadeFull ? 60 : 34
  const labelEvery = axis === 'minutes' || categorical ? 1 : [1, 2, 5, 10, 20, 50].find((every) => slotW * every >= labelWidth) ?? 50
  const xLabels = slots
    .map((slot, index) => ({ slot, index }))
    .filter(({ slot, index }) => (axis === 'year' ? Number(slot.id) % labelEvery === 0 || labelEvery === 1 : index % labelEvery === 0))
  // Pełna nazwa wiersza, gdy mieści się w kolumnie (ok. 6 px na znak), inaczej skrót.
  const axisLabel = (slot: GoalsChartSlot) => (axis === 'decade' && !decadeFull) || (categorical && slot.label.length * 6.2 > slotW - 6)
    ? slot.short ?? slot.label
    : slot.label

  // Para słupków: telefon — prawie cała kolumna (podpisy „1,83” obok siebie się mieszczą), komputer — do 2 × 44 px.
  const pairBarW = Math.max(4, Math.min(MAX_PAIR_BAR, ((narrow ? 0.86 : 0.6) * slotW - PAIR_GAP) / 2))
  const pairLabels = valueLabels && pairBarW + PAIR_GAP >= 21

  const legend = twoWay
    ? [{ label: 'Więcej zdobytych', color: SCORED }, { label: 'Więcej straconych', color: CONCEDED }]
    : perMatchMode && categorical ? [{ label: 'Polska', color: SCORED }, { label: 'rywale', color: CONCEDED }] : null

  function indexAt(clientX: number, target: SVGSVGElement): number | null {
    const rect = target.getBoundingClientRect()
    const x = clientX - rect.left - PAD_LEFT
    if (x < 0 || x > plotW || slots.length === 0) return null
    return Math.min(slots.length - 1, Math.max(0, Math.floor(x / slotW)))
  }

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerType !== 'mouse') return
    if (touch) setTouch(false)
    setActive(indexAt(event.clientX, event.currentTarget))
  }

  function onClick(event: MouseEvent<SVGSVGElement>) {
    const index = indexAt(event.clientX, event.currentTarget)
    if (index === null) return
    if (touch && active !== index) {
      setActive(index)
      return
    }
    if (slots[index].data) onSelect(slots[index].id)
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (slots.length === 0) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      setActive((current) => Math.min(slots.length - 1, Math.max(0, (current ?? (delta > 0 ? -1 : slots.length)) + delta)))
    } else if (event.key === 'Enter' && active !== null && slots[active]?.data) {
      onSelect(slots[active].id)
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }

  const label = (x: number, yPos: number, text: string) => (
    <text x={x} y={yPos} textAnchor="middle" className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums">{text}</text>
  )

  // Strzelone / Stracone: słupek od zera, podpis nad słupkiem.
  function singleBar(slot: GoalsChartSlot, index: number) {
    const data = slot.data
    if (!data) return null
    const value = show === 'scored' ? data.scored : data.conceded
    if (value <= 0) return valueLabels ? <g key={slot.id}>{label(xCenter(index), plotBottom - 6, '0')}</g> : null
    const x = xCenter(index) - barW / 2
    const top = y(value)
    const h = Math.max(1, plotBottom - top)
    const fill = show === 'scored' ? SCORED : CONCEDED
    return (
      <g key={slot.id}>
        {rounded ? <path d={roundedTop(x, top, barW, h, 4)} fill={fill} /> : <rect x={x} y={top} width={barW} height={h} fill={fill} />}
        {valueLabels ? label(xCenter(index), top - 6, formatNumber(value)) : null}
      </g>
    )
  }

  // Razem na mecz: słupek od zera; podpis osobno (`totalLabel`) — rysowany po linii średniej, z obwódką w kolorze tła,
  // żeby przerywana linia go nie przecinała.
  function totalBar(slot: GoalsChartSlot, index: number) {
    const value = perMatch(shown(slot), 'total')
    if (value === null || value <= 0) return null
    const x = xCenter(index) - barW / 2
    const top = y(value)
    const h = Math.max(1, plotBottom - top)
    return rounded
      ? <path key={slot.id} d={roundedTop(x, top, barW, h, 4)} fill={TOTAL} />
      : <rect key={slot.id} x={x} y={top} width={barW} height={h} fill={TOTAL} />
  }

  function totalLabel(slot: GoalsChartSlot, index: number) {
    const value = perMatch(shown(slot), 'total')
    if (value === null || !valueLabels) return null
    return (
      <text
        key={`v${slot.id}`}
        x={xCenter(index)}
        y={(value > 0 ? y(value) : plotBottom) - 6}
        textAnchor="middle"
        stroke="var(--kv-row-bg)"
        strokeWidth={4}
        strokeLinejoin="round"
        paintOrder="stroke"
        className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums"
      >
        {formatDecimal(value)}
      </text>
    )
  }

  // Różnica / +/− na mecz: więcej zdobytych — w górę (zielony), więcej straconych — w dół (czerwony); zero — sam podpis
  // (przerwa 1 px od osi).
  function diffBar(slot: GoalsChartSlot, index: number) {
    const data = shown(slot)
    if (!data || data.matches === 0) return null
    const perGame = show === 'diffPerMatch'
    const diff = perGame ? Number((perMatch(data, 'diff') ?? 0).toFixed(2)) : data.scored - data.conceded
    const text = perGame ? signedDecimal(diff) : signed(diff)
    const x = xCenter(index) - barW / 2
    const zero = y(0)
    if (diff === 0) return valueLabels ? <g key={slot.id}>{label(xCenter(index), zero - 6, '0')}</g> : null
    const end = y(diff)
    return (
      <g key={slot.id}>
        {diff > 0
          ? (rounded ? <path d={roundedTop(x, end, barW, Math.max(1, zero - 1 - end), 4)} fill={SCORED} /> : <rect x={x} y={end} width={barW} height={Math.max(1, zero - 1 - end)} fill={SCORED} />)
          : (rounded ? <path d={roundedBottom(x, zero + 1, barW, Math.max(1, end - zero - 1), 4)} fill={CONCEDED} /> : <rect x={x} y={zero + 1} width={barW} height={Math.max(1, end - zero - 1)} fill={CONCEDED} />)}
        {valueLabels ? label(xCenter(index), diff > 0 ? end - 5 : end + 13, text) : null}
      </g>
    )
  }

  // PL/rywal na mecz (lata / dekady): zielony słupek Polski, na nim półprzezroczysty słupek rywali tej samej szerokości
  // i kreska w pełnym kolorze na jego wysokości (widać ją także wtedy, gdy rywale strzelali mniej i ich słupek chowa się
  // w zielonym). Mecze bez goli obu drużyn — krótka szara kreska na osi (odróżnia je od okresu bez meczów).
  function overlayBars(slot: GoalsChartSlot, index: number) {
    const scored = perMatch(shown(slot), 'scored')
    const conceded = perMatch(shown(slot), 'conceded')
    if (scored === null || conceded === null) return null
    const x = xCenter(index) - barW / 2
    if (scored <= 0 && conceded <= 0) {
      return <rect key={slot.id} x={x} y={plotBottom - 2} width={barW} height={2} fill="var(--kv-text-subtle)" />
    }
    const shape = (value: number, style: { fill: string; fillOpacity?: string }) => {
      const top = y(value)
      const h = Math.max(1, plotBottom - top)
      return rounded ? <path d={roundedTop(x, top, barW, h, 4)} style={style} /> : <rect x={x} y={top} width={barW} height={h} style={style} />
    }
    const rivalTop = y(conceded)
    return (
      <g key={slot.id}>
        {scored > 0 ? shape(scored, { fill: SCORED }) : null}
        {conceded > 0 ? (
          <>
            {shape(conceded, { fill: CONCEDED, fillOpacity: OVERLAY_OPACITY })}
            <path d={capPath(x, rivalTop, barW, Math.max(1, plotBottom - rivalTop), rounded ? 4 : 0)} fill="none" stroke={CONCEDED} strokeWidth={CAP} />
          </>
        ) : null}
      </g>
    )
  }

  // Wiersze (Wg rozgrywek, Dom / wyjazd): dwa słupki obok siebie — Polska (zielony, z lewej) i rywale (czerwony),
  // 2 px odstępu, liczby nad słupkami (na wąskich kolumnach bez liczb — są w dymku).
  function pairBars(slot: GoalsChartSlot, index: number) {
    const scored = perMatch(slot.data, 'scored')
    const conceded = perMatch(slot.data, 'conceded')
    if (scored === null || conceded === null) return null
    const xs = xCenter(index) - PAIR_GAP / 2 - pairBarW
    const xc = xCenter(index) + PAIR_GAP / 2
    const bar = (x: number, value: number, fill: string) => {
      if (value <= 0) return null
      const top = y(value)
      const h = Math.max(1, plotBottom - top)
      return rounded ? <path d={roundedTop(x, top, pairBarW, h, 4)} fill={fill} /> : <rect x={x} y={top} width={pairBarW} height={h} fill={fill} />
    }
    return (
      <g key={slot.id}>
        {bar(xs, scored, SCORED)}
        {bar(xc, conceded, CONCEDED)}
        {pairLabels ? (
          <>
            {label(xs + pairBarW / 2, (scored > 0 ? y(scored) : plotBottom) - 6, formatDecimal(scored))}
            {label(xc + pairBarW / 2, (conceded > 0 ? y(conceded) : plotBottom) - 6, formatDecimal(conceded))}
          </>
        ) : null}
      </g>
    )
  }

  const activeSlot = active !== null ? slots[active] ?? null : null
  const tooltipWidth = 280
  const tooltipLeft = active !== null
    ? (xCenter(active) + slotW / 2 + 10 + tooltipWidth <= width ? xCenter(active) + slotW / 2 + 10 : Math.max(0, xCenter(active) - slotW / 2 - 10 - tooltipWidth))
    : 0
  const words = WORDS[axis]
  const title = `${TITLES[axis][show] ?? ''}${slots.some((slot) => slot.smooth) ? SMOOTH_TITLE_SUFFIX : ''}`
  // Średnia listy i udziały w dymku — z liczb lat (bez wygładzenia).
  const raw = slots.flatMap((slot) => (slot.data ? [slot.data] : []))
  const totals = raw.reduce((sum, data) => ({ scored: sum.scored + data.scored, conceded: sum.conceded + data.conceded }), { scored: 0, conceded: 0 })
  // Razem na mecz: średnia całej listy (wszystkie gole ÷ wszystkie mecze — nie średnia lat).
  const allMatches = raw.reduce((sum, data) => sum + data.matches, 0)
  const average = totalBars && allMatches > 0 ? (totals.scored + totals.conceded) / allMatches : null
  const first = slots[0]
  const last = slots[slots.length - 1]

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-1 pt-2 sm:px-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
        <TournamentLegend marks={markBand ? marks : null} />
        {legend ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-[var(--kv-text-muted)]">
            {legend.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: item.color }} />
                {item.label}
              </span>
            ))}
          </span>
        ) : overlay ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-[var(--kv-text-muted)]">
            <span className="inline-flex items-center gap-1.5"><Swatch color={SCORED} />Polska</span>
            <span className="inline-flex items-center gap-1.5"><OverlaySwatch />rywale</span>
          </span>
        ) : null}
      </div>
      <div ref={boxRef} className="relative" style={{ height }}>
        {slots.length > 0 && filled.length > 0 ? (
          <svg
            width={width}
            height={height}
            className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
            role="group"
            tabIndex={0}
            aria-label={`${title} (${words.axis}), ${first.label} – ${last.label}. Strzałki — ${words.next}, Enter — mecze w tabeli.`}
            onPointerDown={(event) => setTouch(event.pointerType !== 'mouse')}
            onPointerMove={onPointerMove}
            onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
            style={{ cursor: activeSlot?.data && !touch ? 'pointer' : undefined }}
          >
            {/* Wskazany okres / przedział — tło całej kolumny (cel większy niż słupek). */}
            {active !== null ? (
              <rect x={PAD_LEFT + active * slotW} y={plotTop - TOP_BAND} width={slotW} height={plotH + TOP_BAND} fill="var(--kv-chart-grid)" />
            ) : null}

            {/* Siatka i podziałki (włoskowate, jednolite). */}
            {ticks.map((value) => (
              <g key={value}>
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(y(value)) + 0.5} y2={Math.round(y(value)) + 0.5} stroke="var(--kv-chart-grid)" />
                <text x={PAD_LEFT - 6} y={y(value) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{tickLabel(value)}</text>
              </g>
            ))}

            {perMatchMode && categorical ? (
              slots.map((slot, index) => pairBars(slot, index))
            ) : overlay ? (
              slots.map((slot, index) => overlayBars(slot, index))
            ) : totalBars ? (
              <>
                {slots.map((slot, index) => totalBar(slot, index))}
                {/* Średnia całej listy — przerywana linia nad słupkami, podpis z prawej. */}
                {average !== null ? (
                  <g>
                    <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={y(average)} y2={y(average)} stroke="var(--kv-text-muted)" strokeWidth={1.25} strokeDasharray="5 4" />
                    <text x={PAD_LEFT + plotW + 6} y={y(average) - 2} className="fill-[var(--kv-text-muted)] text-[11px] font-semibold">średnio</text>
                    <text x={PAD_LEFT + plotW + 6} y={y(average) + 11} className="fill-[var(--kv-text-muted)] text-[11px] font-bold tabular-nums">{formatDecimal(average)}</text>
                  </g>
                ) : null}
                {slots.map((slot, index) => totalLabel(slot, index))}
              </>
            ) : twoWay ? (
              slots.map((slot, index) => diffBar(slot, index))
            ) : (
              slots.map((slot, index) => singleBar(slot, index))
            )}

            {/* Oś: Różnica i +/− na mecz — wyraźna oś zera; podpisy okresów zostają na dole. */}
            {twoWay ? (
              <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(y(0)) + 0.5} y2={Math.round(y(0)) + 0.5} stroke="var(--kv-text-subtle)" strokeOpacity={0.6} />
            ) : (
              <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(plotBottom) + 0.5} y2={Math.round(plotBottom) + 0.5} stroke="var(--kv-chart-grid)" />
            )}
            {markBand ? slots.map((slot, index) => (markOf(slot) ? <TournamentTick key={`t${slot.id}`} x={xCenter(index)} axisY={plotBottom} /> : null)) : null}
            {xLabels.map(({ slot, index }) => (
              <text key={`x${slot.id}`} x={xCenter(index)} y={plotBottom + 16 + markBand} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">
                {axisLabel(slot)}
              </text>
            ))}
          </svg>
        ) : (
          <div className="flex h-full items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak goli w zakresie filtrów</div>
        )}

        {/* Dymek (komputer) — obok wskazanej kolumny. */}
        {activeSlot && !narrow ? (
          <div className="kv-panel pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg" style={{ left: tooltipLeft, width: tooltipWidth }} role="status">
            <SlotDetails slot={activeSlot} mark={markOf(activeSlot)} axis={axis} show={show} totals={totals} hint={activeSlot.data ? `${touch ? 'Dotknij ponownie' : 'Kliknij'}, aby zobaczyć ${words.what}` : null} />
          </div>
        ) : null}
      </div>
      {/* Pole pod wykresem (telefon): stała wysokość — nic nie skacze. */}
      {narrow ? (
        <div className="min-h-[7.5rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activeSlot ? (
            <SlotDetails slot={activeSlot} mark={markOf(activeSlot)} axis={axis} show={show} totals={totals} hint={activeSlot.data ? `Dotknij ponownie, aby zobaczyć ${words.what}` : null} />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">
              Dotknij {words.touch} na wykresie — tu pojawią się liczby; drugie dotknięcie otwiera mecze w tabeli.
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

// Znak rywali przy słupkach nałożonych: blade wypełnienie z kreską na górze, jak na wykresie.
function OverlaySwatch() {
  return (
    <svg aria-hidden width="10" height="10" viewBox="0 0 10 10" className="shrink-0">
      <path d={roundedTop(0, 0, 10, 10, 3)} style={{ fill: CONCEDED, fillOpacity: OVERLAY_OPACITY }} />
      <path d={capPath(0, 0, 10, 10, 3)} fill="none" stroke={CONCEDED} strokeWidth={CAP} />
    </svg>
  )
}

function Swatch({ color }: { color: string }) {
  return <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
}

function share(part: number, whole: number): string {
  return whole > 0 ? ` (${Math.round((100 * part) / whole)}%)` : ''
}

// Dymek: lata / dekady — na początku liczba wykresu (uwaga użytkownika 2026-12-16: na +/− na mecz najważniejsza jest
// różnica), niżej bramki i pozostałe liczby na mecz.
function SlotDetails({ slot, mark, axis, show, totals, hint }: { slot: GoalsChartSlot; mark: ReturnType<TournamentMarks['get']>; axis: GoalsChartAxis; show: GoalsChartShow; totals: { scored: number; conceded: number }; hint: string | null }) {
  const { data } = slot
  const period = axis === 'minutes' ? `${slot.label} min.` : axis === 'decade' ? `Dekada ${slot.label}` : axis === 'year' ? `Rok ${slot.label}` : slot.label
  if (!data) {
    return (
      <>
        <div className="text-[15px] font-bold text-[var(--kv-text)]">Brak meczów</div>
        <div className="text-[var(--kv-text-muted)]">{period}</div>
      </>
    )
  }
  const value = (text: string) => <span className="font-semibold tabular-nums text-[var(--kv-text)]">{text}</span>
  if (axis === 'minutes') {
    const stoppage = data.stoppageScored + data.stoppageConceded > 0
    return (
      <>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-[15px] font-bold tabular-nums text-[var(--kv-text)]">{period}</span>
          {slot.title ? <span className="text-[12px] text-[var(--kv-text-muted)]">{slot.title}</span> : null}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[var(--kv-text-muted)]">
          <span className="inline-flex items-center gap-1.5"><Swatch color={SCORED} />zdobyte {value(formatNumber(data.scored))}{share(data.scored, totals.scored)}</span>
          <span className="inline-flex items-center gap-1.5"><Swatch color={CONCEDED} />stracone {value(formatNumber(data.conceded))}{share(data.conceded, totals.conceded)}</span>
        </div>
        <div className="text-[var(--kv-text-muted)]">
          różnica {value(signed(data.scored - data.conceded))} · w {formatNumber(data.matches)} {pluralPl(data.matches, 'meczu', 'meczach', 'meczach')}
        </div>
        {stoppage ? (
          <div className="text-[12px] text-[var(--kv-text-muted)]">w doliczonym czasie: zdobyte {data.stoppageScored}, stracone {data.stoppageConceded}</div>
        ) : null}
        <TournamentDetails mark={mark} />
        {hint ? <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div> : null}
      </>
    )
  }
  const matchesText = `${formatNumber(data.matches)} ${pluralPl(data.matches, 'mecz', 'mecze', 'meczów')}`
  const categorical = axis === 'competition' || axis === 'venue'
  const games = Math.max(1, data.matches)
  const diff = (data.scored - data.conceded) / games
  const lead = (text: string) => <span className="text-[15px] font-bold tabular-nums text-[var(--kv-text)]">{text}</span>
  // Wygładź: duża liczba — z lat rok ± 2, pod nią lata i liczba samego roku.
  const smooth = slot.smooth
  const leadData = smooth?.data ?? data
  const leadGames = Math.max(1, leadData.matches)
  const leadDiff = (leadData.scored - leadData.conceded) / leadGames
  // Liczba wykresu — duża, w pierwszej linii; pozostałe — w linii pod bramkami.
  const leadLine = show === 'diffPerMatch' ? (
    <span className="inline-flex items-center gap-1.5">
      {leadDiff !== 0 ? <Swatch color={leadDiff > 0 ? SCORED : CONCEDED} /> : null}+/− na mecz {lead(signedDecimal(leadDiff))}
    </span>
  ) : show === 'total' ? (
    <span>średnia goli w meczu {lead(formatDecimal((leadData.scored + leadData.conceded) / leadGames))}</span>
  ) : (
    // Znaki jak na wykresie: lata / dekady — słupek rywali nałożony (blady), wiersze — para słupków.
    <span className="flex flex-wrap items-center gap-x-3">
      <span className="inline-flex items-center gap-1.5"><Swatch color={SCORED} />Polska {lead(formatDecimal(leadData.scored / leadGames))}</span>
      <span className="inline-flex items-center gap-1.5">{categorical ? <Swatch color={CONCEDED} /> : <OverlaySwatch />}rywale {lead(formatDecimal(leadData.conceded / leadGames))}</span>
      <span>na mecz</span>
    </span>
  )
  const ownLead = show === 'diffPerMatch' ? signedDecimal(diff)
    : show === 'total' ? formatDecimal((data.scored + data.conceded) / games)
      : `${formatDecimal(data.scored / games)} – ${formatDecimal(data.conceded / games)}`
  const rest = [
    show !== 'perMatch' ? <span key="pm">na mecz {value(formatDecimal(data.scored / games))} – {value(formatDecimal(data.conceded / games))}</span> : null,
    show !== 'diffPerMatch' ? <span key="diff">+/− na mecz {value(signedDecimal(diff))}</span> : null,
    show !== 'total' ? <span key="total">średnia goli {value(formatDecimal((data.scored + data.conceded) / games))}</span> : null,
  ].filter(Boolean)
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-[15px] font-bold tabular-nums text-[var(--kv-text)]">{period}</span>
        <span className="text-[var(--kv-text-muted)]">{matchesText}</span>
      </div>
      <div className="mt-0.5 text-[var(--kv-text-muted)]">{leadLine}</div>
      {smooth ? (
        <div className="text-[12px] text-[var(--kv-text-muted)]">
          wygładzone: {smoothYears(smooth.from, smooth.to)} razem, {formatNumber(smooth.data.matches)} {pluralPl(smooth.data.matches, 'mecz', 'mecze', 'meczów')} · w samym roku {value(ownLead)}
        </div>
      ) : null}
      <div className="text-[var(--kv-text-muted)]">
        bramki {value(`${formatNumber(data.scored)}–${formatNumber(data.conceded)}`)} ({signed(data.scored - data.conceded)})
      </div>
      <div className="flex flex-wrap gap-x-1 text-[12px] text-[var(--kv-text-muted)]">
        {rest.map((item, index) => <span key={index}>{index > 0 ? '· ' : ''}{item}</span>)}
      </div>
      <TournamentDetails mark={mark} />
        {hint ? <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div> : null}
    </>
  )
}
