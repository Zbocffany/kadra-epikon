import AdminSelectField from '@/components/admin/AdminSelectField'
import { createCityInline } from '@/app/admin/cities/actions'
import type { AdminCountryOption } from '@/lib/db/cities'
import type { AdminFederation } from '@/lib/db/countries'
import CityCountryHistoryFields from './CityCountryHistoryFields'
import { STADIUM_SHORT_NAME_MAX } from '@/lib/stadiums/stadiumName'

type InlineOption = {
  id: string
  label: string
}

type InlineCreatedOption = {
  id: string
  label?: string
}

type CreateCityInlineFormProps = {
  scope: string
  countries: AdminCountryOption[]
  federations: AdminFederation[]
  onCountryOptionCreated?: (option: InlineCreatedOption) => void
  /** Import z pliku: nazwa, kraj i województwo nowego miasta wpisane wstępnie (2026-12-03); link z sekcji [MIASTA] —
   *  współrzędne z Wikidata przy zapisie (2026-12-30). */
  prefill?: { name?: string | null; countryId?: string | null; voivodeship?: string | null; link?: string | null }
}

export function renderCreateCityInlineForm({
  scope,
  countries,
  federations,
  onCountryOptionCreated,
  prefill,
}: CreateCityInlineFormProps) {
  return (
    <div className="space-y-3">
      {prefill?.link ? <input type="hidden" name="wiki_link" value={prefill.link} /> : null}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${scope}_city_name`} className="text-xs text-neutral-400">
          Nazwa miasta
        </label>
        <input
          id={`${scope}_city_name`}
          name="city_name"
          type="text"
          required
          defaultValue={prefill?.name ?? ''}
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        />
      </div>

      <CityCountryHistoryFields
        scope={scope}
        countries={countries}
        federations={federations}
        onCountryOptionCreated={onCountryOptionCreated}
        initialCountryId={prefill?.countryId ?? ''}
        initialVoivodeship={prefill?.voivodeship ?? ''}
      />
    </div>
  )
}

type CreateClubInlineFormProps = {
  scope: string
  cityOptions: InlineOption[]
  countries: AdminCountryOption[]
  federations: AdminFederation[]
  onCityOptionCreated?: (option: InlineCreatedOption) => void
  onCountryOptionCreated?: (option: InlineCreatedOption) => void
}

export function renderCreateClubInlineForm({
  scope,
  cityOptions,
  countries,
  federations,
  onCityOptionCreated,
  onCountryOptionCreated,
}: CreateClubInlineFormProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${scope}_club_name`} className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
          Nazwa klubu
        </label>
        <input
          id={`${scope}_club_name`}
          name="name"
          type="text"
          required
          className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
        />
      </div>

      <AdminSelectField
        name="club_city_id"
        label="Miasto klubu (opcjonalnie)"
        required={false}
        emptyOptionLabel="— brak —"
        options={cityOptions}
        displayKey="label"
        placeholder="Wpisz, aby filtrować miasta..."
        addButtonLabel="+ Dodaj miasto"
        addDialogTitle="Nowe miasto"
        emptyResultsMessage="Brak wyników - możesz dodać nowe miasto poniżej."
        createAction={createCityInline}
        onOptionCreated={onCityOptionCreated}
        inlineForm={renderCreateCityInlineForm({
          scope: `${scope}_club`,
          countries,
          federations,
          onCountryOptionCreated,
        })}
      />
    </div>
  )
}

type CreateStadiumInlineFormProps = {
  scope: string
  cityOptions: InlineOption[]
  countries: AdminCountryOption[]
  federations: AdminFederation[]
  onSelectedCityIdChange?: (cityId: string) => void
  onCityOptionCreated?: (option: InlineCreatedOption) => void
  onCountryOptionCreated?: (option: InlineCreatedOption) => void
}

export function renderCreateStadiumInlineForm({
  scope,
  cityOptions,
  countries,
  federations,
  onSelectedCityIdChange,
  onCityOptionCreated,
  onCountryOptionCreated,
}: CreateStadiumInlineFormProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${scope}_stadium_name`} className="text-xs text-neutral-400">
          Nazwa stadionu
        </label>
        <input
          id={`${scope}_stadium_name`}
          name="name"
          type="text"
          required
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        />
        <p className="text-xs text-neutral-500">Obecna nazwa, bez nazwy sponsora.</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${scope}_stadium_short_name`} className="text-xs text-neutral-400">
          Krótka nazwa (wymagana, gdy nazwa ma ponad {STADIUM_SHORT_NAME_MAX} znaków)
        </label>
        <input
          id={`${scope}_stadium_short_name`}
          name="short_name"
          type="text"
          maxLength={STADIUM_SHORT_NAME_MAX}
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        />
      </div>

      <AdminSelectField
        name="stadium_city_id"
        label="Miasto"
        required
        options={cityOptions}
        displayKey="label"
        placeholder="Wpisz, aby filtrować miasta..."
        addButtonLabel="Dodaj miasto"
        addDialogTitle="Nowe miasto"
        emptyResultsMessage="Brak wyników - możesz dodać nowe miasto poniżej."
        createAction={createCityInline}
        onSelectedIdChange={onSelectedCityIdChange}
        onOptionCreated={onCityOptionCreated}
        inlineForm={renderCreateCityInlineForm({
          scope: `${scope}_stadium`,
          countries,
          federations,
          onCountryOptionCreated,
        })}
      />
    </div>
  )
}
