'use client'

// Wspólne części karty Miasta i stadiony (PublicVenuesV2 — zakładka Ogólne, VenueBirthsTab — Urodzeni): flagi krajów
// z dnia meczu, nazwa miasta albo stadionu w wierszu, dymki i wyszukiwanie.

import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { KvExpandChevron } from '@/components/kadra-v2/KadraV2Expand'
import { KvFormerNamesIcon } from '@/components/kadra-v2/KadraV2Parts'
import type { Period } from '@/components/countries/countryParts'
import { formatYearRange, normalizeText } from '@/lib/public/format'
import type { VenueFlag, VenueKind, VenueRow } from '@/lib/public/venues/venues'

export const CITY_WORDS = ['miasto', 'miasta', 'miast'] as const
export const STADIUM_WORDS = ['stadion', 'stadiony', 'stadionów'] as const
export const COUNTRY_WORDS = ['kraj', 'kraje', 'krajów'] as const

export function placeWords(kind: VenueKind) {
  return kind === 'cities' ? CITY_WORDS : STADIUM_WORDS
}

// Flagi krajów z dnia meczu (zwykle jedna; Moskwa — ZSRR i Rosja), wymiary jak flaga rywala w Rywalach.
export function VenueFlags({ flags }: { flags: readonly VenueFlag[] }) {
  return (
    <>
      {flags.map((flag) => (
        <CountryFlag key={flag.name} fifaCode={flag.fifa} countryName={flag.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
      ))}
    </>
  )
}

// Kraje z dnia meczu z latami — dymek nazwy miejsca, które leżało w kilku państwach (Moskwa: ZSRR, potem Rosja).
export function countryPeriodsText(row: VenueRow): string | undefined {
  if (row.flags.length < 2) return undefined
  const years = new Map<string, { from: number; to: number }>()
  for (const match of row.matches) {
    const name = match.venueCountryName
    if (!name) continue
    const entry = years.get(name)
    if (entry) {
      entry.from = Math.min(entry.from, match.year)
      entry.to = Math.max(entry.to, match.year)
    } else years.set(name, { from: match.year, to: match.year })
  }
  return `Kraj w dniu meczu: ${[...years.entries()].map(([name, { from, to }]) => `${name} (${formatYearRange(from, to)})`).join(', ')}`
}

// Dymek stadionu: pełna nazwa z miastem, dawne nazwy z meczów na liście (z latami) i mecze na starym obiekcie (103).
export function stadiumTooltip(row: VenueRow): string {
  const lines = [row.cityName ? `${row.name}, ${row.cityName}` : row.name]
  const former = stadiumFormerNames(row)
  if (former.length > 0) lines.push(`Dawne nazwy w meczach na liście: ${former.join(', ')}`)
  for (const entry of row.history) {
    if (entry.name !== row.name || !entry.note) continue
    lines.push(`${entry.note.charAt(0).toUpperCase()}${entry.note.slice(1)} w meczach na liście: ${formatYearRange(entry.fromYear, entry.toYear)}`)
  }
  const countries = countryPeriodsText(row)
  if (countries) lines.push(countries)
  return lines.join('\n')
}

// Dawne nazwy stadionu w meczach na liście z latami (i uwagą o obiekcie, np. „stary stadion”) — dymek ikony przy nazwie.
export function stadiumFormerNames(row: VenueRow): string[] {
  return row.history
    .filter((entry) => entry.name !== row.name)
    .map((entry) => `${entry.name} (${entry.note ? `${entry.note}, ` : ''}${formatYearRange(entry.fromYear, entry.toYear)})`)
}


// Telefon: linijki nad meczami w rozwinięciu stadionu — pełna nazwa z miastem (w wierszu mieści się tylko początek krótkiej
// nazwy) i dawne nazwy (na komputerze ikona z dymkiem przy nazwie; nazwy bez lat, jak w Klubach).
export function stadiumPhoneLines(row: VenueRow): Array<[string, string]> {
  const lines: Array<[string, string]> = [['Stadion', row.cityName ? `${row.name}, ${row.cityName}` : row.name]]
  if (row.formerNames.length > 0) lines.push(['Dawne nazwy', row.formerNames.join(', ')])
  return lines
}

// Szukaj: nazwa (stadion — także krótka i dawna), miasto stadionu, kraj z dnia meczu.
export function venueMatchesQuery(row: VenueRow, query: string): boolean {
  if (!query) return true
  return [row.name, row.shortName, row.cityName ?? '', ...row.formerNames, ...row.flags.map((flag) => flag.name)].some((name) => normalizeText(name).includes(query))
}

// Nazwa miejsca w wierszu: flagi (kraj z dnia meczu), nazwa — miasto: odnośnik do strony miasta; stadion: krótka nazwa
// (pełna i dawne w dymku), ikona dawnych nazw (KvFormerNamesIcon — wszystkie widoki, komputer), szary dopisek z miastem
// (bez niego w grupie miasta — `inCity`; bez „stary stadion” — mylił, jakby cały wiersz był starym obiektem, decyzja
// 2026-12-30; podział na stary i nowy obiekt — w rozwinięciu, lata starego — w dymku nazwy); okres
// w nawiasie (komputer) i strzałka rozwinięcia. Przy braku miejsca najpierw ucina się dopisek, potem nazwa: kurczenie
// rozkłada się według szerokości × współczynnika, więc przy małym współczynniku dopisku nazwa traciła ułamek piksela
// i dostawała „…” — stąd 100000 (nazwa zaczyna się kurczyć dopiero, gdy dopisek ma zero szerokości). Telefon: bez dopisku
// i ikony (nazwa stadionu i tak się nie mieści) — pełna nazwa z miastem i dawne nazwy w linijkach nad meczami w rozwinięciu.
export function VenueName({ row, kind, open, period, inCity = false, tooltip }: { row: VenueRow; kind: VenueKind; open: boolean; period: Period | null; inCity?: boolean; tooltip?: string }) {
  const isStadium = kind === 'stadiums'
  const extra = inCity ? null : row.cityName
  return (
    <span className="flex min-w-0 items-center gap-2">
      <VenueFlags flags={row.flags} />
      {kind === 'cities' ? (
        <SmartPrefetchLink
          href={`/cities/${row.key}`}
          onClick={(event) => event.stopPropagation()}
          data-tooltip={tooltip ?? countryPeriodsText(row)}
          className="kv-name min-w-0 truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
        >
          {row.name}
        </SmartPrefetchLink>
      ) : (
        <span className="kv-name min-w-0 truncate text-[16px] font-bold" data-tooltip={tooltip ?? stadiumTooltip(row)}>
          {row.shortName}
        </span>
      )}
      {isStadium ? <KvFormerNamesIcon title="Dawne nazwy w meczach na liście" names={stadiumFormerNames(row)} /> : null}
      {extra ? <span className="min-w-0 shrink-[100000] truncate whitespace-nowrap text-[13px] max-md:hidden font-semibold text-[var(--kv-text-muted)]">{extra}</span> : null}
      {period ? (
        <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={period.title}>
          ({period.text})
        </span>
      ) : null}
      <KvExpandChevron open={open} />
    </span>
  )
}
