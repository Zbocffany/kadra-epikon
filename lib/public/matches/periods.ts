// Okresy w kartach V2 — dekady liczone jak dotychczas na karcie Mecze (2021–2030, 2011–2020, …).

export function decadeStartForYear(year: number): number {
  return Math.floor((year - 1) / 10) * 10 + 1
}
