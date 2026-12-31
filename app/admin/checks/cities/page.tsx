import Link from 'next/link'
import AdminListLayout from '@/components/admin/AdminListLayout'
import { getAdminCityCoordinatesCheck } from '@/lib/db/checks'
import { CITY_COORDINATES_CHECK_LISTS, type CityCoordinatesCheckRow } from '@/lib/admin/cityCoordinatesCheck'

// Kontrole → Współrzędne miast: dwie listy miast bez współrzędnych; wiersz prowadzi do strony miasta
// (tam „Pobierz z Wikidata” albo ręczne wpisanie).
export default async function AdminCityCoordinatesCheckPage() {
  let rows: CityCoordinatesCheckRow[] | null = null
  let fetchError: string | null = null
  try {
    rows = await getAdminCityCoordinatesCheck()
  } catch (err) {
    fetchError = err instanceof Error ? err.message : 'Unknown error'
  }

  return (
    <AdminListLayout
      title="Współrzędne miast"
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
          {CITY_COORDINATES_CHECK_LISTS.map((list) => {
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
                      <li key={row.cityId}>
                        <Link
                          href={`/admin/cities/${row.cityId}`}
                          className="flex flex-wrap items-baseline gap-x-2 rounded-md border border-neutral-800 bg-neutral-900/70 px-3 py-1.5 text-sm hover:bg-neutral-800"
                        >
                          <span className="font-semibold text-neutral-100">{row.cityName || '(bez nazwy)'}</span>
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
