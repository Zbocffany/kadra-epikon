'use client'

// Wykres Mecze → Mecze (forma „Wykres” w widokach Wg lat / Wg dekad; Wg lat tylko na komputerze) — ładowany dopiero po
// wybraniu formy. Decyzje użytkownika 2026-12-10 — pasek „Na wykresie” wybiera, co pokazać:
// - Bilans (na start): słupek = mecze w roku / dekadzie, odcinki Z / R / P od dołu (szary remis rozdziela zielony
//   i czerwony — czytelne też przy daltonizmie; przerwa 2 px między odcinkami, legenda) — widać naraz, ile grano i jak;
// - Pkt/mecz: linia z kropkami na skali 0–3 (zmiana w czasie — linia czyta się lepiej niż słupki), przerywana średnia
//   całej listy (punkty ÷ mecze, nie średnia lat). Lata bez meczów — przerwa w linii. Rok z jednym–dwoma meczami daje
//   skok do 0 albo 3 — bez ukrywania (zasada: małe próby obsługują filtry), liczba meczów w dymku;
// - Rozgrywki: słupek meczów podzielony na turnieje finałowe MŚ / ME, eliminacje, baraże (od 2026-12-14 osobno —
//   kategorie wspólne z tabelą i kołem Wg rozgrywek, `competitionKinds.ts`), Ligę Narodów, inne rozgrywki i towarzyskie
//   (od dołu: o stawkę, na górze towarzyskie — szare, bez stawki). Kolory sprawdzone walidatorem palety w obu motywach
//   (sąsiednie odcinki; `--kv-chart-comp-*` w globals.css).
// - Zwycięstwa / porażki (2026-12-15, prośba użytkownika; od 2026-12-18 sama różnica — decyzja użytkownika): słupek =
//   zwycięstwa minus porażki od osi zera na środku — przewaga zwycięstw zielona w górę, przewaga porażek czerwona w dół,
//   remisy pominięte (są w dymku). Równo — krótka kreska na osi (odróżnia „po równo” od „bez meczów”). Podpis różnicy
//   nad słupkiem („+3”) albo pod nim („-2”). Wcześniej: zwycięstwa w górę, porażki w dół, remisy szare na środku osi.
// Bilans i Rozgrywki mają tę samą skalę (mecze) — przełączanie nie zmienia wysokości słupków.
// Ta sama lista co tabela (filtry, szukaj); bez walkowerów (jak liczby w tabeli). Lata / dekady bez meczów — puste
// miejsce na osi. Najechanie (telefon: dotknięcie) — liczby; kliknięcie (telefon: drugie dotknięcie) — tabela w tym samym
// widoku z rozwiniętym wierszem tego roku / dekady (`onSelect`). Klawiatura: strzałki, Enter, Escape.
// Wg miesięcy / Wg dni tygodnia (2026-12-13, decyzje użytkownika): ta sama belka i te same tryby, oś stała — 12 miesięcy
// / 7 dni (od stycznia / od poniedziałku; brak meczów — puste miejsce), także na telefonie; Pkt/mecz jako słupki z przerywaną
// średnią — kolejność miesięcy nie jest zmianą w czasie, linia sugerowałaby trend.
// Wygładź (Pkt/mecz Wg lat, decyzja użytkownika 2026-12-22): grupa z `smooth` — linia i kropki pokazują punkty z lat
// rok ± 2 (sumy, nie średnia lat), dymek — wygładzone i z samego roku; średnia całej listy bez zmian.

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { formatNumber, pluralPl } from '@/lib/public/format'
import { MONTH_NAMES, WEEKDAY_NAMES } from '@/lib/public/matches/periods'
import { COMPETITION_KIND_ORDER, COMPETITION_KINDS, type CompetitionKind } from '@/components/matches/competitionKinds'
import { SMOOTH_TITLE_SUFFIX, smoothYears } from '@/lib/public/smoothing'
import { markBandOf, TournamentDetails, TournamentLegend, TournamentTick, type TournamentMarks } from '@/components/matches/TournamentMarks'

export type MatchesChartShow = 'balance' | 'updown' | 'ppm' | 'competitions'
// Oś: lata / dekady (ciągła oś czasu) albo miesiące / dni tygodnia (stały cykl).
export type MatchesChartGrouping = 'year' | 'decade' | 'month' | 'weekday'

export type MatchesChartGroup = {
  // Rok, pierwszy rok dekady, numer miesiąca (1–12) albo dnia tygodnia (1 = poniedziałek … 7).
  start: number
  // Mecze bez walkowerów.
  matches: number
  wins: number
  draws: number
  losses: number
  scored: number
  conceded: number
  // Punkty Polski na mecz; null — brak meczu z wynikiem.
  ppm: number | null
  kinds: Record<CompetitionKind, number>
  // Wygładź: Pkt/mecz z lat `from`–`to` (mecze z wynikiem — `matches`).
  smooth?: { ppm: number | null; from: number; to: number; matches: number }
}

// Liczba Pkt/mecz na wykresie: wygładzona, gdy jest.
const plottedPpm = (group: MatchesChartGroup | null | undefined) => (group ? (group.smooth ? group.smooth.ppm : group.ppm) : null)

type Segment = { key: string; label: string; value: number; color: string }
// short — podpis osi, gdy pełna nazwa się nie mieści (miesiące, dni tygodnia).
type Slot = { start: number; label: string; short: string; group: MatchesChartGroup | null }

const BALANCE_LEGEND = [
  { key: 'w', label: 'Z', color: 'var(--kv-chart-win)' },
  { key: 'd', label: 'R', color: 'var(--kv-chart-draw)' },
  { key: 'l', label: 'P', color: 'var(--kv-chart-loss)' },
] as const
const TITLES: Record<MatchesChartShow, string> = {
  balance: 'Bilans — mecze w roku',
  updown: 'Zwycięstwa minus porażki',
  ppm: 'Pkt/mecz — punkty Polski na mecz',
  competitions: 'Mecze według rozgrywek',
}
const BALANCE_TITLES: Record<MatchesChartGrouping, string> = {
  year: 'Bilans — mecze w roku',
  decade: 'Bilans — mecze w dekadzie',
  month: 'Bilans — mecze w miesiącu (wszystkie lata)',
  weekday: 'Bilans — mecze w dniu tygodnia (wszystkie lata)',
}
const UPDOWN_TITLES: Record<MatchesChartGrouping, string> = {
  year: 'Zwycięstwa minus porażki — w roku',
  decade: 'Zwycięstwa minus porażki — w dekadzie',
  month: 'Zwycięstwa minus porażki — w miesiącu (wszystkie lata)',
  weekday: 'Zwycięstwa minus porażki — w dniu tygodnia (wszystkie lata)',
}
// Zwycięstwa / porażki: legenda — przewaga zwycięstw (w górę) i porażek (w dół).
const UPDOWN_LEGEND = [
  { label: 'więcej zwycięstw', color: 'var(--kv-chart-win)' },
  { label: 'więcej porażek', color: 'var(--kv-chart-loss)' },
] as const

// Różnica zwycięstw i porażek: „+3”, „-2”, „0” (jak kolumna +/− w tabeli).
function formatDiff(value: number): string {
  return value > 0 ? `+${value}` : String(value)
}
// Słowa okresu: dymek („Kliknij, aby zobaczyć mecze z tego miesiąca”), telefon („Dotknij miesiąca”), opis dla czytnika.
const PERIOD_WORDS: Record<MatchesChartGrouping, { from: string; touch: string; axis: string; next: string }> = {
  year: { from: 'tego roku', touch: 'roku', axis: 'wg lat', next: 'kolejne lata' },
  decade: { from: 'tej dekady', touch: 'dekady', axis: 'wg dekad', next: 'kolejne dekady' },
  month: { from: 'tego miesiąca', touch: 'miesiąca', axis: 'wg miesięcy', next: 'kolejne miesiące' },
  weekday: { from: 'tego dnia tygodnia', touch: 'dnia tygodnia', axis: 'wg dni tygodnia', next: 'kolejne dni' },
}
// Pełna nazwa miesiąca / dnia na osi, gdy kolumna ma co najmniej tyle pikseli („Październik”, „Poniedziałek” ≈ 70 px).
const FULL_NAME_SLOT = 84

const PAD_LEFT = 40
const PAD_RIGHT = 10
// Pkt/mecz: miejsce z prawej na podpis średniej.
const PAD_RIGHT_AVERAGE = 64
// Miejsce nad najwyższym słupkiem na podpis liczby.
const TOP_BAND = 22
const AXIS_BAND = 24
const MAX_BAR = 36
// Przerwa między odcinkami słupka (kolor tła).
const SEGMENT_GAP = 2

function formatPpm(value: number): string {
  return value.toFixed(2).replace('.', ',')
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

// Słupek z zaokrąglonym końcem u góry, prosto przy osi.
function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

// Słupek z zaokrąglonym końcem u dołu (porażki pod osią).
function roundedBottom(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y}V${y + h - rr}Q${x},${y + h} ${x + rr},${y + h}H${x + w - rr}Q${x + w},${y + h} ${x + w},${y + h - rr}V${y}Z`
}

function segmentsOf(group: MatchesChartGroup, show: MatchesChartShow): Segment[] {
  if (show === 'competitions') {
    return COMPETITION_KIND_ORDER.map((kind) => ({ key: kind, label: COMPETITION_KINDS[kind].label, value: group.kinds[kind], color: COMPETITION_KINDS[kind].color }))
  }
  const values = { w: group.wins, d: group.draws, l: group.losses }
  return BALANCE_LEGEND.map((item) => ({ key: item.key, label: item.label, value: values[item.key], color: item.color }))
}

export default function MatchesChart({
  grouping,
  groups,
  show,
  onSelect,
  marks = null,
}: {
  grouping: MatchesChartGrouping
  groups: readonly MatchesChartGroup[]
  show: MatchesChartShow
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

  // Ciągła oś: od pierwszego do ostatniego roku / dekady z meczami, puste miejsca bez słupka. Miesiące / dni tygodnia —
  // zawsze cały cykl.
  const step = grouping === 'decade' ? 10 : 1
  const cycle = grouping === 'month' ? MONTH_NAMES : grouping === 'weekday' ? WEEKDAY_NAMES : null
  const byStart = new Map(groups.filter((group) => group.matches > 0).map((group) => [group.start, group]))
  const slots: Slot[] = []
  if (cycle && byStart.size > 0) {
    for (const [number, names] of Object.entries(cycle)) {
      slots.push({ start: Number(number), label: names.name, short: names.short, group: byStart.get(Number(number)) ?? null })
    }
  } else if (byStart.size > 0) {
    const starts = [...byStart.keys()]
    const first = Math.min(...starts)
    const last = Math.max(...starts)
    for (let start = first; start <= last; start += step) {
      const label = grouping === 'decade' ? `${start}–${start + 9}` : String(start)
      slots.push({ start, label, short: label, group: byStart.get(start) ?? null })
    }
  }

  const ppmMode = show === 'ppm'
  const updown = show === 'updown'
  // Pkt/mecz w cyklu (miesiące, dni) — słupki; w latach / dekadach — linia z kropkami.
  const ppmBars = ppmMode && cycle !== null
  const narrow = width < 640
  const plotH = narrow ? 210 : 270
  const plotW = Math.max(width - PAD_LEFT - (ppmMode ? PAD_RIGHT_AVERAGE : PAD_RIGHT), 40)
  const n = Math.max(slots.length, 1)
  const slotW = plotW / n
  const plotTop = TOP_BAND
  const plotBottom = plotTop + plotH
  const markBand = grouping === 'year' ? markBandOf(marks) : 0
  const height = plotBottom + AXIS_BAND + markBand
  const markOf = (slot: Slot) => (markBand ? marks?.get(slot.start) : undefined)

  const xCenter = (index: number) => PAD_LEFT + (index + 0.5) * slotW
  const gap = Math.min(2, slotW * 0.25)
  const barW = Math.min(MAX_BAR, Math.max(1, slotW - gap - (slotW > 24 ? slotW * 0.3 : 0)))
  // Podpis liczby nad słupkiem / kropką — tylko gdy się mieści.
  const valueLabels = slotW >= (ppmMode ? 40 : 22)

  // Skala: mecze (Bilans, Rozgrywki — ta sama) albo punkty 0–3. Zwycięstwa / porażki — od środka w obie strony (ta sama
  // skala w górę i w dół: największa różnica w którąkolwiek stronę), z miejscem na podpis pod najniższym słupkiem.
  const maxMatches = Math.max(1, ...[...byStart.values()].map((group) => group.matches))
  const maxSide = Math.max(1, ...[...byStart.values()].map((group) => Math.abs(group.wins - group.losses)))
  const sideRange = maxSide * (valueLabels ? 1.15 : 1)
  const tickStep = ppmMode ? 1 : updown ? niceStep(sideRange, narrow ? 2 : 3) : niceStep(maxMatches, narrow ? 4 : 5)
  const yMax = ppmMode ? 3 : updown ? Math.ceil(sideRange / tickStep) * tickStep : Math.ceil(maxMatches / tickStep) * tickStep
  const ticks: number[] = []
  for (let value = updown ? -yMax : 0; value <= yMax + 1e-9; value += tickStep) ticks.push(value)
  const plotMid = plotTop + plotH / 2
  const y = (value: number) => (updown ? plotMid - (value / yMax) * (plotH / 2) : plotBottom - (value / yMax) * plotH)

  // Podpisy osi X: tyle, ile się mieści (lata: co 1 / 2 / 5 / 10 / 20; dekady: pełny zakres albo sam rok początku).
  const decadeFull = grouping === 'decade' && slotW >= 64
  const labelWidth = grouping === 'decade' ? (decadeFull ? 60 : 34) : 34
  const labelEvery = [1, 2, 5, 10, 20, 50].find((every) => slotW * every >= labelWidth) ?? 50
  const xLabels = slots
    .map((slot, index) => ({ slot, index }))
    .filter(({ slot }) => cycle
      ? true
      : grouping === 'decade'
        ? ((slot.start - (slots[0]?.start ?? 0)) / 10) % labelEvery === 0
        : slot.start % labelEvery === 0 || labelEvery === 1)
  const axisLabel = (slot: Slot) => (cycle ? (slotW >= FULL_NAME_SLOT ? slot.label : slot.short) : grouping === 'decade' && !decadeFull ? String(slot.start) : slot.label)

  // Pkt/mecz: średnia całej listy (punkty ÷ mecze z wynikiem), linia z przerwami tam, gdzie nie ma meczów.
  let points = 0
  let decided = 0
  for (const group of byStart.values()) {
    points += 3 * group.wins + group.draws
    decided += group.wins + group.draws + group.losses
  }
  const average = decided ? points / decided : null
  const linePath = ppmMode && !ppmBars
    ? slots.reduce((path, slot, index) => {
        const value = plottedPpm(slot.group)
        if (value === null) return path
        const previous = index > 0 ? plottedPpm(slots[index - 1].group) : null
        return `${path}${previous === null ? 'M' : 'L'}${xCenter(index).toFixed(1)},${y(value).toFixed(1)}`
      }, '')
    : ''
  const dotR = slotW >= 12 ? 4 : 3

  // Legenda: Bilans — Z / R / P; Zwycięstwa / porażki — przewaga zwycięstw i porażek; Rozgrywki — rodzaje obecne na
  // liście; Pkt/mecz — jedna seria, bez legendy.
  const legend = show === 'balance'
    ? BALANCE_LEGEND.map((item) => ({ label: item.label, color: item.color }))
    : updown
      ? [...UPDOWN_LEGEND]
      : show === 'competitions'
        ? COMPETITION_KIND_ORDER.filter((kind) => [...byStart.values()].some((group) => group.kinds[kind] > 0)).map((kind) => COMPETITION_KINDS[kind])
        : null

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

  // Słupek z odcinków od dołu; przerwa 2 px między odcinkami, zaokrąglony tylko najwyższy.
  function stackedBar(slot: Slot, index: number) {
    const group = slot.group
    if (!group) return null
    const segments = segmentsOf(group, show).filter((segment) => segment.value > 0)
    const x = xCenter(index) - barW / 2
    let sum = 0
    const total = segments.reduce((acc, segment) => acc + segment.value, 0)
    return (
      <g key={slot.start}>
        {segments.map((segment, segmentIndex) => {
          const bottom = y(sum)
          sum += segment.value
          const last = segmentIndex === segments.length - 1
          const top = y(sum) + (last ? 0 : SEGMENT_GAP)
          const h = Math.max(1, bottom - top)
          return last && barW >= 8
            ? <path key={segment.key} d={roundedTop(x, top, barW, h, 4)} fill={segment.color} />
            : <rect key={segment.key} x={x} y={top} width={barW} height={h} fill={segment.color} />
        })}
        {valueLabels ? (
          <text x={xCenter(index)} y={y(total) - 6} textAnchor="middle" className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums">
            {formatNumber(group.matches)}
          </text>
        ) : null}
      </g>
    )
  }

  // Zwycięstwa / porażki: słupek od osi zera — przewaga zwycięstw w górę (zielony), przewaga porażek w dół (czerwony);
  // zaokrąglony koniec z dala od osi. Po równo — krótka kreska na osi. Podpis różnicy nad / pod słupkiem.
  function updownBar(slot: Slot, index: number) {
    const group = slot.group
    if (!group) return null
    const x = xCenter(index) - barW / 2
    const diff = group.wins - group.losses
    const zero = y(0)
    const end = y(diff)
    const rounded = barW >= 8
    const h = Math.max(1, Math.abs(end - zero))
    return (
      <g key={slot.start}>
        {diff > 0 ? (
          rounded
            ? <path d={roundedTop(x, end, barW, h, 4)} fill="var(--kv-chart-win)" />
            : <rect x={x} y={end} width={barW} height={h} fill="var(--kv-chart-win)" />
        ) : diff < 0 ? (
          rounded
            ? <path d={roundedBottom(x, zero, barW, h, 4)} fill="var(--kv-chart-loss)" />
            : <rect x={x} y={zero} width={barW} height={h} fill="var(--kv-chart-loss)" />
        ) : (
          <rect x={x} y={zero - 1.5} width={barW} height={3} rx={1} fill="var(--kv-text-muted)" />
        )}
        {valueLabels ? (
          <text
            x={xCenter(index)}
            y={diff < 0 ? end + 13 : (diff > 0 ? end : zero) - 5}
            textAnchor="middle"
            className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums"
          >
            {formatDiff(diff)}
          </text>
        ) : null}
      </g>
    )
  }

  // Pkt/mecz w cyklu: słupek od zera do wartości, podpis nad słupkiem; wskazany — jaśniejszy.
  function ppmBar(slot: Slot, index: number) {
    const value = slot.group?.ppm ?? null
    if (value === null) return null
    const x = xCenter(index) - barW / 2
    const top = y(value)
    const h = Math.max(1, plotBottom - top)
    const fill = active === index ? 'var(--kv-chart-mark-active)' : 'var(--kv-chart-mark)'
    return (
      <g key={slot.start}>
        {barW >= 8 ? <path d={roundedTop(x, top, barW, h, 4)} fill={fill} /> : <rect x={x} y={top} width={barW} height={h} fill={fill} />}
        {valueLabels ? (
          <text x={xCenter(index)} y={top - 6} textAnchor="middle" className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums">
            {formatPpm(value)}
          </text>
        ) : null}
      </g>
    )
  }

  const activeSlot = active !== null ? slots[active] ?? null : null
  // Komputer: dymek obok wskazanej kolumny (z prawej, a gdy brak miejsca — z lewej), żeby nie zasłaniał słupka.
  const tooltipWidth = 270
  const tooltipLeft = active !== null
    ? (xCenter(active) + slotW / 2 + 10 + tooltipWidth <= width ? xCenter(active) + slotW / 2 + 10 : Math.max(0, xCenter(active) - slotW / 2 - 10 - tooltipWidth))
    : 0
  // „z tej dekady” / „z tego roku” / „z tego miesiąca”.
  const words = PERIOD_WORDS[grouping]
  const first = slots[0]
  const last = slots[slots.length - 1]
  const smoothed = ppmMode && groups.some((group) => group.smooth)
  const title = show === 'balance' ? BALANCE_TITLES[grouping] : updown ? UPDOWN_TITLES[grouping] : `${TITLES[show]}${smoothed ? SMOOTH_TITLE_SUFFIX : ''}`

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-1 pt-2 sm:px-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
        <TournamentLegend marks={markBand ? marks : null} />
        {legend ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-[var(--kv-text-muted)]">
            {legend.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: item.color }} />
                {item.label}
              </span>
            ))}
          </span>
        ) : null}
      </div>
      <div ref={boxRef} className="relative" style={{ height }}>
        {slots.length > 0 ? (
          <svg
            width={width}
            height={height}
            className="block touch-manipulation select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
            role="group"
            tabIndex={0}
            aria-label={`${title} (${words.axis}), ${first.label} – ${last.label}. Strzałki — ${words.next}, Enter — mecze w tabeli.`}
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
                <text x={PAD_LEFT - 6} y={y(value) + 4} textAnchor="end" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">{formatNumber(Math.abs(value))}</text>
              </g>
            ))}

            {ppmMode ? (
              <>
                {/* Miesiące / dni tygodnia — słupki (pod linią średniej). */}
                {ppmBars ? slots.map((slot, index) => ppmBar(slot, index)) : null}
                {/* Średnia całej listy — przerywana linia z podpisem z prawej. */}
                {average !== null ? (
                  <g>
                    <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={y(average)} y2={y(average)} stroke="var(--kv-text-muted)" strokeWidth={1.25} strokeDasharray="5 4" />
                    <text x={PAD_LEFT + plotW + 6} y={y(average) - 2} className="fill-[var(--kv-text-muted)] text-[11px] font-semibold">średnio</text>
                    <text x={PAD_LEFT + plotW + 6} y={y(average) + 11} className="fill-[var(--kv-text-muted)] text-[11px] font-bold tabular-nums">{formatPpm(average)}</text>
                  </g>
                ) : null}
                {ppmBars ? null : <path d={linePath} fill="none" stroke="var(--kv-chart-mark)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
                {ppmBars ? null : slots.map((slot, index) => {
                  const value = plottedPpm(slot.group)
                  if (value === null) return null
                  const isActive = active === index
                  return (
                    <g key={slot.start}>
                      <circle
                        cx={xCenter(index)}
                        cy={y(value)}
                        r={isActive ? dotR + 1.5 : dotR}
                        fill={isActive ? 'var(--kv-chart-mark-active)' : 'var(--kv-chart-mark)'}
                        stroke="var(--kv-row-bg)"
                        strokeWidth={2}
                      />
                      {valueLabels ? (
                        <text x={xCenter(index)} y={y(value) - 9} textAnchor="middle" className="fill-[var(--kv-text-muted)] text-[11px] font-semibold tabular-nums">
                          {formatPpm(value)}
                        </text>
                      ) : null}
                    </g>
                  )
                })}
              </>
            ) : updown ? (
              slots.map((slot, index) => updownBar(slot, index))
            ) : (
              slots.map((slot, index) => stackedBar(slot, index))
            )}

            {/* Oś czasu (Zwycięstwa / porażki — wyraźna oś zera na środku; podpisy okresów zostają na dole). */}
            {updown ? (
              <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(plotMid) + 0.5} y2={Math.round(plotMid) + 0.5} stroke="var(--kv-text-subtle)" strokeOpacity={0.6} />
            ) : (
              <line x1={PAD_LEFT} x2={PAD_LEFT + plotW} y1={Math.round(plotBottom) + 0.5} y2={Math.round(plotBottom) + 0.5} stroke="var(--kv-chart-grid)" />
            )}
            {markBand ? slots.map((slot, index) => (markOf(slot) ? <TournamentTick key={`t${slot.start}`} x={xCenter(index)} axisY={plotBottom} /> : null)) : null}
            {xLabels.map(({ slot, index }) => (
              <text key={`x${slot.start}`} x={xCenter(index)} y={plotBottom + 16 + markBand} textAnchor="middle" className="fill-[var(--kv-text-subtle)] text-[11px] tabular-nums">
                {axisLabel(slot)}
              </text>
            ))}
          </svg>
        ) : (
          <div className="flex h-full items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak meczów w zakresie filtrów</div>
        )}

        {/* Dymek (komputer) — obok wskazanej kolumny. */}
        {activeSlot && !narrow ? (
          <div className="kv-panel pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-[13px] shadow-lg" style={{ left: tooltipLeft, width: tooltipWidth }} role="status">
            <SlotDetails
              slot={activeSlot}
              mark={markOf(activeSlot)}
              grouping={grouping}
              show={show}
              hint={activeSlot.group ? `${touch ? 'Dotknij ponownie' : 'Kliknij'}, aby zobaczyć mecze z ${words.from}` : null}
            />
          </div>
        ) : null}
      </div>
      {/* Pole pod wykresem (telefon): stała wysokość — nic nie skacze. */}
      {narrow ? (
        <div className="min-h-[7.5rem] border-t border-[var(--kv-chart-grid)] px-1 pb-1 pt-2 text-[13px]" role="status">
          {activeSlot ? (
            <SlotDetails slot={activeSlot} mark={markOf(activeSlot)} grouping={grouping} show={show} hint={activeSlot.group ? `Dotknij ponownie, aby zobaczyć mecze z ${words.from}` : null} />
          ) : (
            <div className="pt-1 text-[var(--kv-text-subtle)]">
              Dotknij {words.touch} na wykresie — tu pojawią się liczby; drugie dotknięcie otwiera mecze w tabeli.
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function Swatch({ color }: { color: string }) {
  return <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
}

function SlotDetails({ slot, mark, grouping, show, hint }: { slot: Slot; mark: ReturnType<TournamentMarks['get']>; grouping: MatchesChartGrouping; show: MatchesChartShow; hint: string | null }) {
  const { group } = slot
  const period = grouping === 'decade' ? `Dekada ${slot.label}` : grouping === 'year' ? `Rok ${slot.label}` : slot.label
  if (!group) {
    return (
      <>
        <div className="text-[15px] font-bold text-[var(--kv-text)]">Brak meczów</div>
        <div className="text-[var(--kv-text-muted)]">{period}</div>
        <TournamentDetails mark={mark} />
      </>
    )
  }
  const matchesText = `${formatNumber(group.matches)} ${pluralPl(group.matches, 'mecz', 'mecze', 'meczów')}`
  const balance = `${group.wins}-${group.draws}-${group.losses}`
  const smooth = show === 'ppm' ? group.smooth : undefined
  if (smooth) {
    return (
      <>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-[15px] font-bold tabular-nums text-[var(--kv-text)]">{smooth.ppm === null ? '–' : formatPpm(smooth.ppm)}</span>
          <span className="text-[var(--kv-text-muted)]">pkt/mecz · {period}, wygładzone</span>
        </div>
        <div className="mt-0.5 text-[var(--kv-text-muted)]">
          {smoothYears(smooth.from, smooth.to)} razem · {formatNumber(smooth.matches)} {pluralPl(smooth.matches, 'mecz', 'mecze', 'meczów')}
        </div>
        <div className="text-[var(--kv-text-muted)]">
          w samym roku <span className="font-semibold tabular-nums text-[var(--kv-text)]">{group.ppm === null ? '–' : formatPpm(group.ppm)}</span> · {matchesText} · bilans{' '}
          <span className="font-semibold tabular-nums text-[var(--kv-text)]">{balance}</span>
        </div>
        <TournamentDetails mark={mark} />
        {hint ? <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div> : null}
      </>
    )
  }
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-[15px] font-bold tabular-nums text-[var(--kv-text)]">
          {show === 'ppm' ? (group.ppm === null ? '–' : formatPpm(group.ppm)) : show === 'updown' ? formatDiff(group.wins - group.losses) : matchesText}
        </span>
        <span className="text-[var(--kv-text-muted)]">
          {show === 'ppm' ? `pkt/mecz · ${period} · ${matchesText}` : show === 'updown' ? `zwycięstwa minus porażki · ${period} · ${matchesText}` : period}
        </span>
      </div>
      {show === 'balance' || show === 'updown' ? (
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[var(--kv-text-muted)]">
          {BALANCE_LEGEND.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-1.5">
              <Swatch color={item.color} />
              {item.label} <span className="font-semibold tabular-nums text-[var(--kv-text)]">{item.key === 'w' ? group.wins : item.key === 'd' ? group.draws : group.losses}</span>
            </span>
          ))}
          <span>
            bramki <span className="font-semibold tabular-nums text-[var(--kv-text)]">{group.scored}:{group.conceded}</span>
          </span>
        </div>
      ) : show === 'competitions' ? (
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[var(--kv-text-muted)]">
          {COMPETITION_KIND_ORDER.filter((kind) => group.kinds[kind] > 0).map((kind) => (
            <span key={kind} className="inline-flex items-center gap-1.5">
              <Swatch color={COMPETITION_KINDS[kind].color} />
              {COMPETITION_KINDS[kind].label} <span className="font-semibold tabular-nums text-[var(--kv-text)]">{group.kinds[kind]}</span>
            </span>
          ))}
        </div>
      ) : (
        <div className="mt-0.5 text-[var(--kv-text-muted)]">
          bilans <span className="font-semibold tabular-nums text-[var(--kv-text)]">{balance}</span> (Z-R-P) · bramki{' '}
          <span className="font-semibold tabular-nums text-[var(--kv-text)]">{group.scored}:{group.conceded}</span>
        </div>
      )}
      {show !== 'ppm' && group.ppm !== null ? (
        <div className="text-[12px] text-[var(--kv-text-muted)]">
          {show === 'competitions' ? `bilans ${balance} · ` : ''}Pkt/mecz {formatPpm(group.ppm)}
        </div>
      ) : null}
      <TournamentDetails mark={mark} />
        {hint ? <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">{hint}</div> : null}
    </>
  )
}
