'use client'

// Wspólne elementy tabel kart Kadra V2 (Trenerzy, Sędziowie i kolejne listy osób):
// kolumny o stałej szerokości z kreskami (nagłówek i wiersze mają kreski w tych samych miejscach),
// nagłówki z sortowaniem dwustanowym, wynik meczu z flagami, ramka tabeli z „Pokaż więcej”.

import { Fragment } from 'react'
import type { ReactNode } from 'react'
import CountryFlag from '@/components/CountryFlag'
import { KvDivider } from '@/components/kadra-v2/KadraV2Parts'
import { KvShowMore } from '@/components/kadra-v2/KadraV2Layout'
import type { PublicMatch } from '@/lib/public/matches/catalog'

export type KvSortDir = 'asc' | 'desc'
export type KvTone = 'win' | 'draw' | 'loss'
// sortable: false = nagłówek bez sortowania (np. bilans kadencji w Chronologii).
export type KvColumn = { key: string; label: string; title: string; width: string; tone?: KvTone; sortable?: boolean }

export const KV_TONE_CLASS: Record<KvTone, string> = {
  win: 'text-[var(--kv-win)]',
  draw: 'text-[var(--kv-draw)]',
  loss: 'text-[var(--kv-loss)]',
}

// Kolumny bilansu i bramek — te same szerokości na każdej karcie.
export const KV_BALANCE_COLUMNS: KvColumn[] = [
  { key: 'matches', label: 'Mecze', title: 'Liczba meczów', width: '4rem' },
  { key: 'wins', label: 'Z', title: 'Zwycięstwa', width: '2.75rem', tone: 'win' },
  { key: 'draws', label: 'R', title: 'Remisy (także mecze rozstrzygnięte w karnych)', width: '2.75rem', tone: 'draw' },
  { key: 'losses', label: 'P', title: 'Porażki', width: '2.75rem', tone: 'loss' },
]
export const KV_GOAL_COLUMNS: KvColumn[] = [
  { key: 'scored', label: '+', title: 'Bramki zdobyte', width: '2.75rem' },
  { key: 'conceded', label: '−', title: 'Bramki stracone', width: '2.75rem' },
  { key: 'diff', label: '+/−', title: 'Różnica bramek', width: '2.75rem' },
]

// Wartości w kolumnach o stałej szerokości, oddzielone kreskami jak w nagłówku
// (przezroczysta ramka = ta sama szerokość co obramowana grupa w nagłówku).
export function KvStatCells({ columns, values, activeKey }: { columns: KvColumn[]; values: ReactNode[]; activeKey: string | null }) {
  return (
    <span className="flex items-center rounded-lg border border-transparent text-[16px] tabular-nums">
      {columns.map((column, index) => (
        <Fragment key={column.key}>
          {index > 0 ? <KvDivider className="h-5" /> : null}
          <span
            className={`text-center ${activeKey === column.key ? 'font-bold' : 'font-semibold'} ${column.tone ? KV_TONE_CLASS[column.tone] : activeKey === column.key ? '' : 'text-[var(--kv-text-muted)]'}`}
            style={{ width: column.width }}
          >
            {values[index]}
          </span>
        </Fragment>
      ))}
    </span>
  )
}

export function KvDiffValue({ value }: { value: number }) {
  const color = value > 0 ? 'text-[var(--kv-win)]' : value < 0 ? 'text-[var(--kv-loss)]' : 'text-[var(--kv-text-muted)]'
  return <span className={color}>{value > 0 ? `+${value}` : value}</span>
}

function sortArrow(active: boolean, dir: KvSortDir): string {
  return active ? (dir === 'asc' ? ' ▲' : ' ▼') : ''
}

// Grupa kolumn w nagłówku (np. Bilans: Mecze | Z | R | P) — kliknięcie kolumny sortuje.
export function KvSortHeaderGroup({
  label,
  columns,
  activeKey,
  dir,
  onSort,
}: {
  label: string
  columns: KvColumn[]
  activeKey: string | null
  dir: KvSortDir
  onSort: (key: string) => void
}) {
  return (
    <div className="flex flex-col items-stretch">
      <span className="mb-1 text-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{label}</span>
      <div className="kv-chip flex items-stretch rounded-lg">
        {columns.map((column, index) => {
          const isActive = activeKey === column.key
          return (
            <Fragment key={column.key}>
              {index > 0 ? <KvDivider className="h-auto self-stretch" /> : null}
              {column.sortable === false ? (
                <span title={column.title} style={{ width: column.width }} className={`py-1 text-center font-semibold ${column.tone ? KV_TONE_CLASS[column.tone] : 'text-[var(--kv-text-muted)]'}`}>
                  <span className="whitespace-nowrap text-[13px]">{column.label}</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onSort(column.key)}
                  title={`${column.title} — sortuj`}
                  aria-pressed={isActive}
                  style={{ width: column.width }}
                  className={`rounded-lg py-1 text-center font-semibold transition-colors hover:bg-[var(--kv-row-bg-hover)] ${isActive ? 'text-[var(--kv-green-bright)]' : column.tone ? KV_TONE_CLASS[column.tone] : 'text-[var(--kv-text-muted)]'}`}
                >
                  <span className="whitespace-nowrap text-[13px]">{column.label}{sortArrow(isActive, dir)}</span>
                </button>
              )}
            </Fragment>
          )
        })}
      </div>
    </div>
  )
}

// Pojedynczy nagłówek tekstowy z sortowaniem (np. Nr, Okres, Dni, Data).
export function KvSortButton({
  label,
  title,
  active,
  dir,
  onClick,
  className = '',
}: {
  label: string
  title: string
  active: boolean
  dir: KvSortDir
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${title} — sortuj`}
      aria-pressed={active}
      className={`self-center rounded-md px-1 py-0.5 font-bold transition-colors hover:bg-[var(--kv-row-bg-hover)] ${active ? 'text-[var(--kv-green-bright)]' : 'text-[var(--kv-text-muted)]'} ${className}`}
    >
      <span className="whitespace-nowrap text-[13px]">{label}{sortArrow(active, dir)}</span>
    </button>
  )
}

// Nagłówek kolumny bez sortowania.
export function KvStaticHeader({ label, title, className = 'text-center' }: { label: string; title: string; className?: string }) {
  return (
    <span className={`self-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] ${className}`} title={title}>
      {label}
    </span>
  )
}

// Liczba w pierwszej kolumnie wiersza (pozycja na liście).
export function KvPosition({ index }: { index: number }) {
  return <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]" title="Pozycja na liście">{index + 1}</span>
}

// Zwarty znaczek przy nazwisku (szczegóły w dymku `data-tooltip`).
export function KvBadge({ children, tooltip, className = 'text-[var(--kv-text-muted)]' }: { children: ReactNode; tooltip: string; className?: string }) {
  return (
    <span data-tooltip={tooltip} className={`kv-chip inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded px-1 text-[11px] font-black leading-none ${className}`}>
      {children}
    </span>
  )
}

const FLAG_CLASS = 'h-[18px] w-[27px] ring-1 ring-neutral-500/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_1px_rgba(0,0,0,0.6),0_1px_2px_rgba(0,0,0,0.7),0_4px_8px_rgba(0,0,0,0.45)]'

// Wynik z flagami; ramka: zwycięstwo / porażka z perspektywy wskazanej drużyny (`outcome`).
export function KvScoreWithFlags({ match, outcome }: { match: PublicMatch; outcome: 'W' | 'D' | 'L' | null }) {
  const borderColor = outcome === 'W' ? 'var(--kv-win)' : outcome === 'L' ? 'var(--kv-loss)' : 'var(--kv-chip-border)'
  return (
    <span className="inline-flex items-center gap-3">
      <CountryFlag fifaCode={match.homeFifa} countryName={match.homeTeamName} glossy className={FLAG_CLASS} />
      <span
        className="inline-flex min-w-[3rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-2 py-0.5 text-[14px] font-bold tabular-nums"
        style={{ borderColor }}
        title={match.shootoutScore ? `Karne ${match.shootoutScore}` : undefined}
      >
        {match.finalScore ?? '–'}
      </span>
      <CountryFlag fifaCode={match.awayFifa} countryName={match.awayTeamName} glossy className={FLAG_CLASS} />
    </span>
  )
}

// Tabela listy: belka nagłówków (siatka `gridTemplate`) + wiersze + „Pokaż więcej”.
export function KvTable({
  gridTemplate,
  minWidth,
  header,
  children,
  remaining,
  onShowMore,
}: {
  gridTemplate: string
  minWidth: string
  header: ReactNode
  children: ReactNode
  remaining: number
  onShowMore: () => void
}) {
  return (
    <div className="overflow-x-auto">
      <div style={{ minWidth }}>
        <div className="overflow-hidden rounded-xl">
          <div className="kv-bar grid min-h-[72px] items-end gap-x-3 rounded-t-xl py-2 pl-3 pr-4" style={{ gridTemplateColumns: gridTemplate }}>
            {header}
          </div>
          <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">{children}</div>
        </div>
        <KvShowMore remaining={remaining} onClick={onShowMore} />
      </div>
    </div>
  )
}

// Rozwinięta zawartość wiersza (np. mecze osoby): wcięta i lekko ciemniejsza niż wiersze listy (jak na karcie Piłkarze).
export function KvExpandedRows({ children }: { children: ReactNode }) {
  return (
    <div
      className="border-t border-[var(--kv-row-border)] pl-8 [&_.kv-row]:bg-transparent! [&_.kv-row:hover]:bg-[var(--kv-row-bg-hover)]!"
      style={{ backgroundColor: 'var(--kv-row-bg)', backgroundImage: 'linear-gradient(var(--kv-marked-shade), var(--kv-marked-shade))' }}
    >
      {children}
    </div>
  )
}
