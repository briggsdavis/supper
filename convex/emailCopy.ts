import { ConvexError, v } from "convex/values"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { requireAdmin } from "./lib"

export const EMAIL_FIELDS = [
  {
    email: "Ticket confirmation",
    fields: [
      { key: "confirmSubject", label: "Subject line", text: "You're in: {movie}" },
      { key: "confirmHeading", label: "Line above the movie title", text: "You're coming to" },
      {
        key: "confirmIntro",
        label: "Intro paragraph",
        text: "The lights go down, the film rolls, and every course arrives with the scene it came from.",
        long: true,
      },
      {
        key: "confirmGuests",
        label: "Line before the guest list",
        text: "We've saved a place for each of you:",
      },
      { key: "confirmButton", label: "Button", text: "See your tickets" },
      { key: "confirmDetails", label: "Link under the button", text: "About this dinner" },
      { key: "confirmSignoff", label: "Sign-off", text: "See you at the table." },
    ],
  },
  {
    email: "New dinner alert",
    fields: [
      { key: "alertSubject", label: "Subject line", text: "New dinner: {movie}" },
      { key: "alertHeading", label: "Line above the movie title", text: "Now booking" },
      { key: "alertIntro", label: "Opening line", text: "We just opened seats for {movie}." },
      { key: "alertTickets", label: "Ticket link label", text: "Get tickets" },
      { key: "alertUnsubscribe", label: "Unsubscribe link label", text: "Turn off these emails" },
      { key: "alertSignoff", label: "Sign-off", text: "Save us a seat at the table." },
    ],
  },
  {
    email: "Sign-in link",
    fields: [
      { key: "signInSubject", label: "Subject line", text: "Your Scenes & Supper sign-in link" },
      { key: "signInHeading", label: "Line above the logo text", text: "Step inside" },
      {
        key: "signInIntro",
        label: "Intro paragraph",
        text: "Tap the button below to sign in. No password needed.",
        long: true,
      },
      { key: "signInButton", label: "Button", text: "Sign in" },
      { key: "signInSignoff", label: "Sign-off", text: "See you at the table." },
    ],
  },
] as const

type Key = (typeof EMAIL_FIELDS)[number]["fields"][number]["key"]
export type EmailCopy = Record<Key, string>

const DEFAULTS = Object.fromEntries(
  EMAIL_FIELDS.flatMap((e) => e.fields.map((f) => [f.key, f.text])),
) as EmailCopy

async function saved(ctx: QueryCtx) {
  return (await ctx.db.query("emailCopy").first())?.text ?? {}
}

export async function emailCopy(ctx: QueryCtx, movie: string): Promise<EmailCopy> {
  const text = await saved(ctx)
  return Object.fromEntries(
    Object.entries(DEFAULTS).map(([key, fallback]) => [
      key,
      (text[key]?.trim() || fallback).replaceAll("{movie}", movie),
    ]),
  ) as EmailCopy
}

export const get = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx)
    const text = await saved(ctx)
    return EMAIL_FIELDS.map((e) => ({
      email: e.email,
      fields: e.fields.map((f) => ({
        key: f.key,
        label: f.label,
        long: "long" in f && f.long,
        fallback: f.text,
        value: text[f.key] ?? "",
      })),
    }))
  },
})

export const save = mutation({
  args: { text: v.record(v.string(), v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const text: Record<string, string> = {}
    for (const [key, value] of Object.entries(args.text)) {
      if (!(key in DEFAULTS)) throw new ConvexError(`Unknown field: ${key}`)
      if (value.length > 1000) throw new ConvexError("Keep each field under 1,000 characters.")
      if (value.trim()) text[key] = value.trim()
    }
    const existing = await ctx.db.query("emailCopy").first()
    if (existing) await ctx.db.patch("emailCopy", existing._id, { text })
    else await ctx.db.insert("emailCopy", { text })
    return null
  },
})
