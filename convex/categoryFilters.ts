import { v } from "convex/values"
import { internalMutation, mutation, query } from "./_generated/server"
import { CATEGORIES, cleanCategories } from "./categories"
import { requireAdmin } from "./lib"

// Categories shown as filters on the site. Every category until an admin picks.
export const get = query({
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx) => {
    const settings = await ctx.db.query("categorySettings").first()
    return settings ? (cleanCategories(settings.filters) ?? []) : [...CATEGORIES]
  },
})

export const save = mutation({
  args: { filters: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const filters = cleanCategories(args.filters) ?? []
    const settings = await ctx.db.query("categorySettings").first()
    if (settings) await ctx.db.patch("categorySettings", settings._id, { filters })
    else await ctx.db.insert("categorySettings", { filters })
    return null
  },
})

// Rewrites stored categories to the current list (old names mapped to new ones).
// Run once from the Convex dashboard: categoryFilters:migrate.
export const migrate = internalMutation({
  args: {},
  returns: v.object({ events: v.number(), titles: v.number() }),
  handler: async (ctx) => {
    let events = 0
    let titles = 0
    for (const e of await ctx.db.query("events").take(1000)) {
      if (!e.categories) continue
      await ctx.db.patch("events", e._id, { categories: cleanCategories(e.categories) })
      events++
    }
    for (const t of await ctx.db.query("titles").take(1000)) {
      if (!t.categories) continue
      await ctx.db.patch("titles", t._id, { categories: cleanCategories(t.categories) })
      titles++
    }
    return { events, titles }
  },
})
