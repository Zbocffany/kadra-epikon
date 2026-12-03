'use client'

import { useId, useMemo, useState, useTransition } from 'react'
import AdminSelectField from '@/components/admin/AdminSelectField'
import { createCountryInline } from '@/app/admin/countries/actions'
import { getCityHistoryPatterns } from '@/app/admin/cities/actions'
import type { AdminCountryOption } from '@/lib/db/cities'
import type { AdminFederation } from '@/lib/db/countries'
import type { CityHistoryPattern, CityHistoryPeriod } from '@/lib/db/cityHistoryPatterns'
import { pluralPl } from '@/lib/public/format'
import {
  validateCityCountryPeriods,
  type CityPeriodForValidation,
  type CityPeriodIssue,
} from '@/lib/db/cityPeriodsValidation'

type InlineCreatedOption = {
  id: string
  label?: string
}

type DraftPeriod = {
  tempId: string
  country_id: string
  valid_from: string
  valid_to: string
  description: string
}

type CityPeriodsBuilderProps = {
  scope: string
  countries: AdminCountryOption[]
  federations: AdminFederation[]
  /** Kraj z pola „Kraj” formularza miasta — zawęża listę gotowych historii do miast z tego kraju. */
  currentCountryId?: string | null
  onCountryOptionCreated?: (option: InlineCreatedOption) => void
}

let tempPeriodCounter = 0
function nextTempId(prefix: string): string {
  tempPeriodCounter += 1
  return `${prefix}-${tempPeriodCounter}-${Date.now().toString(36)}`
}

// „1992-12-31” → „31.12.1992”.
function formatDay(date: string): string {
  const [year, month, day] = date.slice(0, 10).split('-')
  return `${day}.${month}.${year}`
}

// Jeden okres gotowej historii, np. „Czechosłowacja (do 31.12.1992)”.
function describePeriod(period: CityHistoryPeriod, countryName: string): string {
  if (period.valid_from && period.valid_to) {
    return `${countryName} (${formatDay(period.valid_from)}–${formatDay(period.valid_to)})`
  }
  if (period.valid_to) return `${countryName} (do ${formatDay(period.valid_to)})`
  if (period.valid_from) return `${countryName} (od ${formatDay(period.valid_from)})`
  return countryName
}

const BUILDER_BUTTON_CLASS =
  'shrink-0 rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-xs font-semibold text-neutral-200 hover:bg-neutral-800'

function buildCountryInlineForm(scope: string, federations: AdminFederation[]) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${scope}_country_name`} className="text-xs text-neutral-400">
          Nazwa kraju
        </label>
        <input
          id={`${scope}_country_name`}
          name="name"
          type="text"
          required
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${scope}_country_fifa`} className="text-xs text-neutral-400">
          Kod FIFA
        </label>
        <input
          id={`${scope}_country_fifa`}
          name="fifa_code"
          type="text"
          maxLength={3}
          className="uppercase rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${scope}_country_federation`} className="text-xs text-neutral-400">
          Federacja
        </label>
        <select
          id={`${scope}_country_federation`}
          name="federation_id"
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        >
          <option value="">— brak —</option>
          {federations.map((f) => (
            <option key={f.id} value={f.id}>
              {f.short_name}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

/**
 * Builder okresów przynależności miasta do kraju (tbl_City_Country_Periods)
 * używany w inline-formularzach tworzenia miasta.
 *
 * Stan trzymany lokalnie; serializowany do ukrytego pola `periods_json`,
 * które parsuje server action `createCityInline`. AdminSelectField dla
 * kraju per-okres używa unikatowych nazw (`_period_country_<tempId>`),
 * które serwer ignoruje — kanoniczne dane idą przez `periods_json`.
 *
 * Walidacja kliencka (`validateCityCountryPeriods`) jest ostrzegawcza
 * (nie blokuje zapisu) — tak samo jak na `/admin/cities/[id]`. Twarde
 * naruszenia (nakładki, dwa otwarte okresy, brak daty) zablokuje baza
 * przez constraints z migracji 038.
 */
export default function CityPeriodsBuilder({
  scope,
  countries,
  federations,
  currentCountryId = null,
  onCountryOptionCreated,
}: CityPeriodsBuilderProps) {
  const reactId = useId()
  const [periods, setPeriods] = useState<DraftPeriod[]>([])
  const [countryOptions, setCountryOptions] = useState<AdminCountryOption[]>(countries)
  // Gotowe historie (2026-12-03): wczytywane z bazy dopiero po pierwszym otwarciu listy.
  const [patterns, setPatterns] = useState<CityHistoryPattern[] | null>(null)
  const [patternsError, setPatternsError] = useState<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [showAllPatterns, setShowAllPatterns] = useState(false)
  const [isLoadingPatterns, startLoadingPatterns] = useTransition()

  const countryOptionsForSelect = useMemo(
    () => countryOptions.map((c) => ({ id: c.id, label: c.name })),
    [countryOptions]
  )

  const countryNameById = useMemo(
    () => new Map(countryOptions.map((c) => [c.id, c.name])),
    [countryOptions]
  )
  const currentCountryName = currentCountryId ? countryNameById.get(currentCountryId) ?? null : null
  const narrowedToCountry = Boolean(currentCountryId) && !showAllPatterns

  // Kraj z pola „Kraj” → najpierw historie miast z tego kraju (najczęstsze na górze); wszystkie → po kraju
  // dzisiejszym alfabetycznie, w obrębie kraju od najczęstszej.
  const visiblePatterns = useMemo(() => {
    if (!patterns) return []
    if (narrowedToCountry) return patterns.filter((p) => p.currentCountryId === currentCountryId)
    const nameOf = (p: CityHistoryPattern) => countryNameById.get(p.currentCountryId ?? '') ?? ''
    return [...patterns].sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'pl') || b.cityCount - a.cityCount)
  }, [patterns, narrowedToCountry, currentCountryId, countryNameById])

  function togglePicker() {
    const opening = !pickerOpen
    setPickerOpen(opening)
    if (!opening || patterns !== null || isLoadingPatterns) return
    setPatternsError(null)
    startLoadingPatterns(async () => {
      try {
        setPatterns(await getCityHistoryPatterns())
      } catch {
        setPatternsError('Nie udało się wczytać historii z bazy. Zamknij listę i spróbuj ponownie.')
      }
    })
  }

  function applyPattern(pattern: CityHistoryPattern) {
    const hasInput = periods.some((p) => p.country_id || p.valid_from || p.valid_to || p.description.trim())
    if (hasInput && !window.confirm('Zastąpić wpisane okresy wybraną historią?')) return
    setPeriods(
      pattern.periods.map((p) => ({
        tempId: nextTempId(reactId),
        country_id: p.country_id,
        valid_from: p.valid_from ?? '',
        valid_to: p.valid_to ?? '',
        description: '',
      }))
    )
    setPickerOpen(false)
  }

  const periodsForValidation: CityPeriodForValidation[] = useMemo(() => {
    return periods
      .filter((p) => p.country_id || p.valid_from || p.valid_to)
      .map((p) => {
        const country = countryOptions.find((c) => c.id === p.country_id)
        return {
          id: p.tempId,
          country_id: p.country_id,
          country_name: country?.name ?? null,
          valid_from: p.valid_from || null,
          valid_to: p.valid_to || null,
        }
      })
  }, [periods, countryOptions])

  const issues = useMemo(() => {
    const found: CityPeriodIssue[] =
      periodsForValidation.length > 0 ? validateCityCountryPeriods(periodsForValidation) : []
    // Kraj okresu otwartego wygrywa z polem „Kraj” (trigger sync_city_current_country, migracja 038) —
    // ostrzeż, gdy się różnią (np. po wstawieniu historii z innego kraju).
    const open = periodsForValidation.filter((p) => p.country_id && !p.valid_to)
    if (currentCountryId && open.length === 1 && open[0].country_id !== currentCountryId) {
      found.push({
        level: 'warning',
        message: `Ostatni okres (bez daty „Do”) to ${open[0].country_name ?? '?'}, a w polu „Kraj” jest ${
          currentCountryName ?? '?'
        }. Po zapisie miasto dostanie kraj z ostatniego okresu.`,
      })
    }
    return found
  }, [periodsForValidation, currentCountryId, currentCountryName])

  const periodsJson = useMemo(() => {
    // Wyślij tylko okresy, w których cokolwiek wpisano — pusty wiersz traktuj
    // jako placeholder UI. CHECK w bazie i tak wymaga przynajmniej jednej daty.
    const cleaned = periods
      .filter((p) => p.country_id || p.valid_from || p.valid_to || p.description.trim())
      .map((p) => ({
        country_id: p.country_id,
        valid_from: p.valid_from || null,
        valid_to: p.valid_to || null,
        description: p.description.trim() || null,
      }))
    return JSON.stringify(cleaned)
  }, [periods])

  function addPeriod() {
    setPeriods((prev) => [
      ...prev,
      {
        tempId: nextTempId(reactId),
        country_id: '',
        valid_from: '',
        valid_to: '',
        description: '',
      },
    ])
  }

  function removePeriod(tempId: string) {
    setPeriods((prev) => prev.filter((p) => p.tempId !== tempId))
  }

  function updatePeriod(tempId: string, patch: Partial<DraftPeriod>) {
    setPeriods((prev) => prev.map((p) => (p.tempId === tempId ? { ...p, ...patch } : p)))
  }

  function handleCountryCreatedFromPeriod(
    option: InlineCreatedOption,
    tempId: string
  ) {
    const created: AdminCountryOption = { id: option.id, name: option.label ?? '—' }
    setCountryOptions((prev) => {
      if (prev.some((c) => c.id === created.id)) return prev
      return [...prev, created].sort((a, b) => a.name.localeCompare(b.name, 'pl'))
    })
    updatePeriod(tempId, { country_id: created.id })
    onCountryOptionCreated?.(option)
  }

  return (
    <div className="space-y-3 rounded-lg border border-neutral-800 bg-neutral-950/40 p-3">
      <input type="hidden" name="periods_json" value={periodsJson} />

      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-xs font-semibold uppercase tracking-wide text-neutral-300">
            Historia kraju (opcjonalna)
          </span>
          <span className="text-[11px] text-neutral-500">
            Dodaj okresy przynależności miasta do różnych krajów (np. Lwów: Polska → ZSRR → Ukraina).
          </span>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
          <button type="button" onClick={togglePicker} aria-expanded={pickerOpen} className={BUILDER_BUTTON_CLASS}>
            Gotowa historia
          </button>
          <button type="button" onClick={addPeriod} className={BUILDER_BUTTON_CLASS}>
            + Dodaj okres
          </button>
        </div>
      </div>

      {pickerOpen && (
        <div className="space-y-2 rounded-md border border-neutral-700 bg-neutral-900/80 p-2.5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] text-neutral-400">
              {narrowedToCountry
                ? `Historie miast z kraju ${currentCountryName ?? '?'} zapisane w bazie.`
                : currentCountryId
                  ? 'Historie miast ze wszystkich krajów zapisane w bazie.'
                  : 'Historie miast zapisane w bazie. Wybierz kraj miasta, żeby zawęzić listę.'}{' '}
              Kliknij historię, żeby wstawić jej okresy — potem możesz je poprawić.
            </span>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              aria-label="Zamknij listę gotowych historii"
              className="shrink-0 rounded border border-neutral-700 bg-neutral-900 px-1.5 text-xs leading-5 text-neutral-300 hover:bg-neutral-800"
            >
              ×
            </button>
          </div>

          {isLoadingPatterns ? (
            <p className="text-[11px] text-neutral-500">Wczytuję historie z bazy…</p>
          ) : patternsError ? (
            <p className="text-[11px] text-red-300">{patternsError}</p>
          ) : visiblePatterns.length === 0 ? (
            <p className="text-[11px] text-neutral-500">
              {narrowedToCountry
                ? `Żadne miasto z kraju ${currentCountryName ?? '?'} nie ma jeszcze historii w bazie.`
                : 'Żadne miasto nie ma jeszcze historii w bazie.'}
            </p>
          ) : (
            <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
              {visiblePatterns.map((pattern) => (
                <li key={pattern.key}>
                  <button
                    type="button"
                    onClick={() => applyPattern(pattern)}
                    className="w-full rounded-md border border-neutral-800 bg-neutral-950 px-2.5 py-1.5 text-left hover:border-neutral-600 hover:bg-neutral-900"
                  >
                    <span className="block text-xs text-neutral-100">
                      {pattern.periods
                        .map((p) => describePeriod(p, countryNameById.get(p.country_id) ?? '?'))
                        .join(' → ')}
                    </span>
                    <span className="block text-[11px] text-neutral-500">
                      {pattern.cityCount} {pluralPl(pattern.cityCount, 'miasto', 'miasta', 'miast')}
                      {pattern.examples.length > 0 ? `, np. ${pattern.examples.join(', ')}` : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {currentCountryId && patterns && (
            <button
              type="button"
              onClick={() => setShowAllPatterns((value) => !value)}
              className="text-[11px] font-semibold text-neutral-300 underline-offset-2 hover:underline"
            >
              {showAllPatterns
                ? `Pokaż tylko historie miast z kraju ${currentCountryName ?? '?'}`
                : 'Pokaż historie z innych krajów'}
            </button>
          )}
        </div>
      )}

      {issues.length > 0 && (
        <ul className="space-y-1.5 rounded-md border border-amber-700/60 bg-amber-950/40 p-2 text-xs">
          {issues.map((issue, i) => (
            <li
              key={i}
              className={
                issue.level === 'error'
                  ? 'flex items-start gap-2 text-red-200'
                  : 'flex items-start gap-2 text-amber-200'
              }
            >
              <span
                aria-hidden
                className={
                  issue.level === 'error'
                    ? 'mt-0.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-red-400'
                    : 'mt-0.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400'
                }
              />
              <span>{issue.message}</span>
            </li>
          ))}
        </ul>
      )}

      {periods.length === 0 ? (
        <p className="text-[11px] text-neutral-500">
          Brak okresów. Kliknij &bdquo;Gotowa historia&rdquo;, żeby wybrać historię, jaką mają już inne
          miasta w bazie, albo &bdquo;+ Dodaj okres&rdquo;, żeby wpisać okresy ręcznie. Bez wpisów miasto
          zachowa tylko aktualny kraj (z pola powyżej).
        </p>
      ) : (
        <div className="space-y-3">
          {periods.map((period, index) => {
            const rowScope = `${scope}_period_${period.tempId}`
            return (
              <div
                key={period.tempId}
                className="space-y-2 rounded-md border border-neutral-800 bg-neutral-900/60 p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                    Okres #{index + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removePeriod(period.tempId)}
                    className="rounded border border-neutral-700 bg-neutral-900 px-2 py-0.5 text-[11px] font-semibold text-neutral-300 hover:bg-neutral-800"
                  >
                    Usuń
                  </button>
                </div>

                <AdminSelectField
                  name={`_period_country_${period.tempId}`}
                  label="Kraj"
                  selectedId={period.country_id}
                  options={countryOptionsForSelect}
                  displayKey="label"
                  placeholder="Wpisz, aby filtrować kraje..."
                  addButtonLabel="+ Dodaj kraj"
                  addDialogTitle="Nowy kraj"
                  emptyResultsMessage="Brak wyników - możesz dodać nowy kraj poniżej."
                  createAction={createCountryInline}
                  onSelectedIdChange={(countryId) =>
                    updatePeriod(period.tempId, { country_id: countryId })
                  }
                  onOptionCreated={(option) =>
                    handleCountryCreatedFromPeriod(option, period.tempId)
                  }
                  inlineForm={buildCountryInlineForm(rowScope, federations)}
                />

                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] text-neutral-400">Od</label>
                    <input
                      type="date"
                      value={period.valid_from}
                      onChange={(e) =>
                        updatePeriod(period.tempId, { valid_from: e.target.value })
                      }
                      className="rounded-md border border-neutral-700 bg-neutral-950 px-2.5 py-1.5 text-xs text-neutral-100"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] text-neutral-400">Do</label>
                    <input
                      type="date"
                      value={period.valid_to}
                      onChange={(e) =>
                        updatePeriod(period.tempId, { valid_to: e.target.value })
                      }
                      className="rounded-md border border-neutral-700 bg-neutral-950 px-2.5 py-1.5 text-xs text-neutral-100"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-neutral-400">Opis (opcjonalnie)</label>
                  <textarea
                    rows={2}
                    value={period.description}
                    onChange={(e) =>
                      updatePeriod(period.tempId, { description: e.target.value })
                    }
                    className="rounded-md border border-neutral-700 bg-neutral-950 px-2.5 py-1.5 text-xs text-neutral-100"
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
