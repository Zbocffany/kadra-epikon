/**
 * Czytnik pliku „KADRA-IMPORT 1” (2026-12-03) — dane meczu przygotowane przez ChatGPT według
 * prompta `scripts/import_matches/PROMPT_CHATGPT_KADRA_IMPORT.txt`. Format: sekcje w nawiasach
 * kwadratowych, pola rozdzielone „|”, „?” = nie wiadomo, „-” = nie dotyczy, linie „#” = uwagi do
 * linii powyżej (np. inne wersje, źródła). Plik kończy linia „KONIEC”.
 *
 * Opcjonalnie (2026-12-03, zgodnie wstecz): kolumna „Data śm.” po „Data ur.” przy osobach i sekcja [MIASTA]
 * (nazwa | kraj dziś | województwo | link) — województwo nowych miast w Polsce.
 *
 * Błędy (`errors`) zatrzymują import — nic nie jest dopasowywane ani wypełniane. Ostrzeżenia
 * (`warnings`) to niezgodności w danych (np. suma kontrolna, zmiana w 45. minucie) — podgląd je pokazuje.
 * Funkcja jest czysta (bez bazy) — testy w `parse.test.ts` na prawdziwych plikach z ChatGPT.
 */

export type ImportIssue = { line: number | null; message: string }
export type ImportTeam = 'Polska' | 'Rywal'
export type ImportSection = 'starting' | 'bench' | 'calledUp' | 'withdrawn'
export type ImportPosition = 'B' | 'O' | 'P' | 'N'

export type ImportPerson = {
  line: number
  firstName: string | null
  lastName: string | null
  nickname: string | null
  /** Data ISO (RRRR-MM-DD) albo null; gdy znany tylko rok — `birthYear`. */
  birthDate: string | null
  birthYear: number | null
  /** Data śmierci ISO albo null (żyje / nie wiadomo / brak kolumny). */
  deathDate: string | null
  birthPlace: string | null
  birthPlaceCountry: string | null
  link: string | null
  notes: string[]
}
export type ImportReferee = ImportPerson & { refereeCountry: string | null }
export type ImportCoach = ImportPerson & { team: ImportTeam }
export type ImportPlayer = ImportPerson & {
  team: ImportTeam
  section: ImportSection
  club: string | null
  position: ImportPosition | null
}
export type ImportClub = { line: number; name: string; city: string | null; country: string | null; link: string | null; notes: string[] }
/** Miasto z sekcji [MIASTA] — województwo dla miast w Polsce. */
export type ImportCity = { line: number; name: string; country: string | null; voivodeship: string | null; link: string | null }

export const IMPORT_EVENT_TYPES = [
  'gol',
  'gol karny',
  'gol samobójczy',
  'karny niewykorzystany',
  'karny obroniony',
  'żółta',
  'druga żółta',
  'czerwona',
  'zmiana',
  'zejście bez zmiennika',
  'seria karnych gol',
  'seria karnych pudło',
  'seria karnych obroniony',
] as const
export type ImportEventType = (typeof IMPORT_EVENT_TYPES)[number]

export type ImportEvent = {
  line: number
  /** null = nieznana minuta („?”, tylko żółta kartka). */
  minute: number | null
  minuteExtra: number | null
  shootout: boolean
  team: ImportTeam
  type: ImportEventType
  player: string
  /** Drugi zawodnik: asystent / schodzący / bramkarz; null = „-”, '?' = nie ustalono. */
  other: string | null
  notes: string[]
}

export type ImportMatch = {
  home: string | null
  away: string | null
  competition: string | null
  date: string | null
  time: string | null
  stadium: { name: string; city: string | null; country: string | null; link: string | null } | null
  score: [number, number] | null
  halfTime: [number, number] | null
  resolution: string | null
  shootout: [number, number] | null
  attendance: number | null
  captainPoland: string | null
  captainRival: string | null
  official: string | null
  /** Uwagi „#” pod polami, po nazwie pola. */
  notes: Record<string, string[]>
}

export type ParsedImport = {
  match: ImportMatch
  referee: ImportReferee | null
  coaches: ImportCoach[]
  clubs: ImportClub[]
  cities: ImportCity[]
  players: ImportPlayer[]
  events: ImportEvent[]
  remarks: string[]
}

export type ParseResult = { data: ParsedImport | null; errors: ImportIssue[]; warnings: ImportIssue[] }

const SECTIONS = [
  'MECZ',
  'SĘDZIA',
  'TRENERZY',
  'KLUBY',
  'MIASTA',
  'POLSKA – PIERWSZY SKŁAD',
  'POLSKA – ŁAWKA',
  'POLSKA – POWOŁANI POZA KADRĄ MECZOWĄ',
  'POLSKA – WYCOFANI',
  'RYWAL – PIERWSZY SKŁAD',
  'RYWAL – WESZLI Z ŁAWKI',
  'ZDARZENIA',
  'PODSUMOWANIE',
  'UWAGI',
] as const
type SectionName = (typeof SECTIONS)[number]
// Sekcje opcjonalne (dodane później — starsze pliki ich nie mają).
const OPTIONAL_SECTIONS: ReadonlySet<SectionName> = new Set(['MIASTA'])

const SQUAD_SECTIONS: Record<string, { team: ImportTeam; section: ImportSection }> = {
  'POLSKA – PIERWSZY SKŁAD': { team: 'Polska', section: 'starting' },
  'POLSKA – ŁAWKA': { team: 'Polska', section: 'bench' },
  'POLSKA – POWOŁANI POZA KADRĄ MECZOWĄ': { team: 'Polska', section: 'calledUp' },
  'POLSKA – WYCOFANI': { team: 'Polska', section: 'withdrawn' },
  'RYWAL – PIERWSZY SKŁAD': { team: 'Rywal', section: 'starting' },
  'RYWAL – WESZLI Z ŁAWKI': { team: 'Rywal', section: 'bench' },
}

type Entry = { line: number; text: string; notes: string[] }

// „?” → null (nie wiadomo), „-” → null (nie dotyczy); pozostałe bez zmian.
const value = (raw: string | undefined): string | null => {
  const v = (raw ?? '').trim()
  return v === '' || v === '?' || v === '-' ? null : v
}

function parseDate(raw: string, line: number, errors: ImportIssue[]): { date: string | null; year: number | null } {
  const v = raw.trim()
  if (v === '?' || v === '-' || v === '') return { date: null, year: null }
  if (/^\d{4}$/.test(v)) return { date: null, year: Number(v) }
  const m = v.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/)
  if (m) {
    const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])]
    const d = new Date(Date.UTC(year, month - 1, day))
    if (d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day) {
      return { date: `${m[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`, year }
    }
  }
  errors.push({ line, message: `zła data „${v}” (oczekiwano DD.MM.RRRR, RRRR albo ?)` })
  return { date: null, year: null }
}

function parseScore(raw: string | undefined): [number, number] | null {
  const m = (raw ?? '').trim().match(/^(\d+)\s*:\s*(\d+)$/)
  return m ? [Number(m[1]), Number(m[2])] : null
}

/** Nazwa osoby tak, jak występuje w zdarzeniach i polach „Kapitan”: pseudonim albo imię i nazwisko. */
export function importPersonName(person: Pick<ImportPerson, 'firstName' | 'lastName' | 'nickname'>): string {
  if (person.nickname) return person.nickname
  return [person.firstName, person.lastName].filter(Boolean).join(' ')
}

export function parseKadraImport(text: string): ParseResult {
  const errors: ImportIssue[] = []
  const warnings: ImportIssue[] = []
  const rawLines = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n')

  // Pomijamy znaczniki bloku kodu (```text) — plik bywa wklejany razem z nimi.
  const lines = rawLines.map((l) => (l.trim().startsWith('```') ? '' : l))
  const firstIdx = lines.findIndex((l) => l.trim() !== '')
  if (firstIdx < 0 || lines[firstIdx].trim() !== 'KADRA-IMPORT 1') {
    errors.push({ line: firstIdx < 0 ? null : firstIdx + 1, message: 'pierwsza linia musi brzmieć „KADRA-IMPORT 1”' })
    return { data: null, errors, warnings }
  }
  const lastIdx = lines.map((l) => l.trim()).lastIndexOf('KONIEC')
  if (lastIdx < 0) {
    errors.push({ line: null, message: 'brak linii „KONIEC” na końcu — plik jest prawdopodobnie ucięty' })
    return { data: null, errors, warnings }
  }

  // Sekcje → wpisy (linie danych z uwagami „#” poniżej).
  const sections = new Map<SectionName, Entry[]>()
  const order: SectionName[] = []
  let current: SectionName | null = null
  for (let i = firstIdx + 1; i < lastIdx; i++) {
    const line = lines[i].trim()
    const n = i + 1
    if (line === '') continue
    const head = line.match(/^\[(.+)\]$/)
    if (head) {
      const name = head[1].trim().replace(/\s+[-–—]\s+/, ' – ').toUpperCase() as SectionName
      if (!SECTIONS.includes(name)) {
        errors.push({ line: n, message: `nieznana sekcja [${head[1]}]` })
        current = null
        continue
      }
      if (sections.has(name)) errors.push({ line: n, message: `sekcja [${name}] występuje drugi raz` })
      sections.set(name, [])
      order.push(name)
      current = name
      continue
    }
    if (line.startsWith('#')) {
      const list = current ? sections.get(current) : undefined
      const note = line.replace(/^#\s*/, '')
      if (list?.length) list[list.length - 1].notes.push(note)
      else if (current === 'UWAGI') sections.get(current)?.push({ line: n, text: '', notes: [note] })
      // Uwaga przed pierwszą linią danych sekcji (np. nagłówek kolumn) — pomijamy.
      continue
    }
    if (!current) {
      errors.push({ line: n, message: 'tekst poza sekcją' })
      continue
    }
    sections.get(current)?.push({ line: n, text: line, notes: [] })
  }
  for (const name of SECTIONS) {
    if (!sections.has(name) && !OPTIONAL_SECTIONS.has(name)) errors.push({ line: null, message: `brak sekcji [${name}]` })
  }
  const expectedOrder = SECTIONS.filter((s) => sections.has(s))
  if (order.join('|') !== expectedOrder.join('|')) warnings.push({ line: null, message: 'sekcje są w innej kolejności niż w opisie formatu' })

  const entries = (name: SectionName) => sections.get(name) ?? []
  const columns = (entry: Entry, count: number | number[], sectionName: string) => {
    const parts = entry.text.split('|').map((p) => p.trim())
    const allowed = Array.isArray(count) ? count : [count]
    if (!allowed.includes(parts.length)) {
      errors.push({ line: entry.line, message: `[${sectionName}]: ${parts.length} kolumn zamiast ${allowed.join(' albo ')}` })
      return null
    }
    return parts
  }
  // Osoba: Imię | Nazwisko | Pseudonim | Data ur. | [Data śm.] | Miejsce ur. | Kraj miejsca ur. | …
  // withDeath — wiersz ma kolumnę „Data śm.” (dalsze kolumny przesunięte o 1).
  const person = (parts: string[], entry: Entry, withDeath: boolean): ImportPerson => {
    const { date, year } = parseDate(parts[3], entry.line, errors)
    const death = withDeath ? parseDate(parts[4], entry.line, errors).date : null
    const shift = withDeath ? 1 : 0
    return {
      line: entry.line,
      firstName: value(parts[0]),
      lastName: value(parts[1]),
      nickname: value(parts[2]),
      birthDate: date,
      birthYear: year,
      deathDate: death,
      birthPlace: value(parts[4 + shift]),
      birthPlaceCountry: value(parts[5 + shift]),
      link: null,
      notes: entry.notes,
    }
  }

  // [MECZ]
  const fields = new Map<string, { value: string; line: number; notes: string[] }>()
  for (const entry of entries('MECZ')) {
    const m = entry.text.match(/^([^:]+):\s*(.*)$/)
    if (!m) {
      errors.push({ line: entry.line, message: '[MECZ]: oczekiwano „Pole: wartość”' })
      continue
    }
    fields.set(m[1].trim().toLowerCase(), { value: m[2].trim(), line: entry.line, notes: entry.notes })
  }
  // Pole po początku nazwy (np. „wynik (polska–rywal)” → „wynik”), bez względu na dopisek w nawiasie.
  const field = (prefix: string) => {
    for (const [key, f] of fields) if (key === prefix || key.startsWith(`${prefix} `) || key.startsWith(`${prefix}(`)) return f
    return undefined
  }
  const notes: Record<string, string[]> = {}
  for (const [key, f] of fields) if (f.notes.length) notes[key] = f.notes

  const dateField = field('data')
  const matchDate = dateField ? parseDate(dateField.value, dateField.line, errors).date : null
  const timeRaw = value(field('godzina')?.value)
  if (timeRaw && !/^\d{1,2}:\d{2}$/.test(timeRaw)) errors.push({ line: field('godzina')?.line ?? null, message: `zła godzina „${timeRaw}” (oczekiwano GG:MM)` })
  const stadiumParts = field('stadion')?.value.split('|').map((p) => p.trim())
  const attendanceRaw = value(field('frekwencja')?.value)
  if (attendanceRaw && !/^\d+$/.test(attendanceRaw)) {
    errors.push({ line: field('frekwencja')?.line ?? null, message: `frekwencja „${attendanceRaw}” — jedna liczba bez spacji` })
  }

  const match: ImportMatch = {
    home: value(field('gospodarz')?.value),
    away: value(field('gość')?.value),
    competition: value(field('rozgrywki')?.value),
    date: matchDate,
    time: timeRaw && /^\d{1,2}:\d{2}$/.test(timeRaw) ? timeRaw.padStart(5, '0') : null,
    stadium: stadiumParts && value(stadiumParts[0])
      ? { name: stadiumParts[0], city: value(stadiumParts[1]), country: value(stadiumParts[2]), link: value(stadiumParts[3]) }
      : null,
    score: parseScore(field('wynik')?.value),
    halfTime: parseScore(field('do przerwy')?.value),
    resolution: value(field('rozstrzygnięcie')?.value),
    shootout: parseScore(field('seria karnych')?.value),
    attendance: attendanceRaw && /^\d+$/.test(attendanceRaw) ? Number(attendanceRaw) : null,
    captainPoland: value(field('kapitan polski')?.value),
    captainRival: value(field('kapitan rywala')?.value),
    official: value(field('mecz oficjalny')?.value),
    notes,
  }
  if (!match.date) errors.push({ line: dateField?.line ?? null, message: '[MECZ]: brak daty meczu' })
  if (!match.score) errors.push({ line: field('wynik')?.line ?? null, message: '[MECZ]: brak wyniku w postaci „X:Y”' })

  // [SĘDZIA], [TRENERZY], [KLUBY]
  let referee: ImportReferee | null = null
  for (const entry of entries('SĘDZIA')) {
    const parts = columns(entry, [8, 9], 'SĘDZIA')
    if (!parts) continue
    if (referee) errors.push({ line: entry.line, message: '[SĘDZIA]: więcej niż jeden sędzia' })
    const shift = parts.length === 9 ? 1 : 0
    referee = { ...person(parts, entry, shift === 1), refereeCountry: value(parts[6 + shift]), link: value(parts[7 + shift]) }
  }
  const coaches: ImportCoach[] = []
  for (const entry of entries('TRENERZY')) {
    const parts = columns(entry, [8, 9], 'TRENERZY')
    if (!parts) continue
    const shift = parts.length === 9 ? 1 : 0
    const team = parts[0]
    if (team !== 'Polska' && team !== 'Rywal') {
      errors.push({ line: entry.line, message: `[TRENERZY]: drużyna „${team}” — oczekiwano Polska albo Rywal` })
      continue
    }
    coaches.push({ ...person(parts.slice(1), entry, shift === 1), team, link: value(parts[7 + shift]) })
  }
  const clubs: ImportClub[] = []
  for (const entry of entries('KLUBY')) {
    const parts = columns(entry, 4, 'KLUBY')
    if (!parts) continue
    if (clubs.some((c) => c.name === parts[0])) warnings.push({ line: entry.line, message: `klub „${parts[0]}” występuje w [KLUBY] drugi raz` })
    clubs.push({ line: entry.line, name: parts[0], city: value(parts[1]), country: value(parts[2]), link: value(parts[3]), notes: entry.notes })
  }
  const cities: ImportCity[] = []
  for (const entry of entries('MIASTA')) {
    const parts = columns(entry, 4, 'MIASTA')
    if (!parts) continue
    cities.push({ line: entry.line, name: parts[0], country: value(parts[1]), voivodeship: value(parts[2]), link: value(parts[3]) })
  }

  // Składy
  const players: ImportPlayer[] = []
  for (const [sectionName, meta] of Object.entries(SQUAD_SECTIONS)) {
    for (const entry of entries(sectionName as SectionName)) {
      const parts = columns(entry, [9, 10], sectionName)
      if (!parts) continue
      const shift = parts.length === 10 ? 1 : 0
      const position = value(parts[7 + shift])
      if (position && !['B', 'O', 'P', 'N'].includes(position)) {
        errors.push({ line: entry.line, message: `pozycja „${position}” — oczekiwano B, O, P, N albo ?` })
      }
      const club = value(parts[6 + shift])
      if (club && club.toLowerCase() !== 'brak klubu' && !clubs.some((c) => c.name === club)) {
        errors.push({ line: entry.line, message: `klubu „${club}” nie ma w sekcji [KLUBY]` })
      }
      players.push({
        ...person(parts, entry, shift === 1),
        team: meta.team,
        section: meta.section,
        club,
        position: position && ['B', 'O', 'P', 'N'].includes(position) ? (position as ImportPosition) : null,
        link: value(parts[8 + shift]),
      })
    }
  }

  // Zdarzenia
  const events: ImportEvent[] = []
  for (const entry of entries('ZDARZENIA')) {
    const parts = columns(entry, 5, 'ZDARZENIA')
    if (!parts) continue
    const [minuteRaw, team, typeRaw, player, otherRaw] = parts
    const type = typeRaw.toLowerCase() as ImportEventType
    if (team !== 'Polska' && team !== 'Rywal') {
      errors.push({ line: entry.line, message: `[ZDARZENIA]: drużyna „${team}” — oczekiwano Polska albo Rywal` })
      continue
    }
    if (!IMPORT_EVENT_TYPES.includes(type)) {
      errors.push({ line: entry.line, message: `[ZDARZENIA]: nieznany typ „${typeRaw}”` })
      continue
    }
    const shootout = type.startsWith('seria karnych')
    let minute: number | null = null
    let minuteExtra: number | null = null
    const mm = minuteRaw.match(/^(\d{1,3})(?:\+(\d{1,2}))?$/)
    if (shootout) {
      if (minuteRaw !== 'K') errors.push({ line: entry.line, message: 'seria rzutów karnych: minuta musi być „K”' })
    } else if (mm) {
      minute = Number(mm[1])
      minuteExtra = mm[2] ? Number(mm[2]) : null
    } else if (minuteRaw === '?') {
      if (type !== 'żółta') errors.push({ line: entry.line, message: 'nieznana minuta („?”) jest dozwolona tylko przy żółtej kartce' })
    } else {
      errors.push({ line: entry.line, message: `zła minuta „${minuteRaw}”` })
    }
    if (minute === 45 && minuteExtra === null && type === 'zmiana') {
      warnings.push({ line: entry.line, message: 'zmiana w 45. minucie — zmiany w przerwie zapisuje się jako 46.' })
    }
    const other = otherRaw === '?' ? '?' : value(otherRaw)
    events.push({ line: entry.line, minute, minuteExtra, shootout, team, type, player, other, notes: entry.notes })
  }

  const remarks = entries('UWAGI').flatMap((e) => (e.text ? [e.text, ...e.notes.map((n) => `# ${n}`)] : e.notes.map((n) => `# ${n}`)))

  if (errors.length) return { data: null, errors, warnings }

  // --- kontrole spójności (ostrzeżenia) ---
  const names = (team: ImportTeam, sections: ImportSection[]) =>
    new Set(players.filter((p) => p.team === team && sections.includes(p.section)).map(importPersonName))
  const onPitch = { Polska: names('Polska', ['starting']), Rywal: names('Rywal', ['starting']) }
  const bench = { Polska: names('Polska', ['bench']), Rywal: names('Rywal', ['bench']) }
  const squad = { Polska: names('Polska', ['starting', 'bench']), Rywal: names('Rywal', ['starting', 'bench']) }
  const counts = { Polska: new Map<string, number>(), Rywal: new Map<string, number>() }
  for (const event of events) {
    counts[event.team].set(event.type, (counts[event.team].get(event.type) ?? 0) + 1)
    const opponent: ImportTeam = event.team === 'Polska' ? 'Rywal' : 'Polska'
    // Samobój: zawodnik drużyny przeciwnej; obroniony karny: drugi to bramkarz przeciwnika.
    const playerTeam = event.type === 'gol samobójczy' ? opponent : event.team
    if (!squad[playerTeam].has(event.player)) {
      warnings.push({ line: event.line, message: `„${event.player}” nie występuje w składzie (${playerTeam})` })
    }
    if (event.type === 'zmiana') {
      if (!event.other) warnings.push({ line: event.line, message: 'zmiana bez schodzącego — użyj „zejście bez zmiennika”' })
      if (!bench[event.team].has(event.player)) warnings.push({ line: event.line, message: `wchodzący „${event.player}” nie jest na ławce (${event.team})` })
      if (event.other && !onPitch[event.team].has(event.other)) {
        warnings.push({ line: event.line, message: `schodzący „${event.other}” nie jest w tej chwili na boisku (${event.team})` })
      }
      if (event.other) onPitch[event.team].delete(event.other)
      onPitch[event.team].add(event.player)
      bench[event.team].delete(event.player)
    } else if (event.type === 'zejście bez zmiennika') {
      onPitch[event.team].delete(event.player)
    } else if (event.other && event.other !== '?' && event.type !== 'karny obroniony' && !squad[event.team].has(event.other)) {
      warnings.push({ line: event.line, message: `„${event.other}” nie występuje w składzie (${event.team})` })
    }
  }
  const goals = (team: ImportTeam) =>
    (counts[team].get('gol') ?? 0) + (counts[team].get('gol karny') ?? 0) + (counts[team].get('gol samobójczy') ?? 0)
  if (match.score && (match.score[0] !== goals('Polska') || match.score[1] !== goals('Rywal'))) {
    warnings.push({ line: field('wynik')?.line ?? null, message: `wynik ${match.score.join(':')} nie zgadza się z golami w zdarzeniach (${goals('Polska')}:${goals('Rywal')})` })
  }
  if (match.captainPoland && !names('Polska', ['starting']).has(match.captainPoland)) {
    warnings.push({ line: field('kapitan polski')?.line ?? null, message: `kapitan Polski „${match.captainPoland}” nie jest w pierwszym składzie` })
  }
  if (match.captainRival && !names('Rywal', ['starting']).has(match.captainRival)) {
    warnings.push({ line: field('kapitan rywala')?.line ?? null, message: `kapitan rywala „${match.captainRival}” nie jest w pierwszym składzie` })
  }
  for (const team of ['Polska', 'Rywal'] as const) {
    const starters = players.filter((p) => p.team === team && p.section === 'starting').length
    if (starters !== 11) warnings.push({ line: null, message: `${team}: ${starters} zawodników w pierwszym składzie zamiast 11` })
  }

  // Podsumowanie jako suma kontrolna.
  const summary = new Map<string, { values: [string, string]; line: number }>()
  for (const entry of entries('PODSUMOWANIE')) {
    const m = entry.text.match(/^(.+):\s*(\S+)\s*\|\s*(\S+)$/)
    if (m) summary.set(m[1].trim().toLowerCase(), { values: [m[2], m[3]], line: entry.line })
  }
  const count = (team: ImportTeam, sections: ImportSection[]) => players.filter((p) => p.team === team && sections.includes(p.section)).length
  const check = (label: string, polska: number, rywal: number | null) => {
    const row = [...summary.entries()].find(([key]) => key === label || key.startsWith(`${label} `))
    if (!row) return
    const [pl, rv] = row[1].values
    if (pl !== String(polska) || (rywal !== null && rv !== '-' && rv !== String(rywal))) {
      warnings.push({ line: row[1].line, message: `podsumowanie „${label}”: w pliku ${pl}:${rv}, policzone ${polska}:${rywal ?? '-'}` })
    }
  }
  check('pierwszy skład', count('Polska', ['starting']), count('Rywal', ['starting']))
  check('ławka', count('Polska', ['bench']), count('Rywal', ['bench']))
  check('powołani poza kadrą meczową', count('Polska', ['calledUp']), null)
  check('wycofani', count('Polska', ['withdrawn']), null)
  check('gole', goals('Polska'), goals('Rywal'))
  check('żółte', counts.Polska.get('żółta') ?? 0, counts.Rywal.get('żółta') ?? 0)
  check('drugie żółte', counts.Polska.get('druga żółta') ?? 0, counts.Rywal.get('druga żółta') ?? 0)
  check('czerwone', counts.Polska.get('czerwona') ?? 0, counts.Rywal.get('czerwona') ?? 0)
  const penalties = (team: ImportTeam) =>
    (counts[team].get('gol karny') ?? 0) + (counts[team].get('karny niewykorzystany') ?? 0) + (counts[team].get('karny obroniony') ?? 0)
  check('karne w meczu', penalties('Polska'), penalties('Rywal'))
  check('zmiany', counts.Polska.get('zmiana') ?? 0, counts.Rywal.get('zmiana') ?? 0)

  return {
    data: { match, referee, coaches, clubs, cities, players, events, remarks },
    errors,
    warnings,
  }
}
