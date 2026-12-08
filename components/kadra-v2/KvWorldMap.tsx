'use client'

// Mapa świata kart V2 (Sędziowie → Ogólne; później Kraje) — ten sam wygląd co mapa Polski „Skąd pochodzą”
// (components/people/BirthMap.tsx): kolory w klasach (`--kv-map-0…5`, legenda pod mapą), wartość wpisana w kraj, stałe
// pole z liczbami wskazanego kraju pod mapą (`KvMapReadout`), kliknięcie — wybór (reszta przygaszona, panel pokazuje
// osoby z tego kraju). Ładowana dopiero po wybraniu formy „Mapa” (next/dynamic).
//
// Układ (decyzja użytkownika 2026-12-08, po pierwszej wersji z mapą obok listy — świat miał 505×230 px): mapa na całą
// szerokość karty, pod nią zestawienie krajów (szeroko — dwie kolumny) albo szczegóły wybranego kraju. Mapa Polski
// zostaje obok listy (prawie kwadratowa — na całą szerokość byłaby wyższa niż ekran).
//
// Ujęcia (decyzja użytkownika 2026-12-08): „Europa” (na start — tam większość krajów i meczów; w małych krajach widać
// liczby) i „Świat”. Europa szeroko w kadrze 1000×625 (po bokach więcej Atlantyku i Rosji — mapa z polem i legendą mieści
// się na ekranie laptopa), wąsko (telefon) — w kadrze dopasowanym do Europy (szeroki zmniejszyłby tam kraje). Bez
// swobodnego przybliżania (na telefonie walczyłoby z przewijaniem strony). Kraje za małe na liczbę (Malta, Luksemburg,
// Singapur…) — kółko w kolorze klasy (bez nakładania się kółek). Kraje bez kształtu na dzisiejszej mapie (NRD) — kafelki
// pod listą, jak „Poza dzisiejszą Polską” na mapie Polski.

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { geoAzimuthalEqualArea, geoEqualEarth, geoPath, type GeoPermissibleObjects } from 'd3-geo'
import type { Polygon } from 'geojson'
import CountryFlag from '@/components/CountryFlag'
import KvMapReadout from '@/components/kadra-v2/KvMapReadout'
import { mapClassingOf } from '@/lib/public/maps/mapClasses'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import { formatNumber, pluralPl } from '@/lib/public/format'
import {
  loadHomeNations,
  worldBaseFeatures,
  worldMapClasses,
  worldMapClassLabel,
  worldMapClassOf,
  worldMapRampStep,
  type WorldFeature,
} from '@/lib/public/maps/worldMap'

export type WorldMapFrame = 'europe' | 'world'

export type WorldMapMetric = {
  label: string
  format: (value: number) => string
  // Liczba (suma) — skala w naturalnych przerwach; inaczej średnia albo procent — w kwantylach.
  integer: boolean
  // Zero to wynik (Pkt/mecz 0,00), nie brak danych.
  zeroCounts?: boolean
}

export type WorldMapRow = { key: string; name: string; href: string; sub?: string; values: readonly [string, string] }

// Kraj na mapie i w panelu. Liczby i lista osób liczy karta (ta sama lista co tabela).
export type WorldMapRegion = {
  key: string
  name: string
  // Bieżący kod FIFA — dopasowanie do kształtu na mapie; bez kształtu (NRD) — kafelek pod listą.
  fifa: string | null
  value: number | null
  // Podstawa miary w dymku (np. „bilans 2-1-0 w 3 meczach”).
  basis?: string | null
  // Liczby kraju w dymku i pod nazwą w panelu (np. „3 sędziów · 5 meczów”).
  summary: string
  // Pierwsze nazwiska w dymku.
  names: readonly string[]
  // Dopisek pod nazwą (np. „W tym sędziowie z: RFN”).
  note?: string
  tiles: ReadonlyArray<readonly [label: string, value: string, note: string | null]>
  rows: readonly WorldMapRow[]
}

type Shape = { key: string; fifa: string | null; d: string; cx: number; cy: number; w: number; h: number; area: number }

const PAD = 8
const FRAME_WIDTH = 1000
// Europa w szerokim pojemniku: kadr 1,6 : 1; węższy pojemnik (od `WIDE_FROM` px w dół) — kadr dopasowany do Europy.
const EUROPE_WIDE_HEIGHT = 625
const WIDE_FROM = 600
const PAGE = 20
const PEOPLE_PAGE = 12
const CAPS = 'text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]'
const PANEL = 'rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)]'
// Europa: od Islandii i Portugalii po Kaukaz, od Przylądka Północnego po Izrael (sędziowie z UEFA).
const EUROPE_FIT: GeoPermissibleObjects = {
  type: 'MultiPoint',
  coordinates: [[-24.5, 64], [-10, 51.5], [-9.5, 36.5], [34.6, 30.5], [49.5, 40.5], [31, 71]],
}
const FRAME_LABELS: Record<WorldMapFrame, string> = { europe: 'Europa', world: 'Świat' }

// Kształty w ujęciu: ścieżka, punkt na liczbę i wymiary największego wielokąta (np. Francja bez Korsyki, Rosja —
// widoczna część), pole na ekranie. Europa przycięta do ramki — liczba Rosji stoi w jej europejskiej części.
function buildShapes(features: readonly WorldFeature[], frame: WorldMapFrame, wide: boolean): { shapes: Shape[]; width: number; height: number } {
  const projection = frame === 'europe' ? geoAzimuthalEqualArea().rotate([-15, -52]) : geoEqualEarth()
  const fitTarget: GeoPermissibleObjects = frame === 'europe' ? EUROPE_FIT : { type: 'FeatureCollection', features: features.map((item) => item.feature) }
  let height: number
  if (frame === 'europe' && wide) {
    // Europa wpisana w kadr 1,6 : 1 (wyznacza go wysokość) — po bokach dochodzi Atlantyk i Rosja.
    height = EUROPE_WIDE_HEIGHT
    projection.fitExtent([[PAD, PAD], [FRAME_WIDTH - PAD, height - PAD]], fitTarget)
  } else {
    projection.fitWidth(FRAME_WIDTH - 2 * PAD, fitTarget)
    const [[, y0], [, y1]] = geoPath(projection).bounds(fitTarget)
    projection.translate([projection.translate()[0] + PAD, projection.translate()[1] + PAD - y0])
    height = Math.ceil(y1 - y0 + 2 * PAD)
  }
  if (frame === 'europe') projection.clipExtent([[0, 0], [FRAME_WIDTH, height]])
  const path = geoPath(projection)
  const shapes: Shape[] = []
  for (const item of features) {
    const d = path(item.feature)
    if (!d) continue
    const geometry = item.feature.geometry
    const polygons: Polygon[] = geometry.type === 'MultiPolygon'
      ? geometry.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates }))
      : geometry.type === 'Polygon' ? [geometry] : []
    let best: Polygon | null = null
    let bestArea = 0
    for (const polygon of polygons) {
      const area = path.area(polygon)
      if (area > bestArea) {
        bestArea = area
        best = polygon
      }
    }
    if (!best) {
      shapes.push({ key: item.key, fifa: item.fifaCode, d, cx: Number.NaN, cy: Number.NaN, w: 0, h: 0, area: 0 })
      continue
    }
    const [cx, cy] = path.centroid(best)
    const [[bx0, by0], [bx1, by1]] = path.bounds(best)
    shapes.push({ key: item.key, fifa: item.fifaCode, d, cx, cy, w: bx1 - bx0, h: by1 - by0, area: bestArea })
  }
  return { shapes, width: FRAME_WIDTH, height }
}

// Kolejność: wartość malejąco (brak — na końcu), potem nazwa.
function byValue(a: WorldMapRegion, b: WorldMapRegion): number {
  if (a.value !== b.value) {
    if (a.value === null) return 1
    if (b.value === null) return -1
    return b.value - a.value
  }
  return a.name.localeCompare(b.name, 'pl')
}

export default function KvWorldMap({
  regions,
  metric,
  frame,
  onFrameChange,
  title,
  listTitle,
  regionWords,
  rowHeader,
  listName,
  offMapTitle,
  offMapNote,
  ariaLabel,
}: {
  regions: readonly WorldMapRegion[]
  metric: WorldMapMetric
  frame: WorldMapFrame
  onFrameChange: (frame: WorldMapFrame) => void
  // Nagłówek mapy („Kraj sędziego”) i listy („Kraje”); liczba krajów w nagłówku listy.
  title: string
  listTitle: string
  regionWords: readonly [one: string, few: string, many: string]
  // Kolumny listy osób po wyborze kraju (np. Sędzia · Mecze · Pkt/mecz).
  rowHeader: readonly [string, string, string]
  // Co pokazuje kliknięcie kraju — do wskazówki w polu pod mapą (np. „lista sędziów”).
  listName: string
  offMapTitle: string
  offMapNote: string
  ariaLabel: string
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [hoverKey, setHoverKey] = useState<string | null>(null)
  const [visible, setVisible] = useState(PAGE)
  const [peopleVisible, setPeopleVisible] = useState(PEOPLE_PAGE)
  const [mapWidth, setMapWidth] = useState(FRAME_WIDTH)
  const [homeNations, setHomeNations] = useState<WorldFeature[]>([])
  const mapBoxRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  // Rodzaj ostatniego wskazania (mysz / dotyk / pióro) — dotyk: pierwsze dotknięcie pokazuje liczby w polu, drugie wybiera.
  const pointerRef = useRef('mouse')

  useEffect(() => {
    const box = mapBoxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setMapWidth(box.clientWidth || FRAME_WIDTH))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let active = true
    loadHomeNations()
      .then((features) => {
        if (active) setHomeNations(features)
      })
      .catch((error: unknown) => console.error('[KvWorldMap] Nie udało się wczytać granic Anglii, Szkocji, Walii i Irlandii Północnej:', error))
    return () => {
      active = false
    }
  }, [])

  const features = useMemo(() => [...worldBaseFeatures(), ...homeNations], [homeNations])
  const wide = mapWidth >= WIDE_FROM
  const { shapes, width, height } = useMemo(() => buildShapes(features, frame, wide), [features, frame, wide])

  const regionByFifa = useMemo(() => new Map(regions.filter((region) => region.fifa).map((region) => [region.fifa as string, region])), [regions])
  const shapeFifas = useMemo(() => new Set(features.map((item) => item.fifaCode).filter(Boolean)), [features])
  const onMap = regions.filter((region) => region.fifa && shapeFifas.has(region.fifa)).sort(byValue)
  // Granice Wysp Brytyjskich dochodzą chwilę później — do tego czasu Anglia, Szkocja i Walia nie trafiają do kafelków.
  const offMap = regions.filter((region) => !(region.fifa && (shapeFifas.has(region.fifa) || (homeNations.length === 0 && ['ENG', 'SCO', 'WAL', 'NIR'].includes(region.fifa))))).sort(byValue)
  const regionByKey = new Map(regions.map((region) => [region.key, region]))
  const selected = selectedKey ? regionByKey.get(selectedKey) ?? null : null
  const hovered = hoverKey ? regionByKey.get(hoverKey) ?? null : null

  const values = regions.map((region) => region.value).filter((value): value is number => value !== null)
  // Liczby (Sędziowie, Mecze) — naturalne przerwy, średnie (Pkt/mecz) — kwantyle (`mapClasses.ts`).
  const classes = worldMapClasses(values, metric.zeroCounts, mapClassingOf(metric.integer))
  // Granice klas o tym samym podpisie (np. 1,33 i 1,333) scalone — legenda bez „1,33–1,33”.
  const bounds = classes.bounds.filter((bound, index, all) => index === all.length - 1 || metric.format(bound) !== metric.format(all[index + 1]))
  const stepOf = (value: number | null) => worldMapRampStep(worldMapClassOf(value, bounds, metric.zeroCounts), bounds.length)
  const maxValue = Math.max(0, ...values)
  const show = (value: number | null) => (value === null ? '–' : metric.format(value))

  // Napisy i kreski w jednostkach mapy — na ekranie ok. 12,5 px niezależnie od szerokości.
  const unitsPerPx = width / Math.max(mapWidth, 1)
  const labelSize = 12.5 * unitsPerPx
  const strokeWidth = (frame === 'europe' ? 1.2 : 0.7) * unitsPerPx
  const markerRadius = 5 * unitsPerPx

  // Liczba w kraju, gdy się mieści; kraj za mały — kółko (od największej wartości; kółko nachodzące na inne — pominięte).
  const { labels, markers } = useMemo(() => {
    const labelList: Array<{ key: string; region: WorldMapRegion; x: number; y: number }> = []
    const markerList: Array<{ key: string; region: WorldMapRegion; x: number; y: number }> = []
    const best = new Map<string, Shape>()
    for (const shape of shapes) {
      if (!shape.fifa || !regionByFifa.has(shape.fifa) || !Number.isFinite(shape.cx)) continue
      const current = best.get(shape.fifa)
      if (!current || shape.area > current.area) best.set(shape.fifa, shape)
    }
    const ordered = [...best.entries()].map(([fifa, shape]) => ({ shape, region: regionByFifa.get(fifa) as WorldMapRegion })).sort((a, b) => byValue(a.region, b.region))
    for (const { shape, region } of ordered) {
      const text = region.value === null ? '' : metric.format(region.value)
      const textWidth = text.length * labelSize * 0.6
      if (text && shape.w >= textWidth + 6 * unitsPerPx && shape.h >= labelSize * 1.15) {
        labelList.push({ key: shape.key, region, x: shape.cx, y: shape.cy })
      } else if (shape.area / (unitsPerPx * unitsPerPx) < 110) {
        const overlaps = markerList.some((marker) => Math.hypot(marker.x - shape.cx, marker.y - shape.cy) < markerRadius * 2.2)
        if (!overlaps) markerList.push({ key: shape.key, region, x: shape.cx, y: shape.cy })
      }
    }
    return { labels: labelList, markers: markerList }
  }, [shapes, regionByFifa, metric, labelSize, unitsPerPx, markerRadius])

  function select(key: string, fromMap = false) {
    setSelectedKey((current) => (current === key ? null : key))
    setPeopleVisible(PEOPLE_PAGE)
    // Panel pod mapą: po wyborze na mapie — przewinięcie do panelu, gdy jego początku nie widać.
    if (fromMap) {
      requestAnimationFrame(() => {
        const panel = panelRef.current
        if (panel && panel.getBoundingClientRect().top > window.innerHeight - 160) {
          panel.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      })
    }
  }

  function onRegionMove(event: PointerEvent<SVGElement>, key: string) {
    if (event.pointerType === 'mouse') setHoverKey(key)
  }

  // Mysz — wybór od razu (liczby były w polu już przy najechaniu); dotyk — najpierw liczby w polu, drugie dotknięcie wybiera.
  function onRegionClick(key: string) {
    if (pointerRef.current !== 'mouse' && hoverKey !== key) {
      setHoverKey(key)
      return
    }
    select(key, true)
  }

  const flag = (region: WorldMapRegion, className = 'h-[12px] w-[18px] shrink-0') => <CountryFlag fifaCode={region.fifa} countryName={region.name} glossy className={className} />
  // Pole pod mapą: kraj wskazany (mysz, dotyk, wiersz zestawienia), inaczej wybrany.
  const shown = hovered ?? selected
  const readout = shown
    ? {
        flag: flag(shown),
        name: shown.name,
        label: metric.label,
        value: show(shown.value),
        details: [shown.basis, shown.summary, shown.names.length > 0 ? `${shown.names.slice(0, 3).join(', ')}${shown.rows.length > 3 ? '…' : ''}` : null]
          .filter(Boolean)
          .join(' · '),
      }
    : null

  const dimOthers = selected !== null
  const outlinedFifas = new Set([selected?.fifa, hovered?.fifa].filter((fifa): fifa is string => Boolean(fifa)))

  // Kafelek kraju bez kształtu na dzisiejszej mapie.
  const chip = (region: WorldMapRegion) => (
    <button
      key={region.key}
      type="button"
      onClick={() => select(region.key)}
      className="kv-side-item inline-flex items-center gap-1.5 rounded-md px-2 py-1"
      data-tooltip-info={`${region.summary}${region.note ? ` · ${region.note}` : ''}`}
    >
      {flag(region)}
      <span className="whitespace-nowrap text-[13px] font-semibold">{region.name}</span>
      <span className="text-[13px] font-bold tabular-nums">{show(region.value)}</span>
    </button>
  )

  return (
    <div className="@container">
      <div className="grid gap-3">
        {/* Mapa — cała szerokość karty. */}
        <section className={`${PANEL} p-3`} aria-label={ariaLabel}>
          <div className="flex items-center justify-between gap-2">
            <h3 className={`${CAPS} min-w-0 truncate`}>{title} · {metric.label}</h3>
            {/* Ujęcie: Europa (na start) albo cały świat. */}
            <div className="flex shrink-0 gap-1" role="group" aria-label="Ujęcie mapy">
              {(['europe', 'world'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={frame === key}
                  onClick={() => {
                    if (key !== frame) onFrameChange(key)
                  }}
                  className={`kv-side-item rounded-md px-2 py-0.5 text-[12px] font-semibold ${frame === key ? 'kv-side-item--active' : ''}`}
                >
                  {FRAME_LABELS[key]}
                </button>
              ))}
            </div>
          </div>
          {/* Wąsko mapa do krawędzi panelu (bez wewnętrznego marginesu — każdy piksel na telefonie się liczy). */}
          <div
            ref={mapBoxRef}
            className="relative -mx-3 mt-2 @2xl:mx-0"
            onPointerDown={(event) => { pointerRef.current = event.pointerType }}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse') setHoverKey(null)
            }}
          >
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="block h-auto w-full touch-manipulation select-none"
              // Kontur lądów (jasny motyw — `--kv-map-outline`), jak na mapie Polski.
              style={{ filter: 'var(--kv-map-outline, none)' }}
              role="img"
              aria-label={`${ariaLabel}: ${metric.label}. Te same liczby w zestawieniu pod mapą.`}
            >
              {shapes.map((shape) => {
                const region = shape.fifa ? regionByFifa.get(shape.fifa) : undefined
                const isDim = dimOthers && region?.key !== selectedKey
                return (
                  <path
                    key={shape.key}
                    d={shape.d}
                    fill={`var(--kv-map-${region ? stepOf(region.value) : 0})`}
                    stroke="var(--kv-row-bg)"
                    strokeWidth={strokeWidth}
                    strokeLinejoin="round"
                    opacity={isDim ? 0.38 : 1}
                    className={region ? 'cursor-pointer transition-opacity duration-150' : ''}
                    onPointerMove={region ? (event) => onRegionMove(event, region.key) : undefined}
                    onClick={region ? () => onRegionClick(region.key) : undefined}
                  />
                )
              })}
              {/* Obrys wskazanego i wybranego kraju (na wierzchu). */}
              {shapes.filter((shape) => shape.fifa && outlinedFifas.has(shape.fifa)).map((shape) => (
                <path
                  key={`o-${shape.key}`}
                  d={shape.d}
                  fill="none"
                  stroke={shape.fifa === selected?.fifa ? 'var(--kv-text)' : 'var(--kv-text-muted)'}
                  strokeWidth={2.2 * unitsPerPx}
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              ))}
              {/* Kraje za małe na liczbę — kółko w kolorze klasy. */}
              {markers.map(({ key, region, x, y }) => (
                <circle
                  key={`m-${key}`}
                  cx={x}
                  cy={y}
                  r={markerRadius}
                  fill={`var(--kv-map-${stepOf(region.value)})`}
                  stroke={region.key === selectedKey || region.key === hoverKey ? 'var(--kv-text)' : 'var(--kv-text-muted)'}
                  strokeWidth={1.2 * unitsPerPx}
                  opacity={dimOthers && region.key !== selectedKey ? 0.45 : 1}
                  className="cursor-pointer"
                  onPointerMove={(event) => onRegionMove(event, region.key)}
                  onClick={() => onRegionClick(region.key)}
                />
              ))}
              {/* Wartość w kraju (napis w kolorze dobranym do wypełnienia). */}
              {labels.map(({ key, region, x, y }) => (
                <text
                  key={`t-${key}`}
                  x={x}
                  y={y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={`var(--kv-map-ink-${stepOf(region.value)})`}
                  fontSize={labelSize}
                  opacity={dimOthers && region.key !== selectedKey ? 0.45 : 1}
                  className="pointer-events-none font-bold tabular-nums"
                >
                  {show(region.value)}
                </text>
              ))}
            </svg>

          </div>

          <KvMapReadout
            item={readout}
            hint={{
              mouse: `Najedź na kraj — tu pojawią się jego liczby; kliknięcie — ${listName}`,
              touch: `Dotknij kraju — tu pojawią się jego liczby; drugie dotknięcie — ${listName}`,
            }}
          />

          {/* Legenda: kolor = wartość miary w kraju. */}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--kv-text-muted)]">
            <span className="text-[var(--kv-text-subtle)]">{metric.label}:</span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm border border-[var(--kv-bar-border)]" style={{ background: 'var(--kv-map-0)' }} />
              brak
            </span>
            {bounds.map((_, index) => (
              <span key={index} className="inline-flex items-center gap-1 tabular-nums">
                <span className="h-3 w-3 rounded-sm" style={{ background: `var(--kv-map-${worldMapRampStep(index + 1, bounds.length)})` }} />
                {worldMapClassLabel(index + 1, bounds, metric.format, metric.integer, classes.exact)}
              </span>
            ))}
          </div>
        </section>

        {/* Panel pod mapą: zestawienie krajów (szeroko — dwie kolumny, kolejność w dół) albo wybrany kraj. */}
        <section ref={panelRef} className={`${PANEL} scroll-mt-28 p-3`} aria-live="polite">
          {selected ? (
            <RegionDetails
              region={selected}
              rowHeader={rowHeader}
              visible={peopleVisible}
              onMore={() => setPeopleVisible((count) => count + PEOPLE_PAGE)}
              onBack={() => setSelectedKey(null)}
            />
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className={CAPS}>{listTitle} · {metric.label}</h3>
                <span className="text-[12px] tabular-nums text-[var(--kv-text-subtle)]">
                  {formatNumber(regions.length)} {pluralPl(regions.length, ...regionWords)}
                </span>
              </div>
              <ul className="mt-1.5 @2xl:columns-2 @2xl:gap-x-8">
                {onMap.slice(0, visible).map((region) => (
                  <li key={region.key} className="break-inside-avoid">
                    <button
                      type="button"
                      onClick={() => select(region.key)}
                      onMouseEnter={() => setHoverKey(region.key)}
                      onMouseLeave={() => setHoverKey(null)}
                      onFocus={() => setHoverKey(region.key)}
                      onBlur={() => setHoverKey(null)}
                      className={`grid w-full grid-cols-[minmax(0,10rem)_minmax(0,1fr)_3.5rem] items-center gap-2 rounded-md px-2 py-[3px] text-left transition-colors hover:bg-[var(--kv-row-bg-hover)] focus-visible:bg-[var(--kv-row-bg-hover)] ${hoverKey === region.key ? 'bg-[var(--kv-row-bg-hover)]' : ''}`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {flag(region)}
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
              {onMap.length > visible ? (
                <button type="button" onClick={() => setVisible((count) => count + PAGE)} className="kv-tab mt-2 w-full rounded-lg py-1.5 text-[14px] font-semibold">
                  Pokaż więcej ({Math.min(PAGE, onMap.length - visible)} z {onMap.length - visible})
                </button>
              ) : null}

              {offMap.length > 0 ? (
                <div className="mt-3 border-t border-[var(--kv-chart-grid)] pt-3">
                  <span className="text-[13px] font-semibold text-[var(--kv-text-muted)]" data-tooltip-info={offMapNote}>{offMapTitle}</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">{offMap.map(chip)}</div>
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function RegionDetails({
  region,
  rowHeader,
  visible,
  onMore,
  onBack,
}: {
  region: WorldMapRegion
  rowHeader: readonly [string, string, string]
  visible: number
  onMore: () => void
  onBack: () => void
}) {
  const shown = region.rows.slice(0, visible)
  // Szeroko (panel na całą szerokość karty): z lewej kraj i trzy liczby, z prawej lista osób.
  return (
    <div className="grid gap-x-8 @3xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] @3xl:items-start">
      <div>
        <button type="button" onClick={onBack} className="kv-side-item rounded-md px-2 py-0.5">
          <span className="block whitespace-nowrap text-[13px] font-semibold">← Wszystkie</span>
        </button>
        <div className="mt-2 flex items-center gap-2">
          <CountryFlag fifaCode={region.fifa} countryName={region.name} glossy className="h-[16px] w-[24px] shrink-0" />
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
        <div className={`mt-3 grid grid-cols-[minmax(0,1fr)_3rem_4.5rem] gap-2 px-2 @3xl:mt-0 ${CAPS}`}>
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
            Pokaż więcej ({Math.min(PEOPLE_PAGE, region.rows.length - shown.length)} z {region.rows.length - shown.length})
          </button>
        ) : null}
      </div>
    </div>
  )
}
