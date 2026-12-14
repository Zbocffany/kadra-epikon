'use client'

// Wykres Piłkarzy → Gole → Z ławki (forma „Wykres”, Polska; decyzja użytkownika 2026-12-09) — ładowany dopiero po
// wybraniu formy. Gole według dekad: słupek = wszystkie gole dekady, dolna część — z 1. składu, górna — po wejściu
// z ławki; nad słupkiem procent goli z ławki. Samo porównanie „1. skład a ławka” to jedna proporcja (jest w ramce) —
// wykres ma sens dopiero na osi czasu: widać, jak rosła rola rezerwowych (więcej dozwolonych zmian).
// Kolory: dwa stopnie jednej zieleni (`--kv-chart-stack-base` / `--kv-chart-stack-top`, sprawdzone walidatorem palety
// w obu motywach), część „z ławki” wyraźniejsza; między częściami 2 px przerwy w kolorze tła. Legenda nad wykresem.
// Gole wszystkich zawodników w zakresie filtrów (nie tylko lista widoku). Dekady jak w Debiutach (1981–1990), oś ciągła.
// Najechanie (telefon: dotknięcie) — liczby dekady. Bez przejścia do tabeli: widok nie ma grup dekad do rozwinięcia,
// a przejście z nałożonym filtrem okazało się nieczytelne (zasada wykresów, sekcja 18). Klawiatura: strzałki.
// Belka „Na wykresie” (2026-12-14, po uwagach testerów — druga belka przy każdym wykresie, `show`): „Gole” (słupki
// z dwiema częściami, jak wyżej) albo „% z ławki” — sama część goli z ławki (słupek w kolorze części „z ławki”, skala
// w procentach), żeby trend był czytelny bez porównywania wysokości dwóch części.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'

export type SubGoalsDecade = {
  // Pierwszy rok dekady (1981, 1991…).
  start: number
  starters: number
  subs: number
}

type Slot = SubGoalsDecade & { label: string; total: number }

const PAD_LEFT = 34
const PAD_RIGHT = 10
// Miejsce nad najwyższym słupkiem na podpis procentu.
const TOP_BAND = 22
const AXIS_BAND = 24
const MAX_BAR = 36
const SEGMENT_GAP = 2
const BASE_FILL = 'var(--kv-chart-stack-base)'
const TOP_FILL = 'var(--kv-chart-stack-top)'

// Skok podziałki: 1 / 2 / 5 × 10^n, tak żeby wyszło najwyżej `maxTicks` odstępów.
function niceStep(range: number, maxTicks: number): number {
  const raw = Math.max(range, 1) / maxTicks
  const power = 10 ** Math.floor(Math.log10(raw))
  for (const factor of [1, 2, 5, 10]) {
    if (factor * power >= raw) return factor * power
  }
  return 10 * power
}

function goalsWord(count: number): string {
  if (count === 1) return 'gol'
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'gole' : 'goli'
}

function percent(part: number, total: number): string {
  return total > 0 ? `${Math.round((100 * part) / total)}%` : '–'
}

// Słupek z zaokrąglonym końcem u góry, prosto przy osi.
function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

export type SubGoalsChartShow = 'goals' | 'share'

export default function SubGoalsChart({ decades, show }: { decades: readonly SubGoalsDecade[]; show: SubGoalsChartShow }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1024 : Math.min(window.innerWidth, 1200)))
  const [active, setActive] = useState<number | null>(null)
  // Dotyk (telefon): dotknięcie = liczby (w polu pod wykresem). Mysz: najechanie = liczby w dymku.
  const [touch, setTouch] = useState(false)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setWidth(box.clientWidth))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  // Ciągła oś: od pierwszej do ostatniej dekady z golami, puste dekady bez słupka.
  const byStart = new Map(decades.map((decade) => [decade.start, decade]))
  const slots: Slot[] = []
  if (decades.length > 0) {
    const first = Math.min(...decades.map((decade) => decade.start))
    const last = Math.max(...decades.map((decade) => decade.start))
    for (let start = first; start <= last; start += 10) {
      const decade = byStart.get(start)
      const starters = decade?.starters ?? 0
      const subs = decade?.subs ?? 0
      slots.push({ start, starters, subs, total: starters + subs, label: `${start}–${start + 9}` })
    }
  }

  const narrow = width < 640
  const plotH = narrow ? 200 : 250
  const plotW = Math.max(width - PAD_LEFT - PAD_RIGHT, 40)
  const n = Math.max(slots.length, 1)
  const slotW = plotW / n
  const plotTop = TOP_BAND
  const plotBottom = plotTop + plotH
  const height = plotBottom + AXIS_BAND

  const share = show === 'share'
  // Część z ławki w procentach (dekada bez goli — brak słupka).
  const shareOf = (slot: Slot) => (slot.total > 0 ? (100 * slot.subs) / slot.total : 0)
  const maxTotal = Math.max(1, ...slots.map((slot) => (share ? shareOf(slot) : slot.total)))
  const step = niceStep(maxTotal, 4)
  const yMax = Math.ceil(maxTotal / step) * step
  const ticks: number[] = []
  for (let value = 0; value <= yMax + 1e-9; value += step) ticks.push(value)
  const y = (value: number) => plotBottom - (value / yMax) * plotH

  const xCenter = (index: number) => PAD_LEFT + (index + 0.5) * slotW
  const barW = Math.min(MAX_BAR, Math.max(4, slotW * 0.6))
  const fullLabels = slotW >= 72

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
    if (index !== null) setActive(index)
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (slots.length === 0) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      setActive((current) => Math.min(slots.length - 1, Math.max(0, (current ?? (delta > 0 ? -1 : slots.length)) + delta)))
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }

  const activeSlot = active !== null ? slots[active] : null
  const tooltipWidth = 220
  const tooltipLeft = active !== null
    ? (xCenter(active) + barW / 2 + 12 + tooltipWidth <= width ? xCenter(active) + barW / 2 + 12 : Math.max(0, xCenter(active) - barW / 2 - 12 - tooltipWidth))
    : 0
  const first = slots[0]
  const last = slots[slots.length - 1]

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-1 pt-2 sm:px-3">
      {/* Tytuł i legenda (dwie serie — legenda zawsze; kolory tylko oznaczają, liczby w tekście). „% z ławki” — jedna
          seria, bez legendy. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 pb-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{share ? 'Część goli z ławki według dekad' : 'Gole według dekad'}</span>
        <span className={`flex items-center gap-3 text-[12px] text-[var(--kv-text-muted)] ${share ? 'hidden' : ''}`}>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: BASE_FILL }} />
            1. skład
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: TOP_FILL }} />
            Z ławki (% nad słupkiem)
          </span>
        </span>
      </div>
      <div ref={boxRef} className="relative" style={{ height }}>
        {slots.length > 0 ? (
          <svg
            width={width}
            height={height}
            className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
            role="group"
            tabIndex={0}
            aria-label={`Wykres goli według dekad, ${first.label} – ${last.label}: gole z 1. składu i z ławki, procent goli z ławki. Strzałki — kolejne dekady.`}
            onPointerDown={(event) => setTouch(event.pointerType !== 'mouse')}
            onPointerMove={onPointerMove}
            onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
          >
            {/* Wskazana dekada — tło całej kolumny (cel większy niż słupek). */}
            {active !== null ? (
              <rect x={PAD_LEFT + active * slotW} y={plotTop - TOP_BAND} width={slotW} height={plotH + TOP_BAND} fill="var(--kv-chart-grid)" />
            ) : null}

            {/* Siatka i podziałki (włoskowate, jednolite). */}
            {ticks.map((value) => (
              <g key={value}>
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(y(value)) + 0.5} y2={Math.round(y(value)) + 0.5} stroke="var(--kv-chart-grid)" />
                <text x={PAD_LEFT - 6} y={y(value) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{share ? `${value}%` : value}</text>
              </g>
            ))}

            {/* Słupki: dół — 1. skład, góra — z ławki (zaokrąglony koniec u góry całego słupka); przerwa 2 px. */}
            {share && slots.map((slot, index) => {
              if (slot.total === 0) return null
              const x = xCenter(index) - barW / 2
              const yShare = y(shareOf(slot))
              return (
                <g key={slot.start}>
                  {slot.subs > 0 ? <path d={roundedTop(x, yShare, barW, plotBottom - yShare, 4)} fill={TOP_FILL} /> : null}
                  <text x={xCenter(index)} y={yShare - 6} textAnchor="middle" className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums">
                    {percent(slot.subs, slot.total)}
                  </text>
                </g>
              )
            })}
            {!share && slots.map((slot, index) => {
              if (slot.total === 0) return null
              const x = xCenter(index) - barW / 2
              const yTotal = y(slot.total)
              const yStarters = y(slot.starters)
              return (
                <g key={slot.start}>
                  {slot.subs > 0 ? (
                    <>
                      <path d={roundedTop(x, yTotal, barW, plotBottom - yTotal, 4)} fill={TOP_FILL} />
                      {slot.starters > 0 ? (
                        <>
                          <rect x={x} y={yStarters} width={barW} height={plotBottom - yStarters} fill={BASE_FILL} />
                          <rect x={x} y={yStarters - SEGMENT_GAP / 2} width={barW} height={SEGMENT_GAP} fill="var(--kv-row-bg)" />
                        </>
                      ) : null}
                    </>
                  ) : (
                    <path d={roundedTop(x, yStarters, barW, plotBottom - yStarters, 4)} fill={BASE_FILL} />
                  )}
                  <text x={xCenter(index)} y={yTotal - 6} textAnchor="middle" className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums">
                    {percent(slot.subs, slot.total)}
                  </text>
                </g>
              )
            })}

            {/* Oś czasu. */}
            <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(plotBottom) + 0.5} y2={Math.round(plotBottom) + 0.5} stroke="var(--kv-chart-grid)" />
            {slots.map((slot, index) => (
              <text key={`x${slot.start}`} x={xCenter(index)} y={plotBottom + 16} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">
                {fullLabels ? slot.label : slot.start}
              </text>
            ))}
          </svg>
        ) : null}

        {/* Dymek (komputer) — obok wskazanego słupka, żeby go nie zasłaniał. */}
        {activeSlot && !narrow ? (
          <div className="kv-panel pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg" style={{ left: tooltipLeft, width: tooltipWidth }} role="status">
            <SlotDetails slot={activeSlot} />
          </div>
        ) : null}
      </div>
      {/* Pole pod wykresem (telefon): stała wysokość — nic nie skacze. */}
      {narrow ? (
        <div className="min-h-[5.25rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activeSlot ? (
            <SlotDetails slot={activeSlot} />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">Dotknij dekady na wykresie — tu pojawią się liczby: gole z 1. składu i z ławki.</div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function SlotDetails({ slot }: { slot: Slot }) {
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[15px] font-bold text-[var(--kv-text)]">{slot.total > 0 ? `${slot.total} ${goalsWord(slot.total)}` : 'Brak goli'}</span>
        <span className="text-[var(--kv-text-muted)]">Dekada {slot.label}</span>
      </div>
      {slot.total > 0 ? (
        <div className="mt-1 space-y-0.5 text-[var(--kv-text)]">
          <div className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: BASE_FILL }} />
            1. skład: <span className="font-semibold tabular-nums">{slot.starters}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: TOP_FILL }} />
            Z ławki: <span className="font-semibold tabular-nums">{slot.subs}</span>
            <span className="text-[var(--kv-text-muted)]">({percent(slot.subs, slot.total)})</span>
          </div>
        </div>
      ) : null}
    </>
  )
}
