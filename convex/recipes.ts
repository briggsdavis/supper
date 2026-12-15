import { ConvexError, v } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type QueryCtx,
} from "./_generated/server"
import { cleanCategories } from "./categories"
import { requireAdmin, uniqueSlug, withRecipeImage } from "./lib"
import { nextShows, withPoster } from "./titles"

const titleOf = (ctx: QueryCtx, recipe: Doc<"recipes">) =>
  recipe.titleId ? ctx.db.get("titles", recipe.titleId) : null
const eventOf = (ctx: QueryCtx, recipe: Doc<"recipes">) =>
  recipe.eventId ? ctx.db.get("events", recipe.eventId) : null

export const get = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const recipe = await ctx.db
      .query("recipes")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique()
    if (recipe === null) return null
    const title = await titleOf(ctx, recipe)
    const event = await eventOf(ctx, recipe)
    return {
      ...(await withRecipeImage(ctx, recipe)),
      title: title && (await withPoster(ctx, title)),
      event:
        event?.published === true
          ? { slug: event.slug, startsAt: event.startsAt, comingSoon: event.comingSoon === true }
          : null,
    }
  },
})

export const latest = query({
  args: {},
  handler: async (ctx) => {
    const recipes = await ctx.db.query("recipes").order("desc").take(6)
    return await Promise.all(recipes.map(async (r) => ({ ...r, title: await titleOf(ctx, r) })))
  },
})

// Every recipe, for the Recipes page to search, filter and sort.
export const list = query({
  args: { after: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const recipes = await ctx.db.query("recipes").order("desc").take(500)
    const next = await nextShows(ctx, args.after ?? 0)
    const titles = new Map<Id<"titles">, Doc<"titles"> | null>()
    for (const id of new Set(recipes.flatMap((r) => (r.titleId ? [r.titleId] : []))))
      titles.set(id, await ctx.db.get("titles", id))
    return await Promise.all(
      recipes.map(async (r) => {
        const title = r.titleId ? titles.get(r.titleId) : null
        const event = await eventOf(ctx, r)
        return {
          ...(await withRecipeImage(ctx, r)),
          title: title
            ? {
                name: title.name,
                slug: title.slug,
                year: title.year,
                kind: title.kind,
                categories: cleanCategories(title.categories) ?? [],
              }
            : null,
          // The linked experience's date, else the movie's next showing.
          showing:
            event?.published && !event.comingSoon
              ? event.startsAt
              : title
                ? (next.get(title._id)?.startsAt ?? null)
                : null,
        }
      }),
    )
  },
})

export const featured = query({
  args: {},
  handler: async (ctx) => {
    const recipes = await ctx.db.query("recipes").take(50)
    const withImages = recipes.filter((r) => r.imageId).slice(0, 6)
    return await Promise.all(
      withImages.map(async (r) => ({
        ...(await withRecipeImage(ctx, r)),
        title: await titleOf(ctx, r),
      })),
    )
  },
})

export const byId = query({
  args: { id: v.id("recipes") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const recipe = await ctx.db.get("recipes", args.id)
    return recipe && (await withRecipeImage(ctx, recipe))
  },
})

const clean = (lines: string[]) => lines.map((l) => l.trim()).filter(Boolean)

export const save = mutation({
  args: {
    id: v.optional(v.id("recipes")),
    titleId: v.optional(v.id("titles")),
    eventId: v.optional(v.id("events")),
    name: v.string(),
    summary: v.string(),
    course: v.optional(v.string()),
    imageId: v.optional(v.id("_storage")),
    videoUrl: v.optional(v.string()),
    sceneVideoUrl: v.optional(v.string()),
    sourceUrl: v.optional(v.string()),
    ingredients: v.array(v.string()),
    steps: v.array(v.string()),
  },
  returns: v.id("recipes"),
  handler: async (ctx, { id, ...fields }) => {
    await requireAdmin(ctx)
    const name = fields.name.trim()
    if (!name) throw new ConvexError("Name is required.")
    const title = fields.titleId ? await ctx.db.get("titles", fields.titleId) : null
    if (fields.titleId && title === null) throw new ConvexError("Movie not found.")
    const event = fields.eventId ? await ctx.db.get("events", fields.eventId) : null
    if (fields.eventId && event === null) throw new ConvexError("Experience not found.")
    const slug = await uniqueSlug(
      (s) =>
        ctx.db
          .query("recipes")
          .withIndex("by_slug", (q) => q.eq("slug", s))
          .unique(),
      title ? `${name} ${title.name}` : name,
      id,
    )
    const doc = {
      ...fields,
      name,
      slug,
      summary: fields.summary.trim(),
      course: fields.course?.trim() || undefined,
      videoUrl: fields.videoUrl?.trim() || undefined,
      sceneVideoUrl: fields.sceneVideoUrl?.trim() || undefined,
      sourceUrl: fields.sourceUrl?.trim() || undefined,
      ingredients: clean(fields.ingredients),
      steps: clean(fields.steps),
    }
    if (id === undefined) return await ctx.db.insert("recipes", doc)
    const old = await ctx.db.get("recipes", id)
    if (old === null) throw new ConvexError("Recipe not found.")
    if (old.imageId && old.imageId !== doc.imageId) await ctx.storage.delete(old.imageId)
    await ctx.db.replace("recipes", id, doc)
    return id
  },
})

export const remove = mutation({
  args: { id: v.id("recipes") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const recipe = await ctx.db.get("recipes", args.id)
    if (recipe === null) return null
    if (recipe.imageId) await ctx.storage.delete(recipe.imageId)
    // Unlink the experience course it came from.
    const event = recipe.eventId ? await ctx.db.get("events", recipe.eventId) : null
    if (event?.menu.some((c) => c.recipeId === args.id))
      await ctx.db.patch("events", event._id, {
        menu: event.menu.map((c) => (c.recipeId === args.id ? { ...c, recipeId: undefined } : c)),
      })
    await ctx.db.delete("recipes", args.id)
    return null
  },
})

export const courseFor = internalQuery({
  args: { eventId: v.id("events"), index: v.number() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const event = await ctx.db.get("events", args.eventId)
    const course = event?.menu[args.index]
    if (!event || !course) throw new ConvexError("Course not found. Save the experience first.")
    return { titleId: event.titleId, course }
  },
})

export const insertFromCourse = internalMutation({
  args: {
    eventId: v.id("events"),
    index: v.number(),
    imageId: v.optional(v.id("_storage")),
  },
  returns: v.id("recipes"),
  handler: async (ctx, args) => {
    const event = await ctx.db.get("events", args.eventId)
    const course = event?.menu[args.index]
    if (!event || !course) throw new ConvexError("Course not found.")
    if (course.recipeId && (await ctx.db.get("recipes", course.recipeId))) return course.recipeId
    const title = await ctx.db.get("titles", event.titleId)
    const name = course.dish.trim()
    const slug = await uniqueSlug(
      (s) =>
        ctx.db
          .query("recipes")
          .withIndex("by_slug", (q) => q.eq("slug", s))
          .unique(),
      title ? `${name} ${title.name}` : name,
    )
    const recipeId = await ctx.db.insert("recipes", {
      titleId: event.titleId,
      eventId: event._id,
      slug,
      name,
      summary: "",
      course: course.course.trim() || undefined,
      imageId: args.imageId,
      ingredients: [],
      steps: [],
    })
    await ctx.db.patch("events", event._id, {
      menu: event.menu.map((c, i) => (i === args.index ? { ...c, recipeId } : c)),
    })
    return recipeId
  },
})

// Publishes one experience course as a recipe, carrying over its name and photo.
// The photo is copied, so deleting either one leaves the other.
export const fromCourse = action({
  args: { eventId: v.id("events"), index: v.number() },
  returns: v.id("recipes"),
  handler: async (ctx, args): Promise<Id<"recipes">> => {
    const { course } = await ctx.runQuery(internal.recipes.courseFor, args)
    if (!course.dish.trim()) throw new ConvexError("Name the dish first.")
    let imageId: Id<"_storage"> | undefined
    if (course.imageId && !course.recipeId) {
      const blob = await ctx.storage.get(course.imageId)
      if (blob) imageId = await ctx.storage.store(blob)
    }
    return await ctx.runMutation(internal.recipes.insertFromCourse, { ...args, imageId })
  },
})
