'use client'

// Wykres karty Rywale → Ogólne (forma „Wykres”, 2026-12-28, tabela 9 punktów zaakceptowana przez użytkownika) — ładowany
// dopiero po wybraniu formy. Poziome słupki z odcinkami w kolejności legendy, np. zwycięstwa / remisy / porażki Polski:
// - Wszyscy — 20 rywali z największą liczbą meczów (bilans z każdym rywalem);
// - Pierwszy mecz — nowi rywale według dekad pierwszego meczu (wygrany / remis / przegrany pierwszy mecz);
// - Bramki → Wszyscy („Atak i obrona”, 2026-12-29, `diverging`) — dwa słupki od wspólnej osi pośrodku: pierwszy odcinek
//   w lewo (stracone na mecz), drugi w prawo (zdobyte na mecz), ta sama skala po obu stronach, przerywane linie średnich
//   listy (w legendzie z wartościami).
// - Miasta i stadiony → Frekwencja (2026-12-31, `background`) — pełny słupek średniej na bladym tle rekordu (ten sam
//   kolor, przezroczysty), podziałka w tysiącach („50 tys.”, `tickFormat`).
// Odcinki od osi, 2 px przerwy między nimi (szary remis rozdziela zielony i czerwony), koniec słupka zaokrąglony (4 px),
// przy osi prosty; z prawej napis od karty („9-7-2”). Układ i obsługa jak PlayerOpponentsChart: najechanie (telefon:
// dotknięcie, liczby w polu pod wykresem) — liczby; kliknięcie (telefon: drugie dotknięcie) — wiersz w tabeli.
// Klawiatura: ↑ ↓ wiersz, Enter, Escape.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'

// opacity — blade tło słupka (`background`); bez niej — pełny kolor.
export type RivalsBarLegend = { key: string; label: string; color: string; opacity?: number }

export type RivalsBarRow = {
  id: string
  name: string
  // Telefon: krótsza nazwa.
  short: string
  // Wartości odcinków w kolejności legendy.
  segments: readonly number[]
  // Napis z prawej (np. bilans „9-7-2”).
  value: string
  // Linijki dymku pod nazwą.
  lines: readonly string[]
  // Blade tło od osi do tej wartości (np. rekord za słupkiem średniej) — kolor z `backgroundLegend`.
  background?: number
}

// Tryb dwustronny: średnie listy [lewa, prawa] (przerywane linie; null — bez linii) i ich opis w legendzie.
export type RivalsBarDiverging = { averages: readonly [number, number] | null; averageLabel: string }

const AXIS_BAND = 22
// Do 100 — liczby meczów; dalej — widzowie (Frekwencja: średnio do ok. 100 tys., razem do ok. 3 mln).
const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000, 200000, 250000, 500000, 1000000, 2000000, 2500000, 5000000]
// Tryb dwustronny — średnie na mecz (ułamki).
const FRACTION_STEPS = [0.25, 0.5, 1, 2, 5]
const BAR_H = 12
const RADIUS = 4
const GAP = 2

// Odcinek od x0 do x1: prosty, ostatni z zaokrąglonym końcem (w trybie dwustronnym lewy słupek — z lewej).
function barPath(x0: number, x1: number, y: number, h: number, rounded: boolean, roundLeft = false): string {
  const w = x1 - x0
  if (w <= 0) return ''
  if (!rounded) return `M${x0},${y}H${x1}V${y + h}H${x0}Z`
  const r = Math.min(RADIUS, w, h / 2)
  if (roundLeft) return `M${x1},${y}H${x0 + r}A${r},${r} 0 0 0 ${x0},${y + r}V${y + h - r}A${r},${r} 0 0 0 ${x0 + r},${y + h}H${x1}Z`
  return `M${x0},${y}H${x1 - r}A${r},${r} 0 0 1 ${x1},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x1 - r},${y + h}H${x0}Z`
}

const tickText = (value: number) => (Number.isInteger(value) ? String(value) : String(value).replace('.', ','))

export default function RivalsBarsChart({
  rows,
  legend,
  title,
  note,
  hint,
  onSelect,
  ariaLabel,
  valueWidth = [112, 84],
  diverging,
  backgroundLegend,
  tickFormat = tickText,
}: {
  rows: readonly RivalsBarRow[]
  legend: readonly RivalsBarLegend[]
  title: string
  // Zdanie pod wykresem (skąd wiersze i w jakiej kolejności).
  note: string
  // Co otwiera kliknięcie („rywal w tabeli”).
  hint: string
  onSelect: (id: string) => void
  ariaLabel: string
  // Miejsce na napis z prawej: komputer, telefon (px).
  valueWidth?: readonly [number, number]
  diverging?: RivalsBarDiverging
  // Blade tło słupków (`RivalsBarRow.background`) — kolor, przezroczystość i podpis w legendzie.
  backgroundLegend?: RivalsBarLegend
  // Podpisy podziałki (np. „50 tys.”).
  tickFormat?: (value: number) => string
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
  const nameW = narrow ? 104 : 190
  const padRight = narrow ? valueWidth[1] : valueWidth[0]
  const plotW = Math.max(width - nameW - padRight, 40)
  const top = AXIS_BAND
  const bottom = top + rows.length * rowH
  const height = bottom + (rows.length > 12 ? AXIS_BAND : 6)
  const totalOf = (row: RivalsBarRow) => row.segments.reduce((sum, value) => sum + value, 0)
  const reachOf = (row: RivalsBarRow) => Math.max(totalOf(row), row.background ?? 0)

  // Oś od zera do najdłuższego słupka, zaokrąglonego w górę do kroku podziałki (krok liczony od zaokrąglonej osi).
  // Dwustronny: oś pośrodku, po każdej stronie połowa szerokości, skala do najdłuższego słupka z obu stron.
  const half = diverging ? plotW / 2 : plotW
  const axisX = diverging ? nameW + half : nameW
  const highest = diverging
    ? Math.max(0.5, ...rows.flatMap((row) => [row.segments[0] ?? 0, row.segments[1] ?? 0]), ...(diverging.averages ?? []))
    : Math.max(1, ...rows.map(reachOf))
  const roundUp = (step: number) => Math.ceil(highest / step - 1e-9) * step
  const steps = diverging ? FRACTION_STEPS : STEPS
  const step = steps.find((candidate) => (candidate / roundUp(candidate)) * half >= 44) ?? steps.find((candidate) => candidate >= highest) ?? steps[steps.length - 1]
  const max = roundUp(step)
  const x = (value: number) => nameW + (value / max) * plotW
  // Dwustronny: wartość w lewo (strona 0) albo w prawo (strona 1) od osi.
  const sideX = (value: number, side: number) => axisX + (side === 0 ? -1 : 1) * (value / max) * half
  const ticks: number[] = []
  for (let i = 0; i * step <= max + 1e-9; i += 1) ticks.push(i * step)
  const tickXs: Array<{ key: string; x: number; label: string }> = diverging
    ? ticks.flatMap((tick) => (tick === 0
      ? [{ key: '0', x: axisX, label: '0' }]
      : [{ key: `l${tick}`, x: sideX(tick, 0), label: tickFormat(tick) }, { key: `r${tick}`, x: sideX(tick, 1), label: tickFormat(tick) }]))
    : ticks.map((tick) => ({ key: String(tick), x: x(tick), label: tickFormat(tick) }))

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
  const anchorX = activeRow ? (diverging ? sideX(activeRow.segments[1] ?? 0, 1) : x(reachOf(activeRow))) : nameW
  const tipLeft = anchorX + 12 + tipW <= width ? anchorX + 12 : Math.max(0, anchorX - 12 - tipW)
  const hintText = touch || narrow ? `Dotknij jeszcze raz — ${hint}` : `Kliknij — ${hint}`

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-2 pt-2 sm:px-3">
      <div className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 pb-2 text-[12px] font-semibold text-[var(--kv-text-muted)]">
        {legend.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1.5">
            <svg width={14} height={10} aria-hidden><rect x={0} y={0} width={14} height={10} rx={2} fill={item.color} /></svg>
            {item.label}
          </span>
        ))}
        {backgroundLegend ? (
          <span className="inline-flex items-center gap-1.5">
            <svg width={14} height={10} aria-hidden><rect x={0} y={0} width={14} height={10} rx={2} fill={backgroundLegend.color} fillOpacity={backgroundLegend.opacity ?? 1} /></svg>
            {backgroundLegend.label}
          </span>
        ) : null}
        {diverging?.averages ? (
          <span className="inline-flex items-center gap-1.5">
            <svg width={14} height={10} aria-hidden><line x1={7} x2={7} y1={0} y2={10} stroke="var(--kv-text-muted)" strokeWidth={1.5} strokeDasharray="3 2" /></svg>
            {diverging.averageLabel}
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
          {/* Siatka i podpisy osi (u góry, przy długiej liście także na dole). */}
          {tickXs.map((tick) => {
            const tx = Math.round(tick.x) + 0.5
            return (
              <g key={tick.key}>
                <line x1={tx} x2={tx} y1={top} y2={bottom} stroke="var(--kv-chart-grid)" />
                <text x={tx} y={top - 8} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{tick.label}</text>
                {rows.length > 12 ? (
                  <text x={tx} y={bottom + 15} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{tick.label}</text>
                ) : null}
              </g>
            )
          })}
          {/* Dwustronny: oś pośrodku i przerywane średnie listy (pod słupkami). */}
          {diverging ? <line x1={Math.round(axisX) + 0.5} x2={Math.round(axisX) + 0.5} y1={top} y2={bottom} stroke="var(--kv-text-subtle)" /> : null}
          {diverging?.averages
            ? diverging.averages.map((value, side) => {
                const ax = Math.round(sideX(value, side)) + 0.5
                return <line key={side} x1={ax} x2={ax} y1={top} y2={bottom} stroke="var(--kv-text-muted)" strokeWidth={1.5} strokeDasharray="4 3" />
              })
            : null}

          {rows.map((row, index) => {
            const rowY = top + index * rowH
            const center = rowY + rowH / 2
            const barY = center - BAR_H / 2
            const isActive = active === index
            const lastShown = row.segments.reduce((last, value, segment) => (value > 0 ? segment : last), -1)
            let start = 0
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
                {!diverging && backgroundLegend && (row.background ?? 0) > 0 ? (
                  <path d={barPath(x(0), x(row.background ?? 0), barY, BAR_H, true)} fill={backgroundLegend.color} fillOpacity={backgroundLegend.opacity ?? 1} />
                ) : null}
                {diverging ? row.segments.slice(0, 2).map((value, segment) => {
                  if (value <= 0) return null
                  // Przerwa 2 px przy osi (po 1 px z każdej strony).
                  const from = axisX + (segment === 0 ? -GAP / 2 : GAP / 2)
                  const to = sideX(value, segment)
                  return segment === 0
                    ? <path key={segment} d={barPath(Math.min(to, from), from, barY, BAR_H, true, true)} fill={legend[segment]?.color ?? 'var(--kv-chart-mark)'} />
                    : <path key={segment} d={barPath(from, Math.max(to, from), barY, BAR_H, true)} fill={legend[segment]?.color ?? 'var(--kv-chart-mark)'} />
                }) : row.segments.map((value, segment) => {
                  if (value <= 0) return null
                  // Przerwa 2 px przed każdym odcinkiem poza pierwszym narysowanym.
                  const x0 = x(start) + (start > 0 ? GAP : 0)
                  start += value
                  return <path key={segment} d={barPath(x0, x(start), barY, BAR_H, segment === lastShown)} fill={legend[segment]?.color ?? 'var(--kv-chart-mark)'} />
                })}
                {/* Dwustronny na telefonie bez napisu z prawej — miejsce dla słupków, liczby w polu pod wykresem. */}
                {narrow && diverging ? null : (
                  <text x={nameW + plotW + 8} y={center + 4} className={`text-[12px] tabular-nums ${isActive ? 'fill-[var(--kv-text)] font-bold' : 'fill-[var(--kv-text-muted)] font-semibold'}`}>
                    {row.value}
                  </text>
                )}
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
            <RowDetails row={activeRow} hint={hintText} />
          </div>
        ) : null}
      </div>
      {/* Pole pod wykresem (telefon): stała wysokość — nic nie skacze. */}
      {narrow ? (
        <div className="min-h-[7.5rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activeRow ? (
            <RowDetails row={activeRow} hint={hintText} />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">Dotknij wiersza — tu pojawią się liczby; drugie dotknięcie otwiera go w tabeli.</div>
          )}
        </div>
      ) : null}
      <div className="px-1 pt-2 text-[12px] text-[var(--kv-text-subtle)]">{note}</div>
    </div>
  )
}

function RowDetails({ row, hint }: { row: RivalsBarRow; hint: string }) {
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
