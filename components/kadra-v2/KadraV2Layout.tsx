'use client'

// Wspólny szkielet kart Kadra V2. Każda karta ma ten sam układ i te same miejsca na elementy
// (tytuł, przełącznik trybu pod tytułem, ramka statystyk, lewy panel filtrów, zakładki, panel treści),
// więc przełączenie karty zmienia tylko treść, a nie układ. Nowa karta = ten szkielet + własna treść.

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import CountryFlag from '@/components/CountryFlag'
import { FilterChip, type KvActiveFilterChip } from '@/components/kadra-v2/KadraV2Filters'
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

// Pasek „Pokaż” nad listą (do 2026-12-08 podpisany „Widok”; w kodzie nadal widoki — `view`): którą listę pokazać
// (widoki, grupowania, przełączniki). Filtry są w lewym panelu, sortowanie w nagłówkach. Ten sam pasek pod spodem jako
// drugi pasek z podpisem według tego, co wybrano wyżej („Na mapie”, „Na wykresie”, nazwa widoku „Gole 2+”).
// Komputer: podpis ma stałą szerokość (`KV_VIEW_LABEL_CLASS`) — przyciski obu pasków zaczynają się w tej samej linii.
// Zawsze jeden rząd (ta sama wysokość na każdej zakładce — nic nie skacze): gdy przyciski się nie mieszczą (telefon) —
// tyle, ile się zmieści, i z prawej „+N” — ile ukrytych, zielonym tekstem (po dotknięciu wszystkie w kolejnych rzędach
// i „−”), jak zakładki (`KvTabs`).
// Wybrany widok i włączone przełączniki zawsze widoczne. Szerokości z niewidocznej kopii, pomiar przy zmianie szerokości.
// Z prawej (opcjonalnie) przełącznik form prezentacji (`KvPresentationSwitch`) — zawsze widoczny, widoki mieszczą się obok.
// Podpis paska (zmierzone 2026-12-08, Barlow Condensed 12 px, wersaliki): „Pokaż” 31 px, „Na mapie” 45, „Gole 2+” 39,
// „Punkty 2+” 53, „Na wykresie” 65. Komputer — stała szerokość = najdłuższy („Na wykresie”); nowy, dłuższy podpis
// rozsunie pasek (min-w) — wtedy poszerzyć tu. Telefon — szerokość naturalna: stała (53 px) zabierała miejsce jednego
// przycisku na najczęstszych zakładkach (Piłkarze → Ogólne „>1 >5”, Występy „Ławka”, Trenerzy „Zagraniczni”),
// a przesunięcie przycisków drugiego paska na wąskim ekranie jest małe (8–22 px).
const KV_VIEW_LABEL_CLASS = 'shrink-0 text-[12px] font-bold uppercase tracking-wider md:min-w-[4.25rem]'
const VIEW_CHIP_CLASS = 'kv-side-item rounded-md border px-2 py-0.5'
const VIEW_CHIP_TEXT = 'block whitespace-nowrap text-[13px] font-semibold'
const VIEW_CHECK_CLASS = 'kv-check-item flex shrink-0 items-center gap-[5px] rounded-md border border-transparent py-0.5 pl-1 pr-1.5'

// Kwadracik pola wyboru (13 px; zaznaczony — zielony z ptaszkiem). Kolory: `.kv-check` w globals.css.
function KvCheckBox({ checked }: { checked: boolean }) {
  return (
    <span aria-hidden className="kv-check grid size-[13px] shrink-0 place-items-center rounded-[3px] border-[1.5px]">
      {checked ? (
        <svg viewBox="0 0 12 12" className="size-[11px]">
          <path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
    </span>
  )
}

// Przełącznik paska „Pokaż” (filtr łączący się z każdym widokiem: „>1”, „Polacy”, „W polu”…) jako pole wyboru,
// nie przycisk (decyzja użytkownika 2026-12-08): widok wybiera się jeden (świecący przycisk), przełączniki zaznacza się
// niezależnie. Wcześniej wyglądały jak widoki i nie było wiadomo, czy „Wszyscy” to filtr jak „>1” (na telefonie nie
// ma nawet kreski między nimi). Bez tła — kosztuje ok. 12 px na przełącznik.
function KvViewCheck({ active, onClick, title, children }: { active: boolean; onClick: () => void; title?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      {...infoTooltip(title, undefined, null)}
      aria-pressed={active}
      className={`${VIEW_CHECK_CLASS} transition-colors ${active ? 'kv-check-item--active' : ''}`}
    >
      <KvCheckBox checked={active} />
      <span className={VIEW_CHIP_TEXT}>{children}</span>
    </button>
  )
}

export function KvViewBar<K extends string>({
  options,
  active,
  onChange,
  ariaLabel,
  label = 'Pokaż',
  disabled = false,
  forms,
  toggles,
  presentation,
}: {
  // title — opis w szarym dymku (np. co pokazuje „>1”).
  options: ReadonlyArray<{ key: K; label: string; title?: string }>
  // null = żaden widok nie świeci się. Widok świeci się także przy włączonym przełączniku („Wszyscy” + ☑ „>1”).
  active: K | null
  onChange: (key: K) => void
  ariaLabel: string
  // Podpis z lewej: „Pokaż” (pasek główny) albo drugi pasek — „Na mapie” / „Na wykresie” (wybór miary), nazwa widoku.
  label?: string
  disabled?: boolean
  // Forma wykresu (2026-12-23, decyzja użytkownika „Słupki / Linia”): druga grupa przycisków po kresce, za widokami —
  // jeden zawsze świeci; przyciski, nie pole wyboru, bo zmieniają rodzaj wykresu, nie tylko liczby.
  forms?: { options: ReadonlyArray<{ key: string; label: string; title?: string }>; active: string; onChange: (key: string) => void }
  // Przełączniki niezależne od widoku — łączą się z każdym (np. „>1” w Sędziach); po kresce, za widokami, jako pola
  // wyboru (`KvViewCheck`).
  toggles?: ReadonlyArray<{ key: string; label: string; title?: string; active: boolean; onToggle: () => void }>
  // Ikonki form prezentacji (Tabela / Wykres / Mapa) — prawy koniec paska.
  presentation?: ReactNode
}) {
  const rowRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<{ available: number; gap: number; label: number; items: number[]; divider: number; more: number } | null>(null)
  const [expanded, setExpanded] = useState(false)
  const items = [
    ...options.map((option) => ({
      key: `v:${option.key}`,
      label: option.label,
      title: option.title,
      active: active === option.key,
      group: 'view' as const,
      toggle: false,
      // Kliknięcie aktywnego przycisku nic nie zmienia (jak przełącznik trybu) — m.in. nie wyrzuca z wykresu ani mapy
      // (zasada serwisu 2026-12-16: nowy widok zaczyna się od tabeli; ten sam widok — bez zmian).
      onClick: () => {
        setExpanded(false)
        if (active !== option.key) onChange(option.key)
      },
    })),
    ...(forms?.options ?? []).map((option) => ({
      key: `f:${option.key}`,
      label: option.label,
      title: option.title,
      active: forms?.active === option.key,
      group: 'form' as const,
      toggle: false,
      onClick: () => {
        setExpanded(false)
        if (forms && forms.active !== option.key) forms.onChange(option.key)
      },
    })),
    ...(toggles ?? []).map((toggle) => ({ key: `t:${toggle.key}`, label: toggle.label, title: toggle.title, active: toggle.active, group: 'toggle' as const, toggle: true, onClick: toggle.onToggle })),
  ]
  const itemsKey = items.map((item) => `${item.key}:${item.label}`).join('|')
  const hasPresentation = Boolean(presentation)

  useLayoutEffect(() => {
    const row = rowRef.current
    const measure = measureRef.current
    if (!row || !measure) return
    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(row)
      const widths = [...measure.children].map((child) => child.getBoundingClientRect().width)
      const gap = parseFloat(style.columnGap) || 0
      const end = endRef.current?.getBoundingClientRect().width ?? 0
      // Kopia: podpis, pozycje, kreska (na telefonie 0), „+”. Przełącznik form z prawej zabiera swoją szerokość.
      setFit({
        available: row.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - (end > 0 ? end + gap : 0),
        gap,
        label: widths[0] ?? 0,
        items: widths.slice(1, -2),
        divider: widths[widths.length - 2] ?? 0,
        more: widths[widths.length - 1] ?? 0,
      })
    })
    observer.observe(row)
    if (endRef.current) observer.observe(endRef.current)
    return () => observer.disconnect()
  // Podpis w zależnościach: drugi pasek zmienia podpis bez zmiany przycisków (np. „Gole 2+” → „Asysty 2+”).
  }, [itemsKey, hasPresentation, label])

  // Szerokość rzędu z wybranymi pozycjami (kreska przed pierwszą formą i przed pierwszym przełącznikiem).
  const rowWidth = (indices: readonly number[]) => {
    if (!fit) return 0
    let total = fit.label
    for (const index of indices) total += fit.gap + (fit.items[index] ?? 0)
    if (fit.divider > 0) {
      for (const group of ['form', 'toggle'] as const) {
        if (indices.some((index) => items[index]?.group === group)) total += fit.gap + fit.divider
      }
    }
    return total
  }
  const allIndices = items.map((_, index) => index)
  const overflow = fit !== null && rowWidth(allIndices) > fit.available + 0.5
  let shown = new Set(allIndices)
  if (fit && overflow && !expanded) {
    // Najpierw wybrane (aktywne), potem kolejne od lewej, dopóki mieszczą się obok „+”.
    const budget = fit.available - fit.gap - fit.more
    shown = new Set(allIndices.filter((index) => items[index].active))
    for (const index of allIndices) {
      if (shown.has(index)) continue
      if (rowWidth([...shown, index]) > budget + 0.5) break
      shown.add(index)
    }
  }
  const firstForm = allIndices.find((index) => items[index].group === 'form' && shown.has(index))
  const firstToggle = allIndices.find((index) => items[index].toggle && shown.has(index))

  return (
    <div className="relative">
      <div
        ref={rowRef}
        className={`kv-view-bar flex items-center gap-x-2 gap-y-1.5 rounded-lg border border-[var(--kv-row-border)] bg-[var(--kv-chip-bg)] px-2.5 py-1.5 ${expanded ? 'flex-wrap' : 'flex-nowrap overflow-x-clip'} ${disabled ? 'pointer-events-none opacity-45' : ''}`}
        role="group"
        aria-label={ariaLabel}
        aria-disabled={disabled || undefined}
      >
        <span className={`${KV_VIEW_LABEL_CLASS} text-[var(--kv-text-subtle)]`}>{label}</span>
        {items.map((item, index) =>
          shown.has(index) ? (
            <Fragment key={item.key}>
              {/* Kreska — tylko po przyciskach widoków (belka z samym polem, np. Wygładź, zaczyna się od pola). */}
              {(index === firstToggle || index === firstForm) && index > 0 ? <span aria-hidden className="h-5 w-px shrink-0 bg-[var(--kv-row-border)] max-md:hidden" /> : null}
              {item.toggle ? (
                <KvViewCheck active={item.active} onClick={item.onClick} title={item.title}>
                  {item.label}
                </KvViewCheck>
              ) : (
                <FilterChip active={item.active} onClick={item.onClick} title={item.title}>
                  {item.label}
                </FilterChip>
              )}
            </Fragment>
          ) : null
        )}
        {overflow ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={expanded ? `Zwiń przyciski paska ${label}` : `Rozwiń wszystkie przyciski paska ${label} (jeszcze ${items.length - shown.size})`}
            onClick={() => setExpanded((value) => !value)}
            className="shrink-0 rounded-md border border-transparent px-2 py-0.5 text-[var(--kv-green-bright)] hover:underline"
          >
            <span className={`${VIEW_CHIP_TEXT} font-bold`}>{expanded ? '−' : `+${items.length - shown.size}`}</span>
          </button>
        ) : null}
        {presentation ? (
          <div ref={endRef} className="ml-auto flex shrink-0 items-center">
            {presentation}
          </div>
        ) : null}
      </div>
      {/* Niewidoczna kopia do pomiaru: podpis, wszystkie pozycje, kreska, „+”. W pudełku 0×0 z przycinaniem — nie
          poszerza strony (na telefonie szersza strona wypychała panel filtrów i pasek karty poza ekran). */}
      <div aria-hidden className="pointer-events-none invisible absolute left-0 top-0 h-0 w-0 overflow-hidden">
        <div ref={measureRef} className="flex w-max items-center">
          <span className={KV_VIEW_LABEL_CLASS}>{label}</span>
          {items.map((item) =>
            item.toggle ? (
              <span key={item.key} className={VIEW_CHECK_CLASS}>
                <KvCheckBox checked={false} />
                <span className={VIEW_CHIP_TEXT}>{item.label}</span>
              </span>
            ) : (
              <span key={item.key} className={`${VIEW_CHIP_CLASS} border-transparent`}>
                <span className={VIEW_CHIP_TEXT}>{item.label}</span>
              </span>
            )
          )}
          <span className="h-5 w-px max-md:hidden" />
          <span className="rounded-md border border-transparent px-2 py-0.5">
            <span className={`${VIEW_CHIP_TEXT} font-bold`}>+8</span>
          </span>
        </div>
      </div>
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

// Druga belka przy wykresie, który pokazuje jedną rzecz (zasada drugiej belki, decyzja użytkownika 2026-12-14): jeden
// zapalony przycisk z nazwą tego, co jest na wykresie — mówi, co widać, i każdy wykres ma ten sam układ. Mapa z jedną
// miarą — to samo z belką „Na mapie” (`on="map"`).
export function KvChartNameBar({ label, title, on = 'chart' }: { label: string; title: string; on?: 'chart' | 'map' }) {
  const bar = on === 'map' ? 'Na mapie' : 'Na wykresie'
  return (
    <KvViewBar<'single'>
      label={bar}
      ariaLabel={`${bar} — co pokazuje`}
      active="single"
      onChange={() => {}}
      options={[{ key: 'single', label, title }]}
    />
  )
}

// Komunikat w panelu treści (wczytywanie, błąd, brak wyników) — w tym samym miejscu co lista.
export function KvPanelMessage({ children }: { children: ReactNode }) {
  return <div className="px-6 py-12 text-center text-[16px] text-[var(--kv-text-muted)]">{children}</div>
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

// Ile pigułek aktywnych filtrów mieści się w pasku (dalej „+N” z pełną listą w dymku).
const BAR_CHIP_LIMIT = 4

export function KvCardLayout<T extends string>({
  title,
  shortTitle,
  modeSwitch,
  modeLabel,
  view,
  activeFilters,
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
  // Krótka nazwa karty do paska (np. „Piłkarze”); brak = pełny tytuł.
  shortTitle?: string
  // Zawsze to samo miejsce pod tytułem; karta bez trybów rezerwuje tę samą wysokość.
  modeSwitch?: ReactNode
  // Nazwa wybranego trybu (np. „Rywale”) — do paska karty.
  modeLabel?: string
  // Bieżący widok (pasek „Pokaż”) — w pasku karty; brak = zakładka bez paska „Pokaż”.
  view?: { label: string; isDefault: boolean }
  // Działające filtry — zielone pigułki z „×” w pasku karty (komputer).
  activeFilters?: KvActiveFilterChip[]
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
  const compactRef = useRef<HTMLDivElement | null>(null)
  // Głowa karty (tytuł, tryb, ramka statystyk) poza ekranem → wąski pasek karty u góry.
  const [collapsed, setCollapsed] = useState(false)
  // Telefon: panel filtrów wysuwany od dołu.
  const [filtersOpen, setFiltersOpen] = useState(false)

  // Liczby i „↑” w pasku karty. Komputer: gdy tylko ramka statystyk wchodzi pod pasek (wcześniej czekało na zniknięcie
  // całej głowy karty — ramka stoi u góry, więc była luka: ramka już zasłonięta, a liczb w pasku jeszcze nie ma).
  // Telefon (ramka schowana): gdy cała głowa karty zniknie pod paskiem. Pomiar przy przewijaniu (raz na klatkę).
  useEffect(() => {
    const head = headRef.current
    const bar = compactRef.current
    if (!head || !bar) return
    let frame = 0
    const check = () => {
      frame = 0
      const barBottom = bar.getBoundingClientRect().bottom
      const stats = head.querySelector<HTMLElement>('.kv-stats-box')
      const edge = stats && stats.offsetParent !== null ? stats.getBoundingClientRect().top : head.getBoundingClientRect().bottom
      setCollapsed(edge < barBottom)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check)
    }
    schedule()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      cancelAnimationFrame(frame)
    }
  }, [])

  // Pasek karty jest na stałe (od 2026-11-30): jego wysokość (zmierzona, z dolną kreską — telefon 41 px, komputer
  // 45 px) podaje --kv-compact-offset dla przyklejonych elementów pod nim (panel filtrów, nagłówki tabel —
  // .kv-sticky-head). Mierzona, nie ze zmiennej CSS — działa także przy nieodświeżonych stylach.
  useEffect(() => {
    const root = document.documentElement
    const bar = compactRef.current
    if (!bar) return
    const apply = () => root.style.setProperty('--kv-compact-offset', `${bar.getBoundingClientRect().height}px`)
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(bar)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--kv-compact-offset')
    }
  }, [])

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
  const chips = activeFilters ?? []
  const shownChips = chips.slice(0, BAR_CHIP_LIMIT)
  const hiddenChips = chips.slice(BAR_CHIP_LIMIT)

  return (
    <KvFilterStatusContext.Provider value={activeFilterCount ?? null}>
    <main className="kadra-v2 font-barlow min-h-screen px-4 pb-32 pt-8 max-[340px]:[--kv-date-col-m:3.125rem] sm:px-8">
      {/* Pasek karty — na stałe, pod górną belką (w układzie strony: nie zasłania głowy karty).
          Komputer: karta · tryb · zakładka │ Pokaż │ aktywne filtry; po przewinięciu (gdy zniknie ramka statystyk)
          trzy liczby i „↑” (miejsce zarezerwowane — nic się nie przesuwa).
          Telefon: trzy liczby (ramka statystyk w głowie karty jest schowana) │ „Filtry (N)” │ „↑” po przewinięciu. */}
      <div ref={compactRef} className="kv-compact sticky z-30 -mx-4 -mt-8 mb-8 sm:-mx-8" style={{ top: 'var(--kv-nav-offset, 0px)' }}>
        <div className="mx-auto flex h-10 max-w-[80rem] items-center gap-3 px-4 sm:px-8 lg:h-11">
          {/* Komputer: kontekst, widok, filtry */}
          <div className="hidden min-w-0 flex-1 items-center gap-3 lg:flex">
            <button type="button" onClick={scrollToTop} className="flex shrink-0 items-center gap-2 text-left" aria-label={`${title} — na górę karty`}>
              <CountryFlag fifaCode="POL" countryName="Polska" glossy={false} className="h-[14px] w-[21px] shrink-0 rounded-[2px]" />
              <span className="whitespace-nowrap text-[18px] font-bold">{shortTitle ?? title}</span>
              {modeLabel ? <span className="whitespace-nowrap text-[15px] font-semibold text-[var(--kv-text-muted)]">· {modeLabel}</span> : null}
              {activeTabLabel ? <span className="whitespace-nowrap text-[15px] font-semibold text-[var(--kv-text-muted)]">· {activeTabLabel}</span> : null}
            </button>
            {view ? (
              <>
                <span aria-hidden className="h-5 w-px shrink-0 bg-[var(--kv-divider)]" />
                <span className="flex shrink-0 items-baseline gap-1.5 whitespace-nowrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Pokaż</span>
                  <span className={`text-[14px] font-semibold ${view.isDefault ? 'text-[var(--kv-text-muted)]' : 'text-[var(--kv-green-bright)]'}`}>{view.label}</span>
                </span>
              </>
            ) : null}
            {chips.length > 0 ? (
              <>
                <span aria-hidden className="h-5 w-px shrink-0 bg-[var(--kv-divider)]" />
                <div className="flex min-w-0 items-center gap-1 overflow-hidden">
                  {shownChips.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={chip.onRemove}
                      aria-label={`Wyłącz filtr: ${chip.label}`}
                      data-tooltip="Wyłącz ten filtr"
                      className="kv-side-item kv-side-item--active inline-flex min-w-0 max-w-[10rem] shrink items-center gap-1 rounded-md px-1.5 py-0.5"
                    >
                      <span className="truncate text-[12px] font-semibold text-[var(--kv-green-bright)]">{chip.label}</span>
                      <span aria-hidden className="text-[13px] font-bold leading-none text-[var(--kv-text-muted)]">×</span>
                    </button>
                  ))}
                  {hiddenChips.length > 0 ? (
                    <span className="shrink-0 rounded-md px-1 text-[12px] font-semibold text-[var(--kv-green-bright)]" data-tooltip={hiddenChips.map((chip) => chip.label).join('\n')}>
                      +{hiddenChips.length}
                    </span>
                  ) : null}
                </div>
              </>
            ) : null}
          </div>
          {/* Komputer: trzy liczby po przewinięciu (miejsce zarezerwowane) */}
          <div aria-hidden={!collapsed} className={`hidden shrink-0 items-center gap-3 text-[14px] lg:flex ${collapsed ? '' : 'invisible'}`}>
            {stats.map((item, index) => (
              <span key={item.label} className="whitespace-nowrap">
                {index > 0 ? <span className="mr-3 text-[var(--kv-text-subtle)]">·</span> : null}
                <span className="font-bold tabular-nums">{item.value}</span> <span className="text-[var(--kv-text-muted)]">{item.label}</span>
              </span>
            ))}
          </div>
          {/* Telefon: trzy liczby (liczba nad podpisem) */}
          <div className="flex min-w-0 flex-1 items-center gap-1.5 lg:hidden">
            {stats.map((item, index) => (
              <div key={item.label} className="flex min-w-0 flex-1 items-center gap-1.5">
                {index > 0 ? <span aria-hidden className="h-6 w-px shrink-0 bg-[var(--kv-divider)]" /> : null}
                <div className="flex min-w-0 flex-1 flex-col items-center leading-none">
                  <span className="text-[14px] font-bold tabular-nums">{item.value}</span>
                  <span className="mt-0.5 line-clamp-2 text-center text-[10px] font-medium leading-[1.1] text-[var(--kv-text-muted)]">{item.label}</span>
                </div>
              </div>
            ))}
          </div>
          {activeFilterCount !== undefined ? (
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className={`kv-side-item shrink-0 rounded-lg px-2.5 py-1 lg:hidden ${filterCount > 0 ? 'kv-side-item--active' : ''}`}
            >
              <span className={`whitespace-nowrap text-[14px] font-semibold ${filterCount > 0 ? 'text-[var(--kv-green-bright)]' : ''}`}>{filtersLabel}</span>
            </button>
          ) : null}
          <button
            type="button"
            tabIndex={collapsed ? 0 : -1}
            aria-hidden={!collapsed}
            onClick={scrollToTop}
            aria-label="Na górę karty"
            data-tooltip="Na górę karty"
            className={`kv-chip inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[16px] font-bold ${collapsed ? '' : 'invisible'}`}
          >
            ↑
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-[80rem]">
        <div ref={headRef}>
          {/* Telefon: ramka statystyk schowana — trzy liczby są na stałe w pasku karty. */}
          <KvPageHeader title={title} aside={<div className="max-lg:hidden"><KvStatsBox icon={statsIcon} items={stats} /></div>}>
            {/* Karta bez trybów: niewidoczna kopia przełącznika (ta sama budowa = ta sama wysokość co na innych kartach). */}
            {modeSwitch ?? (
              <div aria-hidden className="kv-panel invisible mt-3 inline-flex rounded-xl p-1">
                {/* Ramka jak w przycisku aktywnego trybu (kv-tab: 1 px). */}
                <span className="rounded-lg border border-transparent px-5 py-1.5 text-[16px] font-bold">&nbsp;</span>
              </div>
            )}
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
            <KvTabs tabs={tabs} active={activeTab} onChange={onTabChange} ariaLabel={tabsAriaLabel} />
            <section className="kv-panel space-y-2 rounded-2xl rounded-tl-none p-2 sm:p-4">{children}</section>
          </div>
        </div>
      </div>
    </main>
    </KvFilterStatusContext.Provider>
  )
}
