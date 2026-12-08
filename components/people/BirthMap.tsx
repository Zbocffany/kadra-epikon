'use client'

// Mapa „Skąd pochodzą” (Piłkarze Polski — każda zakładka poza Debiutami, forma „Mapa”) — ładowana dopiero po wybraniu.
//
// Ta sama lista co tabela zakładki (filtry, wyszukiwarka, status, widok, przełączniki). Miara (pasek „Na mapie” nad mapą):
// „Zawodnicy” albo kolumna tabeli — suma albo średnia liczona z sum województwa (`BirthMapMetric`).
// Układ (szeroki pojemnik — obok siebie, wąski — jeden pod drugim):
// - mapa dzisiejszych województw: kolor = miara (skala „jak mapa wysokości” w klasach, legenda pod mapą), wartość w każdym
//   województwie; liczby wskazanego województwa w stałym polu pod mapą (`KvMapReadout`, z podstawą średniej — od
//   2026-12-08 zamiast dymka przy kursorze, który zasłaniał mapę); kliknięcie — wybór (dotyk: pierwsze dotknięcie —
//   liczby w polu, drugie — wybór);
// - panel: zestawienie województw wg miary (pasek + wartość; to samo co mapa, także dla klawiatury i czytników ekranu),
//   pod nim „Poza dzisiejszą Polską” w dwóch podsekcjach: urodzeni w ówczesnej Polsce (miasto dziś za granicą, np. Lwów
//   przed wojną) i urodzeni za granicą — kafelki wg dzisiejszego kraju; na końcu brak danych.
//   Po wyborze (mapa, wiersz albo kraj) panel pokazuje zawodników stamtąd: liczby, lista z miastem urodzenia.
//   Telefon: panel pod mapą — wybór na mapie przewija do panelu.

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import CountryFlag from '@/components/CountryFlag'
import KvMapReadout from '@/components/kadra-v2/KvMapReadout'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import { mapClassingOf } from '@/lib/public/maps/mapClasses'
import { POLAND_MAP_HEIGHT, POLAND_MAP_WIDTH, VOIVODESHIP_SHAPES } from '@/lib/public/maps/polandVoivodeships'
import { displayName } from '@/lib/public/people'
import {
  birthMapClasses,
  birthMapClassLabel,
  birthMapClassOf,
  birthMapRampStep,
  type BirthMap as BirthMapData,
  type BirthMapGroup,
  type BirthMapMetric,
  type BirthMapPerson,
} from '@/lib/public/players/birthMap'

const PAGE = 12
const CAPS = 'text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]'
const PANEL = 'rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)]'

function formatNumber(value: number): string {
  return value.toLocaleString('pl-PL')
}

// Miasta urodzenia w grupie (do dymka kafelka) — bez powtórzeń, od najczęstszego.
function citiesOf(group: BirthMapGroup): string {
  const counts = new Map<string, number>()
  for (const person of group.people) if (person.city) counts.set(person.city.name, (counts.get(person.city.name) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pl')).map(([name]) => name).join(', ')
}

// Rzeczownik męskoosobowy po liczbie: „1 zawodnik”, inaczej „zawodników” („74 zawodników”, nie „74 zawodnicy”).
function playersWord(count: number): string {
  return count === 1 ? 'zawodnik' : 'zawodników'
}

// Kolejność: wartość malejąco (brak — na końcu), potem liczba zawodników, nazwa.
function byValue(valueOf: (group: BirthMapGroup) => number | null) {
  return (a: BirthMapGroup, b: BirthMapGroup): number => {
    const va = valueOf(a)
    const vb = valueOf(b)
    if (va !== vb) {
      if (va === null) return 1
      if (vb === null) return -1
      return vb - va
    }
    return b.people.length - a.people.length || a.name.localeCompare(b.name, 'pl')
  }
}

export default function BirthMap({ map, metric, basePath }: { map: BirthMapData; metric: BirthMapMetric; basePath: string }) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [hoverKey, setHoverKey] = useState<string | null>(null)
  const [visible, setVisible] = useState(PAGE)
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

  const groups = new Map<string, BirthMapGroup>()
  for (const group of [...map.voivodeships, ...map.former, ...map.abroad, ...(map.unknown ? [map.unknown] : [])]) groups.set(group.key, group)
  const values = new Map<string, number | null>()
  for (const group of groups.values()) values.set(group.key, group.people.length > 0 ? metric.value(group.people) : null)
  const valueOf = (group: BirthMapGroup) => values.get(group.key) ?? null
  const show = (value: number | null) => (value === null ? '–' : metric.format(value))

  const selected = selectedKey ? groups.get(selectedKey) ?? null : null
  const hovered = hoverKey ? groups.get(hoverKey) ?? null : null
  const voivodeships = [...map.voivodeships].sort(byValue(valueOf))
  const former = [...map.former].sort(byValue(valueOf))
  const abroad = [...map.abroad].sort(byValue(valueOf))

  const regionValues = map.voivodeships.map((group) => valueOf(group) ?? 0)
  // Liczby — naturalne przerwy, średnie i procenty — kwantyle (`mapClasses.ts`). Granice klas o tym samym podpisie
  // (np. 0,108 i 0,112 → „0,11”) scalone — legenda bez „0,11–0,11”.
  const bounds = birthMapClasses(regionValues, mapClassingOf(metric.integer)).filter((bound, index, all) => index === all.length - 1 || metric.format(bound) !== metric.format(all[index + 1]))
  const stepOf = (value: number | null) => birthMapRampStep(birthMapClassOf(value ?? 0, bounds), bounds.length)
  const maxValue = Math.max(0, ...regionValues)
  const inPoland = map.voivodeships.reduce((sum, group) => sum + group.people.length, 0)
  const countOf = (list: readonly BirthMapGroup[]) => list.reduce((sum, group) => sum + group.people.length, 0)
  const formerCount = countOf(map.former)
  const abroadCount = countOf(map.abroad)
  const hasZero = regionValues.some((value) => value <= 0)
  // Napisy w jednostkach mapy — tak, żeby na ekranie miały ~12–13 px niezależnie od szerokości.
  const unitsPerPx = POLAND_MAP_WIDTH / Math.max(mapWidth, 1)
  const labelSize = 12.5 * unitsPerPx

  function select(key: string, fromMap = false) {
    setSelectedKey((current) => (current === key ? null : key))
    setVisible(PAGE)
    // Telefon (panel pod mapą): po wyborze na mapie — przewinięcie do panelu.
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
    if (event.pointerType === 'mouse') setHoverKey(key)
  }

  // Mysz — wybór od razu (liczby były w polu już przy najechaniu); dotyk — najpierw liczby w polu, drugie dotknięcie wybiera.
  function onShapeClick(key: string) {
    if (pointerRef.current !== 'mouse' && hoverKey !== key) {
      setHoverKey(key)
      return
    }
    select(key, true)
  }

  // Kafelek kraju (podsekcje „Poza dzisiejszą Polską”): wartość miary, w dymku miasta i liczba zawodników.
  const countryChip = (group: BirthMapGroup) => {
    const cities = citiesOf(group)
    return (
      <button
        key={group.key}
        type="button"
        onClick={() => select(group.key)}
        className="kv-side-item inline-flex items-center gap-1.5 rounded-md px-2 py-1"
        data-tooltip-info={`${formatNumber(group.people.length)} ${playersWord(group.people.length)}${cities ? ` · miasta urodzenia: ${cities}` : ''}`}
      >
        <CountryFlag fifaCode={group.fifa} countryName={group.name} glossy className="h-[12px] w-[18px] shrink-0" />
        <span className="whitespace-nowrap text-[13px] font-semibold">{group.name}</span>
        <span className="text-[13px] font-bold tabular-nums">{show(valueOf(group))}</span>
      </button>
    )
  }
  const subsection = (title: string, note: string, count: number, list: readonly BirthMapGroup[]) => (
    <div className="mt-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold text-[var(--kv-text-muted)]" data-tooltip-info={note}>{title}</span>
        <span className="text-[12px] tabular-nums text-[var(--kv-text-subtle)]">{formatNumber(count)} {playersWord(count)}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">{list.map(countryChip)}</div>
    </div>
  )

  const dimOthers = selected !== null
  const outlined = [...new Set([selectedKey, hoverKey].filter((key): key is string => key !== null))]
  // Pole pod mapą: województwo (albo kraj z kafelka) wskazane, inaczej wybrane.
  const shown = hovered ?? selected
  const readout = shown
    ? {
        flag: shown.kind === 'abroad' || shown.kind === 'former'
          ? <CountryFlag fifaCode={shown.fifa} countryName={shown.name} glossy className="h-[12px] w-[18px] shrink-0" />
          : undefined,
        name: shown.name,
        label: metric.label,
        value: show(valueOf(shown)),
        details: [
          shown.people.length > 0 ? metric.basis(shown.people) : null,
          `${formatNumber(shown.people.length)} ${playersWord(shown.people.length)} · ${formatNumber(shown.appearances)} występów`,
          shown.people.length > 0
            ? `${sortedPeople(shown.people, metric).slice(0, 3).map((person) => displayName(person.player)).join(', ')}${shown.people.length > 3 ? '…' : ''}`
            : null,
        ].filter(Boolean).join(' · '),
      }
    : null

  return (
    <div className="@container">
      <div className="grid gap-3 @3xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {/* Mapa */}
        <section className={`${PANEL} p-3 @3xl:sticky @3xl:top-28 @3xl:self-start`} aria-label="Mapa województw urodzenia">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className={CAPS}>Miejsce urodzenia · {metric.label}</h3>
            <span className="text-[12px] text-[var(--kv-text-subtle)]">dzisiejsze województwa</span>
          </div>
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
              // Kontur kraju (jasny motyw — `--kv-map-outline`): cień obrysowuje tylko zewnętrzną krawędź (granice
              // województw są nieprzezroczyste, w kolorze tła).
              style={{ filter: 'var(--kv-map-outline, none)' }}
              role="img"
              aria-label={`Mapa województw urodzenia: ${metric.label}. ${formatNumber(inPoland)} z ${formatNumber(map.total)} zawodników z listy urodziło się w dzisiejszych województwach; te same liczby w zestawieniu obok mapy.`}
            >
              {VOIVODESHIP_SHAPES.map((shape) => {
                const group = groups.get(shape.name)
                const isDim = dimOthers && selectedKey !== shape.name
                return (
                  <path
                    key={shape.name}
                    d={shape.d}
                    fill={`var(--kv-map-${stepOf(group ? valueOf(group) : null)})`}
                    stroke="var(--kv-row-bg)"
                    strokeWidth={1.6 * unitsPerPx}
                    strokeLinejoin="round"
                    opacity={isDim ? 0.38 : 1}
                    className="cursor-pointer transition-opacity duration-150"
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
              {/* Wartość w województwie (napis w kolorze dobranym do wypełnienia). */}
              {VOIVODESHIP_SHAPES.map((shape) => {
                const group = groups.get(shape.name)
                const value = group ? valueOf(group) : null
                const isDim = dimOthers && selectedKey !== shape.name
                return (
                  <text
                    key={`t-${shape.name}`}
                    x={shape.cx}
                    y={shape.cy}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={`var(--kv-map-ink-${stepOf(value)})`}
                    fontSize={labelSize}
                    opacity={isDim ? 0.45 : 1}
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
              mouse: 'Najedź na województwo — tu pojawią się jego liczby; kliknięcie — lista zawodników',
              touch: 'Dotknij województwa — tu pojawią się jego liczby; drugie dotknięcie — lista zawodników',
            }}
          />

          {/* Legenda: kolor = wartość miary w województwie. */}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--kv-text-muted)]">
            <span className="text-[var(--kv-text-subtle)]">{metric.label}:</span>
            {hasZero ? (
              <span className="inline-flex items-center gap-1">
                <span className="h-3 w-3 rounded-sm border border-[var(--kv-bar-border)]" style={{ background: 'var(--kv-map-0)' }} />
                {metric.integer ? '0' : '0 / brak'}
              </span>
            ) : null}
            {bounds.map((_, index) => (
              <span key={index} className="inline-flex items-center gap-1 tabular-nums">
                <span className="h-3 w-3 rounded-sm" style={{ background: `var(--kv-map-${birthMapRampStep(index + 1, bounds.length)})` }} />
                {birthMapClassLabel(index + 1, bounds, metric.format, metric.integer)}
              </span>
            ))}
          </div>
        </section>

        {/* Panel: zestawienie albo wybrane miejsce. */}
        <section ref={panelRef} className={`${PANEL} scroll-mt-28 p-3`} aria-live="polite">
          {selected ? (
            <PlaceDetails
              group={selected}
              metric={metric}
              value={valueOf(selected)}
              visible={visible}
              onMore={() => setVisible((count) => count + PAGE)}
              onBack={() => setSelectedKey(null)}
              basePath={basePath}
            />
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className={CAPS}>Województwa · {metric.label}</h3>
                <span className="text-[12px] tabular-nums text-[var(--kv-text-subtle)]">
                  {formatNumber(inPoland)} z {formatNumber(map.total)} {map.total === 1 ? 'zawodnika' : 'zawodników'}
                </span>
              </div>
              <ul className="mt-1.5">
                {voivodeships.map((group) => {
                  const value = valueOf(group)
                  const empty = value === null || value <= 0
                  return (
                    <li key={group.key}>
                      <button
                        type="button"
                        onClick={() => select(group.key)}
                        onMouseEnter={() => setHoverKey(group.key)}
                        onMouseLeave={() => setHoverKey(null)}
                        onFocus={() => setHoverKey(group.key)}
                        onBlur={() => setHoverKey(null)}
                        className={`grid w-full grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3.5rem] items-center gap-2 rounded-md px-2 py-[3px] text-left transition-colors hover:bg-[var(--kv-row-bg-hover)] focus-visible:bg-[var(--kv-row-bg-hover)] ${hoverKey === group.key ? 'bg-[var(--kv-row-bg-hover)]' : ''}`}
                      >
                        <span className={`truncate text-[14px] font-semibold ${empty ? 'text-[var(--kv-text-subtle)]' : 'text-[var(--kv-text)]'}`}>{group.name}</span>
                        <span className="h-2 overflow-hidden rounded-full bg-[var(--kv-chart-grid)]">
                          <span
                            className="block h-full rounded-full"
                            style={{ width: `${maxValue > 0 && value !== null ? (Math.max(value, 0) / maxValue) * 100 : 0}%`, background: `var(--kv-map-${stepOf(value)})` }}
                          />
                        </span>
                        <span className={`text-right text-[14px] font-bold tabular-nums ${empty ? 'text-[var(--kv-text-subtle)]' : 'text-[var(--kv-text)]'}`}>{show(value)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>

              {former.length > 0 || abroad.length > 0 || map.unknown ? (
                <div className="mt-3 border-t border-[var(--kv-chart-grid)] pt-3">
                  {former.length > 0 || abroad.length > 0 ? (
                    <>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className={CAPS}>Poza dzisiejszą Polską</h3>
                        <span className="text-[12px] tabular-nums text-[var(--kv-text-subtle)]">{formatNumber(formerCount + abroadCount)} {playersWord(formerCount + abroadCount)}</span>
                      </div>
                      {former.length > 0
                        ? subsection(
                            'Urodzeni w ówczesnej Polsce',
                            'Miasto należało do Polski w dniu urodzenia, dziś leży w innym kraju (np. Lwów, Wilno) — kafelki według dzisiejszego kraju',
                            formerCount,
                            former,
                          )
                        : null}
                      {abroad.length > 0
                        ? subsection('Urodzeni za granicą', 'W dniu urodzenia poza Polską — kafelki według dzisiejszego kraju', abroadCount, abroad)
                        : null}
                    </>
                  ) : null}
                  {map.unknown ? (
                    <button
                      type="button"
                      onClick={() => select('unknown')}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] text-[var(--kv-text-muted)] hover:bg-[var(--kv-row-bg-hover)]"
                      data-tooltip-info={`Brak miasta urodzenia albo województwa w danych — ${formatNumber(map.unknown.people.length)} ${playersWord(map.unknown.people.length)}`}
                    >
                      Brak danych o miejscu urodzenia
                      <span className="font-bold tabular-nums text-[var(--kv-text)]">{show(valueOf(map.unknown))}</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  )
}

// Zawodnicy grupy wg miary (brak wartości — na końcu), potem wg występów.
function sortedPeople(people: readonly BirthMapPerson[], metric: BirthMapMetric): BirthMapPerson[] {
  const personValue = metric.personValue
  if (!personValue) return [...people]
  return [...people].sort((a, b) => {
    const va = personValue(a)
    const vb = personValue(b)
    if (va !== vb) {
      if (va === null) return 1
      if (vb === null) return -1
      return vb - va
    }
    return b.appearances - a.appearances
  })
}

function PlaceDetails({
  group,
  metric,
  value,
  visible,
  onMore,
  onBack,
  basePath,
}: {
  group: BirthMapGroup
  metric: BirthMapMetric
  value: number | null
  visible: number
  onMore: () => void
  onBack: () => void
  basePath: string
}) {
  const subtitle = group.kind === 'voivodeship'
    ? 'województwo'
    : group.kind === 'former'
      ? `urodzeni w ówczesnej Polsce · dziś ${group.name}`
      : group.kind === 'abroad'
        ? 'urodzeni za granicą'
        : 'brak miasta urodzenia albo województwa w danych'
  const people = sortedPeople(group.people, metric)
  const shown = people.slice(0, visible)
  const basis = group.people.length > 0 ? metric.basis(group.people) : null
  // Lista: przy „Zawodnikach”, „Meczach” i miarach bez wartości zawodnika (na zawodnika, strzelcy) — mecze i gole,
  // przy innej mierze — mecze i ta miara. Trzecia liczba u góry — miara (poza „Zawodnikami” i „Meczami”).
  const personValue = metric.personValue && metric.key !== 'appearances' ? metric.personValue : null
  const metricTile = metric.key !== 'players' && metric.key !== 'appearances'
  const tiles: Array<[string, string, string | null]> = [
    ['Zawodnicy', formatNumber(group.people.length), null],
    ['Występy', formatNumber(group.appearances), null],
    metricTile ? [metric.label, value === null ? '–' : metric.format(value), basis] : ['Gole', formatNumber(group.goals), null],
  ]
  return (
    <>
      <button type="button" onClick={onBack} className="kv-side-item rounded-md px-2 py-0.5">
        <span className="block whitespace-nowrap text-[13px] font-semibold">← Wszystkie</span>
      </button>
      <div className="mt-2 flex items-center gap-2">
        {group.kind === 'abroad' || group.kind === 'former' ? <CountryFlag fifaCode={group.fifa} countryName={group.name} glossy className="h-[16px] w-[24px] shrink-0" /> : null}
        <h3 className="font-barlow text-[24px] font-bold leading-tight text-[var(--kv-text)]">{group.name}</h3>
      </div>
      <div className="text-[12px] text-[var(--kv-text-subtle)]">{subtitle}</div>
      <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-[var(--kv-chart-grid)] py-2 text-center">
        {tiles.map(([label, shownValue, note]) => (
          <div key={label} className="flex flex-col-reverse" data-tooltip-info={note ?? undefined}>
            <dt className="truncate px-1 text-[12px] text-[var(--kv-text-muted)]">{label}</dt>
            <dd className="text-[20px] font-bold text-[var(--kv-text)]">{shownValue}</dd>
          </div>
        ))}
      </dl>
      {basis && metricTile ? <div className="mt-1 text-right text-[12px] text-[var(--kv-text-subtle)]">{metric.label}: {basis}</div> : null}
      {group.people.length === 0 ? (
        <p className="mt-4 text-[14px] text-[var(--kv-text-muted)]">Brak zawodników z listy.</p>
      ) : (
        <>
          <div className={`mt-3 grid grid-cols-[minmax(0,1fr)_3rem_4rem] gap-2 px-2 ${CAPS}`}>
            <span>Zawodnik</span>
            <span className="text-right">Mecze</span>
            <span className="truncate text-right">{personValue ? metric.personLabel ?? metric.label : 'Gole'}</span>
          </div>
          <ul className="mt-1">
            {shown.map((person) => {
              const own = personValue ? personValue(person) : null
              return (
                <li key={person.player.id} className="grid grid-cols-[minmax(0,1fr)_3rem_4rem] items-center gap-2 border-t border-[var(--kv-chart-grid)] px-2 py-1.5">
                  <span className="min-w-0">
                    <SmartPrefetchLink
                      href={`${basePath}/${person.player.id}`}
                      className="kv-name block truncate text-[15px] font-bold hover:text-[var(--kv-green-bright)]"
                    >
                      {displayName(person.player)}
                    </SmartPrefetchLink>
                    {person.city ? <span className="block truncate text-[12px] text-[var(--kv-text-subtle)]">{person.city.name}</span> : null}
                  </span>
                  <span className="text-right text-[15px] font-bold tabular-nums text-[var(--kv-text)]">{person.appearances}</span>
                  <span className="text-right text-[15px] tabular-nums text-[var(--kv-text-muted)]">
                    {personValue ? (own === null ? '–' : (metric.personFormat ?? metric.format)(own)) : person.goals}
                  </span>
                </li>
              )
            })}
          </ul>
          {people.length > shown.length ? (
            <button type="button" onClick={onMore} className="kv-tab mt-2 w-full rounded-lg py-1.5 text-[14px] font-semibold">
              Pokaż więcej ({Math.min(PAGE, people.length - shown.length)} z {people.length - shown.length})
            </button>
          ) : null}
        </>
      )}
    </>
  )
}
