'use client'

// Wykres 100% karty Kluby — słupek na rok / dekadę z kilku części w stałej kolejności (od dołu) i stałych kolorach
// (kolor zostaje przy części, gdy jej udział się zmienia). Wspólny dla Skład → Ligi (ClubLeaguesChart: kraje lig) i
// Zawodnicy → Wg dekad (droga debiutantów: tylko polskie / wyjechali / wrócili / tylko zagraniczne; w dymku przykłady
// nazwisk przy części, pod osią podpis „Dekada debiutu w kadrze”). Odcinki rozdziela przerwa 2 px,
// legenda nad wykresem, liczby w dymku. Najechanie (telefon: dotknięcie) — dymek, kliknięcie (telefon: drugie
// dotknięcie) — tabela z rozwiniętym rokiem / dekadą; klawiatura: strzałki, Enter, Escape. Wg lat — znaczniki turniejów
// pod osią.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { markBandOf, TournamentDetails, TournamentTick, type TournamentMarks } from '@/components/matches/TournamentMarks'
import { formatNumber } from '@/lib/public/format'

export type ClubSharePart = { key: string; label: string; title?: string; color: string }
// values — liczby części w kolejności `parts`; caption — linijka pod nagłówkiem dymku („129 zawodników”); examples —
// opcjonalnie przykłady do części (ta sama kolejność), linijka pod częścią w dymku („np. R. Lewandowski, K. Glik”).
export type ClubShareGroup = { start: number; values: readonly number[]; caption: string; examples?: readonly (string | null)[] }

type Slot = { start: number; label: string; group: ClubShareGroup | null; total: number }

const PAD_LEFT = 40
const PAD_RIGHT = 10
const TITLE_BAND = 10
const AXIS_BAND = 24
// Podpis pod osią (opcjonalny `axisTitle`).
const AXIS_TITLE_BAND = 16
const MAX_BAR = 24
const SEGMENT_GAP = 2
const PERCENT_TICKS = [0, 25, 50, 75, 100]

function decadeLabel(start: number): string {
  return `${start}–${start + 9}`
}

function percentText(value: number, total: number): string {
  if (total === 0) return '0%'
  const share = value / total
  if (share > 0 && share < 0.005) return '<1%'
  return `${Math.round(share * 100)}%`
}

export default function ClubShareChart({
  grouping,
  groups,
  parts,
  title,
  ariaLabel,
  selectWhat,
  openWhat,
  onSelect,
  marks = null,
  emptyText = 'Brak danych',
  axisTitle = null,
  headingOf = null,
}: {
  grouping: 'year' | 'decade'
  groups: readonly ClubShareGroup[]
  parts: readonly ClubSharePart[]
  // Nagłówek nad wykresem i opis dla czytnika ekranu (bez okresu — dopisywany).
  title: string
  ariaLabel: string
  // Dymek: „Kliknij, aby zobaczyć {mecze z tego roku}”; telefon: „drugie dotknięcie otwiera {mecze} w tabeli”.
  selectWhat: string
  openWhat: string
  onSelect: (start: number) => void
  marks?: TournamentMarks | null
  // Dymek okresu bez danych na ciągłej osi.
  emptyText?: string
  // Podpis pod osią X (np. „Dekada debiutu w kadrze”) i nagłówek dymku zamiast „Dekada 1971–1980” / „Rok 2008”.
  axisTitle?: string | null
  headingOf?: ((label: string) => string) | null
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1024 : Math.min(window.innerWidth, 1200)))
  const [active, setActive] = useState<number | null>(null)
  // Dotyk (telefon): pierwsze dotknięcie = dymek, drugie = tabela. Mysz: najechanie = dymek, kliknięcie = tabela.
  const [touch, setTouch] = useState(false)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setWidth(box.clientWidth))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  // Ciągła oś: od pierwszego do ostatniego roku / dekady z danymi (okres bez danych — puste miejsce).
  const step = grouping === 'decade' ? 10 : 1
  const byStart = new Map(groups.map((group) => [group.start, group]))
  const slots: Slot[] = []
  if (groups.length > 0) {
    const first = Math.min(...groups.map((group) => group.start))
    const last = Math.max(...groups.map((group) => group.start))
    for (let start = first; start <= last; start += step) {
      const group = byStart.get(start) ?? null
      const total = group ? group.values.reduce((sum, value) => sum + value, 0) : 0
      slots.push({ start, label: grouping === 'decade' ? decadeLabel(start) : String(start), group, total })
    }
  }

  const narrow = width < 640
  const panelH = narrow ? 220 : 280
  const plotW = Math.max(width - PAD_LEFT - PAD_RIGHT, 40)
  const n = Math.max(slots.length, 1)
  const slotW = plotW / n
  const panelTop = TITLE_BAND
  const panelBottom = panelTop + panelH
  const markBand = grouping === 'year' ? markBandOf(marks) : 0
  const height = panelBottom + AXIS_BAND + markBand + (axisTitle ? AXIS_TITLE_BAND : 0)
  // Telefon — pole pod wykresem o stałej wysokości: nagłówek, podpis, części (z przykładami — po dwie linijki), wskazówka.
  const withExamples = groups.some((group) => group.examples?.some(Boolean))
  const phoneMinRem = withExamples ? Math.max(10.5, 4.75 + parts.length * 2.05) : 10.5
  const markOf = (slot: Slot) => (markBand ? marks?.get(slot.start) : undefined)
  const y = (share: number) => panelBottom - share * panelH

  const xCenter = (index: number) => PAD_LEFT + (index + 0.5) * slotW
  const gap = Math.min(2, slotW * 0.25)
  const barW = Math.min(MAX_BAR, Math.max(1, slotW - gap))
  const radius = barW >= 8 ? 4 : 0

  // Podpisy osi X: tyle, ile się mieści (lata: co 1 / 2 / 5 / 10 / 20; dekady: pełny zakres albo sam rok początku).
  const decadeFull = grouping === 'decade' && slotW >= 64
  const labelWidth = grouping === 'decade' ? (decadeFull ? 60 : 34) : 34
  const labelEvery = [1, 2, 5, 10, 20, 50].find((every) => (slotW * every) >= labelWidth) ?? 50
  const xLabels = slots
    .map((slot, index) => ({ slot, index }))
    .filter(({ slot }) => grouping === 'decade'
      ? ((slot.start - (slots[0]?.start ?? 0)) / 10) % labelEvery === 0
      : slot.start % labelEvery === 0 || labelEvery === 1)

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
    if (slots[index].group) onSelect(slots[index].start)
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (slots.length === 0) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      setActive((current) => Math.min(slots.length - 1, Math.max(0, (current ?? (delta > 0 ? -1 : slots.length)) + delta)))
    } else if (event.key === 'Enter' && active !== null && slots[active].group) {
      onSelect(slots[active].start)
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }

  // Odcinki słupka od dołu; przerwa 2 px nad każdym poza najwyższym; zaokrąglony tylko koniec słupka (u góry).
  function segments(slot: Slot, index: number) {
    if (!slot.group || slot.total === 0) return null
    const group = slot.group
    const x = xCenter(index) - barW / 2
    const shown = parts.map((part, partIndex) => ({ part, value: group.values[partIndex] ?? 0 })).filter((entry) => entry.value > 0)
    let acc = 0
    return shown.map(({ part, value }, partIndex) => {
      const bottom = y(acc / slot.total)
      acc += value
      const isTop = partIndex === shown.length - 1
      const top = y(acc / slot.total) + (isTop ? 0 : SEGMENT_GAP / 2)
      const lower = bottom - (partIndex === 0 ? 0 : SEGMENT_GAP / 2)
      const h = lower - top
      if (h <= 0.25) return null
      const r = isTop ? Math.min(radius, h) : 0
      return r > 0 ? (
        <path key={part.key} d={`M${x},${lower}V${top + r}Q${x},${top} ${x + r},${top}H${x + barW - r}Q${x + barW},${top} ${x + barW},${top + r}V${lower}Z`} fill={part.color} />
      ) : (
        <rect key={part.key} x={x} y={top} width={barW} height={h} fill={part.color} />
      )
    })
  }

  const activeSlot = active !== null ? slots[active] : null
  const tooltipWidth = 250
  const tooltipLeft = active !== null
    ? (xCenter(active) + 14 + tooltipWidth <= width ? xCenter(active) + 14 : Math.max(0, xCenter(active) - 14 - tooltipWidth))
    : 0
  const first = slots[0]
  const last = slots[slots.length - 1]

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-1 pt-2 sm:px-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-1" style={{ paddingLeft: narrow ? undefined : PAD_LEFT - 8 }}>
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-[var(--kv-text-muted)]">
          {parts.map((part) => (
            <span key={part.key} className="inline-flex items-center gap-1.5" data-tooltip={part.title}>
              <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: part.color }} />
              {part.label}
            </span>
          ))}
          {markBand ? (
            <span className="inline-flex items-center gap-1.5">
              <svg aria-hidden width="8" height="7" viewBox="0 0 8 7"><path d="M4,0l4,7h-8z" fill="var(--kv-text-muted)" /></svg>
              turniej (MŚ, ME, IO)
            </span>
          ) : null}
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
            aria-label={`${ariaLabel} ${grouping === 'decade' ? 'wg dekad' : 'wg lat'}, ${first.label} – ${last.label}. Strzałki — kolejne ${grouping === 'decade' ? 'dekady' : 'lata'}, Enter — ${openWhat} w tabeli.`}
            onPointerDown={(event) => setTouch(event.pointerType !== 'mouse')}
            onPointerMove={onPointerMove}
            onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
          >
            {PERCENT_TICKS.map((value) => (
              <g key={value}>
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(y(value / 100)) + 0.5} y2={Math.round(y(value / 100)) + 0.5} stroke="var(--kv-chart-grid)" />
                <text x={PAD_LEFT - 6} y={y(value / 100) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{value}%</text>
              </g>
            ))}

            {/* Słupki; przy najechaniu pozostałe przygaszone. */}
            {slots.map((slot, index) => (
              <g key={slot.start} opacity={active !== null && active !== index ? 0.55 : 1}>
                {segments(slot, index)}
              </g>
            ))}

            <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(panelBottom) + 0.5} y2={Math.round(panelBottom) + 0.5} stroke="var(--kv-chart-grid)" />
            {markBand ? slots.map((slot, index) => (markOf(slot) ? <TournamentTick key={`t${slot.start}`} x={xCenter(index)} axisY={panelBottom} /> : null)) : null}
            {xLabels.map(({ slot, index }) => (
              <text key={`x${slot.start}`} x={xCenter(index)} y={panelBottom + 16 + markBand} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">
                {grouping === 'decade' && !decadeFull ? slot.start : slot.label}
              </text>
            ))}
            {axisTitle ? (
              <text x={PAD_LEFT + plotW / 2} y={panelBottom + 16 + markBand + AXIS_TITLE_BAND} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px]">
                {axisTitle}
              </text>
            ) : null}
          </svg>
        ) : null}

        {activeSlot && !narrow ? (
          <div
            className="kv-panel pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg"
            style={{ left: tooltipLeft, width: tooltipWidth }}
            role="status"
          >
            <SlotDetails slot={activeSlot} parts={parts} emptyText={emptyText} grouping={grouping} headingOf={headingOf} mark={markOf(activeSlot)} hint={activeSlot.group ? `${touch ? 'Dotknij ponownie' : 'Kliknij'}, aby zobaczyć ${selectWhat}` : null} />
          </div>
        ) : null}
      </div>
      {/* Pole pod wykresem (telefon): stała wysokość — nic nie skacze. */}
      {narrow ? (
        <div className="border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" style={{ minHeight: `${phoneMinRem}rem` }} role="status">
          {activeSlot ? (
            <SlotDetails slot={activeSlot} parts={parts} emptyText={emptyText} grouping={grouping} headingOf={headingOf} mark={markOf(activeSlot)} hint={activeSlot.group ? `Dotknij ponownie, aby zobaczyć ${selectWhat}` : null} />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">
              Dotknij {grouping === 'decade' ? 'dekady' : 'roku'} na wykresie — tu pojawią się liczby; drugie dotknięcie otwiera {openWhat} w tabeli.
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function SlotDetails({ slot, parts, emptyText, grouping, headingOf, mark, hint }: {
  slot: Slot
  parts: readonly ClubSharePart[]
  emptyText: string
  grouping: 'year' | 'decade'
  headingOf: ((label: string) => string) | null
  mark: ReturnType<TournamentMarks['get']>
  hint: string | null
}) {
  const group = slot.group
  const heading = headingOf ? headingOf(slot.label) : grouping === 'decade' ? `Dekada ${slot.label}` : `Rok ${slot.label}`
  return (
    <>
      <div className="text-[15px] font-bold text-[var(--kv-text)]">{heading}</div>
      {group && slot.total > 0 ? (
        <>
          <div className="text-[12px] text-[var(--kv-text-muted)]">{group.caption}</div>
          <div className="mt-1 grid grid-cols-[auto_1fr_auto] items-center gap-x-2 text-[12px] tabular-nums">
            {/* Od góry słupka. */}
            {parts.map((part, index) => ({ part, value: group.values[index] ?? 0, example: group.examples?.[index] ?? null })).reverse().map(({ part, value, example }) => (
              <span key={part.key} className="contents">
                <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: part.color }} />
                <span className="text-[var(--kv-text-muted)]">{part.label}</span>
                <span className="text-right">
                  <span className="font-semibold text-[var(--kv-text)]">{percentText(value, slot.total)}</span>
                  <span className="text-[var(--kv-text-subtle)]"> · {formatNumber(value)}</span>
                </span>
                {example ? <span className="col-span-2 col-start-2 -mt-0.5 mb-0.5 text-[11px] leading-tight text-[var(--kv-text-subtle)]">np. {example}</span> : null}
              </span>
            ))}
          </div>
        </>
      ) : (
        <div className="text-[var(--kv-text-muted)]">{emptyText}</div>
      )}
      <TournamentDetails mark={mark} />
      {hint ? <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div> : null}
    </>
  )
}
