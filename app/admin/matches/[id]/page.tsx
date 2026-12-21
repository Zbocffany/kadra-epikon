import Link from 'next/link'
import type { ReactNode } from 'react'
import MatchCoachesForm from './MatchCoachesForm'
import type { MatchEventPersonOption } from './MatchEventsForm'
import MatchSquadForm from './MatchSquadForm'
import MatchEventsForm from './MatchEventsForm'
import EditMatchFormWrapper from './EditMatchFormWrapper'
import EditMatchLocationFields from './EditMatchLocationFields'
import MatchEditFormShell from './MatchEditFormShell'
import MatchImportDialog from './MatchImportDialog'
import RefereePersonField from './RefereePersonField'
import ConfirmSubmitButton from '@/components/admin/ConfirmSubmitButton'
import AdminSelectField from '@/components/admin/AdminSelectField'
import MatchReadOnlyPage from '@/components/matches/MatchReadOnlyPage'
import { Icon, type AppIconName } from '@/components/icons'
import { deleteMatch } from '../actions'
import { createClubInline } from '@/app/admin/clubs/actions'
import { getMatchStatusLabel, MATCH_STATUS_OPTIONS } from '../matchStatusLabels'
import { getResultTypeLabel, RESULT_TYPE_OPTIONS } from '../resultTypeLabels'
import { compareByPlayerPosition } from '../playerPositionSort'
import { renderCreateClubInlineForm } from '../inlineCreateForms'
import { formatCityWithFifa } from '@/lib/utils/cityLabel'
import { getDisplayScore } from '../scoreCalculation'
import {
  DetailsPageContainer,
  DetailsPageHeader,
} from '@/components/admin/DetailsPageLayout'
import {
  type AdminMatchEvent,
  type AdminMatchDetails,
  type AdminMatchParticipant,
  type AdminMatchParticipantPersonOption,
  type AdminTeamOption,
  type PlayerPosition,
  getTeamCountryIdMap,
} from '@/lib/db/matches'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import { type AdminPersonBirthCityOption } from '@/lib/db/people'
import { type AdminCountryOption } from '@/lib/db/cities'
import { type AdminFederation } from '@/lib/db/countries'
import type { DetailPageParams, DetailPageSearchParams } from '@/lib/types/admin'
import { loadAdminMatchPageData } from './_data'
import { compareEventsChronologically, formatEventMinute } from '@/lib/matches/eventMinute'

type Params = DetailPageParams
type SearchParams = DetailPageSearchParams

const EDITORIAL_STATUS_OPTIONS = [
  { value: 'DRAFT', label: 'DRAFT' },
  { value: 'PARTIAL', label: 'PARTIAL' },
  { value: 'COMPLETE', label: 'COMPLETE' },
  { value: 'VERIFIED', label: 'VERIFIED' },
] as const

function formatDate(dateStr: string) {
  const [year, month, day] = dateStr.split('-')
  return `${day}.${month}.${year}`
}

function MatchDetailCard({
  label,
  children,
  spanTwo = false,
}: {
  label: string
  children: ReactNode
  spanTwo?: boolean
}) {
  return (
    <div className={`rounded-lg border border-neutral-800 bg-neutral-900/60 p-4 ${spanTwo ? 'sm:col-span-2' : ''}`}>
      <p className="text-xs uppercase tracking-wide text-neutral-500">{label}</p>
      <div className="mt-2">{children}</div>
    </div>
  )
}

function getPlayerPositionLabel(playerPosition: PlayerPosition | null) {
  switch (playerPosition) {
    case 'GOALKEEPER':
      return 'Bramkarz'
    case 'DEFENDER':
      return 'Obrońca'
    case 'MIDFIELDER':
      return 'Pomocnik'
    case 'ATTACKER':
      return 'Napastnik'
    default:
      return null
  }
}

function getSquadEventIconName(eventType: AdminMatchEvent['event_type']): AppIconName | null {
  if (eventType === 'GOAL') return 'goal'
  if (eventType === 'OWN_GOAL') return 'ownGoal'
  if (eventType === 'PENALTY_GOAL' || eventType === 'PENALTY_SHOOTOUT_SCORED') return 'penaltyGoal'
  if (eventType === 'PENALTY_SHOOTOUT_MISSED' || eventType === 'MATCH_PENALTY_MISSED') return 'missedPenalty'
  if (eventType === 'PENALTY_SHOOTOUT_SAVED' || eventType === 'MATCH_PENALTY_SAVED') return 'savedPenalty'
  if (eventType === 'YELLOW_CARD') return 'yellowCard'
  if (eventType === 'SECOND_YELLOW_CARD') return 'secondYellowCard'
  if (eventType === 'RED_CARD') return 'redCard'
  if (eventType === 'SUBSTITUTION') return 'substitution'
  return null
}

function MatchStatusBadge({ status }: { status: AdminMatchDetails['match_status'] }) {
  const styles: Record<string, string> = {
    SCHEDULED: 'bg-indigo-900/50 text-indigo-300 ring-indigo-700',
    FINISHED: 'bg-neutral-800 text-neutral-300 ring-neutral-700',
    ABANDONED: 'bg-orange-900/50 text-orange-300 ring-orange-700',
    CANCELLED: 'bg-red-900/50 text-red-300 ring-red-700',
  }
  const cls = styles[status] ?? 'bg-neutral-800 text-neutral-400 ring-neutral-700'
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}>
      {getMatchStatusLabel(status)}
    </span>
  )
}

function EditorialStatusBadge({ status }: { status: AdminMatchDetails['editorial_status'] }) {
  const styles: Record<string, string> = {
    DRAFT: 'bg-neutral-800 text-neutral-400 ring-neutral-600',
    PARTIAL: 'bg-amber-900/50 text-amber-300 ring-amber-700',
    COMPLETE: 'bg-blue-900/50 text-blue-300 ring-blue-700',
    VERIFIED: 'bg-emerald-900/50 text-emerald-300 ring-emerald-700',
  }
  const cls = styles[status] ?? 'bg-neutral-800 text-neutral-400 ring-neutral-600'
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}>
      {status}
    </span>
  )
}

function ResultTypeBadge({ resultType }: { resultType: AdminMatchDetails['result_type'] }) {
  const styles: Record<string, string> = {
    REGULAR: 'bg-neutral-800 text-neutral-300 ring-neutral-700',
    EXTRA_TIME: 'bg-blue-900/50 text-blue-300 ring-blue-700',
    PENALTIES: 'bg-amber-900/50 text-amber-300 ring-amber-700',
    WALKOVER: 'bg-orange-900/50 text-orange-300 ring-orange-700',
  }

  if (!resultType) {
    return (
      <span className="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset bg-neutral-800 text-neutral-500 ring-neutral-700">
        Brak danych
      </span>
    )
  }

  const cls = styles[resultType] ?? 'bg-neutral-800 text-neutral-300 ring-neutral-700'
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}>
      {getResultTypeLabel(resultType)}
    </span>
  )
}

function PositionBadge({ position }: { position: PlayerPosition | null }) {
  const label = getPlayerPositionLabel(position)
  const letter = label?.[0] ?? '–'

  const letterColorByPosition: Partial<Record<PlayerPosition, string>> = {
    GOALKEEPER: 'text-orange-300',
    DEFENDER: 'text-rose-300',
    MIDFIELDER: 'text-sky-300',
    ATTACKER: 'text-lime-300',
  }

  const letterClass = position ? (letterColorByPosition[position] ?? 'text-neutral-100') : 'text-neutral-100'

  return (
    <span
      className={`relative inline-flex h-5 w-5 items-center justify-center overflow-hidden rounded-full border border-neutral-300 bg-black ring-1 ring-neutral-700/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),inset_0_-1px_1px_rgba(0,0,0,0.9),0_0_0_1px_rgba(255,255,255,0.08),0_2px_4px_rgba(0,0,0,0.9),0_6px_10px_rgba(0,0,0,0.45)] ${letterClass}`}
      title={label ?? undefined}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.58)_0%,rgba(255,255,255,0.2)_30%,rgba(255,255,255,0)_58%),linear-gradient(130deg,rgba(255,255,255,0.28)_0%,rgba(255,255,255,0)_50%)]"
      />
      <span className="absolute inset-0 z-10 flex items-center justify-center text-[11px] font-black leading-none [text-shadow:0_1px_1px_rgba(0,0,0,0.9)]">
        {letter}
      </span>
    </span>
  )
}

function MatchTeamParticipantsView({
  participants,
  events,
}: {
  participants: AdminMatchParticipant[]
  events: AdminMatchEvent[]
}) {
  const sortByPos = (a: AdminMatchParticipant, b: AdminMatchParticipant) =>
    compareByPlayerPosition(a, b, (player) => player.player_position)

  const starters = participants.filter((p) => p.role === 'PLAYER' && (p.squad_role === 'STARTING' || (p.squad_role === null && p.is_starting === true))).sort(sortByPos)
  const bench = participants.filter((p) => p.role === 'PLAYER' && (p.squad_role === 'BENCH' || (p.squad_role === null && p.is_starting === false))).sort(sortByPos)
  const calledUp = participants.filter((p) => p.role === 'PLAYER' && p.squad_role === 'CALLED_UP').sort(sortByPos)
  const coaches = participants.filter((p) => p.role === 'COACH')
  const captain = participants.find((p) => p.role === 'PLAYER' && p.is_captain) ?? null
  const hasPlayers = starters.length > 0 || bench.length > 0 || calledUp.length > 0

  type PlayerEventIcon = { iconName: AppIconName; minute: string | null; minuteLeft: boolean }

  const personEventIcons = new Map<string, PlayerEventIcon[]>()
  const orderedEvents = [...events].sort(compareEventsChronologically)

  const appendIcon = (personId: string | null, iconName: AppIconName, minute: string | null = null, minuteLeft = false) => {
    if (!personId) return
    const entry: PlayerEventIcon = { iconName, minute, minuteLeft }
    const existing = personEventIcons.get(personId)
    if (existing) {
      existing.push(entry)
      return
    }
    personEventIcons.set(personId, [entry])
  }

  for (const event of orderedEvents) {
    const iconName = getSquadEventIconName(event.event_type)
    const minute = event.event_type === 'SUBSTITUTION' ? formatEventMinute(event) : null
    if (iconName) {
      appendIcon(event.primary_person_id, iconName, minute, false)
    }

    if (event.secondary_person_id) {
      if (event.event_type === 'GOAL' || event.event_type === 'OWN_GOAL') {
        appendIcon(event.secondary_person_id, 'assist')
      } else if (iconName) {
        appendIcon(event.secondary_person_id, iconName, minute, true)
      }
    }
  }

  function renderPlayerNameWithIcons(player: AdminMatchParticipant, textClassName: string) {
    const icons = personEventIcons.get(player.person_id) ?? []

    return (
      <div className="flex items-center">
        {player.person_id ? (
          <SmartPrefetchLink
            href={`/people/${player.person_id}`}
            className={`group min-w-0 truncate ${textClassName} flex items-center`}
            style={{ textDecoration: 'none' }}
          >
            <span>{player.person_name}</span>
            <span aria-hidden className="ml-1 text-[10px] text-neutral-500 opacity-0 transition-opacity group-hover:opacity-100">↗</span>
          </SmartPrefetchLink>
        ) : (
          <span className={`min-w-0 truncate ${textClassName}`}>{player.person_name}</span>
        )}
        {player.is_captain ? (
          <span
            aria-label="Kapitan"
            title="Kapitan"
            className="ml-1.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-emerald-100/80 bg-emerald-950/90 text-[9px] font-black uppercase leading-none text-emerald-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_2px_4px_rgba(0,0,0,0.45)]"
          >
            C
          </span>
        ) : null}
        {icons.length > 0 ? (
          <span className="inline-flex shrink-0 items-center">
            <span aria-hidden>{'\u00A0'.repeat(5)}</span>
            <span className="inline-flex items-center gap-1.5 text-neutral-300">
              {icons.map(({ iconName, minute, minuteLeft }, index) => (
                <span key={`${player.id}-${iconName}-${index}`} className="inline-flex items-center gap-0.5">
                  {minute && minuteLeft ? (
                    <span className="text-[10px] font-semibold leading-none text-neutral-400">{minute}</span>
                  ) : null}
                  <Icon
                    name={iconName}
                    className="h-4 w-4 shrink-0"
                  />
                  {minute && !minuteLeft ? (
                    <span className="text-[10px] font-semibold leading-none text-neutral-400">{minute}</span>
                  ) : null}
                </span>
              ))}
            </span>
          </span>
        ) : null}
      </div>
    )
  }

  return (
    <div className="mt-4 space-y-4">
      {hasPlayers ? (
        <div className="overflow-hidden rounded-lg border border-neutral-800">
          <table className="w-full table-fixed">
            <colgroup>
              <col className="w-8" />
              <col className="w-8" />
              <col />
            </colgroup>
            <tbody>
              {starters.map((player, index) => (
                <tr key={player.id}>
                  <td className="bg-neutral-950 px-3 py-1.5 text-sm text-neutral-500">{index + 1}</td>
                  <td className="bg-neutral-950 py-1.5 pl-0 pr-2">
                    <PositionBadge position={player.player_position} />
                  </td>
                  <td className="bg-neutral-950 px-3 py-1.5 text-sm">{renderPlayerNameWithIcons(player, 'text-neutral-100')}</td>
                </tr>
              ))}
              {bench.length > 0 && (
                <tr>
                  <td colSpan={3} className="bg-neutral-950 px-3 py-2.5 text-xs font-semibold uppercase tracking-widest text-neutral-500">
                    Ławka rezerwowych
                  </td>
                </tr>
              )}
              {bench.map((player, index) => (
                <tr key={player.id}>
                  <td className="bg-neutral-900/40 px-3 py-1.5 text-sm text-neutral-600">{starters.length + index + 1}</td>
                  <td className="bg-neutral-900/40 py-1.5 pl-0 pr-2">
                    <PositionBadge position={player.player_position} />
                  </td>
                  <td className="bg-neutral-900/40 px-3 py-1.5 text-sm">{renderPlayerNameWithIcons(player, 'text-neutral-300')}</td>
                </tr>
              ))}
              {calledUp.length > 0 && (
                <tr>
                  <td colSpan={3} className="bg-neutral-950 px-3 py-2.5 text-xs font-semibold uppercase tracking-widest text-neutral-500">
                    Pozostali powołani
                  </td>
                </tr>
              )}
              {calledUp.map((player, index) => (
                <tr key={player.id}>
                  <td className="bg-neutral-900/20 px-3 py-1.5 text-sm text-neutral-600">{starters.length + bench.length + index + 1}</td>
                  <td className="bg-neutral-900/20 py-1.5 pl-0 pr-2">
                    <PositionBadge position={player.player_position} />
                  </td>
                  <td className="bg-neutral-900/20 px-3 py-1.5 text-sm">{renderPlayerNameWithIcons(player, 'text-neutral-400')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-neutral-500">Brak zawodników.</p>
      )}

      {coaches.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">Sztab</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {coaches.map((coach) => (
              <li key={coach.id} className="inline-flex w-fit rounded-lg border border-neutral-800 bg-neutral-900/60 px-3 py-2 text-sm font-semibold text-neutral-200">
                {coach.person_name}
                {coach.country_code && <span className="font-semibold text-neutral-200">{'\u00A0'}({coach.country_code})</span>}
                {coach.is_substitute_coach ? <span className="font-normal text-neutral-400">{'\u00A0'}\u2014 w zast\u0119pstwie</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      {captain ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">Kapitan</p>
          <div className="mt-2 inline-flex w-fit rounded-lg border border-neutral-800 bg-neutral-900/60 px-3 py-2 text-sm font-semibold text-neutral-200">
            {captain.person_id ? (
              <SmartPrefetchLink href={`/people/${captain.person_id}`} className="hover:underline">
                {captain.person_name}
              </SmartPrefetchLink>
            ) : (
              <span>{captain.person_name}</span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function MatchTeamParticipantsSection({
  namePrefix,
  teamId,
  teamCountryId,
  title,
  participants,
  events,
  people,
  clubTeams,
  latestPlayerClubTeamByPersonId,
  latestPlayerPositionByPersonId,
  isEdit,
  matchDate,
  matchId,
  cities,
  countries,
  federations,
}: {
  namePrefix: string
  /** Drużyna tej strony meczu (kod kraju w wyszukiwarce osób). */
  teamId: string
  /** Kraj tej drużyny — domyślny kraj reprezentowany nowego zawodnika. */
  teamCountryId: string | null
  title: string
  participants: AdminMatchParticipant[]
  events: AdminMatchEvent[]
  people: AdminMatchParticipantPersonOption[]
  clubTeams: AdminTeamOption[]
  latestPlayerClubTeamByPersonId: Record<string, string | null>
  latestPlayerPositionByPersonId: Record<string, PlayerPosition | null>
  isEdit: boolean
  matchDate: string
  matchId: string
  cities: AdminPersonBirthCityOption[]
  countries: AdminCountryOption[]
  federations: AdminFederation[]
}) {
  const players = participants.filter((participant) => participant.role === 'PLAYER')
  const coaches = participants.filter((participant) => participant.role === 'COACH')

  return (
    <section className="rounded-xl border border-neutral-800 bg-neutral-950 p-6">
      <h2 className="text-xl font-semibold text-neutral-100">{title}</h2>

      {isEdit ? (
        <>
          <div className="mt-6">
            <MatchSquadForm
              namePrefix={namePrefix}
              teamId={teamId}
              teamCountryId={teamCountryId}
              people={people}
              players={players}
              initialCaptainPersonId={players.find((player) => player.is_captain)?.person_id ?? ''}
              clubTeams={clubTeams}
              latestPlayerClubTeamByPersonId={latestPlayerClubTeamByPersonId}
              latestPlayerPositionByPersonId={latestPlayerPositionByPersonId}
              matchDate={matchDate}
              matchId={matchId}
              cities={cities}
              countries={countries}
              federations={federations}
            />
          </div>

          <div className="mt-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">Sztab</p>
            <div className="mt-3">
              <MatchCoachesForm
                namePrefix={namePrefix}
                people={people}
                coaches={coaches}
                matchDate={matchDate}
                teamId={teamId}
                cities={cities}
                countries={countries}
                federations={federations}
              />
            </div>
          </div>

          {/* Kapitan jest w formularzu składu (MatchSquadForm) — lista z bieżącego pierwszego składu. */}
        </>
      ) : (
        <MatchTeamParticipantsView participants={participants} events={events} />
      )}
    </section>
  )
}

function MatchEventsSectionEdit({
  matchId,
  events,
  people,
  teams,
}: {
  matchId: string
  events: AdminMatchEvent[]
  people: MatchEventPersonOption[]
  teams: AdminTeamOption[]
}) {
  return (
    <section className="mt-6 rounded-xl border border-neutral-800 bg-neutral-950 p-6">
      <h2 className="text-xl font-semibold text-neutral-100">Zdarzenia meczowe</h2>
      <div className="mt-4">
        <MatchEventsForm
          matchId={matchId}
          events={events}
          people={people}
          teams={teams}
        />
      </div>
    </section>
  )
}

export default async function AdminMatchDetailsPage({
  params,
  searchParams,
}: {
  params: Params
  searchParams: SearchParams
}) {
  const { id } = await params
  const { mode, saved, error } = await searchParams
  const validationErrors = error?.startsWith('VALIDATION_LIST::')
    ? error.replace('VALIDATION_LIST::', '').split('||').map((item) => item.trim()).filter(Boolean)
    : []
  const plainError = validationErrors.length ? null : error

  const {
    match,
    options,
    participants,
    events,
    cities,
    countries,
    federations,
    clubTeams,
    latestPlayerClubTeamByPersonId,
    latestPlayerPositionByPersonId,
    eventPeople,
  } = await loadAdminMatchPageData(id)
  // Kraj drużyn meczu — domyślny kraj reprezentowany nowego zawodnika w składzie („Dodaj osobę”).
  const teamCountryIds = await getTeamCountryIdMap([match.home_team_id, match.away_team_id])

  // Teams are now fetched async via /api/admin/teams/search — only include current match teams for label display
  const teamsWithCurrentMatch = [
    { id: match.home_team_id, label: match.home_team_name },
    { id: match.away_team_id, label: match.away_team_name },
  ]

  const eventTeams = [
    { id: match.home_team_id, label: match.home_team_name },
    { id: match.away_team_id, label: match.away_team_name },
  ]

  const isEdit = mode === 'edit'
  const competitionName =
    options.competitions.find((competition) => competition.id === match.competition_id)?.name
    ?? match.competition_name
  const stadiumName = match.match_stadium_id
    ? (options.stadiums.find((stadium) => stadium.id === match.match_stadium_id)?.label ?? '—')
    : '—'
  const cityName = match.match_city_id
    ? (options.cities.find((city) => city.id === match.match_city_id)?.name ?? '—')
    : '—'
  const hasStadiumName = stadiumName !== '—'
  const hasCityName = cityName !== '—'
  // Avoid repeating city if already present in stadium name
  let stadiumSummary: string | null = null;
  if (hasStadiumName) {
    // Check if cityName is already in stadiumName (case-insensitive, ignore accents)
    const normalize = (str: string) => str.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    if (hasCityName && !normalize(stadiumName).includes(normalize(cityName))) {
      stadiumSummary = `${stadiumName} (${cityName})`;
    } else {
      stadiumSummary = stadiumName;
    }
  } else if (hasCityName) {
    stadiumSummary = cityName;
  } else {
    stadiumSummary = null;
  }

  const fields = isEdit ? (
    <div className="mt-6 grid gap-4 sm:grid-cols-2">
      <MatchDetailCard label="Data">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="match_date" className="text-sm font-medium text-neutral-300">
            DATA MECZU <span className="text-red-400">*</span>
          </label>
          <input
            id="match_date"
            name="match_date"
            type="date"
            required
            defaultValue={match.match_date}
            className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
          />
        </div>
      </MatchDetailCard>

      <MatchDetailCard label="Godzina">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="match_time" className="text-sm font-medium text-neutral-300">
            GODZINA MECZU
          </label>
          <input
            id="match_time"
            name="match_time"
            type="time"
            defaultValue={match.match_time ?? ''}
            className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
          />
        </div>
      </MatchDetailCard>

      <MatchDetailCard label="Rozgrywki">
        <AdminSelectField
          name="competition_id"
          label="Rozgrywki"
          hideLabel
          required
          selectedId={match.competition_id}
          options={options.competitions.map((competition) => ({ id: competition.id, label: competition.name }))}
          displayKey="label"
          placeholder="Wpisz, aby filtrować rozgrywki..."
          emptyResultsMessage="Brak wyników."
          inlineForm={null}
        />
      </MatchDetailCard>

      <MatchDetailCard label="Poziom">
        <AdminSelectField
          name="match_level_id"
          label="Poziom"
          hideLabel
          selectedId={match.match_level_id}
          emptyOptionLabel="— brak —"
          options={options.matchLevels.map((level) => ({ id: level.id, label: level.name }))}
          displayKey="label"
          placeholder="Wpisz, aby filtrować poziom..."
          emptyResultsMessage="Brak wyników."
          inlineForm={null}
        />
      </MatchDetailCard>

      <MatchDetailCard label="Gospodarz">
        <AdminSelectField
          name="home_team_id"
          label="Gospodarz"
          hideLabel
          required
          selectedId={match.home_team_id}
          initialLabel={match.home_team_name}
          options={teamsWithCurrentMatch.map((team) => ({ id: team.id, label: team.label }))}
          fetchUrl="/api/admin/teams/search"
          displayKey="label"
          placeholder="Wpisz nazwę, aby wyszukać gospodarza..."
          addButtonLabel="Dodaj klub"
          addDialogTitle="Nowy klub"
          emptyResultsMessage="Brak wyników - możesz dodać nowy klub poniżej."
          createAction={createClubInline}
          inlineForm={renderCreateClubInlineForm({
            scope: 'inline_edit_home',
            cityOptions: options.cities.map((city) => ({ id: city.id, label: formatCityWithFifa(city.name, city.current_country_fifa_code) })),
            countries,
            federations,
          })}
        />
      </MatchDetailCard>

      <MatchDetailCard label="Gość">
        <AdminSelectField
          name="away_team_id"
          label="Gość"
          hideLabel
          required
          selectedId={match.away_team_id}
          initialLabel={match.away_team_name}
          options={teamsWithCurrentMatch.map((team) => ({ id: team.id, label: team.label }))}
          fetchUrl="/api/admin/teams/search"
          displayKey="label"
          placeholder="Wpisz nazwę, aby wyszukać gościa..."
          addButtonLabel="Dodaj klub"
          addDialogTitle="Nowy klub"
          emptyResultsMessage="Brak wyników - możesz dodać nowy klub poniżej."
          createAction={createClubInline}
          inlineForm={renderCreateClubInlineForm({
            scope: 'inline_edit_away',
            cityOptions: options.cities.map((city) => ({ id: city.id, label: formatCityWithFifa(city.name, city.current_country_fifa_code) })),
            countries,
            federations,
          })}
        />
      </MatchDetailCard>

      <EditMatchLocationFields
        initialStadiumId={match.match_stadium_id}
        initialCityId={match.match_city_id}
        stadiums={options.stadiums}
        cities={options.cities}
        countries={countries}
        federations={federations}
      />

      <MatchDetailCard label="Status meczu">
        <div className="flex flex-col gap-1.5">
          <select
            id="match_status"
            name="match_status"
            defaultValue={match.match_status}
            className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
          >
            {MATCH_STATUS_OPTIONS.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </select>
        </div>
      </MatchDetailCard>

      <MatchDetailCard label="Sposób zakończenia meczu">
        <div className="flex flex-col gap-1.5">
          <select
            id="result_type"
            name="result_type"
            defaultValue={match.result_type ?? ''}
            className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
          >
            <option value="">Brak danych</option>
            {RESULT_TYPE_OPTIONS.map((resultType) => (
              <option key={resultType.value} value={resultType.value}>
                {resultType.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-neutral-500">
            Wymagane dla meczu zakończonego. Dla innych statusów zostanie wyczyszczone.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <label htmlFor="abandoned_minute" className="text-sm text-neutral-300">
              Przerwany w minucie
            </label>
            <input
              id="abandoned_minute"
              name="abandoned_minute"
              type="number"
              inputMode="numeric"
              min={1}
              max={119}
              step={1}
              defaultValue={match.abandoned_minute ?? ''}
              placeholder="—"
              className="w-20 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
            />
          </div>
          <p className="text-xs text-neutral-500">
            Tylko gdy mecz przerwano, a wynik z boiska zaliczono (np. Malta – Polska 1980: 77). Minuty gry liczą się do tej minuty.
            Puste pole = mecz rozegrany do końca.
          </p>
        </div>
      </MatchDetailCard>

      <MatchDetailCard label="Zwycięzca walkoweru">
        <div className="flex flex-col gap-1.5">
          <select
            id="walkover_winner_team_id"
            name="walkover_winner_team_id"
            defaultValue={match.walkover_winner_team_id ?? ''}
            className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
          >
            <option value="">Brak danych</option>
            <option value={match.home_team_id}>{match.home_team_name}</option>
            <option value={match.away_team_id}>{match.away_team_name}</option>
          </select>
          <p className="text-xs text-neutral-500">
            Ustaw tylko dla meczu zakończonego walkowerem.
          </p>
        </div>
      </MatchDetailCard>

      <MatchDetailCard label="Liczba widzów">
        <div className="flex flex-col gap-1.5">
          <input
            id="attendance"
            name="attendance"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={match.attendance ?? ''}
            placeholder="Brak danych"
            className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
          />
          <p className="text-xs text-neutral-500">
            Nieujemna liczba całkowita. Puste pole = brak danych.
          </p>
        </div>
      </MatchDetailCard>

      <MatchDetailCard label="Status redakcji" spanTwo>
        <div className="flex flex-col gap-1.5">
          <select
            id="editorial_status"
            name="editorial_status"
            defaultValue={match.editorial_status}
            className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
          >
            {EDITORIAL_STATUS_OPTIONS.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </select>
        </div>
      </MatchDetailCard>
    </div>
  ) : null

  const matchTitle = `${match.home_team_name} vs ${match.away_team_name}`
  const deleteWarningMessage = `Uwaga: usunięcie meczu "${matchTitle}" jest nieodwracalne. Zostaną usunięte wszystkie zdarzenia meczowe oraz wszystkie przypisania osób do tego meczu (składy, sztab, sędzia). Same osoby nie zostaną usunięte z bazy.`
  const matchDateTimeLabel = `${formatDate(match.match_date)}${match.match_time ? ` ${match.match_time.slice(0, 5)}` : ''}`
  const currentReferee = participants.referees[0] ?? null
  const displayScore = getDisplayScore(
    events,
    match.result_type,
    match.home_team_id,
    match.away_team_id,
    match.walkover_winner_team_id
  )

  if (isEdit) {
    return (
      <EditMatchFormWrapper>
        <DetailsPageContainer maxWidthClass="max-w-6xl">
          <MatchEditFormShell
            matchId={match.id}
            initialErrors={validationErrors}
            initialPlainError={plainError ?? null}
          >
          <input type="hidden" name="id" value={match.id} />

          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/admin/matches"
              className="rounded-md border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"
            >
              Powrót do listy meczów
            </Link>
            {/* Import z pliku od ChatGPT — etap 2a: podgląd dopasowania do bazy, bez zmian w formularzu. */}
            <MatchImportDialog matchId={match.id} />
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">Admin / Mecze</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">
              {matchTitle}
              {displayScore && (
                <>
                  {'\u00A0'.repeat(10)}
                  {displayScore}
                </>
              )}
            </h1>

            {saved && (
              <div className="mt-6 rounded-lg border border-emerald-800 bg-emerald-950/50 px-5 py-4 text-sm text-emerald-300">
                Zmiany zostały zapisane.
              </div>
            )}

            {fields}
          </div>

          <section className="mt-6 max-w-xl rounded-xl border border-neutral-800 bg-neutral-950 p-4 sm:p-5">
            <h2 className="text-lg font-semibold text-neutral-100">Sędzia</h2>
            <div className="mt-3">
              <RefereePersonField
                name="referee_person_id"
                matchDate={match.match_date}
                value={currentReferee?.person_id ?? ''}
                people={participants.people}
                placeholder="Wybierz lub wpisz sędziego..."
                cities={cities}
                countries={countries}
                federations={federations}
              />
            </div>
          </section>

          <section className="mt-6 grid gap-6 xl:grid-cols-2">
            <MatchTeamParticipantsSection
              namePrefix="home_"
              teamId={match.home_team_id}
              teamCountryId={teamCountryIds.get(match.home_team_id) ?? null}
              title={match.home_team_name}
              participants={participants.homeParticipants}
              events={events}
              people={participants.people}
              clubTeams={clubTeams}
              latestPlayerClubTeamByPersonId={latestPlayerClubTeamByPersonId}
              latestPlayerPositionByPersonId={latestPlayerPositionByPersonId}
              isEdit={true}
              matchDate={match.match_date}
              matchId={match.id}
              cities={cities}
              countries={countries}
              federations={federations}
            />
            <MatchTeamParticipantsSection
              namePrefix="away_"
              teamId={match.away_team_id}
              teamCountryId={teamCountryIds.get(match.away_team_id) ?? null}
              title={match.away_team_name}
              participants={participants.awayParticipants}
              events={events}
              people={participants.people}
              clubTeams={clubTeams}
              latestPlayerClubTeamByPersonId={latestPlayerClubTeamByPersonId}
              latestPlayerPositionByPersonId={latestPlayerPositionByPersonId}
              isEdit={true}
              matchDate={match.match_date}
              matchId={match.id}
              cities={cities}
              countries={countries}
              federations={federations}
            />
          </section>

          <MatchEventsSectionEdit
            matchId={match.id}
            events={events}
            people={eventPeople}
            teams={eventTeams}
          />

          <div className="mt-8 flex items-center justify-end gap-2">
            <ConfirmSubmitButton
              formAction={deleteMatch}
              confirmMessage={deleteWarningMessage}
              className="rounded-md border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"
            >
              Usuń
            </ConfirmSubmitButton>
            <Link
              href={`/admin/matches/${match.id}`}
              className="rounded-md border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"
            >
              Anuluj
            </Link>
            <button
              type="submit"
              className="rounded-md bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-white"
            >
              Zapisz
            </button>
          </div>
          </MatchEditFormShell>
      </DetailsPageContainer>
    </EditMatchFormWrapper>
    )
  }

  return (
    <MatchReadOnlyPage
      match={match}
      participants={participants}
      events={events}
      backHref="/admin/matches"
      backLabel="Powrót do listy meczów"
      competitionName={competitionName}
      matchDateTimeLabel={matchDateTimeLabel}
      stadiumSummary={stadiumSummary}
      topBar={(
        <DetailsPageHeader
          title={matchTitle}
          backLabel="Powrót do listy meczów"
          backHref="/admin/matches"
          showBackButton={false}
          editHref={`/admin/matches/${match.id}?mode=edit`}
          deleteAction={deleteMatch}
          deleteId={match.id}
          deleteConfirmMessage={deleteWarningMessage}
        />
      )}
      headerRight={(
        <div className="flex items-center gap-2">
          <ResultTypeBadge resultType={match.result_type} />
          <MatchStatusBadge status={match.match_status} />
          <EditorialStatusBadge status={match.editorial_status} />
        </div>
      )}
    />
  )
}
