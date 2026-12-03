export const VOIVODESHIP_OPTIONS = [
  { value: 'Dolnośląskie', label: 'Dolnośląskie' },
  { value: 'Kujawsko-pomorskie', label: 'Kujawsko-pomorskie' },
  { value: 'Lubelskie', label: 'Lubelskie' },
  { value: 'Lubuskie', label: 'Lubuskie' },
  { value: 'Łódzkie', label: 'Łódzkie' },
  { value: 'Małopolskie', label: 'Małopolskie' },
  { value: 'Mazowieckie', label: 'Mazowieckie' },
  { value: 'Opolskie', label: 'Opolskie' },
  { value: 'Podkarpackie', label: 'Podkarpackie' },
  { value: 'Podlaskie', label: 'Podlaskie' },
  { value: 'Pomorskie', label: 'Pomorskie' },
  { value: 'Śląskie', label: 'Śląskie' },
  { value: 'Świętokrzyskie', label: 'Świętokrzyskie' },
  { value: 'Warmińsko-mazurskie', label: 'Warmińsko-mazurskie' },
  { value: 'Wielkopolskie', label: 'Wielkopolskie' },
  { value: 'Zachodniopomorskie', label: 'Zachodniopomorskie' },
] as const

export type VoivodeshipValue = typeof VOIVODESHIP_OPTIONS[number]['value']

/** Województwo z tekstu (np. z pliku importu: „opolskie”, „woj. śląskie”) → wartość listy albo ''. */
export function voivodeshipFromText(text: string | null | undefined): VoivodeshipValue | '' {
  if (!text) return ''
  const wanted = text.trim().toLowerCase().replace(/^(woj\.?|województwo)\s+/, '')
  return VOIVODESHIP_OPTIONS.find((option) => option.value.toLowerCase() === wanted)?.value ?? ''
}
