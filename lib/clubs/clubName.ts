// Nazwa klubu w danym dniu (migracja 071): dawne nazwy mają okresy w tbl_Club_Name_Periods,
// a poza nimi obowiązuje obecna nazwa z tbl_Clubs. Ta sama reguła co club_name_on w SQL.

export type ClubNamePeriod = {
  name: string
  // null = od początku; obie daty włącznie (YYYY-MM-DD).
  valid_from: string | null
  valid_to: string
}

export function clubNameOn(currentName: string, periods: readonly ClubNamePeriod[], date: string | null | undefined): string {
  if (!date) return currentName
  const day = date.slice(0, 10)
  const period = periods.find((candidate) => (!candidate.valid_from || candidate.valid_from <= day) && day <= candidate.valid_to)
  return period?.name ?? currentName
}

// Etykieta klubu w formularzu meczu: nazwa z dnia meczu (+ „dziś …”, gdy inna niż obecna), pozostałe nazwy
// w podpowiedzi i wszystkie nazwy do wyszukiwania (wpisanie „CWKS” znajduje Legię).
export function clubOptionNames(currentName: string, periods: readonly ClubNamePeriod[], date: string | null | undefined): {
  name: string
  todaySuffix: string | null
  hint: string | null
  searchText: string
} {
  const name = clubNameOn(currentName, periods, date)
  const others = [...new Set(periods.map((period) => period.name))].filter((other) => other !== name && other !== currentName)
  return {
    name,
    todaySuffix: name !== currentName ? `dziś ${currentName}` : null,
    hint: others.length > 0 ? `${name !== currentName ? 'inne nazwy' : 'dawniej'}: ${others.join(', ')}` : null,
    searchText: [currentName, ...periods.map((period) => period.name)].join(' | '),
  }
}
