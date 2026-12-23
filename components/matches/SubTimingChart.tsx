'use client'

// „Kiedy Polska zmienia” (Mecze → Skład → Zmiennicy → Wg minut, wykres; 2026-12-22, propozycja zaakceptowana przez
// użytkownika): siatka przedziały minut × wynik w chwili zmiany (Polska prowadziła / remis / przegrywała). Kolumna = 100%
// zmian Polski przy tym wyniku — widać, czy przy stracie trener zmienia wcześniej niż przy prowadzeniu. Kolor kolumny jak
// wynik (siatka wyników w Wynikach), mocniejszy = większa część; liczby zmian w dymkach. Kliknięcie — przedział w tabeli.

import { formatNumber, pluralPl } from '@/lib/public/format'
import type { ResultState } from '@/lib/public/matches/results'

export type SubTimingRow = { id: string; label: string; title: string; counts: Record<ResultState, number> }

const FRAME_CLASS = 'kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-3 pt-2 sm:px-3'
const STATES: ReadonlyArray<{ state: ResultState; label: string; short: string; when: string; color: string; ink: string }> = [
  { state: 'lead', label: 'Polska prowadziła', short: 'Prowadziła', when: ', gdy prowadziła', color: 'var(--kv-chart-win)', ink: 'var(--kv-chart-win-ink)' },
  { state: 'draw', label: 'Remis', short: 'Remis', when: ' przy remisie', color: 'var(--kv-chart-draw)', ink: 'var(--kv-chart-draw-ink)' },
  { state: 'trail', label: 'Polska przegrywała', short: 'Przegrywała', when: ', gdy przegrywała', color: 'var(--kv-chart-loss)', ink: 'var(--kv-chart-loss-ink)' },
]
const SUB_WORDS = ['zmiana', 'zmiany', 'zmian'] as const
const subsText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...SUB_WORDS)}`

export default function SubTimingChart({ title, rows, onSelect }: { title: string; rows: readonly SubTimingRow[]; onSelect: (id: string) => void }) {
  const totals = Object.fromEntries(STATES.map(({ state }) => [state, rows.reduce((sum, row) => sum + row.counts[state], 0)])) as Record<ResultState, number>
  const shareOf = (row: SubTimingRow, state: ResultState) => (totals[state] > 0 ? row.counts[state] / totals[state] : 0)
  const maxShare = Math.max(0.01, ...rows.flatMap((row) => STATES.map(({ state }) => shareOf(row, state))))
  if (STATES.every(({ state }) => totals[state] === 0)) {
    return (
      <div className={FRAME_CLASS}>
        <div className="flex h-32 items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak zmian Polski w zakresie filtrów</div>
      </div>
    )
  }
  return (
    <div className={FRAME_CLASS}>
      <div className="px-1 pb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</div>
      <div className="flex justify-center">
        <div className="grid w-full max-w-[36rem] grid-cols-[5.5rem_repeat(3,minmax(0,1fr))] gap-[3px] max-md:grid-cols-[4rem_repeat(3,minmax(0,1fr))]" role="group" aria-label={title}>
          <span />
          {STATES.map((item) => (
            <span key={item.state} className="flex flex-col items-center pb-1 text-center" data-tooltip={`Zmiany Polski${item.when}: ${subsText(totals[item.state])} (kolumna = 100%)`}>
              <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[var(--kv-text)]">
                <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: item.color }} />
                <span className="max-md:hidden">{item.label}</span>
                <span className="md:hidden">{item.short}</span>
              </span>
              <span className="text-[11px] font-semibold tabular-nums text-[var(--kv-text-muted)]">{subsText(totals[item.state])}</span>
            </span>
          ))}
          {rows.map((row) => (
            <Row key={row.id} row={row} totals={totals} maxShare={maxShare} onSelect={onSelect} />
          ))}
        </div>
      </div>
      <div className="px-1 pt-2 text-[12px] text-[var(--kv-text-subtle)]">
        W każdej kolumnie — jak rozkładały się w czasie meczu zmiany Polski przy tym wyniku (wynik w chwili zmiany; kolumna = 100%). Im mocniejszy kolor, tym większa część zmian. Kliknij pole, aby zobaczyć mecze z tego przedziału w tabeli.
      </div>
    </div>
  )
}

function Row({ row, totals, maxShare, onSelect }: { row: SubTimingRow; totals: Record<ResultState, number>; maxShare: number; onSelect: (id: string) => void }) {
  return (
    <>
      <span className="flex items-center justify-end pr-1.5 text-[12px] font-semibold tabular-nums text-[var(--kv-text-muted)]" data-tooltip={row.title}>{row.label}</span>
      {STATES.map((item) => {
        const count = row.counts[item.state]
        if (count === 0) return <span key={item.state} aria-hidden className="h-9 rounded-md border border-dashed border-[var(--kv-chart-grid)]" />
        const share = totals[item.state] > 0 ? count / totals[item.state] : 0
        const percent = Math.round(share * 100)
        const strength = Math.round(12 + 78 * (share / maxShare))
        const words = `${row.label}: ${subsText(count)} Polski${item.when} — ${percent < 1 ? '<1' : percent}% jej zmian${item.when}`
        return (
          <button
            key={item.state}
            type="button"
            onClick={() => onSelect(row.id)}
            className="flex h-9 items-center justify-center rounded-md text-[14px] font-bold tabular-nums transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
            style={{ background: `color-mix(in srgb, ${item.color} ${strength}%, transparent)`, color: strength >= 55 ? item.ink : 'var(--kv-text)' }}
            data-tooltip={words}
            aria-label={`${words}. Pokaż mecze w tabeli`}
          >
            {percent < 1 ? '<1' : percent}%
          </button>
        )
      })}
    </>
  )
}
