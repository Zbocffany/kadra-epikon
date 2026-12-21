'use client'

// Trenerzy → Kadencje → „Pierwszy mecz” → Wykres (2026-12-21, uwaga testerów, propozycja przyjęta przez użytkownika):
// jak kończyły się pierwsze mecze trenerów Polski — o stawkę i towarzyskie. Słupek = grupa, długość = liczba trenerów
// (wspólna skala — od razu widać, ilu debiutowało o stawkę), odcinki — zwycięstwa / remisy / porażki (kolory bilansu,
// przerwa 2 px), liczby w odcinkach. Pod wykresem stałe pole z liczbami wskazanego odcinka (jak pod mapami:
// mysz — najechanie, dotyk — pierwsze dotknięcie) i lista trenerów: na start obie grupy, kliknięcie słupka albo odcinka
// (dotyk — drugie dotknięcie) zawęża listę, „← Wszyscy” wraca; wiersz → strona trenera. Na liście cały bilans
// w kadrze (wszystkie mecze, bez filtrów) — pierwszy mecz mało mówi o kadencji.

import { Fragment, useRef, useState, type ReactNode } from 'react'

import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import KvMapReadout from '@/components/kadra-v2/KvMapReadout'
import { formatDate } from '@/lib/matches/display'
import { formatNumber, pluralPl } from '@/lib/public/format'

export type DebutGroupKey = 'stake' | 'friendly'
export type DebutOutcome = 'W' | 'D' | 'L'

export type CoachDebutItem = {
  id: string
  name: string
  // Numer trenera (bez filtrów); null — brak.
  number: number | null
  // Pierwszy mecz w zastępstwie.
  substitute: boolean
  group: DebutGroupKey
  outcome: DebutOutcome
  date: string
  rival: string
  // Wynik z perspektywy Polski („1:3”) i ramka wyniku z karty.
  scoreText: string
  score: ReactNode
  competition: string
  competitionTitle: string
  record: { matches: number; wins: number; draws: number; losses: number; ppm: string }
  href: string
}

type Pick = { group: DebutGroupKey; outcome: DebutOutcome | null }

const GROUPS: ReadonlyArray<{ key: DebutGroupKey; label: string; title: string }> = [
  { key: 'stake', label: 'O stawkę', title: 'Pierwszy mecz o stawkę — eliminacje, turniej finałowy, Liga Narodów, baraże' },
  { key: 'friendly', label: 'Towarzyskie', title: 'Pierwszy mecz towarzyski' },
]
const SEGMENTS: ReadonlyArray<{ key: DebutOutcome; label: string; name: string; plural: string; color: string }> = [
  { key: 'W', label: 'Z', name: 'Zwycięstwo', plural: 'zwycięstwa', color: 'var(--kv-chart-win)' },
  { key: 'D', label: 'R', name: 'Remis', plural: 'remisy', color: 'var(--kv-chart-draw)' },
  { key: 'L', label: 'P', name: 'Porażka', plural: 'porażki', color: 'var(--kv-chart-loss)' },
]
const COACH_WORDS = ['trener', 'trenerów', 'trenerów'] as const
const FRAME_CLASS = 'kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-3 pt-2 sm:px-3'
const CAPS = 'text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]'
const HINT = {
  mouse: 'Najedź na słupek — liczby i nazwiska; kliknij — tylko ci trenerzy na liście niżej.',
  touch: 'Dotknij słupka — liczby i nazwiska; dotknij drugi raz — tylko ci trenerzy na liście niżej.',
}

// Pole z liczbami przy fokusie tylko z klawiatury — dotknięcie też daje fokus, a pierwsze dotknięcie ma tylko pokazać
// liczby (gdyby fokus je ustawił, to samo dotknięcie od razu by wybierało).
const keyboardFocus = (element: Element) => element.matches(':focus-visible')
const samePick = (a: Pick | null, b: Pick | null) => a !== null && b !== null && a.group === b.group && a.outcome === b.outcome
const inPick = (item: CoachDebutItem, pick: Pick) => item.group === pick.group && (pick.outcome === null || item.outcome === pick.outcome)
const coachesPhrase = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...COACH_WORDS)}`
const groupLabel = (key: DebutGroupKey) => GROUPS.find((group) => group.key === key)?.label ?? ''

function pickLabel(pick: Pick): string {
  const segment = SEGMENTS.find((item) => item.key === pick.outcome)
  return segment ? `${groupLabel(pick.group)} — ${segment.plural}` : groupLabel(pick.group)
}

function tally(items: readonly CoachDebutItem[]) {
  return {
    W: items.filter((item) => item.outcome === 'W').length,
    D: items.filter((item) => item.outcome === 'D').length,
    L: items.filter((item) => item.outcome === 'L').length,
  }
}

export default function CoachDebutsChart({ items }: { items: readonly CoachDebutItem[] }) {
  const [selected, setSelected] = useState<Pick | null>(null)
  const [pointed, setPointed] = useState<Pick | null>(null)
  const pointerRef = useRef<string>('mouse')
  const listRef = useRef<HTMLDivElement>(null)

  const byGroup = GROUPS.map((group) => ({ ...group, items: items.filter((item) => item.group === group.key) }))
  const max = Math.max(1, ...byGroup.map((group) => group.items.length))

  function select(pick: Pick) {
    setSelected((current) => (samePick(current, pick) ? null : pick))
    // Wąsko lista jest pod wykresem — po wyborze przewinięcie do niej, gdy jej początku nie widać.
    requestAnimationFrame(() => {
      const list = listRef.current
      if (list && list.getBoundingClientRect().top > window.innerHeight - 80) list.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  // Mysz — wybór od razu (liczby były w polu już przy najechaniu); dotyk — najpierw liczby w polu, drugie dotknięcie wybiera.
  function onPick(pick: Pick) {
    if (pointerRef.current !== 'mouse' && !samePick(pointed, pick)) {
      setPointed(pick)
      return
    }
    select(pick)
  }

  const shown = pointed ?? selected
  const readout = shown
    ? (() => {
        const list = items.filter((item) => inPick(item, shown)).sort((a, b) => b.date.localeCompare(a.date))
        const counts = tally(list)
        const names = list.map((item) => `${item.name.split(' ').slice(-1)[0]} (${item.rival} ${item.scoreText}, ${item.date.slice(0, 4)})`)
        return {
          name: pickLabel(shown),
          label: 'Trenerzy',
          value: formatNumber(list.length),
          details: [
            shown.outcome === null ? `bilans ${counts.W}-${counts.D}-${counts.L}` : null,
            names.length > 0 ? `${names.slice(0, 4).join(', ')}${names.length > 4 ? '…' : ''}` : 'nikt',
          ].filter(Boolean).join(' · '),
        }
      })()
    : null

  const listGroups = byGroup
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !selected || inPick(item, selected)).sort((a, b) => b.date.localeCompare(a.date)),
    }))
    .filter((group) => group.items.length > 0)
  // Wybór — reszta przygaszona (wybrany słupek: cały, wybrany odcinek: tylko on; nazwa grupy — gdy wybór w innej grupie).
  const isDim = (pick: Pick) => selected !== null && !samePick(selected, pick) && !(selected.outcome === null && selected.group === pick.group)
  const isDimGroup = (key: DebutGroupKey) => selected !== null && selected.group !== key

  return (
    <div className="flex flex-col gap-3">
      <div className={FRAME_CLASS}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 pb-2">
          <span className={CAPS}>Wynik pierwszego meczu · liczba trenerów</span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-[var(--kv-text-muted)]">
            {SEGMENTS.map((segment) => (
              <span key={segment.key} className="inline-flex items-center gap-1.5">
                <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: segment.color }} />
                {segment.name}
              </span>
            ))}
          </span>
        </div>
        <div
          className="flex flex-col gap-1"
          onPointerDown={(event) => { pointerRef.current = event.pointerType }}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse') setPointed(null)
          }}
        >
          {byGroup.map((group) => {
            const counts = tally(group.items)
            const groupPick: Pick = { group: group.key, outcome: null }
            return (
              <div key={group.key} className="rounded-lg px-1.5 py-2">
                <button
                  type="button"
                  className="flex w-full flex-wrap items-baseline justify-between gap-x-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
                  onPointerMove={(event) => { if (event.pointerType === 'mouse') setPointed(groupPick) }}
                  onFocus={(event) => { if (keyboardFocus(event.currentTarget)) setPointed(groupPick) }}
                  onBlur={() => setPointed(null)}
                  onClick={() => onPick(groupPick)}
                  aria-pressed={samePick(selected, groupPick)}
                  aria-label={`${group.label}: ${coachesPhrase(group.items.length)}, zwycięstwa ${counts.W}, remisy ${counts.D}, porażki ${counts.L}. Pokaż tych trenerów na liście`}
                >
                  <span className={`text-[15px] font-bold ${isDimGroup(group.key) ? 'text-[var(--kv-text-subtle)]' : 'text-[var(--kv-text)]'}`} data-tooltip={group.title}>{group.label}</span>
                  <span className="text-[13px] tabular-nums text-[var(--kv-text-muted)]">
                    {coachesPhrase(group.items.length)} · bilans{' '}
                    <span className="font-semibold text-[var(--kv-text)]">{counts.W}-{counts.D}-{counts.L}</span>
                  </span>
                </button>
                {/* Wspólna skala: długość słupka = liczba trenerów w grupie. */}
                <div className="mt-1.5 flex h-8 gap-[2px] overflow-hidden rounded-md" style={{ width: `${(group.items.length / max) * 100}%` }}>
                  {SEGMENTS.filter((segment) => counts[segment.key] > 0).map((segment) => {
                    const pick: Pick = { group: group.key, outcome: segment.key }
                    const value = counts[segment.key]
                    const active = samePick(pointed, pick) || samePick(selected, pick)
                    return (
                      <button
                        key={segment.key}
                        type="button"
                        className={`flex min-w-[3px] items-center justify-center text-[13px] font-bold tabular-nums text-white transition-opacity [text-shadow:0_1px_1px_rgba(0,0,0,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--kv-text)] ${active ? 'ring-2 ring-inset ring-[var(--kv-text)]' : ''}`}
                        style={{ flexGrow: value, flexBasis: 0, background: segment.color, opacity: isDim(pick) ? 0.38 : 1 }}
                        onPointerMove={(event) => { if (event.pointerType === 'mouse') setPointed(pick) }}
                        onFocus={(event) => { if (keyboardFocus(event.currentTarget)) setPointed(pick) }}
                        onBlur={() => setPointed(null)}
                        onClick={() => onPick(pick)}
                        aria-pressed={samePick(selected, pick)}
                        aria-label={`${group.label} — ${segment.plural}: ${coachesPhrase(value)}. Pokaż tych trenerów na liście`}
                      >
                        {value}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
        <div className="px-1.5">
          <KvMapReadout item={readout} hint={HINT} />
        </div>
      </div>

      <div ref={listRef} className={`${FRAME_CLASS} scroll-mt-28`}>
        <div className="flex min-h-[28px] items-center justify-between gap-3 px-1 pb-1">
          <span className={CAPS}>
            {selected ? `${pickLabel(selected)} · ${coachesPhrase(listGroups.reduce((sum, group) => sum + group.items.length, 0))}` : 'Trenerzy i ich pierwszy mecz'}
          </span>
          {selected ? (
            <button type="button" className="text-[13px] font-semibold text-[var(--kv-green-bright)] hover:underline" onClick={() => setSelected(null)}>
              ← Wszyscy
            </button>
          ) : null}
        </div>
        {/* Nagłówek kolumn (komputer). */}
        <div className={`${LIST_GRID} border-b border-[var(--kv-row-border)] pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] max-md:hidden`}>
          <span className="text-center">Nr</span>
          <span>Trener</span>
          <span>Pierwszy mecz</span>
          <span>Rozgrywki</span>
          <span className="col-span-3 text-center" data-tooltip-info="Wszystkie mecze trenera na ławce Polski (także w zastępstwie), bez filtrów">W kadrze: mecze · bilans · pkt/mecz</span>
        </div>
        {listGroups.length === 0 ? (
          <div className="px-1.5 py-4 text-[14px] text-[var(--kv-text-muted)]">Brak trenerów pasujących do wyszukiwania.</div>
        ) : (
          listGroups.map((group) => (
            <Fragment key={group.key}>
              <div className={`${CAPS} px-1.5 pb-1 pt-3`}>{group.label} ({formatNumber(group.items.length)})</div>
              {group.items.map((item) => <DebutRow key={item.id} item={item} />)}
            </Fragment>
          ))
        )}
      </div>
    </div>
  )
}

const LIST_GRID = 'grid grid-cols-[2.25rem_minmax(9rem,1fr)_minmax(14rem,1.3fr)_minmax(7rem,9.5rem)_3.5rem_5.5rem_3.5rem] items-center gap-x-3 px-1.5'

function DebutRow({ item }: { item: CoachDebutItem }) {
  const { record } = item
  const number = item.number !== null ? (
    <span className="tabular-nums">
      {item.number}
      {item.substitute ? <span className="ml-0.5 text-[12px] font-black text-sky-400" data-tooltip="Pierwszy mecz w zastępstwie">Z</span> : null}
    </span>
  ) : '–'
  return (
    <SmartPrefetchLink
      href={item.href}
      className="block rounded-md py-1.5 transition-colors hover:bg-[var(--kv-row-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)]"
    >
      {/* Komputer: jeden wiersz w kolumnach. */}
      <span className={`${LIST_GRID} max-md:hidden`}>
        <span className="text-center text-[14px] font-bold text-[var(--kv-text)]">{number}</span>
        <span className="truncate text-[15px] font-semibold text-[var(--kv-text)]">{item.name}</span>
        <span className="flex min-w-0 items-center gap-2">
          <span className="kv-chip inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(item.date)}</span>
          {item.score}
        </span>
        <span className="truncate text-[13px] font-semibold text-[var(--kv-text-muted)]" data-tooltip={item.competitionTitle}>{item.competition}</span>
        <span className="text-center text-[15px] font-semibold tabular-nums">{record.matches}</span>
        <span className="text-center text-[14px] font-semibold tabular-nums">
          <span className="text-[var(--kv-win)]">{record.wins}</span>-{record.draws}-<span className="text-[var(--kv-loss)]">{record.losses}</span>
        </span>
        <span className="text-center text-[15px] font-semibold tabular-nums">{record.ppm}</span>
      </span>
      {/* Telefon: nazwisko i wynik, pod spodem mecz i bilans w kadrze. */}
      <span className="flex items-center gap-2 px-1.5 md:hidden">
        <span className="w-7 shrink-0 text-center text-[13px] font-bold text-[var(--kv-text)]">{number}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-[var(--kv-text)]">{item.name}</span>
          <span className="block truncate text-[12.5px] text-[var(--kv-text-muted)]">
            {formatDate(item.date)} · {item.rival} · {item.competition}
          </span>
          <span className="block text-[12.5px] tabular-nums text-[var(--kv-text-muted)]">
            W kadrze: {record.matches} {pluralPl(record.matches, 'mecz', 'mecze', 'meczów')} ·{' '}
            <span className="text-[var(--kv-win)]">{record.wins}</span>-{record.draws}-<span className="text-[var(--kv-loss)]">{record.losses}</span> · {record.ppm} pkt/mecz
          </span>
        </span>
        <span className="shrink-0">{item.score}</span>
      </span>
    </SmartPrefetchLink>
  )
}
