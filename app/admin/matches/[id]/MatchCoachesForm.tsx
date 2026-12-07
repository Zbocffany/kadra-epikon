'use client'

import { useEffect, useState } from 'react'
import type { AdminMatchParticipant, AdminMatchParticipantPersonOption } from '@/lib/db/matches'
import type { AdminPersonBirthCityOption } from '@/lib/db/people'
import type { AdminCountryOption } from '@/lib/db/cities'
import type { AdminFederation } from '@/lib/db/countries'
import PersonPickerField, { MATCH_PERSON_CREATED_EVENT, peopleSearchUrl } from './PersonPickerField'
import { MATCH_IMPORT_APPLY_EVENT, type ImportApplyPayload, type PendingPerson } from '@/lib/matchImport/apply'
import { ImportPendingPerson } from './ImportPending'

// pending: trener z importu pliku, którego nie ma w bazie albo jest kilku kandydatów (2026-12-03).
type CoachRow = { personId: string; substitute: boolean; pending?: PendingPerson | null }

function buildInitialRows(coaches: AdminMatchParticipant[]): CoachRow[] {
  const rows = coaches
    .filter((participant) => participant.role === 'COACH')
    .map((participant) => ({ personId: participant.person_id, substitute: participant.is_substitute_coach }))

  if (rows.length === 0) {
    rows.push({ personId: '', substitute: false })
  }

  return rows
}

export default function MatchCoachesForm({
  namePrefix,
  people: initialPeople,
  coaches,
  cities,
  countries,
  federations,
  matchDate,
  teamId,
}: {
  namePrefix: string
  /** Data meczu i drużyna — kod kraju trenera w wyszukiwarce osób (kraj w dniu meczu). */
  matchDate?: string
  teamId?: string
  people: AdminMatchParticipantPersonOption[]
  coaches: AdminMatchParticipant[]
  cities: AdminPersonBirthCityOption[]
  countries: AdminCountryOption[]
  federations: AdminFederation[]
}) {
  const [rows, setRows] = useState<CoachRow[]>(() => buildInitialRows(coaches))
  const [people, setPeople] = useState<AdminMatchParticipantPersonOption[]>(initialPeople)

  function handlePeopleUpdate(newPerson: AdminMatchParticipantPersonOption) {
    setPeople((prev) => {
      if (prev.some((person) => person.id === newPerson.id)) {
        return prev
      }

      return [...prev, newPerson].sort((a, b) => a.label.localeCompare(b.label, 'pl'))
    })
  }

  useEffect(() => {
    function handlePersonCreated(event: Event) {
      const customEvent = event as CustomEvent<AdminMatchParticipantPersonOption>
      const createdPerson = customEvent.detail

      if (!createdPerson) return
      handlePeopleUpdate(createdPerson)
    }

    window.addEventListener(MATCH_PERSON_CREATED_EVENT, handlePersonCreated)
    return () => window.removeEventListener(MATCH_PERSON_CREATED_EVENT, handlePersonCreated)
  }, [])

  // Import z pliku: trenerzy tej strony meczu (wg prefiksu pól).
  const side = namePrefix === 'home_' ? 'home' : 'away'
  useEffect(() => {
    function handleImport(event: Event) {
      const team = (event as CustomEvent<ImportApplyPayload>).detail?.[side]
      if (!team || !team.coaches.length) return
      for (const slot of team.coaches) if (slot.option) handlePeopleUpdate(slot.option)
      setRows(team.coaches.map((slot) => ({ personId: slot.personId ?? '', substitute: false, pending: slot.pending })))
    }
    window.addEventListener(MATCH_IMPORT_APPLY_EVENT, handleImport)
    return () => window.removeEventListener(MATCH_IMPORT_APPLY_EVENT, handleImport)
  }, [side])

  function updateRow(index: number, patch: Partial<CoachRow>) {
    setRows((prev) => prev.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)))
  }

  function addRow() {
    setRows((prev) => [...prev, { personId: '', substitute: false }])
  }

  function removeLastRow() {
    setRows((prev) => {
      if (prev.length <= 1) return prev
      return prev.slice(0, -1)
    })
  }

  return (
    <div className="space-y-3 rounded-lg border border-neutral-800 bg-neutral-900/60 p-4">
      {rows.map((row, index) => (
        <div key={`coach-row-${index}`} className="space-y-1.5">
          {row.pending ? (
            <ImportPendingPerson
              pending={row.pending}
              hiddenName={`${namePrefix}coach_person_id`}
              onResolve={(option) => {
                handlePeopleUpdate(option)
                updateRow(index, { personId: option.id, pending: null })
              }}
              onManual={() => updateRow(index, { pending: null })}
              cities={cities}
              countries={countries}
              federations={federations}
            />
          ) : (
          <PersonPickerField
            name={`${namePrefix}coach_person_id`}
            value={row.personId}
            people={people}
            searchUrl={peopleSearchUrl(matchDate, teamId)}
            placeholder={`Trener ${index + 1}`}
            onChange={(personId) => updateRow(index, { personId })}
            onPeopleUpdate={handlePeopleUpdate}
            usedPersonIds={rows.filter((_, i) => i !== index).map((other) => other.personId).filter(Boolean)}
            duplicateMessage="Ten pracownik jest już przypisany do roli w sztabie."
            addButtonTitle="Dodaj nowego pracownika"
            cities={cities}
            countries={countries}
            federations={federations}
          />
          )}
          {/* Mecz liczy się temu trenerowi, ale nie przerywa kadencji trenera, którego zastępował (karta Trenerzy). */}
          <label
            className={`inline-flex items-center gap-2 text-sm ${row.personId ? 'cursor-pointer text-neutral-300' : 'cursor-not-allowed text-neutral-600'}`}
            title="Trener poprowadził drużynę w zastępstwie: mecz liczy się jemu, ale nie przerywa kadencji trenera, którego zastępował"
          >
            <input
              type="checkbox"
              name={`${namePrefix}coach_substitute_person_id`}
              value={row.personId}
              checked={row.substitute && Boolean(row.personId)}
              disabled={!row.personId}
              onChange={(event) => updateRow(index, { substitute: event.target.checked })}
              className="h-4 w-4 accent-emerald-500"
            />
            w zastępstwie
          </label>
        </div>
      ))}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={addRow}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-neutral-700 bg-neutral-950 text-lg font-semibold text-neutral-200 hover:bg-neutral-800"
          aria-label="Dodaj kolejnego trenera"
          title="Dodaj kolejnego trenera"
        >
          +
        </button>
        <button
          type="button"
          onClick={removeLastRow}
          disabled={rows.length <= 1}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-neutral-700 bg-neutral-950 text-lg font-semibold text-neutral-200 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-30"
          aria-label="Usuń ostatniego trenera"
          title="Usuń ostatniego trenera"
        >
          −
        </button>
      </div>
    </div>
  )
}
