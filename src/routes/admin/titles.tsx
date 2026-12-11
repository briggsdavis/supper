import { useQuery } from "convex/react"
import { Link } from "react-router"
import { api } from "../../../convex/_generated/api"
import { ButtonLink, Empty, Loading } from "../../components/ui.tsx"

export default function AdminTitles() {
  const titles = useQuery(api.titles.all)
  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-4xl text-paper">Movies</h1>
        <ButtonLink to="/admin/movies/new">New movie</ButtonLink>
      </div>
      <div className="mt-8">
        {titles === undefined ? (
          <Loading />
        ) : titles.length === 0 ? (
          <Empty>No movies yet.</Empty>
        ) : (
          <ul className="divide-y divide-white/5">
            {titles.map((t) => (
              <li key={t._id}>
                <Link
                  to={`/admin/movies/${t._id}`}
                  className="-mx-3 block rounded-lg px-3 py-3 text-paper hover:bg-white/5"
                >
                  {t.name} <span className="text-neutral-500">{t.year}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
