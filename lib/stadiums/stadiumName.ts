// Nazwa stadionu w danym dniu (migracja 103): dawne nazwy mają okresy w tbl_Stadium_Name_Periods, a poza nimi
// obowiązuje obecna nazwa z tbl_Stadiums. Ta sama reguła co stadium_name_on w SQL i clubNameOn u klubów.
//
// Krótka nazwa (do 30 znaków) — tabele na telefonie, wykresy, filtry; pełna — strona meczu i stadionu, dymki,
// wyszukiwarka. Dawna nazwa bez krótkiej wersji to jej pełna nazwa — nigdy dzisiejsza krótka (mecz z 1977 r. na
// Népstadionie nie może pokazać „Puskás”).

export type StadiumNamePeriod = {
  name: string
  short_name: string | null
  // null = od początku; obie daty włącznie (YYYY-MM-DD).
  valid_from: string | null
  valid_to: string
  // Uwaga o obiekcie z tego okresu (np. „stary stadion, rozebrany w 2003 r.”).
  note: string | null
}

export type StadiumNames = {
  name: string
  shortName: string
  note: string | null
}

// Krótka nazwa wymagana przy dłuższych nazwach (decyzja użytkownika 2026-12-23); tyle znaków może mieć krótka.
export const STADIUM_SHORT_NAME_MAX = 30

export function stadiumNeedsShortName(name: string): boolean {
  return name.trim().length > STADIUM_SHORT_NAME_MAX
}

function periodOn(periods: readonly StadiumNamePeriod[], date: string | null | undefined): StadiumNamePeriod | null {
  if (!date) return null
  const day = date.slice(0, 10)
  return periods.find((candidate) => (!candidate.valid_from || candidate.valid_from <= day) && day <= candidate.valid_to) ?? null
}

export function stadiumNamesOn(
  current: { name: string; shortName: string | null },
  periods: readonly StadiumNamePeriod[],
  date: string | null | undefined,
): StadiumNames {
  const period = periodOn(periods, date)
  if (period) return { name: period.name, shortName: period.short_name || period.name, note: period.note }
  return { name: current.name, shortName: current.shortName || current.name, note: null }
}

// Dawne nazwy (bez powtórzeń i bez obecnej — okres z tą samą nazwą niesie tylko uwagę o obiekcie), od najstarszej.
export function stadiumFormerNames(currentName: string, periods: readonly StadiumNamePeriod[]): string[] {
  const sorted = [...periods].sort((a, b) => a.valid_to.localeCompare(b.valid_to))
  return [...new Set(sorted.map((period) => period.name))].filter((name) => name !== currentName)
}

// Etykieta stadionu w formularzu meczu: nazwa z dnia meczu (+ „dziś …”, gdy inna niż obecna), pozostałe nazwy
// w podpowiedzi i wszystkie nazwy do wyszukiwania (wpisanie „Népstadion” znajduje Puskas Ferenc Stadion).
export function stadiumOptionNames(currentName: string, periods: readonly StadiumNamePeriod[], date: string | null | undefined): {
  name: string
  todaySuffix: string | null
  hint: string | null
  searchText: string
} {
  const name = periodOn(periods, date)?.name ?? currentName
  const others = stadiumFormerNames(currentName, periods).filter((other) => other !== name)
  return {
    name,
    todaySuffix: name !== currentName ? `dziś ${currentName}` : null,
    hint: others.length > 0 ? `${name !== currentName ? 'inne nazwy' : 'dawniej'}: ${others.join(', ')}` : null,
    searchText: [currentName, ...periods.map((period) => period.name)].join(' | '),
  }
}
