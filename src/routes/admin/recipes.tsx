import { useQuery } from "convex/react"
import { Link } from "react-router"
import { api } from "../../../convex/_generated/api"
import { ButtonLink, Empty, Loading } from "../../components/ui.tsx"

export default function AdminRecipes() {
  const recipes = useQuery(api.recipes.list, {})
  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-4xl text-paper">Recipes</h1>
        <ButtonLink to="/admin/recipes/new">New recipe</ButtonLink>
      </div>
      <div className="mt-8">
        {recipes === undefined ? (
          <Loading />
        ) : recipes.length === 0 ? (
          <Empty>No recipes yet.</Empty>
        ) : (
          <ul className="divide-y divide-white/5">
            {recipes.map((r) => (
              <li key={r._id}>
                <Link
                  to={`/admin/recipes/${r._id}`}
                  className="-mx-3 block rounded-lg px-3 py-3 text-paper hover:bg-white/5"
                >
                  {r.name} {r.title && <span className="text-neutral-500">{r.title.name}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
