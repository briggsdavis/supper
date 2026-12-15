import { getAuthUserId } from "@convex-dev/auth/server"
import { ConvexError, v, type Infer } from "convex/values"
import { internal } from "./_generated/api"
import type { Id } from "./_generated/dataModel"
import { internalMutation, internalQuery, query, type MutationCtx } from "./_generated/server"
import { ticketEmailRecipients } from "./access"
import { sendEmail, SITE_URL } from "./email"
import { emailCopy } from "./emailCopy"
import { confirmationHtml, ticketOrderHtml } from "./emailTemplate"
import { emailOf, requireUser } from "./lib"
import {
  isComingSoon,
  linesSummary,
  MAX_PER_PERSON,
  MIN_SEATS,
  ticketTypesOf,
  type TicketLine,
} from "./tickets"
import { withPoster } from "./titles"
import { names } from "./users"

export const vPick = v.object({ typeId: v.string(), quantity: v.number() })

export const HOLD_MS = 33 * 60 * 1000
export const vGuest = v.object({ firstName: v.string(), lastName: v.string() })

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return []
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .order("desc")
      .take(50)
    return await Promise.all(
      orders
        .filter((o) => o.status === "paid")
        .map(async (o) => {
          const event = await ctx.db.get("events", o.eventId)
          const title = event && (await ctx.db.get("titles", event.titleId))
          return {
            ...o,
            event,
            title: title && (await withPoster(ctx, title)),
          }
        }),
    )
  },
})

export const byRef = query({
  args: { ref: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    const orderId = ctx.db.normalizeId("orders", args.ref)
    const order = orderId && (await ctx.db.get("orders", orderId))
    if (!order || order.userId !== userId) return null
    const event = await ctx.db.get("events", order.eventId)
    const title = event && (await ctx.db.get("titles", event.titleId))
    return { ...order, event, title: title && (await withPoster(ctx, title)) }
  },
})

export const squareOrderIdFor = internalQuery({
  args: { ref: v.string() },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => {
    const orderId = ctx.db.normalizeId("orders", args.ref)
    const order = orderId && (await ctx.db.get("orders", orderId))
    if (!order || order.status === "paid") return null
    return order.squareOrderId ?? null
  },
})

const reserveArgs = v.object({
  eventId: v.id("events"),
  items: v.array(vPick),
  guests: v.array(vGuest),
  dietary: v.union(v.string(), v.null()),
  allergies: v.optional(v.string()),
  seating: v.optional(v.string()),
})

export const reserve = internalMutation({
  args: reserveArgs.fields,
  returns: v.object({
    orderId: v.id("orders"),
    slug: v.string(),
    lines: v.array(v.object({ name: v.string(), quantity: v.number(), priceCents: v.number() })),
    email: v.union(v.string(), v.null()),
    firstName: v.string(),
    lastName: v.string(),
  }),
  handler: async (ctx, args) => reserveTickets(ctx, await requireUser(ctx), args),
})

// Split from `reserve` so the limits can be checked without a signed-in session.
export async function reserveTickets(
  ctx: MutationCtx,
  userId: Id<"users">,
  args: Infer<typeof reserveArgs>,
) {
  const user = await ctx.db.get("users", userId)
  const firstName = user?.firstName?.trim()
  const lastName = user?.lastName?.trim()
  if (!firstName || !lastName)
    throw new ConvexError("Add your first and last name before buying tickets.")
  const event = await ctx.db.get("events", args.eventId)
  if (event === null || !event.published) throw new ConvexError("This dinner isn't on sale.")
  if (isComingSoon(event)) throw new ConvexError("Tickets for this dinner aren't on sale yet.")
  if (event.startsAt < Date.now()) throw new ConvexError("This dinner already happened.")
  const types = ticketTypesOf(event)
  const lines: TicketLine[] = []
  for (const pick of args.items) {
    const type = types.find((t) => t.id === pick.typeId)
    if (!type) throw new ConvexError("That ticket type isn't available. Refresh and try again.")
    if (!Number.isInteger(pick.quantity) || pick.quantity < 0)
      throw new ConvexError("Pick a whole number of tickets.")
    if (pick.quantity === 0) continue
    const line = lines.find((l) => l.typeId === type.id)
    if (line) line.quantity += pick.quantity
    else
      lines.push({
        typeId: type.id,
        name: type.name,
        priceCents: type.priceCents,
        quantity: pick.quantity,
      })
  }
  const quantity = lines.reduce((n, l) => n + l.quantity, 0)
  const held = await ctx.db
    .query("orders")
    .withIndex("by_userId_and_eventId", (q) => q.eq("userId", userId).eq("eventId", event._id))
    .take(50)
  // A new checkout replaces this buyer's unfinished one, so backing out of Square never locks them out.
  for (const o of held) if (o.status === "pending") await releaseOrder(ctx, o._id)
  const owned = held.filter((o) => o.status === "paid").reduce((n, o) => n + o.quantity, 0)
  const allowed = MAX_PER_PERSON - owned
  if (allowed < MIN_SEATS)
    throw new ConvexError(
      `You already have ${owned} tickets for this dinner. The limit is ${MAX_PER_PERSON} per person.`,
    )
  if (quantity < MIN_SEATS || quantity > allowed)
    throw new ConvexError(
      owned
        ? `You already have ${owned} tickets. You can add ${MIN_SEATS === allowed ? MIN_SEATS : `${MIN_SEATS} to ${allowed}`} more.`
        : `Pick ${MIN_SEATS} to ${MAX_PER_PERSON} tickets.`,
    )
  if (args.guests.length !== quantity - 1) throw new ConvexError("Add a name for every ticket.")
  const guests = [
    { firstName, lastName },
    ...args.guests.map((g) => {
      const { firstName, lastName } = names(g)
      return { firstName, lastName }
    }),
  ]
  const dietary = args.dietary === null ? "" : args.dietary.trim().slice(0, 500)
  const allergies = args.allergies?.trim().slice(0, 500) || undefined
  const seating = args.seating?.trim().slice(0, 500) || undefined
  const fresh = (await ctx.db.get("events", event._id)) ?? event
  const left = fresh.capacity - fresh.sold
  if (quantity > left)
    throw new ConvexError(
      left >= MIN_SEATS ? `Only ${left} ${left === 1 ? "seat" : "seats"} left.` : "Sold out.",
    )
  const title = await ctx.db.get("titles", event.titleId)
  await ctx.db.patch("events", event._id, {
    sold: fresh.sold + quantity,
  })
  const orderId = await ctx.db.insert("orders", {
    userId,
    eventId: event._id,
    quantity,
    items: lines,
    guests,
    dietary,
    allergies,
    seating,
    amountCents: lines.reduce((n, l) => n + l.priceCents * l.quantity, 0),
    status: "pending",
    checkedIn: false,
  })
  await ctx.scheduler.runAfter(HOLD_MS, internal.orders.release, { orderId })
  return {
    orderId,
    slug: event.slug,
    lines: lines.map((l) => ({
      name: `${title?.name ?? "Dinner"}, ${new Date(event.startsAt).toDateString()}: ${l.name}`,
      quantity: l.quantity,
      priceCents: l.priceCents,
    })),
    email: await emailOf(ctx, userId),
    firstName,
    lastName,
  }
}

export const attachPayment = internalMutation({
  args: {
    orderId: v.id("orders"),
    squareOrderId: v.string(),
    paymentLinkId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { orderId, ...fields }) => {
    await ctx.db.patch("orders", orderId, fields)
    return null
  },
})

export const release = internalMutation({
  args: { orderId: v.id("orders") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await releaseOrder(ctx, args.orderId)
    return null
  },
})

async function releaseOrder(ctx: MutationCtx, orderId: Id<"orders">) {
  const order = await ctx.db.get("orders", orderId)
  if (order === null || order.status !== "pending") return
  await ctx.db.patch("orders", order._id, { status: "expired" })
  const event = await ctx.db.get("events", order.eventId)
  if (event)
    await ctx.db.patch("events", event._id, {
      sold: Math.max(0, event.sold - order.quantity),
    })
  if (order.paymentLinkId)
    await ctx.scheduler.runAfter(0, internal.square.deactivate, {
      paymentLinkId: order.paymentLinkId,
    })
}

export const markPaid = internalMutation({
  args: {
    squareOrderId: v.string(),
    paymentId: v.string(),
    amountCents: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const order = await ctx.db
      .query("orders")
      .withIndex("by_squareOrderId", (q) => q.eq("squareOrderId", args.squareOrderId))
      .unique()
    if (order === null || order.status === "paid") return null
    const event = await ctx.db.get("events", order.eventId)
    if (event === null) return null
    if (order.status === "expired")
      await ctx.db.patch("events", event._id, {
        sold: event.sold + order.quantity,
      })
    await ctx.db.patch("orders", order._id, {
      status: "paid",
      paymentId: args.paymentId,
      ...(args.amountCents !== undefined && { amountCents: args.amountCents }),
    })
    await confirmationEmail(ctx, order._id)
    await ctx.scheduler.runAfter(0, internal.orders.notifyTeam, { orderId: order._id })
    return null
  },
})

async function confirmationEmail(ctx: MutationCtx, orderId: Id<"orders">) {
  const order = await ctx.db.get("orders", orderId)
  if (order === null) return
  const event = await ctx.db.get("events", order.eventId)
  const title = event && (await ctx.db.get("titles", event.titleId))
  const email = await emailOf(ctx, order.userId)
  if (!event || !email) return
  const when = new Date(event.startsAt).toLocaleString("en-US", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "America/New_York",
  })
  const seats = order.items?.length
    ? linesSummary(order.items)
    : order.quantity === 1
      ? "1 seat"
      : `${order.quantity} seats`
  const zone = { timeZone: "America/New_York" } as const
  const detailsUrl = `${SITE_URL}/experiences/${event.slug}`
  const copy = await emailCopy(ctx, title?.name ?? "Scenes & Supper")
  const html = confirmationHtml({
    copy,
    siteUrl: SITE_URL,
    name: title?.name ?? "Scenes & Supper",
    posterUrl: title ? (await withPoster(ctx, title)).posterUrl : null,
    date: new Date(event.startsAt).toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      ...zone,
    }),
    time: new Date(event.startsAt).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      ...zone,
    }),
    address: event.address,
    seats: order.quantity,
    tickets: order.items?.map((l) => `${l.quantity} × ${l.name}`),
    guests: (order.guests ?? []).map((g) => `${g.firstName} ${g.lastName}`),
    detailsUrl,
  })
  await sendEmail(
    ctx,
    email,
    copy.confirmSubject,
    [
      `${copy.confirmHeading} ${title?.name ?? "our next dinner"}: ${seats}.`,
      "",
      copy.confirmIntro,
      "",
      `When: ${when}`,
      `Where: ${event.address}`,
      ...(order.guests
        ? ["", copy.confirmGuests, ...order.guests.map((g) => `${g.firstName} ${g.lastName}`)]
        : []),
      "",
      `${copy.confirmDetails}: ${detailsUrl}`,
      `${copy.confirmButton}: ${SITE_URL}/account`,
      "",
      copy.confirmSignoff,
    ].join("\n"),
    `order-${order._id}`,
    html,
  )
}

// Paid tickets the signed-in buyer already holds for one dinner.
export const heldFor = query({
  args: { eventId: v.id("events") },
  returns: v.number(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return 0
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_userId_and_eventId", (q) => q.eq("userId", userId).eq("eventId", args.eventId))
      .take(50)
    return orders.filter((o) => o.status === "paid").reduce((n, o) => n + o.quantity, 0)
  },
})

// The team members with ticket emails on hear about every paid order.
export const notifyTeam = internalMutation({
  args: { orderId: v.id("orders") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const order = await ctx.db.get("orders", args.orderId)
    if (order === null || order.status !== "paid") return null
    const event = await ctx.db.get("events", order.eventId)
    const title = event && (await ctx.db.get("titles", event.titleId))
    const recipients = await ticketEmailRecipients(ctx)
    if (!event || recipients.length === 0) return null
    const user = await ctx.db.get("users", order.userId)
    const buyer = user ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || user.name : ""
    const email = await emailOf(ctx, order.userId)
    const name = title?.name ?? "Experience"
    const when = event.comingSoon
      ? "Date coming soon"
      : new Date(event.startsAt).toLocaleString("en-US", {
          dateStyle: "full",
          timeStyle: "short",
          timeZone: "America/New_York",
        })
    const tickets = order.items?.length ? linesSummary(order.items) : `${order.quantity} seats`
    const paid = `$${(order.amountCents / 100).toFixed(2)}`
    const guestsUrl = `${SITE_URL}/admin/experiences/${event._id}/guests`
    const rows: [string, string][] = [
      ["Experience", name],
      ["When", when],
      ["Buyer", [buyer, email].filter(Boolean).join(" · ") || "Unknown"],
      ["Tickets", tickets],
      ["Guests", (order.guests ?? []).map((g) => `${g.firstName} ${g.lastName}`).join(", ") || "—"],
      ["Paid", paid],
      ["Allergies", order.allergies || "—"],
      ["Dietary requests", order.dietary || "—"],
      ["Seating requests", order.seating || "—"],
      ["Seats left", `${Math.max(0, event.capacity - event.sold)} of ${event.capacity}`],
    ]
    const subject = `New order: ${name}, ${tickets}`
    const text = [...rows.map(([k, val]) => `${k}: ${val}`), "", `Guest list: ${guestsUrl}`].join(
      "\n",
    )
    const html = ticketOrderHtml({ title: subject, rows, guestsUrl, siteUrl: SITE_URL })
    for (const to of recipients)
      await sendEmail(ctx, to, subject, text, `team-order-${order._id}-${to}`, html)
    return null
  },
})
