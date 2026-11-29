'use client'

// Okienko wyszukiwarki pod górną belką: pole + podpowiedzi pogrupowane według rodzaju (osoby, kluby, kraje,
// miasta, stadiony). Indeks nazw (zbiór search-index) wczytywany przy pierwszym otwarciu; szukanie w przeglądarce.
// Grupa pokazuje kilka najlepszych podpowiedzi i liczbę wszystkich; „Pokaż wszystkie” rozwija ją.
// Klawiatura: strzałki wybierają podpowiedź (także „Pokaż wszystkie”), Enter otwiera / rozwija, Esc zamyka.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import CountryFlag from '@/components/CountryFlag'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import { SearchIcon } from '@/components/kadra-v2/KadraV2Icons'
import { loadCurrentPublicDatasets } from '@/lib/public/data/client'
import { decodeSearchIndex, SEARCH_EXPANDED_LIMIT, searchEntries, searchGroupLimit, type SearchEntry, type SearchHit, type SearchKind } from '@/lib/public/search/search'

// Atrybut przycisku otwierającego — kliknięcie w niego nie liczy się jako „kliknięcie obok” okienka.
export const SITE_SEARCH_TRIGGER = 'data-site-search-trigger'

function HitContent({ hit }: { hit: SearchHit }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      {hit.kind === 'country' || hit.kind === 'city' || hit.kind === 'club' || hit.kind === 'stadium'
        ? hit.flags.map((flag) => <CountryFlag key={flag.fifa ?? flag.name} fifaCode={flag.fifa} countryName={flag.name} className="h-[14px] w-[21px] shrink-0" />)
        : null}
      <span className="min-w-0 truncate">
        <span className="font-semibold">{hit.label}</span>
        {hit.kind === 'person' && hit.year ? <span className="kv-nav-muted ml-1.5">({hit.year})</span> : null}
        {hit.detail ? <span className="kv-nav-muted ml-1.5 text-[13px]">{hit.detail}</span> : null}
        {hit.matchedFormer ? <span className="kv-nav-muted ml-1.5 text-[13px]">dawniej: {hit.matchedFormer}</span> : null}
      </span>
      {hit.kind === 'person' && hit.flags.length > 0 ? (
        <span className="flex shrink-0 items-center gap-1">
          {hit.flags.map((flag) => <CountryFlag key={flag.fifa ?? flag.name} fifaCode={flag.fifa} countryName={flag.name} className="h-[14px] w-[21px]" />)}
        </span>
      ) : null}
      {hit.kind === 'person' && hit.roles.length > 0 ? (
        <span className="kv-nav-muted ml-auto shrink-0 pl-2 text-[12px] font-semibold">{hit.roles.join(' · ')}</span>
      ) : null}
    </span>
  )
}

export default function SiteSearchPanel({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [query, setQuery] = useState('')
  const [entries, setEntries] = useState<SearchEntry[] | null>(null)
  const [error, setError] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  // Grupy rozwinięte przyciskiem „Pokaż wszystkie” (zerowane przy zmianie zapytania).
  const [expanded, setExpanded] = useState<SearchKind[]>([])
  const resultsRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let cancelled = false
    loadCurrentPublicDatasets(['search-index'])
      .then((data) => {
        if (!cancelled) setEntries(decodeSearchIndex(data['search-index']))
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Kliknięcie obok okienka zamyka je (poza przyciskiem otwierającym — ten sam przełącza).
  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Element | null
      if (!target || panelRef.current?.contains(target) || target.closest(`[${SITE_SEARCH_TRIGGER}]`)) return
      onClose()
    }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [onClose])

  const groups = useMemo(() => (entries ? searchEntries(entries, query) : []), [entries, query])
  // Widoczne podpowiedzi + wiersze „Pokaż wszystkie”, z numerami na płaskiej liście (do wyboru strzałkami).
  const view = useMemo(() => {
    const limit = searchGroupLimit(groups.length)
    const options: Array<{ type: 'hit'; hit: SearchHit } | { type: 'more'; kind: SearchKind }> = []
    const sections = groups.map((group) => {
      const isExpanded = expanded.includes(group.kind)
      const items = group.hits.slice(0, isExpanded ? SEARCH_EXPANDED_LIMIT : limit).map((hit) => {
        options.push({ type: 'hit', hit })
        return { hit, index: options.length - 1 }
      })
      const hidden = group.hits.length - items.length
      let moreIndex: number | null = null
      if (hidden > 0 && !isExpanded) {
        options.push({ type: 'more', kind: group.kind })
        moreIndex = options.length - 1
      }
      return { ...group, items, hidden, moreIndex }
    })
    return { sections, options }
  }, [groups, expanded])
  const active = Math.min(activeIndex, Math.max(view.options.length - 1, 0))

  // Wybrana strzałkami podpowiedź zawsze widoczna w przewijanej liście.
  useEffect(() => {
    resultsRef.current?.querySelector(`[data-search-option="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  function expand(kind: SearchKind) {
    setExpanded((current) => (current.includes(kind) ? current : [...current, kind]))
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex(Math.min(active + 1, view.options.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex(Math.max(active - 1, 0))
    } else if (event.key === 'Enter' && view.options[active]) {
      event.preventDefault()
      const option = view.options[active]
      if (option.type === 'more') {
        // Wybór zostaje w tym miejscu — po rozwinięciu to pierwsza z dotąd ukrytych podpowiedzi.
        expand(option.kind)
      } else {
        router.push(option.hit.href)
        onClose()
      }
    }
  }

  return (
    <div className="absolute inset-x-0 top-full px-3 pt-2 sm:px-8">
      <div ref={panelRef} className="kv-nav-panel mx-auto max-w-[44rem] overflow-hidden rounded-xl border border-[var(--kv-nav-border)] shadow-[0_18px_40px_rgba(0,0,0,0.45)]">
        <label className="flex items-center gap-2 border-b border-[var(--kv-nav-border)] px-4 py-3">
          <SearchIcon className="kv-nav-muted h-5 w-5 shrink-0" />
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
              setExpanded([])
            }}
            onKeyDown={onKeyDown}
            placeholder="Szukaj: zawodnik, trener, sędzia, klub, kraj, miasto, stadion…"
            aria-label="Szukaj"
            aria-controls="kv-search-results"
            className="w-full bg-transparent text-[16px] text-[var(--kv-nav-text)] outline-none placeholder:text-[var(--kv-nav-text-muted)]"
          />
          <kbd className="kv-nav-muted hidden rounded border border-[var(--kv-nav-border)] px-1.5 text-[11px] sm:inline">Esc</kbd>
        </label>

        <div ref={resultsRef} id="kv-search-results" role="listbox" className="max-h-[min(75vh,40rem)] overflow-y-auto py-1">
          {error ? (
            <p className="kv-nav-muted px-4 py-3 text-[14px]">Nie udało się wczytać wyszukiwarki. Spróbuj ponownie później.</p>
          ) : !entries ? (
            <p className="kv-nav-muted px-4 py-3 text-[14px]">Wczytywanie…</p>
          ) : query.trim() === '' ? (
            <p className="kv-nav-muted px-4 py-3 text-[14px]">Wpisz nazwisko, klub, kraj, miasto albo stadion — wystarczą początki słów.</p>
          ) : groups.length === 0 ? (
            <p className="kv-nav-muted px-4 py-3 text-[14px]">Brak wyników.</p>
          ) : (
            view.sections.map((group) => (
              <section key={group.kind} className="py-1">
                <h3 className="kv-nav-muted flex items-baseline gap-2 px-4 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wider">
                  {group.label}
                  <span className="font-semibold normal-case tabular-nums tracking-normal">{group.hits.length}</span>
                </h3>
                {group.items.map(({ hit, index }) => {
                  return (
                    <SmartPrefetchLink
                      key={`${hit.kind}:${hit.id}`}
                      href={hit.href}
                      role="option"
                      aria-selected={index === active}
                      data-search-option={index}
                      onMouseMove={() => setActiveIndex(index)}
                      onClick={onClose}
                      className="kv-nav-item kv-search-option mx-1.5 flex items-center rounded-lg px-2.5 py-1.5 text-[15px]"
                    >
                      <HitContent hit={hit} />
                    </SmartPrefetchLink>
                  )
                })}
                {group.moreIndex !== null ? (
                  <button
                    type="button"
                    role="option"
                    aria-selected={group.moreIndex === active}
                    data-search-option={group.moreIndex}
                    onMouseMove={() => setActiveIndex(group.moreIndex ?? 0)}
                    // Kursor zostaje w polu wyszukiwania — po rozwinięciu można dalej pisać i używać strzałek.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => expand(group.kind)}
                    className="kv-nav-item kv-search-option kv-nav-more mx-1.5 flex w-[calc(100%-0.75rem)] items-center rounded-lg px-2.5 py-1.5 text-left text-[14px] font-semibold"
                  >
                    Pokaż wszystkie ({group.hits.length})
                  </button>
                ) : group.hidden > 0 ? (
                  <p className="kv-nav-muted px-4 py-1.5 text-[13px]">
                    Pokazano {group.items.length} z {group.hits.length} — wpisz więcej liter, żeby zawęzić.
                  </p>
                ) : null}
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
