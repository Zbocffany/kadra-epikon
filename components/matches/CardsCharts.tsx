'use client'

// Wykresy zakładki Mecze → Kartki (forma „Wykres”, 2026-12-16, propozycja zaakceptowana przez użytkownika) — ładowane
// dopiero po wybraniu formy:
// - CardsBarsChart — trzy formy na jednej osi (lata, wiersze tabeli albo przedziały minut):
//   · `pairs` — dwa słupki obok siebie w każdej kolumnie (Wg rozgrywek, Dom / wyjazd: kartki Polski i rywala na mecz;
//     Wg minut: kartki Polski i rywala w przedziale);
//   · `overlay` — słupki nałożone (Wg lat: kartki Polski i rywala na mecz; 2026-12-20, jak Gole → Wg lat — decyzja
//     użytkownika, wcześniej dwie linie): zielony słupek Polski, na nim słupek rywala tej samej szerokości —
//     półprzezroczysta szarość z kreską w pełnym kolorze na poziomie rywala; lata bez meczów — puste miejsce, mecze bez
//     kartek obu stron — kreska na osi;
//   · `line` — jedna linia z kółkami i liczbami (Liczba kartek: punkty Polski na mecz według liczby kartek Polaków)
//     i przerywana średnia;
//   · `total` — słupki jednej liczby (Wg lat: kartki obu drużyn na mecz; Zmiennicy → Po wejściu: kartki zmienników na
//     90 minut w przedziałach po 5 minut od wejścia; Piłkarze → Wiek: gole na mecz według wieku zawodnika — oś lat
//     życia z `time`) i przerywana linia odniesienia (średnia listy; pierwszy skład);
//   · `lines` — dwie linie z kółkami (Skład → Wg lat / Wg dekad: doświadczenie 1. składu i zmienników na zawodnika;
//     makieta użytkownika 2026-12-22): druga seria przerywana, liczby — wyższa nad kółkiem, niższa pod nim;
//   · `dots` — kropki bez linii (Wiek → Wg lat / Wg dekad, 2026-12-22, jak Trenerzy → Wiek składu): kropka pierwszej
//     serii z pionową kreską od `low` do `high` (od najmłodszego do najstarszego składu), druga seria — sama kropka;
//     bez liczb przy kropkach (w dymku). Oś nie od zera (`scaleMin`) — przy kropce liczy się położenie, nie długość.
// - LineupCompareChart — Zmiennicy → Pierwszy skład / zmiennicy (szkic użytkownika 2026-12-16): poziome słupki kartek
//   na 90 minut, Polska i rywale jeden pod drugim, nazwa i liczba nad każdym słupkiem.
// - CardCountChart — Mecze wg liczby kartek (widok Wszystkie; wcześniej „Kartki w meczu” — mylił się z widokiem
//   o tej nazwie, dziś Liczba kartek): w ilu meczach Polska dostała 0, 1, 2… kartek (słupki w górę) i w ilu tyle dostał
//   rywal (słupki w dół); kliknięcie słupka — widok Liczba kartek z rozwiniętym wierszem. Także Skład → Wszystkie
//   (Mecze wg liczby zmian; `words`, `verb`, bez kliknięcia — `onSelect` pominięte).
// Kolory jak u Trenerów (Kartki): Polska — zieleń wykresów (`--kv-chart-mark`), rywal — szarość (`--kv-chart-draw`);
// Skład podaje własne (zieleń i czerwień jak w Golach — uwaga użytkownika 2026-12-22: szarość nałożona na zieleń przy
// prawie równych liczbach dawała wyblakły słupek): `series[].overlayOpacity`, `CardCountChart.colors`.
// wyjściowi — szarość, zmiennicy — zieleń. Kolor z drugim znakiem: położenie (lewy / prawy słupek, w górę / w dół)
// albo kreska na słupku nałożonym (bez osobnego znaku dla daltonistów — decyzja użytkownika 2026-12-20), i z legendą. Najechanie (telefon: dotknięcie) — liczby; kliknięcie (telefon: drugie
// dotknięcie) — tabela (`onSelect`). Klawiatura: strzałki, Enter, Escape.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { formatNumber, pluralPl } from '@/lib/public/format'
import { markBandOf, TournamentDetails, TournamentLegend, TournamentTick, type TournamentMarks } from '@/components/matches/TournamentMarks'

export const CARDS_POLAND_COLOR = 'var(--kv-chart-mark)'
export const CARDS_RIVAL_COLOR = 'var(--kv-chart-draw)'

export type CardsChartMode = 'pairs' | 'overlay' | 'line' | 'total' | 'lines' | 'dots'
// Kolumna osi: `a` / `b` — wartości dwóch serii (forma `total` — tylko `a`); null — brak danych (rok bez meczów,
// przedział bez minut gry). `lines` — linijki dymka pod nazwą kolumny.
// `note` / `noteShort` — druga linijka pod osią (np. liczba meczów punktu: „164 mecze” / „164”), żeby było widać,
// na ilu meczach stoi wartość. `selectable: false` — kolumna bez tabeli do otwarcia (np. „11 na 11” przy Czerwonych):
// dymek bez „Kliknij…”, kliknięcie nic nie robi. `low` / `high` — zakres pierwszej serii (forma `dots`: kreska).
export type CardsChartSlot = {
  id: string
  label: string
  // Nagłówek dymku, gdy inny niż podpis osi (Piłkarze → Wiek: na osi „27”, w dymku „27 lat”).
  heading?: string
  short?: string
  note?: string
  noteShort?: string
  a: number | null
  b: number | null
  low?: number | null
  high?: number | null
  lines: string[]
  selectable?: boolean
}
// overlayOpacity — krycie słupka nałożonego (druga seria `overlay`); domyślnie krycie szarości.
export type CardsChartSeries = { label: string; color: string; overlayOpacity?: string }

const PAD_LEFT = 40
const PAD_RIGHT = 10
const PAD_RIGHT_AVERAGE = 64
// Słupek rywala nałożony na słupek Polski: krycie szarości zależy od motywu (globals.css; ciemny 0,45, jasny 0,4 —
// większe niż czerwieni w GoalsChart, bo szarość tylko przygasza zieleń i przy 0,3 część wspólna wyglądała jak sam
// słupek Polski); poziom pokazuje kreska w pełnym kolorze.
const OVERLAY_OPACITY = 'var(--kv-chart-overlay-gray-opacity, 0.45)'
const CAP = 2
const TOP_BAND = 22
const AXIS_BAND = 24
const NOTE_BAND = 14
const MAX_BAR = 36
const MAX_PAIR_BAR = 44
const PAIR_GAP = 2

function useWidth() {
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1024 : Math.min(window.innerWidth, 1200)))
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setWidth(box.clientWidth))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return { boxRef, width }
}

function formatDecimal(value: number, digits: number): string {
  return value.toFixed(digits).replace('.', ',')
}

// Skok podziałki: 1 / 2 / 2,5 / 5 × 10^n, najwyżej `maxTicks` odstępów (liczby całkowite — co najmniej 1).
function niceStep(range: number, maxTicks: number, integer: boolean): number {
  const raw = Math.max(range, integer ? 1 : 0.05) / maxTicks
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 2.5, 5, 10].find((factor) => factor * power >= raw - 1e-12) ?? 10) * power
  return integer ? Math.max(1, Math.ceil(step)) : step
}

// Miejsca po przecinku podpisu podziałki: 5 — żadne, 2,5 i 0,5 — jedno, 0,25 — dwa (2026-12-22: krok 2,5 dawał
// podpisy „3, 5, 8, 13” — zaokrąglone do całych).
function stepDigits(step: number): number {
  if (Math.abs(step - Math.round(step)) < 1e-9) return 0
  return Math.abs(step * 10 - Math.round(step * 10)) < 1e-9 ? 1 : 2
}

function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

function roundedBottom(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y}V${y + h - rr}Q${x},${y + h} ${x + rr},${y + h}H${x + w - rr}Q${x + w},${y + h} ${x + w},${y + h - rr}V${y}Z`
}

// Kreska na górze słupka nałożonego — po zaokrągleniu rogów, wcięta o pół grubości, żeby nie wychodziła poza słupek.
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

function Swatch({ series }: { series: CardsChartSeries }) {
  return <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: series.color }} />
}

function OverlaySwatch({ color, opacity = OVERLAY_OPACITY }: { color: string; opacity?: string }) {
  return (
    <svg aria-hidden width="10" height="10" viewBox="0 0 10 10" className="shrink-0">
      <path d={roundedTop(0, 0, 10, 10, 3)} style={{ fill: color, fillOpacity: opacity }} />
      <path d={capPath(0, 0, 10, 10, 3)} fill="none" stroke={color} strokeWidth={CAP} />
    </svg>
  )
}

// Odcinek linii z kółkiem (forma `lines`; druga seria — przerywana).
const SECOND_LINE_DASH = '6 4'
function LineSwatch({ color, dashed }: { color: string; dashed: boolean }) {
  return (
    <svg aria-hidden width="18" height="10" viewBox="0 0 18 10" className="shrink-0">
      <line x1={0} x2={18} y1={5} y2={5} stroke={color} strokeWidth={2} strokeDasharray={dashed ? '4 3' : undefined} />
      <circle cx={9} cy={5} r={3} fill={color} />
    </svg>
  )
}

// Kropka (forma `dots`; pierwsza seria — z kreską zakresu).
const RANGE_OPACITY = 0.5
function DotSwatch({ color, range }: { color: string; range: boolean }) {
  return (
    <svg aria-hidden width="10" height="14" viewBox="0 0 10 14" className="shrink-0">
      {range ? <line x1={5} x2={5} y1={0} y2={14} stroke={color} strokeWidth={2} strokeOpacity={RANGE_OPACITY} /> : null}
      <circle cx={5} cy={7} r={3.5} fill={color} />
    </svg>
  )
}

// `overlay` — druga seria to słupek nałożony (próbka: półprzezroczysty z kreską); `lines` — odcinki linii; `dots` — kropki.
function Legend({ series, overlay = false, lines = false, dots = false }: { series: readonly CardsChartSeries[]; overlay?: boolean; lines?: boolean; dots?: boolean }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-[var(--kv-text-muted)]">
      {series.map((item, index) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          {dots ? <DotSwatch color={item.color} range={index === 0} /> : lines ? <LineSwatch color={item.color} dashed={index === 1} /> : overlay && index === 1 ? <OverlaySwatch color={item.color} opacity={item.overlayOpacity} /> : <Swatch series={item} />}
          {item.label}
        </span>
      ))}
    </span>
  )
}

const FRAME_CLASS = 'kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-1 pt-2 sm:px-3'

export function CardsBarsChart({
  title,
  mode,
  slots,
  series,
  decimals,
  average = null,
  averageLabel = 'średnio',
  time = false,
  marks = null,
  scaleMax = null,
  scaleMin = null,
  axis = null,
  touchWord,
  selectWhat,
  onSelect,
  ariaLabel,
}: {
  title: string
  mode: CardsChartMode
  slots: readonly CardsChartSlot[]
  // Dwie serie (`total`, `line` — pierwsza).
  series: readonly CardsChartSeries[]
  // Miejsca po przecinku liczb (0 — liczby kartek).
  decimals: number
  // Formy `total` i `line`: średnia całej listy albo inna liczba odniesienia (przerywana linia) i jej podpis.
  average?: number | null
  averageLabel?: string
  // Oś lat (rok meczu; Piłkarze → Wiek — wiek zawodnika, id = liczba lat) — podpisy co kilka lat.
  time?: boolean
  // Oś czasu: lata turniejów (MŚ, ME, IO) — znacznik pod osią, linijka w dymku (TournamentMarks).
  marks?: TournamentMarks | null
  // Najwyższa wartość, którą oś ma objąć, choć nie ma jej na wykresie (Mecze → Skład → Wg lat / dekad / rozgrywek:
  // wartości z Wygładź i bez, Rotacja — też drugiego trybu; pola zmieniają słupki, nie skalę — uwagi użytkownika 2026-12-22).
  scaleMax?: number | null
  // Formy `dots`, `line`, `lines`: najniższa wartość, którą oś ma objąć — oś zaczyna się pod nią, nie od zera (Wiek: oś
  // od ok. 20 lat; przy kropkach i liniach liczy się położenie). null — oś od zera.
  scaleMin?: number | null
  // Stała oś od zera (`max`, co `step`) — wspólna z drugą formą tego samego wykresu (Słupki / Linia, 2026-12-23: przy
  // zmianie formy oś nie skacze). null — oś z liczb.
  axis?: { max: number; step: number } | null
  // Telefon: „Dotknij {roku}”.
  touchWord: string
  // Dymek: „Kliknij, aby zobaczyć {mecze z tego roku}”; null — kliknięcie wraca do tabeli bez rozwinięcia.
  selectWhat: string | null
  onSelect: (id: string) => void
  ariaLabel: string
}) {
  const { boxRef, width } = useWidth()
  const [active, setActive] = useState<number | null>(null)
  const [touch, setTouch] = useState(false)

  const overlay = mode === 'overlay'
  const total = mode === 'total'
  const single = mode === 'line'
  const twoLines = mode === 'lines'
  const dots = mode === 'dots'
  const narrow = width < 640
  const plotH = narrow ? 210 : 270
  const plotW = Math.max(width - PAD_LEFT - ((total || single) && average !== null ? PAD_RIGHT_AVERAGE : PAD_RIGHT), 40)
  const n = Math.max(slots.length, 1)
  const slotW = plotW / n
  const plotTop = TOP_BAND
  const plotBottom = plotTop + plotH
  const notes = slots.some((slot) => slot.note)
  const markBand = time ? markBandOf(marks) : 0
  const height = plotBottom + AXIS_BAND + (notes ? NOTE_BAND : 0) + markBand
  const xCenter = (index: number) => PAD_LEFT + (index + 0.5) * slotW
  const markOf = (slot: CardsChartSlot) => (markBand ? marks?.get(Number(slot.id)) : undefined)

  const values = slots
    .flatMap((slot) => (total || single ? [slot.a] : dots ? [slot.a, slot.b, slot.low ?? null, slot.high ?? null] : [slot.a, slot.b]))
    .filter((value): value is number => value !== null)
  const filled = slots.some((slot) => slot.a !== null || slot.b !== null)
  const valueLabels = !dots && slotW >= (decimals > 0 ? 34 : 22)
  const pairBarW = Math.max(4, Math.min(MAX_PAIR_BAR, ((narrow ? 0.86 : 0.6) * slotW - PAIR_GAP) / 2))
  const pairLabels = valueLabels && pairBarW + PAIR_GAP >= (decimals > 0 ? 30 : 18)
  const barW = Math.min(MAX_BAR, Math.max(1, slotW - Math.min(2, slotW * 0.25) - (slotW > 24 ? slotW * 0.3 : 0)))
  const top = Math.max(decimals > 0 ? 0.1 : 1, ...values, scaleMax ?? 0)
  // Oś nie od zera — tylko kropki i linie (słupki zawsze od zera).
  const floorAxis = scaleMin !== null && (dots || single || twoLines)
  const low = floorAxis ? Math.min(scaleMin ?? 0, ...values) : 0
  // Miejsce na liczby nad najwyższą wartością — 12% wysokości osi (od zera: jak dawniej, × 1,12; oś od `low` — z zakresu,
  // inaczej Wiek → Polska a rywale z kilku lat sięgał do 30 lat przy składach 25–28).
  const max = valueLabels ? top + (top - low) * 0.12 : top
  const fixedAxis = axis !== null && !floorAxis
  const tickStep = fixedAxis ? axis.step : niceStep(max - low, narrow ? 4 : 5, decimals === 0)
  const yLow = floorAxis ? Math.floor(low / tickStep + 1e-9) * tickStep : 0
  const yHigh = fixedAxis ? axis.max : Math.max(yLow + tickStep, Math.ceil(max / tickStep - 1e-9) * tickStep)
  const ticks: number[] = []
  for (let value = yLow; value <= yHigh + 1e-9; value += tickStep) ticks.push(Math.round(value * 1000) / 1000)
  const y = (value: number) => plotBottom - ((value - yLow) / (yHigh - yLow)) * plotH
  const text = (value: number) => (decimals > 0 ? formatDecimal(value, decimals) : formatNumber(value))

  const labelEvery = time ? [1, 2, 5, 10, 20, 50].find((every) => slotW * every >= 34) ?? 50 : 1
  const axisLabel = (slot: CardsChartSlot) => (!time && slot.label.length * 6.2 > slotW - 6 ? slot.short ?? slot.label : slot.label)
  const axisNote = (slot: CardsChartSlot) => (slot.note && slot.note.length * 5.6 > slotW - 6 ? slot.noteShort ?? slot.note : slot.note ?? '')

  const linePath = (key: 'a' | 'b') => slots.reduce((path, slot, index) => {
    const value = slot[key]
    if (value === null) return path
    const previous = index > 0 ? slots[index - 1][key] : null
    return `${path}${previous === null ? 'M' : 'L'}${xCenter(index).toFixed(1)},${y(value).toFixed(1)}`
  }, '')
  const markR = slotW >= 12 ? 4.5 : 3.5

  function indexAt(clientX: number, target: SVGSVGElement): number | null {
    const rect = target.getBoundingClientRect()
    const x = clientX - rect.left - PAD_LEFT
    if (x < 0 || x > plotW || slots.length === 0) return null
    return Math.min(slots.length - 1, Math.max(0, Math.floor(x / slotW)))
  }
  const canSelect = (slot: CardsChartSlot) => (slot.a !== null || slot.b !== null) && slot.selectable !== false
  const hasData = (index: number) => canSelect(slots[index])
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
    if (hasData(index)) onSelect(slots[index].id)
  }
  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (slots.length === 0) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      setActive((current) => Math.min(slots.length - 1, Math.max(0, (current ?? (delta > 0 ? -1 : slots.length)) + delta)))
    } else if (event.key === 'Enter' && active !== null && hasData(active)) {
      onSelect(slots[active].id)
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }

  const valueText = (x: number, yPos: number, value: string) => (
    <text x={x} y={yPos} textAnchor="middle" stroke="var(--kv-row-bg)" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke" className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums">{value}</text>
  )
  const bar = (x: number, w: number, value: number, fill: string) => {
    if (value <= 0) return null
    const top = y(value)
    const h = Math.max(1, plotBottom - top)
    return w >= 8 ? <path d={roundedTop(x, top, w, h, 4)} fill={fill} /> : <rect x={x} y={top} width={w} height={h} fill={fill} />
  }
  // Słupek Polski, na nim półprzezroczysty słupek rywala tej samej szerokości z kreską na jego poziomie; bez kartek
  // obu stron — kreska na osi (odróżnia od roku bez meczów).
  const overlayBars = (slot: CardsChartSlot, index: number) => {
    if (slot.a === null || slot.b === null) return null
    const x = xCenter(index) - barW / 2
    if (slot.a <= 0 && slot.b <= 0) {
      return <rect key={slot.id} x={x} y={plotBottom - 2} width={barW} height={2} fill="var(--kv-text-subtle)" />
    }
    const r = barW >= 8 ? 4 : 0
    const shape = (value: number, style: { fill: string; fillOpacity?: string }) => {
      const top = y(value)
      const h = Math.max(1, plotBottom - top)
      return r ? <path d={roundedTop(x, top, barW, h, r)} style={style} /> : <rect x={x} y={top} width={barW} height={h} style={style} />
    }
    const rivalTop = y(slot.b)
    return (
      <g key={slot.id}>
        {slot.a > 0 ? shape(slot.a, { fill: series[0].color }) : null}
        {slot.b > 0 ? (
          <>
            {shape(slot.b, { fill: series[1].color, fillOpacity: series[1].overlayOpacity ?? OVERLAY_OPACITY })}
            <path d={capPath(x, rivalTop, barW, Math.max(1, plotBottom - rivalTop), r)} fill="none" stroke={series[1].color} strokeWidth={CAP} />
          </>
        ) : null}
      </g>
    )
  }

  const averageLine = average !== null ? (
    <g>
      <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={y(average)} y2={y(average)} stroke="var(--kv-text-muted)" strokeWidth={1.25} strokeDasharray="5 4" />
      <text x={PAD_LEFT + plotW + 6} y={y(average) - 2} className="fill-[var(--kv-text-muted)] text-[11px] font-semibold">{averageLabel}</text>
      <text x={PAD_LEFT + plotW + 6} y={y(average) + 11} className="fill-[var(--kv-text-muted)] text-[11px] font-bold tabular-nums">{text(average)}</text>
    </g>
  ) : null

  const activeSlot = active !== null ? slots[active] ?? null : null
  const tooltipWidth = 280
  const tooltipLeft = active !== null
    ? (xCenter(active) + slotW / 2 + 10 + tooltipWidth <= width ? xCenter(active) + slotW / 2 + 10 : Math.max(0, xCenter(active) - slotW / 2 - 10 - tooltipWidth))
    : 0
  const hint = (slot: CardsChartSlot | null) => (slot && canSelect(slot)
    ? selectWhat ? `${touch || narrow ? 'Dotknij ponownie' : 'Kliknij'}, aby zobaczyć ${selectWhat}` : `${touch || narrow ? 'Dotknij ponownie' : 'Kliknij'}, aby wrócić do tabeli`
    : null)

  return (
    <div className={FRAME_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {total || single ? null : <Legend series={series} overlay={overlay} lines={twoLines} dots={dots} />}
          <TournamentLegend marks={markBand ? marks : null} />
        </span>
      </div>
      <div ref={boxRef} className="relative" style={{ height }}>
        {slots.length > 0 && filled ? (
          <svg
            width={width}
            height={height}
            className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
            role="group"
            tabIndex={0}
            aria-label={`${ariaLabel}. Strzałki — kolejne kolumny, Enter — tabela.`}
            onPointerDown={(event) => setTouch(event.pointerType !== 'mouse')}
            onPointerMove={onPointerMove}
            onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
            style={{ cursor: activeSlot && canSelect(activeSlot) && !touch ? 'pointer' : undefined }}
          >
            {active !== null ? <rect x={PAD_LEFT + active * slotW} y={0} width={slotW} height={plotBottom} fill="var(--kv-chart-grid)" /> : null}
            {ticks.map((value) => (
              <g key={value}>
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(y(value)) + 0.5} y2={Math.round(y(value)) + 0.5} stroke="var(--kv-chart-grid)" />
                <text x={PAD_LEFT - 6} y={y(value) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">
                  {decimals > 0 ? formatDecimal(value, stepDigits(tickStep)) : formatNumber(value)}
                </text>
              </g>
            ))}

            {overlay ? (
              slots.map(overlayBars)
            ) : dots ? (
              slots.map((slot, index) => {
                const r = active === index ? markR + 1.5 : markR
                const x = xCenter(index)
                return (
                  <g key={slot.id}>
                    {slot.low != null && slot.high != null && slot.high > slot.low ? (
                      <line x1={x} x2={x} y1={y(slot.high)} y2={y(slot.low)} stroke={series[0].color} strokeWidth={2} strokeOpacity={RANGE_OPACITY} strokeLinecap="round" />
                    ) : null}
                    {slot.b !== null && series[1] ? <circle cx={x} cy={y(slot.b)} r={r} fill={series[1].color} stroke="var(--kv-row-bg)" strokeWidth={1.5} /> : null}
                    {slot.a !== null ? <circle cx={x} cy={y(slot.a)} r={r} fill={series[0].color} stroke="var(--kv-row-bg)" strokeWidth={1.5} /> : null}
                  </g>
                )
              })
            ) : twoLines ? (
              <>
                <path d={linePath('a')} fill="none" stroke={series[0].color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                <path d={linePath('b')} fill="none" stroke={series[1].color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={SECOND_LINE_DASH} />
                {slots.map((slot, index) => {
                  const r = active === index ? markR + 1.5 : markR
                  const a = slot.a
                  const b = slot.b
                  // Liczby: wyższa wartość nad swoim kółkiem, niższa pod nim (linie się nie zasłaniają). Niższa przy osi
                  // (Kluby → Kartki: 0,00) — nad kółkiem, a wyższa nad nią, żeby nie weszła na podpisy osi.
                  const aAbove = a !== null && (b === null || a >= b)
                  const high = aAbove ? a : b
                  const low = aAbove ? b : a
                  const lowUp = low !== null && y(low) + 19 > plotBottom - 2
                  const lowY = low === null ? 0 : lowUp ? y(low) - 10 : y(low) + 19
                  const highY = high === null ? 0 : lowUp ? Math.min(y(high) - 10, lowY - 14) : y(high) - 10
                  return (
                    <g key={slot.id}>
                      {b !== null ? <circle cx={xCenter(index)} cy={y(b)} r={r} fill={series[1].color} stroke="var(--kv-row-bg)" strokeWidth={2} /> : null}
                      {a !== null ? <circle cx={xCenter(index)} cy={y(a)} r={r} fill={series[0].color} stroke="var(--kv-row-bg)" strokeWidth={2} /> : null}
                      {valueLabels && a !== null ? valueText(xCenter(index), aAbove ? highY : lowY, text(a)) : null}
                      {valueLabels && b !== null ? valueText(xCenter(index), aAbove ? lowY : highY, text(b)) : null}
                    </g>
                  )
                })}
              </>
            ) : single ? (
              <>
                {averageLine}
                <path d={linePath('a')} fill="none" stroke={series[0].color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {slots.map((slot, index) => (slot.a === null ? null : (
                  <g key={slot.id}>
                    <circle cx={xCenter(index)} cy={y(slot.a)} r={active === index ? markR + 1.5 : markR} fill={series[0].color} stroke="var(--kv-row-bg)" strokeWidth={2} />
                    {valueLabels ? valueText(xCenter(index), y(slot.a) - 10, text(slot.a)) : null}
                  </g>
                )))}
              </>
            ) : total ? (
              <>
                {slots.map((slot, index) => (slot.a === null ? null : <g key={slot.id}>{bar(xCenter(index) - barW / 2, barW, slot.a, series[0].color)}</g>))}
                {averageLine}
                {valueLabels ? slots.map((slot, index) => (slot.a === null ? null : <g key={`v${slot.id}`}>{valueText(xCenter(index), (slot.a > 0 ? y(slot.a) : plotBottom) - 6, text(slot.a))}</g>)) : null}
              </>
            ) : (
              slots.map((slot, index) => {
                const xa = xCenter(index) - PAIR_GAP / 2 - pairBarW
                const xb = xCenter(index) + PAIR_GAP / 2
                return (
                  <g key={slot.id}>
                    {slot.a !== null ? bar(xa, pairBarW, slot.a, series[0].color) : null}
                    {slot.b !== null ? bar(xb, pairBarW, slot.b, series[1].color) : null}
                    {pairLabels && slot.a !== null ? valueText(xa + pairBarW / 2, (slot.a > 0 ? y(slot.a) : plotBottom) - 6, text(slot.a)) : null}
                    {pairLabels && slot.b !== null ? valueText(xb + pairBarW / 2, (slot.b > 0 ? y(slot.b) : plotBottom) - 6, text(slot.b)) : null}
                  </g>
                )
              })
            )}

            <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(plotBottom) + 0.5} y2={Math.round(plotBottom) + 0.5} stroke="var(--kv-chart-grid)" />
            {markBand ? slots.map((slot, index) => (markOf(slot) ? <TournamentTick key={`t${slot.id}`} x={xCenter(index)} axisY={plotBottom} /> : null)) : null}
            {slots.map((slot, index) => (time && Number(slot.id) % labelEvery !== 0 && labelEvery !== 1 ? null : (
              <text key={`x${slot.id}`} x={xCenter(index)} y={plotBottom + 16 + markBand} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">
                {axisLabel(slot)}
              </text>
            )))}
            {notes ? slots.map((slot, index) => (
              <text key={`n${slot.id}`} x={xCenter(index)} y={plotBottom + 30 + markBand} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[10px] tabular-nums opacity-80">
                {axisNote(slot)}
              </text>
            )) : null}
          </svg>
        ) : (
          <div className="flex h-full items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak kartek w zakresie filtrów</div>
        )}
        {activeSlot && !narrow ? (
          <div className="kv-panel pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg" style={{ left: tooltipLeft, width: tooltipWidth }} role="status">
            <SlotDetails slot={activeSlot} hint={hint(activeSlot)} mark={markOf(activeSlot)} />
          </div>
        ) : null}
      </div>
      {narrow ? (
        <div className="min-h-[7.5rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activeSlot ? (
            <SlotDetails slot={activeSlot} hint={hint(activeSlot)} mark={markOf(activeSlot)} />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">Dotknij {touchWord} na wykresie — tu pojawią się liczby; drugie dotknięcie otwiera tabelę.</div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function SlotDetails({ slot, hint, mark }: { slot: CardsChartSlot; hint: string | null; mark?: Parameters<typeof TournamentDetails>[0]['mark'] }) {
  return (
    <>
      <div className="text-[15px] font-bold tabular-nums text-[var(--kv-text)]">{slot.heading ?? slot.label}</div>
      {slot.lines.map((line, index) => (
        <div key={index} className={index === 0 ? 'mt-0.5 text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}>{line}</div>
      ))}
      <TournamentDetails mark={mark} />
      {hint ? <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div> : null}
    </>
  )
}

// ---------------------------------------------------------------------------
// Zmiennicy → Pierwszy skład / zmiennicy — poziome słupki
// ---------------------------------------------------------------------------

export type LineupCompareRow = { id: string; label: string; value: number | null; lines: string[] }
export type LineupCompareGroup = { id: string; label: string; rows: LineupCompareRow[] }

// Grupy (Polska, rywale) jedna pod drugą, w każdej wiersze (pierwszy skład, zmiennicy) — kolor według miejsca wiersza
// w grupie (`series`), nazwa i liczba nad słupkiem; wspólna skala. Najechanie / fokus (telefon: dotknięcie) — liczby
// pod wykresem; kliknięcie (telefon: drugie dotknięcie), Enter — tabela z rozwiniętym wierszem (`onSelect` — id wiersza).
export function LineupCompareChart({
  title,
  groups,
  series,
  selectWhat,
  onSelect,
  ariaLabel,
}: {
  title: string
  groups: readonly LineupCompareGroup[]
  series: readonly CardsChartSeries[]
  // Dymek: „Kliknij, aby zobaczyć {…}” według id wiersza.
  selectWhat: Record<string, string>
  onSelect: (id: string) => void
  ariaLabel: string
}) {
  const [active, setActive] = useState<string | null>(null)
  const [touch, setTouch] = useState(false)
  const max = Math.max(0.01, ...groups.flatMap((group) => group.rows.map((row) => row.value ?? 0)))
  const keyOf = (group: LineupCompareGroup, row: LineupCompareRow) => `${group.id}-${row.id}`
  const activeItem = groups.flatMap((group) => group.rows.map((row) => ({ group, row }))).find(({ group, row }) => keyOf(group, row) === active) ?? null
  return (
    <div className={FRAME_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
        <Legend series={series} />
      </div>
      <div
        role="group"
        aria-label={`${ariaLabel}. Tab — kolejne słupki, Enter — tabela.`}
        className="grid gap-3 px-1 pb-1 pt-2"
        onMouseLeave={() => setActive(null)}
        onKeyDown={(event) => { if (event.key === 'Escape') setActive(null) }}
      >
        {groups.map((group) => (
          <div key={group.id}>
            <div className="px-2 pb-0.5 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-muted)]">{group.label}</div>
            {group.rows.map((row, index) => {
              const key = keyOf(group, row)
              const color = series[index]?.color ?? CARDS_POLAND_COLOR
              const width = row.value === null ? 0 : Math.max(0.5, (row.value / max) * 100)
              return (
                <button
                  key={key}
                  type="button"
                  className={`block w-full touch-manipulation rounded-lg px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)] ${active === key ? 'bg-[var(--kv-chart-grid)]' : ''}`}
                  aria-label={`${group.label} — ${row.label}: ${row.lines.join(', ')}`}
                  onPointerDown={(event) => setTouch(event.pointerType !== 'mouse')}
                  onPointerEnter={(event) => { if (event.pointerType === 'mouse') setActive(key) }}
                  onFocus={() => setActive(key)}
                  onClick={() => {
                    if (touch && active !== key) {
                      setActive(key)
                      return
                    }
                    if (row.value !== null) onSelect(row.id)
                  }}
                >
                  <span className="flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="font-semibold text-[var(--kv-text)]">{row.label}</span>
                    <span className="font-bold tabular-nums text-[var(--kv-text)]">{row.value === null ? '–' : formatDecimal(row.value, 2)}</span>
                  </span>
                  <span className="mt-1 block h-3.5 w-full rounded-[4px] bg-[var(--kv-chart-grid)]">
                    <span className="block h-full rounded-[4px]" style={{ width: `${width}%`, background: color }} />
                  </span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <div className="min-h-[4.25rem] border-t border-[var(--kv-chart-grid)] px-3 pb-1 pt-2 text-[13px]" role="status">
        {activeItem ? (
          <>
            <div className="font-bold text-[var(--kv-text)]">{`${activeItem.group.label} — ${activeItem.row.label.toLowerCase()}`}</div>
            {activeItem.row.lines.map((line, index) => (
              <div key={index} className={index === 0 ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}>{line}</div>
            ))}
            {selectWhat[activeItem.row.id] ? (
              <div className="mt-0.5 text-[12px] text-[var(--kv-text-subtle)]">{`${touch ? 'Dotknij ponownie' : 'Kliknij'}, aby zobaczyć ${selectWhat[activeItem.row.id]}`}</div>
            ) : null}
          </>
        ) : (
          <div className="pt-1 text-[var(--kv-text-subtle)]">Najedź na słupek (na telefonie — dotknij), aby zobaczyć liczby; kliknięcie otwiera tabelę z meczami.</div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Mecze wg liczby kartek — słupki w górę (Polska) i w dół (rywal)
// ---------------------------------------------------------------------------

export type CardCountBucket = { key: string; label: string; poland: number; rival: number }
const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const CARD_WORDS = ['kartka', 'kartki', 'kartek'] as const

export function CardCountChart({
  buckets,
  matches,
  onSelect,
  title = 'Mecze według liczby kartek — Polska i rywal',
  words = CARD_WORDS,
  verb = 'dostali',
  colors = { poland: CARDS_POLAND_COLOR, rival: CARDS_RIVAL_COLOR },
}: {
  buckets: readonly CardCountBucket[]
  matches: number
  // Bez `onSelect` — słupki bez kliknięcia (sam dymek).
  onSelect?: (side: 'poland' | 'rival', key: string) => void
  title?: string
  // Odmiana jednostki („kartka, kartki, kartek”) i czasownik („w ilu meczach Polska i rywal dostali…”).
  words?: readonly [string, string, string]
  verb?: string
  colors?: { poland: string; rival: string }
}) {
  const { boxRef, width } = useWidth()
  const [active, setActive] = useState<{ index: number; side: 'poland' | 'rival' } | null>(null)
  const [touch, setTouch] = useState(false)
  const narrow = width < 640
  const half = narrow ? 105 : 135
  const plotW = Math.max(width - PAD_LEFT - PAD_RIGHT, 40)
  const n = Math.max(buckets.length, 1)
  const slotW = plotW / n
  const zero = TOP_BAND + half
  const height = zero + half + AXIS_BAND
  const xCenter = (index: number) => PAD_LEFT + (index + 0.5) * slotW
  const barW = Math.min(56, Math.max(4, slotW * 0.6))
  const max = Math.max(1, ...buckets.flatMap((bucket) => [bucket.poland, bucket.rival])) * 1.12
  const step = niceStep(max, narrow ? 2 : 3, true)
  const top = Math.ceil(max / step) * step
  const scale = (value: number) => (value / top) * (half - 2)
  const ticks: number[] = []
  for (let value = step; value <= top + 1e-9; value += step) ticks.push(value)

  function targetAt(event: MouseEvent<SVGSVGElement> | PointerEvent<SVGSVGElement>): { index: number; side: 'poland' | 'rival' } | null {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left - PAD_LEFT
    if (x < 0 || x > plotW || buckets.length === 0) return null
    const index = Math.min(buckets.length - 1, Math.max(0, Math.floor(x / slotW)))
    return { index, side: event.clientY - rect.top <= zero ? 'poland' : 'rival' }
  }
  function onClick(event: MouseEvent<SVGSVGElement>) {
    const target = targetAt(event)
    if (!target) return
    if (touch && (active?.index !== target.index || active.side !== target.side)) {
      setActive(target)
      return
    }
    const bucket = buckets[target.index]
    if ((target.side === 'poland' ? bucket.poland : bucket.rival) > 0) onSelect?.(target.side, bucket.key)
  }
  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (buckets.length === 0) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      setActive((current) => ({ side: current?.side ?? 'poland', index: Math.min(buckets.length - 1, Math.max(0, (current?.index ?? (delta > 0 ? -1 : buckets.length)) + delta)) }))
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((current) => ({ index: current?.index ?? 0, side: event.key === 'ArrowUp' ? 'poland' : 'rival' }))
    } else if (event.key === 'Enter' && active) {
      const bucket = buckets[active.index]
      if ((active.side === 'poland' ? bucket.poland : bucket.rival) > 0) onSelect?.(active.side, bucket.key)
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }
  const activeBucket = active ? buckets[active.index] ?? null : null
  const details = activeBucket ? (
    <>
      <div className="text-[15px] font-bold tabular-nums text-[var(--kv-text)]">
        {activeBucket.label} {pluralPl(Number(activeBucket.key), ...words)} w meczu
      </div>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[var(--kv-text-muted)]">
        <span className="inline-flex items-center gap-1.5"><Swatch series={{ label: 'Polska', color: colors.poland }} />Polska: <b className="tabular-nums text-[var(--kv-text)]">{formatNumber(activeBucket.poland)}</b> {pluralPl(activeBucket.poland, ...MATCH_WORDS)}</span>
        <span className="inline-flex items-center gap-1.5"><Swatch series={{ label: 'rywal', color: colors.rival }} />rywal: <b className="tabular-nums text-[var(--kv-text)]">{formatNumber(activeBucket.rival)}</b></span>
      </div>
      <div className="text-[12px] text-[var(--kv-text-muted)]">
        {matches ? `${Math.round((100 * activeBucket.poland) / matches)}% i ${Math.round((100 * activeBucket.rival) / matches)}% z ${formatNumber(matches)} ${pluralPl(matches, ...MATCH_WORDS)}` : null}
      </div>
      {onSelect ? (
        <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">
          {`${touch || narrow ? 'Dotknij ponownie' : 'Kliknij'} ${active?.side === 'rival' ? 'szarego słupka' : 'zielonego słupka'}, aby zobaczyć te mecze (widok Liczba kartek)`}
        </div>
      ) : null}
    </>
  ) : null
  const tooltipWidth = 290
  const tooltipLeft = active
    ? (xCenter(active.index) + slotW / 2 + 10 + tooltipWidth <= width ? xCenter(active.index) + slotW / 2 + 10 : Math.max(0, xCenter(active.index) - slotW / 2 - 10 - tooltipWidth))
    : 0

  return (
    <div className={FRAME_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
        <Legend series={[{ label: 'Polska (w górę)', color: colors.poland }, { label: 'rywal (w dół)', color: colors.rival }]} />
      </div>
      <div ref={boxRef} className="relative" style={{ height }}>
        {buckets.length > 0 ? (
          <svg
            width={width}
            height={height}
            className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
            role="group"
            tabIndex={0}
            aria-label={`${title}: w ilu meczach Polska i rywal ${verb} 0, 1, 2 i więcej ${words[2]} (${formatNumber(matches)} ${pluralPl(matches, ...MATCH_WORDS)}). Strzałki w lewo i w prawo — liczba ${words[2]}, w górę i w dół — Polska albo rywal${onSelect ? ', Enter — mecze w tabeli' : ''}.`}
            onPointerDown={(event) => setTouch(event.pointerType !== 'mouse')}
            onPointerMove={(event) => {
              if (event.pointerType !== 'mouse') return
              if (touch) setTouch(false)
              setActive(targetAt(event))
            }}
            onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
            style={{ cursor: active && !touch && onSelect ? 'pointer' : undefined }}
          >
            {active ? (
              <rect x={PAD_LEFT + active.index * slotW} y={active.side === 'poland' ? TOP_BAND : zero} width={slotW} height={half} fill="var(--kv-chart-grid)" />
            ) : null}
            {ticks.map((value) => (
              <g key={value}>
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(zero - scale(value)) + 0.5} y2={Math.round(zero - scale(value)) + 0.5} stroke="var(--kv-chart-grid)" />
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(zero + scale(value)) + 0.5} y2={Math.round(zero + scale(value)) + 0.5} stroke="var(--kv-chart-grid)" />
                <text x={PAD_LEFT - 6} y={zero - scale(value) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{formatNumber(value)}</text>
                <text x={PAD_LEFT - 6} y={zero + scale(value) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{formatNumber(value)}</text>
              </g>
            ))}
            {buckets.map((bucket, index) => {
              const x = xCenter(index) - barW / 2
              const up = scale(bucket.poland)
              const down = scale(bucket.rival)
              return (
                <g key={bucket.key}>
                  {bucket.poland > 0 ? <path d={roundedTop(x, zero - 1 - up, barW, Math.max(1, up), 4)} fill={colors.poland} /> : null}
                  {bucket.rival > 0 ? <path d={roundedBottom(x, zero + 1, barW, Math.max(1, down), 4)} fill={colors.rival} /> : null}
                  {slotW >= 22 ? (
                    <>
                      <text x={xCenter(index)} y={zero - 1 - up - 5} textAnchor="middle" className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums">{bucket.poland}</text>
                      <text x={xCenter(index)} y={zero + 1 + down + 13} textAnchor="middle" className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums">{bucket.rival}</text>
                    </>
                  ) : null}
                </g>
              )
            })}
            <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={zero + 0.5} y2={zero + 0.5} stroke="var(--kv-text-subtle)" strokeOpacity={0.6} />
            {buckets.map((bucket, index) => (
              <text key={`x${bucket.key}`} x={xCenter(index)} y={height - 7} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] font-semibold tabular-nums">{bucket.label}</text>
            ))}
          </svg>
        ) : (
          <div className="flex h-full items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak meczów w zakresie filtrów</div>
        )}
        {details && !narrow ? (
          <div className="kv-panel pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg" style={{ left: tooltipLeft, width: tooltipWidth }} role="status">
            {details}
          </div>
        ) : null}
      </div>
      {narrow ? (
        <div className="min-h-[7.5rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {details ?? <div className="pt-1 text-[var(--kv-text-subtle)]">{`Dotknij słupka — tu pojawi się, w ilu meczach Polska i rywal ${verb} tyle ${words[2]}${onSelect ? '; drugie dotknięcie otwiera te mecze w tabeli' : ''}.`}</div>}
        </div>
      ) : null}
    </div>
  )
}
