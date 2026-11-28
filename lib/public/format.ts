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

// Porównanie przy wyszukiwaniu: bez wielkości liter i znaków diakrytycznych (Łódź = lodz).
export function normalizeText(value: string): string {
  return value.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '')
}
