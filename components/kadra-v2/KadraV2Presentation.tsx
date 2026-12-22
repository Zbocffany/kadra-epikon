'use client'

// Formy prezentacji listy (Tabela / Wykres / Mapa / Animacja) — ikonki z prawej strony paska „Pokaż”.
//
// Zasady (sekcja 18 dokumentacji):
// - Ta sama lista w innej formie: zakładka, widok i filtry te same; wybrana forma zastępuje tabelę.
// - Ikonki tylko wtedy, gdy jest wybór: formy działające w bieżącym widoku (`options` — tylko one). Brak innej formy
//   niż tabela — brak przełącznika (bez ikonki tabeli). Formy z innych widoków nie są pokazywane — wcześniej
//   przygaszona ikonka (2026-12-07) za mało różniła się od zwykłej i tylko myliła (decyzja użytkownika 2026-12-07).
// - Komputer: ikonka tabeli i ikonki form obok siebie (wybrana podświetlona). Telefon: bez ikonki bieżącej formy — tylko
//   te, na które można przejść (przy jednej formie: przy tabeli ikonka formy, przy formie ikonka tabeli; przy dwóch —
//   dwie ikonki). Bieżąca forma jest w pasku karty („Wszyscy · Wykres”).
// - Forma tylko na komputer (`desktopOnly`) — na telefonie bez ikonki i bez formy (adres z nią pokazuje tabelę); same
//   takie formy — na telefonie bez przełącznika.

import { useSyncExternalStore, type ReactNode } from 'react'
import { ChartIcon, GlobeIcon, LineupIcon, PlayIcon, TableIcon } from '@/components/kadra-v2/KadraV2Icons'
import { infoTooltip } from '@/components/kadra-v2/KadraV2Tooltip'

// `eleven` — Jedenastka (najczęściej grający Polacy w formacji zestawu; KvBestEleven).
export type KvPresentation = 'table' | 'chart' | 'map' | 'play' | 'eleven'

export type KvPresentationOption = {
  key: Exclude<KvPresentation, 'table'>
  // Opis w dymku (po „Wykres — ”), np. „kariery w kadrze na osi lat”.
  title: string
  // Forma tylko na komputerze (od 768 px): na telefonie bez ikonki, a adres z tą formą pokazuje tabelę
  // (`useKvDesktop` przy wyborze formy). Np. kariery w Występach — za wąsko na oś lat.
  desktopOnly?: boolean
}

// Komputer = od 768 px (granica `md` — ta sama co tabela komputerowa). Przed wczytaniem w przeglądarce — komputer.
const DESKTOP_QUERY = '(min-width: 768px)'
function subscribeDesktop(onChange: () => void) {
  const query = window.matchMedia(DESKTOP_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
export function useKvDesktop(): boolean {
  return useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP_QUERY).matches, () => true)
}

const LABELS: Record<KvPresentation, string> = { table: 'Tabela', chart: 'Wykres', map: 'Mapa', play: 'Animacja', eleven: 'Jedenastka' }

function presentationIcon(key: KvPresentation, className: string): ReactNode {
  if (key === 'chart') return <ChartIcon className={className} />
  if (key === 'map') return <GlobeIcon className={className} />
  if (key === 'play') return <PlayIcon className={className} />
  if (key === 'eleven') return <LineupIcon className={className} />
  return <TableIcon className={className} />
}

// Wysokość dokładnie jak przyciski widoków (`FilterChip`: kv-side-item, py-0.5, napis 13 px) — pasek „Pokaż” ma tę samą
// wysokość na każdej zakładce, z ikonkami i bez (nic nie przeskakuje). Ikonka w polu o wysokości linii napisu 13 px.
const BUTTON_CLASS = 'kv-side-item flex shrink-0 items-center justify-center rounded-md px-1.5 py-0.5 transition-colors'
const ICON_BOX_CLASS = 'flex h-[1.5em] w-[1.5em] items-center justify-center text-[13px]'
const ICON_CLASS = 'h-[17px] w-[17px]'

// Nazwa bieżącej formy do paska karty (np. „Wg lat · Wykres”); tabela = brak dopisku.
export function kvPresentationLabel(active: KvPresentation): string | null {
  return active === 'table' ? null : LABELS[active]
}

export function KvPresentationSwitch({
  options,
  active,
  onChange,
}: {
  // Tylko formy działające w bieżącym widoku; pusta lista — brak przełącznika.
  options: readonly KvPresentationOption[]
  active: KvPresentation
  onChange: (key: KvPresentation) => void
}) {
  if (options.length === 0) return null
  const tableTitle = 'Tabela — lista w zwykłej formie'
  const button = (key: KvPresentation, title: string, extraClass = '') => (
    <button
      key={key}
      type="button"
      onClick={() => {
        if (key !== active) onChange(key)
      }}
      {...infoTooltip(title, undefined, null)}
      aria-label={LABELS[key]}
      aria-pressed={key === active}
      className={`${BUTTON_CLASS} ${key === active ? 'kv-side-item--active' : ''} ${extraClass}`}
    >
      <span className={ICON_BOX_CLASS}>{presentationIcon(key, ICON_CLASS)}</span>
    </button>
  )
  // Telefon: ikonka bieżącej formy schowana — zostają te, na które można przejść; same formy „tylko na komputer” —
  // nie ma czego wybrać, przełącznika nie ma.
  const mobileHidden = (key: KvPresentation) => (key === active ? 'max-md:hidden' : '')
  const phoneEmpty = options.every((option) => option.desktopOnly)
  return (
    <div className={`ml-auto flex shrink-0 items-center gap-1 pl-1 ${phoneEmpty ? 'max-md:hidden' : ''}`} role="group" aria-label="Forma prezentacji">
      {button('table', tableTitle, mobileHidden('table'))}
      {options.map((option) => button(option.key, `${LABELS[option.key]} — ${option.title}`, option.desktopOnly ? 'max-md:hidden' : mobileHidden(option.key)))}
    </div>
  )
}
