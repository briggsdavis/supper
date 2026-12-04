import { ConvexError, v } from "convex/values"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { DEFAULT_STEPS, MAX_STEPS, MIN_STEPS } from "./howItWorksDefaults"
import { requireAdmin } from "./lib"
import { vHowItWorksStep } from "./schema"

async function stepsWithUrls(ctx: QueryCtx) {
  const doc = await ctx.db.query("howItWorks").first()
  if (!doc) return DEFAULT_STEPS.map((step) => ({ ...step, imageId: undefined }))
  return await Promise.all(
    doc.steps.map(async (step) => ({
      ...step,
      imageUrl: step.imageId ? await ctx.storage.getUrl(step.imageId) : (step.imageUrl ?? null),
    })),
  )
}

export const get = query({
  args: {},
  handler: async (ctx) => await stepsWithUrls(ctx),
})

export const uploadImage = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireAdmin(ctx)
    return await ctx.storage.generateUploadUrl()
  },
})

export const save = mutation({
  args: { steps: v.array(vHowItWorksStep) },
  returns: v.null(),
  handler: async (ctx, { steps }) => {
    await requireAdmin(ctx)
    if (steps.length < MIN_STEPS || steps.length > MAX_STEPS) {
      throw new ConvexError(`Use between ${MIN_STEPS} and ${MAX_STEPS} steps.`)
    }
    const clean = steps.map((step, i) => {
      const title = step.title.trim()
      const text = step.text.trim()
      if (!title) throw new ConvexError(`Step ${i + 1} needs a title.`)
      if (title.length > 60) throw new ConvexError(`Step ${i + 1}'s title is too long.`)
      if (text.length > 400) throw new ConvexError(`Step ${i + 1}'s text is too long.`)
      if (step.imageUrl && !/^https:\/\//i.test(step.imageUrl)) {
        throw new ConvexError("Image links must start with https://.")
      }
      return {
        title,
        text,
        imageId: step.imageId,
        imageUrl: step.imageId ? undefined : step.imageUrl,
      }
    })
    const existing = await ctx.db.query("howItWorks").first()
    // Delete uploaded images that no step uses any more.
    const kept = new Set(clean.map((s) => s.imageId).filter(Boolean))
    for (const old of existing?.steps ?? []) {
      if (old.imageId && !kept.has(old.imageId)) await ctx.storage.delete(old.imageId)
    }
    if (existing) await ctx.db.replace("howItWorks", existing._id, { steps: clean })
    else await ctx.db.insert("howItWorks", { steps: clean })
    return null
  },
})
