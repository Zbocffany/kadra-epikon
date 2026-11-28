'use client'

// Lewy panel filtrów kart Kadra V2: drobne kontrolki + gotowy panel filtrów meczów
// (okres, rozgrywki, etap, miejsce, reprezentacja) działający na wspólnym silniku z lib/public/filters.

import type { ReactNode } from 'react'
import { infoTooltip } from '@/components/kadra-v2/KadraV2Tooltip'
import {
  COMPETITIVE_OPTIONS,
  competitiveGroupState,
  FEDERATION_OPTIONS,
  isCompetitionSelected,
  STAGE_OPTIONS,
  toggleCompetition,
  toggleCompetitiveGroup,
  toggleFederation,
  VENUE_OPTIONS,
  type MatchFilterOptions,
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

// Konfederacje w dwóch rzędach po trzy (pełne nazwy w dymkach).
const FEDERATION_ROWS = [FEDERATION_OPTIONS.slice(0, 3), FEDERATION_OPTIONS.slice(3)]

// Standardowe grupy filtrów meczów. Karta dokłada swoje grupy w `afterPeriod`
// (np. status zawodników) i decyduje, czy pokazać wybór reprezentacji (`showTeam`).
export function MatchFiltersPanel({
  state,
  options,
  onChange,
  onVenueSelect,
  periodTitle = 'Okres',
  afterPeriod,
  showTeam = false,
}: {
  state: MatchFilterState
  options: MatchFilterOptions
  onChange: (patch: Partial<MatchFilterState>) => void
  onVenueSelect: (level: VenueLevel, id: string | null) => void
  periodTitle?: string
  afterPeriod?: ReactNode
  showTeam?: boolean
}) {
  return (
    <>
      <FilterGroup>
        <FilterSection title={periodTitle}>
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
        </FilterSection>
      </FilterGroup>

      {afterPeriod}

      <FilterGroup>
        <FilterSection title="Rozgrywki">
          {/* Dwa poziomy: „O stawkę” (wszystko poza towarzyskimi) z zawężeniem do MŚ / ME / LN poniżej, oraz „Towarzyskie”. */}
          <div className="flex gap-1">
            <FilterChip
              grow
              title="Mecze o stawkę — wszystkie poza towarzyskimi (także rozgrywki bez osobnego przycisku)"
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
        </FilterSection>
        <FilterSection title="Etap">
          <div className="flex gap-1">
            {STAGE_OPTIONS.map((stage) => (
              <FilterChip key={stage.key} grow active={state.stage.includes(stage.key)} onClick={() => onChange({ stage: toggleIn(state.stage, stage.key) })}>
                {stage.label}
              </FilterChip>
            ))}
          </div>
        </FilterSection>
      </FilterGroup>

      <FilterGroup>
        <FilterSection title="Miejsce rozegrania meczu">
          <div className="flex gap-1">
            {VENUE_OPTIONS.map((venue) => (
              <FilterChip key={venue.key} grow active={state.venue.includes(venue.key)} onClick={() => onChange({ venue: toggleIn(state.venue, venue.key) })}>
                {venue.label}
              </FilterChip>
            ))}
          </div>
          <FilterSelect ariaLabel="Kraj" value={state.vcountry} onChange={(id) => onVenueSelect('country', id)} placeholder="Kraj: wszystkie" options={options.countries} />
          <FilterSelect ariaLabel="Miasto" value={state.vcity} onChange={(id) => onVenueSelect('city', id)} placeholder="Miasto: wszystkie" options={options.cities} />
          <FilterSelect ariaLabel="Stadion" value={state.vstadium} onChange={(id) => onVenueSelect('stadium', id)} placeholder="Stadion: wszystkie" options={options.stadiums} />
        </FilterSection>
      </FilterGroup>

      <FilterGroup>
        {/* Rywal Polski: konfederacja z dnia meczu (np. Australia do 2005 w OFC). */}
        <FilterSection title="Konfederacja rywala">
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
        </FilterSection>
        {showTeam ? (
          <FilterSection title="Reprezentacja">
            <FilterSelect ariaLabel="Reprezentacja" value={state.team} onChange={(team) => onChange({ team })} placeholder="Wszystkie" options={options.teams} />
          </FilterSection>
        ) : null}
      </FilterGroup>
    </>
  )
}
