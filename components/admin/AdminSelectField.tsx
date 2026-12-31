'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useTransition, ReactNode } from 'react'
import type { InlineCreateState } from '@/lib/types/admin'

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value)
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay)
    return () => clearTimeout(handler)
  }, [value, delay])
  return debouncedValue
}

export type AdminSelectOption = {
  id: string
  label?: string
  short_name?: string
  // Dodatkowe nazwy do wyszukiwania (np. dawne nazwy klubu) — nie są wyświetlane.
  searchText?: string
  // Krótka podpowiedź obok etykiety na liście (np. „dawniej: CWKS Warszawa”).
  hint?: string | null
  [key: string]: unknown
}

interface AdminSelectFieldProps<T extends AdminSelectOption = AdminSelectOption> {
  name: string
  label: string
  hideLabel?: boolean
  selectedId?: string | null
  disabled?: boolean
  required?: boolean
  emptyOptionLabel?: string
  options: T[]
  displayKey: keyof Pick<T, 'label' | 'short_name'>
  placeholder?: string
  addButtonLabel?: string
  addDialogTitle?: string
  emptyResultsMessage?: string
  createAction?: (prevState: InlineCreateState, formData: FormData) => Promise<InlineCreateState>
  onSelectedIdChange?: (selectedId: string) => void
  onOptionCreated?: (option: T, context?: { formData: FormData }) => void
  /**
   * When provided, the field fetches options asynchronously by calling this function
   * with the current search query (debounced 300ms). Replaces client-side filtering.
   * Pass `options={[]}` when using this — `options` is still used to display the
   * label for the initially selected item (if known) or for options created inline.
   * Use this from Client Components. For Server Components, use `fetchUrl` instead.
   */
  fetchOptions?: (q: string) => Promise<T[]>
  /**
   * URL for async option search (e.g. `/api/admin/teams/search`).
   * The component appends `?q=<query>` and fetches JSON.
   * Use this from Server Components where passing function props is not allowed.
   * Takes precedence over `fetchOptions` when both are set.
   */
  fetchUrl?: string
  /**
   * Label for the currently selected option when using `fetchOptions` and `options` is empty.
   * Prevents the input from showing blank when the page loads with a pre-selected value.
   */
  initialLabel?: string
  /**
   * Custom form content to render inside the inline create dialog.
   * The dialog handles open/close buttons, so only render the form fields.
   */
  inlineForm?: ReactNode
}

/**
 * Generic admin select field with inline creation capability.
 * Provides:
 * - Text search with smart filtering and sorting
 * - Dropdown selection (only shows on focus/typing)
 * - Inline create dialog with custom form content
 * - Support for different option types (label vs short_name display)
 *
 * Usage:
 * ```tsx
 * <AdminSelectField
 *   name="country_id"
 *   label="Kraj"
 *   options={countries}
 *   displayKey="label"
 *   addButtonLabel="+ Dodaj kraj"
 *   addDialogTitle="Nowy kraj"
 *   emptyResultsMessage="Brak wyników"
 *   createAction={createCountryInline}
 *   inlineForm={(
 *     <div className="space-y-3">
 *       <input name="name" type="text" required />
 *       <input name="fifa_code" type="text" />
 *     </div>
 *   )}
 * />
 * ```
 */
export default function AdminSelectField<T extends AdminSelectOption = AdminSelectOption>({
  name,
  label,
  hideLabel,
  selectedId,
  disabled,
  required,
  emptyOptionLabel,
  options,
  displayKey,
  placeholder,
  addButtonLabel,
  addDialogTitle,
  emptyResultsMessage,
  createAction,
  onSelectedIdChange,
  onOptionCreated,
  fetchOptions,
  fetchUrl,
  initialLabel,
  inlineForm,
}: AdminSelectFieldProps<T>) {
  const [allOptions, setAllOptions] = useState<T[]>(options)
  const [value, setValue] = useState(selectedId ?? '')
  const [query, setQuery] = useState(() => {
    if (!selectedId) return ''
    const selected = options.find((opt) => opt.id === selectedId)
    if (selected) {
      const lbl = selected[displayKey]
      return typeof lbl === 'string' ? lbl : String(selected.label ?? selected.short_name ?? '')
    }
    return initialLabel ?? ''
  })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const [createError, setCreateError] = useState<string | undefined>()
  const [createWarning, setCreateWarning] = useState<string | undefined>()
  // Informacja z zapisu (np. współrzędne nowego miasta z Wikidata) — pod polem, dopóki wybrana jest ta pozycja.
  const [createdNotice, setCreatedNotice] = useState<{ id: string; text: string; tone: 'info' | 'warning' } | null>(null)
  const [isPending, startTransition] = useTransition()
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inlineFormRef = useRef<HTMLDivElement>(null)

  // Async search support
  const [asyncResults, setAsyncResults] = useState<T[]>([])
  const [isFetching, setIsFetching] = useState(false)
  const debouncedQuery = useDebounce(query, 300)

  const isAsync = Boolean(fetchOptions || fetchUrl)

  useEffect(() => {
    if (!isAsync || !isOpen) return
    let cancelled = false
    setIsFetching(true)
    const doFetch = fetchUrl
      ? async (q: string): Promise<T[]> => {
          const res = await fetch(`${fetchUrl}?q=${encodeURIComponent(q)}`)
          if (!res.ok) {
            const body = await res.text().catch(() => '')
            console.error(
              `[AdminSelectField:${name}] ${fetchUrl} failed: ${res.status} ${res.statusText}`,
              body,
            )
            return []
          }
          const data = (await res.json()) as unknown
          if (!Array.isArray(data)) {
            console.error(
              `[AdminSelectField:${name}] ${fetchUrl} returned non-array payload`,
              data,
            )
            return []
          }
          return data as T[]
        }
      : fetchOptions!
    doFetch(debouncedQuery).then((results) => {
      if (!cancelled) {
        setAsyncResults(results)
        setIsFetching(false)
      }
    }).catch((err) => {
      console.error(`[AdminSelectField:${name}] fetch threw`, err)
      if (!cancelled) setIsFetching(false)
    })
    return () => { cancelled = true }
  }, [isAsync, fetchOptions, fetchUrl, debouncedQuery, isOpen, name])

  function handleWrapperBlur(e: React.FocusEvent<HTMLDivElement>) {
    if (!wrapperRef.current?.contains(e.relatedTarget as Node)) {
      setIsOpen(false)
      // Reset query to reflect actual selected value (discard abandoned search text)
      // When using fetchOptions with empty initial options, selected item may not be in allOptions.
      // In that case, keep query as-is (preserves the display label that was set when value changed).
      const selected = allOptions.find((opt) => opt.id === value)
      if (selected) {
        setQuery(getDisplayLabel(selected))
      } else if (value && !isAsync) {
        setQuery('')
      }
    }
  }

  const getDisplayLabel = useCallback((option: T): string => {
    const label = option[displayKey]
    return typeof label === 'string' ? label : String(option.label || option.short_name || '—')
  }, [displayKey])

  function handleInlineCreate(force = false) {
    if (!createAction || !inlineFormRef.current || isPending) return
    const elems = inlineFormRef.current.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
      'input[name], select[name]'
    )
    for (const el of elems) {
      if (!el.checkValidity()) {
        el.reportValidity()
        return
      }
    }
    const formData = new FormData()
    elems.forEach((el) => formData.append(el.name, el.value))
    if (force) formData.append('force', '1')
    setCreateError(undefined)
    setCreateWarning(undefined)
    startTransition(async () => {
      const result = await createAction({ ok: false, version: 0 }, formData)
      if (result.ok && result.id && result.label) {
        const newId = result.id
        const newLabel = result.label
        setCreatedNotice(result.notice ? { id: newId, ...result.notice } : null)
        const nextOpt = { id: newId, [displayKey]: newLabel } as T
        setAllOptions((prev) => {
          if (prev.some((opt) => opt.id === newId)) return prev
          const next = [...prev, nextOpt]
          next.sort((a, b) => getDisplayLabel(a).localeCompare(getDisplayLabel(b), 'pl'))
          return next
        })
        if (fetchOptions) {
          setAsyncResults((prev) => {
            if (prev.some((opt) => opt.id === newId)) return prev
            return [...prev, nextOpt].sort((a, b) => getDisplayLabel(a).localeCompare(getDisplayLabel(b), 'pl'))
          })
        }        onOptionCreated?.(nextOpt, { formData })
        setValue(newId)
        onSelectedIdChange?.(newId)
        setQuery(newLabel)
        setDialogOpen(false)
      } else {
        setCreateError(result.error)
        if (result.warning) setCreateWarning(result.warning)
      }
    })
  }

  useEffect(() => {
    setAllOptions(options)
  }, [options])

  // Prefill first input field with search query when dialog opens
  useEffect(() => {
    if (!dialogOpen || !inlineFormRef.current || !query.trim()) return
    
    const inputs = inlineFormRef.current.querySelectorAll<HTMLInputElement>('input[name]')
    if (inputs.length > 0) {
      inputs[0].value = query
      inputs[0].focus()
    }
  }, [dialogOpen, query])

  // Synchronizuje wewnętrzny stan z propem `selectedId` TYLKO gdy ten się zmieni.
  // Wcześniej efekt zależał też od `allOptions` i `getDisplayLabel` — przez co każda
  // zmiana referencji tablicy opcji (np. inline create, async fetch, rerender rodzica)
  // resetowała `value` do wartości z serwera, kasując wybór użytkownika.
  useEffect(() => {
    if (selectedId === undefined) {
      return
    }

    const id = selectedId ?? ''
    setValue(id)
    if (!id) {
      setQuery('')
    } else {
      // Także w nowych opcjach z tego samego renderu: wartość i opcja przychodzą czasem razem
      // (import meczu z pliku, 2026-12-03), a allOptions dogania prop dopiero w następnym renderze.
      const selected = allOptions.find((opt) => opt.id === id) ?? options.find((opt) => opt.id === id)
      if (selected) setQuery(getDisplayLabel(selected))
    }
    // Celowo tylko selectedId (patrz komentarz nad efektem).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  const filteredOptions = useMemo(() => {
    if (isAsync) {
      return asyncResults
    }
    const q = query.trim().toLowerCase()
    if (!q) return allOptions
    // Kolejność: etykieta zaczyna się od wpisanego tekstu, potem zawiera go, na końcu trafienia tylko w searchText.
    const rank = (opt: T): number => {
      const label = getDisplayLabel(opt).toLowerCase()
      if (label.startsWith(q)) return 0
      if (label.includes(q)) return 1
      return typeof opt.searchText === 'string' && opt.searchText.toLowerCase().includes(q) ? 2 : 3
    }
    const matches = allOptions.filter((opt) => rank(opt) < 3)
    matches.sort((a, b) => rank(a) - rank(b) || getDisplayLabel(a).localeCompare(getDisplayLabel(b), 'pl'))
    return matches
  }, [isAsync, asyncResults, allOptions, getDisplayLabel, query])

  useEffect(() => {
    if (disabled) {
      setIsOpen(false)
      setDialogOpen(false)
    }
  }, [disabled])

  useEffect(() => {
    if (!isOpen || filteredOptions.length === 0) {
      setHighlightedIndex(-1)
      return
    }

    const selectedIndex = filteredOptions.findIndex((opt) => opt.id === value)
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0)
  }, [filteredOptions, isOpen, value])

  const defaultPlaceholder =
    placeholder || `Wpisz, aby filtrowac ${label.toLowerCase()}...`
  const canCreateInline = Boolean(createAction)
  const shouldShowQuickAdd = !disabled && canCreateInline && isOpen
  const resolvedEmptyOptionLabel = emptyOptionLabel ?? '— brak —'
  const closedDisplayValue = !isOpen && value === '' && query.trim() === ''
    ? resolvedEmptyOptionLabel
    : query
  const isEmptyClosedDisplay = !isOpen && value === ''

  return (
    <div className="flex flex-col gap-2">
      {!hideLabel && (
        <label className="text-sm font-medium text-neutral-300">
          {label}
          {required ? ' *' : ''}
        </label>
      )}
      <input type="hidden" name={name} value={value} disabled={disabled} />

      <div ref={wrapperRef} onBlur={handleWrapperBlur} className="flex flex-col gap-2">
        <div className="relative">
          <input
            type="text"
            value={isOpen ? query : closedDisplayValue}
            disabled={disabled}
            onChange={(e) => {
              if (disabled) return
              setQuery(e.target.value)
              setIsOpen(true)
            }}
            onFocus={() => {
              if (disabled) return
              setIsOpen(true)
            }}
            onKeyDown={(e) => {
              if (disabled) return

              if (e.key === 'Escape') {
                e.preventDefault()
                setIsOpen(false)
                const selected = allOptions.find((opt) => opt.id === value)
                setQuery(selected ? getDisplayLabel(selected) : '')
                return
              }

              if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') {
                return
              }

              if (!isOpen) {
                setIsOpen(true)
              }

              if (e.key === 'Enter') {
                if (filteredOptions.length === 0) {
                  // No matches: Enter opens create dialog if there's a search query
                  e.preventDefault()
                  if (canCreateInline && query.trim() !== '') {
                    setIsOpen(false)
                    setDialogOpen(true)
                  }
                  return
                }

                if (highlightedIndex < 0 || highlightedIndex >= filteredOptions.length) {
                  return
                }

                e.preventDefault()
                const option = filteredOptions[highlightedIndex]
                setValue(option.id)
                onSelectedIdChange?.(option.id)
                setQuery(getDisplayLabel(option))
                setIsOpen(false)
                return
              }

              if (filteredOptions.length === 0) {
                return
              }

              e.preventDefault()
              const isArrowDown = e.key === 'ArrowDown'
              const maxIndex = filteredOptions.length - 1

              let nextIndex = highlightedIndex
              if (nextIndex < 0) {
                nextIndex = isArrowDown ? 0 : maxIndex
              } else {
                nextIndex = isArrowDown
                  ? Math.min(nextIndex + 1, maxIndex)
                  : Math.max(nextIndex - 1, 0)
              }

              setHighlightedIndex(nextIndex)
              const option = filteredOptions[nextIndex]
              if (option) {
                setValue(option.id)
                onSelectedIdChange?.(option.id)
              }
            }}
            placeholder={defaultPlaceholder}
            className={`w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm ${isEmptyClosedDisplay ? 'text-neutral-500' : 'text-neutral-100'} placeholder:text-neutral-600 focus:border-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-500 disabled:cursor-not-allowed disabled:opacity-60`}
          />

          {shouldShowQuickAdd && (
            <button
              type="button"
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setIsOpen(false)
                setDialogOpen(true)
              }}
              className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-neutral-700 text-sm font-bold text-white hover:bg-neutral-600"
              aria-label={addButtonLabel ?? 'Dodaj nową opcję'}
              title={addButtonLabel ?? 'Dodaj nową opcję'}
            >
              +
            </button>
          )}

          {isFetching && !shouldShowQuickAdd && (
            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-500 text-xs animate-pulse">
              …
            </span>
          )}

          {isOpen && !disabled && (
            <div className="absolute left-0 top-full z-30 mt-1 max-h-72 min-w-full w-[min(28rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-neutral-700 bg-neutral-900 shadow-xl">
              {filteredOptions.length > 0 ? (
                <>
                  {!required && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setValue('')
                        onSelectedIdChange?.('')
                        setQuery('')
                        setIsOpen(false)
                      }}
                      className={`w-full border-b border-neutral-800 px-3 py-1.5 text-left text-sm ${
                        value === '' ? 'bg-neutral-800 text-neutral-100' : 'text-neutral-300 hover:bg-neutral-800'
                      }`}
                    >
                      {resolvedEmptyOptionLabel}
                    </button>
                  )}
                  {filteredOptions.map((opt, index) => (
                    <button
                      key={opt.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setHighlightedIndex(index)}
                      onClick={() => {
                        setValue(opt.id)
                        onSelectedIdChange?.(opt.id)
                        setQuery(getDisplayLabel(opt))
                        setIsOpen(false)
                      }}
                      className={`w-full border-b border-neutral-800 px-3 py-1.5 text-left text-sm last:border-b-0 ${
                        index === highlightedIndex ? 'bg-neutral-800 text-neutral-100' : 'text-neutral-200 hover:bg-neutral-800'
                      }`}
                    >
                      {getDisplayLabel(opt)}
                      {typeof opt.hint === 'string' && opt.hint ? <span className="ml-2 text-xs text-neutral-500">{opt.hint}</span> : null}
                    </button>
                  ))}
                </>
              ) : query.trim() !== '' ? (
                <p className="px-3 py-1.5 text-xs text-neutral-500">
                  {isFetching ? 'Szukam…' : (emptyResultsMessage ?? 'Brak wyników.')}
                </p>
              ) : (
                <p className="px-3 py-1.5 text-xs text-neutral-500">
                  {isAsync ? 'Zacznij pisać, aby wyszukać…' : 'Wpisz, aby wyszukać...'}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {createdNotice && createdNotice.id === value ? (
        <p className={`text-xs ${createdNotice.tone === 'warning' ? 'text-amber-300 light:text-amber-700' : 'text-neutral-400'}`}>{createdNotice.text}</p>
      ) : null}

      {canCreateInline && dialogOpen && !disabled && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-4 py-6">
          <div
            className="absolute inset-0 bg-black/70"
            onClick={() => setDialogOpen(false)}
          />

          <div className="relative z-[71] w-full max-w-xl rounded-xl border border-neutral-700 bg-neutral-950 p-5 shadow-2xl">
            <p className="mb-3 text-sm font-semibold text-neutral-100">{addDialogTitle ?? 'Nowa opcja'}</p>

            {createError && (
              <div className="mb-3 rounded-md border border-red-800 bg-red-950/50 px-3 py-2 text-xs text-red-300">
                {createError}
              </div>
            )}

            {createWarning && (
              <div className="mb-3 rounded-md border border-amber-700 bg-amber-950/50 px-3 py-2 text-xs text-amber-300">
                {createWarning}
              </div>
            )}

            <div ref={inlineFormRef}>{inlineForm}</div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => { setDialogOpen(false); setCreateWarning(undefined) }}
                className="rounded-md border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"
              >
                Zamknij
              </button>
              {createWarning ? (
                <button
                  type="button"
                  onClick={() => handleInlineCreate(true)}
                  disabled={isPending}
                  className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                >
                  {isPending ? 'Zapisywanie...' : 'Dodaj mimo to'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleInlineCreate()}
                  disabled={isPending}
                  className="rounded-md bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-white disabled:opacity-50"
                >
                  {isPending ? 'Zapisywanie...' : 'Dodaj i wybierz'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
