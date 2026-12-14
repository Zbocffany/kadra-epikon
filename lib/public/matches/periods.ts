// Okresy w kartach V2 — dekady liczone jak dotychczas na karcie Mecze (2021–2030, 2011–2020, …), miesiące i dni
// tygodnia (Mecze → Wg miesięcy / Wg dni tygodnia: mecze ze wszystkich lat razem).

export function decadeStartForYear(year: number): number {
  return Math.floor((year - 1) / 10) * 10 + 1
}

// Miesiąc z daty „RRRR-MM-DD” (1 = styczeń … 12 = grudzień).
export function monthOfDate(date: string): number {
  return Number(date.slice(5, 7))
}

// Dzień tygodnia z daty „RRRR-MM-DD”, od poniedziałku (1 = poniedziałek … 7 = niedziela). Liczone w UTC — data
// z bazy bez przeliczania stref czasowych (strefa przeglądarki nie przesuwa dnia).
export function weekdayOfDate(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  const sundayFirst = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return sundayFirst === 0 ? 7 : sundayFirst
}

// Nazwy: pełna (wiersz tabeli), krótka (oś wykresu), „mecze w …” (dymki).
type PeriodName = { name: string; short: string; inPhrase: string }

export const MONTH_NAMES: Readonly<Record<number, PeriodName>> = {
  1: { name: 'Styczeń', short: 'Sty', inPhrase: 'w styczniu' },
  2: { name: 'Luty', short: 'Lut', inPhrase: 'w lutym' },
  3: { name: 'Marzec', short: 'Mar', inPhrase: 'w marcu' },
  4: { name: 'Kwiecień', short: 'Kwi', inPhrase: 'w kwietniu' },
  5: { name: 'Maj', short: 'Maj', inPhrase: 'w maju' },
  6: { name: 'Czerwiec', short: 'Cze', inPhrase: 'w czerwcu' },
  7: { name: 'Lipiec', short: 'Lip', inPhrase: 'w lipcu' },
  8: { name: 'Sierpień', short: 'Sie', inPhrase: 'w sierpniu' },
  9: { name: 'Wrzesień', short: 'Wrz', inPhrase: 'we wrześniu' },
  10: { name: 'Październik', short: 'Paź', inPhrase: 'w październiku' },
  11: { name: 'Listopad', short: 'Lis', inPhrase: 'w listopadzie' },
  12: { name: 'Grudzień', short: 'Gru', inPhrase: 'w grudniu' },
}

export const WEEKDAY_NAMES: Readonly<Record<number, PeriodName>> = {
  1: { name: 'Poniedziałek', short: 'Pon', inPhrase: 'w poniedziałki' },
  2: { name: 'Wtorek', short: 'Wt', inPhrase: 'we wtorki' },
  3: { name: 'Środa', short: 'Śr', inPhrase: 'w środy' },
  4: { name: 'Czwartek', short: 'Czw', inPhrase: 'w czwartki' },
  5: { name: 'Piątek', short: 'Pt', inPhrase: 'w piątki' },
  6: { name: 'Sobota', short: 'Sob', inPhrase: 'w soboty' },
  7: { name: 'Niedziela', short: 'Nd', inPhrase: 'w niedziele' },
}
