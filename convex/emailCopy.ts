import { ConvexError, v } from "convex/values"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { EMAIL_FIELDS } from "./emailFields"
import { requireAdmin } from "./lib"

export { EMAIL_FIELDS }

export type { EmailId } from "./emailFields"

type Key = (typeof EMAIL_FIELDS)[number]["fields"][number]["key"]
export type EmailCopy = Record<Key, string>

const DEFAULTS = Object.fromEntries(
  EMAIL_FIELDS.flatMap((e) => e.fields.map((f) => [f.key, f.text])),
) as EmailCopy

async function saved(ctx: QueryCtx) {
  return (await ctx.db.query("emailCopy").first())?.text ?? {}
}

export async function emailCopy(ctx: QueryCtx, movie: string): Promise<EmailCopy> {
  const text = await saved(ctx)
  return Object.fromEntries(
    Object.entries(DEFAULTS).map(([key, fallback]) => [
      key,
      (text[key]?.trim() || fallback).replaceAll("{movie}", movie),
    ]),
  ) as EmailCopy
}

export const get = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx)
    const text = await saved(ctx)
    return EMAIL_FIELDS.map((e) => ({
      id: e.id,
      email: e.email,
      about: e.about,
      fields: e.fields.map((f) => ({
        key: f.key,
        label: f.label,
        long: "long" in f && f.long,
        fallback: f.text,
        value: text[f.key] ?? "",
      })),
    }))
  },
})

// Saves one email's fields and keeps every other email's text as it is.
export const save = mutation({
  args: { email: v.string(), text: v.record(v.string(), v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const section = EMAIL_FIELDS.find((e) => e.id === args.email)
    if (!section) throw new ConvexError("Unknown email.")
    const keys = new Set<string>(section.fields.map((f) => f.key))
    const existing = await ctx.db.query("emailCopy").first()
    const text: Record<string, string> = Object.fromEntries(
      Object.entries(existing?.text ?? {}).filter(([key]) => !keys.has(key)),
    )
    for (const [key, value] of Object.entries(args.text)) {
      if (!keys.has(key)) throw new ConvexError(`Unknown field: ${key}`)
      if (value.length > 1000) throw new ConvexError("Keep each field under 1,000 characters.")
      if (value.trim()) text[key] = value.trim()
    }
    if (existing) await ctx.db.patch("emailCopy", existing._id, { text })
    else await ctx.db.insert("emailCopy", { text })
    return null
  },
})
