'use client'

// Wykres Kluby → Wiek → Wszystkie / Wg krajów (forma „Wykres”, 2026-12-27, tabela 9 punktów zaakceptowana przez
// użytkownika) — ładowany dopiero po wybraniu formy. Jeden wiersz = klub albo kraj z listy (20 z największą liczbą
// występów, od najmłodszego średniego wieku): kropka — średni wiek w dniu meczu, kreska — od najmłodszego do
// najstarszego występu, przerywana pionowa linia — średnia całej listy. Oś = lata życia, nie od zera (liczy się
// położenie). Liczba średniej za wierszem. Najechanie (telefon: dotknięcie, liczby w polu pod wykresem) — liczby;
// kliknięcie (telefon: drugie dotknięcie) — tabela z tym wierszem. Klawiatura: ↑ ↓ wiersz, Enter, Escape.
// Kolory: jedna seria — zieleń wykresów (`--kv-chart-mark`), kreska tą samą barwą, przygaszona.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { DAYS_PER_YEAR, formatAgeYears } from '@/lib/public/matches/age'

export type AgeRangeRow = {
  id: string
  name: string
  // Telefon: krótsza nazwa.
  short: string
  // Wiek w dniach (średni, najmłodszy, najstarszy występ).
  average: number
  low: number | null
  high: number | null
  // Linijki dymku pod nazwą.
  lines: string[]
}

const AXIS_BAND = 22
const YEAR_STEPS = [1, 2, 5, 10]
const MARK = 'var(--kv-chart-mark)'
const MARK_ACTIVE = 'var(--kv-chart-mark-active)'

const years = (days: number) => days / DAYS_PER_YEAR

export default function ClubAgeRangeChart({
  rows,
  title,
  average,
  selectWhat,
  note,
  onSelect,
  ariaLabel,
}: {
  rows: readonly AgeRangeRow[]
  title: string
  // Średnia całej listy (dni) — przerywana linia; null — bez linii.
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

  // Oś lat życia: od najmłodszego do najstarszego występu wśród wierszy (pełne lata, z zapasem pół roku).
  let minAge = Infinity
  let maxAge = -Infinity
  for (const row of rows) {
    for (const value of [row.average, row.low, row.high]) {
      if (value === null) continue
      minAge = Math.min(minAge, years(value))
      maxAge = Math.max(maxAge, years(value))
    }
  }
  if (!Number.isFinite(minAge)) {
    minAge = 20
    maxAge = 30
  }
  const a0 = Math.floor(minAge - 0.5)
  const a1 = Math.ceil(maxAge + 0.5)
  const x = (days: number) => nameW + ((years(days) - a0) / (a1 - a0)) * plotW
  const yearW = plotW / (a1 - a0)
  const step = YEAR_STEPS.find((candidate) => candidate * yearW >= 34) ?? 20
  const ticks: number[] = []
  for (let age = Math.ceil(a0 / step) * step; age <= a1; age += step) ticks.push(age)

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

  // Dymek (komputer): za kropką wskazanego wiersza, pod nim (przy dole — nad nim).
  const tipW = 300
  const tipH = 30 + (activeRow ? activeRow.lines.length * 19 : 0) + 22
  const rowTop = active !== null ? top + active * rowH : 0
  const tipTop = rowTop + rowH + 4 + tipH > height && rowTop - tipH - 4 >= 0 ? rowTop - tipH - 4 : rowTop + rowH + 4
  const anchorX = activeRow ? x(activeRow.high ?? activeRow.average) : nameW
  const tipLeft = anchorX + 12 + tipW <= width ? anchorX + 12 : Math.max(0, anchorX - 12 - tipW)
  const averageX = average !== null ? Math.round(x(average)) + 0.5 : null
  const hint = touch || narrow ? `Dotknij jeszcze raz — ${selectWhat}` : `Kliknij — ${selectWhat}`

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-2 pt-2 sm:px-3">
      <div className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</div>
      {/* Legenda: kropka, kreska, przerywana średnia listy. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 pb-2 text-[12px] font-semibold text-[var(--kv-text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <svg width={12} height={12} aria-hidden><circle cx={6} cy={6} r={5} fill={MARK} /></svg>
          średni wiek w dniu meczu
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width={22} height={10} aria-hidden>
            <line x1={2} x2={20} y1={5} y2={5} stroke={MARK} strokeOpacity={0.5} strokeWidth={2} strokeLinecap="round" />
            <line x1={2} x2={2} y1={2} y2={8} stroke={MARK} strokeOpacity={0.5} strokeWidth={2} strokeLinecap="round" />
            <line x1={20} x2={20} y1={2} y2={8} stroke={MARK} strokeOpacity={0.5} strokeWidth={2} strokeLinecap="round" />
          </svg>
          od najmłodszego do najstarszego
        </span>
        {average !== null ? (
          <span className="inline-flex items-center gap-1.5">
            <svg width={10} height={14} aria-hidden><line x1={5} x2={5} y1={1} y2={13} stroke="var(--kv-text-muted)" strokeWidth={1.25} strokeDasharray="3 2" /></svg>
            średnio na liście: {formatAgeYears(average)}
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
          aria-label={`${ariaLabel}. Strzałki w górę i w dół — wiersz, Enter — wiersz w tabeli.`}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerMove={onPointerMove}
          onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
          onClick={onClick}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
        >
          {/* Siatka lat życia i podpisy (u góry, przy długiej liście także na dole). */}
          {ticks.map((age) => {
            const tx = Math.round(nameW + ((age - a0) / (a1 - a0)) * plotW) + 0.5
            return (
              <g key={age}>
                <line x1={tx} x2={tx} y1={top} y2={bottom} stroke="var(--kv-chart-grid)" />
                <text x={tx} y={top - 8} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{age}</text>
                {rows.length > 12 ? (
                  <text x={tx} y={bottom + 15} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{age}</text>
                ) : null}
              </g>
            )
          })}
          {averageX !== null ? (
            <line x1={averageX} x2={averageX} y1={top} y2={bottom} stroke="var(--kv-text-muted)" strokeWidth={1.25} strokeDasharray="5 4" />
          ) : null}

          {rows.map((row, index) => {
            const center = top + index * rowH + rowH / 2
            const isActive = active === index
            const fill = isActive ? MARK_ACTIVE : MARK
            const low = row.low !== null ? x(row.low) : null
            const high = row.high !== null ? x(row.high) : null
            return (
              <g key={row.id}>
                {isActive ? <rect x={0} y={top + index * rowH} width={width} height={rowH} fill="var(--kv-text-subtle)" fillOpacity={0.1} /> : null}
                <text
                  x={nameW - 8}
                  y={center + 4}
                  textAnchor="end"
                  className={`text-[12px] ${isActive ? 'fill-[var(--kv-text)] font-bold' : 'fill-[var(--kv-text-muted)] font-semibold'}`}
                >
                  {narrow ? row.short : row.name}
                </text>
                {low !== null && high !== null && high - low >= 1 ? (
                  <g stroke={fill} strokeOpacity={isActive ? 0.75 : 0.5} strokeWidth={2} strokeLinecap="round">
                    <line x1={low} x2={high} y1={center} y2={center} />
                    <line x1={low} x2={low} y1={center - 4} y2={center + 4} />
                    <line x1={high} x2={high} y1={center - 4} y2={center + 4} />
                  </g>
                ) : null}
                {/* Kropka z obwódką w kolorze tła — odcina się od kreski i linii średniej. */}
                <circle cx={x(row.average)} cy={center} r={isActive ? 6 : 5} fill={fill} stroke="var(--kv-row-bg)" strokeWidth={2} />
                <text x={nameW + plotW + 8} y={center + 4} className={`text-[12px] tabular-nums ${isActive ? 'fill-[var(--kv-text)] font-bold' : 'fill-[var(--kv-text-muted)] font-semibold'}`}>
                  {formatAgeYears(row.average)}
                </text>
              </g>
            )
          })}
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

function RowDetails({ row, hint }: { row: AgeRangeRow; hint: string }) {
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
