'use client'

// Wykres Debiutów (forma „Wykres” w widokach Wg lat / Wg dekad) — ładowany dopiero po wybraniu formy.
//
// Dwie miary o różnych skalach — nigdy dwie osie Y na jednym wykresie. Do 2026-12-14 dwa panele jeden pod drugim; po
// uwagach testerów (druga belka przy każdym wykresie) jedna miara naraz, wybór w belce „Na wykresie” (`show`):
// „Debiutanci” — słupki (liczba), „Średni wiek” — linia (lata). Dymek zawsze z obiema liczbami.
// Ta sama lista co tabela (filtry i wyszukiwarka). Lata / dekady bez debiutów — puste miejsce na osi.
// Najechanie (telefon: dotknięcie) — dymek z liczbami; kliknięcie słupka (telefon: drugie dotknięcie) — tabela w tym
// samym widoku z rozwiniętą belką tego roku / dekady (`onSelect`). Klawiatura: strzałki i Enter.
// Wygładź (Średni wiek Wg lat, decyzja użytkownika 2026-12-22): grupa z `smooth` — linia pokazuje średni wiek
// debiutantów z lat rok ± 2 (suma wieku ÷ debiutanci z pięciu lat), dymek — wygładzony i z samego roku.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { SMOOTH_TITLE_SUFFIX, smoothYears } from '@/lib/public/smoothing'
import { markBandOf, TournamentDetails, TournamentTick, type TournamentMarks } from '@/components/matches/TournamentMarks'

export type DebutChartGroup = {
  start: number
  count: number
  avgAgeDays: number | null
  // Nazwiska debiutantów w kolejności debiutów (do dymka).
  names: string[]
  // Wygładź: średni wiek z lat `from`–`to` (`count` — debiutanci ze znaną datą urodzenia).
  smooth?: { avgAgeDays: number; from: number; to: number; count: number }
}

// age — liczba na wykresie (wygładzona, gdy jest), ownAge — z samego roku / dekady.
type Slot = { start: number; label: string; count: number; age: number | null; ownAge: number | null; names: string[]; smooth?: DebutChartGroup['smooth'] }

const DAYS_PER_YEAR = 365.2425
const PAD_LEFT = 34
const PAD_RIGHT = 10
const TITLE_BAND = 24
const AXIS_BAND = 24
const MAX_BAR = 24

function decadeLabel(start: number): string {
  return `${start}–${start + 9}`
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

// Rzeczownik męskoosobowy po liczbie: „1 debiutant”, inaczej „debiutantów” („3 debiutantów”, nie „3 debiutanci”).
function debutantsWord(count: number): string {
  return count === 1 ? 'debiutant' : 'debiutantów'
}

function formatAge(age: number): string {
  return `${age.toFixed(1).replace('.', ',')} l.`
}

export type DebutChartShow = 'count' | 'age'

export default function DebutsChart({
  grouping,
  groups,
  show,
  onSelect,
  marks = null,
}: {
  grouping: 'year' | 'decade'
  groups: readonly DebutChartGroup[]
  show: DebutChartShow
  onSelect: (start: number) => void
  // Wg lat: lata turniejów Polski (MŚ, ME, IO) — znacznik pod osią, linijka w dymku.
  marks?: TournamentMarks | null
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1024 : Math.min(window.innerWidth, 1200)))
  const [active, setActive] = useState<number | null>(null)
  // Dotyk (telefon): pierwsze dotknięcie = dymek, drugie = lista. Mysz: najechanie = dymek, kliknięcie = lista.
  const [touch, setTouch] = useState(false)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setWidth(box.clientWidth))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  // Ciągła oś: od pierwszego do ostatniego roku / dekady z debiutami, puste miejsca bez słupka.
  const step = grouping === 'decade' ? 10 : 1
  const byStart = new Map(groups.map((group) => [group.start, group]))
  const slots: Slot[] = []
  if (groups.length > 0) {
    const first = Math.min(...groups.map((group) => group.start))
    const last = Math.max(...groups.map((group) => group.start))
    for (let start = first; start <= last; start += step) {
      const group = byStart.get(start)
      slots.push({
        start,
        label: grouping === 'decade' ? decadeLabel(start) : String(start),
        count: group?.count ?? 0,
        age: group?.smooth && group.avgAgeDays != null ? group.smooth.avgAgeDays / DAYS_PER_YEAR : group?.avgAgeDays != null ? group.avgAgeDays / DAYS_PER_YEAR : null,
        ownAge: group?.avgAgeDays != null ? group.avgAgeDays / DAYS_PER_YEAR : null,
        names: group?.names ?? [],
        smooth: group?.smooth,
      })
    }
  }

  const narrow = width < 640
  // Jeden panel — miara z belki „Na wykresie”.
  const panelH = narrow ? 220 : 280
  const plotW = Math.max(width - PAD_LEFT - PAD_RIGHT, 40)
  const n = Math.max(slots.length, 1)
  const slotW = plotW / n
  const countTop = TITLE_BAND
  const countBottom = countTop + panelH
  const ageTop = TITLE_BAND
  const ageBottom = ageTop + panelH
  const panelTop = TITLE_BAND
  const panelBottom = panelTop + panelH
  const markBand = grouping === 'year' ? markBandOf(marks) : 0
  const height = panelBottom + AXIS_BAND + markBand
  const markOf = (slot: Slot) => (markBand ? marks?.get(slot.start) : undefined)

  // Skala liczby debiutantów (od zera).
  const maxCount = Math.max(1, ...slots.map((slot) => slot.count))
  const countStep = niceStep(maxCount, 4)
  const countMax = Math.ceil(maxCount / countStep) * countStep
  const countTicks: number[] = []
  for (let value = 0; value <= countMax + 1e-9; value += countStep) countTicks.push(value)
  const yCount = (value: number) => countBottom - (value / countMax) * panelH

  // Skala wieku (bez zera — linia; co najmniej 4 lata zakresu) — ze średnich samych lat, także przy ☑ Wygładź:
  // liczba wygładzona to średnia ważona lat z okna, więc nie wychodzi poza ich zakres — pole zmienia słupki, nie oś (uwaga
  // użytkownika 2026-12-22).
  const ages = slots.map((slot) => slot.ownAge).filter((age): age is number => age !== null)
  let ageLo = ages.length ? Math.floor(Math.min(...ages)) : 20
  let ageHi = ages.length ? Math.ceil(Math.max(...ages)) : 30
  if (ageHi - ageLo < 4) {
    const mid = (ageHi + ageLo) / 2
    ageLo = Math.floor(mid - 2)
    ageHi = ageLo + 4
  }
  const ageStep = niceStep(ageHi - ageLo, 3)
  ageLo = Math.floor(ageLo / ageStep) * ageStep
  ageHi = Math.ceil(ageHi / ageStep) * ageStep
  const ageTicks: number[] = []
  for (let value = ageLo; value <= ageHi + 1e-9; value += ageStep) ageTicks.push(value)
  const yAge = (value: number) => ageBottom - ((value - ageLo) / (ageHi - ageLo)) * panelH

  const xCenter = (index: number) => PAD_LEFT + (index + 0.5) * slotW
  const gap = Math.min(2, slotW * 0.25)
  const barW = Math.min(MAX_BAR, Math.max(1, slotW - gap))
  const radius = barW >= 8 ? 4 : 0

  // Linia wieku: przerwy tam, gdzie brak debiutów; pojedyncze punkty jako kropki.
  let agePath = ''
  const lonely: number[] = []
  slots.forEach((slot, index) => {
    if (slot.age === null) return
    const prev = index > 0 ? slots[index - 1].age : null
    const next = index < slots.length - 1 ? slots[index + 1].age : null
    agePath += `${prev === null ? 'M' : 'L'}${xCenter(index).toFixed(1)},${yAge(slot.age).toFixed(1)}`
    if (prev === null && next === null) lonely.push(index)
  })
  const markers = slots.length <= 16

  // Podpisy osi X: tyle, ile się mieści (lata: co 1 / 2 / 5 / 10 / 20; dekady: pełny zakres albo sam rok początku).
  const decadeFull = grouping === 'decade' && slotW >= 64
  const labelWidth = grouping === 'decade' ? (decadeFull ? 60 : 34) : 34
  const labelEvery = [1, 2, 5, 10, 20, 50].find((every) => (slotW * every) >= labelWidth) ?? 50
  const xLabels = slots
    .map((slot, index) => ({ slot, index }))
    .filter(({ slot }) => grouping === 'decade'
      ? ((slot.start - (slots[0]?.start ?? 0)) / 10) % labelEvery === 0
      : slot.start % labelEvery === 0 || (labelEvery === 1))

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
    const slot = slots[index]
    // Mysz: dymek już widać (najechanie) — kliknięcie otwiera listę. Dotyk: pierwsze dotknięcie = dymek, drugie = lista.
    if (touch && active !== index) {
      setActive(index)
      return
    }
    if (slot.count > 0) onSelect(slot.start)
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (slots.length === 0) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      setActive((current) => Math.min(slots.length - 1, Math.max(0, (current ?? (delta > 0 ? -1 : slots.length)) + delta)))
    } else if (event.key === 'Enter' && active !== null && slots[active].count > 0) {
      onSelect(slots[active].start)
    } else if (event.key === 'Escape') {
      setActive(null)
    }
  }

  const activeSlot = active !== null ? slots[active] : null
  // Komputer: dymek obok kreski celownika (z prawej, a gdy brak miejsca — z lewej), żeby nie zasłaniał wskazanego słupka.
  // Telefon: liczby w stałym polu pod wykresem (bez zasłaniania; przed dotknięciem — podpowiedź).
  const tooltipWidth = 230
  const tooltipLeft = active !== null
    ? (xCenter(active) + 14 + tooltipWidth <= width ? xCenter(active) + 14 : Math.max(0, xCenter(active) - 14 - tooltipWidth))
    : 0
  const periodWord = grouping === 'decade' ? 'dekady' : 'roku'
  const first = slots[0]
  const last = slots[slots.length - 1]

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-1 pt-2 sm:px-3">
      <div ref={boxRef} className="relative" style={{ height }}>
        {slots.length > 0 ? (
          <svg
            width={width}
            height={height}
            className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
            role="group"
            tabIndex={0}
            aria-label={`Wykres debiutów ${grouping === 'decade' ? 'wg dekad' : 'wg lat'}, ${first.label} – ${last.label}: ${show === 'count' ? 'liczba debiutantów' : 'średni wiek debiutanta'}. Strzałki — kolejne ${grouping === 'decade' ? 'dekady' : 'lata'}, Enter — lista debiutantów.`}
            onPointerDown={(event) => setTouch(event.pointerType !== 'mouse')}
            onPointerMove={onPointerMove}
            onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
          >
            {/* Tytuł panelu (jedna seria — bez legendy). */}
            <text x={PAD_LEFT} y={panelTop - 9} className="fill-[var(--kv-text-subtle)] text-[11px] font-bold uppercase tracking-wider">
              {show === 'count' ? 'Debiutanci' : `Średni wiek debiutanta (lata)${slots.some((slot) => slot.smooth) ? SMOOTH_TITLE_SUFFIX : ''}`}
            </text>
            {/* Legenda znaczników turniejów (jak TournamentLegend w nagłówkach innych wykresów). */}
            {markBand ? (
              <g>
                <path d={`M${PAD_LEFT + plotW - 128},${panelTop - 18}l4,7h-8z`} fill="var(--kv-text-muted)" />
                <text x={PAD_LEFT + plotW - 120} y={panelTop - 11} className="fill-[var(--kv-text-muted)] text-[12px]">turniej (MŚ, ME, IO)</text>
              </g>
            ) : null}

            {/* Siatka i podziałki (włoskowate, jednolite). */}
            {show === 'count' && countTicks.map((value) => (
              <g key={`c${value}`}>
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(yCount(value)) + 0.5} y2={Math.round(yCount(value)) + 0.5} stroke="var(--kv-chart-grid)" />
                <text x={PAD_LEFT - 6} y={yCount(value) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{value}</text>
              </g>
            ))}
            {show === 'age' && ageTicks.map((value) => (
              <g key={`a${value}`}>
                <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(yAge(value)) + 0.5} y2={Math.round(yAge(value)) + 0.5} stroke="var(--kv-chart-grid)" />
                <text x={PAD_LEFT - 6} y={yAge(value) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{value}</text>
              </g>
            ))}

            {/* Kreska celownika przez panel. */}
            {active !== null ? (
              <line x1={xCenter(active)} x2={xCenter(active)} y1={panelTop} y2={panelBottom} stroke="var(--kv-text-subtle)" strokeOpacity={0.55} />
            ) : null}

            {/* Słupki: zaokrąglony koniec, prosto przy osi. */}
            {show === 'count' && slots.map((slot, index) => {
              if (slot.count === 0) return null
              const x = xCenter(index) - barW / 2
              const y = yCount(slot.count)
              const h = countBottom - y
              const r = Math.min(radius, h)
              const fill = index === active ? 'var(--kv-chart-mark-active)' : 'var(--kv-chart-mark)'
              return r > 0 ? (
                <path
                  key={slot.start}
                  d={`M${x},${countBottom}V${y + r}Q${x},${y} ${x + r},${y}H${x + barW - r}Q${x + barW},${y} ${x + barW},${y + r}V${countBottom}Z`}
                  fill={fill}
                />
              ) : (
                <rect key={slot.start} x={x} y={y} width={barW} height={h} fill={fill} />
              )
            })}

            {/* Linia średniego wieku. */}
            {show === 'age' ? (
              <path d={agePath} fill="none" stroke="var(--kv-chart-mark)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            ) : null}
            {show === 'age' && slots.map((slot, index) => {
              if (slot.age === null) return null
              const isActive = index === active
              if (!markers && !isActive && !lonely.includes(index)) return null
              return (
                <circle
                  key={`m${slot.start}`}
                  cx={xCenter(index)}
                  cy={yAge(slot.age)}
                  r={markers || isActive ? 4 : 2.5}
                  fill={isActive ? 'var(--kv-chart-mark-active)' : 'var(--kv-chart-mark)'}
                  stroke="var(--kv-row-bg)"
                  strokeWidth={2}
                />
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

        {/* Dymek (komputer): najpierw liczby, potem okres; nazwiska (do 5); co da kliknięcie. */}
        {activeSlot && !narrow ? (
          <div
            className="kv-panel pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg"
            style={{ left: tooltipLeft, width: tooltipWidth }}
            role="status"
          >
            <SlotDetails slot={activeSlot} mark={markOf(activeSlot)} grouping={grouping} hint={activeSlot.count > 0 ? `${touch ? 'Dotknij ponownie' : 'Kliknij'}, aby zobaczyć debiutantów z tego ${periodWord}` : null} />
          </div>
        ) : null}
      </div>
      {/* Pole pod wykresem (telefon): stała wysokość — nic nie skacze. */}
      {narrow ? (
        <div className="min-h-[7.25rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activeSlot ? (
            <SlotDetails slot={activeSlot} mark={markOf(activeSlot)} grouping={grouping} hint={activeSlot.count > 0 ? `Dotknij ponownie, aby zobaczyć debiutantów z tego ${periodWord}` : null} />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">
              Dotknij {grouping === 'decade' ? 'dekady' : 'roku'} na wykresie — tu pojawią się liczby; drugie dotknięcie otwiera listę debiutantów.
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function SlotDetails({ slot, mark, grouping, hint }: { slot: Slot; mark: ReturnType<TournamentMarks['get']>; grouping: 'year' | 'decade'; hint: string | null }) {
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[15px] font-bold text-[var(--kv-text)]">
          {slot.count > 0 ? `${slot.count} ${debutantsWord(slot.count)}` : 'Brak debiutów'}
        </span>
        {slot.age !== null ? <span className="font-semibold text-[var(--kv-text)]">średni wiek {formatAge(slot.age)}{slot.smooth ? ' (wygładzony)' : ''}</span> : null}
      </div>
      <div className="text-[var(--kv-text-muted)]">{grouping === 'decade' ? `Dekada ${slot.label}` : `Rok ${slot.label}`}</div>
      {slot.smooth ? (
        <div className="text-[12px] text-[var(--kv-text-muted)]">
          wygładzony: {smoothYears(slot.smooth.from, slot.smooth.to)} razem, {slot.smooth.count} {debutantsWord(slot.smooth.count)}
          {slot.ownAge !== null ? <> · w samym roku <span className="font-semibold text-[var(--kv-text)]">{formatAge(slot.ownAge)}</span></> : null}
        </div>
      ) : null}
      {slot.names.length > 0 ? (
        <div className="mt-1 text-[12px] leading-snug text-[var(--kv-text-muted)]">
          {slot.names.slice(0, 5).join(', ')}
          {slot.names.length > 5 ? ` i ${slot.names.length - 5} innych` : ''}
        </div>
      ) : null}
      <TournamentDetails mark={mark} />
      {hint ? <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div> : null}
    </>
  )
}
