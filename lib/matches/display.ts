// Czyste funkcje formatowania meczów, wspólne dla panelu admina i części publicznej
// (bez typów i zależności żadnej z nich).

export function formatDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-')
  return `${day}.${month}.${year}`
}

export function getCompetitionDisplay(name: string): { label: string; fullName: string; isCompact: boolean } {
  const normalized = name.trim()

  if (normalized === 'Mistrzostwa Świata') return { label: 'MŚ', fullName: normalized, isCompact: false }
  if (normalized === 'Mistrzostwa Europy') return { label: 'ME', fullName: normalized, isCompact: false }
  if (normalized === 'Liga Narodów') return { label: 'LN', fullName: normalized, isCompact: false }
  // Turnieje olimpijskie (mecze uznane przez PZPN, bez statystyk osobno — patrz dokumentacja „Igrzyska Olimpijskie”).
  if (normalized === 'Igrzyska Olimpijskie') return { label: 'IO', fullName: normalized, isCompact: false }
  if (normalized === 'Nieoficjalny') return { label: 'NO', fullName: normalized, isCompact: false }

  return { label: normalized, fullName: normalized, isCompact: false }
}

export function getCompetitionLevelTooltip(competitionName: string, matchLevelName: string | null): string {
  if (!matchLevelName || competitionName === 'Towarzyski' || competitionName === 'Nieoficjalny') {
    return competitionName
  }
  return `${competitionName} - ${matchLevelName}`
}

// Poziom rozgrywek pokazywany obok nazwy (towarzyskie i nieoficjalne go nie mają).
export function shouldShowMatchLevel(competitionName: string, matchLevelName: string | null): boolean {
  return Boolean(matchLevelName && competitionName !== 'Towarzyski' && competitionName !== 'Nieoficjalny')
}

export function formatInitialsAndSurname(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length <= 1) return parts[0] ?? fullName

  const surname = parts[parts.length - 1]
  const initials = parts.slice(0, -1).map((part) => `${part[0]?.toUpperCase() ?? ''}.`).join('')
  return `${initials} ${surname}`.trim()
}

// „Dni do: N” / „Dzisiaj” dla meczu zaplanowanego; null dla meczów w przeszłości.
export function scheduledCountdownLabel(matchDate: string, now: Date = new Date()): string | null {
  const date = new Date(matchDate)
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  date.setHours(0, 0, 0, 0)

  const days = Math.ceil((date.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
  if (days === 0) return 'Dzisiaj'
  if (days > 0) return `Dni do: ${days}`
  return null
}
