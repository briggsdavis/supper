import { useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { Link, useParams } from "react-router"
import { api } from "../../convex/_generated/api"
import { detailColumns, useDetailImage } from "../components/detail-link.tsx"
import { Loading, NotFound, Page } from "../components/ui.tsx"
import { host, recipeImage, youtubeId } from "../lib.ts"
import { recipeTitle } from "../page-meta.ts"
import { jsonLd, usePageMeta } from "../seo.ts"

export default function Recipe() {
  const { slug = "" } = useParams()
  const { preview, imageStyle, headingRef } = useDetailImage("recipes", slug)
  const recipe = useQuery(api.recipes.get, { slug })
  usePageMeta(recipe ? recipeTitle(recipe.name, recipe.title?.name) : undefined, recipe?.summary)
  if (recipe === null) return <NotFound what="recipe" />
  if (!recipe && !preview) return <Loading />
  const yt = youtubeId(recipe?.videoUrl)
  const imageUrl = (recipe && recipeImage(recipe)) ?? preview?.imageUrl ?? null

  return (
    <Page wide>
      {recipe && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={jsonLd({
            "@context": "https://schema.org",
            "@type": "Recipe",
            name: recipe.name,
            description: recipe.summary,
            image: imageUrl ? [imageUrl] : undefined,
            recipeCategory: recipe.course,
            recipeIngredient: recipe.ingredients,
            recipeInstructions: recipe.steps.map((text) => ({ "@type": "HowToStep", text })),
            video: recipe.videoUrl
              ? {
                  "@type": "VideoObject",
                  name: recipe.name,
                  description: recipe.summary,
                  contentUrl: recipe.videoUrl,
                  thumbnailUrl: yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : undefined,
                }
              : undefined,
            author: { "@type": "Organization", name: "Scenes & Supper" },
          })}
        />
      )}
      <div
        className={imageUrl ? detailColumns : undefined}
        data-detail-transition={imageStyle ? true : undefined}
      >
        {imageUrl && (
          <img
            src={imageUrl}
            alt=""
            style={imageStyle}
            className="aspect-video w-full rounded-media bg-neutral-900 object-cover"
          />
        )}
        <div className="min-w-0">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-5xl leading-none font-black tracking-tight text-paper uppercase focus:outline-none md:text-7xl"
          >
            {recipe?.name ?? preview?.name}
          </h1>
          {recipe?.title && (
            <Link
              to={`/movies/${recipe.title.slug}`}
              className="mt-3 inline-block font-mono text-sm text-neutral-400 hover:text-paper"
            >
              From {recipe.title.name.toUpperCase()}
            </Link>
          )}
          <p className="mt-5 max-w-2xl text-lg text-neutral-300">
            {recipe?.summary ?? preview?.description}
          </p>
        </div>
      </div>
      {recipe && <RecipeInstructions recipe={recipe} />}
    </Page>
  )
}

function YouTubeEmbed({ id, title }: { id: string; title: string }) {
  return (
    <div className="aspect-video max-w-4xl overflow-hidden rounded-media border border-white/10">
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${id}`}
        title={title}
        className="h-full w-full"
        allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
    </div>
  )
}

function RecipeInstructions({
  recipe,
}: {
  recipe: NonNullable<FunctionReturnType<typeof api.recipes.get>>
}) {
  const yt = youtubeId(recipe.videoUrl)
  const scene = youtubeId(recipe.sceneVideoUrl)

  return (
    <>
      {scene && (
        <section className="mt-12">
          <h2 className="font-display text-3xl text-paper">The scene</h2>
          <div className="mt-4">
            <YouTubeEmbed id={scene} title={`${recipe.name} scene`} />
          </div>
        </section>
      )}
      {yt ? (
        <section className="mt-12">
          {scene && <h2 className="font-display text-3xl text-paper">Cook along</h2>}
          <div className={scene ? "mt-4" : undefined}>
            <YouTubeEmbed id={yt} title={recipe.name} />
          </div>
        </section>
      ) : (
        recipe.videoUrl && (
          <a
            href={recipe.videoUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-6 inline-block text-paper underline underline-offset-4"
          >
            Watch the video
          </a>
        )
      )}

      <div className="mt-12 grid gap-12 md:grid-cols-[1fr_1.6fr]">
        <section>
          <h2 className="font-display text-3xl text-paper">Ingredients</h2>
          <ul className="mt-4 space-y-2">
            {recipe.ingredients.map((i, n) => (
              <li key={n} className="border-b border-white/5 pb-2 text-neutral-200">
                {i}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="font-display text-3xl text-paper">Steps</h2>
          <ol className="mt-4 space-y-5">
            {recipe.steps.map((s, n) => (
              <li key={n} className="flex gap-4">
                <span className="font-mono text-2xl text-neutral-500">{n + 1}</span>
                <p className="pt-1 text-neutral-200">{s}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {recipe.sourceUrl && (
        <p className="mt-12 font-mono text-sm text-neutral-500">
          Source:{" "}
          <a
            href={recipe.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4 hover:text-paper"
          >
            {host(recipe.sourceUrl)}
          </a>
        </p>
      )}
    </>
  )
}
