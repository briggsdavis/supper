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

// Older designs (a flat list of blocks) open as one section; see sectionsOf.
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

// ---- Sections ----
// The email is a stack of sections; each holds items (text, images, buttons) top to bottom.
// Gradients and fill images came from an earlier version: still accepted, never shown.

const vLayerBase = { id: v.string(), name: v.string(), hidden: v.boolean() }

export const vLayer = v.union(
  v.object({
    ...vLayerBase,
    kind: v.literal("text"),
    text: v.string(),
    font: v.union(v.literal("body"), v.literal("title"), v.literal("italic"), v.literal("label")),
    size: v.number(),
    color: v.string(),
    align: vAlign,
    space: v.number(),
  }),
  v.object({
    ...vLayerBase,
    kind: v.literal("image"),
    imageId: v.optional(v.id("_storage")),
    fill: v.boolean(),
    width: v.number(),
    // Height as a share of the width (0.5625 is 16:9). 0 or missing keeps the photo's own shape.
    ratio: v.optional(v.number()),
    // Edge to edge: ignores the section's side margins.
    bleed: v.optional(v.boolean()),
    align: vAlign,
    href: v.string(),
    space: v.number(),
  }),
  v.object({
    ...vLayerBase,
    kind: v.literal("button"),
    label: v.string(),
    href: v.string(),
    align: vAlign,
    space: v.number(),
  }),
  v.object({
    ...vLayerBase,
    kind: v.literal("gradient"),
    from: v.string(),
    fromOpacity: v.number(),
    to: v.string(),
    toOpacity: v.number(),
    angle: v.number(),
  }),
)

export const vSection = v.object({
  id: v.string(),
  name: v.string(),
  hidden: v.boolean(),
  // "" is see-through: the email background shows.
  color: v.string(),
  height: v.number(),
  valign: v.union(v.literal("top"), v.literal("middle"), v.literal("bottom")),
  padding: v.number(),
  layers: v.array(vLayer),
})

export type Layer = Infer<typeof vLayer>
export type Section = Infer<typeof vSection>
export type Item = Exclude<Layer, { kind: "gradient" }>
export type ItemKind = Item["kind"]

// The items an email shows: no gradients, nothing hidden.
export const itemsOf = (s: Section) =>
  s.layers.filter((l): l is Item => l.kind !== "gradient" && !l.hidden)

export const SIDE = 32
export const PHONE_SIDE = 20
const WIDTH = 600

// Pixel size of an image in the 600px email.
export function imageBox(l: Extract<Item, { kind: "image" }>) {
  const w = Math.round(((l.bleed ? WIDTH : WIDTH - 2 * SIDE) * l.width) / 100)
  return { w, h: l.ratio ? Math.round(w * l.ratio) : 0 }
}

export function sectionsHtml(o: {
  subject: string
  background: Background
  sections: Section[]
  imageUrl: (id: string | undefined) => string | null
  movie: string
  link: string
  siteUrl: string
}) {
  const bgImage = o.imageUrl(o.background.imageId)
  const bg = color(o.background.color)
  // Phones: the editor's phone view uses 20px side margins, and a shaped image keeps its
  // shape as it narrows (its fixed height is for 600px wide).
  const phoneCss = [
    `.ss-pad{padding-left:${PHONE_SIDE}px!important;padding-right:${PHONE_SIDE}px!important}`,
  ]
  const rows = o.sections
    .filter((s) => !s.hidden)
    .map((sec) => {
      const content = itemsOf(sec)
        .map((l) => {
          const pad = (bleed?: boolean) =>
            `padding:${Math.max(0, l.space)}px ${bleed ? 0 : SIDE}px 0;`
          const padClass = (bleed?: boolean) => (bleed ? "" : ' class="ss-pad"')
          switch (l.kind) {
            case "text":
              return `<tr><td align="${l.align}"${padClass()} style="${pad()}${FONTS[l.font]}font-size:${l.size}px;color:${color(l.color)};text-align:${l.align};white-space:pre-line;">${escape(fill(l.text, o.movie))}</td></tr>`
            case "image": {
              const url = o.imageUrl(l.imageId)
              if (!url) return ""
              const { w, h } = imageBox(l)
              const cls = `ss-img-${phoneCss.length}`
              if (h) phoneCss.push(`.${cls}{height:auto!important;aspect-ratio:1/${l.ratio}}`)
              const img = `<img src="${escape(url)}" alt="" class="${cls}" width="${w}"${h ? ` height="${h}"` : ""} style="display:inline-block;width:${l.width}%;max-width:100%;height:${h ? `${h}px` : "auto"};object-fit:cover;border:0;">`
              return `<tr><td align="${l.align}"${padClass(l.bleed)} style="${pad(l.bleed)}">${l.href ? `<a href="${escape(l.href)}">${img}</a>` : img}</td></tr>`
            }
            case "button":
              return `<tr><td align="${l.align}"${padClass()} style="${pad()}"><a href="${escape(l.href || o.link)}" style="display:inline-block;padding:16px 36px;border-radius:999px;background:#f4efe6;color:#0a0a0a;font-family:'Fira Sans',Arial,sans-serif;font-weight:700;font-size:14px;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;">${escape(fill(l.label, o.movie))}</a></td></tr>`
          }
        })
        .join("")
      const secColor = sec.color ? color(sec.color) : ""
      const h = Math.max(0, sec.height)
      return `<tr><td valign="${sec.valign}"${h ? ` height="${h}"` : ""}${secColor ? ` bgcolor="${secColor}"` : ""} style="${secColor ? `background-color:${secColor};` : ""}${h ? `height:${h}px;` : ""}padding:${Math.max(0, sec.padding)}px 0;vertical-align:${sec.valign};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${content}</table>
</td></tr>`
    })
    .join("")
  const bgStyle = bgImage
    ? `background:${bg} url('${escape(bgImage)}') center top/cover no-repeat;background-color:${bg};`
    : `background:${bg};`
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(fill(o.subject, o.movie))}</title>
<style>@media (max-width:600px){${phoneCss.join("")}}</style>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500&family=Fira+Sans:wght@400;700;900&family=Playfair+Display:ital,wght@1,500&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${bg};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${bg}" style="${bgStyle}"${bgImage ? ` background="${escape(bgImage)}"` : ""}>
<tr><td align="center" style="padding:0 0 48px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
${rows}
<tr><td align="center" style="padding:48px 32px 0;"><img src="${o.siteUrl}/email-wordmark.png" width="160" alt="Scenes &amp; Supper" style="display:block;width:160px;height:auto;"></td></tr>
</table>
</td></tr></table>
</body></html>`
}

export function sectionsText(sections: Section[], movie: string, link: string) {
  return sections
    .filter((s) => !s.hidden)
    .flatMap(itemsOf)
    .map((l) =>
      l.kind === "text"
        ? fill(l.text, movie)
        : l.kind === "button"
          ? `${fill(l.label, movie)}: ${l.href || link}`
          : "",
    )
    .filter(Boolean)
    .join("\n\n")
}

const LAYER_NAMES = { text: "Text", image: "Image", button: "Button", gradient: "Gradient" }

// Designs saved before sections existed: their blocks become one section.
export function sectionsOf(design: { sections?: Section[]; blocks?: Block[] }): Section[] {
  if (design.sections) return design.sections
  const blocks = design.blocks ?? []
  if (blocks.length === 0) return []
  return [
    {
      id: "section-1",
      name: "Section 1",
      hidden: false,
      color: "",
      height: 0,
      valign: "top",
      padding: 24,
      layers: blocks.map((b): Layer => {
        const base = { id: b.id, name: LAYER_NAMES[b.kind], hidden: false }
        switch (b.kind) {
          case "gradient":
            return {
              ...base,
              kind: "gradient",
              from: b.from,
              fromOpacity: 100,
              to: b.to,
              toOpacity: 100,
              angle: b.angle,
            }
          case "image":
            return { ...base, ...b, fill: false }
          default:
            return { ...base, ...b }
        }
      }),
    },
  ]
}
