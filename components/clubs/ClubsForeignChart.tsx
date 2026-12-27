'use client'

// Wykres karty Kluby (Polska → Ogólne → Wg lat / Wg dekad, forma „Wykres”) — ładowany dopiero po wybraniu formy.
// Jedna miara: udział występów reprezentantów Polski w klubach zagranicznych (kraj klubu w dniu meczu — Pogoń Lwów
// w 1921 r. to klub polski). Słupki 0–100% (jedna seria — bez legendy), układ i obsługa jak wykres Debiutów:
// najechanie (telefon: dotknięcie) — dymek z liczbami, kliknięcie słupka (telefon: drugie dotknięcie) — tabela w tym
// samym widoku z rozwiniętym rokiem / dekadą (`onSelect`). Klawiatura: strzałki i Enter. Lata bez meczów — puste
// miejsce na osi. Wg lat — znaczniki turniejów pod osią (jak na innych wykresach z osią lat).
// Wygładź (Wg lat, `smooth`; decyzja użytkownika 2026-12-27; copilot-instructions §28): udział roku z pięciu lat razem
// (rok ± 2 lata — występy w klubach zagranicznych ÷ wszystkie występy z tych lat, nie średnia udziałów); oś 0–100% bez
// zmian; dymek — najpierw udział wygładzony z latami i liczbą występów, potem udział samego roku.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { markBandOf, TournamentDetails, TournamentLegend, TournamentTick, type TournamentMarks } from '@/components/matches/TournamentMarks'
import { formatNumber, pluralPl } from '@/lib/public/format'
import { pooledSums, SMOOTH_RADIUS, SMOOTH_TITLE_SUFFIX, smoothYears } from '@/lib/public/smoothing'

export type ClubsForeignChartGroup = {
  start: number
  polish: number
  foreign: number
  foreignClubs: number
  clubs: number
  // Kluby zagraniczne z największą liczbą występów w tym okresie (do dymka).
  topForeign: string[]
}

// `share` — wysokość słupka (przy ☑ Wygładź — udział wygładzony), `ownShare` — udział samego roku / dekady.
type SlotSmooth = { share: number; from: number; to: number; appearances: number }
type Slot = { start: number; label: string; group: ClubsForeignChartGroup | null; share: number | null; ownShare: number | null; smooth: SlotSmooth | null }

const PAD_LEFT = 40
const PAD_RIGHT = 10
// Tytuł i legenda turniejów — nad wykresem (HTML, zawija się na telefonie); w SVG tylko odstęp nad 100%.
const TITLE_BAND = 10
const AXIS_BAND = 24
const MAX_BAR = 24
const PERCENT_TICKS = [0, 25, 50, 75, 100]

function decadeLabel(start: number): string {
  return `${start}–${start + 9}`
}

function percentText(share: number): string {
  return `${Math.round(share * 100)}%`
}

export default function ClubsForeignChart({
  grouping,
  groups,
  onSelect,
  marks = null,
  smooth = false,
}: {
  grouping: 'year' | 'decade'
  groups: readonly ClubsForeignChartGroup[]
  onSelect: (start: number) => void
  marks?: TournamentMarks | null
  // ☑ Wygładź — tylko Wg lat.
  smooth?: boolean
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

  // Ciągła oś: od pierwszego do ostatniego roku / dekady z występami.
  const step = grouping === 'decade' ? 10 : 1
  const byStart = new Map(groups.map((group) => [group.start, group]))
  const slots: Slot[] = []
  const pooled = smooth && grouping === 'year'
    ? pooledSums(groups.map((group) => ({ at: group.start, present: group.polish + group.foreign > 0, sums: { foreign: group.foreign, total: group.polish + group.foreign } })), SMOOTH_RADIUS)
    : null
  if (groups.length > 0) {
    const first = Math.min(...groups.map((group) => group.start))
    const last = Math.max(...groups.map((group) => group.start))
    for (let start = first; start <= last; start += step) {
      const group = byStart.get(start) ?? null
      const total = group ? group.polish + group.foreign : 0
      const ownShare = group && total > 0 ? group.foreign / total : null
      const window = ownShare !== null ? pooled?.get(start) : undefined
      const smoothed = window && window.sums.total > 0
        ? { share: window.sums.foreign / window.sums.total, from: window.from, to: window.to, appearances: window.sums.total }
        : null
      slots.push({ start, label: grouping === 'decade' ? decadeLabel(start) : String(start), group, share: smoothed?.share ?? ownShare, ownShare, smooth: smoothed })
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
  const height = panelBottom + AXIS_BAND + markBand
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

  const activeSlot = active !== null ? slots[active] : null
  const tooltipWidth = 250
  const tooltipLeft = active !== null
    ? (xCenter(active) + 14 + tooltipWidth <= width ? xCenter(active) + 14 : Math.max(0, xCenter(active) - 14 - tooltipWidth))
    : 0
  const periodWord = grouping === 'decade' ? 'tej dekady' : 'tego roku'
  const first = slots[0]
  const last = slots[slots.length - 1]

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-1 pt-2 sm:px-3">
      {/* Tytuł (jedna seria — bez legendy serii) i legenda znaczników turniejów. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-1" style={{ paddingLeft: narrow ? undefined : PAD_LEFT - 8 }}>
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">
          Występy w klubach zagranicznych (%){pooled ? SMOOTH_TITLE_SUFFIX : ''}
        </span>
        <TournamentLegend marks={markBand ? marks : null} />
      </div>
      <div ref={boxRef} className="relative" style={{ height }}>
        {slots.length > 0 ? (
          <svg
            width={width}
            height={height}
            className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
            role="group"
            tabIndex={0}
            aria-label={`Udział występów w klubach zagranicznych ${grouping === 'decade' ? 'wg dekad' : 'wg lat'}, ${first.label} – ${last.label}. Strzałki — kolejne ${grouping === 'decade' ? 'dekady' : 'lata'}, Enter — kluby z tego okresu w tabeli.`}
            onPointerDown={(event) => setTouch(event.pointerType !== 'mouse')}
            onPointerMove={onPointerMove}
            onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
          >
            {/* Siatka i podziałki (włoskowate). */}
            {PERCENT_TICKS.map((value) => (
              <g key={value}>
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(y(value / 100)) + 0.5} y2={Math.round(y(value / 100)) + 0.5} stroke="var(--kv-chart-grid)" />
                <text x={PAD_LEFT - 6} y={y(value / 100) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{value}%</text>
              </g>
            ))}

            {/* Kreska celownika. */}
            {active !== null ? (
              <line x1={xCenter(active)} x2={xCenter(active)} y1={panelTop} y2={panelBottom} stroke="var(--kv-text-subtle)" strokeOpacity={0.55} />
            ) : null}

            {/* Słupki: zaokrąglony koniec, prosto przy osi. Rok z meczami, ale bez klubów zagranicznych — 0% (bez słupka). */}
            {slots.map((slot, index) => {
              if (slot.share === null || slot.share === 0) return null
              const x = xCenter(index) - barW / 2
              const top = y(slot.share)
              const h = panelBottom - top
              const r = Math.min(radius, h)
              const fill = index === active ? 'var(--kv-chart-mark-active)' : 'var(--kv-chart-mark)'
              return r > 0 ? (
                <path
                  key={slot.start}
                  d={`M${x},${panelBottom}V${top + r}Q${x},${top} ${x + r},${top}H${x + barW - r}Q${x + barW},${top} ${x + barW},${top + r}V${panelBottom}Z`}
                  fill={fill}
                />
              ) : (
                <rect key={slot.start} x={x} y={top} width={barW} height={h} fill={fill} />
              )
            })}

            {/* Oś czasu. */}
            <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(panelBottom) + 0.5} y2={Math.round(panelBottom) + 0.5} stroke="var(--kv-chart-grid)" />
            {markBand ? slots.map((slot, index) => (markOf(slot) ? <TournamentTick key={`t${slot.start}`} x={xCenter(index)} axisY={panelBottom} /> : null)) : null}
            {xLabels.map(({ slot, index }) => (
              <text key={`x${slot.start}`} x={xCenter(index)} y={panelBottom + 16 + markBand} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">
                {grouping === 'decade' && !decadeFull ? slot.start : slot.label}
              </text>
            ))}
          </svg>
        ) : null}

        {/* Dymek (komputer): najpierw liczby, potem okres i kluby; co da kliknięcie. */}
        {activeSlot && !narrow ? (
          <div
            className="kv-panel pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg"
            style={{ left: tooltipLeft, width: tooltipWidth }}
            role="status"
          >
            <SlotDetails slot={activeSlot} grouping={grouping} mark={markOf(activeSlot)} hint={activeSlot.group ? `${touch ? 'Dotknij ponownie' : 'Kliknij'}, aby zobaczyć kluby z ${periodWord}` : null} />
          </div>
        ) : null}
      </div>
      {/* Pole pod wykresem (telefon): stała wysokość — nic nie skacze. */}
      {narrow ? (
        <div className="min-h-[7.25rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activeSlot ? (
            <SlotDetails slot={activeSlot} grouping={grouping} mark={markOf(activeSlot)} hint={activeSlot.group ? `Dotknij ponownie, aby zobaczyć kluby z ${periodWord}` : null} />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">
              Dotknij {grouping === 'decade' ? 'dekady' : 'roku'} na wykresie — tu pojawią się liczby; drugie dotknięcie otwiera kluby w tabeli.
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function SlotDetails({ slot, grouping, mark, hint }: { slot: Slot; grouping: 'year' | 'decade'; mark: ReturnType<TournamentMarks['get']>; hint: string | null }) {
  const group = slot.group
  const total = group ? group.polish + group.foreign : 0
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[15px] font-bold text-[var(--kv-text)]">
          {slot.share !== null ? `${percentText(slot.share)} w klubach zagranicznych${slot.smooth ? ' (wygładzone)' : ''}` : 'Brak meczów'}
        </span>
      </div>
      <div className="text-[var(--kv-text-muted)]">{grouping === 'decade' ? `Dekada ${slot.label}` : `Rok ${slot.label}`}</div>
      {slot.smooth ? (
        <div className="text-[12px] text-[var(--kv-text-muted)]">
          wygładzone: {smoothYears(slot.smooth.from, slot.smooth.to)} razem, {formatNumber(slot.smooth.appearances)} {pluralPl(slot.smooth.appearances, 'występ', 'występy', 'występów')}
          {slot.ownShare !== null ? <> · w samym roku <span className="font-semibold text-[var(--kv-text)]">{percentText(slot.ownShare)}</span></> : null}
        </div>
      ) : null}
      {group && total > 0 ? (
        <div className="text-[12px] text-[var(--kv-text-muted)]">
          <span className="font-semibold text-[var(--kv-text)]">{formatNumber(group.foreign)}</span> z {formatNumber(total)} {pluralPl(total, 'występu', 'występów', 'występów')}
          {' · '}
          <span className="font-semibold text-[var(--kv-text)]">{formatNumber(group.foreignClubs)}</span> {pluralPl(group.foreignClubs, 'klub zagraniczny', 'kluby zagraniczne', 'klubów zagranicznych')} z {formatNumber(group.clubs)}
        </div>
      ) : null}
      {group && group.topForeign.length > 0 ? (
        <div className="mt-1 text-[12px] leading-snug text-[var(--kv-text-muted)]">
          {group.topForeign.slice(0, 4).join(', ')}
          {group.foreignClubs > 4 ? ` i ${group.foreignClubs - 4} ${pluralPl(group.foreignClubs - 4, 'inny', 'inne', 'innych')}` : ''}
        </div>
      ) : null}
      <TournamentDetails mark={mark} />
      {hint ? <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div> : null}
    </>
  )
}
