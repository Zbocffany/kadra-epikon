'use client'

// Mapa świata kart V2 (Sędziowie → Ogólne, Mecze → Wszystkie i Frekwencja; później Kraje) — ten sam wygląd co mapa Polski „Skąd pochodzą”
// (components/people/BirthMap.tsx): kolory w klasach (`--kv-map-0…5`, legenda pod mapą), stałe pole z liczbami
// wskazanego kraju pod mapą (`KvMapReadout`), kliknięcie — wybór (reszta przygaszona, panel pokazuje osoby z tego kraju).
// Ładowana dopiero po wybraniu formy „Mapa” (next/dynamic).
//
// Same kolory, bez liczb w krajach i bez kółek przy małych krajach (decyzja użytkownika 2026-12-09, po mapie Frekwencji:
// pięciocyfrowe średnie mieściły się tylko w dużych krajach — część krajów z liczbą, część bez, małe z kółkiem — szum).
// Liczby są w polu pod mapą i w zestawieniu, a główna liczba wskazanego kraju — także w małym polu w lewym górnym rogu
// mapy (2026-12-10, szeroko; flaga, kod FIFA i liczba). Kraj bez danych też ma po wskazaniu nazwę i zero (zbiór
// `countries` — wszystkie kraje z bazy). Kraj za mały, żeby było widać obrys (Malta, Luksemburg, San Marino…) —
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
import { geoAzimuthalEqualArea, geoEqualEarth, geoPath, type GeoPermissibleObjects, type GeoProjection } from 'd3-geo'
import type { Polygon } from 'geojson'
import KvMapReadout from '@/components/kadra-v2/KvMapReadout'
import {
  KvMapLegend,
  KvMapListHeader,
  KvMapRegionChip,
  KvMapFrameSwitch,
  KvMapRegionDetails,
  KvMapRegionFlag,
  KvMapRegionList,
  MAP_CAPS,
  MAP_PAGE,
  MAP_PANEL,
  MAP_ROWS_PAGE,
  regionBarOf,
  regionOrderOf,
  type MapFrameOption,
  type MapMetric,
  type MapRegion,
  type MapRow,
} from '@/components/kadra-v2/KvMapRegions'
import { mapClassingOf, regionMapClasses, regionMapClassOf, regionMapStep } from '@/lib/public/maps/mapClasses'
import { loadHomeNations, worldBaseFeatures, type WorldFeature } from '@/lib/public/maps/worldMap'
import { countryNamesByFifa } from '@/lib/public/countries/countryNames'
import { loadCurrentPublicDatasets } from '@/lib/public/data/client'

export type WorldMapFrame = 'europe' | 'world'

// Typy wspólne z mapą województw (`KvMapRegions.tsx`) — tu pod dawnymi nazwami.
export type WorldMapMetric = MapMetric
export type WorldMapRow = MapRow
export type WorldMapRegion = MapRegion

export type WorldShape = { key: string; fifa: string | null; d: string; cx: number; cy: number; area: number }
type Shape = WorldShape

const PAD = 8
export const WORLD_FRAME_WIDTH = 1000
const FRAME_WIDTH = WORLD_FRAME_WIDTH
// Europa w szerokim pojemniku: kadr 1,6 : 1; węższy pojemnik (od `WIDE_FROM` px w dół) — kadr dopasowany do Europy.
const EUROPE_WIDE_HEIGHT = 625
export const WORLD_WIDE_FROM = 600
const WIDE_FROM = WORLD_WIDE_FROM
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
// Świat szeroko: pusty pas nad lądem (jednostki mapy) — miejsce na pole z liczbą w lewym górnym rogu (inaczej
// zasłaniałoby Alaskę). Europa ma tam Atlantyk.
const WORLD_TOP_BAND = 64
// Kraj bez danych wskazany na mapie (nazwa ze zbioru `countries`) — klucz `empty:<FIFA>`, bez wyboru i listy.
const EMPTY_PREFIX = 'empty:'

// Kształty w ujęciu: ścieżka, środek i pole największego wielokąta (np. Francja bez Korsyki) — miejsce pierścienia małego
// kraju. Europa przycięta do ramki. Odwzorowanie ujęcia — także dla kropek miast (`KvCityDotMap`).
export function buildShapes(features: readonly WorldFeature[], frame: WorldMapFrame, wide: boolean): { shapes: Shape[]; width: number; height: number; projection: GeoProjection } {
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
    // Świat szeroko — pas nad lądem na pole z liczbą (`WORLD_TOP_BAND`).
    const top = frame === 'world' && wide ? WORLD_TOP_BAND : 0
    projection.translate([projection.translate()[0] + PAD, projection.translate()[1] + PAD + top - y0])
    height = Math.ceil(y1 - y0 + 2 * PAD + top)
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
  return { shapes, width: FRAME_WIDTH, height, projection }
}

export default function KvWorldMap({
  regions,
  metric,
  frame,
  onFrameChange,
  extraFrames,
  onExtraFrame,
  title,
  listTitle,
  regionWords,
  rowHeader,
  lastWidth,
  listName,
  offMapTitle,
  offMapNote,
  emptyNote = 'Brak danych',
  ariaLabel,
}: {
  regions: readonly WorldMapRegion[]
  metric: WorldMapMetric
  frame: WorldMapFrame
  onFrameChange: (frame: WorldMapFrame) => void
  // Dodatkowe ujęcia po Europie i Świecie — inna mapa w tym miejscu (Kluby: „Polska”, mapa województw); wybór robi karta.
  extraFrames?: readonly MapFrameOption[]
  onExtraFrame?: (key: string) => void
  // Nagłówek mapy („Kraj sędziego”) i listy („Kraje”); liczba krajów w nagłówku listy.
  title: string
  listTitle: string
  regionWords: readonly [one: string, few: string, many: string]
  // Kolumny listy osób po wyborze kraju (np. Sędzia · Mecze · Pkt/mecz).
  rowHeader: readonly [string, string, string]
  // Szerokość ostatniej kolumny listy (słowa, np. rozgrywki meczu); na start 4,5 rem.
  lastWidth?: string
  // Co pokazuje kliknięcie kraju — do wskazówki w polu pod mapą (np. „lista sędziów”).
  listName: string
  offMapTitle: string
  offMapNote: string
  // Kraj bez danych po wskazaniu — zdanie w polu pod mapą (np. „Polska nie grała w tym kraju”; przy filtrach —
  // „w zakresie filtrów”). Funkcja — zdanie zależne od kraju (mapa rywali: Polska nie jest swoim rywalem).
  emptyNote?: string | ((fifa: string) => string)
  ariaLabel: string
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [hoverKey, setHoverKey] = useState<string | null>(null)
  const [visible, setVisible] = useState(PAGE)
  const [peopleVisible, setPeopleVisible] = useState(PEOPLE_PAGE)
  const [mapWidth, setMapWidth] = useState(FRAME_WIDTH)
  const [homeNations, setHomeNations] = useState<WorldFeature[]>([])
  // Nazwy wszystkich krajów z bazy (zbiór `countries`) — kraj bez danych też ma nazwę po wskazaniu. Bez zbioru (błąd,
  // stara baza bez migracji 087) mapa działa jak wcześniej: kraj bez danych nie reaguje.
  const [countryNames, setCountryNames] = useState<Map<string, string> | null>(null)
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

  useEffect(() => {
    let active = true
    loadCurrentPublicDatasets(['countries'])
      .then(({ countries }) => {
        if (active) setCountryNames(countryNamesByFifa(countries))
      })
      .catch((error: unknown) => console.error('[KvWorldMap] Nie udało się wczytać nazw krajów:', error))
    return () => {
      active = false
    }
  }, [])

  const features = useMemo(() => [...worldBaseFeatures(), ...homeNations], [homeNations])
  const wide = mapWidth >= WIDE_FROM
  const { shapes, width, height } = useMemo(() => buildShapes(features, frame, wide), [features, frame, wide])

  const regionByFifa = useMemo(() => new Map(regions.filter((region) => region.fifa).map((region) => [region.fifa as string, region])), [regions])
  const shapeFifas = useMemo(() => new Set(features.map((item) => item.fifaCode).filter(Boolean)), [features])
  // Kolejność według miary (rok pierwszego meczu — od najwcześniejszego).
  const byValue = regionOrderOf(metric)
  const onMap = regions.filter((region) => region.fifa && shapeFifas.has(region.fifa)).sort(byValue)
  // Granice Wysp Brytyjskich dochodzą chwilę później — do tego czasu Anglia, Szkocja i Walia nie trafiają do kafelków.
  const offMap = regions.filter((region) => !(region.fifa && (shapeFifas.has(region.fifa) || (homeNations.length === 0 && ['ENG', 'SCO', 'WAL', 'NIR'].includes(region.fifa))))).sort(byValue)
  const regionByKey = new Map(regions.map((region) => [region.key, region]))
  const selected = selectedKey ? regionByKey.get(selectedKey) ?? null : null
  // Kraj bez danych — obszar zastępczy (bez wartości, liczb i listy; w polu pod mapą zdanie `emptyNote`).
  const emptyFifa = hoverKey?.startsWith(EMPTY_PREFIX) ? hoverKey.slice(EMPTY_PREFIX.length) : null
  const emptyName = emptyFifa ? countryNames?.get(emptyFifa) ?? null : null
  const hovered = hoverKey
    ? regionByKey.get(hoverKey) ?? (emptyFifa && emptyName
      ? { key: hoverKey, name: emptyName, fifa: emptyFifa, value: null, summary: typeof emptyNote === 'function' ? emptyNote(emptyFifa) : emptyNote, names: [], tiles: [], rows: [] }
      : null)
    : null
  const hoveredEmpty = emptyFifa !== null && hovered !== null

  const values = regions.map((region) => region.value).filter((value): value is number => value !== null)
  // Liczby (Sędziowie, Mecze) — naturalne przerwy, średnie (Pkt/mecz) — kwantyle (`mapClasses.ts`); stałe klasy
  // (epoki pierwszego meczu) — z miary.
  // Wartość odstająca (Polska w Meczach) — poza wyznaczaniem klas, najwyższa klasa otwarta („od 10”, `openTop`).
  const classes = metric.fixed
    ? { bounds: [...metric.fixed.bounds], exact: false, openTop: false, coreMax: Math.max(0, ...values) }
    : regionMapClasses(values, metric.zeroCounts, mapClassingOf(metric.integer))
  // Granice klas o tym samym podpisie (np. 1,33 i 1,333) scalone — legenda bez „1,33–1,33”.
  const bounds = metric.fixed ? classes.bounds : classes.bounds.filter((bound, index, all) => index === all.length - 1 || metric.format(bound) !== metric.format(all[index + 1]))
  const stepOf = (value: number | null) => regionMapStep(regionMapClassOf(value, bounds, metric.zeroCounts), bounds.length, metric.lowerFirst)
  const maxValue = Math.max(0, ...values)
  const barOf = regionBarOf(metric, values, classes.coreMax)
  const show = (value: number | null) => (value === null ? '–' : metric.format(value))
  // Kraj bez danych: liczba (Mecze, Sędziowie) — 0; średnia, procent, rok — „–” (0,00 byłoby nieprawdą).
  const emptyValue = metric.integer && !metric.fixed ? metric.format(0) : '–'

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

  // Kraj bez danych: dotyk — liczby w polu (jak pierwsze dotknięcie kraju z danymi); mysz — nic (pole już przy najechaniu).
  function onEmptyClick(key: string) {
    if (pointerRef.current !== 'mouse') setHoverKey(key)
  }

  const flag = (region: WorldMapRegion) => <KvMapRegionFlag region={region} />
  // Pole pod mapą: kraj wskazany (mysz, dotyk, wiersz zestawienia), inaczej wybrany.
  const shown = hovered ?? selected
  const readout = shown
    ? {
        flag: flag(shown),
        name: shown.name,
        label: metric.label,
        value: hoveredEmpty && shown === hovered ? emptyValue : show(shown.value),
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
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {/* Mapa — cała szerokość karty. */}
        <section className={`${PANEL} p-3`} aria-label={ariaLabel}>
          <div className="flex items-center justify-between gap-2">
            <h3 className={`${CAPS} min-w-0 truncate`}>{title} · {metric.label}</h3>
            {/* Ujęcie: Europa (na start) albo cały świat (i dodatkowe ujęcia karty). */}
            <KvMapFrameSwitch
              options={[...(['europe', 'world'] as const).map((key) => ({ key, label: FRAME_LABELS[key] })), ...(extraFrames ?? [])]}
              active={frame}
              onChange={(key) => {
                if (key === 'europe' || key === 'world') onFrameChange(key)
                else onExtraFrame?.(key)
              }}
            />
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
                // Kraj bez danych, ale z nazwą w bazie — wskazanie pokazuje nazwę i zero (bez wyboru).
                const emptyKey = !region && shape.fifa && countryNames?.has(shape.fifa) ? `${EMPTY_PREFIX}${shape.fifa}` : null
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
                    onPointerMove={region ? (event) => onRegionMove(event, region.key) : emptyKey ? (event) => onRegionMove(event, emptyKey) : undefined}
                    onClick={region ? () => onRegionClick(region.key) : emptyKey ? () => onEmptyClick(emptyKey) : undefined}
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

            {/* Pole na mapie, lewy górny róg pod tytułem (decyzje użytkownika 2026-12-10): pole pod mapą przy wysokiej
                mapie bywa pod krawędzią ekranu. Dwie linijki — flaga i kod FIFA, pod nimi miara i liczba (pełna nazwa
                w polu pod mapą); wąskie, więc mało zasłania. Europa — nad Atlantykiem; Świat — w pasie nad lądem
                (`WORLD_TOP_BAND`, inaczej zasłaniałoby Alaskę). Tylko szeroko: na telefonie w rogu Europy jest Islandia,
                a pole pod mapą jest tuż pod nią. Dubluje pole (czytniki — tylko pole); nie łapie myszy. */}
            {shown && wide ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-2 top-2 rounded-lg border border-[var(--kv-bar-border)] bg-[color-mix(in_srgb,var(--kv-row-bg)_88%,transparent)] px-2.5 py-1.5 leading-tight shadow-sm"
              >
                <span className="flex items-center gap-1.5">
                  <KvMapRegionFlag region={shown} />
                  <span className="text-[14px] font-bold text-[var(--kv-text)]">{shown.fifa ?? shown.name}</span>
                </span>
                <span className="mt-0.5 block whitespace-nowrap text-[12px] text-[var(--kv-text-muted)]">
                  {metric.label}: <span className="text-[14px] font-bold tabular-nums text-[var(--kv-text)]">{readout?.value}</span>
                </span>
              </div>
            ) : null}
          </div>

          <KvMapReadout
            item={readout}
            hint={{
              mouse: `Najedź na kraj — tu pojawią się jego liczby; kliknięcie — ${listName}`,
              touch: `Dotknij kraju — tu pojawią się jego liczby; drugie dotknięcie — ${listName}`,
            }}
          />

          {/* Legenda: kolor = wartość miary w kraju. */}
          <KvMapLegend metric={metric} bounds={bounds} exact={classes.exact} openTop={classes.openTop} />
        </section>

        {/* Panel pod mapą: zestawienie krajów (szeroko — dwie kolumny, kolejność w dół) albo wybrany kraj. */}
        <section ref={panelRef} className={`${PANEL} scroll-mt-28 p-3`} aria-live="polite">
          {selected ? (
            <KvMapRegionDetails
              key={selected.key}
              region={selected}
              rowHeader={rowHeader}
              lastWidth={lastWidth}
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
                barOf={barOf}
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
