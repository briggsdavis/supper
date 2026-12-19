import { v } from "convex/values"
import type { Id } from "./_generated/dataModel"
import { query } from "./_generated/server"

const vMeta = v.union(
  v.null(),
  v.object({
    kind: v.union(v.literal("event"), v.literal("title"), v.literal("recipe")),
    name: v.string(),
    movie: v.union(v.string(), v.null()),
    startsAt: v.union(v.number(), v.null()),
    description: v.string(),
    imageUrl: v.union(v.string(), v.null()),
    event: v.optional(
      v.object({
        venue: v.union(v.string(), v.null()),
        address: v.string(),
        priceCents: v.number(),
        soldOut: v.boolean(),
        runtimeMinutes: v.union(v.number(), v.null()),
      }),
    ),
  }),
)

export const meta = query({
  args: {
    kind: v.union(v.literal("event"), v.literal("title"), v.literal("recipe")),
    slug: v.string(),
  },
  returns: vMeta,
  handler: async (ctx, { kind, slug }) => {
    const poster = async (id: Id<"_storage"> | undefined) =>
      id ? await ctx.storage.getUrl(id) : null
    if (kind === "event") {
      const event = await ctx.db
        .query("events")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique()
      if (!event?.published) return null
      const title = await ctx.db.get("titles", event.titleId)
      return {
        kind,
        name: title?.name ?? "Dinner",
        movie: title?.name ?? null,
        startsAt: event.comingSoon ? null : event.startsAt,
        description: title?.synopsis ?? "",
        imageUrl: (await poster(event.shareImageId)) ?? (await poster(title?.posterId)),
        event: {
          venue: event.venue ?? null,
          address: event.address,
          priceCents: event.priceCents,
          soldOut: event.sold >= event.capacity,
          runtimeMinutes: event.runtimeMinutes ?? null,
        },
      }
    }
    if (kind === "title") {
      const title = await ctx.db
        .query("titles")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique()
      if (!title) return null
      return {
        kind,
        name: title.name,
        movie: null,
        startsAt: null,
        description: title.experience ?? title.synopsis,
        imageUrl: await poster(title.posterId),
      }
    }
    const recipe = await ctx.db
      .query("recipes")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique()
    if (!recipe) return null
    const title = recipe.titleId ? await ctx.db.get("titles", recipe.titleId) : null
    return {
      kind,
      name: recipe.name,
      movie: title?.name ?? null,
      startsAt: null,
      description: recipe.summary,
      imageUrl: (await poster(recipe.imageId)) ?? (await poster(title?.posterId)),
    }
  },
})

export const sitemap = query({
  args: {},
  returns: v.array(v.object({ path: v.string(), updated: v.number() })),
  handler: async (ctx) => {
    const out: { path: string; updated: number }[] = []
    const events = await ctx.db
      .query("events")
      .withIndex("by_published_and_startsAt", (q) => q.eq("published", true))
      .order("desc")
      .take(500)
    for (const e of events) out.push({ path: `/experiences/${e.slug}`, updated: e._creationTime })
    for (const t of await ctx.db.query("titles").take(1000))
      out.push({ path: `/movies/${t.slug}`, updated: t._creationTime })
    for (const r of await ctx.db.query("recipes").take(2000))
      out.push({ path: `/recipes/${r.slug}`, updated: r._creationTime })
    return out
  },
})

// Everything the Site reference page lists.
export const reference = query({
  args: {},
  returns: v.object({
    events: v.array(
      v.object({
        slug: v.string(),
        name: v.string(),
        startsAt: v.number(),
        comingSoon: v.boolean(),
        venue: v.union(v.string(), v.null()),
        address: v.string(),
        priceCents: v.number(),
        soldOut: v.boolean(),
      }),
    ),
    movies: v.array(v.object({ slug: v.string(), name: v.string() })),
    recipes: v.array(
      v.object({ slug: v.string(), name: v.string(), movie: v.union(v.string(), v.null()) }),
    ),
  }),
  handler: async (ctx) => {
    const titles = await ctx.db.query("titles").take(1000)
    const names = new Map(titles.map((t) => [t._id as string, t.name]))
    const events = await ctx.db
      .query("events")
      .withIndex("by_published_and_startsAt", (q) => q.eq("published", true))
      .order("desc")
      .take(100)
    const recipes = await ctx.db.query("recipes").take(2000)
    return {
      events: events.reverse().map((e) => ({
        slug: e.slug,
        name: names.get(e.titleId) ?? "Dinner",
        startsAt: e.startsAt,
        comingSoon: e.comingSoon ?? false,
        venue: e.venue ?? null,
        address: e.address,
        priceCents: e.priceCents,
        soldOut: e.sold >= e.capacity,
      })),
      movies: titles
        .map((t) => ({ slug: t.slug, name: t.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      recipes: recipes
        .map((r) => ({
          slug: r.slug,
          name: r.name,
          movie: r.titleId ? (names.get(r.titleId) ?? null) : null,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }
  },
})
