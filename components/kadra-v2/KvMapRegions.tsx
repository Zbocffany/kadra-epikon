'use client'

// Wspólne części map kart V2 z obszarami — mapa świata (`KvWorldMap`: Sędziowie, Mecze → Frekwencja) i mapa województw
// (`KvPolandMap`: Mecze → Frekwencja): typy obszaru i miary, zestawienie obszarów (pasek + wartość), kafelek obszaru bez
// kształtu na mapie, szczegóły wybranego obszaru (trzy liczby + lista) i legenda klas. Lekki moduł (bez granic krajów) —
// mapa województw nie pobiera mapy świata. Mapa Polski „Skąd pochodzą” (BirthMap) ma własne części (grupy zawodników).

import CountryFlag from '@/components/CountryFlag'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import { regionMapClassLabel, regionMapRampStep } from '@/lib/public/maps/mapClasses'
import { formatNumber, pluralPl } from '@/lib/public/format'

export type MapMetric = {
  label: string
  format: (value: number) => string
  // Liczba (suma) — skala w naturalnych przerwach; inaczej średnia albo procent — w kwantylach.
  integer: boolean
  // Zero to wynik (Pkt/mecz 0,00), nie brak danych.
  zeroCounts?: boolean
}

export type MapRow = { key: string; name: string; href: string; sub?: string; values: readonly [string, string] }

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
}

export const MAP_PAGE = 20
export const MAP_ROWS_PAGE = 12
export const MAP_CAPS = 'text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]'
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
  show,
  flags,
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
  show: (value: number | null) => string
  flags: boolean
  className?: string
}) {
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
              className={`grid w-full grid-cols-[minmax(0,10rem)_minmax(0,1fr)_3.5rem] items-center gap-2 rounded-md px-2 py-[3px] text-left transition-colors hover:bg-[var(--kv-row-bg-hover)] focus-visible:bg-[var(--kv-row-bg-hover)] ${hoverKey === region.key ? 'bg-[var(--kv-row-bg-hover)]' : ''}`}
            >
              <span className="flex min-w-0 items-center gap-2">
                {flags ? <KvMapRegionFlag region={region} /> : null}
                <span className="truncate text-[14px] font-semibold text-[var(--kv-text)]">{region.name}</span>
              </span>
              <span className="h-2 overflow-hidden rounded-full bg-[var(--kv-chart-grid)]">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${maxValue > 0 && region.value !== null ? (Math.max(region.value, 0) / maxValue) * 100 : 0}%`, background: `var(--kv-map-${stepOf(region.value)})` }}
                />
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

// Legenda: kolor = wartość miary w obszarze; „brak” — obszar bez danych.
export function KvMapLegend({ metric, bounds, exact }: { metric: MapMetric; bounds: readonly number[]; exact: boolean }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--kv-text-muted)]">
      <span className="text-[var(--kv-text-subtle)]">{metric.label}:</span>
      <span className="inline-flex items-center gap-1">
        <span className="h-3 w-3 rounded-sm border border-[var(--kv-bar-border)]" style={{ background: 'var(--kv-map-0)' }} />
        brak
      </span>
      {bounds.map((_, index) => (
        <span key={index} className="inline-flex items-center gap-1 tabular-nums">
          <span className="h-3 w-3 rounded-sm" style={{ background: `var(--kv-map-${regionMapRampStep(index + 1, bounds.length)})` }} />
          {regionMapClassLabel(index + 1, bounds, metric.format, metric.integer, exact)}
        </span>
      ))}
    </div>
  )
}

// Szczegóły wybranego obszaru. Szeroko (kontener od 48 rem): z lewej obszar i trzy liczby, z prawej lista.
export function KvMapRegionDetails({
  region,
  rowHeader,
  visible,
  onMore,
  onBack,
  flags,
}: {
  region: MapRegion
  rowHeader: readonly [string, string, string]
  visible: number
  onMore: () => void
  onBack: () => void
  flags: boolean
}) {
  const shown = region.rows.slice(0, visible)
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
      </div>
      <div>
        <div className={`mt-3 grid grid-cols-[minmax(0,1fr)_3rem_4.5rem] gap-2 px-2 @3xl:mt-0 ${MAP_CAPS}`}>
          <span>{rowHeader[0]}</span>
          <span className="text-right">{rowHeader[1]}</span>
          <span className="truncate text-right">{rowHeader[2]}</span>
        </div>
        <ul className="mt-1">
          {shown.map((row) => (
            <li key={row.key} className="grid grid-cols-[minmax(0,1fr)_3rem_4.5rem] items-center gap-2 border-t border-[var(--kv-chart-grid)] px-2 py-1.5">
              <span className="min-w-0">
                <SmartPrefetchLink href={row.href} className="kv-name block truncate text-[15px] font-bold hover:text-[var(--kv-green-bright)]">
                  {row.name}
                </SmartPrefetchLink>
                {row.sub ? <span className="block truncate text-[12px] text-[var(--kv-text-subtle)]">{row.sub}</span> : null}
              </span>
              <span className="text-right text-[15px] font-bold tabular-nums text-[var(--kv-text)]">{row.values[0]}</span>
              <span className="text-right text-[15px] tabular-nums text-[var(--kv-text-muted)]">{row.values[1]}</span>
            </li>
          ))}
        </ul>
        {region.rows.length > shown.length ? (
          <button type="button" onClick={onMore} className="kv-tab mt-2 w-full rounded-lg py-1.5 text-[14px] font-semibold">
            Pokaż więcej ({Math.min(MAP_ROWS_PAGE, region.rows.length - shown.length)} z {region.rows.length - shown.length})
          </button>
        ) : null}
      </div>
    </div>
  )
}
