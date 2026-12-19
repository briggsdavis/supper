import { ConvexError, v } from "convex/values"
import { internal } from "./_generated/api"
import { internalMutation, mutation, query } from "./_generated/server"
import { normalizeEmail } from "./access"
import { sendEmail, SITE_URL } from "./email"
import { emailCopy } from "./emailCopy"
import { designedEmail } from "./emailDesigns"
import { encoreHtml, waitlistHtml } from "./emailTemplate"
import { requireAdmin, requireStaff } from "./lib"
import { MAX_PER_PERSON, seatsLeft } from "./tickets"
import { withPoster } from "./titles"

export const join = mutation({
  args: { eventId: v.id("events"), email: v.string(), partySize: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const event = await ctx.db.get("events", args.eventId)
    if (event === null || !event.published) throw new ConvexError("This experience isn't on sale.")
    if (event.startsAt < Date.now()) throw new ConvexError("This experience already happened.")
    const email = normalizeEmail(args.email)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200)
      throw new ConvexError("Enter a valid email address.")
    if (!Number.isInteger(args.partySize) || args.partySize < 1 || args.partySize > MAX_PER_PERSON)
      throw new ConvexError(`Party size is 1 to ${MAX_PER_PERSON}.`)
    const existing = await ctx.db
      .query("waitlist")
      .withIndex("by_eventId_and_email", (q) => q.eq("eventId", event._id).eq("email", email))
      .unique()
    if (existing) await ctx.db.patch("waitlist", existing._id, { partySize: args.partySize })
    else await ctx.db.insert("waitlist", { eventId: event._id, email, partySize: args.partySize })
    return null
  },
})

export const list = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    await requireStaff(ctx)
    return await ctx.db
      .query("waitlist")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .take(1000)
  },
})

export const remove = mutation({
  args: { id: v.id("waitlist") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    await ctx.db.delete("waitlist", args.id)
    return null
  },
})

// "Offer reopened seats": emails everyone on the waitlist a link to book. First to book wins.
export const offer = mutation({
  args: { eventId: v.id("events") },
  returns: v.number(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const event = await ctx.db.get("events", args.eventId)
    if (event === null) throw new ConvexError("Experience not found.")
    if (!event.published) throw new ConvexError("Publish the experience first.")
    if (seatsLeft(event) < 1)
      throw new ConvexError("No seats are open. Raise maximum tickets first, then offer them.")
    const people = await ctx.db
      .query("waitlist")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .take(1000)
    const now = Date.now()
    for (const p of people) {
      await ctx.db.patch("waitlist", p._id, { offeredAt: now })
      await ctx.scheduler.runAfter(0, internal.waitlist.sendOffer, { id: p._id, sentAt: now })
    }
    return people.length
  },
})

export const sendOffer = internalMutation({
  args: { id: v.id("waitlist"), sentAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const entry = await ctx.db.get("waitlist", args.id)
    const event = entry && (await ctx.db.get("events", entry.eventId))
    if (!entry || !event) return null
    const title = await ctx.db.get("titles", event.titleId)
    const name = title?.name ?? "Scenes & Supper"
    const when = event.comingSoon
      ? "Date coming soon"
      : new Date(event.startsAt).toLocaleString("en-US", {
          dateStyle: "full",
          timeStyle: "short",
          timeZone: "America/New_York",
        })
    const ticketsUrl = `${SITE_URL}/experiences/${event.slug}`
    const copy = await emailCopy(ctx, name)
    const custom = await designedEmail(ctx, "reopened", { movie: name, link: ticketsUrl })
    await sendEmail(
      ctx,
      entry.email,
      custom?.subject ?? copy.reopenedSubject,
      custom?.text ??
        [
          copy.reopenedIntro,
          "",
          `When: ${when}`,
          `Party: ${entry.partySize}`,
          "",
          `${copy.reopenedButton}: ${ticketsUrl}`,
          "",
          copy.reopenedSignoff,
        ].join("\n"),
      `waitlist-${entry._id}-${args.sentAt}`,
      custom?.html ??
        waitlistHtml({
          name,
          posterUrl: title ? (await withPoster(ctx, title)).posterUrl : null,
          when,
          partySize: entry.partySize,
          ticketsUrl,
          copy,
          siteUrl: SITE_URL,
        }),
    )
    return null
  },
})

// Experiences an encore can point to: published, still ahead, for the same movie or show.
export const encoreOptions = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    await requireStaff(ctx)
    const event = await ctx.db.get("events", args.eventId)
    if (event === null) return []
    const now = Date.now()
    const same = await ctx.db
      .query("events")
      .withIndex("by_titleId", (q) => q.eq("titleId", event.titleId))
      .take(100)
    return same
      .filter((e) => e._id !== event._id && e.published && e.startsAt > now)
      .sort((a, b) => a.startsAt - b.startsAt)
      .map((e) => ({
        _id: e._id,
        startsAt: e.startsAt,
        comingSoon: e.comingSoon ?? false,
        seatsLeft: seatsLeft(e),
      }))
  },
})

// "Announce encore": emails everyone on this experience's waitlist about another experience
// for the same movie, with a link to book it.
export const announceEncore = mutation({
  args: { eventId: v.id("events"), encoreId: v.id("events") },
  returns: v.number(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const event = await ctx.db.get("events", args.eventId)
    const encore = await ctx.db.get("events", args.encoreId)
    if (event === null || encore === null) throw new ConvexError("Experience not found.")
    if (encore._id === event._id) throw new ConvexError("Pick a different experience.")
    if (!encore.published) throw new ConvexError("Publish the encore first.")
    if (encore.startsAt < Date.now()) throw new ConvexError("That experience already happened.")
    const people = await ctx.db
      .query("waitlist")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .take(1000)
    const now = Date.now()
    for (const p of people) {
      await ctx.db.patch("waitlist", p._id, { encoreAt: now })
      await ctx.scheduler.runAfter(0, internal.waitlist.sendEncore, {
        id: p._id,
        encoreId: encore._id,
        sentAt: now,
      })
    }
    return people.length
  },
})

export const sendEncore = internalMutation({
  args: { id: v.id("waitlist"), encoreId: v.id("events"), sentAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const entry = await ctx.db.get("waitlist", args.id)
    const encore = await ctx.db.get("events", args.encoreId)
    if (!entry || !encore) return null
    const title = await ctx.db.get("titles", encore.titleId)
    const name = title?.name ?? "Scenes & Supper"
    const when = encore.comingSoon
      ? "Date coming soon"
      : new Date(encore.startsAt).toLocaleString("en-US", {
          dateStyle: "full",
          timeStyle: "short",
          timeZone: "America/New_York",
        })
    const ticketsUrl = `${SITE_URL}/experiences/${encore.slug}`
    const copy = await emailCopy(ctx, name)
    const custom = await designedEmail(ctx, "encore", { movie: name, link: ticketsUrl })
    await sendEmail(
      ctx,
      entry.email,
      custom?.subject ?? copy.encoreSubject,
      custom?.text ??
        [
          copy.encoreIntro,
          "",
          `When: ${when}`,
          `Where: ${encore.address}`,
          "",
          `${copy.encoreButton}: ${ticketsUrl}`,
          "",
          copy.encoreSignoff,
        ].join("\n"),
      `encore-${entry._id}-${args.sentAt}`,
      custom?.html ??
        encoreHtml({
          name,
          posterUrl: title ? (await withPoster(ctx, title)).posterUrl : null,
          when,
          address: encore.address,
          ticketsUrl,
          copy,
          siteUrl: SITE_URL,
        }),
    )
    return null
  },
})
