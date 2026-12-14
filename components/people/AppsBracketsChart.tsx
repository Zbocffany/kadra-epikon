'use client'

// Wykres Piłkarze → Występy → Wszyscy (forma „Wykres”, Polska; 2026-12-14, po uwagach testerów — zastąpił nieczytelne
// „Kariery w kadrze” z kreską na każdy mecz) — ładowany dopiero po wybraniu formy. Pokazuje to, czego tabela nie pokaże:
// ilu zawodników zagrało ile meczów (przedziały 1 · 2–5 · 6–10 · 11–25 · 26–50 · 51–99 · 100+ — „Klub 100”). Słupek =
// zawodnicy, liczba nad słupkiem; jedna seria — bez legendy. Ta sama lista co tabela (filtry, progi, wyszukiwarka).
// Najechanie (telefon: dotknięcie, liczby w polu pod wykresem) — zawodnicy, część listy, występy razem i najczęściej
// grający w przedziale. Bez przejścia do tabeli (przedział nie jest wierszem tabeli). Klawiatura: strzałki.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { formatNumber, pluralPl } from '@/lib/public/format'

export type BracketPlayer = { id: string; name: string; apps: number }

type Bracket = { from: number; to: number; label: string }
type Slot = Bracket & { players: number; apps: number; top: BracketPlayer[] }

const BRACKETS: readonly Bracket[] = [
  { from: 1, to: 1, label: '1' },
  { from: 2, to: 5, label: '2–5' },
  { from: 6, to: 10, label: '6–10' },
  { from: 11, to: 25, label: '11–25' },
  { from: 26, to: 50, label: '26–50' },
  { from: 51, to: 99, label: '51–99' },
  { from: 100, to: Infinity, label: '100+' },
]

const PAD_LEFT = 38
const PAD_RIGHT = 10
// Miejsce nad najwyższym słupkiem na liczbę.
const TOP_BAND = 22
const AXIS_BAND = 38
const MAX_BAR = 56

// Skok podziałki: 1 / 2 / 5 × 10^n, tak żeby wyszło najwyżej `maxTicks` odstępów.
function niceStep(range: number, maxTicks: number): number {
  const raw = Math.max(range, 1) / maxTicks
  const power = 10 ** Math.floor(Math.log10(raw))
  for (const factor of [1, 2, 5, 10]) {
    if (factor * power >= raw) return factor * power
  }
  return 10 * power
}

// Słupek z zaokrąglonym końcem u góry, prosto przy osi.
function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

const playersWord = (count: number) => pluralPl(count, 'zawodnik', 'zawodników', 'zawodników')
const matchesWord = (count: number) => pluralPl(count, 'mecz', 'mecze', 'meczów')
const percent = (part: number, total: number) => (total > 0 ? `${Math.round((100 * part) / total)}%` : '–')

function buildSlots(players: readonly BracketPlayer[]): Slot[] {
  return BRACKETS.map((bracket) => {
    const inside = players.filter((player) => player.apps >= bracket.from && player.apps <= bracket.to)
    const top = [...inside].sort((a, b) => b.apps - a.apps || a.name.localeCompare(b.name, 'pl')).slice(0, 3)
    return { ...bracket, players: inside.length, apps: inside.reduce((sum, player) => sum + player.apps, 0), top }
  })
}

export default function AppsBracketsChart({ players }: { players: readonly BracketPlayer[] }) {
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

  const withApps = players.filter((player) => player.apps > 0)
  const slots = buildSlots(withApps)
  const totalPlayers = withApps.length
  const totalApps = withApps.reduce((sum, player) => sum + player.apps, 0)

  const narrow = width < 640
  const plotH = narrow ? 200 : 250
  const plotW = Math.max(width - PAD_LEFT - PAD_RIGHT, 40)
  const slotW = plotW / slots.length
  const plotTop = TOP_BAND
  const plotBottom = plotTop + plotH
  const height = plotBottom + AXIS_BAND

  const maxPlayers = Math.max(1, ...slots.map((slot) => slot.players))
  const step = niceStep(maxPlayers, 4)
  const yMax = Math.ceil(maxPlayers / step) * step
  const ticks: number[] = []
  for (let value = 0; value <= yMax + 1e-9; value += step) ticks.push(value)
  const y = (value: number) => plotBottom - (value / yMax) * plotH

  const xCenter = (index: number) => PAD_LEFT + (index + 0.5) * slotW
  const barW = Math.min(MAX_BAR, Math.max(6, slotW * 0.62))

  function indexAt(clientX: number, target: SVGSVGElement): number | null {
    const rect = target.getBoundingClientRect()
    const x = clientX - rect.left - PAD_LEFT
    if (x < 0 || x > plotW) return null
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
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      setActive((current) => Math.min(slots.length - 1, Math.max(0, (current ?? (delta > 0 ? -1 : slots.length)) + delta)))
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }

  const activeSlot = active !== null ? slots[active] : null
  const tooltipWidth = 250
  const tooltipLeft = active !== null
    ? (xCenter(active) + barW / 2 + 12 + tooltipWidth <= width ? xCenter(active) + barW / 2 + 12 : Math.max(0, xCenter(active) - barW / 2 - 12 - tooltipWidth))
    : 0

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-1 pt-2 sm:px-3">
      <div className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">
        Zawodnicy według liczby meczów
      </div>
      <div ref={boxRef} className="relative" style={{ height }}>
        <svg
          width={width}
          height={height}
          className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
          role="group"
          tabIndex={0}
          aria-label={`Wykres: ${formatNumber(totalPlayers)} ${playersWord(totalPlayers)} według liczby meczów w kadrze — ${slots.map((slot) => `${slot.label}: ${slot.players}`).join(', ')}. Strzałki — kolejne przedziały.`}
          onPointerDown={(event) => setTouch(event.pointerType !== 'mouse')}
          onPointerMove={onPointerMove}
          onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
          onClick={onClick}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
        >
          {/* Wskazany przedział — tło całej kolumny (cel większy niż słupek). */}
          {active !== null ? (
            <rect x={PAD_LEFT + active * slotW} y={0} width={slotW} height={plotBottom} fill="var(--kv-chart-grid)" />
          ) : null}

          {/* Siatka i podziałki (włoskowate, jednolite). */}
          {ticks.map((value) => (
            <g key={value}>
              <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(y(value)) + 0.5} y2={Math.round(y(value)) + 0.5} stroke="var(--kv-chart-grid)" />
              <text x={PAD_LEFT - 6} y={y(value) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{value}</text>
            </g>
          ))}

          {slots.map((slot, index) => {
            const x = xCenter(index) - barW / 2
            const top = y(slot.players)
            return (
              <g key={slot.label}>
                {slot.players > 0 ? (
                  <path d={roundedTop(x, top, barW, plotBottom - top, 4)} fill={index === active ? 'var(--kv-chart-mark-active)' : 'var(--kv-chart-mark)'} />
                ) : null}
                <text x={xCenter(index)} y={top - 6} textAnchor="middle" className="fill-[var(--kv-text-muted)] text-[12px] font-semibold tabular-nums">
                  {slot.players}
                </text>
              </g>
            )
          })}

          {/* Oś przedziałów: liczba meczów, pod nią słowo. */}
          <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(plotBottom) + 0.5} y2={Math.round(plotBottom) + 0.5} stroke="var(--kv-chart-grid)" />
          {slots.map((slot, index) => (
            <text key={`x${slot.label}`} x={xCenter(index)} y={plotBottom + 16} textAnchor="middle" className="fill-[var(--kv-text)] text-[12px] font-semibold tabular-nums">
              {slot.label}
            </text>
          ))}
          <text x={PAD_LEFT + plotW / 2} y={plotBottom + 32} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px]">
            mecze w kadrze
          </text>
        </svg>

        {/* Dymek (komputer) — obok wskazanego słupka, żeby go nie zasłaniał. */}
        {activeSlot && !narrow ? (
          <div className="kv-panel pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg" style={{ left: tooltipLeft, width: tooltipWidth }} role="status">
            <SlotDetails slot={activeSlot} totalPlayers={totalPlayers} totalApps={totalApps} />
          </div>
        ) : null}
      </div>
      {/* Pole pod wykresem (telefon): stała wysokość — nic nie skacze. */}
      {narrow ? (
        <div className="min-h-[6.5rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activeSlot ? (
            <SlotDetails slot={activeSlot} totalPlayers={totalPlayers} totalApps={totalApps} />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">Dotknij słupka — tu pojawią się liczby: ilu zawodników i kto grał najczęściej.</div>
          )}
        </div>
      ) : null}
      <div className="px-1 pb-1 pt-2 text-[12px] text-[var(--kv-text-subtle)]">
        Ta sama lista co tabela — działają filtry, progi i wyszukiwarka.
      </div>
    </div>
  )
}

function SlotDetails({ slot, totalPlayers, totalApps }: { slot: Slot; totalPlayers: number; totalApps: number }) {
  const range = slot.to === Infinity ? `${slot.from} i więcej meczów` : slot.from === slot.to ? `${slot.from} ${matchesWord(slot.from)}` : `${slot.label} meczów`
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[15px] font-bold text-[var(--kv-text)]">{`${formatNumber(slot.players)} ${playersWord(slot.players)}`}</span>
        <span className="text-[var(--kv-text-muted)]">{range}</span>
      </div>
      {slot.players > 0 ? (
        <>
          <div className="text-[var(--kv-text-muted)]">
            {`${percent(slot.players, totalPlayers)} zawodników z listy · ${percent(slot.apps, totalApps)} wszystkich występów`}
          </div>
          <div className="mt-1 text-[12px] leading-snug text-[var(--kv-text-muted)]">
            {`Najwięcej: ${slot.top.map((player) => `${player.name} (${player.apps})`).join(', ')}`}
          </div>
        </>
      ) : null}
    </>
  )
}
