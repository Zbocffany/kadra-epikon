// Drobne formatowanie tekstów kart Kadra V2 (liczby, odmiana, wyszukiwanie) — bez zależności serwerowych.

export function formatNumber(value: number): string {
  return value.toLocaleString('pl-PL')
}

// Okres w latach: „2002–2013”, a przy jednym roku sam rok („2005”).
export function formatYearRange(from: number, to: number): string {
  return from === to ? String(from) : `${from}–${to}`
}

// Odmiana po liczebniku: 1 mecz, 2–4 mecze (poza 12–14), 5+ meczów.
export function pluralPl(count: number, one: string, few: string, many: string): string {
  if (count === 1) return one
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
}

const DAY_MS = 86_400_000
const utcOf = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))

// Czas między datami w latach kalendarzowych i dniach: „7 lat 336 dni”, „1 rok”, „45 dni”.
export function formatDateSpan(from: string, to: string): string {
  const start = new Date(utcOf(from))
  const end = utcOf(to)
  const anniversary = (years: number) => Date.UTC(start.getUTCFullYear() + years, start.getUTCMonth(), start.getUTCDate())
  let years = new Date(end).getUTCFullYear() - start.getUTCFullYear()
  if (years > 0 && anniversary(years) > end) years -= 1
  const days = Math.round((end - anniversary(Math.max(years, 0))) / DAY_MS)
  const parts: string[] = []
  if (years > 0) parts.push(`${years} ${pluralPl(years, 'rok', 'lata', 'lat')}`)
  if (days > 0 || parts.length === 0) parts.push(`${days} ${pluralPl(days, 'dzień', 'dni', 'dni')}`)
  return parts.join(' ')
}

// Porównanie przy wyszukiwaniu: bez wielkości liter i znaków diakrytycznych (Łódź = lodz).
export function normalizeText(value: string): string {
  return value.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '')
}
