import { ConvexError, v } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { requireAdmin } from "./lib"

export const MAX_PINNED = 4

export async function pinnedTitleIds(ctx: QueryCtx) {
  const doc = await ctx.db.query("homepage").first()
  return doc?.pinnedTitleIds ?? []
}

// A title's soonest published dinner after `after`, or null.
export async function nextPublishedEvent(ctx: QueryCtx, titleId: Id<"titles">, after: number) {
  const events = await ctx.db
    .query("events")
    .withIndex("by_titleId", (q) => q.eq("titleId", titleId))
    .take(500)
  let best: Doc<"events"> | null = null
  for (const e of events)
    if (e.published && e.startsAt > after && (best === null || e.startsAt < best.startsAt)) best = e
  return best
}

export const get = query({
  args: {},
  handler: async (ctx) => await pinnedTitleIds(ctx),
})

export const save = mutation({
  args: { pinnedTitleIds: v.array(v.id("titles")) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const ids = [...new Set(args.pinnedTitleIds)]
    if (ids.length > MAX_PINNED) throw new ConvexError(`Pin at most ${MAX_PINNED} movies.`)
    for (const id of ids)
      if ((await ctx.db.get("titles", id)) === null) throw new ConvexError("A movie was deleted.")
    const existing = await ctx.db.query("homepage").first()
    if (existing) await ctx.db.replace("homepage", existing._id, { pinnedTitleIds: ids })
    else await ctx.db.insert("homepage", { pinnedTitleIds: ids })
    return null
  },
})
