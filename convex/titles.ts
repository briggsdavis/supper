import { ConvexError, v } from "convex/values"
import type { Doc } from "./_generated/dataModel"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { cleanCategories } from "./categories"
import { MAX_PINNED, nextPublishedEvent, pinnedTitleIds } from "./homepage"
import { requireAdmin, uniqueSlug, withRecipeImage } from "./lib"
import { removeAllMedia, titleMedia } from "./media"
import { vKind } from "./schema"

export async function withPoster(ctx: QueryCtx, title: Doc<"titles">) {
  return { ...title, posterUrl: title.posterId ? await ctx.storage.getUrl(title.posterId) : null }
}

export type NextShow = { startsAt: number; slug: string; comingSoon: boolean }

// Each title's next published experience: the "showing date" movies sort by.
export async function nextShows(ctx: QueryCtx, after: number) {
  const events = await ctx.db
    .query("events")
    .withIndex("by_published_and_startsAt", (q) => q.eq("published", true).gte("startsAt", after))
    .take(300)
  const next = new Map<string, NextShow>()
  for (const e of events)
    if (!next.has(e.titleId))
      next.set(e.titleId, { startsAt: e.startsAt, slug: e.slug, comingSoon: e.comingSoon === true })
  return next
}

// Every title, for the Movies page to search, filter and sort.
export const list = query({
  args: { after: v.number() },
  handler: async (ctx, args) => {
    const titles = await ctx.db.query("titles").order("desc").take(500)
    const next = await nextShows(ctx, args.after)
    return await Promise.all(
      titles.map(async (t) => ({
        ...(await withPoster(ctx, t)),
        categories: cleanCategories(t.categories) ?? [],
        nextShow: next.get(t._id) ?? null,
      })),
    )
  },
})

// Up to four titles with upcoming dinners, each with its next showtime: the admin's pinned
// titles first, in their order, then the rest soonest first.
export const featured = query({
  args: { after: v.number() },
  handler: async (ctx, args) => {
    const pinned = await pinnedTitleIds(ctx)
    const pinnedEvents = await Promise.all(
      pinned.map((id) => nextPublishedEvent(ctx, id, args.after)),
    )
    const events = await ctx.db
      .query("events")
      .withIndex("by_published_and_startsAt", (q) =>
        q.eq("published", true).gt("startsAt", args.after),
      )
      .take(50)
    const next = new Map<string, (typeof events)[number]>()
    for (const e of pinnedEvents) if (e !== null) next.set(e.titleId, e)
    for (const e of events) if (!next.has(e.titleId)) next.set(e.titleId, e)
    const picks = [...next.values()].slice(0, MAX_PINNED)
    const titles = await Promise.all(
      picks.map(async (e) => ({ event: e, title: await ctx.db.get("titles", e.titleId) })),
    )
    return await Promise.all(
      titles.flatMap(({ event, title: t }) =>
        t === null
          ? []
          : [
              (async () => {
                const recipe = await ctx.db
                  .query("recipes")
                  .withIndex("by_titleId", (q) => q.eq("titleId", t._id))
                  .first()
                return {
                  ...(await withPoster(ctx, t)),
                  recipeName: recipe?.name ?? null,
                  nextShow: {
                    startsAt: event.startsAt,
                    slug: event.slug,
                    comingSoon: event.comingSoon === true,
                  },
                }
              })(),
            ],
      ),
    )
  },
})

export const get = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const title = await ctx.db
      .query("titles")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique()
    if (title === null) return null
    const recipes = await ctx.db
      .query("recipes")
      .withIndex("by_titleId", (q) => q.eq("titleId", title._id))
      .take(50)
    const events = await ctx.db
      .query("events")
      .withIndex("by_titleId", (q) => q.eq("titleId", title._id))
      .take(20)
    return {
      ...(await withPoster(ctx, title)),
      categories: cleanCategories(title.categories) ?? [],
      recipes: await Promise.all(recipes.map((recipe) => withRecipeImage(ctx, recipe))),
      events: events.filter((e) => e.published),
      media: await titleMedia(ctx, title._id),
    }
  },
})

export const all = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx)
    return await ctx.db.query("titles").order("desc").take(200)
  },
})

export const byId = query({
  args: { id: v.id("titles") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const title = await ctx.db.get("titles", args.id)
    if (title === null) return null
    const recipes = await ctx.db
      .query("recipes")
      .withIndex("by_titleId", (q) => q.eq("titleId", title._id))
      .take(100)
    return {
      ...(await withPoster(ctx, title)),
      recipes,
      media: await titleMedia(ctx, title._id),
    }
  },
})

export const save = mutation({
  args: {
    id: v.optional(v.id("titles")),
    name: v.string(),
    kind: vKind,
    year: v.optional(v.number()),
    synopsis: v.string(),
    experience: v.optional(v.string()),
    posterId: v.optional(v.id("_storage")),
    categories: v.optional(v.array(v.string())),
  },
  returns: v.id("titles"),
  handler: async (ctx, { id, ...fields }) => {
    await requireAdmin(ctx)
    const name = fields.name.trim()
    if (!name) throw new ConvexError("Name is required.")
    const slug = await uniqueSlug(
      (s) =>
        ctx.db
          .query("titles")
          .withIndex("by_slug", (q) => q.eq("slug", s))
          .unique(),
      fields.year ? `${name} ${fields.year}` : name,
      id,
    )
    const doc = {
      ...fields,
      name,
      slug,
      synopsis: fields.synopsis.trim(),
      experience: fields.experience?.trim() || undefined,
      categories: cleanCategories(fields.categories),
    }
    if (id === undefined) return await ctx.db.insert("titles", doc)
    const old = await ctx.db.get("titles", id)
    if (old === null) throw new ConvexError("Title not found.")
    if (old.posterId && old.posterId !== doc.posterId) await ctx.storage.delete(old.posterId)
    await ctx.db.replace("titles", id, doc)
    return id
  },
})

export const remove = mutation({
  args: { id: v.id("titles") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const event = await ctx.db
      .query("events")
      .withIndex("by_titleId", (q) => q.eq("titleId", args.id))
      .first()
    if (event !== null) throw new ConvexError("Delete this title's dinners first.")
    const recipes = await ctx.db
      .query("recipes")
      .withIndex("by_titleId", (q) => q.eq("titleId", args.id))
      .take(200)
    // Recipes stay, as standalone recipes.
    for (const r of recipes) await ctx.db.patch("recipes", r._id, { titleId: undefined })
    const comments = await ctx.db
      .query("comments")
      .withIndex("by_titleId", (q) => q.eq("titleId", args.id))
      .take(1000)
    for (const c of comments) await ctx.db.delete("comments", c._id)
    await removeAllMedia(ctx, args.id)
    const title = await ctx.db.get("titles", args.id)
    if (title?.posterId) await ctx.storage.delete(title.posterId)
    await ctx.db.delete("titles", args.id)
    const home = await ctx.db.query("homepage").first()
    if (home?.pinnedTitleIds.includes(args.id))
      await ctx.db.patch("homepage", home._id, {
        pinnedTitleIds: home.pinnedTitleIds.filter((id) => id !== args.id),
      })
    return null
  },
})

export const uploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireAdmin(ctx)
    return await ctx.storage.generateUploadUrl()
  },
})
