import { v } from "convex/values"
import { internal } from "./_generated/api"
import { internalMutation } from "./_generated/server"
import { sendEmail, SITE_URL } from "./email"
import { emailCopy } from "./emailCopy"
import { designedEmail } from "./emailDesigns"
import { alertHtml } from "./emailTemplate"
import { emailOf } from "./lib"
import { ticketTypesOf } from "./tickets"
import { withPoster } from "./titles"

export const send = internalMutation({
  args: { eventId: v.id("events"), cursor: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const event = await ctx.db.get("events", args.eventId)
    if (event === null || !event.published) return null
    const title = await ctx.db.get("titles", event.titleId)
    const name = title?.name ?? "a new dinner"
    const when = event.comingSoon
      ? "Date coming soon"
      : new Date(event.startsAt).toLocaleString("en-US", {
          dateStyle: "full",
          timeStyle: "short",
          timeZone: "America/New_York",
        })
    const copy = await emailCopy(ctx, name)
    const prices = ticketTypesOf(event).map((t) => t.priceCents)
    const dollars = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`
    const low = Math.min(...prices)
    const ticketsUrl = `${SITE_URL}/experiences/${event.slug}`
    const html = alertHtml({
      name,
      posterUrl: title ? (await withPoster(ctx, title)).posterUrl : null,
      when,
      address: event.address,
      price: prices.some((p) => p !== low) ? `From ${dollars(low)}` : dollars(low),
      ticketsUrl,
      copy,
      siteUrl: SITE_URL,
    })
    const custom = await designedEmail(ctx, "alert", { movie: name, link: ticketsUrl })
    const page = await ctx.db
      .query("users")
      .withIndex("by_alerts", (q) => q.eq("alerts", true))
      .paginate({ numItems: 50, cursor: args.cursor })
    for (const user of page.page) {
      const email = await emailOf(ctx, user._id)
      if (!email) continue
      await sendEmail(
        ctx,
        email,
        custom?.subject ?? copy.alertSubject,
        custom?.text ??
          [
            copy.alertIntro,
            "",
            `When: ${when}`,
            `Where: ${event.address}`,
            "",
            `${copy.alertTickets}: ${ticketsUrl}`,
            "",
            `${copy.alertUnsubscribe}: ${SITE_URL}/account`,
          ].join("\n"),
        `alert-${event._id}-${user._id}`,
        custom?.html ?? html,
      )
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.alerts.send, {
        eventId: args.eventId,
        cursor: page.continueCursor,
      })
    }
    return null
  },
})
