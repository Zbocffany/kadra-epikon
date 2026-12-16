'use client'

// Wykres Mecze → Wg rozgrywek i Mecze → Dom / wyjazd (forma „Wykres”, komputer i telefon) — ładowany dopiero po
// wybraniu formy. Wycinek / wiersz = wiersz tabeli w stałej kolejności (kolejność, nazwy i kolory podaje karta).
// Wg rozgrywek (decyzje użytkownika 2026-12-14): zawsze podział „MŚ i ME razem” (turnieje finałowe, eliminacje, baraże,
// Liga Narodów, inne, towarzyskie — te same kategorie i kolory co słupki „Rozgrywki” na wykresie lat; „MŚ i ME osobno”
// i fazy — w tabeli, bez trzeciej belki). Dom / wyjazd (2026-12-16, uwaga testerów: brak porównania wyników w domu,
// na wyjeździe i na terenie neutralnym) — Dom, Wyjazd, Neutralny, kolory `--kv-chart-venue-*`. Pasek „Na wykresie”:
// - Mecze (na start): koło (pierścień) — wycinek = mecze, cienki pierścień na zewnątrz dzieli każdy wycinek na Z / R / P;
//   obok (telefon: pod spodem) zestawienie kolor · nazwa · mecze · % · Pkt/mecz. Przełączniki Zwycięstwa / Gole —
//   usunięte (uwaga użytkownika: niepotrzebne);
// - Pkt/mecz (pomysł użytkownika): poziome słupki na wspólnej skali 0–3 w kolorach rozgrywek, przerywana linia —
//   średnia wszystkich meczów listy (punkty ÷ mecze); koło średniej nie pokaże;
// - Bilans: słupki tej samej długości podzielone na zwycięstwa / remisy / porażki w procentach — „jak często wygrywamy”.
// Słupki jako lista z miarą (nazwa, słupek, liczba; w telefonie słupek pod nazwą). Małe próby bez ukrywania (baraże:
// 5 meczów) — liczba meczów pod nazwą. Wskazanie (najechanie, dotknięcie, klawiatura) — reszta przygaszona, pod spodem
// bilans i bramki; kliknięcie (telefon: drugie dotknięcie) — tabela „MŚ i ME razem” z rozwiniętym wierszem (`onSelect`).
// Ta sama lista co tabela (filtry, szukaj); bez walkowerów.

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { formatNumber, pluralPl } from '@/lib/public/format'

export type CompetitionChartShow = 'matches' | 'ppm' | 'balance'
// Czego dotyczą wiersze: rodzaje rozgrywek albo miejsca meczów (tytuły, nagłówek zestawienia, dymki).
export type CompetitionChartTopic = 'competition' | 'venue'

export type CompetitionChartSlice = {
  // Id wiersza tabeli (kliknięcie otwiera ten wiersz).
  key: string
  // Nazwa wiersza (legenda, zestawienie, środek koła); full — dymek nazwy; color — wycinek, kwadracik i słupek.
  label: string
  full: string
  color: string
  // Mecze bez walkowerów.
  matches: number
  wins: number
  draws: number
  losses: number
  scored: number
  conceded: number
  // Punkty Polski na mecz; null — brak meczu z wynikiem.
  ppm: number | null
}

const TOPICS: Record<CompetitionChartTopic, { of: string; head: string; each: string; groups: string }> = {
  competition: { of: 'według rozgrywek', head: 'Rozgrywki', each: 'w każdym rodzaju rozgrywek', groups: 'rodzajów rozgrywek' },
  venue: { of: 'według miejsca', head: 'Miejsce', each: 'w domu, na wyjeździe i na terenie neutralnym', groups: 'miejsc' },
}
const TITLES: Record<CompetitionChartShow, (of: string) => string> = {
  matches: (of) => `Mecze ${of}`,
  ppm: (of) => `Pkt/mecz ${of}`,
  balance: (of) => `Bilans ${of} (% meczów)`,
}
const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const RESULT_LEGEND = [
  { key: 'wins', label: 'Z', color: 'var(--kv-chart-win)' },
  { key: 'draws', label: 'R', color: 'var(--kv-chart-draw)' },
  { key: 'losses', label: 'P', color: 'var(--kv-chart-loss)' },
] as const

// Koło: średnica na komputerze / telefonie; pierścień Z / R / P i przerwa między nim a wycinkami.
const SIZE_WIDE = 264
const SIZE_NARROW = 232
const RING = 7
const RING_GAP = 3
const HOLE = 0.6
// Układ szeroki (zestawienie obok koła; słupek w jednym wierszu z nazwą i liczbą), gdy miejsca jest co najmniej tyle.
// Węższy: zestawienie pod kołem z węższymi kolumnami (nazwa może zawinąć się do dwóch linijek — „Turnieje finałowe”
// w telefonie 360 px), słupek pod nazwą.
const WIDE = 600
const LIST_COLUMNS_WIDE = 'grid-cols-[minmax(0,1fr)_4.5rem_3.25rem_4.25rem]'
const LIST_COLUMNS_NARROW = 'grid-cols-[minmax(0,1fr)_3rem_2.75rem_3.75rem]'
const METER_COLUMNS = 'grid-cols-[11.5rem_minmax(0,1fr)_7.5rem]'
// Skala Pkt/mecz i podziałki.
const PPM_MAX = 3
const PPM_TICKS = [0, 1, 2, 3]

function formatDecimal(value: number): string {
  return value.toFixed(2).replace('.', ',')
}

// Udział w procentach bez miejsc po przecinku (jak w tabelach); poniżej pół procenta — „<1%”.
function formatShare(part: number, total: number): string {
  if (total <= 0) return '–'
  const share = (part / total) * 100
  if (part > 0 && share < 0.5) return '<1%'
  return `${Math.round(share)}%`
}

// Punkt na okręgu: kąt od godziny 12, zgodnie z ruchem wskazówek.
function point(c: number, r: number, angle: number): string {
  return `${(c + r * Math.sin(angle)).toFixed(2)},${(c - r * Math.cos(angle)).toFixed(2)}`
}

// Wycinek pierścienia między promieniami r0 < r1 i kątami a0 < a1. Pełne koło — dwie połówki (łuk 360° się nie rysuje).
function annularSector(c: number, r0: number, r1: number, a0: number, a1: number): string {
  if (a1 - a0 >= 2 * Math.PI - 1e-6) {
    const mid = a0 + Math.PI
    return `${annularSector(c, r0, r1, a0, mid)}${annularSector(c, r0, r1, mid, a0 + 2 * Math.PI)}`
  }
  const large = a1 - a0 > Math.PI ? 1 : 0
  return `M${point(c, r1, a0)}A${r1},${r1} 0 ${large} 1 ${point(c, r1, a1)}L${point(c, r0, a1)}A${r0},${r0} 0 ${large} 0 ${point(c, r0, a0)}Z`
}

// Kąty wycinków (od godziny 12, zgodnie z ruchem wskazówek).
function layoutArcs(rows: readonly CompetitionChartSlice[], total: number) {
  const arcs: { slice: CompetitionChartSlice; a0: number; a1: number }[] = []
  let angle = 0
  for (const slice of rows) {
    if (slice.matches <= 0 || total <= 0) continue
    const a0 = angle
    angle += (slice.matches / total) * 2 * Math.PI
    arcs.push({ slice, a0, a1: angle })
  }
  return arcs
}

// Pierścień wycinka: zwycięstwa, remisy, porażki po kolei (proporcjonalnie do meczów z wynikiem).
function ringArcs(slice: CompetitionChartSlice, a0: number, a1: number) {
  const decided = slice.wins + slice.draws + slice.losses
  const parts: { key: string; color: string; from: number; to: number }[] = []
  if (decided <= 0) return parts
  let angle = a0
  for (const item of RESULT_LEGEND) {
    const part = slice[item.key]
    if (part <= 0) continue
    const from = angle
    angle += ((a1 - a0) * part) / decided
    parts.push({ key: item.key, color: item.color, from, to: angle })
  }
  return parts
}

// Bilans w procentach meczów z wynikiem (zaokrąglone osobno — suma może dać 99 albo 101).
function resultShares(slice: CompetitionChartSlice): { key: string; label: string; color: string; value: number; share: number }[] {
  const decided = slice.wins + slice.draws + slice.losses
  return RESULT_LEGEND.map((item) => ({ key: item.key, label: item.label, color: item.color, value: slice[item.key], share: decided ? slice[item.key] / decided : 0 }))
}

export default function CompetitionChart({
  slices,
  show,
  topic,
  onSelect,
}: {
  // W stałej kolejności wierszy tabeli.
  slices: readonly CompetitionChartSlice[]
  show: CompetitionChartShow
  topic: CompetitionChartTopic
  onSelect: (key: string) => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1024 : Math.min(window.innerWidth, 1200)))
  const [active, setActive] = useState<string | null>(null)
  // Dotyk (telefon): pierwsze dotknięcie = liczby, drugie = tabela. Mysz: najechanie = liczby, kliknięcie = tabela.
  const [touch, setTouch] = useState(false)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setWidth(box.clientWidth))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  // Stała kolejność (od turniejów / od domu) — niezależnie od sortowania tabeli; tylko wiersze z meczami.
  const rows = slices.filter((slice) => slice.matches > 0)
  const total = rows.reduce((sum, slice) => sum + slice.matches, 0)
  const wide = width >= WIDE
  const activeRow = active ? rows.find((slice) => slice.key === active) ?? null : null
  const words = TOPICS[topic]

  // Średnia Pkt/mecz całej listy: punkty ÷ mecze z wynikiem (nie średnia wierszy).
  let points = 0
  let decided = 0
  for (const slice of rows) {
    points += 3 * slice.wins + slice.draws
    decided += slice.wins + slice.draws + slice.losses
  }
  const average = decided ? points / decided : null

  function choose(key: string) {
    // Mysz: liczby już widać (najechanie) — kliknięcie otwiera tabelę. Dotyk: pierwsze dotknięcie = liczby, drugie = tabela.
    if (touch && active !== key) {
      setActive(key)
      return
    }
    onSelect(key)
  }

  const hover = (key: string) => (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    if (touch) setTouch(false)
    setActive(key)
  }
  const leave = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') setActive(null)
  }
  const click = (key: string) => (event: MouseEvent) => {
    event.preventDefault()
    choose(key)
  }
  // Wspólne dla wierszy zestawienia i słupków: wskazanie myszą / fokusem, dotyk, kliknięcie.
  const rowHandlers = (key: string) => ({
    onPointerDown: (event: PointerEvent) => setTouch(event.pointerType !== 'mouse'),
    onPointerEnter: hover(key),
    onPointerLeave: leave,
    onFocus: () => setActive(key),
    onBlur: () => setActive(null),
    onClick: click(key),
  })

  const hint = touch ? 'Dotknij ponownie, aby zobaczyć mecze w tabeli' : 'Kliknij, aby zobaczyć mecze w tabeli'
  const pointAt = show === 'matches'
    ? { touch: 'Dotknij wycinka albo wiersza', mouse: 'Najedź na wycinek albo wiersz' }
    : { touch: 'Dotknij słupka', mouse: 'Najedź na słupek' }

  // Pole pod wykresem: stała wysokość — nic nie skacze.
  function renderStatus() {
    return (
      <div className="min-h-[3.25rem] border-t border-[var(--kv-chart-grid)] px-1 pt-1.5 text-[13px]" role="status">
        {activeRow ? (
          <>
            <div className="text-[var(--kv-text-muted)]">
              <span className="font-semibold text-[var(--kv-text)]">{activeRow.label}</span>
              {' · '}
              {formatNumber(activeRow.matches)} {pluralPl(activeRow.matches, ...MATCH_WORDS)} · bilans{' '}
              <span className="font-semibold tabular-nums text-[var(--kv-text)]">{activeRow.wins}-{activeRow.draws}-{activeRow.losses}</span> (Z-R-P) · bramki{' '}
              <span className="font-semibold tabular-nums text-[var(--kv-text)]">{activeRow.scored}:{activeRow.conceded}</span>
              {activeRow.ppm !== null ? (
                <>
                  {' · Pkt/mecz '}
                  <span className="font-semibold tabular-nums text-[var(--kv-text)]">{formatDecimal(activeRow.ppm)}</span>
                </>
              ) : null}
            </div>
            <div className="text-[12px] text-[var(--kv-text-subtle)]">{hint}</div>
          </>
        ) : (
          <div className="text-[var(--kv-text-subtle)]">
            {touch || !wide
              ? `${pointAt.touch} — tu pojawi się bilans; drugie dotknięcie otwiera mecze w tabeli.`
              : `${pointAt.mouse} — tu pojawi się bilans; kliknięcie otwiera mecze w tabeli.`}
          </div>
        )}
      </div>
    )
  }

  // Legenda w nagłówku: pierścień (Mecze), średnia (Pkt/mecz), Z / R / P (Bilans).
  function renderLegend() {
    if (!rows.length) return null
    if (show === 'ppm') {
      return average === null ? null : (
        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--kv-text-muted)]" data-tooltip={`Średnia wszystkich meczów z listy: punkty ÷ mecze (nie średnia ${words.groups})`}>
          <span aria-hidden className="inline-block h-3 border-l-[1.5px] border-dashed border-[var(--kv-text-muted)]" />
          średnio <span className="tabular-nums text-[var(--kv-text)]">{formatDecimal(average)}</span>
        </span>
      )
    }
    return (
      <span
        className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-[var(--kv-text-muted)]"
        data-tooltip={show === 'matches' ? `Zewnętrzny pierścień: zwycięstwa, remisy i porażki ${words.each} (karne = remis)` : 'Zwycięstwa, remisy i porażki w procentach meczów (karne = remis)'}
      >
        {show === 'matches' ? <span className="font-normal text-[var(--kv-text-subtle)]">Pierścień:</span> : null}
        {RESULT_LEGEND.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1.5">
            <Swatch color={item.color} />
            {item.label}
          </span>
        ))}
      </span>
    )
  }

  function renderPie() {
    const size = wide ? SIZE_WIDE : SIZE_NARROW
    const c = size / 2
    const outer = c - 1
    const sliceOuter = outer - RING - RING_GAP
    const sliceInner = sliceOuter * HOLE
    const arcs = layoutArcs(rows, total)
    const listColumns = wide ? LIST_COLUMNS_WIDE : LIST_COLUMNS_NARROW
    return (
      <div className={`flex gap-x-8 gap-y-3 px-1 pt-1 ${wide ? 'flex-row items-center' : 'flex-col items-stretch'}`}>
        <div className="relative shrink-0 self-center" style={{ width: size, height: size }}>
          <svg width={size} height={size} className="block touch-manipulation select-none" aria-hidden onPointerDown={(event) => setTouch(event.pointerType !== 'mouse')}>
            {arcs.map(({ slice, a0, a1 }) => (
              <g
                key={slice.key}
                opacity={active !== null && active !== slice.key ? 0.35 : 1}
                style={{ cursor: touch ? undefined : 'pointer', transition: 'opacity 120ms' }}
                onPointerEnter={hover(slice.key)}
                onPointerLeave={leave}
                onClick={click(slice.key)}
              >
                {/* Wycinek z przerwą 2 px (obrys w kolorze tła); cel najechania — cały wycinek z pierścieniem. */}
                <path d={annularSector(c, sliceInner, sliceOuter, a0, a1)} fill={slice.color} stroke="var(--kv-row-bg)" strokeWidth={2} strokeLinejoin="round" />
                <path d={annularSector(c, sliceOuter, outer, a0, a1)} fill="transparent" />
                {ringArcs(slice, a0, a1).map((part) => (
                  <path key={part.key} d={annularSector(c, outer - RING, outer, part.from, part.to)} fill={part.color} stroke="var(--kv-row-bg)" strokeWidth={1} />
                ))}
              </g>
            ))}
          </svg>
          {/* Środek: suma, a przy wskazaniu — udział wskazanego rodzaju. */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center" aria-hidden>
            {activeRow ? (
              <>
                <span className="text-[26px] font-bold leading-tight tabular-nums text-[var(--kv-text)]">{formatShare(activeRow.matches, total)}</span>
                <span className="max-w-[7.5rem] text-[12px] font-semibold leading-tight text-[var(--kv-text-muted)]">{activeRow.label}</span>
              </>
            ) : (
              <>
                <span className="text-[26px] font-bold leading-tight tabular-nums text-[var(--kv-text)]">{formatNumber(total)}</span>
                <span className="text-[12px] font-semibold text-[var(--kv-text-muted)]">{pluralPl(total, ...MATCH_WORDS)}</span>
              </>
            )}
          </div>
        </div>

        {/* Zestawienie: wiersz = wycinek (najechanie / fokus — wskazanie, kliknięcie — tabela). */}
        <div className="min-w-0 flex-1" style={wide ? { maxWidth: '30rem' } : undefined}>
          <div className={`grid ${listColumns} items-end gap-x-2 border-b border-[var(--kv-chart-grid)] px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]`}>
            <span>{words.head}</span>
            <span className="text-right">Mecze</span>
            <span className="text-right" data-tooltip="Udział w meczach z listy">%</span>
            <span className="text-right normal-case" data-tooltip="Punkty Polski na mecz (3 za zwycięstwo, 1 za remis; karne = remis)">Pkt/mecz</span>
          </div>
          <ul className="py-0.5" role="list">
            {rows.map((slice) => {
              const isActive = active === slice.key
              return (
                <li key={slice.key}>
                  <button
                    type="button"
                    className={`grid w-full ${listColumns} items-center gap-x-2 rounded-md px-1 py-1.5 text-left text-[14px] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)] ${isActive ? 'bg-[var(--kv-chart-grid)]' : ''}`}
                    aria-label={`${slice.label}: ${formatNumber(slice.matches)} ${pluralPl(slice.matches, ...MATCH_WORDS)}, ${formatShare(slice.matches, total)}. ${hint}`}
                    {...rowHandlers(slice.key)}
                  >
                    <span className="flex min-w-0 items-center gap-2" data-tooltip={slice.full}>
                      <Swatch color={slice.color} />
                      <span className={`${wide ? 'truncate' : 'leading-tight'} ${isActive ? 'font-bold' : 'font-semibold'} text-[var(--kv-text)]`}>{slice.label}</span>
                    </span>
                    <span className="text-right font-semibold text-[var(--kv-text)]">{formatNumber(slice.matches)}</span>
                    <span className="text-right text-[var(--kv-text-muted)]">{formatShare(slice.matches, total)}</span>
                    <span className="text-right text-[var(--kv-text-muted)]">{slice.ppm === null ? '–' : formatDecimal(slice.ppm)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          {renderStatus()}
        </div>
      </div>
    )
  }

  // Słupek Pkt/mecz: skala 0–3, podziałki 1 i 2, przerywana średnia nad słupkiem (punkt odniesienia).
  function ppmTrack(slice: CompetitionChartSlice, dim: boolean) {
    const value = slice.ppm ?? 0
    return (
      <div className="relative h-full min-h-[1.25rem]">
        {PPM_TICKS.map((tick) => (
          <span key={tick} aria-hidden className="absolute inset-y-0 w-px bg-[var(--kv-chart-grid)]" style={{ left: `${(tick / PPM_MAX) * 100}%` }} />
        ))}
        {slice.ppm !== null && value > 0 ? (
          <span
            aria-hidden
            className="absolute left-0 top-1/2 h-3.5 -translate-y-1/2 rounded-r-[4px]"
            style={{ width: `${(value / PPM_MAX) * 100}%`, background: slice.color, opacity: dim ? 0.4 : 1, transition: 'opacity 120ms' }}
          />
        ) : null}
        {average !== null ? (
          <span aria-hidden className="absolute inset-y-0 border-l-[1.5px] border-dashed border-[var(--kv-text-muted)]" style={{ left: `${(average / PPM_MAX) * 100}%` }} />
        ) : null}
      </div>
    )
  }

  // Słupek bilansu: zwycięstwa / remisy / porażki w procentach, przerwa 2 px między odcinkami, zaokrąglony koniec.
  function balanceTrack(slice: CompetitionChartSlice, dim: boolean) {
    const parts = resultShares(slice).filter((part) => part.value > 0)
    return (
      <div className="flex h-full min-h-[1.25rem] items-center">
        <div className="flex h-3.5 w-full gap-[2px] overflow-hidden rounded-r-[4px]" style={{ opacity: dim ? 0.4 : 1, transition: 'opacity 120ms' }} aria-hidden>
          {parts.map((part) => (
            <span key={part.key} className="h-full" style={{ flexGrow: part.value, flexBasis: 0, background: part.color }} />
          ))}
        </div>
      </div>
    )
  }

  function figureOf(slice: CompetitionChartSlice): { text: string; label: string } {
    if (show === 'ppm') {
      const text = slice.ppm === null ? '–' : formatDecimal(slice.ppm)
      return { text, label: `${text} pkt/mecz` }
    }
    const shares = resultShares(slice).map((part) => `${Math.round(part.share * 100)}%`)
    return { text: shares.join(' · '), label: `zwycięstwa ${shares[0]}, remisy ${shares[1]}, porażki ${shares[2]}` }
  }

  // Słupki Pkt/mecz / Bilans: lista z miarą — nazwa (pod nią liczba meczów), słupek, liczba; telefon — słupek pod nazwą.
  function renderMeters() {
    const ppmMode = show === 'ppm'
    const axis = ppmMode ? (
      <div className="relative h-4 text-[11px] tabular-nums text-[var(--kv-text-subtle)]" aria-hidden>
        {PPM_TICKS.map((tick, index) => (
          <span
            key={tick}
            className="absolute top-0"
            style={{ left: `${(tick / PPM_MAX) * 100}%`, transform: index === 0 ? undefined : index === PPM_TICKS.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}
          >
            {tick}
          </span>
        ))}
      </div>
    ) : null
    return (
      <div className="px-1 pt-1">
        {ppmMode ? (
          wide ? (
            <div className={`grid ${METER_COLUMNS} gap-x-4 px-1 pb-1`}>
              <span />
              {axis}
              <span className="text-right text-[11px] font-bold text-[var(--kv-text-subtle)]">Pkt/mecz</span>
            </div>
          ) : (
            <div className="px-1 pb-1">{axis}</div>
          )
        ) : null}
        <ul role="list">
          {rows.map((slice) => {
            const isActive = active === slice.key
            const dim = active !== null && !isActive
            const figure = figureOf(slice)
            const name = (
              <span className="flex min-w-0 items-center gap-2" data-tooltip={slice.full}>
                <Swatch color={slice.color} />
                <span className="min-w-0">
                  <span className={`block ${wide ? 'truncate' : 'leading-tight'} ${isActive ? 'font-bold' : 'font-semibold'} text-[var(--kv-text)]`}>{slice.label}</span>
                  <span className="block text-[12px] leading-tight text-[var(--kv-text-subtle)]">
                    {formatNumber(slice.matches)} {pluralPl(slice.matches, ...MATCH_WORDS)}
                  </span>
                </span>
              </span>
            )
            const figureCell = (
              <span className={`shrink-0 text-right tabular-nums ${ppmMode ? 'text-[15px] font-bold text-[var(--kv-text)]' : 'text-[13px] font-semibold text-[var(--kv-text-muted)]'}`}>{figure.text}</span>
            )
            const track = ppmMode ? ppmTrack(slice, dim) : balanceTrack(slice, dim)
            return (
              <li key={slice.key}>
                <button
                  type="button"
                  className={`w-full rounded-md px-1 text-left text-[14px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)] ${isActive ? 'bg-[var(--kv-chart-grid)]' : ''} ${wide ? `grid ${METER_COLUMNS} items-stretch gap-x-4` : 'block py-1.5'}`}
                  style={{ cursor: touch ? undefined : 'pointer' }}
                  aria-label={`${slice.label}: ${figure.label}, ${formatNumber(slice.matches)} ${pluralPl(slice.matches, ...MATCH_WORDS)}. ${hint}`}
                  {...rowHandlers(slice.key)}
                >
                  {wide ? (
                    <>
                      {/* Bez odstępu w pionie między wierszami — linie podziałek i średniej są ciągłe. */}
                      <span className="flex items-center py-1.5">{name}</span>
                      {track}
                      <span className="flex items-center justify-end py-1.5">{figureCell}</span>
                    </>
                  ) : (
                    <>
                      <span className="flex items-end justify-between gap-3">
                        {name}
                        {figureCell}
                      </span>
                      <span className="mt-1 block h-5">{track}</span>
                    </>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
        {renderStatus()}
      </div>
    )
  }

  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-2 pt-2 sm:px-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{TITLES[show](words.of)}</span>
        {renderLegend()}
      </div>
      <div ref={boxRef}>
        {rows.length === 0 ? (
          <div className="flex h-[14rem] items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak meczów w zakresie filtrów</div>
        ) : show === 'matches' ? (
          renderPie()
        ) : (
          renderMeters()
        )}
      </div>
    </div>
  )
}

function Swatch({ color }: { color: string }) {
  return <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
}
