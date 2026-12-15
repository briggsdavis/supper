import { getAuthUserId } from "@convex-dev/auth/server"
import { ConvexError } from "convex/values"
import { components } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import type { QueryCtx } from "./_generated/server"
import { accessForUser } from "./access"

type AuthCtx = Pick<QueryCtx, "auth" | "db" | "runQuery">

export async function withRecipeImage(ctx: QueryCtx, recipe: Doc<"recipes">) {
  return {
    ...recipe,
    imageUrl: recipe.imageId ? await ctx.storage.getUrl(recipe.imageId) : null,
  }
}

export async function emailOf(ctx: Pick<QueryCtx, "runQuery">, userId: Id<"users">) {
  return await ctx.runQuery(components.authEmail.verifiedEmails.getPrimaryEmail, { userId })
}

// Website super or regular (and the master account). Logistics is not an admin.
export async function isAdmin(ctx: AuthCtx, userId: Id<"users">) {
  const access = await accessForUser(ctx, userId)
  return access !== null && access.role !== "logistics"
}

// Anyone on the team who can open the dashboard, logistics included.
export async function isStaff(ctx: AuthCtx, userId: Id<"users">) {
  return (await accessForUser(ctx, userId)) !== null
}

// For what logistics can do: experiences, guest lists, check-in and orders.
export async function requireStaff(ctx: AuthCtx) {
  const userId = await requireUser(ctx)
  if (!(await isStaff(ctx, userId))) throw new ConvexError("Team only.")
  return userId
}

export async function requireUser(ctx: AuthCtx) {
  const userId = await getAuthUserId(ctx)
  if (userId === null) throw new ConvexError("Sign in first.")
  return userId
}

export async function requireAdmin(ctx: AuthCtx) {
  const userId = await requireUser(ctx)
  if (!(await isAdmin(ctx, userId))) throw new ConvexError("Admins only.")
  return userId
}

export function slugify(text: string) {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "item"
  )
}

export async function uniqueSlug(
  taken: (slug: string) => Promise<{ _id: string } | null>,
  base: string,
  selfId?: string,
) {
  const root = slugify(base)
  for (let i = 1; ; i++) {
    const slug = i === 1 ? root : `${root}-${i}`
    const hit = await taken(slug)
    if (hit === null || hit._id === selfId) return slug
  }
}

// Super admins (and the master account) only: analytics and access.
export async function requireSuper(ctx: AuthCtx) {
  const userId = await requireUser(ctx)
  const access = await accessForUser(ctx, userId)
  if (access?.role !== "master" && access?.role !== "super")
    throw new ConvexError("Super admins only.")
  return userId
}

export function cleanText(value: string | undefined, max: number) {
  const text = value?.trim().slice(0, max)
  return text || undefined
}

// "YYYY-MM-DD" in New York time.
export function dayOf(ts: number) {
  return new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/New_York" })
}
