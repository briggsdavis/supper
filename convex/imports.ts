import { v } from "convex/values"
import { internal } from "./_generated/api"
import { internalAction, internalMutation, internalQuery } from "./_generated/server"
import { vKind } from "./schema"
import { slugify } from "./lib"

const vTitleInput = v.object({
  name: v.string(),
  year: v.number(),
  kind: vKind,
  synopsis: v.string(),
  posterUrl: v.optional(v.string()),
})

const vRecipeInput = v.object({
  titleName: v.string(),
  titleYear: v.number(),
  name: v.string(),
  summary: v.string(),
  course: v.optional(v.string()),
  videoUrl: v.optional(v.string()),
  sceneVideoUrl: v.optional(v.string()),
  sourceUrl: v.optional(v.string()),
  ingredients: v.array(v.string()),
  steps: v.array(v.string()),
})

const titleSlug = (name: string, year: number) => slugify(`${name} ${year}`)

export const titleBySlug = internalQuery({
  args: { slug: v.string() },
  returns: v.union(v.id("titles"), v.null()),
  handler: async (ctx, args) => {
    const title = await ctx.db
      .query("titles")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique()
    return title?._id ?? null
  },
})

export const insertTitle = internalMutation({
  args: {
    slug: v.string(),
    name: v.string(),
    year: v.number(),
    kind: vKind,
    synopsis: v.string(),
    posterId: v.optional(v.id("_storage")),
  },
  returns: v.id("titles"),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("titles")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique()
    if (existing !== null) {
      if (args.posterId) await ctx.storage.delete(args.posterId)
      return existing._id
    }
    return await ctx.db.insert("titles", args)
  },
})

export const titles = internalAction({
  args: { titles: v.array(vTitleInput) },
  returns: v.object({ created: v.array(v.string()), skipped: v.array(v.string()) }),
  handler: async (ctx, args) => {
    const created: string[] = []
    const skipped: string[] = []
    for (const t of args.titles) {
      const slug = titleSlug(t.name, t.year)
      if ((await ctx.runQuery(internal.imports.titleBySlug, { slug })) !== null) {
        skipped.push(slug)
        continue
      }
      let posterId = undefined
      if (t.posterUrl) {
        const res = await fetch(t.posterUrl)
        if (res.ok) posterId = await ctx.storage.store(await res.blob())
      }
      await ctx.runMutation(internal.imports.insertTitle, {
        slug,
        name: t.name,
        year: t.year,
        kind: t.kind,
        synopsis: t.synopsis,
        posterId,
      })
      created.push(slug)
    }
    return { created, skipped }
  },
})

export const recipes = internalMutation({
  args: { recipes: v.array(vRecipeInput) },
  returns: v.object({
    created: v.array(v.string()),
    skipped: v.array(v.string()),
    missingTitles: v.array(v.string()),
  }),
  handler: async (ctx, args) => {
    const created: string[] = []
    const skipped: string[] = []
    const missingTitles: string[] = []
    for (const { titleName, titleYear, ...r } of args.recipes) {
      const title = await ctx.db
        .query("titles")
        .withIndex("by_slug", (q) => q.eq("slug", titleSlug(titleName, titleYear)))
        .unique()
      if (title === null) {
        missingTitles.push(`${titleName} (${titleYear})`)
        continue
      }
      const slug = slugify(`${r.name} ${title.name}`)
      const existing = await ctx.db
        .query("recipes")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique()
      if (existing !== null) {
        skipped.push(slug)
        continue
      }
      await ctx.db.insert("recipes", { ...r, titleId: title._id, slug })
      created.push(slug)
    }
    return { created, skipped, missingTitles }
  },
})
