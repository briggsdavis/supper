import { getAuthUserId } from "@convex-dev/auth/server"
import { ConvexError, v } from "convex/values"
import { components } from "./_generated/api"
import type { Id } from "./_generated/dataModel"
import {
  env,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server"
import { isMasterEmail, MASTER_EMAILS } from "./masters"

export const MASTER_EMAIL = MASTER_EMAILS[0]

export type AccessRole = "master" | "super" | "admin" | "logistics"

type AccessCtx = Pick<QueryCtx, "auth" | "db" | "runQuery">

const roleValidator = v.union(v.literal("super"), v.literal("admin"), v.literal("logistics"))

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

export async function roleForEmail(
  ctx: Pick<QueryCtx, "db">,
  email: string | undefined | null,
): Promise<AccessRole | null> {
  if (!email) return null
  const normalized = normalizeEmail(email)
  if (isMasterEmail(normalized)) return "master"
  const row = await ctx.db
    .query("adminAccess")
    .withIndex("by_email", (q) => q.eq("email", normalized))
    .unique()
  return row?.role ?? null
}

export async function accessForUser(ctx: AccessCtx, userId: Id<"users">) {
  const email = await ctx.runQuery(components.authEmail.verifiedEmails.getPrimaryEmail, {
    userId,
  })
  if (!email) return null
  const role = await roleForEmail(ctx, email)
  if (!role) return null
  return { userId, email: normalizeEmail(email), role }
}

export async function getAccess(ctx: AccessCtx) {
  const userId = await getAuthUserId(ctx)
  if (userId === null) return null
  return await accessForUser(ctx, userId)
}

// Only the master account manages the team.
async function requireManager(ctx: AccessCtx) {
  const access = await getAccess(ctx)
  if (access?.role !== "master") throw new ConvexError("Only the master account manages the team.")
  return access
}

function cleanName(name: string) {
  return name.trim().replace(/\s+/g, " ").slice(0, 80) || undefined
}

async function signOutEmail(ctx: MutationCtx, email: string) {
  const found = await ctx.runMutation(components.authEmail.verifiedEmails.lookupEmail, { email })
  if (!found.success) return
  const sessions = await ctx.runQuery(components.auth.public.listSessions, {
    userId: found.userId,
  })
  if (sessions.length === 0) return
  await ctx.runMutation(components.auth.public.revokeSessions, {
    sessionIds: sessions.map((session) => session.sessionId),
  })
}

export const me = query({
  args: {},
  handler: async (ctx) => {
    const access = await getAccess(ctx)
    return access ? { email: access.email, role: access.role } : null
  },
})

export const list = query({
  args: {},
  handler: async (ctx) => {
    const access = await getAccess(ctx)
    if (access?.role !== "master") return []
    const rows = await ctx.db.query("adminAccess").take(500)
    return rows
      .filter((row) => !isMasterEmail(row.email))
      .map((row) => ({
        _id: row._id,
        email: row.email,
        name: row.name ?? "",
        role: row.role,
        ticketEmails: row.role === "logistics" || row.ticketEmails === true,
      }))
      .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email))
  },
})

export const add = mutation({
  args: { name: v.string(), email: v.string(), role: roleValidator, ticketEmails: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const access = await requireManager(ctx)
    const email = normalizeEmail(args.email)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ConvexError("Enter a valid email")
    if (isMasterEmail(email)) throw new ConvexError("That email is a master account")
    const name = cleanName(args.name)
    if (!name) throw new ConvexError("Enter a name")
    const existing = await ctx.db
      .query("adminAccess")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique()
    if (existing) throw new ConvexError("That email is already on the team")
    await ctx.db.insert("adminAccess", {
      email,
      name,
      role: args.role,
      ticketEmails: args.role === "logistics" || args.ticketEmails,
      addedBy: access.email,
    })
    return null
  },
})

export const update = mutation({
  args: {
    id: v.id("adminAccess"),
    name: v.string(),
    role: roleValidator,
    ticketEmails: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireManager(ctx)
    const row = await ctx.db.get("adminAccess", args.id)
    if (!row) throw new ConvexError("Not found")
    const name = cleanName(args.name)
    if (!name) throw new ConvexError("Enter a name")
    await ctx.db.patch("adminAccess", row._id, {
      name,
      role: args.role,
      ticketEmails: args.role === "logistics" || args.ticketEmails,
    })
    return null
  },
})

export const remove = mutation({
  args: { id: v.id("adminAccess") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireManager(ctx)
    const row = await ctx.db.get("adminAccess", args.id)
    if (!row) return null
    await ctx.db.delete("adminAccess", row._id)
    await signOutEmail(ctx, row.email)
    return null
  },
})

// Everyone who gets an email for each paid ticket order.
export async function ticketEmailRecipients(ctx: Pick<QueryCtx, "db">) {
  const rows = await ctx.db.query("adminAccess").take(500)
  return rows.filter((r) => r.role === "logistics" || r.ticketEmails).map((r) => r.email)
}

export const importExisting = internalMutation({
  args: {},
  handler: async (ctx) => {
    const added: string[] = []
    for (const raw of (env.ADMIN_EMAILS ?? "").split(",")) {
      const email = normalizeEmail(raw)
      if (!email || isMasterEmail(email)) continue
      const existing = await ctx.db
        .query("adminAccess")
        .withIndex("by_email", (q) => q.eq("email", email))
        .unique()
      if (existing) continue
      await ctx.db.insert("adminAccess", { email, role: "super", addedBy: MASTER_EMAIL })
      added.push(email)
    }
    return added
  },
})
