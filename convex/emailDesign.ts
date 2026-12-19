// Emails designed in the admin's email builder: a background and a stack of blocks.
// Shared by the Convex functions (sending) and the builder (live preview), so no server
// imports here. Blocks stack top to bottom, which is the one layout every email app keeps.
import { v, type Infer } from "convex/values"

const vAlign = v.union(v.literal("left"), v.literal("center"), v.literal("right"))

export const vBlock = v.union(
  v.object({
    id: v.string(),
    kind: v.literal("text"),
    text: v.string(),
    // The fonts the current emails use.
    font: v.union(v.literal("body"), v.literal("title"), v.literal("italic"), v.literal("label")),
    size: v.number(),
    color: v.string(),
    align: vAlign,
    space: v.number(),
  }),
  v.object({
    id: v.string(),
    kind: v.literal("image"),
    imageId: v.optional(v.id("_storage")),
    width: v.number(),
    align: vAlign,
    href: v.string(),
    space: v.number(),
  }),
  v.object({
    id: v.string(),
    kind: v.literal("button"),
    label: v.string(),
    // Empty means the role's own link (the ticket page, the experience page…).
    href: v.string(),
    align: vAlign,
    space: v.number(),
  }),
  v.object({
    id: v.string(),
    kind: v.literal("gradient"),
    from: v.string(),
    to: v.string(),
    angle: v.number(),
    height: v.number(),
    space: v.number(),
  }),
)

export const vBackground = v.object({
  color: v.string(),
  imageId: v.optional(v.id("_storage")),
})

export type Block = Infer<typeof vBlock>
export type Background = Infer<typeof vBackground>
export type BlockKind = Block["kind"]

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const color = (c: string) => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : "#f4efe6")

const FONTS = {
  body: "font-family:'Fira Sans',Arial,sans-serif;font-weight:400;line-height:1.6;",
  title:
    "font-family:'Fira Sans',Arial,sans-serif;font-weight:900;line-height:0.95;letter-spacing:-0.03em;text-transform:uppercase;",
  italic: "font-family:'Playfair Display',Georgia,serif;font-style:italic;line-height:1.3;",
  label:
    "font-family:'Space Grotesk',Arial,sans-serif;letter-spacing:0.08em;text-transform:uppercase;line-height:1.5;",
} as const

export const FONT_NAMES = {
  body: "Body text",
  title: "Big title",
  italic: "Italic line",
  label: "Small label",
} as const

const fill = (text: string, movie: string) => text.replaceAll("{movie}", movie)

export function designHtml(o: {
  subject: string
  background: Background
  blocks: Block[]
  imageUrl: (id: string | undefined) => string | null
  movie: string
  // The role's own link, for buttons left on "this email's link".
  link: string
  siteUrl: string
}) {
  const bgImage = o.imageUrl(o.background.imageId)
  const bg = color(o.background.color)
  const rows = o.blocks
    .map((b) => {
      const pad = `padding:${Math.max(0, b.space)}px 32px 0;`
      switch (b.kind) {
        case "text":
          return `<tr><td align="${b.align}" style="${pad}${FONTS[b.font]}font-size:${b.size}px;color:${color(b.color)};text-align:${b.align};white-space:pre-line;">${escape(fill(b.text, o.movie))}</td></tr>`
        case "image": {
          const url = o.imageUrl(b.imageId)
          if (!url) return ""
          const img = `<img src="${escape(url)}" alt="" width="${Math.round(5.36 * b.width)}" style="display:inline-block;width:${b.width}%;max-width:100%;height:auto;border:0;">`
          return `<tr><td align="${b.align}" style="${pad}">${b.href ? `<a href="${escape(b.href)}">${img}</a>` : img}</td></tr>`
        }
        case "button":
          return `<tr><td align="${b.align}" style="${pad}"><a href="${escape(b.href || o.link)}" style="display:inline-block;padding:16px 36px;border-radius:999px;background:#f4efe6;color:#0a0a0a;font-family:'Fira Sans',Arial,sans-serif;font-weight:700;font-size:14px;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;">${escape(fill(b.label, o.movie))}</a></td></tr>`
        case "gradient":
          return `<tr><td style="${pad}"><div style="height:${Math.max(4, b.height)}px;border-radius:12px;background-color:${color(b.from)};background-image:linear-gradient(${b.angle}deg,${color(b.from)},${color(b.to)});"></div></td></tr>`
      }
    })
    .join("")
  const bgStyle = bgImage
    ? `background:${bg} url('${escape(bgImage)}') center top/cover no-repeat;background-color:${bg};`
    : `background:${bg};`
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(fill(o.subject, o.movie))}</title>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500&family=Fira+Sans:wght@400;700;900&family=Playfair+Display:ital,wght@1,500&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${bg};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${bg}" style="${bgStyle}"${bgImage ? ` background="${escape(bgImage)}"` : ""}>
<tr><td align="center" style="padding:32px 0 48px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
${rows}
<tr><td align="center" style="padding:48px 32px 0;"><img src="${o.siteUrl}/email-wordmark.png" width="160" alt="Scenes &amp; Supper" style="display:block;width:160px;height:auto;"></td></tr>
</table>
</td></tr></table>
</body></html>`
}

// The plain-text copy every email also carries.
export function designText(blocks: Block[], movie: string, link: string) {
  return blocks
    .map((b) =>
      b.kind === "text"
        ? fill(b.text, movie)
        : b.kind === "button"
          ? `${fill(b.label, movie)}: ${b.href || link}`
          : "",
    )
    .filter(Boolean)
    .join("\n\n")
}
