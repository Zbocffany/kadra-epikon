'use client'

// Wykresy zakładki Mecze → Gole (forma „Wykres”, komputer i telefon; pomysły zaakceptowane przez użytkownika
// 2026-12-16) — ładowane dopiero po wybraniu formy; pasek „Na wykresie” z jednym przyciskiem:
// - Gole w meczu (widok Wszystkie): w ilu meczach Polska strzeliła 0, 1, 2… goli (słupki w górę, zielone) i w ilu tyle goli strzelili
//   rywale (słupki w dół, czerwone) — kształt obu rozkładów na jednej osi; 6 i więcej goli razem. Kliknięcie słupka
//   „0” (telefon: drugie dotknięcie) — zielony: Bez gola, czerwony: Czyste konta; inne słupki — same liczby.
// - Rodzaje goli (Szczególne — przy Czystych kontach, Bez gola, Karnych i Samobójczych; tytuł „wszystkie mecze
//   z filtrów”, bo koła nie zależą od widoku, decyzja użytkownika 2026-12-16): dwa koła (pierścienie) — gole Polski i gole rywali: z gry, z rzutu karnego, samobójcze przeciwnika
//   (zaliczone tej drużynie); pod każdym zestawienie kolor · rodzaj · gole · %. Wskazanie rodzaju podświetla go w obu
//   kołach (porównanie Polski z rywalami); kliknięcie karnych — widok Karne, samobójczych — widok Samobójcze.
// Kolory rodzajów `--kv-chart-kind-*` (walidator palety, oba motywy). Wszystkie mecze z filtrów i szukaj (jak lista
// Wszystkich, nie tylko mecze widoku), bez walkowerów.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { formatNumber, pluralPl } from '@/lib/public/format'
import type { GoalKindCount } from '@/lib/public/matches/goals'

export type GoalListChartShow = 'distribution' | 'kinds'
// Słupek rozkładu: liczba goli drużyny w meczu (`label` — „0”…„6+”), mecze z tyloma golami Polski i rywali.
export type GoalCountBucket = { key: string; label: string; title: string; scored: number; conceded: number }
export type GoalKindKey = keyof GoalKindCount

const SCORED = 'var(--kv-chart-win)'
const CONCEDED = 'var(--kv-chart-loss)'
const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const GOAL_WORDS = ['gol', 'gole', 'goli'] as const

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

// Udział w procentach bez miejsc po przecinku; poniżej pół procenta — „<1%”.
function formatShare(part: number, total: number): string {
  if (total <= 0) return '–'
  const share = (part / total) * 100
  if (part > 0 && share < 0.5) return '<1%'
  return `${Math.round(share)}%`
}

function Swatch({ color }: { color: string }) {
  return <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
}

// Skok podziałki (liczby całkowite): 1 / 2 / 5 × 10^n, najwyżej `maxTicks` odstępów.
function niceStep(range: number, maxTicks: number): number {
  const raw = Math.max(range, 1) / maxTicks
  const power = 10 ** Math.floor(Math.log10(raw))
  for (const factor of [1, 2, 5, 10]) {
    if (factor * power >= raw) return Math.max(1, factor * power)
  }
  return Math.max(1, 10 * power)
}

function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

function roundedBottom(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y}V${y + h - rr}Q${x},${y + h} ${x + rr},${y + h}H${x + w - rr}Q${x + w},${y + h} ${x + w},${y + h - rr}V${y}Z`
}

const PAD_LEFT = 40
const PAD_RIGHT = 10
const TOP_BAND = 22
const AXIS_BAND = 24
const MAX_BAR = 56

// ---------------------------------------------------------------------------
// Gole w meczu — słupki w górę (Polska) i w dół (rywale)
// ---------------------------------------------------------------------------

export function GoalCountChart({
  buckets,
  matches,
  onSelectZero,
}: {
  buckets: readonly GoalCountBucket[]
  matches: number
  // Słupek „0”: 'scored' — Polska bez gola, 'conceded' — rywale bez gola (czyste konto).
  onSelectZero?: (side: 'scored' | 'conceded') => void
}) {
  const { boxRef, width } = useWidth()
  const [active, setActive] = useState<number | null>(null)
  const [touch, setTouch] = useState(false)
  // Słupek wskazany już w chwili dotknięcia — drugie dotknięcie otwiera tabelę.
  const armed = useRef<number | null>(null)
  const zeroIndex = buckets.findIndex((bucket) => bucket.key === '0')
  const selectable = (index: number | null) => onSelectZero !== undefined && index !== null && index === zeroIndex

  const narrow = width < 640
  // Połowa wykresu (nad osią / pod osią).
  const halfH = narrow ? 105 : 135
  const plotW = Math.max(width - PAD_LEFT - PAD_RIGHT, 40)
  const n = Math.max(buckets.length, 1)
  const slotW = plotW / n
  const zero = TOP_BAND + halfH
  const plotBottom = zero + halfH
  const height = plotBottom + AXIS_BAND
  const xCenter = (index: number) => PAD_LEFT + (index + 0.5) * slotW
  const barW = Math.min(MAX_BAR, Math.max(4, slotW * 0.55))
  const valueLabels = slotW >= 26

  // Wspólna skala obu stron (te same mecze — długości porównywalne); miejsce na podpisy.
  const peak = Math.max(1, ...buckets.flatMap((bucket) => [bucket.scored, bucket.conceded]))
  const tickStep = niceStep(peak, narrow ? 2 : 3)
  const top = Math.ceil((peak * (valueLabels ? 1.18 : 1)) / tickStep) * tickStep
  const ticks: number[] = []
  for (let value = -top; value <= top; value += tickStep) ticks.push(value)
  const y = (value: number) => zero - (value / top) * halfH

  function indexAt(clientX: number, target: SVGSVGElement): number | null {
    const rect = target.getBoundingClientRect()
    const x = clientX - rect.left - PAD_LEFT
    if (x < 0 || x > plotW || buckets.length === 0) return null
    return Math.min(buckets.length - 1, Math.max(0, Math.floor(x / slotW)))
  }

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerType !== 'mouse') return
    if (touch) setTouch(false)
    setActive(indexAt(event.clientX, event.currentTarget))
  }

  function onClick(event: MouseEvent<SVGSVGElement>) {
    const index = indexAt(event.clientX, event.currentTarget)
    const wasArmed = armed.current === index
    armed.current = null
    setActive(index)
    if (!selectable(index) || (touch && !wasArmed)) return
    // Nad osią — słupek Polski, pod osią — rywali.
    const top = event.currentTarget.getBoundingClientRect().top
    onSelectZero?.(event.clientY - top < zero ? 'scored' : 'conceded')
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (buckets.length === 0) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      setActive((current) => Math.min(buckets.length - 1, Math.max(0, (current ?? (delta > 0 ? -1 : buckets.length)) + delta)))
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }

  const label = (x: number, yPos: number, text: string) => (
    <text x={x} y={yPos} textAnchor="middle" className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums">{text}</text>
  )

  function bars(bucket: GoalCountBucket, index: number) {
    const x = xCenter(index) - barW / 2
    const up = y(bucket.scored)
    const down = y(-bucket.conceded)
    return (
      <g key={bucket.key}>
        {bucket.scored > 0 ? <path d={roundedTop(x, up, barW, Math.max(1, zero - 1 - up), 4)} fill={SCORED} /> : null}
        {bucket.conceded > 0 ? <path d={roundedBottom(x, zero + 1, barW, Math.max(1, down - zero - 1), 4)} fill={CONCEDED} /> : null}
        {valueLabels ? (
          <>
            {label(xCenter(index), (bucket.scored > 0 ? up : zero) - 6, formatNumber(bucket.scored))}
            {label(xCenter(index), (bucket.conceded > 0 ? down : zero) + 15, formatNumber(bucket.conceded))}
          </>
        ) : null}
      </g>
    )
  }

  const activeBucket = active !== null ? buckets[active] ?? null : null
  const zeroHint = selectable(active)
    ? touch ? 'Dotknij ponownie: zielony — Bez gola, czerwony — Czyste konta' : 'Kliknij zielony słupek — Bez gola, czerwony — Czyste konta'
    : null
  const tooltipWidth = 260
  const tooltipLeft = active !== null
    ? (xCenter(active) + slotW / 2 + 10 + tooltipWidth <= width ? xCenter(active) + slotW / 2 + 10 : Math.max(0, xCenter(active) - slotW / 2 - 10 - tooltipWidth))
    : 0

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-1 pt-2 sm:px-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Gole w meczu — ile meczów z 0, 1, 2… golami</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-[var(--kv-text-muted)]">
          <span className="inline-flex items-center gap-1.5"><Swatch color={SCORED} />Polska (w górę)</span>
          <span className="inline-flex items-center gap-1.5"><Swatch color={CONCEDED} />rywale (w dół)</span>
        </span>
      </div>
      <div ref={boxRef} className="relative" style={{ height }}>
        {matches > 0 ? (
          <svg
            width={width}
            height={height}
            className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
            role="group"
            tabIndex={0}
            aria-label={`Gole w meczu: w ilu meczach Polska i rywale strzelili 0, 1, 2 i więcej goli (${formatNumber(matches)} ${pluralPl(matches, ...MATCH_WORDS)}). Strzałki — kolejne liczby goli.`}
            onPointerDown={(event) => {
              const isTouch = event.pointerType !== 'mouse'
              setTouch(isTouch)
              armed.current = isTouch ? active : null
            }}
            onPointerMove={onPointerMove}
            onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
            style={{ cursor: selectable(active) && !touch ? 'pointer' : undefined }}
          >
            {active !== null ? <rect x={PAD_LEFT + active * slotW} y={0} width={slotW} height={plotBottom} fill="var(--kv-chart-grid)" /> : null}
            {ticks.map((value) => (
              <g key={value}>
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(y(value)) + 0.5} y2={Math.round(y(value)) + 0.5} stroke="var(--kv-chart-grid)" />
                <text x={PAD_LEFT - 6} y={y(value) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{formatNumber(Math.abs(value))}</text>
              </g>
            ))}
            {buckets.map((bucket, index) => bars(bucket, index))}
            <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(zero) + 0.5} y2={Math.round(zero) + 0.5} stroke="var(--kv-text-subtle)" strokeOpacity={0.6} />
            {buckets.map((bucket, index) => (
              <text key={`x${bucket.key}`} x={xCenter(index)} y={plotBottom + 16} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] font-semibold tabular-nums">
                {bucket.label}
              </text>
            ))}
          </svg>
        ) : (
          <div className="flex h-full items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak meczów w zakresie filtrów</div>
        )}
        {activeBucket && !narrow ? (
          <div className="kv-panel pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg" style={{ left: tooltipLeft, width: tooltipWidth }} role="status">
            <BucketDetails bucket={activeBucket} matches={matches} hint={zeroHint} />
          </div>
        ) : null}
      </div>
      {narrow ? (
        // Stała wysokość (z linią podpowiedzi przy „0”; przy szerokości wykresu poniżej 280 px — telefony 320 px —
        // podpowiedź w dwóch liniach).
        <div className={`${onSelectZero ? (width < 280 ? 'min-h-[7.5rem]' : 'min-h-[6.25rem]') : 'min-h-[5rem]'} border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]`} role="status">
          {activeBucket ? (
            <BucketDetails bucket={activeBucket} matches={matches} hint={zeroHint} />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">
              Dotknij słupka — tu pojawi się, w ilu meczach Polska i rywale strzelili tyle goli{onSelectZero ? '; drugie dotknięcie zera otwiera te mecze w tabeli.' : '.'}
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function BucketDetails({ bucket, matches, hint }: { bucket: GoalCountBucket; matches: number; hint: string | null }) {
  const value = (count: number) => (
    <>
      <span className="font-semibold tabular-nums text-[var(--kv-text)]">{formatNumber(count)}</span> {pluralPl(count, 'meczu', 'meczach', 'meczach')} ({formatShare(count, matches)})
    </>
  )
  return (
    <>
      <div className="text-[15px] font-bold text-[var(--kv-text)]">{bucket.title}</div>
      <div className="mt-0.5 flex items-center gap-1.5 text-[var(--kv-text-muted)]"><Swatch color={SCORED} />Polska — w {value(bucket.scored)}</div>
      <div className="flex items-center gap-1.5 text-[var(--kv-text-muted)]"><Swatch color={CONCEDED} />rywale — w {value(bucket.conceded)}</div>
      {hint ? <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div> : null}
    </>
  )
}

// ---------------------------------------------------------------------------
// Rodzaje goli — dwa koła (Polska, rywale)
// ---------------------------------------------------------------------------

const KIND_ORDER: readonly GoalKindKey[] = ['play', 'penalty', 'own']
const KIND_COLORS: Record<GoalKindKey, string> = {
  play: 'var(--kv-chart-kind-play)',
  penalty: 'var(--kv-chart-kind-penalty)',
  own: 'var(--kv-chart-kind-own)',
}
type Side = 'poland' | 'rival'
const SIDE_TITLES: Record<Side, string> = { poland: 'Gole Polski', rival: 'Gole rywali' }
const KIND_LABELS: Record<Side, Record<GoalKindKey, string>> = {
  poland: { play: 'z gry', penalty: 'z rzutu karnego', own: 'samobójcze rywali' },
  rival: { play: 'z gry', penalty: 'z rzutu karnego', own: 'samobójcze Polaków' },
}
const KIND_NAMES: Record<GoalKindKey, string> = { play: 'Z gry', penalty: 'Z rzutu karnego', own: 'Samobójcze' }
// Rodzaje z widokiem tabeli (kliknięcie): karne — Karne, samobójcze — Samobójcze.
const KIND_TARGETS: Partial<Record<GoalKindKey, string>> = { penalty: 'mecze z karnymi (widok Karne)', own: 'mecze z golem samobójczym (widok Samobójcze)' }
const KIND_VIEWS: Partial<Record<GoalKindKey, string>> = { penalty: 'Karne', own: 'Samobójcze' }
const DONUT_WIDE = 196
const HOLE = 0.62

function point(c: number, r: number, angle: number): string {
  return `${(c + r * Math.sin(angle)).toFixed(2)},${(c - r * Math.cos(angle)).toFixed(2)}`
}

// Wycinek pierścienia między promieniami r0 < r1 i kątami a0 < a1 (od godziny 12, zgodnie z ruchem wskazówek).
function annularSector(c: number, r0: number, r1: number, a0: number, a1: number): string {
  if (a1 - a0 >= 2 * Math.PI - 1e-6) {
    const mid = a0 + Math.PI
    return `${annularSector(c, r0, r1, a0, mid)}${annularSector(c, r0, r1, mid, a0 + 2 * Math.PI)}`
  }
  const large = a1 - a0 > Math.PI ? 1 : 0
  return `M${point(c, r1, a0)}A${r1},${r1} 0 ${large} 1 ${point(c, r1, a1)}L${point(c, r0, a1)}A${r0},${r0} 0 ${large} 0 ${point(c, r0, a0)}Z`
}

export function GoalKindsChart({ poland, rival, onSelect }: { poland: GoalKindCount; rival: GoalKindCount; onSelect: (kind: GoalKindKey) => void }) {
  const { boxRef, width } = useWidth()
  const [active, setActive] = useState<GoalKindKey | null>(null)
  const [touch, setTouch] = useState(false)
  // Rodzaj zaznaczony już w chwili dotknięcia (pointerdown). Przycisk dostaje fokus między dotknięciem
  // a kliknięciem, a fokus też zaznacza — bez tego pierwsze dotknięcie od razu otwierałoby tabelę.
  const armed = useRef<GoalKindKey | null>(null)
  const counts: Record<Side, GoalKindCount> = { poland, rival }
  const totals: Record<Side, number> = { poland: poland.play + poland.penalty + poland.own, rival: rival.play + rival.penalty + rival.own }
  const wide = width >= 600
  // Telefon: dwa koła obok siebie (każde w połowie szerokości).
  const size = wide ? DONUT_WIDE : Math.max(110, Math.min(160, Math.floor(width / 2) - 20))

  // keyboard: Enter / spacja na przycisku (kliknięcie bez wskaźnika) — od razu jak kliknięcie myszą.
  function choose(kind: GoalKindKey, keyboard: boolean) {
    const wasArmed = armed.current === kind
    armed.current = null
    if (touch && !keyboard && !wasArmed) {
      setActive(kind)
      return
    }
    if (KIND_TARGETS[kind]) onSelect(kind)
    else setActive(kind)
  }
  const handlers = (kind: GoalKindKey) => ({
    onPointerDown: (event: PointerEvent) => {
      const isTouch = event.pointerType !== 'mouse'
      setTouch(isTouch)
      armed.current = isTouch && active === kind ? kind : null
    },
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      if (touch) setTouch(false)
      setActive(kind)
    },
    onPointerLeave: (event: PointerEvent) => {
      if (event.pointerType === 'mouse') setActive(null)
    },
    onClick: (event: MouseEvent) => {
      event.preventDefault()
      choose(kind, event.detail === 0)
    },
  })

  function donut(side: Side) {
    const c = size / 2
    const outer = c - 1
    const inner = outer * HOLE
    const total = totals[side]
    let angle = 0
    const arcs = KIND_ORDER.flatMap((kind) => {
      const value = counts[side][kind]
      if (value <= 0 || total <= 0) return []
      const a0 = angle
      angle += (value / total) * 2 * Math.PI
      return [{ kind, a0, a1: angle }]
    })
    return (
      <div className="relative shrink-0 self-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="block touch-manipulation select-none" aria-hidden>
          {arcs.map(({ kind, a0, a1 }) => (
            <path
              key={kind}
              d={annularSector(c, inner, outer, a0, a1)}
              fill={KIND_COLORS[kind]}
              stroke="var(--kv-row-bg)"
              strokeWidth={2}
              strokeLinejoin="round"
              opacity={active !== null && active !== kind ? 0.35 : 1}
              style={{ cursor: KIND_TARGETS[kind] && !touch ? 'pointer' : undefined, transition: 'opacity 120ms' }}
              {...handlers(kind)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center" aria-hidden>
          {active ? (
            <>
              <span className={`${wide ? 'text-[24px]' : 'text-[19px]'} font-bold leading-tight tabular-nums text-[var(--kv-text)]`}>{formatShare(counts[side][active], total)}</span>
              <span className="max-w-[6.5rem] text-[11px] font-semibold leading-tight text-[var(--kv-text-muted)]">{KIND_LABELS[side][active]}</span>
            </>
          ) : (
            <>
              <span className={`${wide ? 'text-[24px]' : 'text-[19px]'} font-bold leading-tight tabular-nums text-[var(--kv-text)]`}>{formatNumber(total)}</span>
              <span className="text-[11px] font-semibold text-[var(--kv-text-muted)]">{pluralPl(total, ...GOAL_WORDS)}</span>
            </>
          )}
        </div>
      </div>
    )
  }

  function list(side: Side) {
    const total = totals[side]
    return (
      <ul className="w-full py-0.5" role="list">
        {KIND_ORDER.map((kind) => {
          const value = counts[side][kind]
          const isActive = active === kind
          return (
            <li key={kind}>
              <button
                type="button"
                className={`${wide ? 'grid grid-cols-[minmax(0,1fr)_auto_2.75rem] items-center gap-x-2 md:text-[14px]' : 'flex items-start gap-2'} w-full rounded-md px-1 py-1 text-left text-[13px] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)] ${isActive ? 'bg-[var(--kv-chart-grid)]' : ''}`}
                aria-label={`${SIDE_TITLES[side]} ${KIND_LABELS[side][kind]}: ${formatNumber(value)} (${formatShare(value, total)})${KIND_TARGETS[kind] ? `. Pokaż ${KIND_TARGETS[kind]}` : ''}`}
                onFocus={() => setActive(kind)}
                onBlur={() => setActive(null)}
                {...handlers(kind)}
              >
                {wide ? (
                  <>
                    <span className="flex min-w-0 items-center gap-2">
                      <Swatch color={KIND_COLORS[kind]} />
                      <span className={`leading-tight ${isActive ? 'font-bold' : 'font-semibold'} text-[var(--kv-text)]`}>{KIND_LABELS[side][kind]}</span>
                    </span>
                    <span className="text-right font-semibold text-[var(--kv-text)]">{formatNumber(value)}</span>
                    <span className="text-right text-[var(--kv-text-muted)]">{formatShare(value, total)}</span>
                  </>
                ) : (
                  // Telefon (pół szerokości na stronę): nazwa w pierwszej linii, liczba i udział pod nią — nic nie nachodzi.
                  <>
                    <span className="mt-[4px]"><Swatch color={KIND_COLORS[kind]} /></span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className={`block break-words ${isActive ? 'font-bold' : 'font-semibold'} text-[var(--kv-text)]`}>{KIND_LABELS[side][kind]}</span>
                      <span className="block text-[var(--kv-text-muted)]">
                        <span className="font-semibold text-[var(--kv-text)]">{formatNumber(value)}</span> · {formatShare(value, total)}
                      </span>
                    </span>
                  </>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    )
  }

  function status() {
    if (!active) {
      return (
        <div className="text-[var(--kv-text-subtle)]">
          {touch || !wide
            ? 'Dotknij wycinka albo wiersza — tu pojawi się porównanie Polski z rywalami; drugie dotknięcie karnych albo samobójczych otwiera mecze w tabeli.'
            : 'Najedź na wycinek albo wiersz — tu pojawi się porównanie Polski z rywalami; kliknięcie karnych albo samobójczych otwiera mecze w tabeli.'}
        </div>
      )
    }
    const part = (side: Side) => (
      <>
        <span className="font-semibold tabular-nums text-[var(--kv-text)]">{formatNumber(counts[side][active])}</span> ({formatShare(counts[side][active], totals[side])} goli)
      </>
    )
    const name = <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--kv-text)]"><Swatch color={KIND_COLORS[active]} />{KIND_NAMES[active]}</span>
    // Telefon: trzy krótkie linie (nazwa, liczby, podpowiedź) — bez zawijania, stała wysokość panelu.
    if (!wide) {
      return (
        <>
          <div>{name}</div>
          <div className="text-[var(--kv-text-muted)]">Polska {part('poland')} · rywale {part('rival')}</div>
          {KIND_VIEWS[active] ? (
            <div className="text-[12px] text-[var(--kv-text-subtle)]">{touch ? 'Dotknij ponownie' : 'Kliknij'}, aby otworzyć widok {KIND_VIEWS[active]}</div>
          ) : null}
        </>
      )
    }
    return (
      <>
        <div className="text-[var(--kv-text-muted)]">
          {name}
          {' · '}Polska {part('poland')} · rywale {part('rival')}
        </div>
        {KIND_TARGETS[active] ? (
          <div className="text-[12px] text-[var(--kv-text-subtle)]">{touch ? 'Dotknij ponownie' : 'Kliknij'}, aby zobaczyć {KIND_TARGETS[active]}</div>
        ) : null}
      </>
    )
  }

  const empty = totals.poland + totals.rival === 0
  return (
    <div ref={boxRef} className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-1 pt-2 sm:px-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Rodzaje goli — wszystkie mecze z filtrów</span>
      </div>
      {empty ? (
        <div className="flex h-[16rem] items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak goli w zakresie filtrów</div>
      ) : (
        <div className={`grid grid-cols-2 ${wide ? 'gap-x-10' : 'gap-x-3'} px-1`}>
          {(['poland', 'rival'] as const).map((side) => (
            <div key={side} className="flex min-w-0 flex-col items-center gap-2" style={wide ? { maxWidth: '22rem', justifySelf: side === 'poland' ? 'end' : 'start', width: '100%' } : undefined}>
              <span className="text-[13px] font-bold text-[var(--kv-text)]">{SIDE_TITLES[side]}</span>
              {donut(side)}
              {list(side)}
            </div>
          ))}
        </div>
      )}
      <div className={`mt-1 ${wide ? 'min-h-[3.25rem]' : 'min-h-[4.25rem]'} border-t border-[var(--kv-chart-grid)] px-1 pt-1.5 text-[13px]`} role="status">
        {empty ? null : status()}
      </div>
    </div>
  )
}
