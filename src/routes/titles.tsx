import { useQuery } from "convex/react"
import { useSearchParams } from "react-router"
import { api } from "../../convex/_generated/api"
import { DetailLink } from "../components/detail-link.tsx"
import Suggestions from "../components/suggestions.tsx"
import { Empty, Heading, Input, Loading, Page, Poster } from "../components/ui.tsx"
import { usePageMeta } from "../seo.ts"

export default function Titles() {
  const [params, setParams] = useSearchParams()
  const search = params.get("q") ?? ""
  const titles = useQuery(api.titles.list, { search })
  usePageMeta(
    "Scenes",
    "Find a movie or show and cook the food you see on screen. Recipes from every Scenes & Supper dinner.",
  )

  return (
    <Page wide className="max-sm:px-4">
      <Heading chrome className="text-center font-black tracking-tight uppercase">
        Scenes
      </Heading>
      <p className="mx-auto mt-4 max-w-xl text-center text-neutral-400">
        Find a movie or show and cook what's on screen.
      </p>
      <Input
        type="search"
        value={search}
        onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
        placeholder="Search movies and shows"
        aria-label="Search movies and shows"
        className="mx-auto mt-8 block max-w-md"
      />
      <div className="mt-10">
        {titles === undefined ? (
          <Loading />
        ) : titles.length === 0 ? (
          <Empty>
            {search ? `Nothing for "${search}" yet. Suggest it below.` : "No titles yet."}
          </Empty>
        ) : (
          <div className="grid grid-cols-2 gap-x-7 gap-y-10 sm:gap-x-9 sm:gap-y-12 md:grid-cols-3 xl:grid-cols-4">
            {titles.map((t) => (
              <DetailLink
                key={t._id}
                section="movies"
                slug={t.slug}
                preview={{ name: t.name, imageUrl: t.posterUrl, description: t.synopsis }}
                className="group"
              >
                {(posterStyle) => (
                  <>
                    <Poster
                      url={t.posterUrl}
                      name={t.name}
                      style={posterStyle}
                      imgClassName="transition-transform duration-700 ease-site group-hover:scale-110 group-focus-visible:scale-110 motion-reduce:transition-none"
                    />
                    <p className="mt-3 font-display text-lg font-black text-paper uppercase">
                      {t.name}
                    </p>
                    <p className="font-mono text-xs text-neutral-500">
                      {t.kind === "show" ? "Show" : "Movie"}
                      {t.year ? ` · ${t.year}` : ""}
                    </p>
                  </>
                )}
              </DetailLink>
            ))}
          </div>
        )}
      </div>
      <div className="mx-auto mt-16 max-w-2xl border-t border-white/10 pt-12">
        <Suggestions />
      </div>
    </Page>
  )
}
