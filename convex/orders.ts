import { getAuthUserId } from "@convex-dev/auth/server"
import { ConvexError, v, type Infer } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc } from "./_generated/dataModel"
import type { Id } from "./_generated/dataModel"
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server"
import { normalizeEmail, ticketEmailRecipients } from "./access"
import { sendEmail, SITE_URL } from "./email"
import { emailCopy } from "./emailCopy"
import { designedEmail } from "./emailDesigns"
import { confirmationHtml, findTicketsHtml, ticketOrderHtml } from "./emailTemplate"
import { emailOf } from "./lib"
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

export const vBuyer = v.object({ firstName: v.string(), lastName: v.string(), email: v.string() })

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// A long random string for an order's private ticket link.
export function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
}

export const ticketUrl = (token: string) => `${SITE_URL}/tickets/${token}`

// Who bought an order: the first guest is the buyer. Older orders only have the account.
export async function buyerOf(ctx: Pick<QueryCtx, "db" | "runQuery">, order: Doc<"orders">) {
  const first = order.guests?.[0]
  const user = order.userId ? await ctx.db.get("users", order.userId) : null
  const name = first
    ? `${first.firstName} ${first.lastName}`
    : user
      ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || (user.name ?? "")
      : ""
  const email = order.email ?? (order.userId ? await emailOf(ctx, order.userId) : null)
  return { name, email, guest: !order.userId }
}

// Paid orders for one buyer: those on their account and those bought as a guest with their email.
async function ordersOf(
  ctx: QueryCtx,
  who: { userId: Id<"users"> | null; email: string | null },
  eventId?: Id<"events">,
) {
  const found = new Map<Id<"orders">, Doc<"orders">>()
  if (who.userId) {
    const userId = who.userId
    const rows = eventId
      ? await ctx.db
          .query("orders")
          .withIndex("by_userId_and_eventId", (q) => q.eq("userId", userId).eq("eventId", eventId))
          .take(100)
      : await ctx.db
          .query("orders")
          .withIndex("by_userId", (q) => q.eq("userId", userId))
          .order("desc")
          .take(100)
    for (const o of rows) found.set(o._id, o)
  }
  if (who.email) {
    const email = who.email
    const rows = eventId
      ? await ctx.db
          .query("orders")
          .withIndex("by_email_and_eventId", (q) => q.eq("email", email).eq("eventId", eventId))
          .take(100)
      : await ctx.db
          .query("orders")
          .withIndex("by_email", (q) => q.eq("email", email))
          .order("desc")
          .take(100)
    for (const o of rows) found.set(o._id, o)
  }
  return [...found.values()].sort((a, b) => b._creationTime - a._creationTime)
}

async function signedIn(ctx: QueryCtx) {
  const userId = await getAuthUserId(ctx)
  const email = userId ? await emailOf(ctx, userId) : null
  return { userId, email: email ? normalizeEmail(email) : null }
}

async function withEvent(ctx: QueryCtx, order: Doc<"orders">) {
  const event = await ctx.db.get("events", order.eventId)
  const title = event && (await ctx.db.get("titles", event.titleId))
  const { userId: _u, paymentId: _p, paymentLinkId: _l, squareOrderId: _s, ...rest } = order
  return { ...rest, event, title: title && (await withPoster(ctx, title)) }
}

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const who = await signedIn(ctx)
    if (who.userId === null) return []
    const orders = (await ordersOf(ctx, who)).filter((o) => o.status === "paid").slice(0, 50)
    return await Promise.all(orders.map((o) => withEvent(ctx, o)))
  },
})

// Older ticket pages (/account/tickets/<id>) for the signed-in buyer.
export const byRef = query({
  args: { ref: v.string() },
  handler: async (ctx, args) => {
    const who = await signedIn(ctx)
    const orderId = ctx.db.normalizeId("orders", args.ref)
    const order = orderId && (await ctx.db.get("orders", orderId))
    if (!order || who.userId === null) return null
    const owns = order.userId === who.userId || (!!order.email && order.email === who.email)
    return owns ? await withEvent(ctx, order) : null
  },
})

// The private ticket link works for anyone who has it, signed in or not.
export const byToken = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    if (args.token.length < 16) return null
    const order = await ctx.db
      .query("orders")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique()
    return order ? await withEvent(ctx, order) : null
  },
})

export const squareOrderIdFor = internalQuery({
  args: { ref: v.optional(v.string()), token: v.optional(v.string()) },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => {
    const token = args.token
    const orderId = args.ref ? ctx.db.normalizeId("orders", args.ref) : null
    const order = token
      ? await ctx.db
          .query("orders")
          .withIndex("by_token", (q) => q.eq("token", token))
          .unique()
      : orderId && (await ctx.db.get("orders", orderId))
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
  args: { ...reserveArgs.fields, buyer: v.optional(vBuyer) },
  returns: v.object({
    orderId: v.id("orders"),
    token: v.string(),
    slug: v.string(),
    lines: v.array(v.object({ name: v.string(), quantity: v.number(), priceCents: v.number() })),
    email: v.union(v.string(), v.null()),
    firstName: v.string(),
    lastName: v.string(),
  }),
  handler: async (ctx, { buyer, ...args }) => {
    const userId = await getAuthUserId(ctx)
    if (userId !== null) {
      const user = await ctx.db.get("users", userId)
      const firstName = user?.firstName?.trim()
      const lastName = user?.lastName?.trim()
      const email = await emailOf(ctx, userId)
      if (!firstName || !lastName)
        throw new ConvexError("Add your first and last name before buying tickets.")
      if (!email) throw new ConvexError("Your account has no email address.")
      return reserveTickets(ctx, { userId, firstName, lastName, email }, args)
    }
    if (!buyer) throw new ConvexError("Sign in, or check out as a guest with your name and email.")
    const email = normalizeEmail(buyer.email)
    if (!EMAIL_RE.test(email) || email.length > 200)
      throw new ConvexError("Enter a valid email address.")
    return reserveTickets(ctx, { userId: null, ...names(buyer), email }, args)
  },
})

// Split from `reserve` so the limits can be checked without a signed-in session.
// The ticket limit is per email, so it applies the same to guests and members.
export async function reserveTickets(
  ctx: MutationCtx,
  buyer: { userId: Id<"users"> | null; firstName: string; lastName: string; email: string },
  args: Infer<typeof reserveArgs>,
) {
  const { userId, firstName, lastName } = buyer
  const email = normalizeEmail(buyer.email)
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
  const held = await ordersOf(ctx, { userId, email }, event._id)
  // A new checkout replaces this buyer's unfinished one, so backing out of Square never locks them
  // out. Only their own: a guest typing someone's email never cancels that member's checkout.
  for (const o of held)
    if (o.status === "pending" && (o.userId ?? null) === userId) await releaseOrder(ctx, o._id)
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
  const token = newToken()
  const orderId = await ctx.db.insert("orders", {
    ...(userId && { userId }),
    email,
    token,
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
    token,
    slug: event.slug,
    lines: lines.map((l) => ({
      name: `${title?.name ?? "Dinner"}, ${new Date(event.startsAt).toDateString()}: ${l.name}`,
      quantity: l.quantity,
      priceCents: l.priceCents,
    })),
    email,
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

async function confirmationEmail(ctx: MutationCtx, orderId: Id<"orders">, key?: string) {
  let order = await ctx.db.get("orders", orderId)
  if (order === null) return
  // Older orders get their ticket link the first time it's needed.
  if (!order.token) {
    await ctx.db.patch("orders", order._id, { token: newToken() })
    order = (await ctx.db.get("orders", order._id)) ?? order
  }
  const event = await ctx.db.get("events", order.eventId)
  const title = event && (await ctx.db.get("titles", event.titleId))
  const { email } = await buyerOf(ctx, order)
  if (!event || !email || !order.token) return
  const ticketsUrl = ticketUrl(order.token)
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
  const custom = await designedEmail(ctx, "confirmation", {
    movie: title?.name ?? "Scenes & Supper",
    link: ticketsUrl,
  })
  const html =
    custom?.html ??
    confirmationHtml({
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
      ticketsUrl,
    })
  await sendEmail(
    ctx,
    email,
    custom?.subject ?? copy.confirmSubject,
    custom?.text ??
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
        `${copy.confirmButton}: ${ticketsUrl}`,
        "",
        copy.confirmSignoff,
      ].join("\n"),
    key ?? `order-${order._id}`,
    html,
  )
}

// Paid tickets the signed-in buyer already holds for one dinner.
export const heldFor = query({
  args: { eventId: v.id("events") },
  returns: v.number(),
  handler: async (ctx, args) => {
    const who = await signedIn(ctx)
    if (who.userId === null) return 0
    const orders = await ordersOf(ctx, who, args.eventId)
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
    const { name: buyer, email, guest } = await buyerOf(ctx, order)
    const name = title?.name ?? "Experience"
    const when = event.comingSoon
      ? "Date coming soon"
      : new Date(event.startsAt).toLocaleString("en-US", {
          dateStyle: "full",
          timeStyle: "short",
          timeZone: "America/New_York",
        })
    const tickets = order.items?.length ? linesSummary(order.items) : `${order.quantity} seats`
    const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`
    const listCents = order.items?.reduce((n, l) => n + l.priceCents * l.quantity, 0)
    const discountCents = listCents === undefined ? 0 : Math.max(0, listCents - order.amountCents)
    const guestsUrl = `${SITE_URL}/admin/experiences/${event._id}/guests`
    const rows: [string, string][] = [
      ["Experience", name],
      ["When", when],
      [
        "Buyer",
        [buyer, email, guest ? "guest checkout" : ""].filter(Boolean).join(" · ") || "Unknown",
      ],
      ["Tickets", tickets],
      ["Guests", (order.guests ?? []).map((g) => `${g.firstName} ${g.lastName}`).join(", ") || "—"],
      ...(listCents !== undefined
        ? ([["Ticket total", dollars(listCents)]] as [string, string][])
        : []),
      ["Discount", discountCents > 0 ? `−${dollars(discountCents)}` : "None"],
      ["Amount paid", dollars(order.amountCents)],
      ["Allergies", order.allergies || "—"],
      ["Dietary requests", order.dietary || "—"],
      ["Seating requests", order.seating || "—"],
      ["Seats left", `${Math.max(0, event.capacity - event.sold)} of ${event.capacity}`],
    ]
    const copy = await emailCopy(ctx, name)
    const subject = copy.teamSubject
    const text = [...rows.map(([k, val]) => `${k}: ${val}`), "", `Guest list: ${guestsUrl}`].join(
      "\n",
    )
    const custom = await designedEmail(ctx, "team-order", { movie: name, link: guestsUrl })
    const html =
      custom?.html ?? ticketOrderHtml({ title: subject, rows, guestsUrl, copy, siteUrl: SITE_URL })
    for (const to of recipients)
      await sendEmail(
        ctx,
        to,
        custom?.subject ?? subject,
        custom?.text ?? text,
        `team-order-${order._id}-${to}`,
        html,
      )
    return null
  },
})

// "Resend confirmation" on the ticket page sends the confirmation email to the buyer again.
export const resend = mutation({
  args: { token: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const order = await ctx.db
      .query("orders")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique()
    if (order === null || order.status !== "paid") throw new ConvexError("Order not found.")
    const now = Date.now()
    if (order.resentAt && now - order.resentAt < 2 * 60 * 1000)
      throw new ConvexError("We just sent it. Check your inbox and spam folder.")
    await ctx.db.patch("orders", order._id, { resentAt: now })
    await confirmationEmail(ctx, order._id, `order-${order._id}-resend-${now}`)
    return null
  },
})

const LOOKUP_GAP = 5 * 60 * 1000

// "Find my tickets": emails the ticket links for every upcoming order bought with an address.
// It answers the same whether or not the address has orders, so nobody can use it to check
// who bought tickets, and it sends at most once every 5 minutes per address.
export const findTickets = mutation({
  args: { email: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email)
    if (!EMAIL_RE.test(email) || email.length > 200)
      throw new ConvexError("Enter a valid email address.")
    const now = Date.now()
    const last = await ctx.db
      .query("ticketLookups")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique()
    if (last && now - last.sentAt < LOOKUP_GAP) return null
    if (last) await ctx.db.patch("ticketLookups", last._id, { sentAt: now })
    else await ctx.db.insert("ticketLookups", { email, sentAt: now })

    const orders = await ctx.db
      .query("orders")
      .withIndex("by_email", (q) => q.eq("email", email))
      .order("desc")
      .take(100)
    const list: { name: string; when: string; url: string }[] = []
    for (const order of orders) {
      if (order.status !== "paid") continue
      const event = await ctx.db.get("events", order.eventId)
      if (!event || event.startsAt < now - 24 * 60 * 60 * 1000) continue
      let token = order.token
      if (!token) {
        token = newToken()
        await ctx.db.patch("orders", order._id, { token })
      }
      const title = await ctx.db.get("titles", event.titleId)
      list.push({
        name: title?.name ?? "Scenes & Supper",
        when: event.comingSoon
          ? "Date coming soon"
          : new Date(event.startsAt).toLocaleString("en-US", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "America/New_York",
            }),
        url: ticketUrl(token),
      })
    }
    if (list.length === 0) return null
    const copy = await emailCopy(ctx, "")
    // A designed email links to the most recent order's tickets.
    const custom = await designedEmail(ctx, "find-tickets", {
      movie: list[0].name,
      link: list[0].url,
    })
    await sendEmail(
      ctx,
      email,
      custom?.subject ?? copy.findSubject,
      custom?.text ??
        [copy.findIntro, "", ...list.map((o) => `${o.name}, ${o.when}: ${o.url}`)].join("\n"),
      `find-tickets-${email}-${now}`,
      custom?.html ?? findTicketsHtml({ orders: list, copy, siteUrl: SITE_URL }),
    )
    return null
  },
})

// Gives older orders (from before guest checkout) the buyer's email and a ticket link,
// a batch at a time. Runs hourly from crons.ts; once every order has a link it does nothing.
export const backfill = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_token", (q) => q.eq("token", undefined))
      .take(100)
    for (const order of orders) {
      const email = order.email ?? (order.userId ? await emailOf(ctx, order.userId) : null)
      await ctx.db.patch("orders", order._id, {
        token: newToken(),
        ...(email && { email: normalizeEmail(email) }),
      })
    }
    if (orders.length === 100) await ctx.scheduler.runAfter(0, internal.orders.backfill, {})
    return null
  },
})
