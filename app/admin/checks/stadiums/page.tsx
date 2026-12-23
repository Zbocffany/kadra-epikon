import Link from 'next/link'
import AdminListLayout from '@/components/admin/AdminListLayout'
import { getAdminStadiumCheck } from '@/lib/db/checks'
import { STADIUM_CHECK_LISTS, type StadiumCheckRow } from '@/lib/admin/stadiumCheck'

// Kontrole → Stadiony (103): trzy listy; wiersz prowadzi do meczu (miasto) albo do stadionu (nazwy, brak meczów).
export default async function AdminStadiumCheckPage() {
  let rows: StadiumCheckRow[] | null = null
  let fetchError: string | null = null
  try {
    rows = await getAdminStadiumCheck()
  } catch (err) {
    fetchError = err instanceof Error ? err.message : 'Unknown error'
  }

  return (
    <AdminListLayout
      title="Stadiony"
      breadcrumb="Admin · Kontrole"
      fetchError={fetchError}
      maxWidthClass="max-w-4xl"
      headerActions={(
        <Link href="/admin/checks" className="rounded-md border border-neutral-700 px-3 py-1.5 text-xs font-semibold text-neutral-300 hover:bg-neutral-900">
          Wszystkie kontrole
        </Link>
      )}
    >
      {rows && (
        <div className="space-y-6">
          {STADIUM_CHECK_LISTS.map((list) => {
            const listRows = rows.filter((row) => row.list === list.key)
            return (
              <section key={list.key} className="rounded-xl border border-neutral-800 bg-neutral-950 px-5 py-4">
                <h2 className="text-lg font-semibold text-neutral-100">
                  {list.label}
                  <span className={listRows.length > 0 ? 'ml-2 text-amber-300 light:text-amber-700' : 'ml-2 text-neutral-500'}>{listRows.length}</span>
                </h2>
                <p className="mt-1 text-sm text-neutral-400">{list.description}</p>
                {listRows.length > 0 ? (
                  <ul className="mt-3 space-y-1.5">
                    {listRows.map((row) => (
                      <li key={`${row.matchId ?? ''}:${row.stadiumId}:${row.detail}`}>
                        <Link
                          href={row.matchId ? `/admin/matches/${row.matchId}` : `/admin/stadiums/${row.stadiumId}`}
                          className="flex flex-wrap items-baseline gap-x-2 rounded-md border border-neutral-800 bg-neutral-900/70 px-3 py-1.5 text-sm hover:bg-neutral-800"
                        >
                          <span className="font-semibold text-neutral-100">{row.stadiumName}</span>
                          <span className="text-xs text-neutral-400">{row.detail}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-neutral-500">Brak — wszystko w porządku.</p>
                )}
              </section>
            )
          })}
        </div>
      )}
    </AdminListLayout>
  )
}
