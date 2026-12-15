import { useQuery } from "convex/react"
import { Link, useNavigate } from "react-router"
import { api } from "../../../convex/_generated/api"
import { ButtonLink, Empty, Loading } from "../../components/ui.tsx"
import { priceLabel, shortDate, time } from "../../lib.ts"

export default function AdminEvents() {
  const events = useQuery(api.events.all)
  const access = useQuery(api.access.me)
  const isLogistics = access?.role === "logistics"
  const navigate = useNavigate()
  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-4xl text-paper">Experiences</h1>
        {access && !isLogistics && (
          <ButtonLink to="/admin/experiences/new">New experience</ButtonLink>
        )}
      </div>
      <div className="mt-8">
        {events === undefined ? (
          <Loading />
        ) : events.length === 0 ? (
          <Empty>No experiences yet. Add a movie first, then create an experience.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-neutral-500">
              <tr>
                <th className="py-3 font-normal">Date</th>
                <th className="font-normal">Title</th>
                <th className="font-normal">Price</th>
                <th className="font-normal">Sold</th>
                <th className="font-normal">Status</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {events.map((e) => (
                <tr
                  key={e._id}
                  onClick={() =>
                    navigate(`/admin/experiences/${e._id}${isLogistics ? "/guests" : ""}`)
                  }
                  className="cursor-pointer hover:bg-white/5"
                >
                  <td className="py-3 text-neutral-300">
                    {e.comingSoon
                      ? "Coming soon"
                      : `${shortDate(e.startsAt)} · ${time(e.startsAt)}`}
                  </td>
                  <td className="text-paper">{e.title?.name ?? "?"}</td>
                  <td>{priceLabel(e)}</td>
                  <td>
                    {e.sold} / {e.capacity}
                  </td>
                  <td>
                    {e.published ? (
                      <span className="text-emerald-300">Live</span>
                    ) : (
                      <span className="text-neutral-500">Draft</span>
                    )}
                  </td>
                  <td className="pr-3 text-right">
                    <Link
                      to={`/admin/experiences/${e._id}/guests`}
                      onClick={(ev) => ev.stopPropagation()}
                      className="text-neutral-400 hover:text-paper"
                    >
                      Guests
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
