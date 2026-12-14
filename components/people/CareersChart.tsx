'use client'

// Wykres Piłkarze → Występy → Rozpiętość (forma „Wykres”, Polska) — ładowany dopiero po wybraniu formy.
//
// „Okres gry” (2026-12-14, po uwagach testerów — dawne „Kariery w kadrze” z kreską na każdy mecz, po 30 zawodników,
// były nieczytelne): jeden wiersz = zawodnik z listy (ta sama kolejność co tabela — na start od najdłuższej kariery),
// po 20; jeden pasek od debiutu do ostatniego meczu, za nim długość („18,2 l.”); jeden mecz — kropka. Oś = lata. Widać
// to, czego tabela nie pokaże: kto grał w tym samym czasie (pokolenia). Także na telefonie (krótkie nazwiska).
// Najechanie (telefon: dotknięcie, liczby w polu pod wykresem) — okres, rozpiętość, mecze i „% zagranych”;
// kliknięcie (telefon: drugie dotknięcie) — tabela z rozwiniętym wierszem. Klawiatura: ↑ ↓ zawodnik, Enter, Escape.
// Gdy oś obejmuje lata 1939–1946 — szary pas wojny (WAR_BREAK) z podpisem i zdaniem w stopce.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { KvShowMore } from '@/components/kadra-v2/KadraV2Layout'
import { formatDate } from '@/lib/matches/display'
import { formatDateSpan, formatYearRange, pluralPl } from '@/lib/public/format'
import { WAR_BREAK } from '@/lib/public/players/comebacks'

// first / last — daty pierwszego i ostatniego meczu (w zakresie filtrów); teamShare — „% zagranych” (od 3 meczów).
export type CareerPlayer = { id: string; name: string; short: string; first: string; last: string; apps: number; teamShare: number | null }

const PAGE = 20
const AXIS_BAND = 22
const YEAR_STEPS = [1, 2, 5, 10, 20, 25, 50]
const DAY_MS = 86_400_000

const yearStart = (year: number) => Date.UTC(year, 0, 1)
const timeOf = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))
const matchesWord = (count: number) => pluralPl(count, 'mecz', 'mecze', 'meczów')

// Długość za paskiem — jak Rozpiętość na telefonie: poniżej roku dni, dalej lata z jednym miejscem po przecinku.
function spanLabel(player: CareerPlayer): string {
  const days = Math.round((timeOf(player.last) - timeOf(player.first)) / DAY_MS)
  if (days === 0) return '1 mecz'
  return days < 365 ? `${days} ${days === 1 ? 'dzień' : 'dni'}` : `${(days / 365.2425).toFixed(1).replace('.', ',')} l.`
}

export default function CareersChart({ players, onSelect }: { players: readonly CareerPlayer[]; onSelect: (id: string) => void }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1024 : Math.min(window.innerWidth, 1200)))
  const [shown, setShown] = useState(PAGE)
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

  const rows = players.slice(0, shown)
  const narrow = width < 640
  const rowH = narrow ? 26 : 24
  const nameW = narrow ? 108 : 176
  const padRight = 54
  const plotW = Math.max(width - nameW - padRight, 40)
  const top = AXIS_BAND
  const bottom = top + rows.length * rowH
  const height = bottom + (rows.length > 12 ? AXIS_BAND : 6)

  // Oś lat: od roku pierwszego meczu do końca roku ostatniego (wśród pokazanych zawodników).
  let minYear = Infinity
  let maxYear = -Infinity
  for (const player of rows) {
    minYear = Math.min(minYear, Number(player.first.slice(0, 4)))
    maxYear = Math.max(maxYear, Number(player.last.slice(0, 4)))
  }
  if (!Number.isFinite(minYear)) {
    minYear = 2000
    maxYear = 2000
  }
  const t0 = yearStart(minYear)
  const t1 = yearStart(maxYear + 1)
  const x = (time: number) => nameW + ((time - t0) / (t1 - t0)) * plotW
  const yearW = plotW / (maxYear + 1 - minYear)
  const step = YEAR_STEPS.find((candidate) => candidate * yearW >= 40) ?? 100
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

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerType !== 'mouse') return
    if (touch) setTouch(false)
    setActive(rowAt(event.clientY, event.currentTarget))
  }

  function onPointerDown(event: PointerEvent<SVGSVGElement>) {
    pointerRef.current = { type: event.pointerType, x: event.clientX, y: event.clientY, time: event.timeStamp }
    setTouch(event.pointerType !== 'mouse')
  }

  // Dotyk: puszczenie palca bez przesunięcia (przewijanie wykresu nie liczy się jako dotknięcie). Pierwsze dotknięcie
  // zawodnika = liczby, drugie (ten sam zawodnik) = tabela. Nie zależy od „click” po dotknięciu.
  function onPointerUp(event: PointerEvent<SVGSVGElement>) {
    const down = pointerRef.current
    if (!down || down.type === 'mouse') return
    if (Math.abs(event.clientX - down.x) > 10 || Math.abs(event.clientY - down.y) > 10 || event.timeStamp - down.time > 700) return
    const row = rowAt(event.clientY, event.currentTarget)
    if (row === null) return
    if (active !== row) setActive(row)
    else onSelect(rows[row].id)
  }

  // Mysz: liczby już widać (najechanie) — kliknięcie = wiersz w tabeli. „click” po dotknięciu — pominięty (obsłużony wyżej).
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

  const activePlayer = active !== null ? rows[active] ?? null : null

  // Dymek (komputer): za końcem paska wskazanego wiersza, pod nim (przy dole — nad nim).
  const tipW = 280
  const tipH = 104
  const rowTop = active !== null ? top + active * rowH : 0
  const tipTop = rowTop + rowH + 4 + tipH > height && rowTop - tipH - 4 >= 0 ? rowTop - tipH - 4 : rowTop + rowH + 4
  const anchorX = activePlayer ? x(timeOf(activePlayer.last)) : nameW
  const tipLeft = anchorX + 12 + tipW <= width ? anchorX + 12 : Math.max(0, anchorX - 12 - tipW)

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-2 pt-2 sm:px-3">
      <div className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">
        Okres gry · od debiutu do ostatniego meczu
      </div>
      <div ref={boxRef} className="relative" style={{ height }}>
        <svg
          width={width}
          height={height}
          className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
          role="group"
          tabIndex={0}
          aria-label={`Okres gry: ${rows.length} ${pluralPl(rows.length, 'zawodnik', 'zawodników', 'zawodników')} z listy, lata ${formatYearRange(minYear, maxYear)} — pasek od debiutu do ostatniego meczu. Strzałki w górę i w dół — zawodnik, Enter — wiersz w tabeli.`}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerMove={onPointerMove}
          onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
          onClick={onClick}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
        >
          {war ? <rect x={war.left} y={top} width={war.width} height={bottom - top} fill="var(--kv-text-subtle)" fillOpacity={0.08} /> : null}

          {/* Siatka lat i podpisy (u góry, przy długiej liście także na dole). */}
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
            const first = x(timeOf(player.first))
            const last = x(timeOf(player.last))
            const isActive = active === index
            const fill = isActive ? 'var(--kv-chart-mark-active)' : 'var(--kv-chart-mark)'
            const barWidth = Math.max(last - first, 0)
            return (
              <g key={player.id}>
                {isActive ? <rect x={0} y={top + index * rowH} width={width} height={rowH} fill="var(--kv-text-subtle)" fillOpacity={0.1} /> : null}
                <text
                  x={nameW - 8}
                  y={center + 4}
                  textAnchor="end"
                  className={`text-[12px] ${isActive ? 'fill-[var(--kv-text)] font-bold' : 'fill-[var(--kv-text-muted)] font-semibold'}`}
                >
                  {narrow ? player.short : player.name}
                </text>
                {barWidth >= 8 ? (
                  <rect x={first} y={center - 4} width={barWidth} height={8} rx={4} fill={fill} />
                ) : (
                  <circle cx={(first + last) / 2} cy={center} r={4} fill={fill} />
                )}
                <text x={Math.max(last, first + 4) + 6} y={center + 4} className="fill-[var(--kv-text-subtle)] text-[11px] font-semibold tabular-nums">
                  {spanLabel(player)}
                </text>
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
        </svg>

        {activePlayer && !narrow ? (
          <div
            className="kv-panel pointer-events-none absolute z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg"
            style={{ left: tipLeft, top: tipTop, width: tipW }}
            role="status"
          >
            <PlayerDetails player={activePlayer} hint={touch ? 'Dotknij jeszcze raz — wiersz w tabeli' : 'Kliknij — wiersz w tabeli'} />
          </div>
        ) : null}
      </div>
      {/* Pole pod wykresem (telefon): stała wysokość — nic nie skacze. */}
      {narrow ? (
        <div className="min-h-[6.25rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activePlayer ? (
            <PlayerDetails player={activePlayer} hint="Dotknij jeszcze raz — wiersz w tabeli" />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">Dotknij zawodnika — tu pojawią się liczby; drugie dotknięcie otwiera jego wiersz w tabeli.</div>
          )}
        </div>
      ) : null}
      <KvShowMore remaining={players.length - shown} pageSize={PAGE} onClick={() => setShown((count) => count + PAGE)} />
      <div className="px-1 pt-2 text-[12px] text-[var(--kv-text-subtle)]">
        Ta sama lista i kolejność co tabela — działają filtry, progi, wyszukiwarka i sortowanie.
        {war ? ` Szary pas — wojna: kadra nie grała od ${formatDate(WAR_BREAK.from)} do ${formatDate(WAR_BREAK.to)}.` : null}
      </div>
    </div>
  )
}

function PlayerDetails({ player, hint }: { player: CareerPlayer; hint: string }) {
  const firstYear = Number(player.first.slice(0, 4))
  const lastYear = Number(player.last.slice(0, 4))
  return (
    <>
      <div className="text-[15px] font-bold text-[var(--kv-text)]">{player.name}</div>
      <div className="text-[var(--kv-text-muted)]">
        {player.first === player.last
          ? `Jeden dzień w kadrze: ${formatDate(player.first)}`
          : `${formatYearRange(firstYear, lastYear)} · ${formatDateSpan(player.first, player.last)}`}
      </div>
      <div className="text-[var(--kv-text-muted)]">
        {`${player.apps} ${matchesWord(player.apps)}`}
        {player.teamShare !== null ? ` · zagrał w ${Math.round(player.teamShare * 100)}% meczów kadry w tym czasie` : ''}
      </div>
      <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div>
    </>
  )
}
