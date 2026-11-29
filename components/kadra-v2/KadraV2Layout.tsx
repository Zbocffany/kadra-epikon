'use client'

// Wspólny szkielet kart Kadra V2. Każda karta ma ten sam układ i te same miejsca na elementy
// (tytuł, przełącznik trybu pod tytułem, ramka statystyk, lewy panel filtrów, zakładki, panel treści),
// więc przełączenie karty zmienia tylko treść, a nie układ. Nowa karta = ten szkielet + własna treść.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import CountryFlag from '@/components/CountryFlag'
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
  // title — opis w szarym dymku (np. co pokazuje „>1”).
  options: ReadonlyArray<{ key: K; label: string; title?: string }>
  active: K
  onChange: (key: K) => void
  ariaLabel: string
  disabled?: boolean
}) {
  return (
    <div
      className={`kv-view-bar flex items-center gap-2 overflow-x-auto whitespace-nowrap rounded-lg border border-[var(--kv-row-border)] bg-[var(--kv-chip-bg)] px-2.5 py-1.5 ${disabled ? 'pointer-events-none opacity-45' : ''}`}
      role="group"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
    >
      <span className="text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Widok</span>
      {options.map((option) => (
        <FilterChip key={option.key} active={active === option.key} onClick={() => onChange(option.key)} title={option.title}>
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

// Wysokość paska karty (zwiniętej głowy) — musi się zgadzać z klasą h-11 paska.
const COMPACT_HEIGHT = '44px'

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

export function KvCardLayout<T extends string>({
  title,
  modeSwitch,
  modeLabel,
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
  // Nazwa wybranego trybu (np. „Rywale”) — do paska karty po przewinięciu.
  modeLabel?: string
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
  const headRef = useRef<HTMLDivElement | null>(null)
  // Głowa karty (tytuł, tryb, ramka statystyk) poza ekranem → wąski pasek karty u góry.
  const [collapsed, setCollapsed] = useState(false)
  // Telefon: panel filtrów wysuwany od dołu.
  const [filtersOpen, setFiltersOpen] = useState(false)

  useEffect(() => {
    const head = headRef.current
    if (!head) return
    const observer = new IntersectionObserver(
      ([entry]) => setCollapsed(!entry.isIntersecting && entry.boundingClientRect.top < 0),
      { rootMargin: '-60px 0px 0px 0px' }
    )
    observer.observe(head)
    return () => observer.disconnect()
  }, [])

  // Wysokość paska dla przyklejonych elementów (panel filtrów, nagłówki tabel — .kv-sticky-head).
  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--kv-compact-offset', collapsed ? COMPACT_HEIGHT : '0px')
    return () => {
      root.style.removeProperty('--kv-compact-offset')
    }
  }, [collapsed])

  useEffect(() => {
    if (!filtersOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFiltersOpen(false)
    }
    window.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [filtersOpen])

  const activeTabLabel = tabs.find((tab) => tab.key === activeTab)?.label ?? null
  const filterCount = activeFilterCount ?? 0
  const filtersLabel = `Filtry${filterCount > 0 ? ` (${filterCount})` : ''}`

  return (
    <KvFilterStatusContext.Provider value={activeFilterCount ?? null}>
    <main className="kadra-v2 font-barlow min-h-screen px-4 pb-32 pt-8 sm:px-8">
      {/* Pasek karty: pojawia się, gdy głowa karty zniknie z ekranu; przesuwa się pod górną belką. */}
      <div
        aria-hidden={!collapsed}
        className={`kv-compact fixed inset-x-0 z-30 transition-[transform,opacity,top] duration-200 motion-reduce:transition-none ${collapsed ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-full opacity-0'}`}
        style={{ top: 'var(--kv-nav-offset, 0px)' }}
      >
        <div className="mx-auto flex h-11 max-w-[80rem] items-center gap-3 px-4 sm:px-8">
          <button type="button" tabIndex={collapsed ? 0 : -1} onClick={scrollToTop} className="flex min-w-0 items-center gap-2 text-left" aria-label={`${title} — na górę karty`}>
            <CountryFlag fifaCode="POL" countryName="Polska" glossy={false} className="h-[14px] w-[21px] shrink-0 rounded-[2px]" />
            {/* Wąski ekran: skraca się tytuł, tryb zostaje cały. */}
            <span className="min-w-0 truncate text-[19px] font-bold">{title}</span>
            {/* Tryb widać zawsze (na telefonie też), zakładkę — od szerokości sm. */}
            {modeLabel ? <span className="shrink-0 whitespace-nowrap text-[15px] font-semibold text-[var(--kv-text-muted)]">· {modeLabel}</span> : null}
            {activeTabLabel ? <span className="hidden min-w-0 truncate text-[15px] font-semibold text-[var(--kv-text-muted)] sm:inline">· {activeTabLabel}</span> : null}
          </button>
          <div className="ml-auto hidden items-center gap-3 text-[14px] md:flex">
            {stats.map((item, index) => (
              <span key={item.label} className="whitespace-nowrap">
                {index > 0 ? <span className="mr-3 text-[var(--kv-text-subtle)]">·</span> : null}
                <span className="font-bold tabular-nums">{item.value}</span> <span className="text-[var(--kv-text-muted)]">{item.label}</span>
              </span>
            ))}
          </div>
          {activeFilterCount !== undefined ? (
            <>
              <button type="button" tabIndex={collapsed ? 0 : -1} onClick={() => setFiltersOpen(true)} className="kv-tab ml-auto shrink-0 rounded-lg px-3 py-1 text-[14px] font-semibold md:ml-0 lg:hidden">
                {filtersLabel}
              </button>
              {filterCount > 0 ? (
                <button type="button" tabIndex={collapsed ? 0 : -1} onClick={scrollToTop} className="kv-chip hidden shrink-0 rounded-lg px-2.5 py-1 text-[13px] font-semibold lg:inline-flex" data-tooltip="Włączone filtry — przejdź do panelu filtrów">
                  {filtersLabel}
                </button>
              ) : null}
            </>
          ) : null}
          <button type="button" tabIndex={collapsed ? 0 : -1} onClick={scrollToTop} aria-label="Na górę karty" data-tooltip="Na górę karty" className="kv-chip inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[16px] font-bold max-md:ml-0">
            ↑
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-[80rem]">
        <div ref={headRef}>
          <KvPageHeader title={title} aside={<KvStatsBox icon={statsIcon} items={stats} />}>
            {modeSwitch ?? <div aria-hidden className="mt-3 h-[44px]" />}
          </KvPageHeader>
        </div>

        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {/* Jeden panel filtrów: na komputerze przyklejony z lewej (pod górną belką i paskiem karty),
              na telefonie schowany i wysuwany od dołu przyciskiem „Filtry” (bez drugiej kopii filtrów). */}
          <aside
            className={`kv-panel shrink-0 space-y-3 rounded-2xl p-3 transition-[top] duration-200 lg:sticky lg:top-[calc(var(--kv-nav-offset,0px)+var(--kv-compact-offset,0px)+1rem)] lg:w-[15rem] ${
              filtersOpen ? 'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-50 max-lg:max-h-[85dvh] max-lg:overflow-y-auto max-lg:rounded-b-none max-lg:pb-6' : 'max-lg:hidden'
            }`}
          >
            {filtersOpen ? (
              <div className="flex items-center justify-between pb-1 lg:hidden">
                <h2 className="text-[19px] font-bold">Filtry</h2>
                <button type="button" onClick={() => setFiltersOpen(false)} className="kv-tab kv-tab--active rounded-lg px-4 py-1.5 text-[15px] font-semibold">
                  Gotowe
                </button>
              </div>
            ) : null}
            {sidebar}
          </aside>
          {filtersOpen ? <div aria-hidden className="fixed inset-0 z-40 bg-black/55 lg:hidden" onClick={() => setFiltersOpen(false)} /> : null}

          <div className="min-w-0 flex-1">
            {activeFilterCount !== undefined ? (
              <button type="button" onClick={() => setFiltersOpen(true)} className="kv-tab mb-3 w-full rounded-xl px-4 py-2.5 text-[16px] font-semibold lg:hidden">
                {filtersLabel}
              </button>
            ) : null}
            <KvTabs tabs={tabs} active={activeTab} onChange={onTabChange} ariaLabel={tabsAriaLabel} />
            <section className="kv-panel space-y-2 rounded-2xl rounded-tl-none p-3 sm:p-4">{children}</section>
          </div>
        </div>
      </div>
    </main>
    </KvFilterStatusContext.Provider>
  )
}
