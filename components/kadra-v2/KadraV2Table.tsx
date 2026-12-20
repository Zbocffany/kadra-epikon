'use client'

// Wspólne elementy tabel kart Kadra V2 (Trenerzy, Sędziowie i kolejne listy osób):
// kolumny o stałej szerokości z kreskami (nagłówek i wiersze mają kreski w tych samych miejscach),
// nagłówki z sortowaniem dwustanowym, wynik meczu z flagami, ramka tabeli z „Pokaż więcej”.

import { Fragment } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import CountryFlag from '@/components/CountryFlag'
import { KvDivider } from '@/components/kadra-v2/KadraV2Parts'
import { KvShowMore } from '@/components/kadra-v2/KadraV2Layout'
import { FILTER_SELECT_CLASS } from '@/components/kadra-v2/KadraV2Filters'
import { infoTooltip, useKvFilterCount, type KvFilterDependence } from '@/components/kadra-v2/KadraV2Tooltip'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { formatNumber, pluralPl } from '@/lib/public/format'

export type KvSortDir = 'asc' | 'desc'
export type KvTone = 'win' | 'draw' | 'loss'
// sortable: false = nagłówek bez sortowania (np. bilans kadencji w zakładce Kadencje).
// filters: czy wartości zależą od filtrów (druga linia dymka z opisem; brak = bez tej linii).
export type KvColumn = { key: string; label: string; title: string; width: string; tone?: KvTone; sortable?: boolean; filters?: KvFilterDependence }

export const KV_TONE_CLASS: Record<KvTone, string> = {
  win: 'text-[var(--kv-win)]',
  draw: 'text-[var(--kv-draw)]',
  loss: 'text-[var(--kv-loss)]',
}

// Kolumny bilansu i bramek — te same szerokości na każdej karcie.
export const KV_BALANCE_COLUMNS: KvColumn[] = [
  { key: 'matches', label: 'Mecze', title: 'Liczba meczów', width: '4rem', filters: 'applied' },
  { key: 'wins', label: 'Z', title: 'Zwycięstwa', width: '2.75rem', tone: 'win', filters: 'applied' },
  { key: 'draws', label: 'R', title: 'Remisy (także mecze rozstrzygnięte w karnych)', width: '2.75rem', tone: 'draw', filters: 'applied' },
  { key: 'losses', label: 'P', title: 'Porażki', width: '2.75rem', tone: 'loss', filters: 'applied' },
]
export const KV_GOAL_COLUMNS: KvColumn[] = [
  { key: 'scored', label: '+', title: 'Bramki zdobyte', width: '2.75rem', filters: 'applied' },
  { key: 'conceded', label: '−', title: 'Bramki stracone', width: '2.75rem', filters: 'applied' },
  { key: 'diff', label: '+/−', title: 'Różnica bramek', width: '2.75rem', filters: 'applied' },
]
// Punkty na mecz (Trenerzy, Kraje): 3 za zwycięstwo, 1 za remis; karne = remis.
export const KV_POINTS_COLUMNS: KvColumn[] = [
  { key: 'ppm', label: 'na mecz', title: 'Średnia punktów na mecz (3 za zwycięstwo, 1 za remis)', width: '4.25rem', filters: 'applied' },
]

export function formatPointsPerMatch(value: number | null): string {
  return value === null ? '–' : value.toFixed(2).replace('.', ',')
}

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

// ---------------------------------------------------------------------------
// Belka nagłówkowa tabeli — wzór od 2026-11-29 (wdrażany karta po karcie, pierwsza: Piłkarze)
// ---------------------------------------------------------------------------

// Wysokość belki nagłówkowej — ta sama na każdej karcie i zakładce (telefon 44 px, komputer 56 px),
// żeby przełączenie zakładki nie zmieniało układu. Treść belki: `items-end` + `pb-2`.
export const KV_HEAD_HEIGHT = 'h-11 md:h-14'

export type KvHeadColumn = {
  key: string
  label: string
  title: string
  icon?: ReactNode
  // Stała szerokość kolumny; bez niej kolumny dzielą szerokość grupy po równo.
  width?: string
  tone?: KvTone
  sortable?: boolean
  filters?: KvFilterDependence
}

// Grupa kolumn w belce nagłówkowej: podpis grupy małą linijką (tylko na komputerze; miejsce zarezerwowane także
// bez podpisu), pod nim kolumny w jednej linii — bez ramek, oddzielone kreskami jak w wierszach, ikona obok napisu,
// aktywna kolumna na zielono ze strzałką. Kliknięcie kolumny sortuje.
export function KvHeadGroup({
  label,
  columns,
  activeKey,
  dir,
  onSort,
  className = '',
  sortHint = false,
}: {
  label?: string
  columns: KvHeadColumn[]
  activeKey: string | null
  dir: KvSortDir
  onSort: (key: string) => void
  className?: string
  // Telefon: przy nieaktywnych kolumnach znak „można sortować” (na dotyku nie ma podświetlenia pod kursorem).
  sortHint?: boolean
}) {
  const filterCount = useKvFilterCount()
  return (
    <div className={`flex min-w-0 flex-col ${className}`}>
      <span className="mb-1 h-4 truncate text-center text-[11px] font-bold uppercase leading-4 tracking-wider text-[var(--kv-text-subtle)] max-md:hidden">
        {label ?? ''}
      </span>
      <div className="flex items-center">
        {columns.map((column, index) => {
          const isActive = activeKey === column.key
          const color = isActive ? 'text-[var(--kv-green-bright)]' : column.tone ? KV_TONE_CLASS[column.tone] : 'text-[var(--kv-text-muted)]'
          const box = `${column.width ? 'shrink-0' : 'min-w-0 flex-1'} inline-flex items-center justify-center gap-1 rounded-md ${sortHint ? 'px-0.5' : 'px-1'} py-0.5 ${color}`
          // Rozmiar na spanie: globalne `button { font: inherit }` nadpisuje klasy tekstu na <button>.
          const content = (
            <>
              {column.icon}
              <span className="whitespace-nowrap text-[12px] font-semibold">{column.label}</span>
              {isActive ? (
                <span className="text-[9px] leading-none">{dir === 'asc' ? '▲' : '▼'}</span>
              ) : sortHint && column.sortable !== false ? (
                <KvSortHintIcon />
              ) : null}
            </>
          )
          return (
            <Fragment key={column.key}>
              {index > 0 ? <KvDivider className="h-4 self-center" /> : null}
              {column.sortable === false ? (
                <span {...infoTooltip(column.title, column.filters, filterCount)} style={column.width ? { width: column.width } : undefined} className={box}>
                  {content}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onSort(column.key)}
                  {...infoTooltip(column.title, column.filters, filterCount)}
                  aria-label={`${column.label}: ${column.title}`}
                  aria-pressed={isActive}
                  style={column.width ? { width: column.width } : undefined}
                  className={`${box} transition-colors hover:bg-[var(--kv-row-bg-hover)]`}
                >
                  {content}
                </button>
              )}
            </Fragment>
          )
        })}
      </div>
    </div>
  )
}

// Liczba pozycji na liście w belce nagłówkowej — nad kolumną nazw, na każdej karcie i zakładce; rzeczownik mówi, czym
// jest wiersz („358 sędziów”, „71 krajów”, „24 kadencje”, „412 występów”). Wymiary jak napisy kolumn w KvHeadGroup
// (12 px, ta sama interlinia, dół belki), więc stoi z nimi w jednej linii — do 2026-12-08 miała 13 px i wypadała
// ok. 2 px wyżej. `children` — dopisek za liczbą (np. „+ 1 zastępstwo” w zakładce Kadencje Trenerów).
// className: belka o innym układzie (Debiuty: przyciski 13 px wyśrodkowane w wierszu siatki) podaje własne wymiary.
export function KvHeadCount({
  count,
  words,
  children,
  className = 'min-w-0 self-end truncate pb-0.5 text-[12px]',
}: {
  count: number
  words: readonly [one: string, few: string, many: string]
  children?: ReactNode
  className?: string
}) {
  return (
    <span className={`font-semibold text-[var(--kv-text-muted)] ${className}`}>
      {formatNumber(count)} {pluralPl(count, ...words)}
      {children}
    </span>
  )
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
  const filterCount = useKvFilterCount()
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
                <span {...infoTooltip(column.title, column.filters, filterCount)} style={{ width: column.width }} className={`py-1 text-center font-semibold ${column.tone ? KV_TONE_CLASS[column.tone] : 'text-[var(--kv-text-muted)]'}`}>
                  <span className="whitespace-nowrap text-[13px]">{column.label}</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onSort(column.key)}
                  {...infoTooltip(column.title, column.filters, filterCount)}
                  aria-label={`${column.label}: ${column.title}`}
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
  filters,
}: {
  label: string
  title: string
  active: boolean
  dir: KvSortDir
  onClick: () => void
  className?: string
  filters?: KvFilterDependence
}) {
  const filterCount = useKvFilterCount()
  return (
    <button
      type="button"
      onClick={onClick}
      {...infoTooltip(title, filters, filterCount)}
      aria-label={`${label}: ${title}`}
      aria-pressed={active}
      className={`self-center rounded-md px-1 py-0.5 font-bold transition-colors hover:bg-[var(--kv-row-bg-hover)] ${active ? 'text-[var(--kv-green-bright)]' : 'text-[var(--kv-text-muted)]'} ${className}`}
    >
      <span className="whitespace-nowrap text-[13px]">{label}{sortArrow(active, dir)}</span>
    </button>
  )
}

// Nagłówek kolumny bez sortowania.
export function KvStaticHeader({ label, title, className = 'text-center', filters }: { label: string; title: string; className?: string; filters?: KvFilterDependence }) {
  const filterCount = useKvFilterCount()
  return (
    <span className={`self-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] ${className}`} {...infoTooltip(title, filters, filterCount)}>
      {label}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Telefon (poniżej md = 768 px): kolumny priorytetowe zamiast przewijania w bok
// ---------------------------------------------------------------------------

// Znak „można sortować” (dwa trójkąty) — nieaktywne kolumny na telefonie; aktywna ma ▲ / ▼.
export function KvSortHintIcon() {
  return (
    <svg viewBox="0 0 8 12" aria-hidden="true" className="h-[10px] w-[7px] shrink-0 opacity-60">
      <path d="M4 0.5 7.5 4.5H0.5zM4 11.5 0.5 7.5h7z" fill="currentColor" />
    </svg>
  )
}

// Siatka z osobnym układem na telefon: style z kvGridStyle(komputer, telefon) + ta klasa.
// Komórki tylko na komputer: `max-md:hidden`, tylko na telefon: `md:hidden`.
export const KV_RESPONSIVE_GRID = 'grid [grid-template-columns:var(--kv-grid-m)] md:[grid-template-columns:var(--kv-grid)]'

export function kvGridStyle(desktop: string, mobile: string): CSSProperties {
  return { '--kv-grid': desktop, '--kv-grid-m': mobile } as CSSProperties
}

// Opis kolejności na przycisku kierunku — słowami pasującymi do statystyki (▼ = malejąco, ▲ = rosnąco).
export type KvOrderLabels = { desc: string; asc: string }
export const KV_ORDER_COUNT: KvOrderLabels = { desc: 'najwięcej', asc: 'najmniej' }
export const KV_ORDER_DATE: KvOrderLabels = { desc: 'najnowsze', asc: 'najstarsze' }
export const KV_ORDER_AGE: KvOrderLabels = { desc: 'najstarsi', asc: 'najmłodsi' }

// order: opis kolejności tej statystyki (domyślnie KV_ORDER_COUNT — liczby). fixed: statystyka sortowana tylko w jedną
// stronę (np. Frekwencja → Rekord / Najmniej) — bez przycisku kolejności.
export type KvMobileSortOption<K extends string> = { key: K; label: string; order?: KvOrderLabels; fixed?: boolean }

// Telefon: „Według” (do 2026-12-08 „Pokaż” — ta nazwa przeszła na pasek widoków) — wybór statystyki z listy (wszystkie
// kolumny z wersji na komputer); według niej ułożona jest lista, a jeśli nie jest kolumną stałą — pojawia się
// w kolumnie zmiennej. Przycisk obok pokazuje i zmienia kolejność (słowami). Nagłówki kolumn sortują tak samo (skrót).
// Na komputerze ukryte.
export function KvMobileSort<K extends string>({
  options,
  active,
  dir,
  onSelect,
  onToggleDir,
}: {
  options: KvMobileSortOption<K>[]
  active: K
  dir: KvSortDir
  onSelect: (key: K) => void
  onToggleDir: () => void
}) {
  const activeOption = options.find((option) => option.key === active)
  const order = activeOption?.order ?? KV_ORDER_COUNT
  const current = dir === 'asc' ? `▲ ${order.asc}` : `▼ ${order.desc}`
  const other = dir === 'asc' ? order.desc : order.asc
  return (
    <div className="mb-2 flex items-center gap-2 md:hidden">
      <label className="flex min-w-0 flex-1 items-center gap-2 text-[13px] font-semibold text-[var(--kv-text-muted)]">
        <span className="shrink-0">Według</span>
        <select value={active} onChange={(event) => onSelect(event.target.value as K)} className={`${FILTER_SELECT_CLASS} min-w-0 py-1.5`}>
          {options.map((option) => (
            <option key={option.key} value={option.key}>{option.label}</option>
          ))}
        </select>
      </label>
      {activeOption?.fixed ? null : (
        <button
          type="button"
          onClick={onToggleDir}
          aria-label={`Kolejność: ${current.slice(2)} — zmień na: ${other}`}
          className="kv-chip shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-semibold"
        >
          {current}
        </button>
      )}
    </div>
  )
}

// Liczba w pierwszej kolumnie wiersza (pozycja na liście).
export function KvPosition({ index }: { index: number }) {
  return <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]" data-tooltip-info="Pozycja na liście">{index + 1}</span>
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
        data-tooltip={match.shootoutScore ? `Karne ${match.shootoutScore}` : undefined}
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
    <div className="kv-table-scroll">
      <div style={{ minWidth }}>
        <div className="kv-table-clip rounded-xl">
          {/* Nagłówek kolumn przyklejony pod paskiem karty (od 1024 px — patrz .kv-sticky-head w globals.css). */}
          <div className="kv-bar kv-sticky-head grid min-h-[72px] items-end gap-x-3 rounded-t-xl py-2 pl-3 pr-4" style={{ gridTemplateColumns: gridTemplate }}>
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
