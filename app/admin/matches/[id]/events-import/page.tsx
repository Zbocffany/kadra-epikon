import { notFound } from 'next/navigation'
import { getAdminMatchDetails } from '@/lib/db/matches'
import EventImportClient from './EventImportClient'

export default async function EventImportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const match = await getAdminMatchDetails(id)
  if (!match) notFound()
  return <EventImportClient matchId={match.id} title={`${match.home_team_name} – ${match.away_team_name}, ${match.match_date}`} />
}
