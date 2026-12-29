'use client'

// Wspólne części karty Rywale (PublicCountriesV2 — zakładka Ogólne, RivalGoalsTab — zakładka Bramki): nazwa rywala,
// wynik meczu z flagami, ramka tabeli, nazwa grupy konfederacji, progi „>1” / „>5” i drobne teksty.

import type { CSSProperties, ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { KvShowMore } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron } from '@/components/kadra-v2/KadraV2Expand'
import { KV_HEAD_HEIGHT, KV_RESPONSIVE_GRID, type KvSortDir } from '@/components/kadra-v2/KadraV2Table'
import { formatDate } from '@/lib/matches/display'
import { FEDERATION_OPTIONS } from '@/lib/public/filters/matchFilters'
import { outcomeForSide, scoreTooltip, type PublicMatch } from '@/lib/public/matches/catalog'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import type { CountryRow } from '@/lib/public/countries/countries'

export const RIVAL_WORDS = ['rywal', 'rywale', 'rywali'] as const
export const FEDERATION_WORDS = ['konfederacja', 'konfederacje', 'konfederacji'] as const
export const RIVAL_ROW_CLASS = `kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4`

// Próg meczów z rywalem (pola wyboru „>1” / „>5” — jedno wyklucza drugie; łączą się z każdym widokiem).
export type MinMatches = 'all' | 'gt1' | 'gt5'

export function readMinMatches(value: string | null): MinMatches {
  return value === '5' ? 'gt5' : value === '1' ? 'gt1' : 'all'
}

export function writeMinMatches(params: URLSearchParams, min: MinMatches) {
  if (min !== 'all') params.set('min', min === 'gt5' ? '5' : '1')
}

export function passesMin(matches: number, min: MinMatches): boolean {
  return min === 'gt5' ? matches > 5 : min === 'gt1' ? matches > 1 : true
}

export function matchesText(count: number): string {
  return `${formatNumber(count)} ${pluralPl(count, 'mecz', 'mecze', 'meczów')}`
}

export function percent(share: number): string {
  return `${Math.round(share * 100)}%`
}

export function datesText(first: PublicMatch, last: PublicMatch): string {
  return first.idx === last.idx ? formatDate(first.date) : `${formatDate(first.date)} – ${formatDate(last.date)}`
}

// Brak wartości zawsze na końcu, niezależnie od kierunku.
export function compareNullable(a: number | null, b: number | null, dir: KvSortDir): number {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return dir === 'asc' ? a - b : b - a
}

// Wyszukiwanie po nazwie rywala i dawnych państw (np. „ZSRR” znajduje wiersz Rosji).
export function rowMatchesQuery(row: CountryRow, query: string): boolean {
  return !query || normalizeText(row.name).includes(query) || row.predecessors.some((name) => normalizeText(name).includes(query))
}

export type Period = { text: string; title: string }

// Okres przy nazwie: lata meczów z rywalem (wg filtrów); dymek — dokładne daty.
export function periodOf(row: CountryRow, scope: string): Period {
  const first = row.matches[0]
  const last = row.matches[row.matches.length - 1]
  return {
    text: formatYearRange(row.stats.fromYear, row.stats.toYear),
    title: `${row.matches.length === 1 ? 'Mecz' : 'Pierwszy i ostatni mecz'} z rywalem (${scope}):\n${datesText(first, last)}`,
  }
}

// Wynik z flagami (z dnia meczu); ramka: zwycięstwo / porażka Polski. Telefon: sam wynik.
export function MatchScore({ match }: { match: PublicMatch }) {
  const outcome = outcomeForSide(match, match.polandSide)
  const borderColor = outcome === 'W' ? 'var(--kv-win)' : outcome === 'L' ? 'var(--kv-loss)' : 'var(--kv-chip-border)'
  const flagClass = 'h-[18px] w-[27px] ring-1 ring-neutral-500/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_1px_rgba(0,0,0,0.6),0_1px_2px_rgba(0,0,0,0.7),0_4px_8px_rgba(0,0,0,0.45)] max-md:hidden'
  return (
    <span className="inline-flex items-center gap-1.5 md:gap-3">
      <CountryFlag fifaCode={match.homeFifa} countryName={match.homeTeamName} glossy className={flagClass} />
      <span
        className="inline-flex min-w-[2.75rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-1.5 py-0.5 text-[14px] font-bold tabular-nums md:min-w-[3rem] md:px-2"
        style={{ borderColor }}
        data-tooltip={scoreTooltip(match)}
      >
        {match.finalScore ?? '–'}
      </span>
      <CountryFlag fifaCode={match.awayFifa} countryName={match.awayTeamName} glossy className={flagClass} />
    </span>
  )
}

// Nazwa rywala: flaga (obecna), nazwa (odnośnik do strony rywala; nigdy w dwóch linijkach), „w tym …” — dawne państwa
// (komputer; dymek z latami; przy braku miejsca ucina się dopisek, nazwa zostaje cała — nazwy rywali z dawnymi
// państwami są krótkie), okres w nawiasie (komputer) i strzałka rozwinięcia.
export function RivalName({ row, open, period, tooltip }: { row: CountryRow; open: boolean; period: Period | null; tooltip?: string }) {
  const former = row.parts.filter((part) => part.countryId !== row.key)
  return (
    <span className="flex min-w-0 items-center gap-2">
      <CountryFlag fifaCode={row.fifa} countryName={row.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
      <SmartPrefetchLink
        href={`/countries/${row.key}`}
        onClick={(event) => event.stopPropagation()}
        data-tooltip={tooltip}
        className={`kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)] ${row.predecessors.length > 0 ? 'md:shrink-0' : ''}`}
      >
        {row.name}
      </SmartPrefetchLink>
      {row.predecessors.length > 0 ? (
        <span
          className="min-w-0 truncate whitespace-nowrap text-[13px] font-semibold text-[var(--kv-text-muted)] max-md:hidden"
          data-tooltip={`Doliczone dawne państwa: ${former.map((part) => `${part.name} (${formatYearRange(part.stats.fromYear, part.stats.toYear)})`).join(', ')}`}
        >
          w tym {row.predecessors.join(', ')}
        </span>
      ) : null}
      {period ? (
        <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={period.title}>
          ({period.text})
        </span>
      ) : null}
      <KvExpandChevron open={open} />
    </span>
  )
}

// Nazwa grupy w widoku „Wg konfederacji”: sam skrót (uwaga użytkownika 2026-12-29, jak w Klubach 2026-12-27 — bez
// dopisku „Europa”; pełna nazwa i region w dymku) i lata meczów. Liczba rywali — osobna kolumna Rywale.
export function FederationGroupName({
  group,
  open,
  scope,
}: {
  group: { key: string; label: string; region: string; first?: PublicMatch; last?: PublicMatch }
  open: boolean
  scope: string
}) {
  const option = FEDERATION_OPTIONS.find((candidate) => candidate.key === group.key)
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 text-[16px] font-bold" data-tooltip={option ? `${option.title}\n${option.region}` : group.region || undefined}>
        {group.label}
      </span>
      {group.first && group.last ? (
        <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={`Pierwszy i ostatni mecz z rywalami z tej grupy (${scope}):\n${datesText(group.first, group.last)}`}>
          ({formatYearRange(group.first.year, group.last.year)})
        </span>
      ) : null}
      <KvExpandChevron open={open} />
    </span>
  )
}

// Kolumna Rywale w widoku „Wg konfederacji” (grupa — liczba rywali na liście, rywal w grupie — puste pole).
export const RIVALS_COLUMN_TITLE = 'Rywale z tej konfederacji na liście (z uwzględnieniem „>1” / „>5” i wyszukiwarki)'

// Tabela: belka nagłówkowa (stała wysokość, przyklejona) + wiersze + „Pokaż więcej”; nad nią opcjonalnie legenda.
export function RivalsTableFrame({
  gridStyle,
  minRem,
  header,
  rows,
  remaining,
  onMore,
  legend,
}: {
  gridStyle: CSSProperties
  minRem: number
  header: ReactNode
  rows: ReactNode
  remaining: number
  onMore: () => void
  legend?: ReactNode
}) {
  return (
    <>
      {legend}
      <div className="kv-table-scroll kv-table-compact">
        <div className="md:min-w-[var(--kv-table-min)]" style={{ '--kv-table-min': `${minRem}rem` } as CSSProperties}>
          <div className="kv-table-clip rounded-xl">
            <div className={`kv-bar kv-sticky-head ${KV_RESPONSIVE_GRID} ${KV_HEAD_HEIGHT} items-end gap-x-1.5 rounded-t-xl pb-2 pl-2 pr-2 md:gap-x-3 md:pl-3 md:pr-4`} style={gridStyle}>
              {header}
            </div>
            <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">{rows}</div>
          </div>
          <KvShowMore remaining={remaining} onClick={onMore} />
        </div>
      </div>
    </>
  )
}
