'use client'

import { useMemo, useRef, useState } from 'react'
import Form from 'next/form'
import Link from 'next/link'
import CountryFlag from '@/components/CountryFlag'
import AdminTable, { type AdminTableColumn } from '@/components/admin/AdminTable'
import {
  ACTIVITY_DEFAULTS,
  ACTIVITY_LIMITS,
  ACTIVITY_LISTS,
  ACTIVITY_SIDES,
  activityDisplayName,
  activityReasons,
  activityRowKey,
  mergeKeptRows,
  yearsLabel,
  type ActivityCheck,
  type ActivityCheckRow,
  type ActivityList,
  type ActivitySideFilter,
} from '@/lib/admin/activityCheck'
import { pluralPl } from '@/lib/public/format'
import { setPersonActive } from '../actions'

type Change = { isActive: boolean, status: 'saving' | 'saved' | 'error', error?: string }
type ViewRow = ActivityCheckRow & { effectiveActive: boolean, change: Change | null }

const formatDate = (iso: string | null) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : null)

// Osoba wciąż „podejrzana” na swojej liście: aktywna na liście aktywnych, nieaktywna na liście nieaktywnych.
const stillListed = (row: ViewRow) => (row.list === 'active') === row.effectiveActive

const buttonClass = (selected: boolean) => (
  selected
    ? 'rounded-md border border-neutral-500 bg-neutral-800 px-3 py-1.5 text-sm font-semibold text-white'
    : 'rounded-md border border-neutral-800 px-3 py-1.5 text-sm text-neutral-400 hover:bg-neutral-900 hover:text-white'
)

export default function ActivityCheckClient({
  check,
  initialList,
  initialSide,
}: {
  check: ActivityCheck
  initialList: ActivityList
  initialSide: ActivitySideFilter
}) {
  const [list, setList] = useState<ActivityList>(initialList)
  const [side, setSide] = useState<ActivitySideFilter>(initialSide)
  const [changes, setChanges] = useState<ReadonlyMap<string, Change>>(new Map())
  // Wiersze zmienione w tej sesji — zostają na liście, choć po zapisie baza ich już nie zwraca.
  const [kept, setKept] = useState<ReadonlyMap<string, ActivityCheckRow>>(new Map())
  const saveSeq = useRef(new Map<string, number>())

  const rows: ViewRow[] = useMemo(() => mergeKeptRows(check.rows, kept.values()).map((row) => {
    const change = changes.get(row.id) ?? null
    return { ...row, effectiveActive: change ? change.isActive : row.isActive, change }
  }), [check.rows, kept, changes])

  const inList = rows.filter((row) => row.list === list)
  const visible = side === 'all' ? inList : inList.filter((row) => row.side === side)
  const serverKeys = new Set(check.rows.map(activityRowKey))
  const hiddenOnRefresh = [...kept.keys()].filter((key) => !serverKeys.has(key)).length

  function syncUrl(nextList: ActivityList, nextSide: ActivitySideFilter) {
    const url = new URL(window.location.href)
    if (nextList === 'active') url.searchParams.delete('list')
    else url.searchParams.set('list', nextList)
    if (nextSide === 'all') url.searchParams.delete('side')
    else url.searchParams.set('side', nextSide)
    window.history.replaceState(null, '', url)
  }

  async function toggle(row: ViewRow) {
    const next = !row.effectiveActive
    const seq = (saveSeq.current.get(row.id) ?? 0) + 1
    saveSeq.current.set(row.id, seq)
    setKept((prev) => new Map(prev).set(activityRowKey(row), row))
    setChanges((prev) => new Map(prev).set(row.id, { isActive: next, status: 'saving' }))

    let result: Awaited<ReturnType<typeof setPersonActive>>
    try {
      result = await setPersonActive(row.id, next)
    } catch {
      result = { ok: false, error: 'Brak połączenia — nie zapisano.' }
    }
    if (saveSeq.current.get(row.id) !== seq) return // w międzyczasie kolejne kliknięcie
    setChanges((prev) => new Map(prev).set(row.id, result.ok
      ? { isActive: next, status: 'saved' }
      : { isActive: !next, status: 'error', error: result.error }))
  }

  // Czyści zaznaczenia; zostawia tylko zapis w toku i zmiany, których odświeżone dane z bazy jeszcze nie pokazują.
  function hideChanged() {
    const serverActive = new Map(check.rows.map((row) => [row.id, row.isActive]))
    setKept(new Map())
    setChanges((prev) => new Map([...prev].filter(([id, change]) => (
      change.status === 'saving' || (serverActive.has(id) && serverActive.get(id) !== change.isActive)
    ))))
  }

  const listCount = (key: ActivityList) => rows.filter((row) => row.list === key && stillListed(row)).length
  const sideCount = (key: ActivitySideFilter) => inList.filter((row) => (key === 'all' || row.side === key) && stillListed(row)).length
  const sides = ACTIVITY_SIDES.filter((option) => option.key !== 'NONE' || side === 'NONE' || inList.some((row) => row.side === 'NONE'))
  const thresholdsChanged = check.activeOver !== ACTIVITY_DEFAULTS.activeOver || check.inactiveUpto !== ACTIVITY_DEFAULTS.inactiveUpto

  const columns: AdminTableColumn<ViewRow>[] = [
    { key: 'index', label: '', render: (_, index) => index + 1, className: 'w-8 pr-2 text-neutral-500' },
    {
      key: 'person',
      label: 'Osoba',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          {row.lastTeamFifa
            ? <CountryFlag fifaCode={row.lastTeamFifa} countryName={row.lastTeamName ?? ''} className="h-3.5 w-[21px] shrink-0" />
            : <span className="inline-block h-3.5 w-[21px] shrink-0" />}
          <Link
            href={`/admin/people/${row.id}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"
            title="Otwórz osobę w nowej karcie"
          >
            {activityDisplayName(row)}
            {row.deathDate && <span className="font-black text-neutral-500">&#x2020;</span>}
          </Link>
          <a
            href={`https://www.transfermarkt.pl/schnellsuche/ergebnis/schnellsuche?query=${encodeURIComponent(`${row.firstName ?? ''} ${row.lastName ?? row.nickname ?? ''}`.trim())}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-neutral-500 underline-offset-2 hover:text-white hover:underline"
            title="Szukaj tej osoby w Transfermarkt (nowa karta)"
          >
            Transfermarkt ↗
          </a>
        </div>
      ),
      className: 'pl-2',
    },
    {
      key: 'born',
      label: 'Urodzony',
      render: (row) => (
        <div className="text-sm text-neutral-300">
          {row.birthDate ? formatDate(row.birthDate) : <span className="text-neutral-500">brak daty</span>}
          {row.age !== null && !row.deathDate && <span className="ml-1.5 text-neutral-500">({yearsLabel(row.age)})</span>}
          {row.deathDate && <div className="text-xs text-neutral-500">zm. {formatDate(row.deathDate)}</div>}
        </div>
      ),
      className: 'whitespace-nowrap',
    },
    ...(list === 'active' ? [{
      key: 'reasons',
      label: 'Dlaczego na liście',
      render: (row: ViewRow) => (
        <div className="flex flex-wrap gap-1">
          {activityReasons(row, check.activeOver).map((reason) => (
            <span key={reason} className="rounded border border-amber-700/60 bg-amber-950/40 px-1.5 py-0.5 text-xs text-amber-200 light:border-amber-300 light:bg-amber-50 light:text-amber-800">
              {reason}
            </span>
          ))}
        </div>
      ),
    }] : []),
    {
      key: 'last',
      label: 'Ostatni mecz jako piłkarz',
      render: (row) => (row.lastMatchDate ? (
        <div className="text-sm text-neutral-300">
          {formatDate(row.lastMatchDate)} <span className="text-neutral-500">· {row.lastTeamName ?? '—'}</span>
          <div className="text-xs text-neutral-500">{row.matches} {pluralPl(row.matches, 'mecz', 'mecze', 'meczów')}</div>
        </div>
      ) : <span className="text-sm text-neutral-500">nie grał</span>),
    },
    {
      key: 'active',
      label: 'Aktywny',
      render: (row) => (
        <div className="flex items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={row.effectiveActive}
            aria-label={`${activityDisplayName(row)} — aktywny`}
            disabled={row.change?.status === 'saving'}
            onClick={() => toggle(row)}
            title={row.effectiveActive ? 'Aktywny (jeszcze gra) — kliknij, żeby oznaczyć jako nieaktywnego' : 'Nieaktywny — kliknij, żeby oznaczyć jako aktywnego'}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors disabled:opacity-60 ${row.effectiveActive
              ? 'border-emerald-500 bg-emerald-600'
              : 'border-neutral-600 bg-neutral-800 light:border-neutral-400 light:bg-neutral-300'}`}
          >
            <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${row.effectiveActive ? 'translate-x-[18px]' : 'translate-x-[2px]'}`} />
          </button>
          <span className="min-w-[5.5rem] text-xs">
            {row.change?.status === 'saving' && <span className="text-neutral-500">zapisywanie…</span>}
            {row.change?.status === 'saved' && <span className="font-semibold text-emerald-400 light:text-emerald-700">zmieniono</span>}
            {row.change?.status === 'error' && <span className="text-red-400 light:text-red-700">{row.change.error}</span>}
            {!row.change && <span className="text-neutral-500">{row.effectiveActive ? 'aktywny' : 'nieaktywny'}</span>}
          </span>
        </div>
      ),
      className: 'whitespace-nowrap',
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {ACTIVITY_LISTS.map((option) => (
          <button
            key={option.key}
            type="button"
            className={buttonClass(list === option.key)}
            title={option.title(check)}
            onClick={() => { setList(option.key); syncUrl(option.key, side) }}
          >
            {option.label} <span className="ml-1 font-normal text-neutral-500">{listCount(option.key)}</span>
          </button>
        ))}
      </div>

      <p className="text-sm text-neutral-400">{ACTIVITY_LISTS.find((option) => option.key === list)?.title(check)}.</p>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {sides.map((option) => (
            <button
              key={option.key}
              type="button"
              className={buttonClass(side === option.key)}
              title={option.title}
              onClick={() => { setSide(option.key); syncUrl(list, option.key) }}
            >
              {option.label} <span className="ml-1 font-normal text-neutral-500">{sideCount(option.key)}</span>
            </button>
          ))}
        </div>

        <Form action="/admin/checks/activity" className="flex flex-wrap items-center gap-2 text-sm text-neutral-400">
          {list !== 'active' && <input type="hidden" name="list" value={list} />}
          {side !== 'all' && <input type="hidden" name="side" value={side} />}
          <label className="flex items-center gap-1.5">
            Aktywni starsi niż
            <input
              name="over"
              type="number"
              min={ACTIVITY_LIMITS.min}
              max={ACTIVITY_LIMITS.max}
              defaultValue={check.activeOver}
              key={`over-${check.activeOver}`}
              className="w-16 rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-100"
            />
            lat
          </label>
          <label className="flex items-center gap-1.5">
            · nieaktywni najwyżej
            <input
              name="upto"
              type="number"
              min={ACTIVITY_LIMITS.min}
              max={ACTIVITY_LIMITS.max}
              defaultValue={check.inactiveUpto}
              key={`upto-${check.inactiveUpto}`}
              className="w-16 rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-100"
            />
            lat
          </label>
          <button type="submit" className="rounded-md bg-neutral-100 px-3 py-1 text-xs font-semibold text-neutral-900 hover:bg-white">
            Pokaż
          </button>
          {thresholdsChanged && (
            <Link
              href={`/admin/checks/activity${list !== 'active' ? `?list=${list}` : ''}`}
              className="text-xs text-neutral-500 hover:text-white"
              title={`Aktywni starsi niż ${yearsLabel(ACTIVITY_DEFAULTS.activeOver)}, nieaktywni najwyżej ${yearsLabel(ACTIVITY_DEFAULTS.inactiveUpto)}`}
            >
              Przywróć domyślne
            </Link>
          )}
        </Form>
      </div>

      {hiddenOnRefresh > 0 && (
        <div className="flex items-center gap-3 text-sm text-neutral-400">
          <span>Zmienione osoby zostają na liście do odświeżenia strony.</span>
          <button type="button" onClick={hideChanged} className="rounded-md border border-neutral-700 px-2.5 py-1 text-xs font-semibold text-neutral-300 hover:bg-neutral-900">
            Ukryj zmienione ({hiddenOnRefresh})
          </button>
        </div>
      )}

      <AdminTable data={visible} columns={columns} emptyMessage="Nic do sprawdzenia na tej liście." />
    </div>
  )
}
