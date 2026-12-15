import { getAuthUserId } from "@convex-dev/auth/server"
import { ConvexError, v } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { cleanCategories } from "./categories"
import { cleanText, emailOf, isAdmin, requireAdmin, requireStaff, uniqueSlug } from "./lib"
import { vCourse, vTicketType } from "./schema"
import { CHILD_TICKET_ID, COMING_SOON_AT } from "./tickets"
import { withPoster } from "./titles"

const url = (ctx: QueryCtx, id: Id<"_storage"> | undefined) => (id ? ctx.storage.getUrl(id) : null)

// Course photos and the recipe each course was published as.
export async function menuOf(ctx: QueryCtx, event: Doc<"events">) {
  return await Promise.all(
    event.menu.map(async (c) => {
      const recipe = c.recipeId ? await ctx.db.get("recipes", c.recipeId) : null
      return { ...c, imageUrl: await url(ctx, c.imageId), recipeSlug: recipe?.slug ?? null }
    }),
  )
}

async function withTitle(ctx: QueryCtx, event: Doc<"events">) {
  const title = await ctx.db.get("titles", event.titleId)
  return {
    ...event,
    categories: cleanCategories(event.categories) as string[] | undefined,
    title: title && (await withPoster(ctx, title)),
  }
}

export const upcoming = query({
  args: { after: v.number() },
  handler: async (ctx, args) => {
    const events = await ctx.db
      .query("events")
      .withIndex("by_published_and_startsAt", (q) =>
        q.eq("published", true).gte("startsAt", args.after),
      )
      .take(50)
    return await Promise.all(events.map((e) => withTitle(ctx, e)))
  },
})

export const get = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const event = await ctx.db
      .query("events")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique()
    if (event === null) return null
    if (!event.published) {
      const userId = await getAuthUserId(ctx)
      if (userId === null || !(await isAdmin(ctx, userId))) return null
    }
    const waitlisted = await ctx.db
      .query("waitlist")
      .withIndex("by_eventId", (q) => q.eq("eventId", event._id))
      .take(1)
    return {
      ...(await withTitle(ctx, event)),
      menu: await menuOf(ctx, event),
      hasWaitlist: waitlisted.length > 0,
    }
  },
})

export const all = query({
  args: {},
  handler: async (ctx) => {
    await requireStaff(ctx)
    const events = await ctx.db.query("events").withIndex("by_startsAt").order("desc").take(100)
    return await Promise.all(
      events.map(async (e) => ({ ...e, title: await ctx.db.get("titles", e.titleId) })),
    )
  },
})

export const byId = query({
  args: { id: v.id("events") },
  handler: async (ctx, args) => {
    await requireStaff(ctx)
    const event = await ctx.db.get("events", args.id)
    if (event === null) return null
    return {
      ...event,
      menu: await menuOf(ctx, event),
      shareImageUrl: await url(ctx, event.shareImageId),
    }
  },
})

export const save = mutation({
  args: {
    id: v.optional(v.id("events")),
    titleId: v.id("titles"),
    // Ignored when comingSoon is true.
    startsAt: v.number(),
    comingSoon: v.optional(v.boolean()),
    venue: v.optional(v.string()),
    address: v.string(),
    ticketTypes: v.array(vTicketType),
    capacity: v.number(),
    menu: v.array(vCourse),
    note: v.optional(v.string()),
    categories: v.optional(v.array(v.string())),
    published: v.boolean(),
    runtimeMinutes: v.optional(v.number()),
    ageGuidance: v.optional(v.string()),
    accessibility: v.optional(v.string()),
    nonAlcoholic: v.optional(v.string()),
    childTickets: v.optional(v.boolean()),
    sellingFast: v.optional(v.boolean()),
    greatForKids: v.optional(v.boolean()),
    shareImageId: v.optional(v.id("_storage")),
  },
  returns: v.id("events"),
  handler: async (ctx, { id, ...fields }) => {
    await requireAdmin(ctx)
    const title = await ctx.db.get("titles", fields.titleId)
    if (title === null) throw new ConvexError("Pick a title.")
    const childTickets = fields.childTickets === true
    const ticketTypes = fields.ticketTypes
      .filter((t) => childTickets || t.id !== CHILD_TICKET_ID)
      .map((t) => {
        const includes = (t.includes ?? []).map((l) => l.trim().slice(0, 200)).filter(Boolean)
        return {
          id: t.id.trim(),
          name: t.name.trim().slice(0, 60),
          priceCents: t.priceCents,
          description: cleanText(t.description, 200),
          includes: includes.length ? includes.slice(0, 12) : undefined,
        }
      })
    if (childTickets && !ticketTypes.some((t) => t.id === CHILD_TICKET_ID))
      throw new ConvexError("Add a price for the children's ticket.")
    const runtime = fields.runtimeMinutes
    if (runtime !== undefined && (!Number.isInteger(runtime) || runtime < 1 || runtime > 1440))
      throw new ConvexError("Runtime must be a whole number of minutes.")
    if (ticketTypes.length === 0) throw new ConvexError("Add at least one ticket type.")
    if (ticketTypes.length > 10) throw new ConvexError("Use at most 10 ticket types.")
    for (const t of ticketTypes) {
      if (!t.id || !t.name) throw new ConvexError("Give every ticket type a name.")
      if (!Number.isInteger(t.priceCents) || t.priceCents < 50)
        throw new ConvexError(`${t.name}: price must be at least $0.50.`)
    }
    if (new Set(ticketTypes.map((t) => t.id)).size !== ticketTypes.length)
      throw new ConvexError("Ticket types must be distinct.")
    if (new Set(ticketTypes.map((t) => t.name.toLowerCase())).size !== ticketTypes.length)
      throw new ConvexError("Give each ticket type a different name.")
    if (!Number.isInteger(fields.capacity) || fields.capacity < 1)
      throw new ConvexError("Maximum tickets must be at least 1.")
    const comingSoon = fields.comingSoon === true
    const startsAt = comingSoon ? COMING_SOON_AT : fields.startsAt
    if (!comingSoon && !Number.isFinite(startsAt)) throw new ConvexError("Pick a date and time.")
    const old = id === undefined ? null : await ctx.db.get("events", id)
    if (id !== undefined && old === null) throw new ConvexError("Dinner not found.")
    const sold = old?.sold ?? 0
    if (fields.capacity < sold) throw new ConvexError(`${sold} seats are already sold.`)
    const date = comingSoon ? "coming soon" : new Date(startsAt).toISOString().slice(0, 10)
    const slug =
      old && (old.published || old.sold > 0)
        ? old.slug
        : await uniqueSlug(
            (s) =>
              ctx.db
                .query("events")
                .withIndex("by_slug", (q) => q.eq("slug", s))
                .unique(),
            `${title.name} ${date}`,
            id,
          )
    const doc = {
      ...fields,
      startsAt,
      comingSoon: comingSoon || undefined,
      ticketTypes,
      priceCents: Math.min(...ticketTypes.map((t) => t.priceCents)),
      slug,
      sold,
      venue: fields.venue?.trim() || undefined,
      address: fields.address.trim(),
      note: fields.note?.trim() || undefined,
      categories: cleanCategories(fields.categories),
      menu: fields.menu.filter((c) => c.dish.trim()),
      runtimeMinutes: runtime,
      ageGuidance: cleanText(fields.ageGuidance, 300),
      accessibility: cleanText(fields.accessibility, 1000),
      nonAlcoholic: cleanText(fields.nonAlcoholic, 500),
      childTickets: childTickets || undefined,
      sellingFast: fields.sellingFast || undefined,
      greatForKids: fields.greatForKids || undefined,
    }
    // Delete photos this save drops.
    if (old !== null) {
      const kept = new Set(doc.menu.map((c) => c.imageId))
      for (const c of old.menu)
        if (c.imageId && !kept.has(c.imageId)) await ctx.storage.delete(c.imageId)
      if (old.shareImageId && old.shareImageId !== doc.shareImageId)
        await ctx.storage.delete(old.shareImageId)
    }
    const eventId = id === undefined ? await ctx.db.insert("events", doc) : id
    if (old !== null) await ctx.db.replace("events", eventId, doc)
    if (doc.published && !old?.published && doc.startsAt > Date.now()) {
      await ctx.scheduler.runAfter(0, internal.alerts.send, { eventId, cursor: null })
    }
    return eventId
  },
})

export const remove = mutation({
  args: { id: v.id("events") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const event = await ctx.db.get("events", args.id)
    if (event === null) return null
    if (event.sold > 0) throw new ConvexError("This dinner has sold seats. Unpublish it instead.")
    await ctx.db.delete("events", args.id)
    return null
  },
})

export const guests = query({
  args: { id: v.id("events") },
  handler: async (ctx, args) => {
    await requireStaff(ctx)
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.id))
      .take(1000)
    return await Promise.all(
      orders
        .filter((o) => o.status === "paid")
        .map(async (o) => {
          const user = await ctx.db.get("users", o.userId)
          const name = user ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() : ""
          return {
            ...o,
            name: name || user?.name || "",
            email: await emailOf(ctx, o.userId),
          }
        }),
    )
  },
})

export const checkIn = mutation({
  args: { orderId: v.id("orders"), checkedIn: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStaff(ctx)
    await ctx.db.patch("orders", args.orderId, { checkedIn: args.checkedIn })
    return null
  },
})
