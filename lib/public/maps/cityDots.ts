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

// Okrągłe wartości 1 · 2 · 5 × 10^k (legenda przy dużych liczbach).
function roundStepsBelow(limit: number): number[] {
  const steps: number[] = []
  for (let power = 1; power <= limit; power *= 10) {
    for (const factor of [1, 2, 5]) if (factor * power <= limit) steps.push(factor * power)
  }
  return steps
}

// Wartości w legendzie wielkości: 1, okrągła wartość pośrodku (10 / 5 / 2) i największa — bez powtórzeń. Duże liczby
// (Frekwencja, 2026-12-31: widzowie do 98 513, razem do 3,2 mln): największa okrągła wartość do połowy największej
// (1 · 2 · 5 × 10^k), mniejsza o dwa takie kroki i największa — np. 5 000 · 20 000 · 98 513.
export function dotLegendValues(maxValue: number): number[] {
  if (maxValue <= 0) return []
  if (maxValue >= 1000) {
    const steps = roundStepsBelow(maxValue / 2)
    const middle = steps.length - 1
    return [steps[Math.max(0, middle - 2)], steps[middle], maxValue]
  }
  const middle = maxValue >= 20 ? 10 : maxValue >= 8 ? 5 : maxValue >= 3 ? 2 : null
  return [...new Set([1, middle, maxValue].filter((value): value is number => value !== null && value <= maxValue))].sort((a, b) => a - b)
}
