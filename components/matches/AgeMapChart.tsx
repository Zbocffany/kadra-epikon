'use client'

// Mapy zakładki Mecze → Wiek → Wg wieku (2026-12-23, makieta testerów i decyzje użytkownika 2026-12-22): siatka
// przedziały średniego wieku 1. składu (wiersze, najstarsze u góry — jak oś wykresu) × dekady albo przedziały
// doświadczenia (kolumny). Pole — średnia punktów Polski na mecz i liczba meczów; kolor na stałej skali 0–3 (jak oś
// Pkt/mecz): czerwień porażek — szarość w połowie skali (1,5) — zieleń zwycięstw, mocniejszy im dalej od środka. Dymek —
// mecze, Z-R-P, % zwycięstw, bramki i średni wiek pola; kliknięcie — przedział w tabeli z meczami tego pola. Napis zawsze
// kolorem tekstu strony (kolor pola najwyżej 70% — czytelny w obu motywach).

import { formatNumber, pluralPl } from '@/lib/public/format'

export type AgeMapCell = { matches: number; wins: number; draws: number; losses: number; scored: number; conceded: number; ageDays: number }
export type AgeMapAxis = { id: string; label: string; short: string; title: string; matches: number }

const FRAME_CLASS = 'kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-3 pt-2 sm:px-3'
const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const matchesText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...MATCH_WORDS)}`
const decimal = (value: number, digits: number) => value.toFixed(digits).replace('.', ',')
const DAYS_PER_YEAR = 365.2425
const MIDDLE = 1.5

// Kolor pola z punktów na mecz (0–3): odcień — strona skali, siła — odległość od środka. Zieleń — jasna zieleń wykresów
// (`--kv-chart-mark`; ciemna zieleń wyników w jasnym motywie zmieszana z szarością wychodziła szara przy czerwieni);
// odcień rośnie szybciej niż siła (pierwiastek), żeby 2,2 pkt było już wyraźnie zielone.
function cellColor(ppm: number): string {
  const distance = Math.min(1, Math.abs(ppm - MIDDLE) / MIDDLE)
  const hue = ppm >= MIDDLE ? 'var(--kv-chart-mark)' : 'var(--kv-chart-loss)'
  const mixed = `color-mix(in srgb, ${hue} ${Math.round(Math.sqrt(distance) * 100)}%, var(--kv-chart-draw))`
  return `color-mix(in srgb, ${mixed} ${Math.round(22 + 48 * distance)}%, transparent)`
}

const LEGEND_STEPS = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3]

export function AgeMapChart({
  title,
  corner,
  caption,
  rows,
  columns,
  cellOf,
  where,
  note,
  onSelect,
}: {
  title: string
  // Napis w lewym górnym rogu (nad przedziałami wieku) i nad kolumnami („Dekada”, „Doświadczenie — …”).
  corner: string
  caption: string
  // Wiersze od góry (najstarsze) do dołu; kolumny od lewej.
  rows: readonly AgeMapAxis[]
  columns: readonly AgeMapAxis[]
  cellOf: (rowId: string, columnId: string) => AgeMapCell | undefined
  // Opis kolumny w dymku pola („w dekadzie 1991–2000”, „doświadczenie 20–29 występów na zawodnika”).
  where: (column: AgeMapAxis) => string
  note: string
  onSelect: (rowId: string, columnId: string) => void
}) {
  if (columns.length === 0) {
    return (
      <div className={FRAME_CLASS}>
        <div className="flex h-32 items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak meczów w zakresie filtrów</div>
      </div>
    )
  }
  const template = (corner: string) => `${corner} repeat(${columns.length}, minmax(0, 1fr))`
  return (
    <div className={FRAME_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
        <Legend />
      </div>
      <div className="flex justify-center">
        <div className="w-full max-w-[60rem]">
          <div className="grid gap-[3px] max-md:hidden" style={{ gridTemplateColumns: template('7rem') }} role="group" aria-label={title}>
            <Grid corner={corner} caption={caption} rows={rows} columns={columns} cellOf={cellOf} where={where} onSelect={onSelect} phone={false} />
          </div>
          <div className="grid gap-[2px] md:hidden" style={{ gridTemplateColumns: template('2.75rem') }} role="group" aria-label={title}>
            <Grid corner={corner} caption={caption} rows={rows} columns={columns} cellOf={cellOf} where={where} onSelect={onSelect} phone />
          </div>
        </div>
      </div>
      <div className="px-1 pt-2 text-[12px] text-[var(--kv-text-subtle)]">{note}</div>
    </div>
  )
}

function Grid({
  corner,
  caption,
  rows,
  columns,
  cellOf,
  where,
  onSelect,
  phone,
}: {
  corner: string
  caption: string
  rows: readonly AgeMapAxis[]
  columns: readonly AgeMapAxis[]
  cellOf: (rowId: string, columnId: string) => AgeMapCell | undefined
  where: (column: AgeMapAxis) => string
  onSelect: (rowId: string, columnId: string) => void
  phone: boolean
}) {
  return (
    <>
      <span aria-hidden />
      <span className="pb-0.5 text-center text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]" style={{ gridColumn: '2 / -1' }}>{caption}</span>
      <span className="flex items-end pb-1 pr-1.5 text-[11px] font-bold leading-tight text-[var(--kv-text-subtle)]">{phone ? 'Wiek' : corner}</span>
      {columns.map((column) => (
        <span key={column.id} className="flex flex-col items-center justify-end pb-1 text-center leading-tight" data-tooltip={`${column.title}\n${matchesText(column.matches)}`}>
          <span className="text-[12px] font-bold tabular-nums text-[var(--kv-text)] max-md:text-[11px]">{phone ? column.short : column.label}</span>
          <span className="text-[11px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:text-[10px]">{phone ? formatNumber(column.matches) : matchesText(column.matches)}</span>
        </span>
      ))}
      {rows.map((row) => (
        <Row key={row.id} row={row} columns={columns} cellOf={cellOf} where={where} onSelect={onSelect} phone={phone} />
      ))}
    </>
  )
}

function Row({
  row,
  columns,
  cellOf,
  where,
  onSelect,
  phone,
}: {
  row: AgeMapAxis
  columns: readonly AgeMapAxis[]
  cellOf: (rowId: string, columnId: string) => AgeMapCell | undefined
  where: (column: AgeMapAxis) => string
  onSelect: (rowId: string, columnId: string) => void
  phone: boolean
}) {
  return (
    <>
      <span className="flex flex-col items-end justify-center pr-1.5 text-right leading-tight" data-tooltip={`${row.title}\n${matchesText(row.matches)}`}>
        <span className="text-[12px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:text-[11px]">{phone ? row.short : row.label}</span>
        {phone ? null : <span className="text-[11px] tabular-nums text-[var(--kv-text-subtle)]">{matchesText(row.matches)}</span>}
      </span>
      {columns.map((column) => {
        const cell = cellOf(row.id, column.id)
        if (!cell || cell.matches === 0) {
          return <span key={column.id} aria-hidden className="h-12 rounded-md border border-dashed border-[var(--kv-chart-grid)] max-md:h-11" />
        }
        const ppm = (3 * cell.wins + cell.draws) / cell.matches
        const words = [
          `${row.label} lat · ${where(column)}`,
          `${decimal(ppm, 2)} pkt na mecz — ${matchesText(cell.matches)}: ${cell.wins}-${cell.draws}-${cell.losses} (Z-R-P)`,
          `Zwycięstwa: ${Math.round((cell.wins / cell.matches) * 100)}% · bramki ${cell.scored}:${cell.conceded}`,
          `Średni wiek 1. składu: ${decimal(cell.ageDays / cell.matches / DAYS_PER_YEAR, 1)} l.`,
        ]
        return (
          <button
            key={column.id}
            type="button"
            onClick={() => onSelect(row.id, column.id)}
            className="flex h-12 flex-col items-center justify-center rounded-md leading-tight text-[var(--kv-text)] transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)] max-md:h-11"
            style={{ background: cellColor(ppm) }}
            data-tooltip={words.join('\n')}
            aria-label={`${words.join('. ')}. Pokaż mecze w tabeli`}
          >
            <span className="text-[14px] font-bold tabular-nums max-md:text-[12px]">{decimal(ppm, phone ? 1 : 2)}</span>
            <span className="text-[11px] font-semibold tabular-nums opacity-75 max-md:text-[10px]">{formatNumber(cell.matches)}</span>
          </button>
        )
      })}
    </>
  )
}

function Legend() {
  return (
    <span className="inline-flex items-center gap-2 text-[12px] font-semibold text-[var(--kv-text-muted)]" data-tooltip="Kolor pola — średnia punktów na mecz na stałej skali: 0 (same porażki) — 1,5 (połowa skali) — 3 (same zwycięstwa)">
      <span className="tabular-nums">0 pkt</span>
      <span aria-hidden className="inline-flex h-2.5 overflow-hidden rounded-[3px]">
        {LEGEND_STEPS.map((step) => <span key={step} className="inline-block h-full w-2.5" style={{ background: cellColor(step) }} />)}
      </span>
      <span className="tabular-nums">3 pkt na mecz</span>
    </span>
  )
}
