'use client'

// Średnia krocząca zależności od liczby (Mecze → Skład → Wg doświadczenia → „Średnia punktów — wygładzona”, 2026-12-22 — makieta
// użytkownika „bez sztywnych przedziałów”, propozycja zaakceptowana): oś x — liczba (występy 1. składu w kadrze przed
// meczem), linia — średnia y z okna kolejnych punktów (`movingAverageByX`, lib/public/smoothing.ts), jasne pasmo — zakres
// niepewności średniej, przerywana linia — średnia całej listy. Bez kropek pojedynczych meczów (573 kropki przy 0, 1 i 3 pkt
// zlewały się w paski; testerzy odrzucili wykres punktowy). Ładowany dopiero po wybraniu formy.
// Najechanie (telefon: dotknięcie) — okno najbliżej wskazanego miejsca: zakres x, liczba punktów, średnia i pasmo (dymek
// albo pole pod wykresem); kliknięcie (telefon: drugie dotknięcie) — tabela (`onSelect`). Klawiatura: strzałki, Enter,
// Escape.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { formatNumber } from '@/lib/public/format'
import type { MovingWindow } from '@/lib/public/smoothing'

const PAD_LEFT = 40
const PAD_RIGHT = 64
const TOP_BAND = 14
const AXIS_BAND = 22
const CAPTION_BAND = 18
const FRAME_CLASS = 'kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-1 pt-2 sm:px-3'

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

const decimal = (value: number, digits: number) => value.toFixed(digits).replace('.', ',')

export function MovingAverageChart({
  title,
  legend,
  windows,
  average,
  yMax,
  yStep,
  xStep,
  xFromData = false,
  xCaption,
  xFormat = formatNumber,
  color,
  describe,
  touchWord,
  selectWhat,
  onSelect,
  ariaLabel,
}: {
  title: string
  // Podpis linii i pasma w legendzie („Średnia ze 100 meczów…”, „Zakres niepewności”).
  legend: { line: string; band: string }
  windows: readonly MovingWindow[]
  // Średnia całej listy (przerywana linia) — null bez linii.
  average: number | null
  // Oś y od 0 do `yMax` co `yStep` (punkty na mecz: 0–3 co 0,5); oś x od 0 co `xStep`.
  yMax: number
  yStep: number
  xStep: number
  // Oś x od pierwszego punktu linii (zaokrąglonego w dół do `xStep`), nie od zera — np. wiek składu 24–29 lat
  // (Mecze → Wiek → Wg wieku); od zera dwie trzecie wykresu byłyby puste.
  xFromData?: boolean
  xCaption: string
  // Podpisy osi x (domyślnie liczba; różnica wieku — ze znakiem „+2” / „−2”).
  xFormat?: (value: number) => string
  color: string
  // Linijki dymka okna: pierwsza — pogrubiona.
  describe: (window: MovingWindow) => string[]
  touchWord: string
  selectWhat: string
  onSelect: (window: MovingWindow) => void
  ariaLabel: string
}) {
  const { boxRef, width } = useWidth()
  const [active, setActive] = useState<number | null>(null)
  const [touch, setTouch] = useState(false)

  const narrow = width < 640
  const plotH = narrow ? 210 : 270
  const plotW = Math.max(width - PAD_LEFT - PAD_RIGHT, 40)
  const plotTop = TOP_BAND
  const plotBottom = plotTop + plotH
  const height = plotBottom + AXIS_BAND + CAPTION_BAND
  // Oś x do ostatniego punktu linii (środek ostatniego okna), nie do największego x listy — inaczej prawa część wykresu
  // stoi pusta (ostatnie okno zbiera skrajne mecze, a jego środek wypada dużo wcześniej); zakres okna podaje dymek.
  const xLow = xFromData && windows.length ? Math.floor(Math.min(...windows.map((window) => window.x)) / xStep) * xStep : 0
  const xHigh = Math.max(xLow + xStep, Math.ceil(Math.max(0, ...windows.map((window) => window.x)) / xStep) * xStep)
  const x = (value: number) => PAD_LEFT + ((value - xLow) / (xHigh - xLow)) * plotW
  const y = (value: number) => plotBottom - (Math.min(yMax, Math.max(0, value)) / yMax) * plotH
  const yTicks: number[] = []
  for (let value = 0; value <= yMax + 1e-9; value += yStep) yTicks.push(Math.round(value * 100) / 100)
  const xEvery = [1, 2, 5, 10].find((every) => (plotW / ((xHigh - xLow) / xStep)) * every >= 36) ?? 10
  const xTicks: number[] = []
  // Podpisy w okrągłych miejscach (co 5 lat: 20, 25, 30 — nie 19, 24, 29 od początku osi).
  const xFirst = Math.ceil(xLow / (xStep * xEvery) - 1e-9) * xStep * xEvery
  for (let value = xFirst; value <= xHigh + 1e-9; value += xStep * xEvery) xTicks.push(value)
  const digits = yStep < 1 ? (Math.abs(yStep * 10 - Math.round(yStep * 10)) < 1e-9 ? 1 : 2) : 0

  const line = windows.map((window, index) => `${index === 0 ? 'M' : 'L'}${x(window.x).toFixed(1)},${y(window.mean).toFixed(1)}`).join('')
  const band = windows.length > 1
    ? `${windows.map((window, index) => `${index === 0 ? 'M' : 'L'}${x(window.x).toFixed(1)},${y(window.mean + window.margin).toFixed(1)}`).join('')}${[...windows].reverse().map((window) => `L${x(window.x).toFixed(1)},${y(window.mean - window.margin).toFixed(1)}`).join('')}Z`
    : ''

  function indexAt(clientX: number, target: SVGSVGElement): number | null {
    if (windows.length === 0) return null
    const rect = target.getBoundingClientRect()
    const value = xLow + ((clientX - rect.left - PAD_LEFT) / plotW) * (xHigh - xLow)
    let best = 0
    for (let index = 1; index < windows.length; index += 1) {
      if (Math.abs(windows[index].x - value) < Math.abs(windows[best].x - value)) best = index
    }
    return best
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
    onSelect(windows[index])
  }
  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (windows.length === 0) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      setActive((current) => Math.min(windows.length - 1, Math.max(0, (current ?? (delta > 0 ? -1 : windows.length)) + delta)))
    } else if (event.key === 'Enter' && active !== null) {
      onSelect(windows[active])
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }

  const activeWindow = active !== null ? windows[active] ?? null : null
  const tooltipWidth = 290
  const tooltipLeft = activeWindow
    ? (x(activeWindow.x) + 14 + tooltipWidth <= width ? x(activeWindow.x) + 14 : Math.max(0, x(activeWindow.x) - 14 - tooltipWidth))
    : 0
  const hint = `${touch || narrow ? 'Dotknij ponownie' : 'Kliknij'}, aby zobaczyć ${selectWhat}`
  const details = (window: MovingWindow) => {
    const [head, ...rest] = describe(window)
    return (
      <>
        <div className="text-[15px] font-bold tabular-nums text-[var(--kv-text)]">{head}</div>
        {rest.map((text) => <div key={text} className="tabular-nums text-[var(--kv-text-muted)]">{text}</div>)}
        <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div>
      </>
    )
  }

  return (
    <div className={FRAME_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-[var(--kv-text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <svg aria-hidden width="18" height="10" viewBox="0 0 18 10" className="shrink-0"><line x1={0} x2={18} y1={5} y2={5} stroke={color} strokeWidth={2} /></svg>
            {legend.line}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="inline-block h-2.5 w-4 shrink-0 rounded-[3px]" style={{ background: color, opacity: 0.22 }} />
            {legend.band}
          </span>
        </span>
      </div>
      <div ref={boxRef} className="relative" style={{ height }}>
        {windows.length > 0 ? (
          <svg
            width={width}
            height={height}
            className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
            role="group"
            tabIndex={0}
            aria-label={`${ariaLabel}. Strzałki — kolejne miejsca na linii, Enter — tabela.`}
            onPointerDown={(event) => setTouch(event.pointerType !== 'mouse')}
            onPointerMove={onPointerMove}
            onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
            style={{ cursor: activeWindow && !touch ? 'pointer' : undefined }}
          >
            {yTicks.map((value) => (
              <g key={value}>
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(y(value)) + 0.5} y2={Math.round(y(value)) + 0.5} stroke="var(--kv-chart-grid)" />
                <text x={PAD_LEFT - 6} y={y(value) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{decimal(value, digits)}</text>
              </g>
            ))}
            {band ? <path d={band} fill={color} fillOpacity={0.18} stroke="none" /> : null}
            {average !== null ? (
              <g>
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={y(average)} y2={y(average)} stroke="var(--kv-text-muted)" strokeWidth={1.25} strokeDasharray="5 4" />
                <text x={PAD_LEFT + plotW + 6} y={y(average) - 2} className="fill-[var(--kv-text-muted)] text-[11px] font-semibold">średnio</text>
                <text x={PAD_LEFT + plotW + 6} y={y(average) + 11} className="fill-[var(--kv-text-muted)] text-[11px] font-bold tabular-nums">{decimal(average, 2)}</text>
              </g>
            ) : null}
            {windows.length > 1 ? (
              <path d={line} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
            ) : (
              <circle cx={x(windows[0].x)} cy={y(windows[0].mean)} r={4.5} fill={color} />
            )}
            {activeWindow ? (
              <g>
                <line x1={x(activeWindow.x)} x2={x(activeWindow.x)} y1={plotTop} y2={plotBottom} stroke="var(--kv-text-subtle)" strokeWidth={1} strokeDasharray="3 3" />
                <circle cx={x(activeWindow.x)} cy={y(activeWindow.mean)} r={5.5} fill={color} stroke="var(--kv-row-bg)" strokeWidth={2} />
              </g>
            ) : null}
            <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(plotBottom) + 0.5} y2={Math.round(plotBottom) + 0.5} stroke="var(--kv-chart-grid)" />
            {xTicks.map((value) => (
              <text key={value} x={x(value)} y={plotBottom + 16} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{xFormat(value)}</text>
            ))}
            <text x={PAD_LEFT + plotW / 2} y={plotBottom + AXIS_BAND + 12} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px]">{xCaption}</text>
          </svg>
        ) : (
          <div className="flex h-full items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak meczów w zakresie filtrów</div>
        )}
        {activeWindow && !narrow ? (
          <div className="kv-panel pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg" style={{ left: tooltipLeft, width: tooltipWidth }} role="status">
            {details(activeWindow)}
          </div>
        ) : null}
      </div>
      {narrow ? (
        <div className="min-h-[7.5rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activeWindow ? details(activeWindow) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">Dotknij {touchWord} na wykresie — tu pojawią się liczby; drugie dotknięcie otwiera tabelę.</div>
          )}
        </div>
      ) : null}
    </div>
  )
}
