'use client'

// Wspólne części zakładek karty Kluby (Ogólne w PublicClubsV2, Debiuty w ClubDebutsTab, Zawodnicy w ClubPlayersTab):
// nazwa klubu w wierszu, dymki miejsca i dawnych krajów, liczby słownie, mapy ładowane dopiero po wybraniu formy.

import { Fragment, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { GoalIcon } from '@/components/icons'
import { KvExpandChevron } from '@/components/kadra-v2/KadraV2Expand'
import { formatDate } from '@/lib/matches/display'
import { formatNumber, formatYearRange, pluralPl } from '@/lib/public/format'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { formatGoalMinute } from '@/lib/public/matches/summary'
import { shortDisplayName } from '@/lib/public/people'
import type { ClubOtherCountry, PublicClub } from '@/lib/public/clubs/clubs'
import type { SquadPlayer } from '@/lib/public/clubs/squad'

export const CLUB_WORDS = ['klub', 'kluby', 'klubów'] as const
export const COUNTRY_WORDS = ['kraj', 'kraje', 'krajów'] as const
export const VOIVODESHIP_WORDS = ['województwo', 'województwa', 'województw'] as const

export const countText = (n: number, words: readonly [string, string, string]) => `${formatNumber(n)} ${pluralPl(n, ...words)}`
// Po „z” — dopełniacz: „z 1 meczu”, „z 2 meczów”, „z 5 meczów” (nie „z 2 mecze”).
export const ofCountText = (n: number, words: readonly [one: string, many: string]) => `${formatNumber(n)} ${n === 1 ? words[0] : words[1]}`

// Udział: liczba całkowita, poniżej pół procenta — „<1%”.
export function shareText(share: number): string {
  if (share > 0 && share < 0.005) return '<1%'
  return `${Math.round(share * 100)}%`
}

export function percentText(share: number): string {
  return `${Math.round(share * 100)}%`
}

export function datesText(first: PublicMatch, last: PublicMatch): string {
  return first.idx === last.idx ? formatDate(first.date) : `${formatDate(first.date)} – ${formatDate(last.date)}`
}

// Kraj, flaga, „Wg krajów” i mapa są według dzisiejszych granic (zasada map serwisu, §19) — dymek mówi, które kluby
// w dniu meczu leżały w innym kraju (decyzja użytkownika 2026-12-23: Ukraina — Pogoń Lwów, Polska w 1921 r.).
export function otherCountriesText(entries: ReadonlyArray<{ club: string; name: string; fromYear: number; toYear: number }>, limit: number, when = 'w dniu meczu'): string | undefined {
  if (entries.length === 0) return undefined
  const parts = entries.map((entry) => `${entry.club} (${entry.name}, ${formatYearRange(entry.fromYear, entry.toYear)})`)
  const shown = parts.length > limit ? [...parts.slice(0, limit), `i ${parts.length - limit} ${pluralPl(parts.length - limit, 'inny', 'inne', 'innych')}`] : parts
  return `W tym kluby, które ${when} były w innym kraju: ${shown.join(', ')}`
}

// Dymek nazwy klubu: miasto i dzisiejszy kraj, a gdy w dniu meczu był to inny kraj — także on z latami.
export function clubPlaceTooltip(club: PublicClub, otherCountries: readonly ClubOtherCountry[], when = 'W dniu meczu'): string | undefined {
  const place = club.cityName ? `${club.cityName}${club.countryName ? `, ${club.countryName}` : ''}` : club.countryName
  const then = otherCountries.map((other) => `${other.name} (${formatYearRange(other.fromYear, other.toYear)})`).join(', ')
  return [place, then ? `${when}: ${then}` : null].filter(Boolean).join('\n') || undefined
}

// Nazwa klubu w wierszu: flaga kraju klubu (obecny kraj miasta), nazwa (odnośnik do strony klubu; nigdy w dwóch
// linijkach), dopisek o dawnych nazwach (nazwy z latami w dymku), okres w nawiasie (komputer) i strzałka rozwinięcia.
export function ClubNameCell({
  club,
  tooltip,
  formerNames,
  formerTitle,
  period,
  open,
}: {
  club: PublicClub
  tooltip: string | undefined
  formerNames: ReadonlyArray<{ name: string; fromYear: number; toYear: number }>
  // Początek dymku dopisku: „Dawne nazwy w meczach na liście”.
  formerTitle: string
  period: { text: string; title: string } | null
  open: boolean | null
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <CountryFlag fifaCode={club.fifa} countryName={club.countryName ?? 'Kraj nieznany'} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
      <SmartPrefetchLink
        href={`/clubs/${club.id}`}
        onClick={(event) => event.stopPropagation()}
        data-tooltip={tooltip}
        className="kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
      >
        {club.name}
      </SmartPrefetchLink>
      {/* Dopisek zamiast listy „w tym …” (nie mieściła się; decyzja 2026-12-23, jak w karcie Stadiony) — nazwy z latami w dymku. */}
      {formerNames.length > 0 ? (
        <span
          className="shrink-0 whitespace-nowrap text-[13px] font-semibold text-[var(--kv-text-muted)] max-md:hidden"
          data-tooltip={`${formerTitle}: ${formerNames.map((entry) => `${entry.name} (${formatYearRange(entry.fromYear, entry.toYear)})`).join(', ')}`}
        >
          · {formerNames.length} {pluralPl(formerNames.length, 'dawna nazwa', 'dawne nazwy', 'dawnych nazw')}
        </span>
      ) : null}
      {period ? (
        <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={period.title}>
          ({period.text})
        </span>
      ) : null}
      {open === null ? null : <KvExpandChevron open={open} />}
    </span>
  )
}

// Zawodnicy klubu w meczu (Kluby → Skład, Okrągłe liczby → Kluby): skrócone nazwiska po przecinku, ▲ przy
// wchodzących z ławki (minuta w dymku), ikona gola (liczba przy kilku).
function SquadPlayerName({ item, basePath }: { item: SquadPlayer; basePath: string }) {
  const { player, row } = item
  return (
    <span className="whitespace-nowrap">
      {row.isStarting ? null : (
        <span className="mr-0.5 text-[var(--kv-green-bright)]" aria-label="wszedł z ławki" data-tooltip={`Wszedł z ławki${row.subOn ? ` (${formatGoalMinute(row.subOn)})` : ''}`}>▲</span>
      )}
      <SmartPrefetchLink href={`${basePath}/${player.id}`} className="font-semibold text-[var(--kv-text)] hover:text-[var(--kv-green-bright)]">
        {shortDisplayName(player)}
      </SmartPrefetchLink>
      {row.goals > 0 ? (
        <span className="ml-1 inline-flex items-center gap-0.5 align-[-2px] text-[13px] font-semibold tabular-nums text-[var(--kv-text-muted)]" data-tooltip={`Gole: ${row.goals}`}>
          <GoalIcon className="h-3.5 w-3.5 shrink-0" aria-label="gol" />
          {row.goals > 1 ? row.goals : null}
        </span>
      ) : null}
    </span>
  )
}

export function SquadPlayerList({ players, basePath }: { players: readonly SquadPlayer[]; basePath: string }) {
  return (
    <span className="min-w-0 leading-relaxed">
      {players.map((item, index) => (
        <Fragment key={item.player.id}>
          {index > 0 ? <span className="text-[var(--kv-text-subtle)]">, </span> : null}
          <SquadPlayerName item={item} basePath={basePath} />
        </Fragment>
      ))}
    </span>
  )
}

export function FormLoading({ text }: { text: string }) {
  return (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      {text}
    </div>
  )
}

// Linijka liczb nad rozwinięciem (telefon): liczby z kolumn, które się nie mieszczą.
export function PhoneSummary({ items }: { items: ReadonlyArray<readonly [string, ReactNode]> }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] md:hidden">
      {items.map(([label, content]) => (
        <span key={label} className="inline-flex items-center gap-1 text-[var(--kv-text-muted)]">
          {label}
          <span className="font-bold tabular-nums text-[var(--kv-text)]">{content}</span>
        </span>
      ))}
    </div>
  )
}

// Mapy — kod pobierany dopiero po wybraniu formy.
export const KvWorldMap = dynamic(() => import('@/components/kadra-v2/KvWorldMap'), {
  ssr: false,
  loading: () => <FormLoading text="Wczytywanie mapy…" />,
})
export const KvPolandMap = dynamic(() => import('@/components/kadra-v2/KvPolandMap'), {
  ssr: false,
  loading: () => <FormLoading text="Wczytywanie mapy…" />,
})
