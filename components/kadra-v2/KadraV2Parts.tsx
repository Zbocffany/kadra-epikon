'use client'

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import CountryFlag from '@/components/CountryFlag'
import { ChevronDownIcon, HistoryIcon } from '@/components/kadra-v2/KadraV2Icons'
import { infoTooltip, useKvFilterCount, type KvFilterDependence } from '@/components/kadra-v2/KadraV2Tooltip'

// Wspólne klocki wyglądu „Kadra V2” (paleta: sekcja KADRA V2 w app/globals.css).

// Ikona dawnych nazw przy nazwie w wierszu (stadion — Miasta i stadiony, klub — Kluby) zamiast dopisku „1 dawna nazwa”
// (decyzja użytkownika 2026-12-30): po najechaniu dymek z nagłówkiem i nazwami z latami, każda w osobnej linijce.
// Nagłówek „Dawne nazwy …” przy jednej nazwie przechodzi w „Dawna nazwa …”. Telefon bez ikony (dymek pokazuje się
// tylko po najechaniu myszą) — dawne nazwy w linijce nad meczami w rozwinięciu.
export function KvFormerNamesIcon({ title, names }: { title: string; names: readonly string[] }) {
  if (names.length === 0) return null
  const heading = names.length === 1 ? title.replace(/^Dawne nazwy/, 'Dawna nazwa') : title
  const text = `${heading}:\n${names.join('\n')}`
  return (
    <span role="img" aria-label={text} data-tooltip={text} className="inline-flex shrink-0 text-[var(--kv-text-muted)] hover:text-[var(--kv-text)] max-md:hidden">
      <HistoryIcon className="h-[15px] w-[15px]" />
    </span>
  )
}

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
  // Długa nazwa w dwóch linijkach, mniejszą czcionką (13 px, ciasno — wysokość paska zakładek bez zmian); `label` —
  // pełna nazwa (pasek karty, czytniki ekranu). Wyjątek, nie wzór: dziś tylko Piłkarze → „Debiuty i pożegnania”
  // (decyzja użytkownika 2026-12-21 — w jednej linijce ostatnia zakładka chowała się pod „+1”).
  lines?: readonly [string, string]
}

const TAB_CLASS = 'kv-tab relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-0 px-3 py-3 text-[17px] font-semibold transition-colors sm:px-5'
const TAB_MORE_CLASS = 'kv-tab relative inline-flex shrink-0 items-center justify-center border-b-0 px-2.5 py-3 transition-colors'
// „+N” / „−” na spanie (globalne `button { font: inherit }` nadpisuje klasy tekstu na <button>); wysokość jak zakładka.
// Zielony tekst (kolor odnośników — „klikalne”), bez ramki i tła — nie myli się z wybraną zakładką (2026-12-03).
const TAB_MORE_SIGN = 'inline-block min-w-4 whitespace-nowrap text-center text-[20px] font-bold leading-6 text-[var(--kv-green-bright)]'

// Zakładki karty. Gdy wszystkie się nie mieszczą (telefon): tyle, ile się zmieści, i z prawej „+N” (ile ukrytych) — po
// dotknięciu wszystkie (w kolejnych rzędach) i „−” do zwinięcia. „+N” tylko wtedy, gdy coś się nie mieści; aktywna zakładka
// zawsze widoczna (zajmuje ostatnie miejsce, jeśli wypadłaby za „+”). Szerokości z niewidocznej kopii, pomiar przy
// zmianie szerokości (ResizeObserver).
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
  const rowRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLDivElement>(null)
  // Ile zakładek mieści się obok „+” (null = wszystkie się mieszczą).
  const [fit, setFit] = useState<number | null>(null)
  const [expanded, setExpanded] = useState(false)
  const tabsKey = tabs.map((tab) => `${tab.key}:${tab.label}`).join('|')

  useLayoutEffect(() => {
    const row = rowRef.current
    const measure = measureRef.current
    if (!row || !measure) return
    const observer = new ResizeObserver(() => {
      const widths = [...measure.children].map((child) => (child as HTMLElement).getBoundingClientRect().width)
      const moreWidth = widths.pop() ?? 0
      const available = row.clientWidth
      if (widths.reduce((sum, width) => sum + width, 0) <= available + 0.5) {
        setFit(null)
        return
      }
      let used = moreWidth
      let count = 0
      for (const width of widths) {
        if (used + width > available + 0.5) break
        used += width
        count += 1
      }
      setFit(Math.max(1, count))
    })
    observer.observe(row)
    return () => observer.disconnect()
  }, [tabsKey])

  const overflow = fit !== null && fit < tabs.length
  const activeIndex = tabs.findIndex((tab) => tab.key === active)
  const shown = !overflow || expanded
    ? tabs
    : activeIndex < fit
      ? tabs.slice(0, fit)
      : [...tabs.slice(0, fit - 1), tabs[activeIndex]]

  const renderContent = (tab: KvTab<K>, isActive: boolean) => {
    const iconColor = tab.keepIconColors ? '' : isActive ? 'text-[#fff]' : 'text-[var(--kv-icon)]'
    return (
      <>
        {tab.icon(`h-6 w-6 ${iconColor}`)}
        {tab.lines ? (
          <span className="flex flex-col text-left text-[13px] leading-[13px]">
            <span>{tab.lines[0]}</span>
            <span>{tab.lines[1]}</span>
          </span>
        ) : tab.label}
      </>
    )
  }

  return (
    <div className="relative">
      <div ref={rowRef} role="tablist" className={`flex ${expanded ? 'flex-wrap' : 'flex-nowrap overflow-x-clip'}`} aria-label={ariaLabel}>
        {shown.map((tab, index) => {
          const isActive = active === tab.key
          const isLast = index === shown.length - 1 && !overflow
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setExpanded(false)
                // Aktywna zakładka — bez zmian (nie zeruje widoku, sortowania ani formy).
                if (!isActive) onChange(tab.key)
              }}
              className={`${TAB_CLASS} ${index === 0 ? 'rounded-tl-xl' : ''} ${isLast ? 'rounded-tr-xl' : ''} ${isActive ? 'kv-tab--active rounded-t-xl' : ''}`}
            >
              {renderContent(tab, isActive)}
              {isActive ? <span aria-hidden className="absolute inset-x-6 bottom-1 h-[3px] rounded-full bg-[var(--kv-green-bright)]" /> : null}
            </button>
          )
        })}
        {overflow ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={expanded ? 'Zwiń zakładki' : `Pokaż wszystkie zakładki (jeszcze ${tabs.length - shown.length})`}
            onClick={() => setExpanded((value) => !value)}
            className={`${TAB_MORE_CLASS} rounded-tr-xl`}
          >
            <span className={TAB_MORE_SIGN}>{expanded ? '−' : `+${tabs.length - shown.length}`}</span>
          </button>
        ) : null}
      </div>
      {/* Niewidoczna kopia do pomiaru szerokości: wszystkie zakładki + „+”. W pudełku 0×0 z przycinaniem — nie
          poszerza strony (na telefonie szersza strona wypychała panel filtrów i pasek karty poza ekran). */}
      <div aria-hidden className="pointer-events-none invisible absolute left-0 top-0 h-0 w-0 overflow-hidden">
        <div ref={measureRef} className="flex w-max">
          {tabs.map((tab) => (
            <span key={tab.key} className={TAB_CLASS}>
              {renderContent(tab, false)}
            </span>
          ))}
          {/* „+8” — szerokość zapasu na najszerszą liczbę ukrytych. */}
          <span className={TAB_MORE_CLASS}>
            <span className={TAB_MORE_SIGN}>+8</span>
          </span>
        </div>
      </div>
    </div>
  )
}
