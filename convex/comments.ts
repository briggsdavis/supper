import { getAuthUserId } from "@convex-dev/auth/server"
import { ConvexError, v } from "convex/values"
import { mutation, query } from "./_generated/server"
import { isAdmin, requireUser } from "./lib"
import { nameParts } from "./users"

export const list = query({
  args: { titleId: v.id("titles") },
  handler: async (ctx, args) => {
    const viewer = await getAuthUserId(ctx)
    const admin = viewer !== null && (await isAdmin(ctx, viewer))
    const comments = await ctx.db
      .query("comments")
      .withIndex("by_titleId", (q) => q.eq("titleId", args.titleId))
      .order("desc")
      .take(200)
    return await Promise.all(
      comments.map(async (c) => {
        const user = await ctx.db.get("users", c.userId)
        const { firstName, lastName } = user ? nameParts(user) : { firstName: "", lastName: "" }
        return {
          _id: c._id,
          _creationTime: c._creationTime,
          text: c.text,
          // First name and last initial.
          author: [firstName, lastName ? `${lastName[0]}.` : ""].join(" ").trim() || "Member",
          canDelete: admin || c.userId === viewer,
        }
      }),
    )
  },
})

export const add = mutation({
  args: { titleId: v.id("titles"), text: v.string() },
  returns: v.id("comments"),
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx)
    const text = args.text.trim()
    if (!text) throw new ConvexError("Write a comment first.")
    if (text.length > 1000) throw new ConvexError("Keep it under 1000 characters.")
    if ((await ctx.db.get("titles", args.titleId)) === null)
      throw new ConvexError("Movie not found.")
    return await ctx.db.insert("comments", { titleId: args.titleId, userId, text })
  },
})

export const remove = mutation({
  args: { id: v.id("comments") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx)
    const comment = await ctx.db.get("comments", args.id)
    if (comment === null) return null
    if (comment.userId !== userId && !(await isAdmin(ctx, userId)))
      throw new ConvexError("Not yours.")
    await ctx.db.delete("comments", args.id)
    return null
  },
})
