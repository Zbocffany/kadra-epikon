'use client'

// Pasek formy — forma „Wykres” zakładki Serie → Drużynowe → Wyniki, widok Wszystkie (tabela 9 punktów zaakceptowana
// przez użytkownika 2027-01-01: „mecz jako kwadracik Z / R / P, rok pod rokiem, wybrane serie zaznaczone”):
// - wiersz = rok (tylko lata z meczami ciągu; przeskok lat — odstęp), kwadracik = mecz, po kolei; kolor — wynik Polski
//   (zwycięstwo / remis / porażka, seria karnych = remis), te same kolory co na innych wykresach wyników;
// - serie rodzaju z belki „Na wykresie” — te same co w tabeli (filtry, okres, szukaj; od 2 meczów) — w pełnym kolorze,
//   pozostałe mecze blade; najechanie — obwódka całej serii i panel serii (seria, miejsce w historii, mecz); kliknięcie —
//   tabela z rozwiniętą serią (`onSelect`);
// - panel serii jest przypięty do serii, nie do kursora (decyzja użytkownika 2027-01-01 — zwykły dymek nad kursorem
//   zasłaniał wcześniejsze mecze serii): nad jej pierwszym wierszem, a bez miejsca pod belkami strony — pod ostatnim;
//   w poziomie — przy wskazanym meczu; przesuwanie po serii zmienia tylko linijkę meczu. Mecze poza serią — zwykły dymek;
// - liczba w ostatnim meczu serii — długość serii z pierwszej trójki w historii (wybiórczo, nie przy każdej serii);
// - z prawej (komputer) bilans roku Z-R-P.
// Zakładki Gole i Kartki (decyzje użytkownika 2027-01-01, `marks`): kwadracik w kolorze tematu zakładki zamiast wyniku —
// Gole: warunek pary rodzajów (z golem / bez gola, bez straconego / ze straconym; czerwony w zakładce znaczy „bez gola”
// / „ze straconym”, nie porażkę); Kartki: kartki Polski w meczu (bez kartki / żółta / czerwona). Wynik zostaje
// w dymku; z prawej — mecze rodzaju z belki w roku („8 z 10”).
// Seria przechodzi przez koniec roku — ciągnie się w następnym wierszu (ciąg meczów, nie lata).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { formatDate } from '@/lib/matches/display'
import { formatNumber, pluralPl } from '@/lib/public/format'
import { goalsOfSide, otherSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { polandOutcome, type Streak } from '@/lib/public/streaks/streaks'

type Outcome = 'W' | 'D' | 'L'

// Poziom kwadracika (Gole, Kartki): nazwa w legendzie, kolor i kolor liczby na nim.
export type FormLevel = { label: string; color: string; ink: string }

// Gole, Kartki: kolor kwadracika z tematu zakładki zamiast wyniku.
export type FormMarks = {
  // Poziomy po kolei (legenda; poza serią — bledsze pierwszy i ostatni) i poziom meczu (indeks w `levels`).
  levels: readonly FormLevel[]
  levelOf: (match: PublicMatch) => number
  // Kolumna z prawej — nagłówek („Bez gola”) i mecze rodzaju z belki w roku.
  column: string
  counts: (match: PublicMatch) => boolean
  // Do dymków: „mecze bez gola”.
  phrase: string
  // Dymek roku: zamiast goli roku (Kartki — „kartki 12:15”).
  yearNote?: (matches: readonly PublicMatch[]) => string
}

const OUTCOME_COLOR: Record<Outcome, string> = { W: 'var(--kv-chart-win)', D: 'var(--kv-chart-draw)', L: 'var(--kv-chart-loss)' }
const OUTCOME_INK: Record<Outcome, string> = { W: 'var(--kv-chart-win-ink)', D: 'var(--kv-chart-draw-ink)', L: 'var(--kv-chart-loss-ink)' }
// Mecz poza wyróżnioną serią — tyle procent koloru wyniku (kolor wciąż widać, seria wybija się na pierwszy plan).
const FADED_SHARE = 28
// Liczba w ostatnim meczu serii — tylko serie z tych miejsc w historii.
const LABEL_TOP = 3
// Kwadracik najwyżej tej szerokości (mało meczów w roku — np. filtr rywala — nie rozciąga ich na całą szerokość).
const CELL_MAX = '2.25rem'

const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
// Panel serii: odstęp od serii i od krawędzi ekranu / górnej belki.
const PANEL_GAP_PX = 6
const PANEL_EDGE_PX = 4
const FRAME_CLASS = 'kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-3 pt-2 sm:px-3'

function faded(color: string): string {
  return `color-mix(in srgb, ${color} ${FADED_SHARE}%, transparent)`
}

type YearRow = {
  year: number
  matches: PublicMatch[]
  wins: number
  draws: number
  losses: number
  scored: number
  conceded: number
  // Mecze rodzaju z belki (Gole).
  counted: number
  // Poprzedni wiersz to nie poprzedni rok (lata bez meczów w ciągu) — odstęp nad wierszem.
  gap: boolean
}

function yearRows(matches: readonly PublicMatch[], counts: ((match: PublicMatch) => boolean) | undefined): YearRow[] {
  const rows: YearRow[] = []
  for (const match of matches) {
    let row = rows[rows.length - 1]
    if (!row || row.year !== match.year) {
      row = { year: match.year, matches: [], wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0, counted: 0, gap: rows.length > 0 && match.year - rows[rows.length - 1].year > 1 }
      rows.push(row)
    }
    row.matches.push(match)
    const outcome = polandOutcome(match)
    if (outcome === 'W') row.wins += 1
    else if (outcome === 'D') row.draws += 1
    else if (outcome === 'L') row.losses += 1
    row.scored += goalsOfSide(match, match.polandSide)
    row.conceded += goalsOfSide(match, otherSide(match.polandSide))
    if (counts?.(match)) row.counted += 1
  }
  return rows
}

// Wskazana seria i mecz; `root` — element karty (`.kadra-v2`, tam są kolory motywu), do niego trafia panel.
type Hover = { key: string; matchId: string; root: Element }

function hoverOf(element: Element, key: string, matchId: string): Hover {
  return { key, matchId, root: element.closest('.kadra-v2') ?? document.body }
}

function LegendSquare({ color }: { color: string }) {
  return <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
}

export default function StreakFormChart({
  matches,
  streakOf,
  ranks,
  title,
  describe,
  matchText,
  onSelect,
  marks,
}: {
  // Mecze ciągu w okresie, po kolei.
  matches: readonly PublicMatch[]
  // Mecz → wyróżniona seria (serie z tabeli).
  streakOf: ReadonlyMap<string, Streak>
  // Miejsca serii w historii (ex aequo).
  ranks: ReadonlyMap<string, number>
  // Co wyróżniono („serie zwycięstw z rzędu”).
  title: string
  // „7 zwycięstw z rzędu”.
  describe: (streak: Streak) => string
  matchText: (match: PublicMatch) => string
  onSelect: (streak: Streak) => void
  // Gole — kolor z warunku pary rodzajów; bez — wynik meczu.
  marks?: FormMarks
}) {
  const [hover, setHover] = useState<Hover | null>(null)
  const hoverKey = hover?.key ?? null
  const groupRef = useRef<HTMLDivElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const rows = useMemo(() => yearRows(matches, marks?.counts), [matches, marks])
  // Kolor kwadracika: wynik meczu albo (Gole, Kartki) poziom meczu.
  const toneOf = (match: PublicMatch): { color: string; ink: string } | null => {
    if (marks) return marks.levels[marks.levelOf(match)] ?? null
    const outcome = polandOutcome(match)
    return outcome ? { color: OUTCOME_COLOR[outcome], ink: OUTCOME_INK[outcome] } : null
  }
  const yearNoteOf = (row: YearRow) => marks?.yearNote?.(row.matches) ?? `gole ${row.scored}:${row.conceded}`
  const fadedPair = marks ? [marks.levels[0].color, marks.levels[marks.levels.length - 1].color] : [OUTCOME_COLOR.W, OUTCOME_COLOR.L]
  const columns = Math.max(1, ...rows.map((row) => row.matches.length))
  // Kwadraciki najwyżej CELL_MAX — bilans roku tuż za najdłuższym rokiem, nie na końcu ramki.
  const trackStyle = { gridTemplateColumns: `repeat(${columns}, minmax(0, ${CELL_MAX}))`, maxWidth: `calc(${columns} * ${CELL_MAX} + ${columns - 1} * 2px)` }
  const labeled = rows.some((row) => row.matches.some((match) => {
    const streak = streakOf.get(match.id)
    const rank = streak ? ranks.get(streak.key) : undefined
    return streak !== undefined && rank !== undefined && rank <= LABEL_TOP && streak.last.id === match.id
  }))

  const legend = (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-[var(--kv-text-muted)]">
      {marks ? (
        <>
          {marks.levels.map((level) => (
            <span key={level.label} className="inline-flex items-center gap-1.5"><LegendSquare color={level.color} />{level.label}</span>
          ))}
        </>
      ) : (
        <>
          <span className="inline-flex items-center gap-1.5"><LegendSquare color={OUTCOME_COLOR.W} />Zwycięstwo</span>
          <span className="inline-flex items-center gap-1.5"><LegendSquare color={OUTCOME_COLOR.D} />Remis</span>
          <span className="inline-flex items-center gap-1.5"><LegendSquare color={OUTCOME_COLOR.L} />Porażka</span>
        </>
      )}
      <span className="inline-flex items-center gap-1.5" data-tooltip-info={`Mecz, który nie należy do żadnej z wyróżnionych serii — ten sam kolor${marks ? '' : ' wyniku'}, tylko bledszy`}>
        <span className="inline-flex gap-px">
          <LegendSquare color={faded(fadedPair[0])} />
          <LegendSquare color={faded(fadedPair[1])} />
        </span>
        Poza serią
      </span>
    </span>
  )

  function cell(match: PublicMatch) {
    const tone = toneOf(match)
    const color = tone?.color ?? 'var(--kv-chart-grid)'
    const streak = streakOf.get(match.id)
    const score = `${goalsOfSide(match, match.polandSide)}:${goalsOfSide(match, otherSide(match.polandSide))}`
    if (!streak) {
      return (
        <span
          key={match.id}
          className="h-[14px] rounded-[3px] md:h-4"
          style={{ background: faded(color) }}
          onMouseEnter={() => setHover(null)}
          data-tooltip={`${matchText(match)}\nPolska ${score} — poza serią`}
        />
      )
    }
    const rank = ranks.get(streak.key)
    const hovered = hoverKey === streak.key
    const label = rank !== undefined && rank <= LABEL_TOP && streak.last.id === match.id ? streak.length : null
    const place = rank !== undefined ? ` · ${rank}. miejsce w historii` : ''
    const span = `${formatDate(streak.first.date)} – ${formatDate(streak.last.date)}${streak.live ? ' · trwa' : ''}`
    return (
      <button
        key={match.id}
        type="button"
        // Seria to jeden przystanek klawiatury (pierwszy mecz); pozostałe mecze — myszą.
        tabIndex={streak.first.id === match.id ? 0 : -1}
        onClick={() => onSelect(streak)}
        onMouseEnter={(event) => setHover(hoverOf(event.currentTarget, streak.key, match.id))}
        onFocus={(event) => setHover(hoverOf(event.currentTarget, streak.key, match.id))}
        onBlur={() => setHover(null)}
        data-streak-key={streak.key}
        data-match-id={match.id}
        className="flex h-[14px] items-center justify-center rounded-[3px] focus-visible:outline-none md:h-4"
        style={{ background: color, color: tone?.ink ?? 'var(--kv-text)', boxShadow: hovered ? 'inset 0 0 0 2px var(--kv-text)' : undefined }}
        aria-label={`Seria: ${describe(streak)}${place}, ${span}. Pokaż serię w tabeli`}
      >
        {label !== null ? <span className="text-[10px] font-bold leading-none tabular-nums">{label}</span> : null}
      </button>
    )
  }

  // Panel serii — treść.
  const hoverStreak = hover ? streakOf.get(hover.matchId) : undefined
  const hoverMatch = hover && hoverStreak?.key === hover.key ? hoverStreak.matches.find((item) => item.id === hover.matchId) : undefined

  // Panel serii — pozycja (po zmierzeniu panelu): nad pierwszym wierszem serii, bez miejsca — pod ostatnim; w poziomie
  // przy wskazanym meczu, w granicach wykresu i ekranu.
  const placePanel = useCallback(() => {
    const group = groupRef.current
    const panel = panelRef.current
    if (!hover || !group || !panel) return
    let top = Infinity
    let bottom = -Infinity
    let target: DOMRect | null = null
    for (const cell of group.querySelectorAll<HTMLElement>('[data-streak-key]')) {
      if (cell.dataset.streakKey !== hover.key) continue
      const rect = cell.getBoundingClientRect()
      top = Math.min(top, rect.top)
      bottom = Math.max(bottom, rect.bottom)
      if (cell.dataset.matchId === hover.matchId) target = rect
    }
    if (!target) return
    const { width, height } = panel.getBoundingClientRect()
    // Górna belka strony i pasek karty są przyklejone — panel nie może wejść pod nie.
    const navBottom = Math.max(0, ...[...document.querySelectorAll('.kv-nav, .kv-compact')].map((bar) => bar.getBoundingClientRect().bottom))
    const above = top - PANEL_GAP_PX - height
    const below = bottom + PANEL_GAP_PX
    const fitsAbove = above >= navBottom + PANEL_EDGE_PX
    const fitsBelow = below + height <= window.innerHeight - PANEL_EDGE_PX
    const bounds = group.getBoundingClientRect()
    const minLeft = Math.max(PANEL_EDGE_PX, bounds.left)
    const maxLeft = Math.min(window.innerWidth - PANEL_EDGE_PX, bounds.right) - width
    const left = Math.max(minLeft, Math.min(target.left + target.width / 2 - width / 2, maxLeft))
    panel.style.left = `${left}px`
    panel.style.top = `${fitsAbove || !fitsBelow ? above : below}px`
    panel.style.visibility = 'visible'
  }, [hover])

  useLayoutEffect(() => {
    placePanel()
  }, [placePanel, hoverMatch])

  // Przewijanie i zmiana rozmiaru przesuwają serię — panel idzie za nią.
  useEffect(() => {
    if (!hover) return
    window.addEventListener('scroll', placePanel, true)
    window.addEventListener('resize', placePanel)
    return () => {
      window.removeEventListener('scroll', placePanel, true)
      window.removeEventListener('resize', placePanel)
    }
  }, [hover, placePanel])

  let panel: ReactNode = null
  if (hover && hoverStreak && hoverMatch) {
    const rank = ranks.get(hoverStreak.key)
    const index = hoverStreak.matches.indexOf(hoverMatch) + 1
    panel = createPortal(
      <div
        ref={panelRef}
        role="status"
        // Pozycję ustawia `placePanel` po zmierzeniu panelu (do tego czasu panel jest niewidoczny).
        style={{ position: 'fixed', left: 0, top: 0, visibility: 'hidden' }}
        className="kv-panel pointer-events-none z-30 w-[22rem] max-w-[calc(100vw-8px)] rounded-lg px-3 py-2 text-[13px]"
      >
        <div className="text-[15px] font-bold text-[var(--kv-text)]">
          {describe(hoverStreak)}
          {rank !== undefined ? ` · ${rank}. miejsce w historii` : ''}
        </div>
        <div className="text-[var(--kv-text-muted)]">
          {formatDate(hoverStreak.first.date)} – {formatDate(hoverStreak.last.date)}
          {hoverStreak.live ? ' · trwa' : ''}
        </div>
        <div className="text-[var(--kv-text-muted)]">
          Mecz {index} z {hoverStreak.length}: {matchText(hoverMatch)}
        </div>
        <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">Kliknij, aby zobaczyć serię w tabeli.</div>
      </div>,
      hover.root
    )
  }

  return (
    <div className={FRAME_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Mecze rok po roku · wyróżnione {title}</span>
        {legend}
      </div>
      {rows.length === 0 ? (
        <div className="flex h-32 items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak meczów w zakresie filtrów</div>
      ) : (
        <>
          <div
            ref={groupRef}
            className="flex flex-col gap-[3px] px-1"
            role="group"
            aria-label="Pasek formy — mecze Polski rok po roku"
            onMouseLeave={() => setHover(null)}
          >
            <div aria-hidden className="flex items-center gap-2 max-md:hidden">
              <span className="w-10 shrink-0" />
              <span className="min-w-0 flex-1" style={{ maxWidth: trackStyle.maxWidth }} />
              {/* Dłuższy nagłówek (Gole — „Bez straconego”) wychodzi w lewo, nad pusty odstęp. */}
              <span className="flex w-14 shrink-0 justify-end text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">
                <span className="whitespace-nowrap">{marks ? marks.column : 'Z-R-P'}</span>
              </span>
            </div>
            {rows.map((row) => (
              <div key={row.year} className={`flex items-center gap-2 ${row.gap ? 'mt-2' : ''}`}>
                <span
                  onMouseEnter={() => setHover(null)}
                  className="w-9 shrink-0 text-right text-[12px] font-semibold tabular-nums text-[var(--kv-text-muted)] md:w-10"
                  data-tooltip={`${row.year}: ${formatNumber(row.matches.length)} ${pluralPl(row.matches.length, ...MATCH_WORDS)} · ${marks ? `${marks.phrase} ${row.counted}` : `Z-R-P ${row.wins}-${row.draws}-${row.losses}`} · ${yearNoteOf(row)}`}
                >
                  {row.year}
                </span>
                <div className="grid min-w-0 flex-1 gap-[2px]" style={trackStyle}>
                  {row.matches.map(cell)}
                </div>
                <span
                  onMouseEnter={() => setHover(null)}
                  className="w-14 shrink-0 text-right text-[12px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden"
                  data-tooltip={
                    marks
                      ? `${row.year}: ${marks.phrase} — ${row.counted} z ${row.matches.length} · ${yearNoteOf(row)}`
                      : `Bilans ${row.year}: zwycięstwa ${row.wins}, remisy ${row.draws}, porażki ${row.losses}`
                  }
                >
                  {marks ? `${row.counted} z ${row.matches.length}` : `${row.wins}-${row.draws}-${row.losses}`}
                </span>
              </div>
            ))}
          </div>
          <div className="px-1 pt-2 text-[12px] text-[var(--kv-text-subtle)]">
            {labeled ? 'Liczba — długość serii z pierwszej trójki w historii. ' : ''}Kliknij mecz serii, aby zobaczyć ją w tabeli.
          </div>
          {panel}
        </>
      )}
    </div>
  )
}
