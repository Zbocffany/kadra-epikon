// Kropki miast na mapie (Miasta i stadiony → Ogólne → Wszystkie → Mapa, decyzje użytkownika 2026-12-30): pole kropki
// proporcjonalne do wartości (promień ∝ pierwiastek), duże pod małymi, jeden kolor. Skala z największej kropki w ujęciu.

// Najmniejszy promień na ekranie (px) — miasto z jednym meczem nadal widać i da się je wskazać.
export const DOT_MIN_PX = 3
// Promień kropki o wartości 1 najwyżej taki (w skali `maxPx` = 22): przy małych liczbach (1–4 stadiony) kropki nie rosną
// do rozmiaru Warszawy z 91 meczami — 171 miast z jednym stadionem zakryłoby Europę.
const UNIT_CAP_PX = 6
const REFERENCE_MAX_PX = 22

// Promień kropki (px na ekranie) dla wartości; `maxPx` — promień największej wartości w ujęciu (telefon — mniejszy).
export function dotRadiusScale(maxValue: number, maxPx: number): (value: number) => number {
  const unit = maxValue > 0 ? Math.min(maxPx / Math.sqrt(maxValue), (UNIT_CAP_PX * maxPx) / REFERENCE_MAX_PX) : 0
  return (value) => Math.max(DOT_MIN_PX, unit * Math.sqrt(Math.max(value, 0)))
}

// Wartości w legendzie wielkości: 1, okrągła wartość pośrodku (10 / 5 / 2) i największa — bez powtórzeń.
export function dotLegendValues(maxValue: number): number[] {
  if (maxValue <= 0) return []
  const middle = maxValue >= 20 ? 10 : maxValue >= 8 ? 5 : maxValue >= 3 ? 2 : null
  return [...new Set([1, middle, maxValue].filter((value): value is number => value !== null && value <= maxValue))].sort((a, b) => a - b)
}
