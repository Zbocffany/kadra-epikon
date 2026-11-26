// Klucze rozgrywek i etapów używane przez publiczne filtry (wspólne dla wszystkich kart).

export type CompetitionKey = 'WORLD_CUP' | 'EURO' | 'NATIONS_LEAGUE' | 'FRIENDLY' | 'OTHER'
export type StageKey = 'TOURNAMENT' | 'QUALIFIERS' | 'PLAYOFFS'

export function mapCompetitionNameToFilterKey(name: string | null): CompetitionKey {
  if (name === 'Mistrzostwa Świata') return 'WORLD_CUP'
  if (name === 'Mistrzostwa Europy') return 'EURO'
  if (name === 'Liga Narodów') return 'NATIONS_LEAGUE'
  if (name === 'Towarzyski') return 'FRIENDLY'
  return 'OTHER'
}

export function mapLevelNameToStageKey(name: string | null): StageKey {
  if (name === 'Eliminacje') return 'QUALIFIERS'
  if (name === 'Baraż') return 'PLAYOFFS'
  return 'TOURNAMENT'
}
