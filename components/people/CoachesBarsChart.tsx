'use client'

// Wykres słupkowy Trenerów (forma „Wykres”, tylko komputer) — ładowany dopiero po wybraniu formy. Oś pozioma: kolejni
// trenerzy (kadencje) chronologicznie, od najstarszych z lewej — niezależnie od sortowania tabeli.
// - Chronologia: „Mecze” — słupek bilansu Z / R / P (od dołu; szary remis rozdziela zielony i czerwony — czytelne też
//   przy daltonizmie, do tego przerwa 2 px i legenda), „Pkt/mecz” — skala 0–3, nad słupkiem liczba meczów (jeden mecz
//   daje 0 albo 3 pkt — widać, że to jeden mecz), „Długość” — lata i dni. Zastępstwa — węższe, przygaszone słupki.
// - Bramki: słupki w dwie strony od wspólnej osi — strzelone na mecz w górę (zielone), stracone w dół (czerwone);
//   kolor tylko wspiera położenie (nad / pod osią), więc czytelne też przy daltonizmie.
// - Kropki (Zawodnicy → Wiek składu): kropka = wartość, pionowa kreska = zakres (od – do); oś nie od zera (`axis.min`) —
//   przy kropce liczy się położenie, nie długość, więc przybliżona oś nie przekłamuje proporcji (słupki zawsze od zera).
// - Zakresy (Wiek → Wiek): słupek od–do (np. wiek w pierwszym i ostatnim meczu kadencji) na osi przybliżonej
//   (`axis.min`) — długość słupka to różnica (lata kadencji), nie wartość od zera, więc oś nie od zera nie przekłamuje;
//   najkrótszy słupek 6 px (kadencja z jednego meczu).
// - Pary (Kartki → Polska a rywal): dwa słupki obok siebie z przerwą 2 px — pierwszy (Polska) z lewej, drugi (rywal)
//   z prawej, od zera; bez liczb nad słupkami (wartości w dymku), legenda nad wykresem.
// Przerywana linia — średnia (Pkt/mecz, Długość, Bramki). Liczby nad słupkami tylko wtedy, gdy się mieszczą (inaczej
// w dymku). Najechanie (tablet: dotknięcie) — dymek; kliknięcie (tablet: drugie dotknięcie) — wiersz w tabeli.
// Klawiatura: ← → słupek, Home / End, Enter, Escape.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { pluralPl } from '@/lib/public/format'

export type BarSegment = { key: string; value: number; color: string }

export type BarDatum = {
  id: string
  // Podpis pod osią (krótki) i nazwisko w dymku.
  label: string
  name: string
  lines: readonly string[]
  // Zastępstwo: węższy, przygaszony słupek.
  narrow?: boolean
  // Odcinki od osi w górę (od dołu) i wartość w dół od osi (wykres w dwie strony).
  up: readonly BarSegment[]
  down?: number
  // Liczby nad słupkiem (1–2 linijki) i pod słupkiem dolnym.
  upLabel?: readonly string[]
  downLabel?: string
  // Tryb kropek: wartość i zakres (kreska od low do high); `up` puste. null — brak danych (bez kropki).
  dot?: BarDot | null
  // Para słupków obok siebie (pierwszy z lewej); `up` puste.
  pair?: readonly [BarSegment, BarSegment]
  // Słupek od–do (zakres); `up` puste. null — brak danych (bez słupka).
  range?: BarRange | null
}

export type BarRange = { low: number; high: number }

export type BarDot = { value: number; low: number; high: number }

// min — początek osi (tylko kropki; słupki od zera).
export type BarsAxis = { min?: number; max: number; ticks: readonly number[]; format: (value: number) => string; title: string; downTitle?: string }
// Średnia: przerywana linia i podpis w dwóch linijkach na prawym marginesie (nie nachodzi na liczby nad słupkami).
export type BarsAverage = { value: number; lines: readonly [string, string] }

const PAD = { left: 48 }
const PAD_RIGHT = 18
const PAD_RIGHT_AVERAGE = 80
const LABEL_BAND = 92
const PLOT_H = 300
const HALF_H = 165
const BAR_MAX = 24
// Szerokość znaku liczby (11 px, wąska czcionka karty) — z zapasem.
const CHAR_PX = 5
const LABEL_LINE = 12
const GAP = 2

// Słupek z zaokrąglonym końcem (4 px) tylko po stronie wartości — od osi płasko.
function barPath(x: number, y: number, w: number, h: number, round: 'top' | 'bottom' | 'none'): string {
  if (h <= 0 || w <= 0) return ''
  const r = round === 'none' ? 0 : Math.min(4, w / 2, h)
  if (round === 'top') return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
  if (round === 'bottom') return `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`
  return `M${x},${y}h${w}v${h}h${-w}Z`
}

export default function CoachesBarsChart({
  title,
  legend,
  bars,
  axis,
  average,
  downAverage,
  downColor = 'var(--kv-chart-mark)',
  footer,
  onSelect,
}: {
  title: string
  legend?: ReadonlyArray<{ label: string; color: string }>
  bars: readonly BarDatum[]
  axis: BarsAxis
  average?: BarsAverage | null
  downAverage?: BarsAverage | null
  // Kolor słupków w dół (wykres w dwie strony).
  downColor?: string
  footer: string
  onSelect: (id: string) => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1024 : Math.min(window.innerWidth, 1200)))
  const [active, setActive] = useState<number | null>(null)
  const [touch, setTouch] = useState(false)
  const pointerRef = useRef<{ type: string; x: number; y: number; time: number } | null>(null)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setWidth(box.clientWidth))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const mirror = bars.some((bar) => bar.down !== undefined)
  const pairs = bars.some((bar) => bar.pair)
  // Nad wykresem: tytuł osi i miejsce na liczby nad najwyższym słupkiem.
  const upLines = Math.max(0, ...bars.map((bar) => bar.upLabel?.length ?? 0))
  const padTop = 24 + upLines * LABEL_LINE
  const plotW = Math.max(width - PAD.left - (average || downAverage ? PAD_RIGHT_AVERAGE : PAD_RIGHT), 40)
  const slot = plotW / Math.max(bars.length, 1)
  const upH = mirror ? HALF_H : PLOT_H
  const axisY = padTop + upH
  const plotBottom = axisY + (mirror ? HALF_H : 0)
  const height = plotBottom + LABEL_BAND
  const axisMin = axis.min ?? 0
  const scale = (value: number) => (axis.max > axisMin ? ((Math.min(Math.max(value, axisMin), axis.max) - axisMin) / (axis.max - axisMin)) * upH : 0)
  const center = (index: number) => PAD.left + slot * index + slot / 2
  const barWidth = (bar: BarDatum) => {
    const base = Math.min(BAR_MAX, Math.max(3, slot * 0.66))
    return bar.narrow ? Math.max(3, base * 0.55) : base
  }
  // Para: każdy słupek najwyżej 24 px, razem z przerwą ok. 72% miejsca trenera.
  const pairWidth = (bar: BarDatum) => {
    const base = Math.min(BAR_MAX, Math.max(3, (slot * 0.72 - GAP) / 2))
    return bar.narrow ? Math.max(3, base * 0.6) : base
  }

  // Liczby nad / pod słupkami — wszystkie albo żadna (gdy choć jedna się nie mieści, zostaje dymek).
  const widest = Math.max(0, ...bars.flatMap((bar) => [...(bar.upLabel ?? []), bar.downLabel ?? ''].map((line) => line.length)))
  const showValues = widest * CHAR_PX <= slot - 2
  // Podpisy pod osią — ukośnie; przy bardzo wąskich słupkach co któryś.
  const labelEvery = slot >= 13 ? 1 : Math.ceil(13 / slot)

  const indexAt = (clientX: number, target: SVGSVGElement) => {
    const offset = clientX - target.getBoundingClientRect().left - PAD.left
    const index = Math.floor(offset / slot)
    return offset < 0 || index >= bars.length ? null : index
  }

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerType !== 'mouse') return
    if (touch) setTouch(false)
    setActive(indexAt(event.clientX, event.currentTarget))
  }

  function onPointerDown(event: PointerEvent<SVGSVGElement>) {
    pointerRef.current = { type: event.pointerType, x: event.clientX, y: event.clientY, time: event.timeStamp }
    setTouch(event.pointerType !== 'mouse')
  }

  // Dotyk: pierwsze dotknięcie słupka = dymek, drugie (ten sam słupek) = tabela; przesunięcie palca się nie liczy.
  function onPointerUp(event: PointerEvent<SVGSVGElement>) {
    const down = pointerRef.current
    if (!down || down.type === 'mouse') return
    if (Math.abs(event.clientX - down.x) > 10 || Math.abs(event.clientY - down.y) > 10 || event.timeStamp - down.time > 700) return
    const index = indexAt(event.clientX, event.currentTarget)
    if (index === null) return
    if (active !== index) setActive(index)
    else onSelect(bars[index].id)
  }

  function onClick(event: MouseEvent<SVGSVGElement>) {
    if (pointerRef.current && pointerRef.current.type !== 'mouse') return
    const index = indexAt(event.clientX, event.currentTarget)
    if (index !== null) onSelect(bars[index].id)
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (bars.length === 0) return
    const go = (index: number) => {
      event.preventDefault()
      setActive(Math.min(bars.length - 1, Math.max(0, index)))
    }
    if (event.key === 'ArrowRight') go(active === null ? 0 : active + 1)
    else if (event.key === 'ArrowLeft') go(active === null ? bars.length - 1 : active - 1)
    else if (event.key === 'Home') go(0)
    else if (event.key === 'End') go(bars.length - 1)
    else if (event.key === 'Enter' && active !== null) {
      event.preventDefault()
      onSelect(bars[active].id)
    } else if (event.key === 'Escape') setActive(null)
  }

  const activeBar = active !== null ? bars[active] : null
  const tipW = 290
  const tipLeft = active === null ? 0 : center(active) + 16 + tipW <= width ? center(active) + 16 : Math.max(0, center(active) - 16 - tipW)
  const averageLine = (value: BarsAverage, down: boolean) => {
    const y = down ? axisY + scale(value.value) : axisY - scale(value.value)
    return (
      <g key={down ? 'avg-down' : 'avg-up'}>
        <line x1={PAD.left} x2={PAD.left + plotW} y1={y} y2={y} stroke="var(--kv-text-muted)" strokeWidth={1.25} strokeDasharray="5 4" />
        {value.lines.map((line, lineIndex) => (
          <text
            key={line}
            x={PAD.left + plotW + 6}
            y={y + (lineIndex === 0 ? -2 : 11)}
            className={`fill-[var(--kv-text-muted)] text-[11px] tabular-nums ${lineIndex === 1 ? 'font-bold' : 'font-semibold'}`}
          >
            {line}
          </text>
        ))}
      </g>
    )
  }

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-2 pt-2 sm:px-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
        {legend ? (
          <span className="flex items-center gap-3 text-[12px] font-semibold text-[var(--kv-text-muted)]">
            {legend.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: item.color }} />
                {item.label}
              </span>
            ))}
          </span>
        ) : null}
      </div>
      <div ref={boxRef} className="relative" style={{ height }}>
        <svg
          width={width}
          height={height}
          className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
          role="group"
          tabIndex={0}
          aria-label={`${title}: ${bars.length} ${pairs ? pluralPl(bars.length, 'para słupków', 'pary słupków', 'par słupków') : pluralPl(bars.length, 'słupek', 'słupki', 'słupków')}. Strzałki w lewo i w prawo — kolejny słupek, Enter — wiersz w tabeli.`}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerMove={onPointerMove}
          onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
          onClick={onClick}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
        >
          {/* Podświetlenie wskazanego słupka. */}
          {active !== null ? (
            <rect x={PAD.left + slot * active} y={padTop - 4} width={slot} height={plotBottom - padTop + 8} rx={4} fill="var(--kv-text-subtle)" fillOpacity={0.1} />
          ) : null}

          {/* Siatka i podpisy osi (w dwie strony — wartości bezwzględne). */}
          {axis.ticks.map((tick) => (
            <g key={`t${tick}`}>
              <line x1={PAD.left} x2={PAD.left + plotW} y1={axisY - scale(tick)} y2={axisY - scale(tick)} stroke="var(--kv-chart-grid)" />
              <text x={PAD.left - 8} y={axisY - scale(tick) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{axis.format(tick)}</text>
              {mirror && tick > 0 ? (
                <>
                  <line x1={PAD.left} x2={PAD.left + plotW} y1={axisY + scale(tick)} y2={axisY + scale(tick)} stroke="var(--kv-chart-grid)" />
                  <text x={PAD.left - 8} y={axisY + scale(tick) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{axis.format(tick)}</text>
                </>
              ) : null}
            </g>
          ))}
          <text x={PAD.left} y={14} className="fill-[var(--kv-text-muted)] text-[12px] font-semibold">{axis.title}</text>
          {mirror && axis.downTitle ? (
            <text x={PAD.left} y={plotBottom + 16} className="fill-[var(--kv-text-muted)] text-[12px] font-semibold">{axis.downTitle}</text>
          ) : null}

          {bars.map((bar, index) => {
            const w = barWidth(bar)
            const x = center(index) - w / 2
            const parts = bar.up.filter((segment) => segment.value > 0)
            let base = axisY
            const downH = bar.down !== undefined ? scale(bar.down) : 0
            // Kropki: najpierw kreska zakresu (pod średnią), kropka — nad średnią, w drugim przejściu.
            const dot = bar.dot
            if (dot) {
              const cx = center(index)
              const yHigh = axisY - scale(dot.high)
              const yLow = axisY - scale(dot.low)
              return (
                <g key={bar.id} opacity={bar.narrow ? 0.6 : undefined} stroke="var(--kv-chart-mark)" strokeOpacity={0.5} strokeWidth={2} strokeLinecap="round">
                  {yLow - yHigh > 1 ? (
                    <>
                      <line x1={cx} x2={cx} y1={yHigh} y2={yLow} />
                      <line x1={cx - 4} x2={cx + 4} y1={yHigh} y2={yHigh} />
                      <line x1={cx - 4} x2={cx + 4} y1={yLow} y2={yLow} />
                    </>
                  ) : null}
                </g>
              )
            }
            if (bar.range !== undefined) {
              const range = bar.range
              if (!range) return null
              const rw = barWidth(bar)
              const yHigh = axisY - scale(range.high)
              const yLow = axisY - scale(range.low)
              const rh = Math.max(6, yLow - yHigh)
              const ry = yLow - yHigh >= 6 ? yHigh : (yHigh + yLow) / 2 - 3
              return (
                <g key={bar.id} opacity={bar.narrow ? 0.6 : undefined}>
                  <rect x={center(index) - rw / 2} y={ry} width={rw} height={rh} rx={Math.min(4, rw / 2)} fill="var(--kv-chart-mark)" />
                </g>
              )
            }
            const pair = bar.pair
            if (pair) {
              const pw = pairWidth(bar)
              return (
                <g key={bar.id} opacity={bar.narrow ? 0.6 : undefined}>
                  {pair.map((part, partIndex) => {
                    const h = scale(part.value)
                    const px = partIndex === 0 ? center(index) - GAP / 2 - pw : center(index) + GAP / 2
                    return <path key={part.key} d={barPath(px, axisY - h, pw, h, 'top')} fill={part.color} />
                  })}
                </g>
              )
            }
            return (
              <g key={bar.id} opacity={bar.narrow ? 0.6 : undefined}>
                {parts.map((segment, partIndex) => {
                  const h = scale(segment.value)
                  const isTop = partIndex === parts.length - 1
                  // Przerwa 2 px między odcinkami (kolor tła), gdy odcinek jest dość wysoki.
                  const gap = partIndex > 0 && h > GAP + 1 ? GAP : 0
                  const path = barPath(x, base - h, w, h - gap, isTop ? 'top' : 'none')
                  base -= h
                  return <path key={segment.key} d={path} fill={segment.color} />
                })}
                {bar.down !== undefined && downH > 0 ? <path d={barPath(x, axisY, w, downH, 'bottom')} fill={downColor} /> : null}
              </g>
            )
          })}

          {/* Oś (zero; przy osi przybliżonej — kropki, zakresy — jej nie ma) i średnie — nad słupkami, pod wartościami
              (obwódka wartości przerywa linię). */}
          {axisMin === 0 ? <line x1={PAD.left} x2={PAD.left + plotW} y1={axisY + 0.5} y2={axisY + 0.5} stroke="var(--kv-text-subtle)" strokeOpacity={0.6} /> : null}
          {average ? averageLine(average, false) : null}
          {downAverage ? averageLine(downAverage, true) : null}

          {/* Wartości przy słupkach i podpisy osi X. */}
          {bars.map((bar, index) => {
            const total = bar.up.reduce((sum, segment) => sum + segment.value, 0)
            const topY = axisY - scale(total)
            const downH = bar.down !== undefined ? scale(bar.down) : 0
            return (
              <g key={`l${bar.id}`} opacity={bar.narrow ? 0.6 : undefined}>
                {bar.dot ? (
                  <circle
                    cx={center(index)}
                    cy={axisY - scale(bar.dot.value)}
                    r={bar.narrow ? 4 : 5}
                    fill="var(--kv-chart-mark)"
                    stroke="var(--kv-row-bg)"
                    strokeWidth={2}
                  />
                ) : null}
                {showValues && bar.upLabel
                  ? bar.upLabel.map((line, lineIndex) => (
                      <text
                        key={`u${lineIndex}`}
                        x={center(index)}
                        y={topY - 5 - (bar.upLabel!.length - 1 - lineIndex) * LABEL_LINE}
                        textAnchor="middle"
                        stroke="var(--kv-row-bg)"
                        strokeWidth={3}
                        paintOrder="stroke"
                        className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums"
                      >
                        {line}
                      </text>
                    ))
                  : null}
                {showValues && bar.downLabel ? (
                  <text x={center(index)} y={axisY + downH + 13} textAnchor="middle" stroke="var(--kv-row-bg)" strokeWidth={3} paintOrder="stroke" className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums">
                    {bar.downLabel}
                  </text>
                ) : null}
                {index % labelEvery === 0 ? (
                  <text
                    x={center(index) + 4}
                    y={plotBottom + (mirror ? 26 : 14)}
                    textAnchor="end"
                    transform={`rotate(-45 ${center(index) + 4} ${plotBottom + (mirror ? 26 : 14)})`}
                    className={`text-[12px] ${active === index ? 'fill-[var(--kv-text)] font-bold' : 'fill-[var(--kv-text-muted)] font-semibold'}`}
                  >
                    {bar.label}
                  </text>
                ) : null}
              </g>
            )
          })}
        </svg>

        {activeBar && active !== null ? (
          <div
            className="kv-panel pointer-events-none absolute z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg"
            style={{ left: tipLeft, top: padTop, width: tipW }}
            role="status"
          >
            <div className="text-[15px] font-bold text-[var(--kv-text)]">{activeBar.name}</div>
            {activeBar.lines.map((line) => (
              <div key={line} className="text-[var(--kv-text-muted)]">{line}</div>
            ))}
            <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{touch ? 'Dotknij jeszcze raz — wiersz w tabeli' : 'Kliknij — wiersz w tabeli'}</div>
          </div>
        ) : null}
      </div>
      <div className="px-1 pt-1 text-[12px] text-[var(--kv-text-subtle)]">{footer}</div>
    </div>
  )
}
