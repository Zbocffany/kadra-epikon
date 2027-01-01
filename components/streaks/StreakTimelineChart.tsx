'use client'

// Oś czasu — druga forma wykresu zakładki Serie → Drużynowe → Wyniki, widok Wszystkie (propozycja zaakceptowana przez
// użytkownika 2027-01-01: „kilka serii na osi czasu”), obok paska formy (belka „Na wykresie”: Pasek formy · Oś czasu):
// - oś pozioma — lata (kalendarz: pytanie brzmi „kiedy”); słupek = seria w miejscu, w którym była: szerokość — od
//   pierwszego do ostatniego meczu (najmniej kilka pikseli), wysokość — rozmiar serii (`size`: mecze, w Golach przy
//   minutach — minuty), od osi zera;
// - pełny kolor — najdłuższe serie: do 10, bez dzielenia równych (`topStreakKeys`; Remisy — 7, a nie 27 z dwumeczowymi),
//   z liczbą nad słupkiem; bledsze — pozostałe serie z tabeli (filtry, okres, szukaj), żeby było widać, czy długa seria
//   to wyjątek; kolor — rodzaj serii (zwycięstwa / bez porażki zielone, remisy szare, porażki / bez zwycięstwa czerwone);
// - seria, która trwa — „trwa” nad słupkiem; podpisy, które by się nałożyły, idą piętro wyżej (z kreską do słupka);
// - obsługa jak wykres Rywali: najechanie (telefon: dotknięcie, liczby w polu pod wykresem) — liczby serii; kliknięcie
//   (telefon: drugie dotknięcie) — tabela z rozwiniętą serią (`onSelect`). Klawiatura: ← → seria, Enter, Escape.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'

import { topStreakKeys, type Streak } from '@/lib/public/streaks/streaks'

export type TimelineDetails = { title: string; lines: readonly string[] }

// Najdłuższe serie w pełnym kolorze — do tylu (bez dzielenia równych).
const TOP_LIMIT = 10
// Blade słupki pozostałych serii — jak mecze poza serią na pasku formy (28%).
const FADED_OPACITY = 0.28
const AXIS_BAND = 22
// Krok podziałki pionowej: najmniejszy, przy którym jest najwyżej 6 odcinków (mecze 1–5, minuty 100–200).
const Y_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000]
const LABEL_H = 12
const RADIUS = 4

// Data meczu → rok z ułamkiem (położenie na osi).
function timeOf(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  return year + ((month - 1) * 30.44 + (day - 1)) / 365.25
}

// Słupek od osi (prosty u dołu) z zaokrąglonym wierzchołkiem.
function columnPath(x0: number, x1: number, yTop: number, yBase: number): string {
  const w = x1 - x0
  const h = yBase - yTop
  if (w <= 0 || h <= 0) return ''
  const r = Math.min(RADIUS, w / 2, h)
  return `M${x0},${yBase}V${yTop + r}A${r},${r} 0 0 1 ${x0 + r},${yTop}H${x1 - r}A${r},${r} 0 0 1 ${x1},${yTop + r}V${yBase}Z`
}

type Column = { streak: Streak; x0: number; x1: number; center: number; top: boolean }
type Label = { key: string; text: string; x: number; y: number; anchor: 'start' | 'middle' | 'end'; columnTop: number; live: boolean }

export default function StreakTimelineChart({
  streaks,
  from,
  to,
  color,
  title,
  height: heightLabel,
  details,
  onSelect,
}: {
  // Serie z tabeli (od 2 meczów), dowolna kolejność.
  streaks: readonly Streak[]
  // Lata osi (włącznie).
  from: number
  to: number
  // Kolor rodzaju serii.
  color: string
  // Co pokazano („serie zwycięstw z rzędu”).
  title: string
  // Co mierzy wysokość słupka („liczba meczów”, „minuty”).
  height: string
  // Dymek: nagłówek i linijki (daty, bilans, trener, co przerwało).
  details: (streak: Streak) => TimelineDetails
  onSelect: (streak: Streak) => void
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

  const topKeys = useMemo(() => topStreakKeys(streaks, TOP_LIMIT), [streaks])
  const ordered = useMemo(() => [...streaks].sort((a, b) => timeOf(a.first.date) - timeOf(b.first.date)), [streaks])

  const narrow = width < 640
  const padLeft = narrow ? 24 : 32
  const padRight = narrow ? 6 : 10
  const plotW = Math.max(width - padLeft - padRight, 40)
  const plotH = narrow ? 170 : 220
  const minW = narrow ? 3 : 4
  const t0 = from
  const t1 = Math.max(to + 1, from + 1)
  const x = (time: number) => padLeft + ((time - t0) / (t1 - t0)) * plotW

  // Skala pionowa: od zera do najdłuższej serii, zaokrąglonej w górę do kroku podziałki.
  const longest = Math.max(2, ...streaks.map((streak) => streak.size))
  const yStep = Y_STEPS.find((step) => longest / step <= 6) ?? Y_STEPS[Y_STEPS.length - 1]
  const yMax = Math.ceil(longest / yStep) * yStep
  const yTicks: number[] = []
  for (let value = 0; value <= yMax; value += yStep) yTicks.push(value)
  // Wysokość względem góry pola wykresu (0 = yMax).
  const yRel = (value: number) => plotH - (value / yMax) * plotH

  // Słupki: od pierwszego do ostatniego meczu, najmniej `minW` (wyśrodkowane), w polu wykresu.
  const columns: Column[] = ordered.map((streak) => {
    let x0 = x(timeOf(streak.first.date))
    let x1 = x(timeOf(streak.last.date))
    if (x1 - x0 < minW) {
      const mid = (x0 + x1) / 2
      x0 = mid - minW / 2
      x1 = mid + minW / 2
    }
    x0 = Math.max(padLeft, Math.min(x0, padLeft + plotW - minW))
    x1 = Math.min(padLeft + plotW, Math.max(x1, x0 + minW))
    return { streak, x0, x1, center: (x0 + x1) / 2, top: topKeys.has(streak.key) }
  })

  // Podpisy: liczba nad najdłuższymi, „trwa” nad serią, która trwa. Od najdłuższej (najbliżej swojego słupka); gdy
  // podpis nałożyłby się na inny — piętro wyżej.
  const placed: Array<{ left: number; right: number; y: number }> = []
  const labels: Label[] = []
  const labelOrder = columns
    .filter((column) => column.top || column.streak.live)
    .sort((a, b) => b.streak.size - a.streak.size || a.center - b.center)
  for (const column of labelOrder) {
    const text = [column.top ? String(column.streak.size) : null, column.streak.live ? 'trwa' : null].filter(Boolean).join(' · ')
    const textW = text.length * 6.4 + 2
    let anchor: Label['anchor'] = 'middle'
    let left = column.center - textW / 2
    if (left < padLeft) {
      anchor = 'start'
      left = Math.max(padLeft, column.x0)
    } else if (left + textW > padLeft + plotW) {
      anchor = 'end'
      left = Math.min(padLeft + plotW, column.x1) - textW
    }
    const right = left + textW
    const columnTop = yRel(column.streak.size)
    let y = columnTop - 4
    while (placed.some((other) => left < other.right + 3 && right > other.left - 3 && Math.abs(other.y - y) < LABEL_H)) y -= LABEL_H
    placed.push({ left, right, y })
    labels.push({ key: column.streak.key, text, x: anchor === 'start' ? left : anchor === 'end' ? right : column.center, y, anchor, columnTop, live: column.streak.live })
  }
  const highestLabel = Math.min(0, ...labels.map((label) => label.y - 10))
  const topPad = Math.max(16, -highestLabel + 6)
  const base = topPad + plotH
  const height = base + AXIS_BAND

  // Lata na osi: krok, przy którym podpisy mają co najmniej ~44 px (telefon ~36).
  const perYear = plotW / (t1 - t0)
  const xStep = [5, 10, 20, 25, 50].find((step) => step * perYear >= (narrow ? 36 : 44)) ?? 50
  const xTicks: number[] = []
  for (let year = Math.ceil(t0 / xStep) * xStep; year <= t1; year += xStep) xTicks.push(year)

  // Seria pod kursorem: słupek, nad którym jest (z zapasem 3 px), inaczej najbliższy w promieniu 8 px.
  const columnAt = (clientX: number, target: SVGSVGElement): number | null => {
    const px = clientX - target.getBoundingClientRect().left
    let best: number | null = null
    let bestScore = Infinity
    for (let index = 0; index < columns.length; index += 1) {
      const column = columns[index]
      const inside = px >= column.x0 - 3 && px <= column.x1 + 3
      const near = Math.min(Math.abs(px - column.x0), Math.abs(px - column.x1))
      if (!inside && near > 8) continue
      // Nad słupkiem — najbliższy środek; obok — dopiero gdy żaden nie jest pod kursorem.
      const score = inside ? Math.abs(px - column.center) : 1000 + near
      if (score < bestScore) {
        best = index
        bestScore = score
      }
    }
    return best
  }

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerType !== 'mouse') return
    if (touch) setTouch(false)
    setActive(columnAt(event.clientX, event.currentTarget))
  }

  function onPointerDown(event: PointerEvent<SVGSVGElement>) {
    pointerRef.current = { type: event.pointerType, x: event.clientX, y: event.clientY, time: event.timeStamp }
    setTouch(event.pointerType !== 'mouse')
  }

  // Dotyk: pierwsze dotknięcie słupka — liczby, drugie (ten sam słupek) — tabela.
  function onPointerUp(event: PointerEvent<SVGSVGElement>) {
    const down = pointerRef.current
    if (!down || down.type === 'mouse') return
    if (Math.abs(event.clientX - down.x) > 10 || Math.abs(event.clientY - down.y) > 10 || event.timeStamp - down.time > 700) return
    const index = columnAt(event.clientX, event.currentTarget)
    if (index === null) return
    if (active !== index) setActive(index)
    else onSelect(columns[index].streak)
  }

  function onClick(event: MouseEvent<SVGSVGElement>) {
    if (pointerRef.current && pointerRef.current.type !== 'mouse') return
    const index = columnAt(event.clientX, event.currentTarget)
    if (index !== null) onSelect(columns[index].streak)
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (columns.length === 0) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      setActive((current) => Math.min(columns.length - 1, Math.max(0, (current ?? (delta > 0 ? -1 : columns.length)) + delta)))
    } else if (event.key === 'Enter' && active !== null) {
      event.preventDefault()
      onSelect(columns[active].streak)
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }

  const activeColumn = active !== null ? columns[active] ?? null : null
  const activeDetails = activeColumn ? details(activeColumn.streak) : null
  const hintText = touch || narrow ? 'Dotknij jeszcze raz — seria w tabeli' : 'Kliknij — seria w tabeli'

  // Dymek (komputer): obok wskazanego słupka, u góry pola wykresu.
  const tipW = 300
  const tipLeft = activeColumn ? (activeColumn.x1 + 12 + tipW <= width ? activeColumn.x1 + 12 : Math.max(0, activeColumn.x0 - 12 - tipW)) : 0

  const frame = 'kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-2 pt-2 sm:px-3'
  const heading = <div className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Serie na osi czasu · {title}</div>

  if (streaks.length === 0) {
    return (
      <div className={frame}>
        {heading}
        <div className="flex h-32 items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak serii pasujących do filtrów</div>
      </div>
    )
  }

  return (
    <div className={frame}>
      {heading}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 pb-2 text-[12px] font-semibold text-[var(--kv-text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <svg width={14} height={10} aria-hidden><rect x={0} y={0} width={14} height={10} rx={2} fill={color} /></svg>
          Najdłuższe (do {TOP_LIMIT}, równe razem)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width={14} height={10} aria-hidden><rect x={0} y={0} width={14} height={10} rx={2} fill={color} fillOpacity={FADED_OPACITY} /></svg>
          Pozostałe serie
        </span>
        <span className="text-[var(--kv-text-subtle)]">Wysokość — {heightLabel}</span>
      </div>
      <div ref={boxRef} className="relative" style={{ height }}>
        <svg
          width={width}
          height={height}
          className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
          role="group"
          tabIndex={0}
          aria-label={`Serie na osi czasu: ${title}. Strzałki w lewo i w prawo — seria, Enter — seria w tabeli.`}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerMove={onPointerMove}
          onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
          onClick={onClick}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
        >
          {/* Siatka pozioma i liczby meczów z lewej. */}
          {yTicks.map((value) => {
            const ty = Math.round(topPad + yRel(value)) + 0.5
            return (
              <g key={value}>
                <line x1={padLeft} x2={padLeft + plotW} y1={ty} y2={ty} stroke={value === 0 ? 'var(--kv-text-subtle)' : 'var(--kv-chart-grid)'} />
                <text x={padLeft - 6} y={ty + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{value}</text>
              </g>
            )
          })}
          {/* Lata pod osią. */}
          {xTicks.map((year) => {
            const tx = Math.round(x(year)) + 0.5
            return (
              <g key={year}>
                <line x1={tx} x2={tx} y1={base} y2={base + 4} stroke="var(--kv-text-subtle)" />
                <text x={tx} y={base + 16} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{year}</text>
              </g>
            )
          })}
          {/* Słupki: najpierw blade, na nich najdłuższe. */}
          {[false, true].map((strong) =>
            columns.map((column, index) =>
              column.top === strong ? (
                <path
                  key={`${column.streak.key}:${strong ? 1 : 0}`}
                  d={columnPath(column.x0, column.x1, topPad + yRel(column.streak.size), base - 0.5)}
                  fill={color}
                  fillOpacity={strong || active === index ? 1 : FADED_OPACITY}
                  stroke={active === index ? 'var(--kv-text)' : undefined}
                  strokeWidth={active === index ? 1.5 : undefined}
                />
              ) : null
            )
          )}
          {/* Podpisy; przesunięty wyżej — kreska do słupka. */}
          {labels.map((label) => (
            <g key={label.key}>
              {label.y < label.columnTop - 4 ? (
                <line
                  x1={label.anchor === 'middle' ? label.x : label.anchor === 'start' ? label.x + 4 : label.x - 4}
                  x2={label.anchor === 'middle' ? label.x : label.anchor === 'start' ? label.x + 4 : label.x - 4}
                  y1={topPad + label.y + 3}
                  y2={topPad + label.columnTop - 2}
                  stroke="var(--kv-text-subtle)"
                  strokeOpacity={0.6}
                />
              ) : null}
              <text
                x={label.x}
                y={topPad + label.y}
                textAnchor={label.anchor}
                className={`text-[11px] font-bold tabular-nums ${label.live && label.text === 'trwa' ? 'fill-[var(--kv-green-bright)]' : 'fill-[var(--kv-text)]'}`}
              >
                {label.text}
              </text>
            </g>
          ))}
        </svg>

        {activeColumn && activeDetails && !narrow ? (
          <div
            className="kv-panel pointer-events-none absolute z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg"
            style={{ left: tipLeft, top: 4, width: tipW }}
            role="status"
          >
            <Details details={activeDetails} hint={hintText} />
          </div>
        ) : null}
      </div>
      {/* Pole pod wykresem (telefon): stała wysokość — nic nie skacze. */}
      {narrow ? (
        <div className="min-h-[8.5rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activeDetails ? (
            <Details details={activeDetails} hint={hintText} />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">Dotknij słupka — tu pojawią się liczby serii; drugie dotknięcie otwiera ją w tabeli.</div>
          )}
        </div>
      ) : null}
      <div className="px-1 pt-2 text-[12px] text-[var(--kv-text-subtle)]">
        Słupek to seria: szerokość — od pierwszego do ostatniego meczu, wysokość — {heightLabel}. Kliknij słupek, aby zobaczyć serię w tabeli.
      </div>
    </div>
  )
}

function Details({ details, hint }: { details: TimelineDetails; hint: string }) {
  return (
    <>
      <div className="text-[15px] font-bold text-[var(--kv-text)]">{details.title}</div>
      {details.lines.map((line, index) => (
        <div key={index} className="text-[var(--kv-text-muted)]">{line}</div>
      ))}
      <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div>
    </>
  )
}
