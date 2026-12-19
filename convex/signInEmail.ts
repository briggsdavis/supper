import { v } from "convex/values"
import { components } from "./_generated/api"
import { internalMutation } from "./_generated/server"
import { SITE_URL } from "./email"
import { emailCopy } from "./emailCopy"
import { designedEmail } from "./emailDesigns"
import { signInHtml } from "./emailTemplate"

// The sign-in add-on only sends a plain-text email. It hands that email to whichever
// Resend `sendEmail` mutation we give it, so we give it this one: it keeps the add-on's
// link, swaps in our subject and styled HTML, and passes everything on to Resend.
export const send = internalMutation({
  args: {
    options: v.object({
      apiKey: v.string(),
      testMode: v.boolean(),
      initialBackoffMs: v.number(),
      retryAttempts: v.number(),
      onEmailEvent: v.optional(v.object({ fnHandle: v.string() })),
    }),
    from: v.string(),
    to: v.array(v.string()),
    subject: v.optional(v.string()),
    text: v.optional(v.string()),
    html: v.optional(v.string()),
    cc: v.optional(v.array(v.string())),
    bcc: v.optional(v.array(v.string())),
    replyTo: v.optional(v.array(v.string())),
    headers: v.optional(v.array(v.object({ name: v.string(), value: v.string() }))),
    idempotencyKey: v.optional(v.string()),
    template: v.optional(
      v.object({
        id: v.string(),
        variables: v.optional(v.record(v.string(), v.union(v.string(), v.number()))),
      }),
    ),
  },
  returns: v.string(),
  handler: async (ctx, args) => {
    const link = args.text?.match(/https?:\/\/\S+/)?.[0]
    // If the add-on's wording ever changes so no link is found, send its email untouched.
    if (!link) return await ctx.runMutation(components.resend.lib.sendEmail, args)
    const minutes = Number(args.text?.match(/after (\d+) minutes?/)?.[1] ?? 10)
    const copy = await emailCopy(ctx, "")
    const custom = await designedEmail(ctx, "sign-in", { movie: "", link })
    if (custom)
      return await ctx.runMutation(components.resend.lib.sendEmail, {
        ...args,
        subject: custom.subject,
        text: custom.text,
        html: custom.html,
      })
    const text = [
      copy.signInIntro,
      "",
      link,
      "",
      `This link works once, for ${minutes} minutes, and only in the browser you asked for it from. If you didn't ask to sign in, you can ignore this email.`,
    ].join("\n")
    return await ctx.runMutation(components.resend.lib.sendEmail, {
      ...args,
      subject: copy.signInSubject,
      text,
      html: signInHtml({ link, copy, siteUrl: SITE_URL, minutes }),
    })
  },
})
