'use client'

// Mapa „Skąd pochodzą” (Piłkarze → Ogólne, forma „Mapa”) — ładowana dopiero po wybraniu formy.
//
// Ta sama lista co tabela Ogólne (filtry, wyszukiwarka, status, próg). Układ (szeroki pojemnik — obok siebie,
// wąski — jeden pod drugim):
// - mapa dzisiejszych województw: kolor = liczba zawodników (skala jednego odcienia, legenda pod mapą),
//   liczba w każdym województwie; najechanie — dymek; kliknięcie — wybór;
// - panel: zestawienie województw (pasek + liczba; to samo co mapa, także dla czytników ekranu i klawiatury),
//   pod nim „Poza dzisiejszą Polską” w dwóch podsekcjach: urodzeni w ówczesnej Polsce (miasto dziś za granicą, np. Lwów
//   przed wojną) i urodzeni za granicą — kafelki wg dzisiejszego kraju; na końcu brak danych.
//   Po wyborze (mapa, wiersz albo kraj) panel pokazuje zawodników stamtąd: liczby, lista z miastem urodzenia.
//   Telefon: panel pod mapą — wybór na mapie przewija do panelu.

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import CountryFlag from '@/components/CountryFlag'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import { POLAND_MAP_HEIGHT, POLAND_MAP_WIDTH, VOIVODESHIP_SHAPES } from '@/lib/public/maps/polandVoivodeships'
import { displayName } from '@/lib/public/people'
import {
  birthMapClasses,
  birthMapClassLabel,
  birthMapClassOf,
  birthMapRampStep,
  type BirthMap as BirthMapData,
  type BirthMapGroup,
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

function playersWord(count: number): string {
  if (count === 1) return 'zawodnik'
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'zawodnicy' : 'zawodników'
}

export default function BirthMap({ map, basePath }: { map: BirthMapData; basePath: string }) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [hoverKey, setHoverKey] = useState<string | null>(null)
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const [visible, setVisible] = useState(PAGE)
  const [mapWidth, setMapWidth] = useState(POLAND_MAP_WIDTH)
  const mapBoxRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const box = mapBoxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setMapWidth(box.clientWidth || POLAND_MAP_WIDTH))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const groups = new Map<string, BirthMapGroup>()
  for (const group of [...map.voivodeships, ...map.former, ...map.abroad, ...(map.unknown ? [map.unknown] : [])]) groups.set(group.key, group)
  const selected = selectedKey ? groups.get(selectedKey) ?? null : null
  const hovered = hoverKey ? groups.get(hoverKey) ?? null : null

  const bounds = birthMapClasses(map.voivodeships.map((group) => group.people.length))
  const stepOf = (count: number) => birthMapRampStep(birthMapClassOf(count, bounds), bounds.length)
  const maxCount = Math.max(1, ...map.voivodeships.map((group) => group.people.length))
  const inPoland = map.voivodeships.reduce((sum, group) => sum + group.people.length, 0)
  const countOf = (list: readonly BirthMapGroup[]) => list.reduce((sum, group) => sum + group.people.length, 0)
  const formerCount = countOf(map.former)
  const abroadCount = countOf(map.abroad)

  // Kafelek kraju (podsekcje „Poza dzisiejszą Polską”).
  const countryChip = (group: BirthMapGroup) => {
    const cities = citiesOf(group)
    return (
      <button
        key={group.key}
        type="button"
        onClick={() => select(group.key)}
        className="kv-side-item inline-flex items-center gap-1.5 rounded-md px-2 py-1"
        data-tooltip-info={cities ? `Miasta urodzenia: ${cities}` : undefined}
      >
        <CountryFlag fifaCode={group.fifa} countryName={group.name} glossy className="h-[12px] w-[18px] shrink-0" />
        <span className="whitespace-nowrap text-[13px] font-semibold">{group.name}</span>
        <span className="text-[13px] font-bold tabular-nums">{group.people.length}</span>
      </button>
    )
  }
  const subsection = (title: string, note: string, count: number, list: readonly BirthMapGroup[]) => (
    <div className="mt-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold text-[var(--kv-text-muted)]" data-tooltip-info={note}>{title}</span>
        <span className="text-[12px] tabular-nums text-[var(--kv-text-subtle)]">{formatNumber(count)}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">{list.map(countryChip)}</div>
    </div>
  )
  const hasZero = map.voivodeships.some((group) => group.people.length === 0)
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
    if (event.pointerType !== 'mouse') return
    const box = mapBoxRef.current?.getBoundingClientRect()
    setHoverKey(key)
    if (box) setTip({ x: event.clientX - box.left, y: event.clientY - box.top })
  }

  const dimOthers = selected !== null
  const outlined = [...new Set([selectedKey, hoverKey].filter((key): key is string => key !== null))]

  return (
    <div className="@container">
      <div className="grid gap-3 @3xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {/* Mapa */}
        <section className={`${PANEL} p-3 @3xl:sticky @3xl:top-28 @3xl:self-start`} aria-label="Mapa województw urodzenia">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className={CAPS}>Miejsce urodzenia</h3>
            <span className="text-[12px] text-[var(--kv-text-subtle)]">dzisiejsze województwa</span>
          </div>
          <div ref={mapBoxRef} className="relative mt-2" onPointerLeave={() => { setHoverKey(null); setTip(null) }}>
            <svg
              viewBox={`0 0 ${POLAND_MAP_WIDTH} ${POLAND_MAP_HEIGHT}`}
              className="block h-auto w-full touch-manipulation select-none"
              role="img"
              aria-label={`Mapa: ${formatNumber(inPoland)} z ${formatNumber(map.total)} zawodników z listy urodziło się w dzisiejszych województwach; te same liczby w zestawieniu obok mapy.`}
            >
              {VOIVODESHIP_SHAPES.map((shape) => {
                const count = groups.get(shape.name)?.people.length ?? 0
                const isDim = dimOthers && selectedKey !== shape.name
                return (
                  <path
                    key={shape.name}
                    d={shape.d}
                    fill={`var(--kv-map-${stepOf(count)})`}
                    stroke="var(--kv-row-bg)"
                    strokeWidth={1.6 * unitsPerPx}
                    strokeLinejoin="round"
                    opacity={isDim ? 0.38 : 1}
                    className="cursor-pointer transition-opacity duration-150"
                    onPointerMove={(event) => onShapeMove(event, shape.name)}
                    onClick={() => select(shape.name, true)}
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
              {/* Liczba zawodników w województwie (napis w kolorze dobranym do wypełnienia). */}
              {VOIVODESHIP_SHAPES.map((shape) => {
                const count = groups.get(shape.name)?.people.length ?? 0
                const isDim = dimOthers && selectedKey !== shape.name
                return (
                  <text
                    key={`t-${shape.name}`}
                    x={shape.cx}
                    y={shape.cy}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={`var(--kv-map-ink-${stepOf(count)})`}
                    fontSize={labelSize}
                    opacity={isDim ? 0.45 : 1}
                    className="pointer-events-none font-bold tabular-nums"
                  >
                    {count}
                  </text>
                )
              })}
            </svg>

            {/* Dymek (mysz): liczby, potem trzy nazwiska z największą liczbą występów. */}
            {hovered && tip ? (
              <div
                className="kv-panel pointer-events-none absolute z-10 w-56 rounded-lg px-3 py-2 text-[13px] shadow-lg"
                style={{ left: Math.min(tip.x + 14, Math.max(mapWidth - 224, 0)), top: Math.max(tip.y - 10, 0) }}
              >
                <div className="text-[15px] font-bold text-[var(--kv-text)]">{hovered.name}</div>
                <div className="font-semibold text-[var(--kv-text)]">
                  {formatNumber(hovered.people.length)} {playersWord(hovered.people.length)}
                </div>
                <div className="text-[var(--kv-text-muted)]">
                  {formatNumber(hovered.appearances)} występów · {formatNumber(hovered.goals)} goli
                </div>
                {hovered.people.length > 0 ? (
                  <div className="mt-1 text-[12px] leading-snug text-[var(--kv-text-muted)]">
                    {hovered.people.slice(0, 3).map((person) => displayName(person.player)).join(', ')}
                    {hovered.people.length > 3 ? '…' : ''}
                  </div>
                ) : null}
                <div className="mt-1 text-[12px] text-[var(--kv-text-subtle)]">Kliknij, aby zobaczyć listę</div>
              </div>
            ) : null}
          </div>

          {/* Legenda: kolor = liczba zawodników urodzonych w województwie. */}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--kv-text-muted)]">
            <span className="text-[var(--kv-text-subtle)]">Zawodnicy:</span>
            {hasZero ? (
              <span className="inline-flex items-center gap-1">
                <span className="h-3 w-3 rounded-sm border border-[var(--kv-bar-border)]" style={{ background: 'var(--kv-map-0)' }} />0
              </span>
            ) : null}
            {bounds.map((_, index) => (
              <span key={index} className="inline-flex items-center gap-1 tabular-nums">
                <span className="h-3 w-3 rounded-sm" style={{ background: `var(--kv-map-${birthMapRampStep(index + 1, bounds.length)})` }} />
                {birthMapClassLabel(index + 1, bounds)}
              </span>
            ))}
          </div>
        </section>

        {/* Panel: zestawienie albo wybrane miejsce. */}
        <section ref={panelRef} className={`${PANEL} scroll-mt-28 p-3`} aria-live="polite">
          {selected ? (
            <PlaceDetails
              group={selected}
              visible={visible}
              onMore={() => setVisible((count) => count + PAGE)}
              onBack={() => setSelectedKey(null)}
              basePath={basePath}
            />
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className={CAPS}>Województwa</h3>
                <span className="text-[12px] tabular-nums text-[var(--kv-text-subtle)]">
                  {formatNumber(inPoland)} z {formatNumber(map.total)} {playersWord(map.total)}
                </span>
              </div>
              <ul className="mt-1.5">
                {map.voivodeships.map((group) => {
                  const count = group.people.length
                  return (
                    <li key={group.key}>
                      <button
                        type="button"
                        onClick={() => select(group.key)}
                        onMouseEnter={() => setHoverKey(group.key)}
                        onMouseLeave={() => setHoverKey(null)}
                        onFocus={() => setHoverKey(group.key)}
                        onBlur={() => setHoverKey(null)}
                        className={`grid w-full grid-cols-[minmax(0,9rem)_minmax(0,1fr)_2.5rem] items-center gap-2 rounded-md px-2 py-[3px] text-left transition-colors hover:bg-[var(--kv-row-bg-hover)] focus-visible:bg-[var(--kv-row-bg-hover)] ${hoverKey === group.key ? 'bg-[var(--kv-row-bg-hover)]' : ''}`}
                      >
                        <span className={`truncate text-[14px] font-semibold ${count === 0 ? 'text-[var(--kv-text-subtle)]' : 'text-[var(--kv-text)]'}`}>{group.name}</span>
                        <span className="h-2 overflow-hidden rounded-full bg-[var(--kv-chart-grid)]">
                          <span className="block h-full rounded-full" style={{ width: `${(count / maxCount) * 100}%`, background: `var(--kv-map-${stepOf(count)})` }} />
                        </span>
                        <span className={`text-right text-[14px] font-bold tabular-nums ${count === 0 ? 'text-[var(--kv-text-subtle)]' : 'text-[var(--kv-text)]'}`}>{count}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>

              {map.former.length > 0 || map.abroad.length > 0 || map.unknown ? (
                <div className="mt-3 border-t border-[var(--kv-chart-grid)] pt-3">
                  {map.former.length > 0 || map.abroad.length > 0 ? (
                    <>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className={CAPS}>Poza dzisiejszą Polską</h3>
                        <span className="text-[12px] tabular-nums text-[var(--kv-text-subtle)]">{formatNumber(formerCount + abroadCount)}</span>
                      </div>
                      {map.former.length > 0
                        ? subsection(
                            'Urodzeni w ówczesnej Polsce',
                            'Miasto należało do Polski w dniu urodzenia, dziś leży w innym kraju (np. Lwów, Wilno) — kafelki według dzisiejszego kraju',
                            formerCount,
                            map.former,
                          )
                        : null}
                      {map.abroad.length > 0
                        ? subsection('Urodzeni za granicą', 'W dniu urodzenia poza Polską — kafelki według dzisiejszego kraju', abroadCount, map.abroad)
                        : null}
                    </>
                  ) : null}
                  {map.unknown ? (
                    <button
                      type="button"
                      onClick={() => select('unknown')}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] text-[var(--kv-text-muted)] hover:bg-[var(--kv-row-bg-hover)]"
                      data-tooltip-info="Brak miasta urodzenia albo województwa w danych"
                    >
                      Brak danych o miejscu urodzenia
                      <span className="font-bold tabular-nums text-[var(--kv-text)]">{map.unknown.people.length}</span>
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

function PlaceDetails({
  group,
  visible,
  onMore,
  onBack,
  basePath,
}: {
  group: BirthMapGroup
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
  const shown = group.people.slice(0, visible)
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
        {([
          ['Zawodnicy', group.people.length],
          ['Występy', group.appearances],
          ['Gole', group.goals],
        ] as Array<[string, number]>).map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-[12px] text-[var(--kv-text-muted)]">{label}</dt>
            <dd className="text-[20px] font-bold text-[var(--kv-text)]">{formatNumber(value)}</dd>
          </div>
        ))}
      </dl>
      {group.people.length === 0 ? (
        <p className="mt-4 text-[14px] text-[var(--kv-text-muted)]">Brak zawodników z listy.</p>
      ) : (
        <>
          <div className={`mt-3 grid grid-cols-[minmax(0,1fr)_3rem_3rem] gap-2 px-2 ${CAPS}`}>
            <span>Zawodnik</span>
            <span className="text-right">Mecze</span>
            <span className="text-right">Gole</span>
          </div>
          <ul className="mt-1">
            {shown.map((person) => (
              <li key={person.player.id} className="grid grid-cols-[minmax(0,1fr)_3rem_3rem] items-center gap-2 border-t border-[var(--kv-chart-grid)] px-2 py-1.5">
                <span className="min-w-0">
                  <SmartPrefetchLink
                    href={`${basePath}/${person.player.id}`}
                    className="kv-name block truncate text-[15px] font-bold hover:text-[var(--kv-green-bright)]"
                  >
                    {displayName(person.player)}
                  </SmartPrefetchLink>
                  {person.city ? (
                    <span className="block truncate text-[12px] text-[var(--kv-text-subtle)]">
                      {person.city.name}
                    </span>
                  ) : null}
                </span>
                <span className="text-right text-[15px] font-bold tabular-nums text-[var(--kv-text)]">{person.appearances}</span>
                <span className="text-right text-[15px] tabular-nums text-[var(--kv-text-muted)]">{person.goals}</span>
              </li>
            ))}
          </ul>
          {group.people.length > shown.length ? (
            <button type="button" onClick={onMore} className="kv-tab mt-2 w-full rounded-lg py-1.5 text-[14px] font-semibold">
              Pokaż więcej ({Math.min(PAGE, group.people.length - shown.length)} z {group.people.length - shown.length})
            </button>
          ) : null}
        </>
      )}
    </>
  )
}
