'use client'

// Wykres Kluby → Kartki → Wszystkie / Wg krajów (forma „Wykres”, 2026-12-28, tabela 9 punktów zaakceptowana przez
// użytkownika) — ładowany dopiero po wybraniu formy. Jeden wiersz = klub albo kraj z listy (20 z największą liczbą
// występów, od najczęściej karanych): poziomy słupek od zera — kartki na występ (żółte z drugą żółtą i bezpośrednie
// czerwone ÷ występy), przerywana pionowa linia — średnia całej listy. Liczba za wierszem. Układ i obsługa jak
// ClubAgeRangeChart: najechanie (telefon: dotknięcie, liczby w polu pod wykresem) — liczby; kliknięcie (telefon: drugie
// dotknięcie) — tabela z tym wierszem. Klawiatura: ↑ ↓ wiersz, Enter, Escape. Jedna seria — zieleń wykresów
// (`--kv-chart-mark`), bez legendy serii; słupek z zaokrąglonym końcem (4 px), przy osi prosty.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'

export type CardRateRow = {
  id: string
  name: string
  // Telefon: krótsza nazwa.
  short: string
  // Kartki na występ.
  value: number
  // Linijki dymku pod nazwą.
  lines: string[]
}

const AXIS_BAND = 22
const STEPS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1]
const MARK = 'var(--kv-chart-mark)'
const MARK_ACTIVE = 'var(--kv-chart-mark-active)'
const BAR_H = 12
const RADIUS = 4

const rateText = (value: number) => value.toFixed(2).replace('.', ',')

// Słupek od osi (x0) do wartości (x1): prosty przy osi, zaokrąglony na końcu.
function barPath(x0: number, x1: number, y: number, h: number): string {
  const w = x1 - x0
  if (w <= 0) return ''
  const r = Math.min(RADIUS, w, h / 2)
  return `M${x0},${y}H${x1 - r}A${r},${r} 0 0 1 ${x1},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x1 - r},${y + h}H${x0}Z`
}

export default function ClubCardsRateChart({
  rows,
  title,
  average,
  selectWhat,
  note,
  onSelect,
  ariaLabel,
}: {
  rows: readonly CardRateRow[]
  title: string
  // Średnia całej listy — przerywana linia; null — bez linii.
  average: number | null
  // Dymek: „Kliknij — {wiersz klubu w tabeli}”.
  selectWhat: string
  // Zdanie pod wykresem (skąd wiersze i w jakiej kolejności).
  note: string
  onSelect: (id: string) => void
  ariaLabel: string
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

  const narrow = width < 640
  const rowH = narrow ? 28 : 26
  const nameW = narrow ? 112 : 210
  const padRight = narrow ? 40 : 52
  const plotW = Math.max(width - nameW - padRight, 40)
  const top = AXIS_BAND
  const bottom = top + rows.length * rowH
  const height = bottom + (rows.length > 12 ? AXIS_BAND : 6)

  // Oś od zera do najwyższej wartości (z linią średniej), zaokrąglonej w górę do kroku podziałki.
  const highest = Math.max(average ?? 0, ...rows.map((row) => row.value), 0.01)
  const step = STEPS.find((candidate) => (candidate / highest) * plotW >= 48) ?? 1
  const max = Math.ceil(highest / step - 1e-9) * step
  const x = (value: number) => nameW + (value / max) * plotW
  const ticks: number[] = []
  for (let i = 0; i * step <= max + 1e-9; i += 1) ticks.push(i * step)

  const rowAt = (clientY: number, target: SVGSVGElement) => {
    const offset = clientY - target.getBoundingClientRect().top - top
    const row = Math.floor(offset / rowH)
    return offset < 0 || row >= rows.length ? null : row
  }

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerType !== 'mouse') return
    if (touch) setTouch(false)
    setActive(rowAt(event.clientY, event.currentTarget))
  }

  function onPointerDown(event: PointerEvent<SVGSVGElement>) {
    pointerRef.current = { type: event.pointerType, x: event.clientX, y: event.clientY, time: event.timeStamp }
    setTouch(event.pointerType !== 'mouse')
  }

  // Dotyk: puszczenie palca bez przesunięcia. Pierwsze dotknięcie wiersza = liczby, drugie (ten sam wiersz) = tabela.
  function onPointerUp(event: PointerEvent<SVGSVGElement>) {
    const down = pointerRef.current
    if (!down || down.type === 'mouse') return
    if (Math.abs(event.clientX - down.x) > 10 || Math.abs(event.clientY - down.y) > 10 || event.timeStamp - down.time > 700) return
    const row = rowAt(event.clientY, event.currentTarget)
    if (row === null) return
    if (active !== row) setActive(row)
    else onSelect(rows[row].id)
  }

  // Mysz: liczby już widać (najechanie) — kliknięcie = wiersz w tabeli. „click” po dotknięciu — pominięty.
  function onClick(event: MouseEvent<SVGSVGElement>) {
    if (pointerRef.current && pointerRef.current.type !== 'mouse') return
    const row = rowAt(event.clientY, event.currentTarget)
    if (row !== null) onSelect(rows[row].id)
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (rows.length === 0) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const delta = event.key === 'ArrowDown' ? 1 : -1
      setActive((current) => Math.min(rows.length - 1, Math.max(0, (current ?? (delta > 0 ? -1 : rows.length)) + delta)))
    } else if (event.key === 'Enter' && active !== null) {
      event.preventDefault()
      onSelect(rows[active].id)
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }

  const activeRow = active !== null ? rows[active] ?? null : null

  // Dymek (komputer): za końcem słupka wskazanego wiersza, pod nim (przy dole — nad nim).
  const tipW = 300
  const tipH = 30 + (activeRow ? activeRow.lines.length * 19 : 0) + 22
  const rowTop = active !== null ? top + active * rowH : 0
  const tipTop = rowTop + rowH + 4 + tipH > height && rowTop - tipH - 4 >= 0 ? rowTop - tipH - 4 : rowTop + rowH + 4
  const anchorX = activeRow ? x(activeRow.value) : nameW
  const tipLeft = anchorX + 12 + tipW <= width ? anchorX + 12 : Math.max(0, anchorX - 12 - tipW)
  const averageX = average !== null ? Math.round(x(average)) + 0.5 : null
  const hint = touch || narrow ? `Dotknij jeszcze raz — ${selectWhat}` : `Kliknij — ${selectWhat}`

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-2 pt-2 sm:px-3">
      <div className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</div>
      {/* Legenda: tylko linia średniej (jedna seria — słupek opisuje tytuł). */}
      {average !== null ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 pb-2 text-[12px] font-semibold text-[var(--kv-text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <svg width={10} height={14} aria-hidden><line x1={5} x2={5} y1={1} y2={13} stroke="var(--kv-text-muted)" strokeWidth={1.25} strokeDasharray="3 2" /></svg>
            średnio na liście: {rateText(average)}
          </span>
        </div>
      ) : null}
      <div ref={boxRef} className="relative" style={{ height }}>
        <svg
          width={width}
          height={height}
          className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
          role="group"
          tabIndex={0}
          aria-label={`${ariaLabel}. Strzałki w górę i w dół — wiersz, Enter — wiersz w tabeli.`}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerMove={onPointerMove}
          onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
          onClick={onClick}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
        >
          {/* Siatka i podpisy osi (u góry, przy długiej liście także na dole). */}
          {ticks.map((tick) => {
            const tx = Math.round(x(tick)) + 0.5
            return (
              <g key={tick}>
                <line x1={tx} x2={tx} y1={top} y2={bottom} stroke="var(--kv-chart-grid)" />
                <text x={tx} y={top - 8} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{rateText(tick)}</text>
                {rows.length > 12 ? (
                  <text x={tx} y={bottom + 15} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{rateText(tick)}</text>
                ) : null}
              </g>
            )
          })}

          {rows.map((row, index) => {
            const rowY = top + index * rowH
            const center = rowY + rowH / 2
            const isActive = active === index
            return (
              <g key={row.id}>
                {isActive ? <rect x={0} y={rowY} width={width} height={rowH} fill="var(--kv-text-subtle)" fillOpacity={0.1} /> : null}
                <text
                  x={nameW - 8}
                  y={center + 4}
                  textAnchor="end"
                  className={`text-[12px] ${isActive ? 'fill-[var(--kv-text)] font-bold' : 'fill-[var(--kv-text-muted)] font-semibold'}`}
                >
                  {narrow ? row.short : row.name}
                </text>
                <path d={barPath(nameW, x(row.value), center - BAR_H / 2, BAR_H)} fill={isActive ? MARK_ACTIVE : MARK} />
                <text x={nameW + plotW + 8} y={center + 4} className={`text-[12px] tabular-nums ${isActive ? 'fill-[var(--kv-text)] font-bold' : 'fill-[var(--kv-text-muted)] font-semibold'}`}>
                  {rateText(row.value)}
                </text>
              </g>
            )
          })}
          {/* Średnia nad słupkami — widać, które są powyżej. */}
          {averageX !== null ? (
            <line x1={averageX} x2={averageX} y1={top} y2={bottom} stroke="var(--kv-text-muted)" strokeWidth={1.25} strokeDasharray="5 4" />
          ) : null}
        </svg>

        {activeRow && !narrow ? (
          <div
            className="kv-panel pointer-events-none absolute z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg"
            style={{ left: tipLeft, top: tipTop, width: tipW }}
            role="status"
          >
            <RowDetails row={activeRow} hint={hint} />
          </div>
        ) : null}
      </div>
      {/* Pole pod wykresem (telefon): stała wysokość — nic nie skacze. */}
      {narrow ? (
        <div className="min-h-[7.5rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activeRow ? (
            <RowDetails row={activeRow} hint={hint} />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">Dotknij wiersza — tu pojawią się liczby; drugie dotknięcie otwiera go w tabeli.</div>
          )}
        </div>
      ) : null}
      <div className="px-1 pt-2 text-[12px] text-[var(--kv-text-subtle)]">{note}</div>
    </div>
  )
}

function RowDetails({ row, hint }: { row: CardRateRow; hint: string }) {
  return (
    <>
      <div className="text-[15px] font-bold text-[var(--kv-text)]">{row.name}</div>
      {row.lines.map((line, index) => (
        <div key={index} className="text-[var(--kv-text-muted)]">{line}</div>
      ))}
      <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div>
    </>
  )
}
