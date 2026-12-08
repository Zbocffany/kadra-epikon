'use client'

// Wykres Występów (forma „Wykres” w Występy → Wszyscy, Polska; tylko komputer) — ładowany dopiero po wybraniu formy.
//
// „Kariery w kadrze”: jeden wiersz = zawodnik z listy (ta sama kolejność co tabela, po 30), oś pozioma = lata.
// Każda kreska to mecz (występ w zakresie filtrów), cienka linia łączy pierwszy mecz z ostatnim — widać pokolenia
// (kto grał razem), długość kariery, gęstość gry i przerwy (powroty). Napis za ostatnią kreską — liczba meczów.
// Najechanie (tablet: dotknięcie) — dymek: mecze, lata, najdłuższa przerwa i najbliższy mecz; kliknięcie (tablet:
// drugie dotknięcie) — tabela z rozwiniętym wierszem zawodnika. Klawiatura: ↑ ↓ zawodnik, ← → mecz, Enter, Escape.
// Najdłuższa przerwa — jak w Powrotach (lib/public/players/comebacks.ts: bez czasu wojny). Gdy oś obejmuje lata
// 1939–1946 — szary pas wojny (WAR_BREAK) z podpisem i zdaniem w stopce.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { KvShowMore } from '@/components/kadra-v2/KadraV2Layout'
import { formatDate } from '@/lib/matches/display'
import { formatDateSpan, formatYearRange, pluralPl } from '@/lib/public/format'
import { adjustedGap, WAR_BREAK, type AdjustedGap } from '@/lib/public/players/comebacks'

export type CareerMatch = { date: string; label: string }
// `matches` — rosnąco po dacie.
export type CareerPlayer = { id: string; name: string; matches: readonly CareerMatch[] }

const PAGE = 30
const AXIS_BAND = 22
const PAD_RIGHT = 30
const YEAR_STEPS = [1, 2, 5, 10, 20, 25, 50]

const yearStart = (year: number) => Date.UTC(year, 0, 1)
const timeOf = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))
const matchesWord = (count: number) => pluralPl(count, 'mecz', 'mecze', 'meczów')

type Gap = AdjustedGap & { from: string; to: string }

// Najdłuższa przerwa — ta sama definicja co Powroty (bez czasu wojny, gdy kadra nie grała).
function longestGap(matches: readonly CareerMatch[]): Gap | null {
  let best: Gap | null = null
  for (let index = 1; index < matches.length; index += 1) {
    const gap = adjustedGap(matches[index - 1].date, matches[index].date)
    if (!best || gap.days > best.days) best = { ...gap, from: matches[index - 1].date, to: matches[index].date }
  }
  return best
}

export default function CareersChart({ players, onSelect }: { players: readonly CareerPlayer[]; onSelect: (id: string) => void }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1024 : Math.min(window.innerWidth, 1200)))
  const [shown, setShown] = useState(PAGE)
  const [active, setActive] = useState<{ row: number; match: number } | null>(null)
  const [touch, setTouch] = useState(false)
  const pointerRef = useRef<{ type: string; x: number; y: number; time: number } | null>(null)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setWidth(box.clientWidth))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const rows = players.slice(0, shown).filter((player) => player.matches.length > 0)
  const rowH = 20
  const nameW = 168
  const plotW = Math.max(width - nameW - PAD_RIGHT, 40)
  const top = AXIS_BAND
  const bottom = top + rows.length * rowH
  const height = bottom + AXIS_BAND

  // Oś lat: od roku pierwszego meczu do końca roku ostatniego (wśród pokazanych zawodników).
  let minYear = Infinity
  let maxYear = -Infinity
  for (const player of rows) {
    minYear = Math.min(minYear, Number(player.matches[0].date.slice(0, 4)))
    maxYear = Math.max(maxYear, Number(player.matches[player.matches.length - 1].date.slice(0, 4)))
  }
  if (!Number.isFinite(minYear)) {
    minYear = 2000
    maxYear = 2000
  }
  const t0 = yearStart(minYear)
  const t1 = yearStart(maxYear + 1)
  const x = (time: number) => nameW + ((time - t0) / (t1 - t0)) * plotW
  const yearW = plotW / (maxYear + 1 - minYear)
  const step = YEAR_STEPS.find((candidate) => candidate * yearW >= 46) ?? 100
  const ticks: number[] = []
  for (let year = Math.ceil(minYear / step) * step; year <= maxYear + 1; year += step) ticks.push(year)

  // Pas wojny (kadra nie grała — WAR_BREAK): tłumaczy dziurę w karierach. Tylko gdy oś go obejmuje.
  const warFrom = Math.max(t0, timeOf(WAR_BREAK.from))
  const warTo = Math.min(t1, timeOf(WAR_BREAK.to))
  const war = warTo > warFrom ? { left: x(warFrom), width: x(warTo) - x(warFrom) } : null
  const warLabel = !war ? '' : war.width >= 110 ? 'II wojna światowa' : war.width >= 38 ? 'wojna' : ''

  const rowAt = (clientY: number, target: SVGSVGElement) => {
    const offset = clientY - target.getBoundingClientRect().top - top
    const row = Math.floor(offset / rowH)
    return offset < 0 || row >= rows.length ? null : row
  }
  const nearestMatch = (row: number, clientX: number, target: SVGSVGElement) => {
    const time = t0 + ((clientX - target.getBoundingClientRect().left - nameW) / plotW) * (t1 - t0)
    const matches = rows[row].matches
    let best = 0
    for (let index = 1; index < matches.length; index += 1) {
      if (Math.abs(timeOf(matches[index].date) - time) < Math.abs(timeOf(matches[best].date) - time)) best = index
    }
    return best
  }

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerType !== 'mouse') return
    if (touch) setTouch(false)
    const row = rowAt(event.clientY, event.currentTarget)
    setActive(row === null ? null : { row, match: nearestMatch(row, event.clientX, event.currentTarget) })
  }

  function onPointerDown(event: PointerEvent<SVGSVGElement>) {
    pointerRef.current = { type: event.pointerType, x: event.clientX, y: event.clientY, time: event.timeStamp }
    setTouch(event.pointerType !== 'mouse')
  }

  // Dotyk: puszczenie palca bez przesunięcia (przewijanie wykresu nie liczy się jako dotknięcie). Pierwsze dotknięcie
  // zawodnika = dymek, drugie (ten sam zawodnik) = tabela. Nie zależy od „click” po dotknięciu.
  function onPointerUp(event: PointerEvent<SVGSVGElement>) {
    const down = pointerRef.current
    if (!down || down.type === 'mouse') return
    if (Math.abs(event.clientX - down.x) > 10 || Math.abs(event.clientY - down.y) > 10 || event.timeStamp - down.time > 700) return
    const row = rowAt(event.clientY, event.currentTarget)
    if (row === null) return
    if (active?.row !== row) setActive({ row, match: nearestMatch(row, event.clientX, event.currentTarget) })
    else onSelect(rows[row].id)
  }

  // Mysz: dymek już widać (najechanie) — kliknięcie = wiersz w tabeli. „click” po dotknięciu — pominięty (obsłużony wyżej).
  function onClick(event: MouseEvent<SVGSVGElement>) {
    if (pointerRef.current && pointerRef.current.type !== 'mouse') return
    const row = rowAt(event.clientY, event.currentTarget)
    if (row !== null) onSelect(rows[row].id)
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (rows.length === 0) return
    const current = active ?? { row: -1, match: 0 }
    const go = (row: number, match: number | 'last') => {
      event.preventDefault()
      const safeRow = Math.min(rows.length - 1, Math.max(0, row))
      const count = rows[safeRow].matches.length
      setActive({ row: safeRow, match: match === 'last' ? count - 1 : Math.min(count - 1, Math.max(0, match)) })
    }
    if (event.key === 'ArrowDown') go(current.row + 1, 0)
    else if (event.key === 'ArrowUp') go(current.row < 0 ? rows.length - 1 : current.row - 1, 0)
    else if (event.key === 'ArrowRight' && active) go(active.row, active.match + 1)
    else if (event.key === 'ArrowLeft' && active) go(active.row, active.match - 1)
    else if (event.key === 'End' && active) go(active.row, 'last')
    else if (event.key === 'Home' && active) go(active.row, 0)
    else if (event.key === 'Enter' && active) {
      event.preventDefault()
      onSelect(rows[active.row].id)
    } else if (event.key === 'Escape') setActive(null)
  }

  const activePlayer = active ? rows[active.row] : null
  const activeMatch = active && activePlayer ? activePlayer.matches[active.match] : null
  const gap = activePlayer ? longestGap(activePlayer.matches) : null

  // Dymek: obok najbliższego meczu, pod wierszem (przy dole — nad nim).
  const tipW = 300
  const tipH = 128
  const rowTop = active ? top + active.row * rowH : 0
  const tipTop = rowTop + rowH + 4 + tipH > height && rowTop - tipH - 4 >= 0 ? rowTop - tipH - 4 : rowTop + rowH + 4
  const anchorX = activeMatch ? x(timeOf(activeMatch.date)) : nameW
  const tipLeft = anchorX + 12 + tipW <= width ? anchorX + 12 : Math.max(0, anchorX - 12 - tipW)

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-2 pt-2 sm:px-3">
      <div className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">
        Kariery w kadrze · każda kreska to mecz
      </div>
      <div ref={boxRef} className="relative" style={{ height }}>
        <svg
          width={width}
          height={height}
          className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
          role="group"
          tabIndex={0}
          aria-label={`Kariery w kadrze: ${rows.length} ${pluralPl(rows.length, 'zawodnik', 'zawodników', 'zawodników')} z listy, lata ${formatYearRange(minYear, maxYear)}. Strzałki w górę i w dół — zawodnik, w lewo i w prawo — mecz, Enter — wiersz w tabeli.`}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerMove={onPointerMove}
          onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
          onClick={onClick}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
        >
          {war ? <rect x={war.left} y={top} width={war.width} height={bottom - top} fill="var(--kv-text-subtle)" fillOpacity={0.08} /> : null}

          {/* Siatka lat i podpisy (u góry i na dole — lista bywa długa). */}
          {ticks.map((year) => {
            const tx = Math.round(x(yearStart(year))) + 0.5
            return (
              <g key={year}>
                <line x1={tx} x2={tx} y1={top} y2={bottom} stroke="var(--kv-chart-grid)" />
                <text x={tx} y={top - 8} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{year}</text>
                {rows.length > 12 ? (
                  <text x={tx} y={bottom + 15} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{year}</text>
                ) : null}
              </g>
            )
          })}

          {rows.map((player, index) => {
            const center = top + index * rowH + rowH / 2
            const first = x(timeOf(player.matches[0].date))
            const last = x(timeOf(player.matches[player.matches.length - 1].date))
            const isActive = active?.row === index
            const ticksPath = player.matches.map((match) => `M${x(timeOf(match.date)).toFixed(1)},${center - 5}v10`).join('')
            return (
              <g key={player.id}>
                {isActive ? <rect x={0} y={top + index * rowH} width={width} height={rowH} fill="var(--kv-text-subtle)" fillOpacity={0.1} /> : null}
                <text
                  x={nameW - 8}
                  y={center + 4}
                  textAnchor="end"
                  className={`text-[12px] ${isActive ? 'fill-[var(--kv-text)] font-bold' : 'fill-[var(--kv-text-muted)] font-semibold'}`}
                >
                  {player.name}
                </text>
                <line x1={first} x2={last} y1={center + 0.5} y2={center + 0.5} stroke="var(--kv-text-subtle)" strokeOpacity={0.45} />
                <path d={ticksPath} stroke="var(--kv-chart-mark)" strokeWidth={2} />
                <text x={last + 6} y={center + 4} className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{player.matches.length}</text>
              </g>
            )
          })}

          {war && warLabel ? (
            <text
              x={war.left + war.width / 2}
              y={top + 13}
              textAnchor="middle"
              stroke="var(--kv-row-bg)"
              strokeWidth={3}
              paintOrder="stroke"
              className="fill-[var(--kv-text-subtle)] text-[11px] font-semibold"
            >
              {warLabel}
            </text>
          ) : null}

          {/* Wskazany mecz. */}
          {activeMatch && active ? (
            <rect
              x={x(timeOf(activeMatch.date)) - 2}
              y={top + active.row * rowH + rowH / 2 - 7}
              width={4}
              height={14}
              rx={1}
              fill="var(--kv-chart-mark-active)"
              stroke="var(--kv-row-bg)"
              strokeWidth={1}
            />
          ) : null}
        </svg>

        {activePlayer && activeMatch ? (
          <div
            className="kv-panel pointer-events-none absolute z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg"
            style={{ left: tipLeft, top: tipTop, width: tipW }}
            role="status"
          >
            <div className="text-[15px] font-bold text-[var(--kv-text)]">{activePlayer.name}</div>
            <div className="text-[var(--kv-text-muted)]">
              {`${activePlayer.matches.length} ${matchesWord(activePlayer.matches.length)} · ${formatYearRange(Number(activePlayer.matches[0].date.slice(0, 4)), Number(activePlayer.matches[activePlayer.matches.length - 1].date.slice(0, 4)))}`}
            </div>
            <div className="text-[var(--kv-text-muted)]">
              {gap?.isComeback
                ? `Najdłuższa przerwa: ${formatDateSpan(gap.from, gap.effectiveEnd)} (${gap.from.slice(0, 4)} → ${gap.to.slice(0, 4)})${gap.warDays > 0 ? ', bez lat wojny' : ''}`
                : 'Bez przerwy dłuższej niż rok'}
            </div>
            <div className="mt-1 truncate font-semibold text-[var(--kv-text)]">{`${formatDate(activeMatch.date)} · ${activeMatch.label}`}</div>
            <div className="text-[12px] text-[var(--kv-text-subtle)]">{touch ? 'Dotknij jeszcze raz — wiersz w tabeli' : 'Kliknij — wiersz w tabeli'}</div>
          </div>
        ) : null}
      </div>
      <KvShowMore remaining={players.length - shown} pageSize={PAGE} onClick={() => setShown((count) => count + PAGE)} />
      <div className="px-1 pt-2 text-[12px] text-[var(--kv-text-subtle)]">
        Ta sama lista i kolejność co tabela — działają filtry, progi, wyszukiwarka i sortowanie.
        {war ? ` Szary pas — wojna: kadra nie grała od ${formatDate(WAR_BREAK.from)} do ${formatDate(WAR_BREAK.to)}.` : null}
      </div>
    </div>
  )
}
