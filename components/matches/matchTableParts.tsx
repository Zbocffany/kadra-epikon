'use client'

// Wspólne części tabel karty Mecze (PublicMatchesV2 i zakładka Kartki — MatchCardsTab): kolumny o stałej szerokości,
// klasy belki i wierszy, liczby w kolumnach, wynik z flagami, wynik w ramce stanu meczu, początek wiersza meczu (pozycja,
// data, mecz z drugą linijką, wynik) i tabela z „Pokaż więcej”. Wydzielone 2026-12-16 przy zakładce Kartki — bez zmian
// w wyglądzie.

import { Fragment } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import CountryFlag from '@/components/CountryFlag'
import { KvDivider } from '@/components/kadra-v2/KadraV2Parts'
import { KvShowMore } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron } from '@/components/kadra-v2/KadraV2Expand'
import { KV_HEAD_HEIGHT, KV_RESPONSIVE_GRID, KV_TONE_CLASS, type KvTone } from '@/components/kadra-v2/KadraV2Table'
import { formatDate, scheduledCountdownLabel } from '@/lib/matches/display'
import { matchCompetitionLabel, matchCompetitionTooltip } from '@/lib/public/matches/editions'
import { formatNumber } from '@/lib/public/format'
import { scoreTooltip, type PublicMatch } from '@/lib/public/matches/catalog'
import type { ResultState } from '@/lib/public/matches/results'
import { polandOutcome } from '@/lib/public/matches/stats'

// Data i godzina meczu jako liczba (sortowanie): 202406161800.
// Krótka data na wąskim telefonie (poniżej 340 px): „15.10.23”.
export function shortDate(date: string): string {
  const [year, month, day] = date.split('-')
  return `${day}.${month}.${year.slice(2)}`
}

export function dateValue(match: PublicMatch): number {
  return Number(`${match.date.replace(/-/g, '')}${(match.time ?? '00:00').slice(0, 5).replace(':', '')}`)
}

// Udział w procentach, bez miejsc po przecinku („38%”).
export function formatShare(value: number | null): string {
  return value === null ? '–' : `${Math.round(value * 100)}%`
}

// Liczba na mecz: „1,51”.
export function formatPerMatch(value: number | null): string {
  return value === null ? '–' : value.toFixed(2).replace('.', ',')
}

// Dymek z meczem: drużyny, data, stadion i miasto.
export function matchTooltip(match: PublicMatch): string {
  const place = [match.venueStadiumName, match.venueCityName].filter(Boolean).join(', ')
  return `${match.homeTeamName} – ${match.awayTeamName}, ${formatDate(match.date)}${place ? ` (${place})` : ''}`
}

export function keyboardToggle(action: () => void) {
  return (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      action()
    }
  }
}

// Grupy widoku Dom / wyjazd — kolejność i nazwy jak przyciski filtra „Miejsce rozegrania meczu”.
export const VENUE_ORDER: Record<string, number> = { HOME: 1, AWAY: 2, NEUTRAL: 3 }
export const VENUE_LABELS: Record<number, string> = { 1: 'Dom', 2: 'Wyjazd', 3: 'Neutralny' }
// Dom / wyjazd: dymek nazwy wiersza (wszystkie zakładki) i kolor wycinka / słupka wykresu Meczów (`--kv-chart-venue-*`;
// bez zieleni i szarości — to zwycięstwa i remisy w pierścieniu Z / R / P koła).
export const VENUE_DETAILS: Record<number, { full: string; color: string }> = {
  1: { full: 'Mecze w Polsce lub u siebie', color: 'var(--kv-chart-venue-home)' },
  2: { full: 'Mecze u rywala', color: 'var(--kv-chart-venue-away)' },
  3: { full: 'Mecze na terenie neutralnym — żadna z drużyn nie gra u siebie', color: 'var(--kv-chart-venue-neutral)' },
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: belka nagłówkowa i wiersze mają kreski w tych samych miejscach)
// ---------------------------------------------------------------------------

export type StatColumn<K extends string = string> = { key: K; label: string; title: string; width: string; tone?: KvTone }

export const rem = (width: string) => Number.parseFloat(width)
// Szerokość grupy kolumn: kolumny i kreski (1 px) między nimi.
export const groupRem = (columns: readonly StatColumn[]) => columns.reduce((sum, column) => sum + rem(column.width), 0) + (columns.length - 1) / 16
export const groupWidth = (columns: readonly StatColumn[]) =>
  `calc(${columns.reduce((sum, column) => sum + rem(column.width), 0)}rem + ${columns.length - 1}px)`

// Telefon (poniżej 768 px). Data: ramka z datą ma 65 px (cyfry o stałej szerokości — każda data tak samo szeroka);
// 4.75rem zabierało nazwie meczu 10 px (uwaga 2026-12-15: obcięte skróty „POL – H…” przy 390 px). Poniżej 340 px
// (stary iPhone SE, 320 px) — krótka data „15.10.23” (pełna w dymku) i węższa kolumna (decyzja użytkownika 2026-12-23;
// wcześniej na nazwę rywala zostawało 8 px — jedna litera): zmienna --kv-date-col-m ustawiana na korzeniu karty
// (KadraV2Layout), tu wartość domyślna; do tego odstęp między kolumnami 4 px zamiast 6 (HEAD_CLASS, ROW_BASE). Przy
// 320 px na skrót rywala zostaje ok. 30 px (najszersze skróty mają 23 px).
export const MOBILE_DATE_COL = 'var(--kv-date-col-m, 4.125rem)'
export const MOBILE_SCORE_COL = '5.75rem'
// Najbliższe: w ramce wyniku „Dni do: 87” — szersza kolumna, bez kolumny zmiennej.
export const MOBILE_SCORE_WIDE_COL = '7.5rem'
export const MOBILE_COL = '3.25rem'
export const MOBILE_WIDE_COL = '4.25rem'
export const MOBILE_BALANCE_COL = '5rem'

export const HEAD_CLASS = `kv-bar kv-sticky-head ${KV_RESPONSIVE_GRID} ${KV_HEAD_HEIGHT} items-end gap-x-1.5 max-[340px]:gap-x-1 rounded-t-xl pb-2 pl-2 pr-2 md:gap-x-3 md:pl-3 md:pr-4`
// Wiersz bez lewego wcięcia — wiersze z paskiem z lewej (`kvGroupRowClass`, 4 px) mają o tyle mniejsze wcięcie (pl-1),
// żeby kolumny stały pod nagłówkiem (dwa wcięcia w jednej klasie — wygrywało większe).
export const ROW_BASE = `kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] items-center gap-x-1.5 max-[340px]:gap-x-1 py-1.5 pr-2 md:min-h-[48px] md:gap-x-3 md:pr-4`
export const ROW_CLASS = `${ROW_BASE} pl-2`
// Wiersz grupy: pasek 4 px z lewej jest zawsze (kvGroupRowClass) — mniejszy odstęp, żeby treść stała jak w belce.
export const GROUP_ROW_CLASS = `${ROW_BASE} cursor-pointer pl-1 md:pl-2`

export function toneClass(tone: KvTone | undefined, active: boolean): string {
  return tone ? KV_TONE_CLASS[tone] : active ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'
}

// Liczby w kolumnach o stałej szerokości; kreski w tych samych miejscach co w belce nagłówkowej (KvHeadGroup).
export function ValueCells({ columns, values, activeKey, className = '' }: { columns: readonly StatColumn[]; values: ReactNode[]; activeKey: string; className?: string }) {
  return (
    <div className={`flex ${className}`}>
      {columns.map((column, index) => (
        <Fragment key={column.key}>
          {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
          <span
            className={`shrink-0 text-center text-[16px] tabular-nums ${activeKey === column.key ? 'font-bold' : 'font-semibold'} ${toneClass(column.tone, activeKey === column.key)}`}
            style={{ width: column.width }}
          >
            {values[index]}
          </span>
        </Fragment>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Wynik
// ---------------------------------------------------------------------------

// Wynik z flagami; telefon — mniejsze flagi (wiersz w jednej linijce).
export function ScoreWithFlags({ match }: { match: PublicMatch }) {
  const label = match.finalScore ?? (match.status === 'SCHEDULED' ? scheduledCountdownLabel(match.date) : null) ?? '–'
  const outcome = match.finalScore ? polandOutcome(match) : null
  const borderColor = !match.finalScore
    ? 'var(--kv-upcoming)'
    : outcome === 'WIN' ? 'var(--kv-win)' : outcome === 'LOSS' ? 'var(--kv-loss)' : 'var(--kv-chip-border)'

  let homeMark: string | null = null
  let awayMark: string | null = null
  if (match.shootoutScore && match.homeShootoutGoals !== null && match.awayShootoutGoals !== null) {
    if (match.homeShootoutGoals > match.awayShootoutGoals) homeMark = '★'
    if (match.awayShootoutGoals > match.homeShootoutGoals) awayMark = '★'
  }
  if (match.resultType === 'WALKOVER') {
    if (match.walkoverWinnerSide === 1) homeMark = '★'
    if (match.walkoverWinnerSide === 2) awayMark = '★'
  }
  const markClass = 'absolute -top-2.5 z-10 select-none text-[15px] leading-none text-amber-400 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]'
  const flagClass = 'h-[12px] w-[18px] ring-1 ring-neutral-500/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_1px_rgba(0,0,0,0.6),0_1px_2px_rgba(0,0,0,0.7),0_4px_8px_rgba(0,0,0,0.45)] md:h-[18px] md:w-[27px]'
  const tooltip = scoreTooltip(match)

  return (
    <span className="inline-flex items-center gap-1.5 md:gap-3">
      <CountryFlag fifaCode={match.homeFifa} countryName={match.homeTeamName} glossy className={flagClass} />
      <span className="relative" data-tooltip={tooltip}>
        {homeMark ? <span className={`${markClass} -left-2.5`}>{homeMark}</span> : null}
        {awayMark ? <span className={`${markClass} -right-2.5`}>{awayMark}</span> : null}
        <span
          className={`inline-flex min-w-[2.75rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-1.5 py-0.5 text-[14px] font-bold tabular-nums md:min-w-[3rem] md:px-2 ${match.finalScore ? '' : 'text-[var(--kv-upcoming)]'}`}
          style={{ borderColor }}
        >
          {label}
        </span>
      </span>
      <CountryFlag fifaCode={match.awayFifa} countryName={match.awayTeamName} glossy className={flagClass} />
    </span>
  )
}

export const STATE_BORDER: Record<ResultState, string> = { lead: 'var(--kv-win)', draw: 'var(--kv-chip-border)', trail: 'var(--kv-loss)' }

// Wynik w ramce jak wynik meczu (gospodarz:gość); kolor ramki — stan Polski.
export function StateChip({ home, away, state, title }: { home: number; away: number; state: ResultState; title?: string }) {
  return (
    <span
      className="inline-flex min-w-[2.5rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-1.5 py-0.5 text-[13px] font-bold tabular-nums"
      style={{ borderColor: STATE_BORDER[state] }}
      data-tooltip={title}
    >
      {home}:{away}
    </span>
  )
}

export function stateOfDiff(diff: number): ResultState {
  return diff > 0 ? 'lead' : diff < 0 ? 'trail' : 'draw'
}

// Wynik z perspektywy Polski → gospodarz:gość (jak wynik meczu na liście).
export function homeAway(match: PublicMatch, scoreFor: number, scoreAgainst: number): [number, number] {
  return match.polandSide === 2 ? [scoreAgainst, scoreFor] : [scoreFor, scoreAgainst]
}

export const SMALL_FLAG = 'h-[12px] w-[18px] shrink-0 ring-1 ring-neutral-500/70'

// ---------------------------------------------------------------------------
// Wiersz meczu i tabela
// ---------------------------------------------------------------------------

// Początek wiersza meczu: pozycja na liście (komputer), data, mecz (komputer — nazwy drużyn ze strzałką rozwinięcia
// i drugą linijką: numer meczu · rozgrywki · miasto; telefon — skróty FIFA w jednej linijce) i wynik z flagami.
// `number` null przy walkowerze — „W” zamiast numeru; `numberSlot` false — bez numeru (widok Walkowery).
export function MatchLeadCells({
  match,
  index,
  number,
  numberSlot = true,
  expandable = false,
  open = false,
}: {
  match: PublicMatch
  index: number
  number: number | null
  numberSlot?: boolean
  expandable?: boolean
  open?: boolean
}) {
  const competitionLabel = matchCompetitionLabel(match)
  const details = [competitionLabel, match.venueCityName].filter(Boolean).join(' · ')
  // Telefon, wąska kolumna nazwy: sam skrót rywala (null — mecz bez Polski, zawsze obie drużyny).
  const rivalFifa = match.polandSide === 1 ? match.awayFifa ?? match.awayTeamName : match.polandSide === 2 ? match.homeFifa ?? match.homeTeamName : null
  return (
    <>
      <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip-info="Pozycja na liście">{index + 1}</span>
      <span className="kv-chip inline-flex w-fit items-center rounded-md px-1 py-0.5 text-[12px] font-semibold tabular-nums min-[340px]:px-1.5 md:px-2">
        <span className="min-[340px]:hidden" data-tooltip={formatDate(match.date)}>{shortDate(match.date)}</span>
        <span className="max-[340px]:hidden">{formatDate(match.date)}</span>
      </span>
      <span className="min-w-0 leading-tight">
        <span className="flex min-w-0 items-center gap-1.5 max-md:hidden">
          <span className="truncate text-[15px] font-bold">{match.homeTeamName} – {match.awayTeamName}</span>
          {expandable ? <KvExpandChevron open={open} /> : null}
        </span>
        {/* Telefon: jedna linijka, skróty FIFA (rozgrywki i miasto — na stronie meczu). Bez strzałki rozwinięcia — skróty
            ledwo się mieszczą (strzałka obcinała rywala); otwarty wiersz poznać po tle i pasku z lewej. Kolumna węższa
            niż 60 px (ekrany ok. 360–375 px; najszerszy „POL – KUW” ma 58 px): sam skrót rywala — Polska gra w każdym
            meczu, kolejność drużyn widać po flagach przy wyniku (2026-12-15; wcześniej przy 360 px zostawało „P…”). */}
        <span className="@container block md:hidden" data-tooltip={`${match.homeTeamName} – ${match.awayTeamName}`}>
          <span className={`truncate text-[15px] font-bold ${rivalFifa ? 'hidden @min-[3.75rem]:block' : 'block'}`}>
            {match.homeFifa ?? match.homeTeamName} – {match.awayFifa ?? match.awayTeamName}
          </span>
          {rivalFifa ? <span className="block truncate text-[15px] font-bold @min-[3.75rem]:hidden">{rivalFifa}</span> : null}
        </span>
        <span className="block truncate text-[12px] text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={matchCompetitionTooltip(match)}>
          {!numberSlot ? null : number !== null ? (
            <span className="font-semibold text-[var(--kv-text)]" data-tooltip-info="Numer meczu reprezentacji (od pierwszego w historii)">
              nr {formatNumber(number)}
              {details ? ' · ' : ''}
            </span>
          ) : match.resultType === 'WALKOVER' ? (
            <span className="font-black text-sky-400" data-tooltip="Walkower — mecz nierozegrany, bez numeru">
              W{details ? <span className="font-normal text-[var(--kv-text-muted)]"> · </span> : null}
            </span>
          ) : null}
          {details}
        </span>
      </span>
      <span className="flex justify-center"><ScoreWithFlags match={match} /></span>
    </>
  )
}

// Tabela: belka nagłówkowa (stała wysokość, przyklejona) + wiersze + „Pokaż więcej”.
export function MatchTable({
  gridStyle,
  minRem,
  header,
  rows,
  remaining = 0,
  onMore,
}: {
  gridStyle: CSSProperties
  minRem: number
  header: ReactNode
  rows: ReactNode
  remaining?: number
  onMore?: () => void
}) {
  return (
    <div className="kv-table-scroll kv-table-compact">
      <div className="md:min-w-[var(--kv-table-min)]" style={{ '--kv-table-min': `${minRem}rem` } as CSSProperties}>
        <div className="kv-table-clip rounded-xl">
          <div className={HEAD_CLASS} style={gridStyle}>{header}</div>
          <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">{rows}</div>
        </div>
        <KvShowMore remaining={remaining} onClick={() => onMore?.()} />
      </div>
    </div>
  )
}
