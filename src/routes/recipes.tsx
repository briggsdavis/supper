import { ListBullets, SquaresFour } from "@phosphor-icons/react"
import { useQuery } from "convex/react"
import { api } from "../../convex/_generated/api"
import {
  browse,
  BrowseControls,
  countCategories,
  useBrowse,
} from "../components/browse-controls.tsx"
import ChromeArrow from "../components/chrome-arrow.tsx"
import { DetailLink } from "../components/detail-link.tsx"
import { Empty, Heading, Loading, Page, Select } from "../components/ui.tsx"
import { recipeImage, TODAY } from "../lib.ts"
import { PAGES } from "../page-meta.ts"
import { usePageMeta } from "../seo.ts"

const COURSES = ["To start", "Main", "Dessert", "Drink"]

export default function Recipes() {
  const b = useBrowse()
  const { params, update, search } = b
  const course = params.get("course") ?? ""
  const movie = params.get("movie") ?? ""
  const view = params.get("view") === "list" ? "list" : "gallery"
  const recipes = useQuery(api.recipes.list, { after: TODAY })
  usePageMeta(...PAGES["/recipes"])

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
  const shown =
    recipes &&
    browse(
      recipes.filter(
        (r) => (!course || r.course === course) && (!movie || r.title?.slug === movie),
      ),
      (r) => ({
        name: r.name,
        kind: r.title?.kind,
        categories: r.title?.categories ?? [],
        showing: r.showing,
        year: r.title?.year ?? null,
      }),
      b,
      (r) => [r.summary, r.title?.name ?? "", ...r.ingredients],
    )

  return (
    <Page wide className="max-sm:px-4">
      <Heading chrome className="text-center font-black tracking-tight uppercase">
        Recipes
      </Heading>
      <p className="mx-auto mt-4 max-w-xl text-center text-neutral-400">
        Every dish from every dinner. Cook it at home.
      </p>
      <div className="mt-8">
        <BrowseControls
          b={b}
          categories={countCategories(recipes, (r) => r.title?.categories ?? [])}
          total={recipes?.length ?? 0}
          placeholder="Search dishes, ingredients or movies"
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {movies.length > 1 && (
          <Select
            value={movie}
            onChange={(e) => update("movie", e.target.value)}
            aria-label="Search by movie"
            className="w-auto! max-w-xs pr-10"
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
                className={`supper-chip rounded-full border px-4 py-2 text-xs transition-colors ${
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
        <div
          role="group"
          aria-label="View"
          className="ml-auto inline-flex rounded-full border border-white/15 p-1 max-sm:ml-0"
        >
          {(
            [
              ["gallery", "Gallery view", SquaresFour],
              ["list", "List view", ListBullets],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              aria-label={label}
              title={label}
              onClick={() => update("view", value === "gallery" ? "" : value)}
              className={`supper-chip inline-flex size-8 items-center justify-center rounded-full transition-colors ${view === value ? "bg-paper text-neutral-950" : "text-paper hover:text-white"}`}
            >
              <Icon size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-8">
        {shown === undefined ? (
          <Loading />
        ) : shown.length === 0 ? (
          <Empty>
            {search || course || movie || b.kind || b.category
              ? "No recipes match that."
              : "No recipes yet."}
          </Empty>
        ) : (
          <div
            key={`${view}|${course}|${movie}|${b.kind}|${b.category}|${b.sort}`}
            className={`motion-safe:animate-[supper-view-in_0.55s_var(--ease-site)_both] ${
              view === "list"
                ? "divide-y divide-white/10 border-y border-white/10"
                : "grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 [&>a]:relative"
            }`}
          >
            {shown.map((r) => {
              const imageUrl = recipeImage(r)
              return (
                <DetailLink
                  key={r._id}
                  section="recipes"
                  slug={r.slug}
                  preview={{ name: r.name, imageUrl, description: r.summary }}
                  className={
                    view === "list"
                      ? "group flex items-center gap-5 py-4"
                      : "group block overflow-hidden rounded-xl bg-neutral-950 transition-transform duration-700 ease-site hover:z-10 hover:scale-124 focus-visible:z-10 focus-visible:scale-124 motion-reduce:transition-none max-md:hover:scale-106 max-md:focus-visible:scale-106"
                  }
                >
                  {(imageStyle) =>
                    view === "list" ? (
                      <>
                        <div className="aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-neutral-900 max-sm:w-24">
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
                          <h2 className="truncate font-display text-xl font-black tracking-tight text-paper uppercase">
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
                        <div className="aspect-video overflow-hidden bg-neutral-900">
                          {imageUrl && (
                            <img
                              src={imageUrl}
                              alt=""
                              style={imageStyle}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="px-4 pt-3 pb-5">
                          <p className="font-mono text-xs text-neutral-500">
                            {[r.course, r.title?.name.toUpperCase()].filter(Boolean).join(" · ")}
                          </p>
                          <h2 className="mt-1 flex items-center justify-between gap-3 font-display text-2xl font-black tracking-tight text-paper uppercase">
                            <span className="min-w-0">{r.name}</span>
                            <ChromeArrow />
                          </h2>
                          <p className="mt-1 line-clamp-2 text-sm text-neutral-400">{r.summary}</p>
                        </div>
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
