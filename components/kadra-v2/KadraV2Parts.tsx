'use client'

import type { ReactNode } from 'react'
import CountryFlag from '@/components/CountryFlag'
import { ChevronDownIcon } from '@/components/kadra-v2/KadraV2Icons'
import { infoTooltip, useKvFilterCount, type KvFilterDependence } from '@/components/kadra-v2/KadraV2Tooltip'

// Wspólne klocki wyglądu „Kadra V2” (paleta: sekcja KADRA V2 w app/globals.css).

export function KvDivider({ className = 'h-8' }: { className?: string }) {
  return <span aria-hidden className={`${className} w-px shrink-0 bg-[var(--kv-divider)]`} />
}

// Wymaga rodzica <details className="group">.
export function KvChevronCircle() {
  return (
    <span className="kv-chevron inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-transform duration-150 group-open:rotate-180">
      <ChevronDownIcon className="h-4 w-4" />
    </span>
  )
}

// title — opis w szarym dymku; filters — czy liczba zależy od filtrów (druga linia dymka).
export type KvStatsItem = { value: string; label: string; title?: string; filters?: KvFilterDependence }

// Stała szerokość pozycji: ramka ma ten sam rozmiar i liczby stoją w tych samych miejscach na każdej karcie.
export function KvStatsBox({ icon, items }: { icon: ReactNode; items: KvStatsItem[] }) {
  const filterCount = useKvFilterCount()
  return (
    <div className="kv-stats-box flex items-center gap-2 rounded-2xl px-3 py-2.5 sm:gap-4 sm:px-5 sm:py-3">
      <span className="hidden h-9 w-9 shrink-0 items-center justify-center sm:flex">{icon}</span>
      {items.map((item, index) => (
        <div key={item.label} className="flex items-center gap-2 sm:gap-4">
          {index > 0 ? <KvDivider /> : null}
          <div className="flex w-[5.25rem] flex-col items-center leading-tight sm:w-[7.5rem]" {...infoTooltip(item.title, item.filters, filterCount)}>
            <span className="font-barlow text-[19px] font-bold tabular-nums sm:text-[22px]">{item.value}</span>
            <span className="text-[12px] font-medium text-[var(--kv-text-muted)] sm:text-[13px]">{item.label}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

export function KvPageHeader({ title, aside, children }: { title: string; aside?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-center justify-between gap-6">
      <div className="flex items-center gap-5">
        <CountryFlag
          fifaCode="POL"
          countryName="Polska"
          glossy={false}
          className="h-[40px] w-[60px] rounded-md shadow-[0_6px_16px_rgba(0,0,0,0.45)] sm:h-[52px] sm:w-[78px]"
        />
        <span aria-hidden className="hidden h-16 w-px bg-[var(--kv-divider)] sm:block" />
        <div>
          <h1 className="font-barlow text-3xl font-bold leading-tight sm:text-[2.6rem]">{title}</h1>
          {children}
        </div>
      </div>
      {aside}
    </header>
  )
}

export type KvTab<K extends string> = {
  key: K
  label: string
  icon: (className: string) => ReactNode
  // Ikony rastrowe/kolorowe (np. piłka, kartka) nie dostają koloru tekstu.
  keepIconColors?: boolean
}

export function KvTabs<K extends string>({
  tabs,
  active,
  onChange,
  ariaLabel,
}: {
  tabs: KvTab<K>[]
  active: K
  onChange: (key: K) => void
  ariaLabel: string
}) {
  return (
    <div role="tablist" className="flex flex-wrap" aria-label={ariaLabel}>
      {tabs.map((tab, index) => {
        const isActive = active === tab.key
        const iconColor = tab.keepIconColors ? '' : isActive ? 'text-[#fff]' : 'text-[var(--kv-icon)]'
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.key)}
            className={`kv-tab relative inline-flex items-center gap-2 border-b-0 px-3.5 py-3 text-[17px] sm:px-5 font-semibold transition-colors ${index === 0 ? 'rounded-tl-xl' : ''} ${index === tabs.length - 1 ? 'rounded-tr-xl' : ''} ${isActive ? 'kv-tab--active rounded-t-xl' : ''}`}
          >
            {tab.icon(`h-6 w-6 ${iconColor}`)}
            {tab.label}
            {isActive ? <span aria-hidden className="absolute inset-x-6 bottom-1 h-[3px] rounded-full bg-[var(--kv-green-bright)]" /> : null}
          </button>
        )
      })}
    </div>
  )
}
