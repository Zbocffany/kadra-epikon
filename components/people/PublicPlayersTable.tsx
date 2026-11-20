'use client'

import { useMemo } from 'react'
import PublicPlayersV2 from '@/components/people/PublicPlayersV2'
import { decodePlayersPayload, type PlayersPayload } from '@/lib/players/publicPlayersPayload'

export default function PublicPlayersTable({ payload, initialSearch }: { payload: PlayersPayload; initialSearch?: string }) {
  const players = useMemo(() => decodePlayersPayload(payload), [payload])

  return <PublicPlayersV2 players={players} initialSearch={initialSearch ?? ''} basePath="/people" />
}
