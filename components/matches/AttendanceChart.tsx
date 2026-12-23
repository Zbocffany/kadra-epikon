'use client'

// Wykres Mecze → Frekwencja (forma „Wykres” w widokach Wg lat / Wg dekad; Wg lat tylko na komputerze) — ładowany
// dopiero po wybraniu formy. Decyzje użytkownika 2026-12-09: słupek = średnia liczba widzów na meczu w roku / dekadzie
// (średnich nie da się układać jedna na drugiej — jedna seria naraz); miejsce wybiera pasek „Na wykresie” (Dom /
// Wyjazd i neutralny / Wszystkie) — to ten sam filtr co „Miejsce rozegrania meczu”, na start Dom. Kolor słupka mówi,
// co wybrano: zielony — dom, niebieski — wyjazd / teren neutralny, szary — mecze z różnych miejsc. Jedna seria — bez
// legendy, nazwa serii w tytule. Wcześniejszy wykres kropkowy (mecz = kropka) usunięty tego samego dnia.
// Ta sama lista co tabela (filtry, szukaj, pole „Z meczami bez kibiców”). Lata / dekady bez meczów — puste miejsce na
// osi. Najechanie (telefon: dotknięcie) — liczby; kliknięcie słupka (telefon: drugie dotknięcie) — tabela w tym samym
// widoku z rozwiniętym wierszem tego roku / dekady (`onSelect`). Klawiatura: strzałki i Enter. Bez filtra z wykresu.
// Wygładź (Wg lat, decyzja użytkownika 2026-12-22): grupa z `smooth` — słupek pokazuje średnią z lat rok ± 2 (widzowie
// ÷ mecze z pięciu lat, nie średnia średnich), dymek — wygładzoną i z samego roku.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { formatNumber, pluralPl } from '@/lib/public/format'
import { SMOOTH_TITLE_SUFFIX, smoothYears } from '@/lib/public/smoothing'
import { markBandOf, TournamentDetails, TournamentLegend, TournamentTick, type TournamentMarks } from '@/components/matches/TournamentMarks'

export type AttendanceChartGroup = {
  // Rok albo pierwszy rok dekady.
  start: number
  // Średnia liczba widzów na meczu.
  average: number
  matches: number
  // Mecz z największą liczbą widzów (do dymka): „Polska – Anglia, 12.10.2012”.
  top: { label: string; attendance: number } | null
  // Wygładź: średnia z lat `from`–`to` (`matches` — mecze z liczbą widzów).
  smooth?: { average: number; from: number; to: number; matches: number }
}

// Liczba na słupku: wygładzona, gdy jest.
const plotted = (group: AttendanceChartGroup) => group.smooth?.average ?? group.average

export type AttendanceChartTone = 'home' | 'away' | 'all'

type Slot = { start: number; label: string; group: AttendanceChartGroup | null }

const PAD_LEFT = 48
const PAD_RIGHT = 10
// Miejsce nad najwyższym słupkiem na podpis liczby.
const TOP_BAND = 22
const AXIS_BAND = 24
const MAX_BAR = 36
const FILL: Record<AttendanceChartTone, string> = {
  home: 'var(--kv-chart-home)',
  away: 'var(--kv-chart-away)',
  all: 'var(--kv-chart-all)',
}

// Skok podziałki: 1 / 2 / 5 × 10^n, tak żeby wyszło najwyżej `maxTicks` odstępów.
function niceStep(range: number, maxTicks: number): number {
  const raw = Math.max(range, 1) / maxTicks
  const power = 10 ** Math.floor(Math.log10(raw))
  for (const factor of [1, 2, 5, 10]) {
    if (factor * power >= raw) return factor * power
  }
  return 10 * power
}

// Liczba widzów krótko: „20 tys.” (oś, podpisy nad słupkami).
function thousands(value: number): string {
  if (value === 0) return '0'
  return value >= 1000 ? `${formatNumber(Math.round(value / 1000))} tys.` : formatNumber(value)
}

// Słupek z zaokrąglonym końcem u góry, prosto przy osi.
function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

export default function AttendanceChart({
  grouping,
  groups,
  tone,
  series,
  onSelect,
  marks = null,
}: {
  grouping: 'year' | 'decade'
  groups: readonly AttendanceChartGroup[]
  tone: AttendanceChartTone
  // Nazwa serii w tytule, np. „Dom”, „Wyjazd i neutralny”, „Wszystkie mecze”.
  series: string
  onSelect: (start: number) => void
  // Wg lat: lata turniejów (MŚ, ME, IO) — znacznik pod osią, linijka w dymku.
  marks?: TournamentMarks | null
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1024 : Math.min(window.innerWidth, 1200)))
  const [active, setActive] = useState<number | null>(null)
  // Dotyk (telefon): pierwsze dotknięcie = liczby, drugie = tabela. Mysz: najechanie = dymek, kliknięcie = tabela.
  const [touch, setTouch] = useState(false)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setWidth(box.clientWidth))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  // Ciągła oś: od pierwszego do ostatniego roku / dekady z meczami, puste miejsca bez słupka.
  const step = grouping === 'decade' ? 10 : 1
  const byStart = new Map(groups.map((group) => [group.start, group]))
  const slots: Slot[] = []
  if (groups.length > 0) {
    const first = Math.min(...groups.map((group) => group.start))
    const last = Math.max(...groups.map((group) => group.start))
    for (let start = first; start <= last; start += step) {
      slots.push({ start, label: grouping === 'decade' ? `${start}–${start + 9}` : String(start), group: byStart.get(start) ?? null })
    }
  }

  const narrow = width < 640
  const plotH = narrow ? 210 : 270
  const plotW = Math.max(width - PAD_LEFT - PAD_RIGHT, 40)
  const n = Math.max(slots.length, 1)
  const slotW = plotW / n
  const plotTop = TOP_BAND
  const plotBottom = plotTop + plotH
  const markBand = grouping === 'year' ? markBandOf(marks) : 0
  const height = plotBottom + AXIS_BAND + markBand
  const markOf = (slot: Slot) => (markBand ? marks?.get(slot.start) : undefined)

  // Skala ze średnich samych lat, także przy ☑ Wygładź: liczba wygładzona to średnia ważona lat z okna, więc nie wychodzi poza ich zakres — pole zmienia słupki, nie oś (uwaga
  // użytkownika 2026-12-22).
  const maxValue = Math.max(1, ...groups.map((group) => group.average))
  const tickStep = niceStep(maxValue, narrow ? 4 : 5)
  const yMax = Math.ceil(maxValue / tickStep) * tickStep
  const ticks: number[] = []
  for (let value = 0; value <= yMax + 1e-9; value += tickStep) ticks.push(value)
  const y = (value: number) => plotBottom - (value / yMax) * plotH

  const xCenter = (index: number) => PAD_LEFT + (index + 0.5) * slotW
  const gap = Math.min(2, slotW * 0.25)
  const barW = Math.min(MAX_BAR, Math.max(1, slotW - gap - (slotW > 24 ? slotW * 0.3 : 0)))
  // Podpis liczby nad słupkiem — tylko gdy się mieści (dekady na komputerze).
  const valueLabels = slotW >= 44

  // Podpisy osi X: tyle, ile się mieści (lata: co 1 / 2 / 5 / 10 / 20; dekady: pełny zakres albo sam rok początku).
  const decadeFull = grouping === 'decade' && slotW >= 64
  const labelWidth = grouping === 'decade' ? (decadeFull ? 60 : 34) : 34
  const labelEvery = [1, 2, 5, 10, 20, 50].find((every) => slotW * every >= labelWidth) ?? 50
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
    // Mysz: dymek już widać (najechanie) — kliknięcie otwiera tabelę. Dotyk: pierwsze dotknięcie = liczby, drugie = tabela.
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
    } else if (event.key === 'Enter' && active !== null && slots[active]?.group) {
      onSelect(slots[active].start)
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }

  const activeSlot = active !== null ? slots[active] ?? null : null
  // Komputer: dymek obok wskazanej kolumny (z prawej, a gdy brak miejsca — z lewej), żeby nie zasłaniał słupka.
  const tooltipWidth = 250
  const tooltipLeft = active !== null
    ? (xCenter(active) + slotW / 2 + 10 + tooltipWidth <= width ? xCenter(active) + slotW / 2 + 10 : Math.max(0, xCenter(active) - slotW / 2 - 10 - tooltipWidth))
    : 0
  // „z tej dekady” / „z tego roku”.
  const periodWord = grouping === 'decade' ? 'tej dekady' : 'tego roku'
  const first = slots[0]
  const last = slots[slots.length - 1]

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-1 pt-2 sm:px-3">
      {/* Tytuł z nazwą serii (jedna seria — bez legendy; kolor słupka = wybrane miejsce). */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pb-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Średnio widzów na meczu{groups.some((group) => group.smooth) ? SMOOTH_TITLE_SUFFIX : ''}</span>
        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--kv-text-muted)]">
          <span aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: FILL[tone] }} />
          {series}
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
            aria-label={`Wykres frekwencji ${grouping === 'decade' ? 'wg dekad' : 'wg lat'} (${series}), ${first.label} – ${last.label}: średnia liczba widzów na meczu. Strzałki — kolejne ${grouping === 'decade' ? 'dekady' : 'lata'}, Enter — mecze w tabeli.`}
            onPointerDown={(event) => setTouch(event.pointerType !== 'mouse')}
            onPointerMove={onPointerMove}
            onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
            style={{ cursor: activeSlot?.group && !touch ? 'pointer' : undefined }}
          >
            {/* Wskazany rok / dekada — tło całej kolumny (cel większy niż słupek). */}
            {active !== null ? (
              <rect x={PAD_LEFT + active * slotW} y={plotTop - TOP_BAND} width={slotW} height={plotH + TOP_BAND} fill="var(--kv-chart-grid)" />
            ) : null}

            {/* Siatka i podziałki (włoskowate, jednolite). */}
            {ticks.map((value) => (
              <g key={value}>
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(y(value)) + 0.5} y2={Math.round(y(value)) + 0.5} stroke="var(--kv-chart-grid)" />
                <text x={PAD_LEFT - 6} y={y(value) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{thousands(value)}</text>
              </g>
            ))}

            {/* Słupki: zaokrąglony koniec u góry, prosto przy osi. */}
            {slots.map((slot, index) => {
              if (!slot.group) return null
              const x = xCenter(index) - barW / 2
              const top = y(plotted(slot.group))
              const h = plotBottom - top
              return (
                <g key={slot.start}>
                  {barW >= 8 ? (
                    <path d={roundedTop(x, top, barW, h, 4)} fill={FILL[tone]} />
                  ) : (
                    <rect x={x} y={top} width={barW} height={h} fill={FILL[tone]} />
                  )}
                  {valueLabels ? (
                    <text x={xCenter(index)} y={top - 6} textAnchor="middle" className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums">
                      {thousands(plotted(slot.group))}
                    </text>
                  ) : null}
                </g>
              )
            })}

            {/* Oś czasu. */}
            <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(plotBottom) + 0.5} y2={Math.round(plotBottom) + 0.5} stroke="var(--kv-chart-grid)" />
            {markBand ? slots.map((slot, index) => (markOf(slot) ? <TournamentTick key={`t${slot.start}`} x={xCenter(index)} axisY={plotBottom} /> : null)) : null}
            {xLabels.map(({ slot, index }) => (
              <text key={`x${slot.start}`} x={xCenter(index)} y={plotBottom + 16 + markBand} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">
                {grouping === 'decade' && !decadeFull ? slot.start : slot.label}
              </text>
            ))}
          </svg>
        ) : null}

        {/* Dymek (komputer) — obok wskazanej kolumny. */}
        {activeSlot && !narrow ? (
          <div className="kv-panel pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg" style={{ left: tooltipLeft, width: tooltipWidth }} role="status">
            <SlotDetails
              slot={activeSlot}
              mark={markOf(activeSlot)}
              grouping={grouping}
              hint={activeSlot.group ? `${touch ? 'Dotknij ponownie' : 'Kliknij'}, aby zobaczyć mecze z ${periodWord}` : null}
            />
          </div>
        ) : null}
      </div>
      {/* Pole pod wykresem (telefon): stała wysokość — nic nie skacze. */}
      {narrow ? (
        <div className="min-h-[6.75rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activeSlot ? (
            <SlotDetails slot={activeSlot} mark={markOf(activeSlot)} grouping={grouping} hint={activeSlot.group ? `Dotknij ponownie, aby zobaczyć mecze z ${periodWord}` : null} />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">
              Dotknij {grouping === 'decade' ? 'dekady' : 'roku'} na wykresie — tu pojawią się liczby; drugie dotknięcie otwiera mecze w tabeli.
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function SlotDetails({ slot, mark, grouping, hint }: { slot: Slot; mark: ReturnType<TournamentMarks['get']>; grouping: 'year' | 'decade'; hint: string | null }) {
  const { group } = slot
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-[15px] font-bold tabular-nums text-[var(--kv-text)]">{group ? formatNumber(Math.round(plotted(group))) : 'Brak meczów'}</span>
        {group ? <span className="text-[var(--kv-text-muted)]">widzów średnio na meczu{group.smooth ? ', wygładzone' : ''}</span> : null}
      </div>
      {group?.smooth ? (
        <div className="text-[var(--kv-text-muted)]">
          {smoothYears(group.smooth.from, group.smooth.to)} razem · {formatNumber(group.smooth.matches)} {pluralPl(group.smooth.matches, 'mecz', 'mecze', 'meczów')} · w samym roku{' '}
          <span className="font-semibold tabular-nums text-[var(--kv-text)]">{formatNumber(group.average)}</span>
        </div>
      ) : null}
      <div className="text-[var(--kv-text-muted)]">
        {grouping === 'decade' ? `Dekada ${slot.label}` : `Rok ${slot.label}`}
        {group ? ` · ${formatNumber(group.matches)} ${pluralPl(group.matches, 'mecz', 'mecze', 'meczów')}` : ''}
      </div>
      {group?.top ? (
        <div className="mt-1 text-[12px] leading-snug text-[var(--kv-text-muted)]">
          Rekord: <span className="font-semibold tabular-nums text-[var(--kv-text)]">{formatNumber(group.top.attendance)}</span> — {group.top.label}
        </div>
      ) : null}
      <TournamentDetails mark={mark} />
      {hint ? <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div> : null}
    </>
  )
}
