'use client'

// Mapa z kropkami w punktach miast (Miasta i stadiony → Ogólne → Wszystkie → Mapa; tabela 9 punktów zaakceptowana przez
// użytkownika 2026-12-30): kropka = miasto albo stadion (decyzja użytkownika 2026-12-30: mapa stadionów w trybie
// Stadiony) we współrzędnych miasta z bazy (migracje 106–108; stadiony nie mają własnych — dokładne i tak by się nie
// rozdzieliły: Narodowy i stadion Legii ok. 2 km, na mapie Polski ok. 2 px), pole kropki ∝ liczbie meczów, jeden kolor
// (decyzja użytkownika), duże kropki pod małymi (Katowice widać na Chorzowie, stadiony jednego miasta — jeden na drugim,
// każdy do wybrania z zestawienia). Ujęcia
// Europa (na start) · Świat · Polska jak w Klubach; mapa w dzisiejszych granicach, kraje bez kolorów (podkład). Reszta jak
// na mapie krajów (`KvWorldMap`): pole z liczbami w rogu mapy i pod mapą, zestawienie miast pod mapą (Polska — obok),
// kliknięcie — wybór (reszta przygaszona, pod mapą szczegóły miasta: stadiony, mecze i „Strona miasta →” — decyzja
// użytkownika). Miasta spoza kadru — przycisk do szerszego ujęcia; miasta bez współrzędnych — kafelki pod listą.
// Ładowana dopiero po wybraniu formy „Mapa” (next/dynamic).

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { geoTransverseMercator } from 'd3-geo'
import KvMapReadout from '@/components/kadra-v2/KvMapReadout'
import { buildShapes, WORLD_FRAME_WIDTH, WORLD_WIDE_FROM, type WorldMapFrame } from '@/components/kadra-v2/KvWorldMap'
import {
  byRegionValue,
  KvMapFrameSwitch,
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
} from '@/components/kadra-v2/KvMapRegions'
import { dotLegendValues, dotRadiusScale } from '@/lib/public/maps/cityDots'
import { POLAND_MAP_HEIGHT, POLAND_MAP_PROJECTION, POLAND_MAP_WIDTH, VOIVODESHIP_SHAPES } from '@/lib/public/maps/polandVoivodeships'
import { loadHomeNations, worldBaseFeatures, type WorldFeature } from '@/lib/public/maps/worldMap'
import { formatNumber, pluralPl } from '@/lib/public/format'

export type CityDotFrame = WorldMapFrame | 'poland'

// Miasto na mapie: obszar (liczby, szczegóły — jak kraj na mapie świata) ze współrzędnymi (null = brak w bazie);
// `inPoland` — miasto w dzisiejszej Polsce (ujęcie Polska).
export type CityDot = MapRegion & { lat: number | null; lon: number | null; inPoland: boolean }

const FRAME_OPTIONS: ReadonlyArray<{ key: CityDotFrame; label: string }> = [
  { key: 'europe', label: 'Europa' },
  { key: 'world', label: 'Świat' },
  { key: 'poland', label: 'Polska' },
]
const FRAME_NAMES: Record<CityDotFrame, string> = { europe: 'Europa', world: 'Świat', poland: 'Polska' }
// Promień największej kropki w ujęciu (px na ekranie): mapa od `WIDE_DOTS_FROM` px szerokości — duży, węższa (telefon) — mały.
const DOT_MAX_WIDE = 22
const DOT_MAX_NARROW = 14
const WIDE_DOTS_FROM = 480
// Pole wskazania wokół małej kropki (promień w px) — kursor i palec nie muszą trafić w 3 px.
const HIT_MIN_PX = 8
// Wypełnienie kropki: jeden kolor (kolor mapy „dużo”), półprzezroczysty — nakładające się kropki widać.
const DOT_FILL = 'var(--kv-map-4)'
const DOT_OPACITY = 0.72

// Mapa Polski — to samo odwzorowanie co gotowe ścieżki województw (`scripts/build-poland-voivodeships-map.mjs`).
const POLAND_PROJECTION = geoTransverseMercator()
  .rotate([POLAND_MAP_PROJECTION.rotate, 0])
  .scale(POLAND_MAP_PROJECTION.scale)
  .translate([POLAND_MAP_PROJECTION.translate[0], POLAND_MAP_PROJECTION.translate[1]])

type Placed = { dot: CityDot; x: number; y: number }

export default function KvCityDotMap({
  cities,
  metric,
  frame,
  onFrameChange,
  title,
  listTitle,
  regionWords,
  rowHeader,
  lastWidth,
  listName,
  itemOf,
  wideNames = false,
  offMapTitle,
  offMapNote,
  ariaLabel,
}: {
  cities: readonly CityDot[]
  metric: MapMetric
  frame: CityDotFrame
  onFrameChange: (frame: CityDotFrame) => void
  // Nagłówek mapy („Miasta meczów”) i listy („Miasta”); liczba miast w nagłówku listy.
  title: string
  listTitle: string
  regionWords: readonly [one: string, few: string, many: string]
  // Kolumny pierwszej listy w szczegółach miasta (zakładki list — w `lists` miasta).
  rowHeader: readonly [string, string, string]
  lastWidth?: string
  // Co pokazuje kliknięcie kropki — do wskazówki w polu pod mapą (np. „szczegóły miasta”); czyje liczby pojawią się
  // w polu (dopełniacz: „miasta”, „stadionu”).
  listName: string
  itemOf: string
  // Długie nazwy w zestawieniu (stadiony) — szersza kolumna nazwy.
  wideNames?: boolean
  // Kafelki miast bez współrzędnych w bazie.
  offMapTitle: string
  offMapNote: string
  ariaLabel: string
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [hoverKey, setHoverKey] = useState<string | null>(null)
  const [visible, setVisible] = useState(MAP_PAGE)
  const [rowsVisible, setRowsVisible] = useState(MAP_ROWS_PAGE)
  const [mapWidth, setMapWidth] = useState(WORLD_FRAME_WIDTH)
  const [homeNations, setHomeNations] = useState<WorldFeature[]>([])
  const mapBoxRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  // Rodzaj ostatniego wskazania (mysz / dotyk / pióro) — dotyk: pierwsze dotknięcie pokazuje liczby w polu, drugie wybiera.
  const pointerRef = useRef('mouse')

  useEffect(() => {
    const box = mapBoxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setMapWidth(box.clientWidth || WORLD_FRAME_WIDTH))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let active = true
    loadHomeNations()
      .then((features) => {
        if (active) setHomeNations(features)
      })
      .catch((error: unknown) => console.error('[KvCityDotMap] Nie udało się wczytać granic Anglii, Szkocji, Walii i Irlandii Północnej:', error))
    return () => {
      active = false
    }
  }, [])

  const isPoland = frame === 'poland'
  const wide = mapWidth >= WORLD_WIDE_FROM
  const features = useMemo(() => [...worldBaseFeatures(), ...homeNations], [homeNations])
  const world = useMemo(() => (frame === 'poland' ? null : buildShapes(features, frame, wide)), [features, frame, wide])
  const width = world ? world.width : POLAND_MAP_WIDTH
  const height = world ? world.height : POLAND_MAP_HEIGHT
  // Kreski i kropki w jednostkach mapy — na ekranie ta sama wielkość niezależnie od szerokości.
  const unitsPerPx = width / Math.max(mapWidth, 1)

  // Miasta w kadrze (punkt w ramce mapy; Polska — miasta z dzisiejszej Polski), poza kadrem i bez współrzędnych.
  const { placed, offFrame, noCoords } = useMemo(() => {
    const inFrame: Placed[] = []
    const outside: CityDot[] = []
    const missing: CityDot[] = []
    for (const dot of cities) {
      if (dot.lat === null || dot.lon === null) {
        missing.push(dot)
        continue
      }
      if (frame === 'poland' && !dot.inPoland) {
        outside.push(dot)
        continue
      }
      const point = world ? world.projection([dot.lon, dot.lat]) : POLAND_PROJECTION([dot.lon, dot.lat])
      if (!point || point[0] < 0 || point[0] > width || point[1] < 0 || point[1] > height) {
        outside.push(dot)
        continue
      }
      inFrame.push({ dot, x: point[0], y: point[1] })
    }
    // Duże pod małymi: rysowane od największej wartości.
    inFrame.sort((a, b) => (b.dot.value ?? 0) - (a.dot.value ?? 0) || a.dot.name.localeCompare(b.dot.name, 'pl'))
    return { placed: inFrame, offFrame: outside, noCoords: missing }
  }, [cities, frame, world, width, height])

  const maxValue = Math.max(0, ...placed.map((item) => item.dot.value ?? 0))
  const radiusPx = dotRadiusScale(maxValue, mapWidth >= WIDE_DOTS_FROM ? DOT_MAX_WIDE : DOT_MAX_NARROW)
  const radiusOf = (dot: CityDot) => radiusPx(dot.value ?? 0) * unitsPerPx
  const placedByKey = new Map(placed.map((item) => [item.dot.key, item]))
  const onMap = placed.map((item) => item.dot).sort(byRegionValue)

  const byKey = new Map(cities.map((dot) => [dot.key, dot]))
  const selected = selectedKey ? byKey.get(selectedKey) ?? null : null
  const hovered = hoverKey ? byKey.get(hoverKey) ?? null : null
  const show = (value: number | null) => (value === null ? '–' : metric.format(value))

  function select(key: string, fromMap = false) {
    setSelectedKey((current) => (current === key ? null : key))
    setRowsVisible(MAP_ROWS_PAGE)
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

  function onDotMove(event: PointerEvent<SVGElement>, key: string) {
    if (event.pointerType === 'mouse') setHoverKey(key)
  }

  // Mysz — wybór od razu (liczby były w polu już przy najechaniu); dotyk — najpierw liczby w polu, drugie dotknięcie wybiera.
  function onDotClick(key: string) {
    if (pointerRef.current !== 'mouse' && hoverKey !== key) {
      setHoverKey(key)
      return
    }
    select(key, true)
  }

  // Pole pod mapą: miasto wskazane (mysz, dotyk, wiersz zestawienia), inaczej wybrane.
  const shown = hovered ?? selected
  const readout = shown
    ? {
        flag: <KvMapRegionFlag region={shown} />,
        name: shown.name,
        label: metric.label,
        value: show(shown.value),
        details: [shown.basis, shown.summary, shown.names.length > 0 ? `${shown.names.slice(0, 3).join(', ')}${shown.names.length > 3 ? '…' : ''}` : null]
          .filter(Boolean)
          .join(' · '),
      }
    : null

  const ringKeys = [...new Set([selectedKey, hoverKey].filter((key): key is string => key !== null && placedByKey.has(key)))]
  const legendValues = dotLegendValues(maxValue)
  const legendMax = legendValues.length > 0 ? radiusPx(legendValues[legendValues.length - 1]) : 0
  // Szersze ujęcie dla miast spoza kadru: z Polski — Europa, z Europy — Świat.
  const widerFrame: CityDotFrame = isPoland ? 'europe' : 'world'

  return (
    <div className="@container">
      <div className={`grid grid-cols-[minmax(0,1fr)] gap-3 ${isPoland ? '@3xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]' : ''}`}>
        {/* Mapa — szerokość karty (Polska — obok zestawienia: prawie kwadratowa, na całą szerokość byłaby za wysoka). */}
        <section className={`${MAP_PANEL} p-3 ${isPoland ? '@3xl:sticky @3xl:top-28 @3xl:self-start' : ''}`} aria-label={ariaLabel}>
          <div className="flex items-center justify-between gap-2">
            <h3 className={`${MAP_CAPS} min-w-0 truncate`}>{title} · {metric.label}</h3>
            <KvMapFrameSwitch options={FRAME_OPTIONS} active={frame} onChange={(key) => onFrameChange(key as CityDotFrame)} />
          </div>
          {/* Wąsko mapa do krawędzi panelu (bez wewnętrznego marginesu — każdy piksel na telefonie się liczy). */}
          <div
            ref={mapBoxRef}
            className={`relative -mx-3 mt-2 ${isPoland ? '@3xl:mx-0' : '@2xl:mx-0'}`}
            onPointerDown={(event) => { pointerRef.current = event.pointerType }}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse') setHoverKey(null)
            }}
          >
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="block h-auto w-full touch-manipulation select-none"
              // Kontur lądów (jasny motyw — `--kv-map-outline`), jak na mapach krajów i województw.
              style={{ filter: 'var(--kv-map-outline, none)' }}
              role="img"
              aria-label={`${ariaLabel} — ${FRAME_NAMES[frame]}: ${metric.label}. Te same liczby w zestawieniu ${isPoland ? 'obok mapy' : 'pod mapą'}.`}
            >
              {/* Podkład: kraje (dzisiejsze granice) albo województwa — bez kolorów, kropki niosą liczby. */}
              {world
                ? world.shapes.map((shape) => (
                    <path key={shape.key} d={shape.d} fill="var(--kv-map-0)" stroke="var(--kv-row-bg)" strokeWidth={(frame === 'europe' ? 1.2 : 0.7) * unitsPerPx} strokeLinejoin="round" />
                  ))
                : VOIVODESHIP_SHAPES.map((shape) => (
                    <path key={shape.name} d={shape.d} fill="var(--kv-map-0)" stroke="var(--kv-row-bg)" strokeWidth={1.6 * unitsPerPx} strokeLinejoin="round" />
                  ))}
              {/* Kropki od największej — małe na wierzchu; wokół małej kropki większe pole wskazania. */}
              {placed.map(({ dot, x, y }) => {
                const r = radiusOf(dot)
                const hit = Math.max(r, HIT_MIN_PX * unitsPerPx)
                return (
                  <g
                    key={dot.key}
                    opacity={selected !== null && dot.key !== selectedKey ? 0.3 : 1}
                    className="cursor-pointer transition-opacity duration-150"
                    onPointerMove={(event) => onDotMove(event, dot.key)}
                    onClick={() => onDotClick(dot.key)}
                  >
                    {hit > r ? <circle cx={x} cy={y} r={hit} fill="transparent" /> : null}
                    <circle cx={x} cy={y} r={r} fill={DOT_FILL} fillOpacity={DOT_OPACITY} stroke="var(--kv-row-bg)" strokeWidth={1.2 * unitsPerPx} />
                  </g>
                )
              })}
              {/* Obwódka wskazanego i wybranego miasta (na wierzchu). */}
              {ringKeys.map((key) => {
                const item = placedByKey.get(key)
                if (!item) return null
                return (
                  <circle
                    key={`o-${key}`}
                    cx={item.x}
                    cy={item.y}
                    r={radiusOf(item.dot) + 1.5 * unitsPerPx}
                    fill="none"
                    stroke={key === selectedKey ? 'var(--kv-text)' : 'var(--kv-text-muted)'}
                    strokeWidth={2 * unitsPerPx}
                    pointerEvents="none"
                  />
                )
              })}
            </svg>

            {/* Pole na mapie, lewy górny róg (jak na mapie krajów): flaga i miasto, pod nimi miara i liczba. Tylko szeroko
                i poza mapą Polski (tam róg zajmuje Pomorze). Dubluje pole pod mapą (czytniki — tylko pole); nie łapie myszy. */}
            {shown && wide && !isPoland ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-2 top-2 rounded-lg border border-[var(--kv-bar-border)] bg-[color-mix(in_srgb,var(--kv-row-bg)_88%,transparent)] px-2.5 py-1.5 leading-tight shadow-sm"
              >
                <span className="flex items-center gap-1.5">
                  <KvMapRegionFlag region={shown} />
                  <span className="text-[14px] font-bold text-[var(--kv-text)]">{shown.name}</span>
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
              mouse: `Najedź na kropkę — tu pojawią się liczby ${itemOf}; kliknięcie — ${listName}`,
              touch: `Dotknij kropki — tu pojawią się liczby ${itemOf}; drugie dotknięcie — ${listName}`,
            }}
          />

          {/* Legenda: pole kropki = wartość miary w mieście. */}
          {legendValues.length > 0 ? (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--kv-text-muted)]">
              <span className="text-[var(--kv-text-subtle)]">{metric.label}:</span>
              {legendValues.map((value) => {
                const r = radiusPx(value)
                return (
                  <span key={value} className="inline-flex items-center gap-1 tabular-nums">
                    <svg width={2 * legendMax + 2} height={2 * legendMax + 2} aria-hidden="true" className="shrink-0">
                      <circle cx={legendMax + 1} cy={legendMax + 1} r={r} fill={DOT_FILL} fillOpacity={DOT_OPACITY} stroke="var(--kv-row-bg)" />
                    </svg>
                    {metric.format(value)}
                  </span>
                )
              })}
              <span className="text-[var(--kv-text-subtle)]">— pole kropki</span>
            </div>
          ) : null}
        </section>

        {/* Panel: zestawienie miast z kadru albo wybrane miasto. */}
        <section ref={panelRef} className={`${MAP_PANEL} @container scroll-mt-28 p-3`} aria-live="polite">
          {selected ? (
            <KvMapRegionDetails
              key={selected.key}
              region={selected}
              rowHeader={rowHeader}
              lastWidth={lastWidth}
              visible={rowsVisible}
              onMore={() => setRowsVisible((count) => count + MAP_ROWS_PAGE)}
              onBack={() => setSelectedKey(null)}
              flags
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
                stepOf={() => 4}
                maxValue={maxValue}
                show={show}
                flags
                wideNames={wideNames}
                className={isPoland ? '' : '@2xl:columns-2 @2xl:gap-x-8'}
              />
              {offFrame.length > 0 ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--kv-chart-grid)] pt-3">
                  <span className="text-[13px] font-semibold text-[var(--kv-text-muted)]">
                    {isPoland ? 'Poza Polską' : 'Poza mapą Europy'}: {formatNumber(offFrame.length)} {pluralPl(offFrame.length, ...regionWords)}
                  </span>
                  <button type="button" onClick={() => onFrameChange(widerFrame)} className="kv-side-item rounded-md px-2 py-0.5 text-[13px] font-semibold">
                    {FRAME_NAMES[widerFrame]} →
                  </button>
                </div>
              ) : null}
              {noCoords.length > 0 ? (
                <div className="mt-3 border-t border-[var(--kv-chart-grid)] pt-3">
                  <span className="text-[13px] font-semibold text-[var(--kv-text-muted)]" data-tooltip-info={offMapNote}>{offMapTitle}</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {noCoords.map((dot) => <KvMapRegionChip key={dot.key} region={dot} show={show} flags onSelect={(key) => select(key)} />)}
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
