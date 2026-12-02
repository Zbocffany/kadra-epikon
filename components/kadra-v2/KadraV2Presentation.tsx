'use client'

// Formy prezentacji listy (Tabela / Wykres / Mapa / Animacja) — ikonki z prawej strony paska „Widok”.
//
// Zasady (sekcja 18 dokumentacji):
// - Ta sama lista w innej formie: zakładka, widok i filtry te same; wybrana forma zastępuje tabelę.
// - Ikonki tylko dla form, które są gdzieś w tej zakładce. Brak innej formy niż tabela — brak przełącznika.
// - Forma dostępna w bieżącym widoku: zwykła ikonka. Dostępna w innym widoku tej zakładki: przygaszona, ale klikalna —
//   kliknięcie przełącza na właściwy widok (dymek mówi, w których widokach jest).
// - Komputer: ikonka tabeli i ikonki form obok siebie (wybrana podświetlona). Telefon: jedna ikonka — przy tabeli
//   ikonka formy, przy formie ikonka tabeli (przy dwóch i więcej formach — później małe menu).

import type { ReactNode } from 'react'
import { ChartIcon, GlobeIcon, PlayIcon, TableIcon } from '@/components/kadra-v2/KadraV2Icons'
import { infoTooltip } from '@/components/kadra-v2/KadraV2Tooltip'

export type KvPresentation = 'table' | 'chart' | 'map' | 'play'

export type KvPresentationOption = {
  key: Exclude<KvPresentation, 'table'>
  // true = forma działa w bieżącym widoku; false = jest w innym widoku tej zakładki (ikonka przygaszona).
  available: boolean
  // Opis w dymku, np. „Wykres — w widokach Wg lat i Wg dekad”.
  title: string
}

const LABELS: Record<KvPresentation, string> = { table: 'Tabela', chart: 'Wykres', map: 'Mapa', play: 'Animacja' }

function presentationIcon(key: KvPresentation, className: string): ReactNode {
  if (key === 'chart') return <ChartIcon className={className} />
  if (key === 'map') return <GlobeIcon className={className} />
  if (key === 'play') return <PlayIcon className={className} />
  return <TableIcon className={className} />
}

// Wysokość dokładnie jak przyciski widoków (`FilterChip`: kv-side-item, py-0.5, napis 13 px) — pasek „Widok” ma tę samą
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
  options: readonly KvPresentationOption[]
  active: KvPresentation
  onChange: (key: KvPresentation) => void
}) {
  if (options.length === 0) return null
  const tableTitle = 'Tabela — lista w zwykłej formie'
  const button = (key: KvPresentation, title: string, dimmed: boolean, extraClass = '') => (
    <button
      key={key}
      type="button"
      onClick={() => {
        if (key !== active) onChange(key)
      }}
      {...infoTooltip(title, undefined, null)}
      aria-label={LABELS[key]}
      aria-pressed={key === active}
      className={`${BUTTON_CLASS} ${key === active ? 'kv-side-item--active' : ''} ${dimmed ? 'opacity-45 hover:opacity-80' : ''} ${extraClass}`}
    >
      <span className={ICON_BOX_CLASS}>{presentationIcon(key, ICON_CLASS)}</span>
    </button>
  )
  // Telefon: jedna ikonka przełączająca (przy jednej formie poza tabelą).
  const single = options.length === 1 ? options[0] : null
  return (
    <div className="ml-auto flex shrink-0 items-center gap-1 pl-1" role="group" aria-label="Forma prezentacji">
      {/* Komputer (a na telefonie przy kilku formach): wszystkie ikonki. */}
      <div className={`flex items-center gap-1 ${single ? 'max-md:hidden' : ''}`}>
        {button('table', tableTitle, false)}
        {options.map((option) => button(option.key, option.available ? `${LABELS[option.key]} — ${option.title}` : option.title, !option.available))}
      </div>
      {single ? (
        <div className="md:hidden">
          {active === 'table'
            ? button(single.key, single.available ? `${LABELS[single.key]} — ${single.title}` : single.title, !single.available)
            : button('table', tableTitle, false)}
        </div>
      ) : null}
    </div>
  )
}
