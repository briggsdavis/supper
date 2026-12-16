import { useQuery } from "convex/react"
import { api } from "../../convex/_generated/api"
import {
  browse,
  BrowseControls,
  countCategories,
  useBrowse,
} from "../components/browse-controls.tsx"
import { DetailLink } from "../components/detail-link.tsx"
import Suggestions from "../components/suggestions.tsx"
import { Empty, Heading, Loading, Page, Poster } from "../components/ui.tsx"
import { showtime, TODAY } from "../lib.ts"
import { PAGES } from "../page-meta.ts"
import { usePageMeta } from "../seo.ts"

export default function Titles() {
  const b = useBrowse()
  const search = b.search
  const all = useQuery(api.titles.list, { after: TODAY })
  const titles =
    all &&
    browse(
      all,
      (t) => ({
        name: t.name,
        kind: t.kind,
        categories: t.categories,
        showing: t.nextShow ? t.nextShow.startsAt : null,
        year: t.year ?? null,
      }),
      b,
      (t) => [t.synopsis],
    )
  usePageMeta(...PAGES["/movies"])

  return (
    <Page wide className="max-sm:px-4">
      <Heading chrome className="text-center font-black tracking-tight uppercase">
        Scenes
      </Heading>
      <p className="mx-auto mt-4 max-w-xl text-center text-neutral-400">
        Find a movie or show and cook what's on screen.
      </p>
      <div className="mt-8">
        <BrowseControls
          b={b}
          categories={countCategories(all, (t) => t.categories)}
          total={all?.length ?? 0}
          placeholder="Search movies and shows"
        />
      </div>
      <div className="mt-10">
        {titles === undefined ? (
          <Loading />
        ) : titles.length === 0 ? (
          <Empty>
            {search
              ? `Nothing for "${search}" yet. Suggest it below.`
              : b.kind || b.category
                ? "Nothing matches those filters."
                : "No titles yet."}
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
                      {t.kind === "show" ? "TV show" : "Movie"}
                      {t.year ? ` · ${t.year}` : ""}
                    </p>
                    {t.nextShow && (
                      <p className="mt-0.5 font-mono text-xs text-neutral-300">
                        Showing {showtime(t.nextShow)}
                      </p>
                    )}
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
