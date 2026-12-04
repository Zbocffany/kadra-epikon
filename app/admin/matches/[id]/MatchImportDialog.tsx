'use client'

import { useEffect, useState, useTransition, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { analyzeMatchImport, type AnalyzeImportResult } from './importActions'
import type { Candidate, ClubPreview, FieldPreview, ImportPreview, Mark, PersonPreview } from '@/lib/matchImport/match'
import { importPersonName, type ImportEvent, type ImportIssue } from '@/lib/matchImport/parse'
import { buildApplyPayload, MATCH_IMPORT_APPLY_EVENT, type ImportApplySummary } from '@/lib/matchImport/apply'
import { MATCH_IMPORT_LOADED_EVENT, type ImportLoadedDetail } from '@/lib/matchImport/events'
import { loadImportItem, saveImportItem } from '@/lib/matchImport/storage'

/**
 * Import danych meczu z pliku od ChatGPT (2026-12-03). Etap 2a: PODGLĄD — plik czytany i dopasowany do bazy
 * (osoby, miasta, kluby, stadion, pola meczu) z ocenami ✓ ? + ∅ ≠. Etap 2b/3: „Wypełnij formularz” — paczka
 * (lib/matchImport/apply.ts) trafia zdarzeniem do formularza: osoby i kluby z bazy od razu, reszta w ramkach
 * „do wyboru / do założenia” z oknami wypełnionymi danymi z pliku. Do bazy nic nie trafia przed „Zapisz”.
 * Okno jest renderowane w <body> (portal), poza formularzem meczu: wpisywanie tutaj nie oznacza
 * formularza jako zmienionego (EditMatchFormWrapper nasłuchuje zdarzeń w swoim kontenerze).
 * Etap 4: po „Sprawdź” paczka zdarzeń idzie do formularza zdarzeń (MATCH_IMPORT_LOADED_EVENT) — tam przycisk
 * „Wypełnij zdarzenia z pliku”. Tekst pliku pamiętany w przeglądarce (lib/matchImport/storage.ts).
 */

const MARK_STYLE: Record<Mark, string> = {
  found: 'border-emerald-700 bg-emerald-950/60 text-emerald-300',
  choose: 'border-amber-600 bg-amber-950/60 text-amber-200',
  new: 'border-sky-700 bg-sky-950/60 text-sky-300',
  missing: 'border-neutral-700 bg-neutral-900 text-neutral-400',
  different: 'border-orange-600 bg-orange-950/60 text-orange-200',
  info: 'border-neutral-700 bg-neutral-900 text-neutral-300',
}
const MARK_LABEL: Record<Mark, string> = {
  found: '✓ w bazie',
  choose: '? do wyboru',
  new: '+ nowe',
  missing: '∅ brak danych',
  different: '≠ inne niż w bazie',
  info: 'ℹ informacja',
}
const FIELD_MARK_LABEL: Record<Mark, string> = { ...MARK_LABEL, found: '✓ zgodne', new: '+ uzupełni' }

function MarkBadge({ mark, labels = MARK_LABEL }: { mark: Mark; labels?: Record<Mark, string> }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded border px-1.5 py-px text-[11px] font-semibold ${MARK_STYLE[mark]}`}>
      {labels[mark]}
    </span>
  )
}

function Candidates({ items }: { items: Candidate[] }) {
  if (!items.length) return null
  return (
    <ul className="mt-1 space-y-0.5 text-[11px] text-amber-200/90">
      {items.map((c) => (
        <li key={c.id}>
          • {c.label} <span className="text-neutral-500">— {c.reason}</span>
        </li>
      ))}
    </ul>
  )
}

function Note({ children }: { children: ReactNode }) {
  return <div className="mt-0.5 text-[11px] text-neutral-500">{children}</div>
}

function Issues({ title, items, tone }: { title: string; items: ImportIssue[]; tone: 'error' | 'warning' }) {
  if (!items.length) return null
  const box = tone === 'error' ? 'border-red-800 bg-red-950/40 text-red-200' : 'border-amber-700/60 bg-amber-950/30 text-amber-200'
  return (
    <div className={`rounded-lg border p-3 text-xs ${box}`}>
      <p className="mb-1 font-semibold">{title}</p>
      <ul className="space-y-0.5">
        {items.map((issue, i) => (
          <li key={i}>
            {issue.line !== null ? <span className="font-mono text-neutral-400">linia {issue.line}: </span> : null}
            {issue.message}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-neutral-300">{title}</h3>
      {children}
    </section>
  )
}

const TH = 'px-2 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-neutral-500'
const TD = 'px-2 py-1.5 align-top'

function FieldsTable({ fields }: { fields: FieldPreview[] }) {
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="border-b border-neutral-800">
          <th className={TH}>Pole</th>
          <th className={TH}>W pliku</th>
          <th className={TH}>W bazie</th>
          <th className={TH}>Ocena</th>
        </tr>
      </thead>
      <tbody>
        {fields.map((f) => (
          <tr key={f.label} className="border-b border-neutral-900">
            <td className={`${TD} text-neutral-400`}>{f.label}</td>
            <td className={`${TD} text-neutral-100`}>{f.fileValue ?? '—'}</td>
            <td className={`${TD} text-neutral-300`}>{f.dbValue ?? '—'}</td>
            <td className={TD}>
              <MarkBadge mark={f.mark} labels={FIELD_MARK_LABEL} />
              {f.note ? <Note>{f.note}</Note> : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function PersonCell({ person }: { person: PersonPreview }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        {person.link ? (
          <a href={person.link} target="_blank" rel="noreferrer" className="font-medium text-neutral-100 underline-offset-2 hover:underline">
            {person.name}
          </a>
        ) : (
          <span className="font-medium text-neutral-100">{person.name}</span>
        )}
        <span className="text-neutral-500">{person.birth ?? 'brak daty'}</span>
        <MarkBadge mark={person.mark} />
      </div>
      {person.note ? <Note>{person.note}</Note> : null}
      <Candidates items={person.candidates} />
      {person.notes.length ? <Note># {person.notes.join(' # ')}</Note> : null}
    </div>
  )
}

function PlaceCell({ person }: { person: PersonPreview }) {
  const place = person.birthPlace
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-neutral-200">{place.fileValue ?? '—'}</span>
        <MarkBadge mark={place.mark} />
      </div>
      {place.mark === 'different' && place.dbValue ? <Note>w bazie: {place.dbValue}</Note> : null}
      {place.note ? <Note>{place.note}</Note> : null}
      <Candidates items={place.candidates} />
    </div>
  )
}

function ClubCell({ person }: { person: PersonPreview }) {
  const club = person.club
  if (!club) return null
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-neutral-200">{club.fileValue ?? '—'}</span>
        <MarkBadge mark={club.mark} />
      </div>
      {club.note ? <Note>{club.note}</Note> : null}
      <Candidates items={club.candidates} />
      {club.differsFromNeighbours ? (
        <div className="mt-0.5 text-[11px] font-semibold text-orange-300">inny klub niż w sąsiednich meczach — transfer czy błąd?</div>
      ) : null}
      {club.previous ? <Note>poprzedni mecz {club.previous}</Note> : null}
      {club.next ? <Note>następny mecz {club.next}</Note> : null}
    </div>
  )
}

const SECTION_LABEL: Record<string, string> = {
  starting: 'Pierwszy skład',
  bench: 'Ławka',
  calledUp: 'Powołani poza kadrą meczową',
  withdrawn: 'Wycofani — import ich pomija',
}

function PeopleTable({ people, withClub }: { people: PersonPreview[]; withClub: boolean }) {
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="border-b border-neutral-800">
          <th className={TH}>Osoba</th>
          <th className={TH}>Miejsce urodzenia</th>
          {withClub ? <th className={TH}>Klub w dniu meczu</th> : null}
          {withClub ? <th className={TH}>Poz.</th> : null}
        </tr>
      </thead>
      <tbody>
        {people.map((p) => (
          <tr key={p.line} className={`border-b border-neutral-900 ${p.section === 'withdrawn' ? 'opacity-50' : ''}`}>
            <td className={TD}>
              {p.role === 'coach' ? <span className="mr-1 text-neutral-500">Trener {p.team === 'Polska' ? 'Polski' : 'rywala'}:</span> : null}
              {p.role === 'referee' ? <span className="mr-1 text-neutral-500">Sędzia:</span> : null}
              <PersonCell person={p} />
            </td>
            <td className={TD}>
              <PlaceCell person={p} />
            </td>
            {withClub ? (
              <td className={TD}>
                <ClubCell person={p} />
              </td>
            ) : null}
            {withClub ? <td className={`${TD} text-neutral-300`}>{p.position ?? '—'}</td> : null}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Squad({ title, players }: { title: string; players: PersonPreview[] }) {
  const sections = ['starting', 'bench', 'calledUp', 'withdrawn'].filter((s) => players.some((p) => p.section === s))
  return (
    <Section title={title}>
      {sections.map((s) => {
        const list = players.filter((p) => p.section === s)
        return (
          <div key={s}>
            <p className="mb-1 text-[11px] font-semibold text-neutral-400">
              {SECTION_LABEL[s]} ({list.length})
            </p>
            <PeopleTable people={list} withClub />
          </div>
        )
      })}
    </Section>
  )
}

function ClubsTable({ clubs }: { clubs: ClubPreview[] }) {
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="border-b border-neutral-800">
          <th className={TH}>Klub w pliku</th>
          <th className={TH}>Ocena</th>
          <th className={TH}>W bazie</th>
          <th className={TH}>Zawodników</th>
        </tr>
      </thead>
      <tbody>
        {clubs.map((c) => (
          <tr key={`${c.line}-${c.fileValue}`} className="border-b border-neutral-900">
            <td className={`${TD} text-neutral-100`}>
              {c.fileValue}
              {c.city ? <span className="text-neutral-500"> ({c.city})</span> : null}
              {c.wikidata ? (
                <div className="mt-0.5 text-[11px]">
                  <a
                    href={`https://www.wikidata.org/wiki/${c.wikidata.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-300 underline-offset-2 hover:underline"
                  >
                    Wikidata {c.wikidata.id}
                  </a>
                  {c.wikidata.isClub === false ? (
                    <span className="text-amber-300"> — link nie prowadzi do klubu, identyfikator się nie zapisze</span>
                  ) : c.wikidata.label && c.mark !== 'found' ? (
                    <span className="text-neutral-500"> — {c.wikidata.label}</span>
                  ) : null}
                </div>
              ) : null}
            </td>
            <td className={TD}>
              <MarkBadge mark={c.mark} />
            </td>
            <td className={TD}>
              <span className="text-neutral-300">{c.dbLabel ?? '—'}</span>
              {c.note ? <Note>{c.note}</Note> : null}
              <Candidates items={c.candidates} />
            </td>
            <td className={`${TD} text-neutral-400`}>{c.usedBy}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function EventsSection({ events }: { events: ImportEvent[] }) {
  if (!events.length) return null
  return (
    <Section title="Zdarzenia z pliku">
      <p className="text-xs text-neutral-400">
        Wypełnisz je przyciskiem „Wypełnij zdarzenia z pliku” w sekcji „Zdarzenia meczowe” formularza — po „Wypełnij
        formularz” i załatwieniu ramek osób w składach. Dopasuję je do składów w formularzu (także niezapisanych).
      </p>
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-neutral-800">
            <th className={TH}>Min.</th>
            <th className={TH}>Drużyna</th>
            <th className={TH}>Zdarzenie</th>
            <th className={TH}>Zawodnik</th>
            <th className={TH}>Drugi</th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.line} className="border-b border-neutral-900">
              <td className={`${TD} text-neutral-300`}>
                {e.shootout ? 'K' : e.minute === null ? '?' : `${e.minute}${e.minuteExtra !== null ? `+${e.minuteExtra}` : ''}`}
              </td>
              <td className={`${TD} text-neutral-400`}>{e.team}</td>
              <td className={`${TD} text-neutral-200`}>{e.type}</td>
              <td className={`${TD} text-neutral-100`}>{e.player}</td>
              <td className={`${TD} text-neutral-300`}>{e.other ?? <span className="text-neutral-600">—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  )
}

function PreviewView({ preview }: { preview: ImportPreview }) {
  const { counts } = preview
  const polska = preview.players.filter((p) => p.team === 'Polska')
  const rywal = preview.players.filter((p) => p.team === 'Rywal')
  const staff = [preview.referee, ...preview.coaches].filter((p): p is PersonPreview => p !== null)
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-200">
          Osoby: <b className="text-emerald-300">✓ {counts.found}</b> · <b className="text-amber-200">? {counts.choose}</b> ·{' '}
          <b className="text-sky-300">+ {counts.new}</b>
        </span>
        <span className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-200">
          Kluby: <b className="text-emerald-300">✓ {counts.clubsFound}</b> · <b className="text-amber-200">? {counts.clubsChoose}</b> ·{' '}
          <b className="text-sky-300">+ {counts.clubsNew}</b>
        </span>
        <span className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-200">
          Nowe miasta: <b className="text-sky-300">{counts.newCities}</b>
        </span>
        <span className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-400">
          Zdarzenia: {preview.events.total} (Polska {preview.events.polska}, rywal {preview.events.rywal}) — przycisk w sekcji „Zdarzenia meczowe”
        </span>
      </div>

      <Issues title="Do sprawdzenia" items={preview.warnings} tone="warning" />

      <Section title="Mecz">
        <FieldsTable fields={preview.fields} />
      </Section>

      {staff.length ? (
        <Section title="Sędzia i trenerzy">
          <PeopleTable people={staff} withClub={false} />
        </Section>
      ) : null}

      <Squad title="Polska" players={polska} />
      <Squad title="Rywal" players={rywal} />

      <Section title="Kluby">
        <ClubsTable clubs={preview.clubs} />
      </Section>

      {preview.newCities.length ? (
        <Section title="Nowe miasta (do założenia)">
          <ul className="space-y-0.5 text-xs text-neutral-200">
            {preview.newCities.map((c) => (
              <li key={`${c.name}|${c.country ?? ''}`}>
                {c.name}
                {c.country ? <span className="text-neutral-500"> ({c.country})</span> : null}
                <span className="text-neutral-500"> — {c.usedBy.join(', ')}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {preview.remarks.length ? (
        <details className="rounded-lg border border-neutral-800 p-3 text-xs text-neutral-300">
          <summary className="cursor-pointer font-semibold text-neutral-400">Uwagi z pliku ({preview.remarks.length})</summary>
          <ul className="mt-2 space-y-0.5">
            {preview.remarks.map((r, i) => (
              <li key={i} className="break-words">
                {r}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  )
}

export default function MatchImportDialog({ matchId }: { matchId: string }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [result, setResult] = useState<AnalyzeImportResult | null>(null)
  const [requestError, setRequestError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [applied, setApplied] = useState<ImportApplySummary | null>(null)
  // Tekst pliku pamiętany w przeglądarce (localStorage, 7 dni): wraca przy otwarciu okna — po odświeżeniu,
  // zapisie meczu i w nowej karcie.
  function openDialog() {
    if (!text) {
      const stored = loadImportItem<string>('text', matchId)
      if (stored) setText(stored.value)
    }
    setOpen(true)
  }
  function changeText(value: string) {
    setText(value)
    setResult(null)
    saveImportItem('text', matchId, value)
  }

  // Wypełnienie formularza danymi z podglądu. Pola meczu (godzina, frekwencja) to zwykłe pola strony —
  // ustawiamy je tylko, gdy są puste; resztę odbierają komponenty formularza (MATCH_IMPORT_APPLY_EVENT).
  function fillForm() {
    if (!result?.ok) return
    const { payload, summary } = buildApplyPayload(result.preview)
    if (
      result.preview.existingParticipants > 0 &&
      !window.confirm('Mecz ma już w bazie skład, trenerów lub sędziego. Zastąpić je w formularzu danymi z pliku? (Do bazy trafi to dopiero po „Zapisz”.)')
    ) {
      return
    }
    const setEmptyField = (id: string, value: string | number | null) => {
      const input = document.getElementById(id) as HTMLInputElement | null
      if (!input || value === null || input.value) return
      input.value = String(value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    setEmptyField('match_time', payload.match.matchTime)
    setEmptyField('attendance', payload.match.attendance)
    window.dispatchEvent(new CustomEvent(MATCH_IMPORT_APPLY_EVENT, { detail: payload }))
    // Formularz ma niezapisane zmiany (ostrzeżenie przy wyjściu ze strony).
    document.getElementById('match_time')?.dispatchEvent(new Event('change', { bubbles: true }))
    setApplied(summary)
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [open])

  function analyze() {
    setRequestError(null)
    startTransition(async () => {
      try {
        const analyzed = await analyzeMatchImport(matchId, text)
        setResult(analyzed)
        if (analyzed.ok) {
          // Zdarzenia z pliku do formularza zdarzeń (przycisk „Wypełnij zdarzenia z pliku” w jego sekcji).
          const { preview } = analyzed
          const detail: ImportLoadedDetail = {
            events: preview.eventList,
            players: preview.players
              .filter((p) => p.team !== null)
              .map((p) => ({ line: p.line, team: p.team!, eventName: importPersonName(p.file) })),
            teams: { polandSide: preview.teams.polandSide, polandTeamId: preview.teams.polandTeamId, rivalTeamId: preview.teams.rivalTeamId },
          }
          saveImportItem('events', matchId, detail)
          window.dispatchEvent(new CustomEvent<ImportLoadedDetail>(MATCH_IMPORT_LOADED_EVENT, { detail }))
        }
      } catch {
        setResult(null)
        setRequestError('Nie udało się sprawdzić pliku (błąd połączenia lub serwera). Spróbuj ponownie.')
      }
    })
  }

  function loadFile(file: File | undefined) {
    if (!file) return
    file.text().then(changeText)
  }

  const dialog = open ? (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 px-4 py-6" role="dialog" aria-modal="true" aria-labelledby="match-import-title">
      <div className="w-full max-w-6xl space-y-4 rounded-xl border border-neutral-700 bg-neutral-950 p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="match-import-title" className="text-lg font-semibold text-neutral-100">
              Import danych meczu z pliku
            </h2>
            <p className="mt-1 text-xs text-neutral-400">
              Wklej plik od ChatGPT (format KADRA-IMPORT 1) albo wybierz plik .txt i kliknij „Sprawdź”. To podgląd: pokazuje, co
              jest w bazie, czego brakuje i co się różni. Nic nie zmienia się ani w formularzu, ani w bazie.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Zamknij import"
            className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-0.5 text-sm text-neutral-300 hover:bg-neutral-800"
          >
            ×
          </button>
        </div>

        <textarea
          aria-label="Treść pliku importu"
          rows={8}
          value={text}
          onChange={(event) => changeText(event.target.value)}
          placeholder="KADRA-IMPORT 1&#10;&#10;[MECZ]&#10;…"
          className="block w-full rounded-lg border border-neutral-700 bg-neutral-900 p-3 font-mono text-xs text-neutral-100"
        />
        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer rounded-md border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-800">
            Wczytaj plik .txt
            <input type="file" accept=".txt,text/plain" className="hidden" onChange={(event) => loadFile(event.target.files?.[0])} />
          </label>
          <button
            type="button"
            disabled={isPending || !text.trim()}
            onClick={analyze}
            className="rounded-md bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? 'Sprawdzam…' : 'Sprawdź'}
          </button>
          {isPending ? <span className="text-xs text-neutral-500">Dopasowuję do bazy — chwilę to trwa.</span> : null}
        </div>

        {requestError ? <Issues title="Błąd" items={[{ line: null, message: requestError }]} tone="error" /> : null}
        {result && !result.ok ? (
          <>
            <Issues title="Plik ma błędy — popraw je i sprawdź ponownie (nic nie zostało dopasowane)" items={result.errors} tone="error" />
            <Issues title="Do sprawdzenia" items={result.warnings} tone="warning" />
          </>
        ) : null}
        {result && result.ok ? (
          <>
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-800 bg-emerald-950/30 p-3">
              <button
                type="button"
                onClick={fillForm}
                className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Wypełnij formularz
              </button>
              <p className="text-xs text-emerald-200/90">
                Osoby i kluby z bazy trafią do formularza od razu. Pozostałe dostaną w wierszach ramkę „do wyboru / do założenia”
                z kandydatami i oknem wypełnionym danymi z pliku. Wycofanych import pomija. Zdarzenia: po załatwieniu ramek przycisk
                „Wypełnij zdarzenia z pliku” w sekcji „Zdarzenia meczowe”. Do bazy nic nie trafi przed „Zapisz”.
              </p>
            </div>
            <PreviewView preview={result.preview} />
            <EventsSection events={result.preview.eventList} />
          </>
        ) : null}
      </div>
    </div>
  ) : null

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="rounded-md border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"
      >
        Importuj z pliku
      </button>
      {applied ? (
        <span className="text-xs text-emerald-300">
          Wypełniono z pliku: {applied.found} z bazy, {applied.pendingPeople} osób i {applied.pendingClubs} klubów w ramkach „do wyboru / do
          założenia”{applied.skipped ? `, ${applied.skipped} wycofanych pominięto` : ''}. Uzupełnij ramki i zapisz.
        </span>
      ) : null}
      {dialog ? createPortal(dialog, document.body) : null}
    </>
  )
}
