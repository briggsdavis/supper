import { ConvexError, v } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server"
import { dayOf, requireStaff, requireSuper } from "./lib"
import { buyerOf } from "./orders"

type Metric = Doc<"analyticsDaily">["metric"]

async function bump(ctx: MutationCtx, day: string, metric: Metric, key: string) {
  const row = await ctx.db
    .query("analyticsDaily")
    .withIndex("by_day_and_metric_and_key", (q) =>
      q.eq("day", day).eq("metric", metric).eq("key", key),
    )
    .unique()
  if (row) await ctx.db.patch("analyticsDaily", row._id, { count: row.count + 1 })
  else await ctx.db.insert("analyticsDaily", { day, metric, key, count: 1 })
}

// One page view from the public site. No cookies and nothing personal: `visitor` is a random
// id the browser keeps, `referrer` is only the other site's host on the first page of a visit.
export const track = mutation({
  args: {
    path: v.string(),
    visitor: v.string(),
    device: v.union(v.literal("mobile"), v.literal("desktop")),
    referrer: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const path = args.path.split(/[?#]/)[0].slice(0, 120)
    if (!path.startsWith("/") || path.startsWith("/admin")) return null
    if (!/^[a-z0-9]{8,40}$/.test(args.visitor)) return null
    const day = dayOf(Date.now())
    await bump(ctx, day, "views", "")
    await bump(ctx, day, "page", path)
    await bump(ctx, day, "device", args.device)
    if (args.referrer !== undefined)
      await bump(ctx, day, "referrer", args.referrer.slice(0, 100).toLowerCase() || "direct")
    const seen = await ctx.db
      .query("analyticsVisitors")
      .withIndex("by_visitor_and_day", (q) => q.eq("visitor", args.visitor).eq("day", day))
      .unique()
    if (!seen) {
      await ctx.db.insert("analyticsVisitors", { visitor: args.visitor, day })
      await bump(ctx, day, "visitors", "")
    }
    return null
  },
})

const DAY = 24 * 60 * 60 * 1000

function daysBack(days: number) {
  const now = Date.now()
  const out: string[] = []
  for (let i = days - 1; i >= 0; i--) out.push(dayOf(now - i * DAY))
  return out
}

async function dailyRows(ctx: QueryCtx, from: string) {
  return await ctx.db
    .query("analyticsDaily")
    .withIndex("by_day_and_metric_and_key", (q) => q.gte("day", from))
    .take(20000)
}

const top = (map: Map<string, number>, n: number) =>
  [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([label, value]) => ({ label, value }))

const add = (map: Map<string, number>, key: string, n: number) =>
  map.set(key, (map.get(key) ?? 0) + n)

const subtotalOf = (o: Doc<"orders">) =>
  o.items?.reduce((n, l) => n + l.priceCents * l.quantity, 0) ?? o.amountCents

async function eventNames(ctx: QueryCtx, ids: Iterable<Id<"events">>) {
  const names = new Map<Id<"events">, { name: string; event: Doc<"events"> | null }>()
  for (const id of ids) {
    const event = await ctx.db.get("events", id)
    const title = event && (await ctx.db.get("titles", event.titleId))
    names.set(id, { name: title?.name ?? "Deleted experience", event })
  }
  return names
}

export const dashboard = query({
  args: { days: v.number() },
  handler: async (ctx, args) => {
    await requireSuper(ctx)
    if (![7, 30, 90, 365].includes(args.days)) throw new ConvexError("Pick a range.")
    const days = daysBack(args.days)
    const from = days[0]
    const fromTs = Date.now() - args.days * DAY

    const series = new Map(
      days.map((d) => [
        d,
        { day: d, views: 0, visitors: 0, orders: 0, tickets: 0, revenueCents: 0 },
      ]),
    )
    const pages = new Map<string, number>()
    const referrers = new Map<string, number>()
    const devices = new Map<string, number>()
    for (const r of await dailyRows(ctx, from)) {
      const point = series.get(r.day)
      if (!point) continue
      if (r.metric === "views") point.views += r.count
      else if (r.metric === "visitors") point.visitors += r.count
      else if (r.metric === "page") add(pages, r.key, r.count)
      else if (r.metric === "referrer") add(referrers, r.key, r.count)
      else if (r.metric === "device") add(devices, r.key, r.count)
    }

    const orders = (
      await ctx.db
        .query("orders")
        .withIndex("by_creation_time", (q) => q.gte("_creationTime", fromTs))
        .take(5000)
    ).filter((o) => o.status === "paid")
    const byEvent = new Map<Id<"events">, { tickets: number; revenueCents: number }>()
    const ticketTypes = new Map<string, number>()
    for (const o of orders) {
      const point = series.get(dayOf(o._creationTime))
      if (point) {
        point.orders++
        point.tickets += o.quantity
        point.revenueCents += o.amountCents
      }
      const e = byEvent.get(o.eventId) ?? { tickets: 0, revenueCents: 0 }
      e.tickets += o.quantity
      e.revenueCents += o.amountCents
      byEvent.set(o.eventId, e)
      for (const l of o.items ?? [{ name: "General admission", quantity: o.quantity }])
        add(ticketTypes, l.name, l.quantity)
    }
    const names = await eventNames(ctx, byEvent.keys())
    const experiences = [...byEvent.entries()]
      .map(([id, s]) => {
        const n = names.get(id)
        return {
          label: n?.name ?? "Experience",
          startsAt: n?.event?.comingSoon ? null : (n?.event?.startsAt ?? null),
          capacity: n?.event?.capacity ?? 0,
          ...s,
        }
      })
      .sort((a, b) => b.revenueCents - a.revenueCents)

    const count = async (table: "users" | "popupSignups" | "comments" | "waitlist") =>
      (
        await ctx.db
          .query(table)
          .withIndex("by_creation_time", (q) => q.gte("_creationTime", fromTs))
          .take(10000)
      ).length

    const points = [...series.values()]
    const views = points.reduce((n, p) => n + p.views, 0)
    const visitors = points.reduce((n, p) => n + p.visitors, 0)
    const revenueCents = orders.reduce((n, o) => n + o.amountCents, 0)
    const tickets = orders.reduce((n, o) => n + o.quantity, 0)
    const upcoming = await ctx.db
      .query("events")
      .withIndex("by_published_and_startsAt", (q) =>
        q.eq("published", true).gte("startsAt", Date.now()),
      )
      .take(100)
    const dated = upcoming.filter((e) => !e.comingSoon)
    return {
      series: points,
      totals: {
        views,
        visitors,
        orders: orders.length,
        tickets,
        revenueCents,
        averageOrderCents: orders.length ? Math.round(revenueCents / orders.length) : 0,
        // Paid orders per 100 visitors.
        conversion: visitors ? orders.length / visitors : 0,
      },
      pages: top(pages, 10),
      referrers: top(referrers, 8),
      devices: top(devices, 2),
      ticketTypes: top(ticketTypes, 8),
      experiences: experiences.slice(0, 12),
      // Seats sold across upcoming dated experiences, held seats included.
      sellThrough: {
        sold: dated.reduce((n, e) => n + e.sold, 0),
        capacity: dated.reduce((n, e) => n + e.capacity, 0),
      },
      signups: [
        { label: "Accounts", value: await count("users") },
        { label: "Email signups", value: await count("popupSignups") },
        { label: "Comments", value: await count("comments") },
        { label: "Waitlist joins", value: await count("waitlist") },
      ],
    }
  },
})

// Statistics for one experience.
export const event = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    await requireSuper(ctx)
    const event = await ctx.db.get("events", args.eventId)
    if (event === null) return null
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_eventId", (q) => q.eq("eventId", event._id))
      .take(2000)
    const paid = orders.filter((o) => o.status === "paid")
    const held = orders.filter((o) => o.status === "pending").reduce((n, o) => n + o.quantity, 0)
    const ticketTypes = new Map<string, number>()
    const revenueByType = new Map<string, number>()
    for (const o of paid)
      for (const l of o.items ?? [
        { name: "General admission", quantity: o.quantity, priceCents: o.amountCents },
      ]) {
        add(ticketTypes, l.name, l.quantity)
        add(revenueByType, l.name, l.priceCents * l.quantity)
      }
    const sales = new Map<string, number>()
    for (const o of paid) add(sales, dayOf(o._creationTime), o.quantity)
    const waitlist = await ctx.db
      .query("waitlist")
      .withIndex("by_eventId", (q) => q.eq("eventId", event._id))
      .take(1000)
    // Page views for this experience since it was created (up to a year).
    const start = Math.max(event._creationTime, Date.now() - 365 * DAY)
    const viewDays = daysBack(Math.min(365, Math.ceil((Date.now() - start) / DAY) + 1))
    const views = new Map(viewDays.map((d) => [d, 0]))
    const path = `/experiences/${event.slug}`
    for (const day of viewDays) {
      const row = await ctx.db
        .query("analyticsDaily")
        .withIndex("by_day_and_metric_and_key", (q) =>
          q.eq("day", day).eq("metric", "page").eq("key", path),
        )
        .unique()
      if (row) views.set(day, row.count)
    }
    const tickets = paid.reduce((n, o) => n + o.quantity, 0)
    const revenueCents = paid.reduce((n, o) => n + o.amountCents, 0)
    const pageViews = [...views.values()].reduce((a, b) => a + b, 0)
    return {
      capacity: event.capacity,
      tickets,
      held,
      orders: paid.length,
      revenueCents,
      listCents: paid.reduce((n, o) => n + subtotalOf(o), 0),
      checkedIn: paid.filter((o) => o.checkedIn).reduce((n, o) => n + o.quantity, 0),
      ticketTypes: top(ticketTypes, 10),
      revenueByType: top(revenueByType, 10),
      sales: [...sales.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([label, value]) => ({ label, value })),
      views: [...views.entries()].map(([label, value]) => ({ label, value })),
      pageViews,
      // Paid orders per page view.
      conversion: pageViews ? paid.length / pageViews : 0,
      waitlist: { people: waitlist.length, seats: waitlist.reduce((n, w) => n + w.partySize, 0) },
      withRequests: paid.filter((o) => o.allergies || o.dietary || o.seating).length,
    }
  },
})

// Every order, newest first, for the order dashboard.
export const orders = query({
  args: {},
  handler: async (ctx) => {
    await requireStaff(ctx)
    const orders = await ctx.db.query("orders").order("desc").take(2000)
    const names = await eventNames(ctx, new Set(orders.map((o) => o.eventId)))
    return await Promise.all(
      orders.map(async (o) => {
        const buyer = await buyerOf(ctx, o)
        const n = names.get(o.eventId)
        const subtotalCents = subtotalOf(o)
        return {
          _id: o._id,
          createdAt: o._creationTime,
          status: o.status,
          experience: n?.name ?? "Deleted experience",
          eventId: o.eventId,
          startsAt: n?.event?.comingSoon ? null : (n?.event?.startsAt ?? null),
          buyer: buyer.name,
          email: buyer.email,
          guestCheckout: buyer.guest,
          guests: (o.guests ?? []).map((g) => `${g.firstName} ${g.lastName}`.trim()),
          items: o.items ?? [
            {
              typeId: "general",
              name: "General admission",
              priceCents: o.amountCents,
              quantity: o.quantity,
            },
          ],
          quantity: o.quantity,
          subtotalCents,
          // Square can take a coupon at payment; this is what it took off.
          discountCents: o.status === "paid" ? Math.max(0, subtotalCents - o.amountCents) : 0,
          amountCents: o.amountCents,
          paymentId: o.paymentId ?? null,
          allergies: o.allergies ?? "",
          dietary: o.dietary ?? "",
          seating: o.seating ?? "",
          checkedIn: o.checkedIn,
        }
      }),
    )
  },
})

// ---- Marketing: pop-ups and announcement bars ----

type PromoKind = "popup" | "bar"
const vPromoKind = v.union(v.literal("popup"), v.literal("bar"))

// Keeps a pop-up's or bar's name on file so its numbers outlive it.
export async function rememberPromo(
  ctx: MutationCtx,
  kind: PromoKind,
  promoId: string,
  title: string,
) {
  const row = await ctx.db
    .query("promoHistory")
    .withIndex("by_promoId", (q) => q.eq("promoId", promoId))
    .unique()
  if (!row) await ctx.db.insert("promoHistory", { kind, promoId, title })
  else if (row.title !== title && !row.removed)
    await ctx.db.patch("promoHistory", row._id, { title })
}

async function livePromo(ctx: QueryCtx, kind: PromoKind, id: string) {
  if (kind === "popup") {
    const key = ctx.db.normalizeId("popups", id)
    const doc = key && (await ctx.db.get("popups", key))
    return doc ? { title: doc.title, active: doc.active } : null
  }
  const key = ctx.db.normalizeId("announcementBars", id)
  const doc = key && (await ctx.db.get("announcementBars", key))
  return doc ? { title: doc.text, active: doc.active } : null
}

// A visitor saw, clicked or closed the live pop-up or bar. The browser sends each view once
// per visit.
export const trackPromo = mutation({
  args: {
    kind: vPromoKind,
    id: v.string(),
    event: v.union(v.literal("view"), v.literal("click"), v.literal("close")),
  },
  returns: v.null(),
  handler: async (ctx, { kind, id, event }) => {
    const live = await livePromo(ctx, kind, id)
    if (!live?.active) return null
    await bump(ctx, dayOf(Date.now()), "promo", `${kind}:${id}:${event}`)
    await rememberPromo(ctx, kind, id, live.title)
    return null
  },
})

export const marketing = query({
  args: { days: v.number() },
  handler: async (ctx, args) => {
    await requireSuper(ctx)
    if (![7, 30, 90, 365].includes(args.days)) throw new ConvexError("Pick a range.")
    const from = daysBack(args.days)[0]
    const fromTs = Date.now() - args.days * DAY

    type Row = {
      kind: PromoKind
      id: string
      title: string
      live: boolean
      active: boolean
      views: number
      clicks: number
      closes: number
      signups: number
      // Set when this row is an earlier version of a pop-up that now has another title.
      earlierOf?: string
    }
    const rows = new Map<string, Row>()
    const row = (kind: PromoKind, id: string, title = "") => {
      let r = rows.get(id)
      if (!r) {
        r = {
          kind,
          id,
          title,
          live: false,
          active: false,
          views: 0,
          clicks: 0,
          closes: 0,
          signups: 0,
        }
        rows.set(id, r)
      }
      if (!r.title && title) r.title = title
      return r
    }

    const removed = new Set<string>()
    for (const h of await ctx.db.query("promoHistory").take(2000)) {
      if (h.removed) removed.add(h.promoId)
      else row(h.kind, h.promoId, h.title)
    }
    for (const p of await ctx.db.query("popups").take(500)) {
      Object.assign(row("popup", p._id, p.title), { title: p.title, live: true, active: p.active })
    }
    for (const b of await ctx.db.query("announcementBars").take(500)) {
      Object.assign(row("bar", b._id, b.text), { title: b.text, live: true, active: b.active })
    }

    const promoRows = await ctx.db
      .query("analyticsDaily")
      .withIndex("by_day_and_metric_and_key", (q) => q.gte("day", from))
      .take(20000)
    for (const r of promoRows) {
      if (r.metric !== "promo") continue
      const [kind, id, event] = r.key.split(":") as [PromoKind, string, string]
      const target = row(kind, id)
      if (event === "view") target.views += r.count
      else if (event === "click") target.clicks += r.count
      else if (event === "close") target.closes += r.count
    }

    // Signups were kept from the start, so older and deleted pop-ups show them too.
    let newsletter = 0
    const signups = await ctx.db
      .query("popupSignups")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", fromTs))
      .take(20000)
    for (const s of signups) {
      if (!s.popupId) {
        newsletter++
        continue
      }
      // A pop-up can be edited into a different one later. Signups stay with the title they
      // were collected under, as their own row when that's no longer its title.
      const now = row("popup", s.popupId)
      if (!now.title || now.title === s.popupTitle) {
        now.title ||= s.popupTitle
        now.signups++
      } else {
        const earlier = row("popup", `${s.popupId}#${s.popupTitle}`, s.popupTitle)
        earlier.earlierOf = now.title
        earlier.signups++
      }
    }

    const list = [...rows.values()].filter((r) => !removed.has(r.id))
    const score = (r: Row) => r.signups * 1000 + r.clicks * 10 + r.views
    const sorted = (kind: PromoKind) =>
      list
        .filter((r) => r.kind === kind)
        .sort((a, b) => score(b) - score(a))
        .map((r) => ({
          ...r,
          title: r.title || (kind === "popup" ? "Untitled pop-up" : "Untitled bar"),
        }))
    return { popups: sorted("popup"), bars: sorted("bar"), newsletter }
  },
})

// Takes a deleted pop-up or bar out of Marketing analytics for good.
export const forgetPromo = mutation({
  args: { kind: vPromoKind, id: v.string() },
  returns: v.null(),
  handler: async (ctx, { kind, id }) => {
    await requireSuper(ctx)
    if (await livePromo(ctx, kind, id))
      throw new ConvexError("Delete it first. Its numbers can be removed once it's gone.")
    const row = await ctx.db
      .query("promoHistory")
      .withIndex("by_promoId", (q) => q.eq("promoId", id))
      .unique()
    if (row) await ctx.db.patch("promoHistory", row._id, { removed: true })
    else await ctx.db.insert("promoHistory", { kind, promoId: id, title: "", removed: true })
    return null
  },
})
