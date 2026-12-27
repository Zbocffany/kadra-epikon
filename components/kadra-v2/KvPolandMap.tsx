'use client'

// Mapa województw kart V2 (Mecze → Frekwencja → „Dom / wyjazd” → Mapa, przycisk „Dom”) — ten sam wygląd co mapa
// „Skąd pochodzą” (components/people/BirthMap.tsx) i części wspólne z mapą świata (`KvMapRegions.tsx`): kolory w klasach
// (`--kv-map-0…5`, legenda pod mapą), wartość wpisana w województwo, stałe pole z liczbami wskazanego województwa pod
// mapą (`KvMapReadout`), kliknięcie — wybór (reszta przygaszona, panel pokazuje listę z tego województwa). Ładowana
// dopiero po wybraniu formy „Mapa” (next/dynamic).
//
// Układ jak mapa „Skąd pochodzą” (zasada map 2026-12-08): mapa Polski obok zestawienia (prawie kwadratowa — na całą
// szerokość byłaby wyższa niż ekran), wąsko — jedna pod drugą. Obszary bez kształtu (np. miasta bez wpisanego
// województwa) — kafelki pod zestawieniem.

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import KvMapReadout from '@/components/kadra-v2/KvMapReadout'
import {
  byRegionValue,
  KvMapLegend,
  KvMapListHeader,
  KvMapRegionChip,
  KvMapRegionDetails,
  KvMapRegionList,
  MAP_CAPS,
  MAP_PAGE,
  MAP_PANEL,
  MAP_ROWS_PAGE,
  regionBarOf,
  type MapMetric,
  type MapRegion,
} from '@/components/kadra-v2/KvMapRegions'
import { mapClassingOf, regionMapClasses, regionMapClassOf, regionMapRampStep } from '@/lib/public/maps/mapClasses'
import { POLAND_MAP_HEIGHT, POLAND_MAP_WIDTH, VOIVODESHIP_SHAPES } from '@/lib/public/maps/polandVoivodeships'

const SHAPE_KEYS = new Set(VOIVODESHIP_SHAPES.map((shape) => shape.name))

export default function KvPolandMap({
  regions,
  metric,
  title,
  subtitle,
  listTitle,
  regionWords,
  rowHeader,
  listName,
  offMapTitle,
  offMapNote,
  ariaLabel,
  frames,
}: {
  // Klucz obszaru = nazwa województwa małymi literami (jak w ścieżkach mapy); inne klucze — kafelki pod zestawieniem.
  regions: readonly MapRegion[]
  metric: MapMetric
  // Nagłówek mapy („Mecze w domu”) z dopiskiem z prawej („dzisiejsze województwa”) i zestawienia („Województwa”).
  title: string
  subtitle: string
  listTitle: string
  regionWords: readonly [one: string, few: string, many: string]
  // Kolumny listy po wyborze województwa (np. Miasto · Mecze · Średnio).
  rowHeader: readonly [string, string, string]
  // Co pokazuje kliknięcie województwa — do wskazówki w polu pod mapą (np. „lista miast”).
  listName: string
  offMapTitle: string
  offMapNote: string
  ariaLabel: string
  // Przełącznik ujęć w nagłówku (Kluby: Europa · Świat · Polska — jak na mapie świata); dopisek przechodzi wtedy pod nagłówek.
  frames?: ReactNode
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [hoverKey, setHoverKey] = useState<string | null>(null)
  const [visible, setVisible] = useState(MAP_PAGE)
  const [rowsVisible, setRowsVisible] = useState(MAP_ROWS_PAGE)
  const [mapWidth, setMapWidth] = useState(POLAND_MAP_WIDTH)
  const mapBoxRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  // Rodzaj ostatniego wskazania (mysz / dotyk / pióro) — dotyk: pierwsze dotknięcie pokazuje liczby w polu, drugie wybiera.
  const pointerRef = useRef('mouse')

  useEffect(() => {
    const box = mapBoxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setMapWidth(box.clientWidth || POLAND_MAP_WIDTH))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const regionByKey = new Map(regions.map((region) => [region.key, region]))
  const onMap = regions.filter((region) => SHAPE_KEYS.has(region.key)).sort(byRegionValue)
  const offMap = regions.filter((region) => !SHAPE_KEYS.has(region.key)).sort(byRegionValue)
  const selected = selectedKey ? regionByKey.get(selectedKey) ?? null : null
  const hovered = hoverKey ? regionByKey.get(hoverKey) ?? null : null

  // Klasy z województw (kafelki poza mapą nie przesuwają granic kolorów).
  const values = onMap.map((region) => region.value).filter((value): value is number => value !== null)
  const classes = regionMapClasses(values, metric.zeroCounts, mapClassingOf(metric.integer))
  // Granice klas o tym samym podpisie scalone — legenda bez „12 000–12 000”.
  const bounds = classes.bounds.filter((bound, index, all) => index === all.length - 1 || metric.format(bound) !== metric.format(all[index + 1]))
  const stepOf = (value: number | null) => regionMapRampStep(regionMapClassOf(value, bounds, metric.zeroCounts), bounds.length)
  const maxValue = Math.max(0, ...values)
  // Paski zestawienia w skali bez wartości odstającej (`regionMapClasses`); odstająca — pełny pasek z przerwą.
  const barOf = regionBarOf(metric, values, classes.coreMax)
  const show = (value: number | null) => (value === null ? '–' : metric.format(value))
  // Napisy w jednostkach mapy — na ekranie ok. 12,5 px niezależnie od szerokości.
  const unitsPerPx = POLAND_MAP_WIDTH / Math.max(mapWidth, 1)
  const labelSize = 12.5 * unitsPerPx

  function select(key: string, fromMap = false) {
    setSelectedKey((current) => (current === key ? null : key))
    setRowsVisible(MAP_ROWS_PAGE)
    // Wąsko (panel pod mapą): po wyborze na mapie — przewinięcie do panelu.
    if (fromMap) {
      requestAnimationFrame(() => {
        const panel = panelRef.current
        const box = mapBoxRef.current
        if (panel && box && panel.getBoundingClientRect().top >= box.getBoundingClientRect().bottom) {
          panel.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      })
    }
  }

  function onShapeMove(event: PointerEvent<SVGPathElement>, key: string) {
    if (event.pointerType === 'mouse' && regionByKey.has(key)) setHoverKey(key)
  }

  // Mysz — wybór od razu (liczby były w polu już przy najechaniu); dotyk — najpierw liczby w polu, drugie dotknięcie wybiera.
  function onShapeClick(key: string) {
    if (!regionByKey.has(key)) return
    if (pointerRef.current !== 'mouse' && hoverKey !== key) {
      setHoverKey(key)
      return
    }
    select(key, true)
  }

  const shown = hovered ?? selected
  const readout = shown
    ? {
        name: shown.name,
        label: metric.label,
        value: show(shown.value),
        details: [shown.basis, shown.summary, shown.names.length > 0 ? `${shown.names.slice(0, 3).join(', ')}${shown.names.length > 3 ? '…' : ''}` : null]
          .filter(Boolean)
          .join(' · '),
      }
    : null
  const dimOthers = selected !== null
  const outlined = [...new Set([selectedKey, hoverKey].filter((key): key is string => key !== null && SHAPE_KEYS.has(key)))]

  return (
    <div className="@container">
      <div className="grid gap-3 @3xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {/* Mapa */}
        <section className={`${MAP_PANEL} p-3 @3xl:sticky @3xl:top-28 @3xl:self-start`} aria-label={ariaLabel}>
          {frames ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className={`${MAP_CAPS} min-w-0 truncate`}>{title} · {metric.label}</h3>
                {frames}
              </div>
              <div className="pt-0.5 text-[12px] text-[var(--kv-text-subtle)]">{subtitle}</div>
            </>
          ) : (
            <div className="flex items-baseline justify-between gap-2">
              <h3 className={`${MAP_CAPS} min-w-0 truncate`}>{title} · {metric.label}</h3>
              <span className="shrink-0 text-[12px] text-[var(--kv-text-subtle)]">{subtitle}</span>
            </div>
          )}
          {/* Wąsko (mapa nad listą) — do krawędzi panelu, bez wewnętrznego marginesu. */}
          <div
            ref={mapBoxRef}
            className="relative -mx-3 mt-2 @3xl:mx-0"
            onPointerDown={(event) => { pointerRef.current = event.pointerType }}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse') setHoverKey(null)
            }}
          >
            <svg
              viewBox={`0 0 ${POLAND_MAP_WIDTH} ${POLAND_MAP_HEIGHT}`}
              className="block h-auto w-full touch-manipulation select-none"
              // Kontur kraju (jasny motyw — `--kv-map-outline`), jak na mapie „Skąd pochodzą”.
              style={{ filter: 'var(--kv-map-outline, none)' }}
              role="img"
              aria-label={`${ariaLabel}: ${metric.label}. Te same liczby w zestawieniu obok mapy.`}
            >
              {VOIVODESHIP_SHAPES.map((shape) => {
                const region = regionByKey.get(shape.name)
                const isDim = dimOthers && selectedKey !== shape.name
                return (
                  <path
                    key={shape.name}
                    d={shape.d}
                    fill={`var(--kv-map-${stepOf(region?.value ?? null)})`}
                    stroke="var(--kv-row-bg)"
                    strokeWidth={1.6 * unitsPerPx}
                    strokeLinejoin="round"
                    opacity={isDim ? 0.38 : 1}
                    className={region ? 'cursor-pointer transition-opacity duration-150' : 'transition-opacity duration-150'}
                    onPointerMove={(event) => onShapeMove(event, shape.name)}
                    onClick={() => onShapeClick(shape.name)}
                  />
                )
              })}
              {/* Obrys wskazanego i wybranego województwa (na wierzchu). */}
              {outlined.map((key) => {
                const shape = VOIVODESHIP_SHAPES.find((item) => item.name === key)
                return shape ? (
                  <path
                    key={`o-${key}`}
                    d={shape.d}
                    fill="none"
                    stroke={key === selectedKey ? 'var(--kv-text)' : 'var(--kv-text-muted)'}
                    strokeWidth={2.4 * unitsPerPx}
                    strokeLinejoin="round"
                    pointerEvents="none"
                  />
                ) : null
              })}
              {/* Wartość w województwie (napis w kolorze dobranym do wypełnienia); bez danych — „–”. */}
              {VOIVODESHIP_SHAPES.map((shape) => {
                const value = regionByKey.get(shape.name)?.value ?? null
                return (
                  <text
                    key={`t-${shape.name}`}
                    x={shape.cx}
                    y={shape.cy}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={`var(--kv-map-ink-${stepOf(value)})`}
                    fontSize={labelSize}
                    opacity={dimOthers && selectedKey !== shape.name ? 0.45 : 1}
                    className="pointer-events-none font-bold tabular-nums"
                  >
                    {show(value)}
                  </text>
                )
              })}
            </svg>
          </div>

          <KvMapReadout
            item={readout}
            hint={{
              mouse: `Najedź na województwo — tu pojawią się jego liczby; kliknięcie — ${listName}`,
              touch: `Dotknij województwa — tu pojawią się jego liczby; drugie dotknięcie — ${listName}`,
            }}
          />

          <KvMapLegend metric={metric} bounds={bounds} exact={classes.exact} openTop={classes.openTop} />
        </section>

        {/* Panel: zestawienie albo wybrane województwo (własny kontener — szczegóły układają się wg szerokości panelu). */}
        <section ref={panelRef} className={`${MAP_PANEL} @container scroll-mt-28 p-3`} aria-live="polite">
          {selected ? (
            <KvMapRegionDetails
              key={selected.key}
              region={selected}
              rowHeader={rowHeader}
              visible={rowsVisible}
              onMore={() => setRowsVisible((count) => count + MAP_ROWS_PAGE)}
              onBack={() => setSelectedKey(null)}
              flags={false}
            />
          ) : (
            <>
              <KvMapListHeader title={listTitle} metric={metric} count={onMap.length} words={regionWords} />
              <KvMapRegionList
                regions={onMap}
                visible={visible}
                onMore={() => setVisible((count) => count + MAP_PAGE)}
                hoverKey={hoverKey}
                onHover={setHoverKey}
                onSelect={(key) => select(key)}
                stepOf={stepOf}
                maxValue={maxValue}
                barOf={barOf}
                show={show}
                flags={false}
              />
              {offMap.length > 0 ? (
                <div className="mt-3 border-t border-[var(--kv-chart-grid)] pt-3">
                  <span className="text-[13px] font-semibold text-[var(--kv-text-muted)]" data-tooltip-info={offMapNote}>{offMapTitle}</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {offMap.map((region) => <KvMapRegionChip key={region.key} region={region} show={show} flags={false} onSelect={(key) => select(key)} />)}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
