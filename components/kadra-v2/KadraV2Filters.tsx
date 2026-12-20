'use client'

// Lewy panel filtrów kart Kadra V2: drobne kontrolki + gotowy panel filtrów meczów
// (okres, rozgrywki, rywal, miejsce) działający na wspólnym silniku z lib/public/filters.
//
// Wzór panelu (od 2026-11-30): sekcja = jednolinijkowy nagłówek z podsumowaniem wyboru (klik rozwija / zwija;
// „×” czyści sekcję), pod nim zawsze widoczne najczęściej używane kontrolki, rzadsze — po rozwinięciu. Włączony filtr
// z części rozwijanej nigdy nie jest schowany (sekcja otwarta, bez możliwości zwinięcia). Rozwinięte sekcje pamiętane
// w przeglądarce (wspólnie dla kart). Filtry nieaktywne na danej karcie / zakładce — wyszarzone z dymkiem (`disabled`).
// Kliknięcie filtra niczego nie przesuwa: bez list i napisów pojawiających się nad kontrolkami.

import { useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { infoTooltip } from '@/components/kadra-v2/KadraV2Tooltip'
import {
  activeMatchFilters,
  COMPETITIVE_OPTIONS,
  competitiveGroupState,
  FEDERATION_OPTIONS,
  isCompetitionSelected,
  STAGE_OPTIONS,
  toggleCompetition,
  toggleCompetitiveGroup,
  toggleFederation,
  VENUE_OPTIONS,
  type DisabledMatchFilters,
  type MatchFilterOptions,
  type MatchFilterSectionId,
  type MatchFilterState,
} from '@/lib/public/filters/matchFilters'

// partial: grupa zaznaczona tylko częściowo (np. „O stawkę” zawężone do MŚ) — przerywana ramka.
export function FilterChip({
  active,
  onClick,
  children,
  title,
  grow = false,
  partial = false,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
  title?: string
  grow?: boolean
  partial?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      {...infoTooltip(title, undefined, null)}
      aria-pressed={active ? true : partial ? 'mixed' : false}
      className={`kv-side-item rounded-md px-2 py-0.5 transition-colors ${grow ? 'flex-1' : ''} ${active ? 'kv-side-item--active' : partial ? 'kv-side-item--partial' : ''}`}
    >
      {/* Rozmiar na spanie: globalne `button { font: inherit }` nadpisuje klasy tekstu na <button>. */}
      <span className="block whitespace-nowrap text-[13px] font-semibold">{children}</span>
    </button>
  )
}

export function FilterSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</h3>
      {children}
    </section>
  )
}

// Delikatne grupowanie filtrów według dziedzin.
export function FilterGroup({ children }: { children: ReactNode }) {
  return <div className="space-y-2.5 rounded-xl border border-[var(--kv-row-border)] bg-[var(--kv-chip-bg)] p-2.5">{children}</div>
}

// `!` — globalne `select, input { font: inherit }` w globals.css nadpisuje zwykłe klasy tekstu.
export const FILTER_SELECT_CLASS = 'kv-chip w-full rounded-md px-2 py-1 text-[13px]! font-semibold outline-none focus:border-[var(--kv-green-bright)] [&>option]:bg-[var(--kv-page)] [&>option]:text-[var(--kv-text)]'

export function FilterSelect({
  value,
  onChange,
  placeholder,
  options,
  ariaLabel,
}: {
  value: string | null
  onChange: (value: string | null) => void
  placeholder: string
  options: Array<{ id: string; name: string }>
  ariaLabel: string
}) {
  return (
    <select aria-label={ariaLabel} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} className={FILTER_SELECT_CLASS}>
      <option value="">{placeholder}</option>
      {options.map((option) => (
        <option key={option.id} value={option.id}>{option.name}</option>
      ))}
    </select>
  )
}

function toggleIn<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

export type VenueLevel = 'country' | 'city' | 'stadium'

// Góra panelu — identyczna na każdej karcie (inaczej panel „przeskakuje” przy przejściu między kartami):
// samo pole wyszukiwania (bez nagłówka) i stały przycisk „Skasuj filtry (N)” (wyszarzony przy 0).
export function KvFilterSearch({ value, onChange, placeholder, ariaLabel }: { value: string; onChange: (value: string) => void; placeholder: string; ariaLabel: string }) {
  return (
    <input
      type="search"
      aria-label={ariaLabel}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      className={`${FILTER_SELECT_CLASS} py-1.5`}
    />
  )
}

export function KvClearFiltersButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={count === 0}
      className="kv-tab w-full rounded-lg px-3 py-1.5 transition-opacity disabled:cursor-default disabled:opacity-45"
    >
      <span className="text-[14px] font-semibold">Skasuj filtry{count > 0 ? ` (${count})` : ''}</span>
    </button>
  )
}

// ---------------------------------------------------------------------------
// Rozwinięte sekcje — pamiętane w przeglądarce (localStorage), wspólnie dla wszystkich kart
// ---------------------------------------------------------------------------

const OPEN_SECTIONS_KEY = 'kv-filter-sections-open'
const OPEN_SECTIONS_EVENT = 'kv-filter-sections-change'

function subscribeOpenSections(onChange: () => void) {
  window.addEventListener('storage', onChange)
  window.addEventListener(OPEN_SECTIONS_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(OPEN_SECTIONS_EVENT, onChange)
  }
}

function readOpenSections(): string {
  try {
    return window.localStorage.getItem(OPEN_SECTIONS_KEY) ?? ''
  } catch {
    return ''
  }
}

function toggleOpenSection(id: string) {
  const current = new Set(readOpenSections().split(',').filter(Boolean))
  if (current.has(id)) current.delete(id)
  else current.add(id)
  try {
    window.localStorage.setItem(OPEN_SECTIONS_KEY, [...current].join(','))
  } catch {
    // Bez localStorage (np. tryb prywatny z blokadą) — sekcja i tak się przełączy w tej karcie.
  }
  window.dispatchEvent(new Event(OPEN_SECTIONS_EVENT))
}

// Serwer i pierwsze renderowanie: wszystko zwinięte (bez rozjazdu przy hydratacji), potem stan z przeglądarki.
function useOpenSections(): Set<string> {
  const raw = useSyncExternalStore(subscribeOpenSections, readOpenSections, () => '')
  return useMemo(() => new Set(raw.split(',').filter(Boolean)), [raw])
}

// ---------------------------------------------------------------------------
// Sekcja panelu filtrów
// ---------------------------------------------------------------------------

// Sekcja panelu: jednolinijkowy nagłówek (tytuł + podsumowanie wyboru — pełne w dymku; klik rozwija / zwija część
// `children`; „×” przy działającym filtrze czyści sekcję), pod nim `primary` zawsze widoczne. `forceOpen` — w części
// rozwijanej działa filtr: sekcja otwarta i nie da się jej zwinąć. `disabledReason` — sekcja nie działa na tej karcie
// / zakładce: wyszarzona, powód w dymku. Nagłówek ma stałą wysokość, więc zmiana filtra niczego nie przesuwa.
// `pinned` — zawsze widoczne i zawsze czynne (także w wyszarzonej sekcji), nad resztą: nie filtr (Okres — „Oznacz dekady
// kolorem”, które działa też w zakładce Kadencje Trenerów, gdzie filtr okresu nie działa).
export function FilterPanelSection({
  id,
  title,
  summary,
  active = false,
  onClear,
  pinned,
  primary,
  children,
  forceOpen = false,
  disabledReason,
}: {
  id: string
  title: string
  // Podsumowanie wyboru — puste, gdy nic nie działa (bez „wszystkie” / „wszyscy”).
  summary: string
  // Czy w sekcji działa jakiś filtr (podsumowanie na zielono, „×” w nagłówku).
  active?: boolean
  // Wyłącza wszystkie filtry sekcji („×” w nagłówku).
  onClear?: () => void
  pinned?: ReactNode
  primary?: ReactNode
  children?: ReactNode
  forceOpen?: boolean
  disabledReason?: string
}) {
  const openSections = useOpenSections()
  const collapsible = Boolean(children) && !forceOpen && !disabledReason
  const open = Boolean(children) && (forceOpen || (!disabledReason && openSections.has(id)))
  const summaryText = disabledReason ? 'nie dotyczy' : summary
  // Pełne podsumowanie w dymku — tylko przy działającym filtrze (wtedy bywa długie i ucięte).
  const fullSummary = active && !disabledReason ? `${title}: ${summaryText}` : undefined
  const summaryClass = disabledReason
    ? 'text-[var(--kv-text-subtle)]'
    : active
      ? 'text-[var(--kv-green-bright)]'
      : 'text-[var(--kv-text-muted)]'
  const label = (
    <>
      <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
      {summaryText ? <span className={`min-w-0 truncate text-[12px] font-semibold ${summaryClass}`}>· {summaryText}</span> : null}
    </>
  )
  return (
    <div
      role="group"
      aria-label={title}
      className="rounded-xl border border-[var(--kv-row-border)] bg-[var(--kv-chip-bg)] px-2.5 py-2"
      aria-disabled={disabledReason ? true : undefined}
      {...infoTooltip(disabledReason, undefined, null)}
    >
      <div className="flex h-5 min-w-0 items-center gap-1">
        {collapsible ? (
          <button
            type="button"
            onClick={() => toggleOpenSection(id)}
            aria-expanded={open}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
            data-tooltip={fullSummary}
          >
            {label}
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-1.5" data-tooltip={fullSummary}>{label}</div>
        )}
        {active && onClear && !disabledReason ? (
          <button
            type="button"
            onClick={onClear}
            aria-label={`Wyłącz filtry: ${title}`}
            data-tooltip="Wyłącz filtry tej sekcji"
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[var(--kv-text-muted)] transition-colors hover:bg-[var(--kv-row-bg-hover)] hover:text-[var(--kv-text)]"
          >
            <span aria-hidden className="text-[15px] font-bold leading-none">×</span>
          </button>
        ) : null}
        {/* „Rozwiń” / „Zwiń” zielonym tekstem (kolor odnośników) zamiast strzałki — 2026-12-03. Stała szerokość — nagłówek
            nie przeskakuje przy zmianie napisu. */}
        {collapsible ? (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            onClick={() => toggleOpenSection(id)}
            className="inline-flex h-5 w-[3.25rem] shrink-0 items-center justify-end text-[12px] font-semibold text-[var(--kv-green-bright)] hover:underline"
          >
            {open ? 'Zwiń' : 'Rozwiń'}
          </button>
        ) : null}
      </div>
      {pinned ? <div className="mt-1.5">{pinned}</div> : null}
      {primary || open ? (
        <div inert={Boolean(disabledReason)} className={`mt-1.5 space-y-1.5 ${disabledReason ? 'opacity-45' : ''}`}>
          {primary}
          {open ? children : null}
        </div>
      ) : null}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Aktywne filtry dla paska karty (zielone pigułki z „×”)
// ---------------------------------------------------------------------------

export type KvActiveFilterChip = { key: string; label: string; onRemove: () => void }

// Wyszukiwanie + filtry meczów jako pigułki; karta dokłada swoje (np. status, kraj sędziego).
export function activeFilterChips(
  state: MatchFilterState,
  options: MatchFilterOptions,
  onChange: (patch: Partial<MatchFilterState>) => void,
  search?: { q: string; onClear: () => void }
): KvActiveFilterChip[] {
  const chips: KvActiveFilterChip[] = []
  const q = search?.q.trim()
  if (q && search) chips.push({ key: 'q', label: `„${q}”`, onRemove: search.onClear })
  for (const filter of activeMatchFilters(state, options)) {
    chips.push({ key: filter.key, label: filter.label, onRemove: () => onChange(filter.clear) })
  }
  return chips
}

// ---------------------------------------------------------------------------
// Panel filtrów meczów
// ---------------------------------------------------------------------------

// Konfederacje w dwóch rzędach po trzy (pełne nazwy w dymkach).
const FEDERATION_ROWS = [FEDERATION_OPTIONS.slice(0, 3), FEDERATION_OPTIONS.slice(3)]

// Wspólne sekcje (zawsze w tej kolejności): Okres, Rozgrywki, Rywal, Miejsce rozegrania meczu; sekcje karty
// (np. status zawodników, kraj sędziego) — `extraSections`, zawsze na końcu.
export function MatchFiltersPanel({
  state,
  options,
  onChange,
  onVenueSelect,
  periodTitle = 'Okres',
  periodPinned,
  opponentTitle = 'Rywal',
  extraSections,
  disabled,
  venueTypeDisabled,
}: {
  state: MatchFilterState
  options: MatchFilterOptions
  onChange: (patch: Partial<MatchFilterState>) => void
  onVenueSelect: (level: VenueLevel, id: string | null) => void
  periodTitle?: string
  // Zawsze widoczna i czynna część sekcji Okres (karty osób: pole „Oznacz dekady kolorem”, KadraV2Decades.tsx) — nie
  // filtr: nie zmienia podsumowania sekcji, działa także przy wyszarzonym okresie.
  periodPinned?: ReactNode
  // Tytuł sekcji rywala: „Rywal” (perspektywa Polski), „Reprezentacja” (tryb Rywale — kraj pokazanych osób).
  opponentTitle?: string
  extraSections?: ReactNode
  disabled?: DisabledMatchFilters
  // Tylko przyciski Dom / Wyjazd / Neutralny nieaktywne (powód w dymku) — kraj, miasto i stadion działają. Np. Mecze →
  // Frekwencja → „Dom / wyjazd”: widok sam dzieli mecze według miejsca. Wybór zostaje w adresie (świeci przygaszony),
  // ale nie zawęża meczów — karta podaje filtry bez niego (podsumowanie sekcji też go pomija).
  venueTypeDisabled?: string
}) {
  const active = activeMatchFilters(venueTypeDisabled ? { ...state, venue: [] } : state, options)
  const summary = (section: MatchFilterSectionId) =>
    active.filter((filter) => filter.section === section).map((filter) => filter.label).join(', ')
  const sectionActive = (section: MatchFilterSectionId) => active.some((filter) => filter.section === section)
  // Filtry z części rozwijanej (włączone = sekcja otwarta).
  const narrowedCompetitions = competitiveGroupState(state.comp) === 'partial' || state.stage.length > 0
  // Sekcja wyszarzona, gdy którykolwiek z jej filtrów jest nieaktywny na tej karcie / zakładce.
  const periodDisabled = disabled?.from ?? disabled?.to
  const competitionDisabled = disabled?.comp ?? disabled?.stage
  const opponentDisabled = disabled?.opp ?? disabled?.conf
  const venueDisabled = disabled?.venue ?? disabled?.vcountry ?? disabled?.vcity ?? disabled?.vstadium

  return (
    <>
      <FilterPanelSection
        id="period"
        title={periodTitle}
        summary={summary('period')}
        active={sectionActive('period')}
        onClear={() => onChange({ from: '', to: '' })}
        forceOpen={Boolean(state.from || state.to)}
        disabledReason={periodDisabled}
        pinned={periodPinned}
      >
        <div className="flex items-center gap-1.5">
          <select aria-label="Rok od" value={state.from} onChange={(event) => onChange({ from: event.target.value })} className={FILTER_SELECT_CLASS}>
            <option value="">od</option>
            {options.years.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
          <span className="text-[var(--kv-text-subtle)]">–</span>
          <select aria-label="Rok do" value={state.to} onChange={(event) => onChange({ to: event.target.value })} className={FILTER_SELECT_CLASS}>
            <option value="">do</option>
            {options.years.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
        </div>
      </FilterPanelSection>

      <FilterPanelSection
        id="competition"
        title="Rozgrywki"
        summary={summary('competition')}
        active={sectionActive('competition')}
        onClear={() => onChange({ comp: [], stage: [] })}
        forceOpen={narrowedCompetitions}
        disabledReason={competitionDisabled}
        primary={
          // Dwa poziomy: „O stawkę” (wszystko poza towarzyskimi) z zawężeniem do MŚ / ME / LN poniżej, oraz „Towarzyskie”.
          <div className="flex gap-1">
            <FilterChip
              grow
              title="Mecze o stawkę — wszystkie poza towarzyskimi (także turnieje olimpijskie, bez osobnego przycisku)"
              active={competitiveGroupState(state.comp) === 'all'}
              partial={competitiveGroupState(state.comp) === 'partial'}
              onClick={() => onChange({ comp: toggleCompetitiveGroup(state.comp) })}
            >
              O stawkę
            </FilterChip>
            <FilterChip
              grow
              title="Mecze towarzyskie"
              active={isCompetitionSelected(state.comp, 'FRIENDLY')}
              onClick={() => onChange({ comp: toggleCompetition(state.comp, 'FRIENDLY') })}
            >
              Towarzyskie
            </FilterChip>
          </div>
        }
      >
        <div className="flex items-center gap-1 pl-2">
          <span aria-hidden className="pr-0.5 text-[12px] text-[var(--kv-text-subtle)]">↳</span>
          {COMPETITIVE_OPTIONS.map((competition) => (
            <FilterChip
              key={competition.key}
              grow
              title={`${competition.title} (zawężenie meczów o stawkę)`}
              active={isCompetitionSelected(state.comp, competition.key)}
              onClick={() => onChange({ comp: toggleCompetition(state.comp, competition.key) })}
            >
              {competition.label}
            </FilterChip>
          ))}
        </div>
        <div className="space-y-1">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Etap</span>
          <div className="flex gap-1">
            {STAGE_OPTIONS.map((stage) => (
              <FilterChip key={stage.key} grow title={stage.title} active={state.stage.includes(stage.key)} onClick={() => onChange({ stage: toggleIn(state.stage, stage.key) })}>
                {stage.label}
              </FilterChip>
            ))}
          </div>
        </div>
      </FilterPanelSection>

      {/* Rywal Polski: kraj (z poprzednikami, np. Rosja = także ZSRR) i jego konfederacja w dniu meczu. */}
      <FilterPanelSection
        id="opponent"
        title={opponentTitle}
        summary={summary('opponent')}
        active={sectionActive('opponent')}
        onClear={() => onChange({ opp: null, conf: [] })}
        forceOpen={state.conf.length > 0}
        disabledReason={opponentDisabled}
        primary={
          <FilterSelect ariaLabel="Reprezentacja rywala" value={state.opp} onChange={(opp) => onChange({ opp })} placeholder="Reprezentacja: wszystkie" options={options.opponents} />
        }
      >
        {FEDERATION_ROWS.map((row) => (
          <div key={row[0].key} className="flex gap-1">
            {row.map((federation) => (
              <FilterChip
                key={federation.key}
                grow
                title={`${federation.title} (${federation.region}) — przynależność rywala w dniu meczu`}
                active={state.conf.includes(federation.key)}
                onClick={() => onChange({ conf: toggleFederation(state.conf, federation.key) })}
              >
                {federation.key}
              </FilterChip>
            ))}
          </div>
        ))}
      </FilterPanelSection>

      <FilterPanelSection
        id="venue"
        title="Miejsce rozegrania meczu"
        summary={summary('venue')}
        active={sectionActive('venue')}
        onClear={() => onChange({ venue: [], vcountry: null, vcity: null, vstadium: null })}
        forceOpen={Boolean(state.vcountry || state.vcity || state.vstadium)}
        disabledReason={venueDisabled}
        primary={
          // Dymek na zewnętrznym bloku — wnętrze `inert` nie przyjmuje wskazania.
          <div {...infoTooltip(venueTypeDisabled, undefined, null)}>
            <div inert={Boolean(venueTypeDisabled)} className={`flex gap-1 ${venueTypeDisabled ? 'opacity-45' : ''}`}>
              {VENUE_OPTIONS.map((venue) => (
                <FilterChip key={venue.key} grow active={state.venue.includes(venue.key)} onClick={() => onChange({ venue: toggleIn(state.venue, venue.key) })}>
                  {venue.label}
                </FilterChip>
              ))}
            </div>
          </div>
        }
      >
        <FilterSelect ariaLabel="Kraj" value={state.vcountry} onChange={(id) => onVenueSelect('country', id)} placeholder="Kraj: wszystkie" options={options.countries} />
        <FilterSelect ariaLabel="Miasto" value={state.vcity} onChange={(id) => onVenueSelect('city', id)} placeholder="Miasto: wszystkie" options={options.cities} />
        <FilterSelect ariaLabel="Stadion" value={state.vstadium} onChange={(id) => onVenueSelect('stadium', id)} placeholder="Stadion: wszystkie" options={options.stadiums} />
      </FilterPanelSection>

      {extraSections}
    </>
  )
}
