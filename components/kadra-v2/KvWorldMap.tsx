'use client'

// Mapa świata kart V2 (Sędziowie → Ogólne; później Kraje) — ten sam wygląd co mapa Polski „Skąd pochodzą”
// (components/people/BirthMap.tsx): kolory w klasach (`--kv-map-0…5`, legenda pod mapą), stałe pole z liczbami
// wskazanego kraju pod mapą (`KvMapReadout`), kliknięcie — wybór (reszta przygaszona, panel pokazuje osoby z tego kraju).
// Ładowana dopiero po wybraniu formy „Mapa” (next/dynamic).
//
// Same kolory, bez liczb w krajach i bez kółek przy małych krajach (decyzja użytkownika 2026-12-09, po mapie Frekwencji:
// pięciocyfrowe średnie mieściły się tylko w dużych krajach — część krajów z liczbą, część bez, małe z kółkiem — szum).
// Liczby są w polu pod mapą i w zestawieniu. Kraj za mały, żeby było widać obrys (Malta, Luksemburg, San Marino…) —
// wskazany albo wybrany (także z zestawienia) dostaje pierścień w swoim miejscu na mapie.
//
// Układ (decyzja użytkownika 2026-12-08, po pierwszej wersji z mapą obok listy — świat miał 505×230 px): mapa na całą
// szerokość karty, pod nią zestawienie krajów (szeroko — dwie kolumny) albo szczegóły wybranego kraju. Mapa Polski
// zostaje obok listy (prawie kwadratowa — na całą szerokość byłaby wyższa niż ekran).
//
// Ujęcia (decyzja użytkownika 2026-12-08): „Europa” (na start — tam większość krajów i meczów; małe kraje większe niż
// na świecie) i „Świat”. Europa szeroko w kadrze 1000×625 (po bokach więcej Atlantyku i Rosji — mapa z polem i legendą mieści
// się na ekranie laptopa), wąsko (telefon) — w kadrze dopasowanym do Europy (szeroki zmniejszyłby tam kraje). Bez
// swobodnego przybliżania (na telefonie walczyłoby z przewijaniem strony). Kraje bez kształtu na dzisiejszej mapie
// (NRD) — kafelki pod listą, jak „Poza dzisiejszą Polską” na mapie Polski.

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { geoAzimuthalEqualArea, geoEqualEarth, geoPath, type GeoPermissibleObjects } from 'd3-geo'
import type { Polygon } from 'geojson'
import KvMapReadout from '@/components/kadra-v2/KvMapReadout'
import {
  byRegionValue,
  KvMapLegend,
  KvMapListHeader,
  KvMapRegionChip,
  KvMapRegionDetails,
  KvMapRegionFlag,
  KvMapRegionList,
  MAP_CAPS,
  MAP_PAGE,
  MAP_PANEL,
  MAP_ROWS_PAGE,
  type MapMetric,
  type MapRegion,
  type MapRow,
} from '@/components/kadra-v2/KvMapRegions'
import { mapClassingOf, regionMapClasses, regionMapClassOf, regionMapRampStep } from '@/lib/public/maps/mapClasses'
import { loadHomeNations, worldBaseFeatures, type WorldFeature } from '@/lib/public/maps/worldMap'

export type WorldMapFrame = 'europe' | 'world'

// Typy wspólne z mapą województw (`KvMapRegions.tsx`) — tu pod dawnymi nazwami.
export type WorldMapMetric = MapMetric
export type WorldMapRow = MapRow
export type WorldMapRegion = MapRegion

type Shape = { key: string; fifa: string | null; d: string; cx: number; cy: number; area: number }

const PAD = 8
const FRAME_WIDTH = 1000
// Europa w szerokim pojemniku: kadr 1,6 : 1; węższy pojemnik (od `WIDE_FROM` px w dół) — kadr dopasowany do Europy.
const EUROPE_WIDE_HEIGHT = 625
const WIDE_FROM = 600
const PAGE = MAP_PAGE
const PEOPLE_PAGE = MAP_ROWS_PAGE
const CAPS = MAP_CAPS
const PANEL = MAP_PANEL
// Europa: od Islandii i Portugalii po Kaukaz, od Przylądka Północnego po Izrael (sędziowie z UEFA).
const EUROPE_FIT: GeoPermissibleObjects = {
  type: 'MultiPoint',
  coordinates: [[-24.5, 64], [-10, 51.5], [-9.5, 36.5], [34.6, 30.5], [49.5, 40.5], [31, 71]],
}
const FRAME_LABELS: Record<WorldMapFrame, string> = { europe: 'Europa', world: 'Świat' }
// Pole kraju na ekranie (px²), poniżej którego obrys ginie — wskazany albo wybrany kraj dostaje pierścień.
const SMALL_AREA = 150

// Kształty w ujęciu: ścieżka, środek i pole największego wielokąta (np. Francja bez Korsyki) — miejsce pierścienia małego
// kraju. Europa przycięta do ramki.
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
      shapes.push({ key: item.key, fifa: item.fifaCode, d, cx: Number.NaN, cy: Number.NaN, area: 0 })
      continue
    }
    const [cx, cy] = path.centroid(best)
    shapes.push({ key: item.key, fifa: item.fifaCode, d, cx, cy, area: bestArea })
  }
  return { shapes, width: FRAME_WIDTH, height }
}

const byValue = byRegionValue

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
  const classes = regionMapClasses(values, metric.zeroCounts, mapClassingOf(metric.integer))
  // Granice klas o tym samym podpisie (np. 1,33 i 1,333) scalone — legenda bez „1,33–1,33”.
  const bounds = classes.bounds.filter((bound, index, all) => index === all.length - 1 || metric.format(bound) !== metric.format(all[index + 1]))
  const stepOf = (value: number | null) => regionMapRampStep(regionMapClassOf(value, bounds, metric.zeroCounts), bounds.length)
  const maxValue = Math.max(0, ...values)
  const show = (value: number | null) => (value === null ? '–' : metric.format(value))

  // Kreski w jednostkach mapy — na ekranie ta sama grubość niezależnie od szerokości.
  const unitsPerPx = width / Math.max(mapWidth, 1)
  const strokeWidth = (frame === 'europe' ? 1.2 : 0.7) * unitsPerPx
  const ringRadius = 8 * unitsPerPx

  // Kraje za małe, żeby było widać ich obrys (największy wielokąt poniżej `SMALL_AREA` px²) — środek pierścienia.
  const smallSpots = useMemo(() => {
    const best = new Map<string, Shape>()
    for (const shape of shapes) {
      if (!shape.fifa || !Number.isFinite(shape.cx)) continue
      const current = best.get(shape.fifa)
      if (!current || shape.area > current.area) best.set(shape.fifa, shape)
    }
    const spots = new Map<string, { x: number; y: number }>()
    for (const [fifa, shape] of best) {
      if (shape.area / (unitsPerPx * unitsPerPx) < SMALL_AREA) spots.set(fifa, { x: shape.cx, y: shape.cy })
    }
    return spots
  }, [shapes, unitsPerPx])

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

  const flag = (region: WorldMapRegion) => <KvMapRegionFlag region={region} />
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
  const chip = (region: WorldMapRegion) => <KvMapRegionChip key={region.key} region={region} show={show} flags onSelect={(key) => select(key)} />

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
              {/* Mały kraj wskazany albo wybrany — pierścień w jego miejscu (podkład w kolorze tła — widoczny na każdym kolorze). */}
              {[...outlinedFifas].map((fifa) => {
                const spot = smallSpots.get(fifa)
                if (!spot) return null
                return (
                  <g key={`r-${fifa}`} pointerEvents="none">
                    <circle cx={spot.x} cy={spot.y} r={ringRadius} fill="none" stroke="var(--kv-row-bg)" strokeWidth={4 * unitsPerPx} />
                    <circle cx={spot.x} cy={spot.y} r={ringRadius} fill="none" stroke={fifa === selected?.fifa ? 'var(--kv-text)' : 'var(--kv-text-muted)'} strokeWidth={2 * unitsPerPx} />
                  </g>
                )
              })}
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
          <KvMapLegend metric={metric} bounds={bounds} exact={classes.exact} />
        </section>

        {/* Panel pod mapą: zestawienie krajów (szeroko — dwie kolumny, kolejność w dół) albo wybrany kraj. */}
        <section ref={panelRef} className={`${PANEL} scroll-mt-28 p-3`} aria-live="polite">
          {selected ? (
            <KvMapRegionDetails
              region={selected}
              rowHeader={rowHeader}
              visible={peopleVisible}
              onMore={() => setPeopleVisible((count) => count + PEOPLE_PAGE)}
              onBack={() => setSelectedKey(null)}
              flags
            />
          ) : (
            <>
              <KvMapListHeader title={listTitle} metric={metric} count={regions.length} words={regionWords} />
              <KvMapRegionList
                regions={onMap}
                visible={visible}
                onMore={() => setVisible((count) => count + PAGE)}
                hoverKey={hoverKey}
                onHover={setHoverKey}
                onSelect={(key) => select(key)}
                stepOf={stepOf}
                maxValue={maxValue}
                show={show}
                flags
                className="@2xl:columns-2 @2xl:gap-x-8"
              />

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
