'use client'

// Rozwijane wiersze list kart Kadra V2 — wspólna zasada (sekcja 18 dokumentacji):
// - rozwinięcie pokazuje to, z czego powstały liczby wiersza (te same filtry, widok i przełączniki); w zakładkach
//   „zdarzeń” (kartki, karne, samobóje…) tylko mecze ze zdarzeniem;
// - jeden mecz w jednej linijce: data · mecz · wynik · komórka zakładki (to, co w tej zakładce ważne — także na telefonie);
// - od najnowszego meczu; pierwsze KV_EXPAND_PAGE pozycji, dalej „Pokaż więcej”. Lista posortowana po statystyce, która
//   ma odpowiednik w meczu (gole, kartki, karne, zwycięstwa…): na górze mecze z największą wartością (kvOrderExpansion);
//   lista jest ta sama, zmienia się tylko kolejność;
// - na dole odnośnik do strony osoby / pozycji (na telefonie łatwo pomylić dotknięcie nazwiska z dotknięciem wiersza);
// - na górze (`top`) mogą być skróty do innej formy tej samej grupy (np. „Jedenastka” roku / kadencji —
//   KvElevenShortcut w KvExpansionActions; na dole długiej listy były niewidoczne — uwaga użytkownika 2026-12-21);
// - przy nazwie wiersza strzałka (▾ / ▴), że wiersz się rozwija; jeden wiersz rozwinięty naraz.

import { Fragment, useState, type ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import { ChevronDownIcon, LineupIcon } from '@/components/kadra-v2/KadraV2Icons'
import { infoTooltip } from '@/components/kadra-v2/KadraV2Tooltip'
import { KvShowMore } from '@/components/kadra-v2/KadraV2Layout'
import { formatDate, getCompetitionDisplay, getCompetitionLevelTooltip, shouldShowMatchLevel } from '@/lib/matches/display'
import type { PublicMatch } from '@/lib/public/matches/catalog'

export const KV_EXPAND_PAGE = 10

// Kolejność rozwinięcia według sortowania tabeli: na górze pozycje z największą wartością statystyki w meczu — zawsze
// „najwięcej na górze”, bez względu na kierunek strzałki (przy ▲ na górze byłyby mecze bez zdarzenia). Przy równych
// wartościach kolejność wejściowa (od najnowszego). value = null — statystyka bez odpowiednika w meczu (Mecze, wiek,
// liczba różnych zawodników…): kolejność bez zmian. Rozwinięcie dostaje key = klucz sortowania (zmiana sortowania
// wraca do pierwszych KV_EXPAND_PAGE pozycji).
export function kvOrderExpansion<T>(items: readonly T[], value: ((item: T) => number) | null): T[] {
  if (!value) return [...items]
  return items
    .map((item, index) => ({ item, index, value: value(item) }))
    .sort((a, b) => b.value - a.value || a.index - b.index)
    .map((entry) => entry.item)
}

// Wiersz grupy w widokach grupujących (Sędziowie → „Wg krajów”, Trenerzy rywali → „Wg reprezentacji”, Piłkarze →
// Debiuty „Wg lat” / „Wg dekad” / „Wg meczu”) — decyzja
// użytkownika 2026-12-08 (wcześniej każda grupa była belką `kv-bar` z dużym kółkiem: zwinięta lista wyglądała jak inny
// element niż pozostałe tabele). Zwinięta grupa = zwykły wiersz listy (klasa wiersza karty, ten sam rozmiar nazwy i flagi,
// mała strzałka `KvExpandChevron`); otwarta — tło belki z czerwonym paskiem z lewej („jesteś w tej grupie”, granica
// między kolejnymi otwartymi grupami). Pasek 4 px jest zawsze (zwinięty — przezroczysty), więc przy otwieraniu nic się
// nie przesuwa — zmienia się tylko tło. `kv-row` ustawia tło poza warstwami Tailwinda — stąd `!` przy tle belki.
export function kvGroupRowClass(open: boolean): string {
  return open
    ? 'border-l-4 [border-left-color:var(--kv-bar-accent)] [background-image:var(--kv-bar-bg)]! hover:[background-image:var(--kv-bar-bg-hover)]!'
    : 'border-l-4 border-l-transparent'
}

// Strzałka przy nazwie wiersza: wiersz się rozwija (obrót po rozwinięciu).
export function KvExpandChevron({ open }: { open: boolean }) {
  return (
    <ChevronDownIcon
      className={`h-3.5 w-3.5 shrink-0 text-[var(--kv-text-subtle)] transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
    />
  )
}

// Zawartość rozwiniętego wiersza: wcięta i lekko ciemniejsza niż wiersze listy.
export function KvExpansion<T>({
  items,
  itemKey,
  renderItem,
  summary,
  top,
  footer,
  emptyText = 'Brak meczów pasujących do filtrów.',
}: {
  items: readonly T[]
  itemKey: (item: T) => string
  renderItem: (item: T) => ReactNode
  // Linijka nad listą (np. na telefonie liczby z kolumn, które się nie mieszczą).
  summary?: ReactNode
  // Na samej górze (skróty, np. „Jedenastka →”).
  top?: ReactNode
  // Na dole (np. odnośnik do strony osoby).
  footer?: ReactNode
  emptyText?: string
}) {
  const [shown, setShown] = useState(KV_EXPAND_PAGE)
  return (
    <div
      className="border-t border-[var(--kv-row-border)] pl-3 md:pl-8 [&_.kv-row]:bg-transparent! [&_.kv-row:hover]:bg-[var(--kv-row-bg-hover)]!"
      style={{ backgroundColor: 'var(--kv-row-bg)', backgroundImage: 'linear-gradient(var(--kv-marked-shade), var(--kv-marked-shade))' }}
    >
      {top}
      {summary}
      {items.length === 0 ? (
        <div className="kv-row px-4 py-3 text-[14px] text-[var(--kv-text-muted)]">{emptyText}</div>
      ) : (
        items.slice(0, shown).map((item) => <Fragment key={itemKey(item)}>{renderItem(item)}</Fragment>)
      )}
      {items.length > shown ? (
        <div className="kv-row pb-3">
          <KvShowMore remaining={items.length - shown} pageSize={KV_EXPAND_PAGE} onClick={() => setShown((count) => count + KV_EXPAND_PAGE)} />
        </div>
      ) : null}
      {footer}
    </div>
  )
}

// Odnośnik na dole rozwinięcia.
export function KvExpansionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <KvExpansionActions>
      <SmartPrefetchLink href={href} className="text-[14px] font-semibold text-[var(--kv-green-bright)] hover:underline">
        {children} →
      </SmartPrefetchLink>
    </KvExpansionActions>
  )
}

// Linijka rozwinięcia ze skrótami i odnośnikami (z prawej) — na górze albo na dole.
export function KvExpansionActions({ children }: { children: ReactNode }) {
  return <div className="kv-row flex flex-wrap items-center justify-end gap-x-6 gap-y-1 px-3 py-2 md:px-4">{children}</div>
}

// Po skrócie „Jedenastka” — przewinięcie do boiska (tabela znika, a strona była przewinięta do rozwiniętego wiersza).
// Atrybut `data-kv-eleven` ma ramka Jedenastki i zaślepka na czas wczytywania jej kodu (KvElevenLoading).
export function kvScrollToEleven() {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.querySelector('[data-kv-eleven]')?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' })
  }))
}

export function KvElevenLoading() {
  return (
    <div data-kv-eleven className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie jedenastki…
    </div>
  )
}

// Skrót z rozwinięcia do Jedenastki tej grupy (rok, dekada, rozgrywki, trener) — wygląda jak odnośnik.
export function KvElevenShortcut({ onClick, title, label = 'Jedenastka' }: { onClick: () => void; title: string; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      {...infoTooltip(title, undefined, null)}
      className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--kv-green-bright)] hover:underline"
    >
      <LineupIcon className="h-4 w-4" />
      {label} →
    </button>
  )
}

// Mecz w rozwinięciu — jedna linijka: data · mecz (telefon: skróty FIFA) · wynik · rozgrywki (od lg) · komórka zakładki.
// Telefon: wynik na końcu, o stałej szerokości (ramki wyników jedna pod drugą), komórka zakładki tuż przed nim.
export function KvMatchLine({ match, score, cell }: { match: PublicMatch; score: ReactNode; cell: ReactNode }) {
  const competition = getCompetitionDisplay(match.competitionName)
  const showLevel = shouldShowMatchLevel(match.competitionName, match.levelName)
  return (
    <SmartPrefetchLink
      href={`/matches/${match.id}`}
      className="kv-row grid grid-cols-[6.5rem_minmax(0,1fr)_10rem_minmax(0,9rem)_minmax(0,11rem)] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-lg:grid-cols-[6rem_minmax(0,1fr)_auto_auto] max-md:grid-cols-[5.25rem_minmax(0,1fr)_auto_3.25rem] max-md:gap-2 max-md:px-2"
    >
      <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
      <span className="truncate font-semibold">
        <span className="max-md:hidden">{match.homeTeamName} – {match.awayTeamName}</span>
        <span className="md:hidden">{match.homeFifa ?? match.homeTeamName} – {match.awayFifa ?? match.awayTeamName}</span>
      </span>
      <span className="flex justify-center max-md:order-last max-md:justify-end">{score}</span>
      <span
        className="truncate text-[12px] font-semibold text-[var(--kv-text-muted)] max-lg:hidden"
        data-tooltip={getCompetitionLevelTooltip(match.competitionName, match.levelName)}
      >
        {competition.label}{showLevel ? ` / ${match.levelName}` : ''}
      </span>
      <span className="flex items-center justify-end gap-1.5 text-[13px] font-semibold tabular-nums">{cell}</span>
    </SmartPrefetchLink>
  )
}

// Wejście z ławki (zielona strzałka w górę) i zejście z boiska (czerwona w dół) — przy minutach.
export function KvSubOnArrow() {
  return (
    <svg viewBox="0 0 10 12" aria-label="Wszedł z ławki" className="h-3 w-2.5 shrink-0">
      <path d="M5 0.5 9.5 6H6.5v5.5h-3V6H0.5z" fill="#22c55e" />
    </svg>
  )
}

export function KvSubOffArrow() {
  return (
    <svg viewBox="0 0 10 12" aria-label="Zszedł z boiska" className="h-3 w-2.5 shrink-0">
      <path d="M5 11.5 0.5 6h3V0.5h3V6h3z" fill="#ef4444" />
    </svg>
  )
}
