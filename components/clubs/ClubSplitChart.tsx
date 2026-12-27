'use client'

// Wykres karty Kluby → Debiuty (forma „Wykres”; 2026-12-27, tabela 9 punktów zaakceptowana przez użytkownika) — ładowany
// dopiero po wybraniu formy. Słupek liczby na rok / dekadę z dwiema częściami: od dołu z klubów polskich, nad nią
// z zagranicznych (kraj klubu w dniu meczu). Debiutanci (Wg lat / Wg dekad) i nowe kluby w kadrze (Pierwszy
// reprezentant). Kolory — para zieleni i błękitu z Frekwencji / Składu (walidator palety, tło --kv-row-bg: ΔE 20,6 ciemny /
// 21,5 jasny przy daltonizmie),
// przerwa 2 px między częściami, legenda nad wykresem, liczby i nazwy w dymku; liczba nad słupkiem, gdy się mieści.
// Obsługa jak ClubLeaguesChart: najechanie (telefon: dotknięcie) — dymek, kliknięcie (telefon: drugie dotknięcie) —
// `onSelect`; klawiatura: strzałki, Enter, Escape. Wg lat — znaczniki turniejów pod osią.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { markBandOf, TournamentDetails, TournamentLegend, TournamentTick, type TournamentMarks } from '@/components/matches/TournamentMarks'
import { formatNumber, pluralPl } from '@/lib/public/format'

export type ClubSplitChartGroup = {
  start: number
  polish: number
  foreign: number
  // Bez kraju (pseudoklub „Brak klubu”) — tylko w dymku, bez części słupka.
  other: number
  // Do dymka: nazwiska / kluby okresu (najważniejsze pierwsze).
  names: string[]
}

type Slot = { start: number; label: string; group: ClubSplitChartGroup | null; total: number }

const POLISH_COLOR = 'var(--kv-chart-home)'
const FOREIGN_COLOR = 'var(--kv-chart-away)'
const PAD_LEFT = 40
const PAD_RIGHT = 10
const TOP_BAND = 18
const AXIS_BAND = 24
const MAX_BAR = 28
const SEGMENT_GAP = 2
const NAMES_SHOWN = 5

// Skok podziałki: 1 / 2 / 5 × 10^n, najwyżej 5 odstępów.
function niceStep(max: number): number {
  const raw = Math.max(max, 1) / 5
  const power = 10 ** Math.floor(Math.log10(raw))
  for (const factor of [1, 2, 5, 10]) {
    if (factor * power >= raw) return Math.max(1, factor * power)
  }
  return 10 * power
}

function percentText(value: number, total: number): string {
  return total > 0 ? `${Math.round((100 * value) / total)}%` : '–'
}

export default function ClubSplitChart({
  grouping,
  groups,
  title,
  labels,
  words,
  namesLabel,
  selectWhat,
  onSelect,
  marks = null,
}: {
  grouping: 'year' | 'decade'
  groups: readonly ClubSplitChartGroup[]
  title: string
  // Podpisy części (legenda i dymek): „z klubów polskich”, „z zagranicznych”.
  labels: { polish: string; foreign: string }
  // Odmiana liczby słupka: debiutant / debiutanci / debiutantów.
  words: readonly [string, string, string]
  // Dymek: podpis listy nazw („Najwięcej meczów w kadrze”).
  namesLabel: string
  // Dymek: „Kliknij, aby zobaczyć {debiutantów z tego roku}”.
  selectWhat: string
  onSelect: (start: number) => void
  marks?: TournamentMarks | null
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1024 : Math.min(window.innerWidth, 1200)))
  const [active, setActive] = useState<number | null>(null)
  const [touch, setTouch] = useState(false)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setWidth(box.clientWidth))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  // Ciągła oś od pierwszego do ostatniego okresu z liczbą (okres bez — puste miejsce).
  const step = grouping === 'decade' ? 10 : 1
  const byStart = new Map(groups.map((group) => [group.start, group]))
  const slots: Slot[] = []
  if (groups.length > 0) {
    const first = Math.min(...groups.map((group) => group.start))
    const last = Math.max(...groups.map((group) => group.start))
    for (let start = first; start <= last; start += step) {
      const group = byStart.get(start) ?? null
      slots.push({ start, label: grouping === 'decade' ? `${start}–${start + 9}` : String(start), group, total: group ? group.polish + group.foreign : 0 })
    }
  }

  const narrow = width < 640
  const panelH = narrow ? 210 : 270
  const plotW = Math.max(width - PAD_LEFT - PAD_RIGHT, 40)
  const n = Math.max(slots.length, 1)
  const slotW = plotW / n
  const panelTop = TOP_BAND
  const panelBottom = panelTop + panelH
  const markBand = grouping === 'year' ? markBandOf(marks) : 0
  const height = panelBottom + AXIS_BAND + markBand
  const markOf = (slot: Slot) => (markBand ? marks?.get(slot.start) : undefined)

  const maxTotal = Math.max(1, ...slots.map((slot) => slot.total))
  const tickStep = niceStep(maxTotal)
  const top = Math.ceil(maxTotal / tickStep) * tickStep
  const ticks: number[] = []
  for (let value = 0; value <= top; value += tickStep) ticks.push(value)
  const y = (value: number) => panelBottom - (value / top) * panelH

  const xCenter = (index: number) => PAD_LEFT + (index + 0.5) * slotW
  const gap = Math.min(2, slotW * 0.25)
  const barW = Math.min(MAX_BAR, Math.max(1, slotW - gap))
  const radius = barW >= 8 ? 4 : 0
  const valueLabels = slotW >= 22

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
    if (slots[index].total > 0) onSelect(slots[index].start)
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (slots.length === 0) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      setActive((current) => Math.min(slots.length - 1, Math.max(0, (current ?? (delta > 0 ? -1 : slots.length)) + delta)))
    } else if (event.key === 'Enter' && active !== null && slots[active].total > 0) {
      onSelect(slots[active].start)
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }

  // Dwie części od dołu (polskie, zagraniczne); przerwa 2 px; zaokrąglony tylko koniec słupka.
  function bar(slot: Slot, index: number) {
    if (!slot.group || slot.total === 0) return null
    const x = xCenter(index) - barW / 2
    const parts = [
      { key: 'polish', value: slot.group.polish, fill: POLISH_COLOR },
      { key: 'foreign', value: slot.group.foreign, fill: FOREIGN_COLOR },
    ].filter((part) => part.value > 0)
    let acc = 0
    return parts.map((part, partIndex) => {
      const bottom = y(acc)
      acc += part.value
      const isTop = partIndex === parts.length - 1
      const upper = y(acc) + (isTop ? 0 : SEGMENT_GAP / 2)
      const lower = bottom - (partIndex === 0 ? 0 : SEGMENT_GAP / 2)
      const h = lower - upper
      if (h <= 0.25) return null
      const r = isTop ? Math.min(radius, h) : 0
      return r > 0 ? (
        <path key={part.key} d={`M${x},${lower}V${upper + r}Q${x},${upper} ${x + r},${upper}H${x + barW - r}Q${x + barW},${upper} ${x + barW},${upper + r}V${lower}Z`} fill={part.fill} />
      ) : (
        <rect key={part.key} x={x} y={upper} width={barW} height={h} fill={part.fill} />
      )
    })
  }

  const activeSlot = active !== null ? slots[active] : null
  const tooltipWidth = 260
  const tooltipLeft = active !== null
    ? (xCenter(active) + 14 + tooltipWidth <= width ? xCenter(active) + 14 : Math.max(0, xCenter(active) - 14 - tooltipWidth))
    : 0
  const first = slots[0]
  const last = slots[slots.length - 1]
  const details = (slot: Slot, hintVerb: string) => (
    <SlotDetails slot={slot} grouping={grouping} labels={labels} words={words} namesLabel={namesLabel} mark={markOf(slot)} hint={slot.total > 0 ? `${hintVerb}, aby zobaczyć ${selectWhat}` : null} />
  )

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-1 pt-2 sm:px-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-1" style={{ paddingLeft: narrow ? undefined : PAD_LEFT - 8 }}>
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-[var(--kv-text-muted)]">
          {[{ color: POLISH_COLOR, label: labels.polish }, { color: FOREIGN_COLOR, label: labels.foreign }].map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: item.color }} />
              {item.label}
            </span>
          ))}
          <TournamentLegend marks={markBand ? marks : null} />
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
            aria-label={`${title} ${grouping === 'decade' ? 'wg dekad' : 'wg lat'}, ${first.label} – ${last.label}. Strzałki — kolejne ${grouping === 'decade' ? 'dekady' : 'lata'}, Enter — ${selectWhat} w tabeli.`}
            onPointerDown={(event) => setTouch(event.pointerType !== 'mouse')}
            onPointerMove={onPointerMove}
            onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
          >
            {ticks.map((value) => (
              <g key={value}>
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(y(value)) + 0.5} y2={Math.round(y(value)) + 0.5} stroke="var(--kv-chart-grid)" />
                <text x={PAD_LEFT - 6} y={y(value) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{formatNumber(value)}</text>
              </g>
            ))}

            {/* Słupki; przy najechaniu pozostałe przygaszone. Liczba nad słupkiem — gdy się mieści. */}
            {slots.map((slot, index) => (
              <g key={slot.start} opacity={active !== null && active !== index ? 0.55 : 1}>
                {bar(slot, index)}
                {valueLabels && slot.total > 0 ? (
                  <text x={xCenter(index)} y={y(slot.total) - 5} textAnchor="middle" className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums">
                    {formatNumber(slot.total)}
                  </text>
                ) : null}
              </g>
            ))}

            <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(panelBottom) + 0.5} y2={Math.round(panelBottom) + 0.5} stroke="var(--kv-chart-grid)" />
            {markBand ? slots.map((slot, index) => (markOf(slot) ? <TournamentTick key={`t${slot.start}`} x={xCenter(index)} axisY={panelBottom} /> : null)) : null}
            {xLabels.map(({ slot, index }) => (
              <text key={`x${slot.start}`} x={xCenter(index)} y={panelBottom + 16 + markBand} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">
                {grouping === 'decade' && !decadeFull ? slot.start : slot.label}
              </text>
            ))}
          </svg>
        ) : null}

        {activeSlot && !narrow ? (
          <div className="kv-panel pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg" style={{ left: tooltipLeft, width: tooltipWidth }} role="status">
            {details(activeSlot, touch ? 'Dotknij ponownie' : 'Kliknij')}
          </div>
        ) : null}
      </div>
      {/* Pole pod wykresem (telefon): stała wysokość — nic nie skacze. */}
      {narrow ? (
        <div className="min-h-[9.5rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activeSlot ? details(activeSlot, 'Dotknij ponownie') : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">
              Dotknij {grouping === 'decade' ? 'dekady' : 'roku'} na wykresie — tu pojawią się liczby; drugie dotknięcie otwiera tabelę.
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function SlotDetails({
  slot,
  grouping,
  labels,
  words,
  namesLabel,
  mark,
  hint,
}: {
  slot: Slot
  grouping: 'year' | 'decade'
  labels: { polish: string; foreign: string }
  words: readonly [string, string, string]
  namesLabel: string
  mark: ReturnType<TournamentMarks['get']>
  hint: string | null
}) {
  const group = slot.group
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[15px] font-bold text-[var(--kv-text)]">{grouping === 'decade' ? `Dekada ${slot.label}` : `Rok ${slot.label}`}</span>
        <span className="font-semibold text-[var(--kv-text)]">{formatNumber(slot.total + (group?.other ?? 0))} {pluralPl(slot.total + (group?.other ?? 0), ...words)}</span>
      </div>
      {group && slot.total > 0 ? (
        <>
          <div className="mt-1 grid grid-cols-[auto_1fr_auto] items-center gap-x-2 text-[12px] tabular-nums">
            {[{ color: FOREIGN_COLOR, label: labels.foreign, value: group.foreign }, { color: POLISH_COLOR, label: labels.polish, value: group.polish }].map((item) => (
              <span key={item.label} className="contents">
                <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: item.color }} />
                <span className="text-[var(--kv-text-muted)]">{item.label}</span>
                <span className="text-right">
                  <span className="font-semibold text-[var(--kv-text)]">{formatNumber(item.value)}</span>
                  <span className="text-[var(--kv-text-subtle)]"> · {percentText(item.value, slot.total)}</span>
                </span>
              </span>
            ))}
          </div>
          {group.other > 0 ? <div className="text-[12px] text-[var(--kv-text-muted)]">Bez klubu: {formatNumber(group.other)}</div> : null}
          {group.names.length > 0 ? (
            <div className="mt-1 text-[12px] leading-snug text-[var(--kv-text-muted)]">
              <span className="font-semibold">{namesLabel}:</span>{' '}
              {group.names.slice(0, NAMES_SHOWN).join(', ')}
              {group.names.length > NAMES_SHOWN ? ` i ${group.names.length - NAMES_SHOWN} ${pluralPl(group.names.length - NAMES_SHOWN, 'inny', 'inni', 'innych')}` : ''}
            </div>
          ) : null}
        </>
      ) : (
        <div className="text-[var(--kv-text-muted)]">Brak</div>
      )}
      <TournamentDetails mark={mark} />
      {hint ? <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div> : null}
    </>
  )
}
