'use client'

// Wykresy zakładki Mecze → Wyniki (2026-12-15, propozycja zaakceptowana przez użytkownika) — ładowane dopiero po
// wybraniu formy „Wykres”:
// - ResultSplitChart (Do przerwy, Pierwszy gol): jeden poziomy słupek 100% na wiersz tabeli — jak kończyły się mecze
//   (zwycięstwa / remisy / porażki; karne = remis). Porównanie wierszy jednym rzutem oka („prowadzenie do przerwy —
//   81% zwycięstw, strata — 9%”). Kolory Z / R / P jak na wykresie lat (szary remis rozdziela zielony i czerwony),
//   przerwa 2 px między odcinkami; procent w odcinku, gdy się mieści, liczby — w wierszu nad słupkiem i w dymku.
// - ScoreGridChart (Wg wyniku): siatka wyników — wiersze: gole Polski, kolumny: gole rywala; w komórce liczba meczów.
//   Kolor mówi o wyniku (zielony — zwycięstwo pod przekątną, szary — remis na przekątnej, czerwony — porażka nad nią),
//   nasycenie — jak często (pierwiastek: 1:1 i 1:0 nie gaszą rzadkich wyników). Liczba jest w każdej komórce, więc
//   kolor tylko pomaga.
// Ta sama lista co tabela (filtry, szukaj). Kliknięcie słupka / komórki — tabela w tym samym widoku z rozwiniętym
// wierszem (`onSelect`).
// ResultSplitChart w Kartkach → Czerwone (2026-12-17): części wykresu (`section` — W osłabieniu, W przewadze) i dopisek
// po bilansie (`extra` — punkty zyskane / stracone).
// - ShareSplitChart (Skład → Wg doświadczenia → Przedziały w dekadach, 2026-12-22, propozycja zaakceptowana przez
//   użytkownika): ten sam poziomy słupek 100% na wiersz (dekadę), odcinki — dowolne części w stałej kolejności (przedziały
//   doświadczenia, jedna barwa od jasnej do ciemnej; kolor i kolor napisu podaje karta). Bez kliknięcia — liczby
//   w dymkach odcinków.

import { Fragment } from 'react'

import { formatNumber, pluralPl } from '@/lib/public/format'

export type ResultSplitRow = { id: string; label: string; title?: string; matches: number; wins: number; draws: number; losses: number; section?: string; extra?: string }
export type ScoreCell = { id: string; scored: number; conceded: number; matches: number; last: string | null }

const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const SEGMENTS = [
  { key: 'wins', label: 'Z', name: 'Zwycięstwa', color: 'var(--kv-chart-win)' },
  { key: 'draws', label: 'R', name: 'Remisy', color: 'var(--kv-chart-draw)' },
  { key: 'losses', label: 'P', name: 'Porażki', color: 'var(--kv-chart-loss)' },
] as const
// Procent w odcinku — od tylu procent szerokości słupka (węższy odcinek — liczba tylko w dymku).
const LABEL_MIN_SHARE = 0.09

const FRAME_CLASS = 'kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-3 pt-2 sm:px-3'

function percent(value: number, total: number): number {
  return total ? Math.round((value / total) * 100) : 0
}

function Legend({ items }: { items: ReadonlyArray<{ label: string; color: string }> }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-[var(--kv-text-muted)]">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: item.color }} />
          {item.label}
        </span>
      ))}
    </span>
  )
}

export function ResultSplitChart({ title, rows, onSelect }: { title: string; rows: readonly ResultSplitRow[]; onSelect: (id: string) => void }) {
  return (
    <div className={FRAME_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
        <Legend items={SEGMENTS.map((segment) => ({ label: segment.label, color: segment.color }))} />
      </div>
      {rows.length === 0 ? (
        <div className="flex h-32 items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak meczów w zakresie filtrów</div>
      ) : (
        <div className="flex flex-col gap-1">
          {rows.map((row, index) => (
            <Fragment key={row.id}>
              {row.section && row.section !== rows[index - 1]?.section ? (
                <div className={`px-1.5 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] ${index > 0 ? 'mt-3' : ''}`}>{row.section}</div>
              ) : null}
              <button
                type="button"
                onClick={() => onSelect(row.id)}
                className="block w-full rounded-lg px-1.5 py-2 text-left transition-colors hover:bg-[var(--kv-row-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
                aria-label={`${row.label}: ${formatNumber(row.matches)} ${pluralPl(row.matches, ...MATCH_WORDS)}, zwycięstwa ${row.wins}, remisy ${row.draws}, porażki ${row.losses}. Pokaż mecze w tabeli`}
              >
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-[15px] font-bold text-[var(--kv-text)]" data-tooltip={row.title}>{row.label}</span>
                  <span className="text-[13px] tabular-nums text-[var(--kv-text-muted)]">
                    {formatNumber(row.matches)} {pluralPl(row.matches, ...MATCH_WORDS)} · bilans{' '}
                    <span className="font-semibold text-[var(--kv-text)]">{row.wins}-{row.draws}-{row.losses}</span>
                    {row.extra ? <> · {row.extra}</> : null}
                  </span>
                </span>
                <span className="mt-1.5 flex h-7 w-full gap-[2px] overflow-hidden rounded-md">
                  {SEGMENTS.filter((segment) => row[segment.key] > 0).map((segment) => {
                    const value = row[segment.key]
                    const share = row.matches ? value / row.matches : 0
                    return (
                      <span
                        key={segment.key}
                        className="flex min-w-[3px] items-center justify-center text-[12px] font-bold tabular-nums text-white [text-shadow:0_1px_1px_rgba(0,0,0,0.45)]"
                        style={{ flexGrow: value, flexBasis: 0, background: segment.color }}
                        data-tooltip={`${segment.name}: ${value} z ${formatNumber(row.matches)} (${percent(value, row.matches)}%)`}
                      >
                        {share >= LABEL_MIN_SHARE ? `${percent(value, row.matches)}%` : ''}
                      </span>
                    )
                  })}
                </span>
              </button>
            </Fragment>
          ))}
          <div className="px-1.5 pt-1 text-[12px] text-[var(--kv-text-subtle)]">Kliknij słupek, aby zobaczyć mecze w tabeli.</div>
        </div>
      )}
    </div>
  )
}

// Części słupka (od lewej) i wiersze: `values` — liczba meczów każdej części (brak klucza = 0), `detail` — dopisek
// w wierszu nad słupkiem po liczbie meczów.
export type SharePart = { key: string; label: string; name: string; color: string; ink: string }
export type ShareSplitRow = { id: string; label: string; title?: string; total: number; values: Readonly<Record<string, number>>; detail?: string }

export function ShareSplitChart({ title, parts, rows, note }: { title: string; parts: readonly SharePart[]; rows: readonly ShareSplitRow[]; note?: string }) {
  return (
    <div className={FRAME_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
        <Legend items={parts.map((part) => ({ label: part.label, color: part.color }))} />
      </div>
      {rows.length === 0 ? (
        <div className="flex h-32 items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak meczów w zakresie filtrów</div>
      ) : (
        <div className="flex flex-col gap-1">
          {rows.map((row) => (
            <div key={row.id} className="px-1.5 py-2">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-[15px] font-bold text-[var(--kv-text)]" data-tooltip={row.title}>{row.label}</span>
                <span className="text-[13px] tabular-nums text-[var(--kv-text-muted)]">
                  {formatNumber(row.total)} {pluralPl(row.total, ...MATCH_WORDS)}
                  {row.detail ? <> · {row.detail}</> : null}
                </span>
              </span>
              <span className="mt-1.5 flex h-7 w-full gap-[2px] overflow-hidden rounded-md">
                {parts.filter((part) => (row.values[part.key] ?? 0) > 0).map((part) => {
                  const value = row.values[part.key] ?? 0
                  const share = row.total ? value / row.total : 0
                  return (
                    <span
                      key={part.key}
                      className="flex min-w-[3px] items-center justify-center text-[12px] font-bold tabular-nums"
                      style={{ flexGrow: value, flexBasis: 0, background: part.color, color: part.ink }}
                      data-tooltip={`${row.label} — ${part.name}: ${formatNumber(value)} ${pluralPl(value, ...MATCH_WORDS)} z ${formatNumber(row.total)} (${percent(value, row.total)}%)`}
                    >
                      {share >= LABEL_MIN_SHARE ? `${percent(value, row.total)}%` : ''}
                    </span>
                  )
                })}
              </span>
            </div>
          ))}
          {note ? <div className="px-1.5 pt-1 text-[12px] text-[var(--kv-text-subtle)]">{note}</div> : null}
        </div>
      )}
    </div>
  )
}

// Kolor komórki: wynik (Z / R / P) i nasycenie według liczby meczów (15–90% koloru na tle wiersza). Napis na mocnym
// kolorze — kolor z motywu (`--kv-chart-*-ink`: w jasnym motywie ciemny na szarości i czerwieni), na słabym — tekst strony.
function cellStyle(cell: ScoreCell, maxMatches: number): { background: string; color: string } {
  const outcome = cell.scored > cell.conceded ? 'win' : cell.scored < cell.conceded ? 'loss' : 'draw'
  const strength = Math.round(15 + 75 * Math.sqrt(cell.matches / maxMatches))
  return {
    background: `color-mix(in srgb, var(--kv-chart-${outcome}) ${strength}%, transparent)`,
    color: strength >= 55 ? `var(--kv-chart-${outcome}-ink)` : 'var(--kv-text)',
  }
}

export function ScoreGridChart({ cells, onSelect }: { cells: readonly ScoreCell[]; onSelect: (id: string) => void }) {
  if (cells.length === 0) {
    return (
      <div className={FRAME_CLASS}>
        <div className="flex h-32 items-center justify-center text-[14px] text-[var(--kv-text-muted)]">Brak meczów w zakresie filtrów</div>
      </div>
    )
  }
  // Siatka co najmniej 0–3 w obie strony (najczęstsze wyniki zawsze w tym samym miejscu).
  const maxFor = Math.max(3, ...cells.map((cell) => cell.scored))
  const maxAgainst = Math.max(3, ...cells.map((cell) => cell.conceded))
  const maxMatches = Math.max(1, ...cells.map((cell) => cell.matches))
  const byScore = new Map(cells.map((cell) => [`${cell.scored}:${cell.conceded}`, cell]))
  const forGoals = Array.from({ length: maxFor + 1 }, (_, index) => index)
  const againstGoals = Array.from({ length: maxAgainst + 1 }, (_, index) => index)
  const columns = `1.25rem 1.75rem repeat(${maxAgainst + 1}, minmax(0, 3.25rem))`

  return (
    <div className={FRAME_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Wyniki meczów — liczba meczów z każdym wynikiem</span>
        <Legend items={[
          { label: 'Zwycięstwo', color: 'var(--kv-chart-win)' },
          { label: 'Remis', color: 'var(--kv-chart-draw)' },
          { label: 'Porażka', color: 'var(--kv-chart-loss)' },
        ]} />
      </div>
      <div className="flex justify-center">
        <div className="grid w-full max-w-[30rem] gap-[3px]" style={{ gridTemplateColumns: columns }} role="group" aria-label="Siatka wyników: wiersze — gole Polski, kolumny — gole rywala">
          {/* Nagłówek kolumn: gole rywala. */}
          <span />
          <span />
          <span className="text-center text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]" style={{ gridColumn: `3 / span ${maxAgainst + 1}` }}>
            Gole rywala →
          </span>
          <span />
          <span />
          {againstGoals.map((goals) => (
            <span key={`a${goals}`} className="pb-0.5 text-center text-[12px] font-semibold tabular-nums text-[var(--kv-text-muted)]">{goals}</span>
          ))}
          {/* Podpis wierszy: gole Polski (pionowo, przez całą wysokość siatki). */}
          <span
            className="flex items-center justify-center text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] [writing-mode:vertical-rl]"
            style={{ gridRow: `3 / span ${maxFor + 1}` }}
          >
            Gole Polski →
          </span>
          {forGoals.map((scored) => (
            <ScoreRow key={`f${scored}`} scored={scored} againstGoals={againstGoals} byScore={byScore} maxMatches={maxMatches} onSelect={onSelect} />
          ))}
        </div>
      </div>
      <div className="px-1 pt-2 text-[12px] text-[var(--kv-text-subtle)]">
        Na przekątnej remisy, pod nią zwycięstwa, nad nią porażki; im mocniejszy kolor, tym częstszy wynik. Kliknij wynik, aby zobaczyć mecze w tabeli.
      </div>
    </div>
  )
}

function ScoreRow({
  scored,
  againstGoals,
  byScore,
  maxMatches,
  onSelect,
}: {
  scored: number
  againstGoals: readonly number[]
  byScore: ReadonlyMap<string, ScoreCell>
  maxMatches: number
  onSelect: (id: string) => void
}) {
  return (
    <>
      <span className="flex items-center justify-end pr-1 text-[12px] font-semibold tabular-nums text-[var(--kv-text-muted)]">{scored}</span>
      {againstGoals.map((conceded) => {
        const cell = byScore.get(`${scored}:${conceded}`)
        if (!cell || cell.matches === 0) {
          return <span key={conceded} aria-hidden className="aspect-[4/3] rounded-md border border-dashed border-[var(--kv-chart-grid)]" />
        }
        const words = `${formatNumber(cell.matches)} ${pluralPl(cell.matches, ...MATCH_WORDS)}`
        return (
          <button
            key={conceded}
            type="button"
            onClick={() => onSelect(cell.id)}
            className="flex aspect-[4/3] items-center justify-center rounded-md text-[14px] font-bold tabular-nums transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
            style={cellStyle(cell, maxMatches)}
            data-tooltip={`${scored}:${conceded} — ${words}${cell.last ? `; ostatni raz: ${cell.last}` : ''}`}
            aria-label={`Wynik ${scored}:${conceded} — ${words}. Pokaż mecze w tabeli`}
          >
            {cell.matches}
          </button>
        )
      })}
    </>
  )
}
