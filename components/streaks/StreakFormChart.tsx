'use client'

// Pasek formy — forma „Wykres” zakładki Serie → Drużynowe → Wyniki, widok Wszystkie (tabela 9 punktów zaakceptowana
// przez użytkownika 2027-01-01: „mecz jako kwadracik Z / R / P, rok pod rokiem, wybrane serie zaznaczone”):
// - wiersz = rok (tylko lata z meczami ciągu; przeskok lat — odstęp), kwadracik = mecz, po kolei; kolor — wynik Polski
//   (zwycięstwo / remis / porażka, seria karnych = remis), te same kolory co na innych wykresach wyników;
// - serie rodzaju z belki „Na wykresie” — te same co w tabeli (filtry, okres, szukaj; od 2 meczów) — w pełnym kolorze,
//   pozostałe mecze blade; najechanie — obwódka całej serii i dymek (mecz, seria, miejsce w historii); kliknięcie —
//   tabela z rozwiniętą serią (`onSelect`);
// - liczba w ostatnim meczu serii — długość serii z pierwszej trójki w historii (wybiórczo, nie przy każdej serii);
// - z prawej (komputer) bilans roku Z-R-P.
// Seria przechodzi przez koniec roku — ciągnie się w następnym wierszu (ciąg meczów, nie lata).

import { useMemo, useState } from 'react'

import { formatDate } from '@/lib/matches/display'
import { formatNumber, pluralPl } from '@/lib/public/format'
import { goalsOfSide, otherSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { polandOutcome, type Streak } from '@/lib/public/streaks/streaks'

type Outcome = 'W' | 'D' | 'L'

const OUTCOME_COLOR: Record<Outcome, string> = { W: 'var(--kv-chart-win)', D: 'var(--kv-chart-draw)', L: 'var(--kv-chart-loss)' }
const OUTCOME_INK: Record<Outcome, string> = { W: 'var(--kv-chart-win-ink)', D: 'var(--kv-chart-draw-ink)', L: 'var(--kv-chart-loss-ink)' }
// Mecz poza wyróżnioną serią — tyle procent koloru wyniku (kolor wciąż widać, seria wybija się na pierwszy plan).
const FADED_SHARE = 28
// Liczba w ostatnim meczu serii — tylko serie z tych miejsc w historii.
const LABEL_TOP = 3
// Kwadracik najwyżej tej szerokości (mało meczów w roku — np. filtr rywala — nie rozciąga ich na całą szerokość).
const CELL_MAX = '2.25rem'

const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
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
  // Poprzedni wiersz to nie poprzedni rok (lata bez meczów w ciągu) — odstęp nad wierszem.
  gap: boolean
}

function yearRows(matches: readonly PublicMatch[]): YearRow[] {
  const rows: YearRow[] = []
  for (const match of matches) {
    let row = rows[rows.length - 1]
    if (!row || row.year !== match.year) {
      row = { year: match.year, matches: [], wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0, gap: rows.length > 0 && match.year - rows[rows.length - 1].year > 1 }
      rows.push(row)
    }
    row.matches.push(match)
    const outcome = polandOutcome(match)
    if (outcome === 'W') row.wins += 1
    else if (outcome === 'D') row.draws += 1
    else if (outcome === 'L') row.losses += 1
    row.scored += goalsOfSide(match, match.polandSide)
    row.conceded += goalsOfSide(match, otherSide(match.polandSide))
  }
  return rows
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
}) {
  const [hoverKey, setHoverKey] = useState<string | null>(null)
  const rows = useMemo(() => yearRows(matches), [matches])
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
      <span className="inline-flex items-center gap-1.5"><LegendSquare color={OUTCOME_COLOR.W} />Zwycięstwo</span>
      <span className="inline-flex items-center gap-1.5"><LegendSquare color={OUTCOME_COLOR.D} />Remis</span>
      <span className="inline-flex items-center gap-1.5"><LegendSquare color={OUTCOME_COLOR.L} />Porażka</span>
      <span className="inline-flex items-center gap-1.5" data-tooltip-info="Mecz, który nie należy do żadnej z wyróżnionych serii — ten sam kolor wyniku, tylko bledszy">
        <span className="inline-flex gap-px">
          <LegendSquare color={faded(OUTCOME_COLOR.W)} />
          <LegendSquare color={faded(OUTCOME_COLOR.L)} />
        </span>
        Poza serią
      </span>
    </span>
  )

  function cell(match: PublicMatch) {
    const outcome = polandOutcome(match)
    const color = outcome ? OUTCOME_COLOR[outcome] : 'var(--kv-chart-grid)'
    const streak = streakOf.get(match.id)
    const score = `${goalsOfSide(match, match.polandSide)}:${goalsOfSide(match, otherSide(match.polandSide))}`
    if (!streak) {
      return (
        <span
          key={match.id}
          className="h-[14px] rounded-[3px] md:h-4"
          style={{ background: faded(color) }}
          data-tooltip={`${matchText(match)}\nPolska ${score} — poza serią`}
        />
      )
    }
    const rank = ranks.get(streak.key)
    const hovered = hoverKey === streak.key
    const label = rank !== undefined && rank <= LABEL_TOP && streak.last.id === match.id ? streak.length : null
    const place = rank !== undefined ? ` · ${rank}. miejsce w historii` : ''
    const span = `${formatDate(streak.first.date)} – ${formatDate(streak.last.date)}${streak.live ? ' · trwa' : ''}`
    const index = streak.matches.findIndex((item) => item.id === match.id) + 1
    return (
      <button
        key={match.id}
        type="button"
        // Seria to jeden przystanek klawiatury (pierwszy mecz); pozostałe mecze — myszą.
        tabIndex={streak.first.id === match.id ? 0 : -1}
        onClick={() => onSelect(streak)}
        onMouseEnter={() => setHoverKey(streak.key)}
        onFocus={() => setHoverKey(streak.key)}
        onBlur={() => setHoverKey(null)}
        className="flex h-[14px] items-center justify-center rounded-[3px] focus-visible:outline-none md:h-4"
        style={{ background: color, color: outcome ? OUTCOME_INK[outcome] : 'var(--kv-text)', boxShadow: hovered ? 'inset 0 0 0 2px var(--kv-text)' : undefined }}
        data-tooltip={`${matchText(match)}\nSeria: ${describe(streak)}${place}\n${span} · mecz ${index} z ${streak.length}`}
        aria-label={`Seria: ${describe(streak)}${place}, ${span}. Pokaż serię w tabeli`}
      >
        {label !== null ? <span className="text-[10px] font-bold leading-none tabular-nums">{label}</span> : null}
      </button>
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
          <div className="flex flex-col gap-[3px] px-1" role="group" aria-label="Pasek formy — mecze Polski rok po roku" onMouseLeave={() => setHoverKey(null)}>
            <div aria-hidden className="flex items-center gap-2 max-md:hidden">
              <span className="w-10 shrink-0" />
              <span className="min-w-0 flex-1" style={{ maxWidth: trackStyle.maxWidth }} />
              <span className="w-14 shrink-0 text-right text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Z-R-P</span>
            </div>
            {rows.map((row) => (
              <div key={row.year} className={`flex items-center gap-2 ${row.gap ? 'mt-2' : ''}`}>
                <span
                  className="w-9 shrink-0 text-right text-[12px] font-semibold tabular-nums text-[var(--kv-text-muted)] md:w-10"
                  data-tooltip={`${row.year}: ${formatNumber(row.matches.length)} ${pluralPl(row.matches.length, ...MATCH_WORDS)} · Z-R-P ${row.wins}-${row.draws}-${row.losses} · gole ${row.scored}:${row.conceded}`}
                >
                  {row.year}
                </span>
                <div className="grid min-w-0 flex-1 gap-[2px]" style={trackStyle}>
                  {row.matches.map(cell)}
                </div>
                <span
                  className="w-14 shrink-0 text-right text-[12px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden"
                  data-tooltip={`Bilans ${row.year}: zwycięstwa ${row.wins}, remisy ${row.draws}, porażki ${row.losses}`}
                >
                  {row.wins}-{row.draws}-{row.losses}
                </span>
              </div>
            ))}
          </div>
          <div className="px-1 pt-2 text-[12px] text-[var(--kv-text-subtle)]">
            {labeled ? 'Liczba — długość serii z pierwszej trójki w historii. ' : ''}Kliknij mecz serii, aby zobaczyć ją w tabeli.
          </div>
        </>
      )}
    </div>
  )
}
