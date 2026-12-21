import Link from 'next/link'
import AdminListLayout from '@/components/admin/AdminListLayout'
import { getAdminActivityCheck } from '@/lib/db/checks'
import type { RawSearchParams } from '@/lib/pagination'
import {
  ACTIVITY_DEFAULTS,
  parseActivityList,
  parseActivitySide,
  parseActivityThreshold,
  type ActivityCheck,
} from '@/lib/admin/activityCheck'
import ActivityCheckClient from './ActivityCheckClient'

type SearchParams = Promise<RawSearchParams>

const firstValue = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

export default async function AdminActivityCheckPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const activeOver = parseActivityThreshold(firstValue(params.over), ACTIVITY_DEFAULTS.activeOver)
  const inactiveUpto = parseActivityThreshold(firstValue(params.upto), ACTIVITY_DEFAULTS.inactiveUpto)

  let check: ActivityCheck | null = null
  let fetchError: string | null = null
  try {
    check = await getAdminActivityCheck(activeOver, inactiveUpto)
  } catch (err) {
    fetchError = err instanceof Error ? err.message : 'Unknown error'
  }

  return (
    <AdminListLayout
      title="Aktywność piłkarzy"
      breadcrumb="Admin · Kontrole"
      fetchError={fetchError}
      headerActions={(
        <Link href="/admin/checks" className="rounded-md border border-neutral-700 px-3 py-1.5 text-xs font-semibold text-neutral-300 hover:bg-neutral-900">
          Wszystkie kontrole
        </Link>
      )}
    >
      {check && (
        <ActivityCheckClient
          check={check}
          initialList={parseActivityList(firstValue(params.list))}
          initialSide={parseActivitySide(firstValue(params.side))}
        />
      )}
    </AdminListLayout>
  )
}
