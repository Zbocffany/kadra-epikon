'use client'

// Wspólny szkielet kart Kadra V2. Każda karta ma ten sam układ i te same miejsca na elementy
// (tytuł, przełącznik trybu pod tytułem, ramka statystyk, lewy panel filtrów, zakładki, panel treści),
// więc przełączenie karty zmienia tylko treść, a nie układ. Nowa karta = ten szkielet + własna treść.

import type { ReactNode } from 'react'
import { FilterChip } from '@/components/kadra-v2/KadraV2Filters'
import { KvPageHeader, KvStatsBox, KvTabs, type KvStatsItem, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { infoTooltip, KvFilterStatusContext } from '@/components/kadra-v2/KadraV2Tooltip'

export const KV_PAGE_SIZE = 50

export type KvModeOption<K extends string> = { key: K; label: string; title?: string }

// Przełącznik trybu karty pod tytułem (np. Polska / Rywale, Rozegrane / Najbliższe).
export function KvModeSwitch<K extends string>({
  options,
  active,
  onChange,
  onIntent,
  ariaLabel,
}: {
  options: ReadonlyArray<KvModeOption<K>>
  active: K
  onChange: (key: K) => void
  // Zamiar przełączenia (najechanie / fokus) — np. pobranie danych drugiego trybu z wyprzedzeniem.
  onIntent?: (key: K) => void
  ariaLabel: string
}) {
  return (
    <div className="kv-panel mt-3 inline-flex rounded-xl p-1" role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          {...infoTooltip(option.title, undefined, null)}
          aria-pressed={active === option.key}
          onMouseEnter={() => onIntent?.(option.key)}
          onFocus={() => onIntent?.(option.key)}
          onClick={() => {
            if (active !== option.key) onChange(option.key)
          }}
          className={`rounded-lg px-5 py-1.5 text-[16px] font-bold transition-colors ${active === option.key ? 'kv-tab kv-tab--active' : 'text-[var(--kv-text-muted)] hover:text-[var(--kv-text)]'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

// Pasek „Widok” nad listą: sposób ułożenia (grupowanie). Filtry są w lewym panelu, sortowanie w nagłówkach.
export function KvViewBar<K extends string>({
  options,
  active,
  onChange,
  ariaLabel,
  disabled = false,
}: {
  options: ReadonlyArray<{ key: K; label: string }>
  active: K
  onChange: (key: K) => void
  ariaLabel: string
  disabled?: boolean
}) {
  return (
    <div
      className={`flex items-center gap-2 rounded-lg border border-[var(--kv-row-border)] bg-[var(--kv-chip-bg)] px-2.5 py-1.5 ${disabled ? 'pointer-events-none opacity-45' : ''}`}
      role="group"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
    >
      <span className="text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Widok</span>
      {options.map((option) => (
        <FilterChip key={option.key} active={active === option.key} onClick={() => onChange(option.key)}>
          {option.label}
        </FilterChip>
      ))}
    </div>
  )
}

export function KvShowMore({ remaining, onClick, pageSize = KV_PAGE_SIZE }: { remaining: number; onClick: () => void; pageSize?: number }) {
  if (remaining <= 0) return null
  const format = (value: number) => value.toLocaleString('pl-PL')
  return (
    <div className="flex justify-center pt-3">
      <button type="button" onClick={onClick} className="kv-tab rounded-lg px-5 py-2 text-[15px] font-semibold">
        Pokaż więcej ({format(Math.min(remaining, pageSize))} z {format(remaining)})
      </button>
    </div>
  )
}

// Komunikat w panelu treści (wczytywanie, błąd, brak wyników) — w tym samym miejscu co lista.
export function KvPanelMessage({ children }: { children: ReactNode }) {
  return <div className="px-6 py-12 text-center text-[16px] text-[var(--kv-text-muted)]">{children}</div>
}

export function KvCardLayout<T extends string>({
  title,
  modeSwitch,
  statsIcon,
  stats,
  sidebar,
  tabs,
  activeTab,
  onTabChange,
  tabsAriaLabel,
  activeFilterCount,
  children,
}: {
  title: string
  // Zawsze to samo miejsce pod tytułem; karta bez trybów rezerwuje tę samą wysokość.
  modeSwitch?: ReactNode
  statsIcon: ReactNode
  // Trzy liczby w ramce statystyk (stałe szerokości — te same pozycje na każdej karcie).
  stats: [KvStatsItem, KvStatsItem, KvStatsItem]
  sidebar: ReactNode
  tabs: KvTab<T>[]
  activeTab: T
  onTabChange: (tab: T) => void
  tabsAriaLabel: string
  // Liczba włączonych filtrów (jak na przycisku „Skasuj filtry”) — druga linia dymków z opisem; brak = karta bez filtrów.
  activeFilterCount?: number
  children: ReactNode
}) {
  return (
    <KvFilterStatusContext.Provider value={activeFilterCount ?? null}>
    <main className="kadra-v2 font-barlow min-h-screen px-4 pb-32 pt-8 sm:px-8">
      <div className="mx-auto max-w-[80rem]">
        <KvPageHeader title={title} aside={<KvStatsBox icon={statsIcon} items={stats} />}>
          {modeSwitch ?? <div aria-hidden className="mt-3 h-[44px]" />}
        </KvPageHeader>

        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {/* Panel przyklejony pod górną belką: przesuwa się o jej wysokość (--kv-nav-offset ustawia PublicTopMenu). */}
          <aside className="kv-panel shrink-0 space-y-3 rounded-2xl p-3 transition-[top] duration-200 lg:sticky lg:top-[calc(var(--kv-nav-offset,0px)+1rem)] lg:w-[15rem]">{sidebar}</aside>

          <div className="min-w-0 flex-1">
            <KvTabs tabs={tabs} active={activeTab} onChange={onTabChange} ariaLabel={tabsAriaLabel} />
            <section className="kv-panel space-y-2 rounded-2xl rounded-tl-none p-3 sm:p-4">{children}</section>
          </div>
        </div>
      </div>
    </main>
    </KvFilterStatusContext.Provider>
  )
}
