import { ListBullets, SquaresFour } from "@phosphor-icons/react"
import { useQuery } from "convex/react"
import { useSearchParams } from "react-router"
import { api } from "../../convex/_generated/api"
import { DetailLink } from "../components/detail-link.tsx"
import { Empty, Heading, Input, Loading, Page, Select } from "../components/ui.tsx"
import { youtubeId } from "../lib.ts"
import { usePageMeta } from "../seo.ts"

const COURSES = ["To start", "Main", "Dessert", "Drink"]

export default function Recipes() {
  const [params, setParams] = useSearchParams()
  const search = params.get("q") ?? ""
  const course = params.get("course") ?? ""
  const movie = params.get("movie") ?? ""
  const view = params.get("view") === "list" ? "list" : "gallery"
  const recipes = useQuery(api.recipes.list)
  usePageMeta(
    "Recipes",
    "Every dish from every Scenes & Supper dinner, with ingredients and steps. Search by movie and cook it at home.",
  )

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true, preventScrollReset: true })
  }

  const courses = recipes
    ? [
        ...COURSES.filter((c) => recipes.some((r) => r.course === c)),
        ...new Set(recipes.map((r) => r.course).filter((c) => c && !COURSES.includes(c))),
      ]
    : []
  const movies = recipes
    ? [
        ...new Map(
          recipes.flatMap((r) => (r.title ? [[r.title.slug, r.title] as const] : [])),
        ).values(),
      ].sort((a, b) => a.name.localeCompare(b.name))
    : []
  const q = search.trim().toLowerCase()
  const shown = recipes?.filter(
    (r) =>
      (!course || r.course === course) &&
      (!movie || r.title?.slug === movie) &&
      (!q ||
        [r.name, r.summary, r.title?.name, ...r.ingredients].some((s) =>
          s?.toLowerCase().includes(q),
        )),
  )

  return (
    <Page wide className="max-sm:px-4">
      <Heading chrome className="font-black tracking-tight uppercase">
        Recipes
      </Heading>
      <p className="mt-4 max-w-xl text-neutral-400">
        Every dish from every dinner. Cook it at home.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Input
          type="search"
          value={search}
          onChange={(e) => update("q", e.target.value)}
          placeholder="Search dishes, ingredients or movies"
          aria-label="Search recipes"
          className="max-w-md"
        />
        {movies.length > 1 && (
          <Select
            value={movie}
            onChange={(e) => update("movie", e.target.value)}
            aria-label="Search by movie"
            className="w-auto max-w-xs pr-10"
          >
            <option value="">All movies</option>
            {movies.map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.name}
                {m.year ? ` (${m.year})` : ""}
              </option>
            ))}
          </Select>
        )}
        {courses.length > 1 && (
          <div role="group" aria-label="Filter by course" className="flex flex-wrap gap-2">
            {["", ...courses].map((c) => (
              <button
                key={c || "all"}
                type="button"
                aria-pressed={course === c}
                onClick={() => update("course", c ?? "")}
                className={`rounded-full border px-4 py-2 text-xs transition ${
                  course === c
                    ? "border-paper bg-paper text-neutral-950"
                    : "border-white/15 text-paper hover:border-white/40"
                }`}
              >
                {c || "All"}
              </button>
            ))}
          </div>
        )}
      </div>
      <div
        role="group"
        aria-label="View"
        className="mt-6 inline-flex rounded-full border border-white/15 p-1"
      >
        {(
          [
            ["gallery", "Gallery", SquaresFour],
            ["list", "List", ListBullets],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            aria-pressed={view === value}
            onClick={() => update("view", value === "gallery" ? "" : value)}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs transition ${view === value ? "bg-paper text-neutral-950" : "text-paper hover:text-white"}`}
          >
            <Icon size={16} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      <div className="mt-8">
        {shown === undefined ? (
          <Loading />
        ) : shown.length === 0 ? (
          <Empty>{search || course || movie ? "No recipes match that." : "No recipes yet."}</Empty>
        ) : (
          <div
            key={`${view}|${course}|${movie}`}
            className={`motion-safe:animate-[supper-view-in_0.55s_var(--ease-site)_both] ${
              view === "list"
                ? "divide-y divide-white/10 border-y border-white/10"
                : "grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3"
            }`}
          >
            {shown.map((r) => {
              const yt = youtubeId(r.videoUrl)
              const imageUrl =
                r.imageUrl ?? (yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : null)
              return (
                <DetailLink
                  key={r._id}
                  section="recipes"
                  slug={r.slug}
                  preview={{ name: r.name, imageUrl, description: r.summary }}
                  className={view === "list" ? "group flex items-center gap-5 py-4" : "group"}
                >
                  {(imageStyle) =>
                    view === "list" ? (
                      <>
                        <div className="aspect-video w-32 shrink-0 overflow-hidden rounded-media bg-neutral-900 max-sm:w-24">
                          {imageUrl && (
                            <img
                              src={imageUrl}
                              alt=""
                              style={imageStyle}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover opacity-90 transition group-hover:opacity-100"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h2 className="truncate font-display text-xl font-bold tracking-tight text-paper uppercase">
                            {r.name}
                          </h2>
                          <p className="mt-0.5 line-clamp-1 text-sm text-neutral-400">
                            {r.summary}
                          </p>
                        </div>
                        <p className="shrink-0 text-right font-mono text-xs text-neutral-500 max-sm:hidden">
                          {r.title?.name.toUpperCase()}
                          {r.course && <span className="block">{r.course}</span>}
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="aspect-video overflow-hidden rounded-media bg-neutral-900">
                          {imageUrl && (
                            <img
                              src={imageUrl}
                              alt=""
                              style={imageStyle}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover opacity-90 transition group-hover:opacity-100 motion-safe:group-hover:scale-[1.03]"
                            />
                          )}
                        </div>
                        <p className="mt-3 font-mono text-xs text-neutral-500">
                          {[r.course, r.title?.name.toUpperCase()].filter(Boolean).join(" · ")}
                        </p>
                        <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-paper uppercase">
                          {r.name}
                        </h2>
                        <p className="mt-1 line-clamp-2 text-sm text-neutral-400">{r.summary}</p>
                      </>
                    )
                  }
                </DetailLink>
              )
            })}
          </div>
        )}
      </div>
    </Page>
  )
}
