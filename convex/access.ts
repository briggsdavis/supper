import { getAuthUserId } from "@convex-dev/auth/server"
import { ConvexError, v } from "convex/values"
import { components } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import {
  env,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server"

export const MASTER_EMAIL = "info@socialsatisfaction.agency"

export type AccessRole = "master" | "super" | "admin"

type Access = { email: string; role: AccessRole }

type AccessCtx = Pick<QueryCtx, "auth" | "db" | "runQuery">

const roleValidator = v.union(v.literal("super"), v.literal("admin"))

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

export async function roleForEmail(
  ctx: Pick<QueryCtx, "db">,
  email: string | undefined | null,
): Promise<AccessRole | null> {
  if (!email) return null
  const normalized = normalizeEmail(email)
  if (normalized === MASTER_EMAIL) return "master"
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

async function requireManager(ctx: AccessCtx) {
  const access = await getAccess(ctx)
  if (!access || access.role === "admin") throw new ConvexError("Not authorized")
  return access
}

function canRemove(access: Access, row: Doc<"adminAccess">) {
  if (access.role === "master") return true
  return access.role === "super" && row.addedBy === access.email && row.role === "admin"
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
    if (!access || access.role === "admin") return []
    const rows =
      access.role === "master"
        ? await ctx.db.query("adminAccess").take(500)
        : await ctx.db
            .query("adminAccess")
            .withIndex("by_addedBy", (q) => q.eq("addedBy", access.email))
            .take(500)
    return rows.map((row) => ({
      _id: row._id,
      email: row.email,
      role: row.role,
      addedBy: row.addedBy,
      canRemove: canRemove(access, row),
    }))
  },
})

export const add = mutation({
  args: { email: v.string(), role: roleValidator },
  handler: async (ctx, args) => {
    const access = await requireManager(ctx)
    const email = normalizeEmail(args.email)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ConvexError("Enter a valid email")
    if (email === MASTER_EMAIL) throw new ConvexError("That email is the master admin")
    const existing = await ctx.db
      .query("adminAccess")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique()
    if (existing) throw new ConvexError("That email already has access")
    await ctx.db.insert("adminAccess", { email, role: args.role, addedBy: access.email })
    return null
  },
})

export const remove = mutation({
  args: { id: v.id("adminAccess") },
  handler: async (ctx, args) => {
    const access = await requireManager(ctx)
    const row = await ctx.db.get("adminAccess", args.id)
    if (!row) return null
    if (!canRemove(access, row)) throw new ConvexError("You can't remove this admin")
    await ctx.db.delete("adminAccess", row._id)
    await signOutEmail(ctx, row.email)
    return null
  },
})

export const importExisting = internalMutation({
  args: {},
  handler: async (ctx) => {
    const added: string[] = []
    for (const raw of (env.ADMIN_EMAILS ?? "").split(",")) {
      const email = normalizeEmail(raw)
      if (!email || email === MASTER_EMAIL) continue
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
