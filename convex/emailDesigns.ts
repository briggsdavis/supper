import { ConvexError, v } from "convex/values"
import type { Id } from "./_generated/dataModel"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { SITE_URL } from "./email"
import { designHtml, designText, vBackground, vBlock } from "./emailDesign"
import { EMAIL_FIELDS, type EmailId } from "./emailFields"
import { requireAdmin } from "./lib"

const ROLES = EMAIL_FIELDS.map((e) => e.id) as string[]
const ROLE_NAMES = Object.fromEntries(EMAIL_FIELDS.map((e) => [e.id, e.email]))

const BLANK = { color: "#000000" }

// The email builder's list: the built-in emails first, then the ones made in the builder.
// A built-in email is active unless a designed email has taken its role.
export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx)
    const designs = await ctx.db.query("emailDesigns").take(500)
    const taken = new Set(designs.map((d) => d.role).filter(Boolean))
    return {
      roles: EMAIL_FIELDS.map((e) => ({ id: e.id, name: e.email })),
      builtIn: EMAIL_FIELDS.map((e) => ({
        id: e.id,
        name: e.email,
        role: e.id,
        roleName: e.email,
        active: !taken.has(e.id),
      })),
      designs: designs
        .map((d) => ({
          _id: d._id,
          name: d.name,
          role: d.role ?? null,
          roleName: d.role ? (ROLE_NAMES[d.role] ?? null) : null,
          active: !!d.role,
          updatedAt: d._creationTime,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }
  },
})

export const get = query({
  args: { id: v.id("emailDesigns") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const design = await ctx.db.get("emailDesigns", args.id)
    if (!design) return null
    const ids = [
      design.background.imageId,
      ...design.blocks.map((b) => (b.kind === "image" ? b.imageId : undefined)),
    ]
    const imageUrls: Record<string, string> = {}
    for (const id of ids)
      if (id) {
        const url = await ctx.storage.getUrl(id)
        if (url) imageUrls[id] = url
      }
    return { ...design, imageUrls }
  },
})

export const create = mutation({
  args: {},
  returns: v.id("emailDesigns"),
  handler: async (ctx) => {
    await requireAdmin(ctx)
    return await ctx.db.insert("emailDesigns", {
      name: "Untitled email",
      subject: "",
      background: BLANK,
      blocks: [],
    })
  },
})

export const save = mutation({
  args: {
    id: v.id("emailDesigns"),
    name: v.string(),
    subject: v.string(),
    background: vBackground,
    blocks: v.array(vBlock),
  },
  returns: v.null(),
  handler: async (ctx, { id, ...fields }) => {
    await requireAdmin(ctx)
    if (!(await ctx.db.get("emailDesigns", id))) throw new ConvexError("Email not found.")
    const name = fields.name.trim() || "Untitled email"
    if (name.length > 120) throw new ConvexError("Keep the name under 120 characters.")
    if (fields.subject.length > 200) throw new ConvexError("Keep the subject under 200 characters.")
    if (fields.blocks.length > 60) throw new ConvexError("An email can have up to 60 blocks.")
    for (const b of fields.blocks)
      if (b.kind === "text" && b.text.length > 5000)
        throw new ConvexError("Keep each text block under 5,000 characters.")
    await ctx.db.patch("emailDesigns", id, { ...fields, name, subject: fields.subject.trim() })
    return null
  },
})

export const remove = mutation({
  args: { id: v.id("emailDesigns") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    await ctx.db.delete("emailDesigns", args.id)
    return null
  },
})

// Gives a designed email a role (or none). The role moves off any other designed email,
// so each role sends exactly one email; with no designed email it sends the built-in one.
export const setRole = mutation({
  args: { id: v.id("emailDesigns"), role: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const design = await ctx.db.get("emailDesigns", args.id)
    if (!design) throw new ConvexError("Email not found.")
    const role = args.role
    if (role !== null) {
      if (!ROLES.includes(role)) throw new ConvexError("Unknown role.")
      if (!design.subject.trim()) throw new ConvexError("Give the email a subject line first.")
      if (design.blocks.length === 0) throw new ConvexError("Add something to the email first.")
      const holders = await ctx.db
        .query("emailDesigns")
        .withIndex("by_role", (q) => q.eq("role", role))
        .take(10)
      for (const h of holders)
        if (h._id !== design._id) await ctx.db.patch("emailDesigns", h._id, { role: undefined })
    }
    await ctx.db.patch("emailDesigns", design._id, { role: role ?? undefined })
    return null
  },
})

// When a designed email holds a role, the sending code uses it in place of the built-in one.
export async function designedEmail(
  ctx: Pick<QueryCtx, "db" | "storage">,
  role: EmailId,
  o: { movie: string; link: string },
) {
  const design = await ctx.db
    .query("emailDesigns")
    .withIndex("by_role", (q) => q.eq("role", role))
    .first()
  if (!design) return null
  const urls = new Map<string, string | null>()
  for (const id of [
    design.background.imageId,
    ...design.blocks.map((b) => (b.kind === "image" ? b.imageId : undefined)),
  ])
    if (id && !urls.has(id)) urls.set(id, await ctx.storage.getUrl(id as Id<"_storage">))
  const subject = design.subject.replaceAll("{movie}", o.movie)
  return {
    subject,
    text: designText(design.blocks, o.movie, o.link),
    html: designHtml({
      subject: design.subject,
      background: design.background,
      blocks: design.blocks,
      imageUrl: (id) => (id ? (urls.get(id) ?? null) : null),
      movie: o.movie,
      link: o.link,
      siteUrl: SITE_URL,
    }),
  }
}
