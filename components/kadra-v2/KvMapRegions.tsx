'use client'

// Wspólne części map kart V2 z obszarami — mapa świata (`KvWorldMap`: Sędziowie, Mecze → Wszystkie i Frekwencja) i mapa województw
// (`KvPolandMap`: Mecze → Frekwencja): typy obszaru i miary, zestawienie obszarów (pasek + wartość), kafelek obszaru bez
// kształtu na mapie, szczegóły wybranego obszaru (trzy liczby + lista) i legenda klas. Lekki moduł (bez granic krajów) —
// mapa województw nie pobiera mapy świata. Mapa Polski „Skąd pochodzą” (BirthMap) ma własne części (grupy zawodników).

import { useState, type CSSProperties, type KeyboardEvent } from 'react'
import CountryFlag from '@/components/CountryFlag'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import { ChevronDownIcon } from '@/components/kadra-v2/KadraV2Icons'
import { regionMapClassLabel, regionMapStep } from '@/lib/public/maps/mapClasses'
import { formatNumber, pluralPl } from '@/lib/public/format'

export type MapMetric = {
  label: string
  format: (value: number) => string
  // Liczba (suma) — skala w naturalnych przerwach; inaczej średnia albo procent — w kwantylach.
  integer: boolean
  // Zero to wynik (Pkt/mecz 0,00), nie brak danych.
  zeroCounts?: boolean
  // Stałe klasy zamiast przerw / kwantyli: górne granice (rosnąco, ostatnia obejmuje resztę) i podpisy w legendzie —
  // np. epoki pierwszego meczu (do 2026-12-14 miara „Pierwszy mecz” w Meczach; dziś nieużywane — zostaje dla animacji
  // „kolejni rywale Polski” z TODO).
  fixed?: { bounds: readonly number[]; labels: readonly string[] }
  // Mniejsza wartość = „więcej” (rok pierwszego meczu — wcześniej = dłużej): ciemniejszy kolor, dłuższy pasek, wyżej
  // w zestawieniu.
  lowerFirst?: boolean
}

// Pozycja w rozwinięciu wiersza listy (np. zawodnik klubu): nazwa i liczby słowami („37 występów · 14 goli”).
export type MapSubRow = { key: string; name: string; href: string; detail: string }

// `children` — wiersz się rozwija (strzałka przy nazwie; mapa klubów: zawodnicy klubu).
export type MapRow = { key: string; name: string; href: string; sub?: string; values: readonly [string, string]; children?: readonly MapSubRow[] }

// Kilka list w szczegółach obszaru — zakładki nad listą (mapa klubów: Kluby / Zawodnicy). Bez nich — jedna lista
// `rows` z nagłówkiem `rowHeader` mapy.
export type MapList = { key: string; label: string; header: readonly [string, string, string]; rows: readonly MapRow[] }

// Obszar na mapie i w panelu. Liczby i listę liczy karta (ta sama lista co tabela).
export type MapRegion = {
  key: string
  name: string
  // Bieżący kod FIFA — dopasowanie do kształtu na mapie świata i flaga; bez kształtu (NRD) — kafelek pod listą.
  // Województwa: null (bez flagi).
  fifa: string | null
  value: number | null
  // Podstawa miary w polu pod mapą (np. „bilans 2-1-0 w 3 meczach”).
  basis?: string | null
  // Liczby obszaru w polu pod mapą i pod nazwą w panelu (np. „3 sędziów · 5 meczów”).
  summary: string
  // Pierwsze nazwy w polu pod mapą (nazwiska, miasta).
  names: readonly string[]
  // Dopisek pod nazwą (np. „W tym sędziowie z: RFN”).
  note?: string
  tiles: ReadonlyArray<readonly [label: string, value: string, note: string | null]>
  rows: readonly MapRow[]
  lists?: readonly MapList[]
  // Odnośniki pod liczbami w szczegółach (mapa miast: „Strona miasta →”; stadionów — też „Mecze na stadionie →”).
  links?: ReadonlyArray<{ href: string; label: string }>
}

export const MAP_PAGE = 20
export const MAP_ROWS_PAGE = 12
// Rozwinięty wiersz listy: tyle pozycji na start i po każdym „Pokaż więcej”.
const SUB_ROWS_PAGE = 10
export const MAP_CAPS = 'text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]'

// Ujęcie mapy (Europa / Świat; Kluby — także Polska: mapa województw w miejscu mapy świata, 2026-12-27) — przyciski
// w nagłówku mapy, w tym samym miejscu na mapie świata i mapie Polski.
export type MapFrameOption = { key: string; label: string }

export function KvMapFrameSwitch({ options, active, onChange }: { options: readonly MapFrameOption[]; active: string; onChange: (key: string) => void }) {
  return (
    <div className="flex shrink-0 gap-1" role="group" aria-label="Ujęcie mapy">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-pressed={active === option.key}
          onClick={() => {
            if (option.key !== active) onChange(option.key)
          }}
          className={`kv-side-item rounded-md px-2 py-0.5 text-[12px] font-semibold ${active === option.key ? 'kv-side-item--active' : ''}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
export const MAP_PANEL = 'rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)]'

// Kolejność: wartość malejąco (brak — na końcu), potem nazwa.
export function byRegionValue(a: MapRegion, b: MapRegion): number {
  if (a.value !== b.value) {
    if (a.value === null) return 1
    if (b.value === null) return -1
    return b.value - a.value
  }
  return a.name.localeCompare(b.name, 'pl')
}

// Kolejność według miary: „mniej = więcej” (`lowerFirst`) — wartość rosnąco (brak — na końcu), potem nazwa.
export function regionOrderOf(metric: MapMetric): (a: MapRegion, b: MapRegion) => number {
  if (!metric.lowerFirst) return byRegionValue
  return (a, b) => {
    if (a.value !== b.value) {
      if (a.value === null) return 1
      if (b.value === null) return -1
      return a.value - b.value
    }
    return a.name.localeCompare(b.name, 'pl')
  }
}

// Długość paska w zestawieniu (0–1): wartość / największa; przy „mniej = więcej” — odległość od największej (rok
// pierwszego meczu: najwcześniejszy kraj — pełny pasek, najpóźniejszy — najkrótszy). `scaleMax` — skala bez wartości
// odstającej (`regionMapClasses().coreMax`): odstająca daje ponad 1 — pełny pasek z przerwą (zestawienie).
export function regionBarOf(metric: MapMetric, values: readonly number[], scaleMax?: number): (value: number | null) => number {
  const max = Math.max(0, ...values)
  const scale = scaleMax && scaleMax > 0 ? scaleMax : max
  if (!metric.lowerFirst) return (value) => (scale > 0 && value !== null ? Math.max(value, 0) / scale : 0)
  const min = Math.min(...values)
  return (value) => (value === null || values.length === 0 ? 0 : (max - value + 1) / (max - min + 1))
}

export function KvMapRegionFlag({ region, className = 'h-[12px] w-[18px] shrink-0' }: { region: MapRegion; className?: string }) {
  return <CountryFlag fifaCode={region.fifa} countryName={region.name} glossy className={className} />
}

// Zestawienie obszarów (to samo co mapa — także dla klawiatury i czytników ekranu): nazwa, pasek, wartość. Wskazanie
// wiersza podświetla obszar na mapie i pokazuje jego liczby w polu pod mapą; kliknięcie — szczegóły.
export function KvMapRegionList({
  regions,
  visible,
  onMore,
  hoverKey,
  onHover,
  onSelect,
  stepOf,
  maxValue,
  barOf,
  show,
  flags,
  wideNames = false,
  className = '',
}: {
  regions: readonly MapRegion[]
  visible: number
  onMore: () => void
  hoverKey: string | null
  onHover: (key: string | null) => void
  onSelect: (key: string) => void
  stepOf: (value: number | null) => number
  maxValue: number
  // Długość paska (0–1) — gdy inna niż wartość / największa (np. „mniej = więcej”, `regionBarOf`). Ponad 1 — wartość
  // odstająca poza skalą: pełny pasek z przerwą przy końcu (jak przerwana oś).
  barOf?: (value: number | null) => number
  show: (value: number | null) => string
  flags: boolean
  // Dłuższe nazwy (stadiony z miastem w nawiasie): kolumna nazwy do 15rem, pasek co najmniej 3rem.
  wideNames?: boolean
  className?: string
}) {
  const bar = barOf ?? ((value: number | null) => (maxValue > 0 && value !== null ? Math.max(value, 0) / maxValue : 0))
  const columns = wideNames ? 'grid-cols-[minmax(0,15rem)_minmax(3rem,1fr)_3.5rem]' : 'grid-cols-[minmax(0,10rem)_minmax(0,1fr)_3.5rem]'
  return (
    <>
      <ul className={`mt-1.5 ${className}`}>
        {regions.slice(0, visible).map((region) => (
          <li key={region.key} className="break-inside-avoid">
            <button
              type="button"
              onClick={() => onSelect(region.key)}
              onMouseEnter={() => onHover(region.key)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(region.key)}
              onBlur={() => onHover(null)}
              className={`grid w-full ${columns} items-center gap-2 rounded-md px-2 py-[3px] text-left transition-colors hover:bg-[var(--kv-row-bg-hover)] focus-visible:bg-[var(--kv-row-bg-hover)] ${hoverKey === region.key ? 'bg-[var(--kv-row-bg-hover)]' : ''}`}
            >
              <span className="flex min-w-0 items-center gap-2">
                {flags ? <KvMapRegionFlag region={region} /> : null}
                <span className="truncate text-[14px] font-semibold text-[var(--kv-text)]">{region.name}</span>
              </span>
              <span className="h-2 overflow-hidden rounded-full bg-[var(--kv-chart-grid)]">
                {(() => {
                  const fraction = bar(region.value)
                  const color = `var(--kv-map-${stepOf(region.value)})`
                  return (
                    <span
                      className="block h-full rounded-full"
                      style={{
                        width: `${Math.min(fraction, 1) * 100}%`,
                        // Poza skalą — przerwa 3 px przed końcem paska.
                        background: fraction > 1 ? `linear-gradient(90deg, ${color} calc(100% - 9px), transparent calc(100% - 9px) calc(100% - 6px), ${color} calc(100% - 6px))` : color,
                      }}
                    />
                  )
                })()}
              </span>
              <span className="text-right text-[14px] font-bold tabular-nums text-[var(--kv-text)]">{show(region.value)}</span>
            </button>
          </li>
        ))}
      </ul>
      {regions.length > visible ? (
        <button type="button" onClick={onMore} className="kv-tab mt-2 w-full rounded-lg py-1.5 text-[14px] font-semibold">
          Pokaż więcej ({Math.min(MAP_PAGE, regions.length - visible)} z {regions.length - visible})
        </button>
      ) : null}
    </>
  )
}

// Kafelek obszaru bez kształtu na mapie (np. NRD, miasta bez wpisanego województwa).
export function KvMapRegionChip({ region, show, flags, onSelect }: { region: MapRegion; show: (value: number | null) => string; flags: boolean; onSelect: (key: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(region.key)}
      className="kv-side-item inline-flex items-center gap-1.5 rounded-md px-2 py-1"
      data-tooltip-info={`${region.summary}${region.note ? ` · ${region.note}` : ''}`}
    >
      {flags ? <KvMapRegionFlag region={region} /> : null}
      <span className="whitespace-nowrap text-[13px] font-semibold">{region.name}</span>
      <span className="text-[13px] font-bold tabular-nums">{show(region.value)}</span>
    </button>
  )
}

// Nagłówek zestawienia: tytuł z miarą i liczba obszarów.
export function KvMapListHeader({ title, metric, count, words }: { title: string; metric: MapMetric; count: number; words: readonly [string, string, string] }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <h3 className={MAP_CAPS}>{title} · {metric.label}</h3>
      <span className="text-[12px] tabular-nums text-[var(--kv-text-subtle)]">
        {formatNumber(count)} {pluralPl(count, ...words)}
      </span>
    </div>
  )
}

// Legenda: kolor = wartość miary w obszarze; „brak” — obszar bez danych. Stałe klasy (`metric.fixed`) — ich podpisy;
// „mniej = więcej” (`metric.lowerFirst`) — pierwsza klasa najciemniejsza; z wartością odstającą (`openTop`) najwyższa
// klasa otwarta („od 10”).
export function KvMapLegend({ metric, bounds, exact, openTop = false }: { metric: MapMetric; bounds: readonly number[]; exact: boolean; openTop?: boolean }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--kv-text-muted)]">
      <span className="text-[var(--kv-text-subtle)]">{metric.label}:</span>
      <span className="inline-flex items-center gap-1">
        <span className="h-3 w-3 rounded-sm border border-[var(--kv-bar-border)]" style={{ background: 'var(--kv-map-0)' }} />
        brak
      </span>
      {bounds.map((_, index) => (
        <span key={index} className="inline-flex items-center gap-1 tabular-nums">
          <span className="h-3 w-3 rounded-sm" style={{ background: `var(--kv-map-${regionMapStep(index + 1, bounds.length, metric.lowerFirst)})` }} />
          {metric.fixed?.labels[index] ?? regionMapClassLabel(index + 1, bounds, metric.format, metric.integer, exact, openTop)}
        </span>
      ))}
    </div>
  )
}

// Szczegóły wybranego obszaru. Szeroko (kontener od 48 rem): z lewej obszar i trzy liczby, z prawej lista (przy kilku
// listach — zakładki nad nią; wiersz z `children` rozwija się po kliknięciu, strzałka przy nazwie).
// `lastWidth` — szerokość ostatniej kolumny listy (na start 4,5 rem; słowa, np. rozgrywki meczu — szersza).
// Komponent z kluczem obszaru (`key`) — wybór zakładki i rozwinięte wiersze zaczynają się od nowa przy innym obszarze.
export function KvMapRegionDetails({
  region,
  rowHeader,
  lastWidth = '4.5rem',
  visible,
  onMore,
  onBack,
  flags,
}: {
  region: MapRegion
  rowHeader: readonly [string, string, string]
  lastWidth?: string
  visible: number
  onMore: () => void
  onBack: () => void
  flags: boolean
}) {
  const lists = region.lists ?? []
  const [listKey, setListKey] = useState(lists[0]?.key ?? null)
  const [open, setOpen] = useState<ReadonlyMap<string, number>>(() => new Map())
  const list = lists.find((candidate) => candidate.key === listKey) ?? lists[0] ?? null
  const rows = list ? list.rows : region.rows
  const header = list ? list.header : rowHeader
  const shown = rows.slice(0, visible)
  const columns: CSSProperties = { gridTemplateColumns: `minmax(0,1fr) 3rem ${lastWidth}` }
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Map(prev)
      if (next.has(key)) next.delete(key)
      else next.set(key, SUB_ROWS_PAGE)
      return next
    })
  return (
    <div className="grid gap-x-8 @3xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] @3xl:items-start">
      <div>
        <button type="button" onClick={onBack} className="kv-side-item rounded-md px-2 py-0.5">
          <span className="block whitespace-nowrap text-[13px] font-semibold">← Wszystkie</span>
        </button>
        <div className="mt-2 flex items-center gap-2">
          {flags ? <KvMapRegionFlag region={region} className="h-[16px] w-[24px] shrink-0" /> : null}
          <h3 className="font-barlow text-[24px] font-bold leading-tight text-[var(--kv-text)]">{region.name}</h3>
        </div>
        <div className="text-[12px] text-[var(--kv-text-subtle)]">{[region.summary, region.note].filter(Boolean).join(' · ')}</div>
        <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-[var(--kv-chart-grid)] py-2 text-center">
          {region.tiles.map(([label, value, note]) => (
            <div key={label} className="flex flex-col-reverse" data-tooltip-info={note ?? undefined}>
              <dt className="truncate px-1 text-[12px] text-[var(--kv-text-muted)]">{label}</dt>
              <dd className="text-[20px] font-bold text-[var(--kv-text)]">{value}</dd>
            </div>
          ))}
        </dl>
        {region.links && region.links.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {region.links.map((link) => (
              <SmartPrefetchLink key={link.href} href={link.href} className="text-[14px] font-semibold text-[var(--kv-green-bright)] hover:underline">
                {link.label} →
              </SmartPrefetchLink>
            ))}
          </div>
        ) : null}
      </div>
      <div>
        {lists.length > 1 ? (
          <div className="mt-3 flex flex-wrap gap-1.5 @3xl:mt-0" role="group" aria-label={`Listy — ${region.name}`}>
            {lists.map((candidate) => (
              <button
                key={candidate.key}
                type="button"
                aria-pressed={candidate.key === list?.key}
                onClick={() => setListKey(candidate.key)}
                className={`kv-side-item rounded-md px-2 py-0.5 text-[13px] font-semibold ${candidate.key === list?.key ? 'kv-side-item--active' : ''}`}
              >
                {candidate.label} <span className="tabular-nums text-[var(--kv-text-subtle)]">{formatNumber(candidate.rows.length)}</span>
              </button>
            ))}
          </div>
        ) : null}
        <div className={`mt-3 grid gap-2 px-2 ${lists.length > 1 ? '' : '@3xl:mt-0'} ${MAP_CAPS}`} style={columns}>
          <span>{header[0]}</span>
          <span className="text-right">{header[1]}</span>
          <span className="truncate text-right">{header[2]}</span>
        </div>
        <ul className="mt-1">
          {shown.map((row) => {
            const children = row.children ?? []
            const expandable = children.length > 0
            const childCount = open.get(row.key)
            const isOpen = childCount !== undefined
            const onKeyDown = (event: KeyboardEvent) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                toggle(row.key)
              }
            }
            return (
              <li key={row.key} className="border-t border-[var(--kv-chart-grid)]">
                <div
                  {...(expandable ? { role: 'button', tabIndex: 0, 'aria-expanded': isOpen, onClick: () => toggle(row.key), onKeyDown } : {})}
                  className={`grid items-center gap-2 rounded-md px-2 py-1.5 ${expandable ? 'cursor-pointer hover:bg-[var(--kv-row-bg-hover)]' : ''}`}
                  style={columns}
                >
                  <span className="min-w-0">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <SmartPrefetchLink href={row.href} onClick={(event) => event.stopPropagation()} className="kv-name truncate text-[15px] font-bold hover:text-[var(--kv-green-bright)]">
                        {row.name}
                      </SmartPrefetchLink>
                      {expandable ? (
                        <ChevronDownIcon className={`h-3.5 w-3.5 shrink-0 text-[var(--kv-text-subtle)] transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
                      ) : null}
                    </span>
                    {row.sub ? <span className="block truncate text-[12px] text-[var(--kv-text-subtle)]">{row.sub}</span> : null}
                  </span>
                  <span className="text-right text-[15px] font-bold tabular-nums text-[var(--kv-text)]">{row.values[0]}</span>
                  <span className="truncate text-right text-[15px] tabular-nums text-[var(--kv-text-muted)]">{row.values[1]}</span>
                </div>
                {isOpen ? (
                  <div className="mb-1.5 ml-3 rounded-md border-l-2 border-[var(--kv-chart-grid)] pl-3">
                    <ul>
                      {children.slice(0, childCount).map((child) => (
                        <li key={child.key} className="flex items-baseline justify-between gap-3 py-0.5 text-[13px]">
                          <SmartPrefetchLink href={child.href} className="kv-name truncate font-semibold hover:text-[var(--kv-green-bright)]">
                            {child.name}
                          </SmartPrefetchLink>
                          <span className="shrink-0 tabular-nums text-[var(--kv-text-muted)]">{child.detail}</span>
                        </li>
                      ))}
                    </ul>
                    {children.length > childCount ? (
                      <button
                        type="button"
                        onClick={() => setOpen((prev) => new Map(prev).set(row.key, childCount + SUB_ROWS_PAGE))}
                        className="mt-0.5 text-[13px] font-semibold text-[var(--kv-green-bright)] hover:underline"
                      >
                        Pokaż więcej ({Math.min(SUB_ROWS_PAGE, children.length - childCount)} z {children.length - childCount})
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
        {rows.length > shown.length ? (
          <button type="button" onClick={onMore} className="kv-tab mt-2 w-full rounded-lg py-1.5 text-[14px] font-semibold">
            Pokaż więcej ({Math.min(MAP_ROWS_PAGE, rows.length - shown.length)} z {rows.length - shown.length})
          </button>
        ) : null}
      </div>
    </div>
  )
}
