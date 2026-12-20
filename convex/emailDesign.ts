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

// A straight fade drawn over a photo, from one point to another (each 0–1 across and down
// the photo). Saved into a copy of the photo (bakedId), so email apps only see one image.
export const vGradient = v.object({
  id: v.string(),
  from: v.string(),
  fromAlpha: v.number(),
  to: v.string(),
  toAlpha: v.number(),
  x1: v.number(),
  y1: v.number(),
  x2: v.number(),
  y2: v.number(),
})
export type Gradient = Infer<typeof vGradient>

// Which column of the section an item sits in (0 is the first).
const vLayerBase = {
  id: v.string(),
  name: v.string(),
  hidden: v.boolean(),
  col: v.optional(v.number()),
}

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
    gradients: v.optional(v.array(vGradient)),
    // The photo with its gradients (and shape) drawn in; sent in place of imageId.
    bakedId: v.optional(v.id("_storage")),
    align: vAlign,
    href: v.string(),
    space: v.number(),
  }),
  v.object({
    ...vLayerBase,
    kind: v.literal("button"),
    label: v.string(),
    href: v.string(),
    // A second button beside the first.
    second: v.optional(v.object({ label: v.string(), href: v.string() })),
    fill: v.optional(v.string()),
    ink: v.optional(v.string()),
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
  // Space below the content, when it differs from the space above.
  paddingBottom: v.optional(v.number()),
  // A photo behind the section's content (text and buttons sit on top of it).
  imageId: v.optional(v.id("_storage")),
  gradients: v.optional(v.array(vGradient)),
  bakedId: v.optional(v.id("_storage")),
  // Side-by-side columns (1–3). They stack on phones.
  columns: v.optional(v.number()),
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
export const GAP = 24
const WIDTH = 600

export const columnsOf = (s: Section) => Math.min(3, Math.max(1, s.columns ?? 1))

// Width of one column in the 600px email.
export const columnWidth = (n: number) => Math.floor((WIDTH - 2 * SIDE - GAP * (n - 1)) / n)

// The section's items by column, each column in layer order.
export function columnItems(s: Section) {
  const n = columnsOf(s)
  const cols: Item[][] = Array.from({ length: n }, () => [])
  for (const l of itemsOf(s)) cols[Math.min(n - 1, Math.max(0, l.col ?? 0))].push(l)
  return cols
}

// Pixel size of an image in the 600px email (in a column, its share of the column).
export function imageBox(l: Extract<Item, { kind: "image" }>, columns = 1) {
  const full = columns > 1 ? columnWidth(columns) : l.bleed ? WIDTH : WIDTH - 2 * SIDE
  const w = Math.round((full * l.width) / 100)
  return { w, h: l.ratio && !l.bakedId ? Math.round(w * l.ratio) : 0 }
}

// The photo to show: the copy with gradients drawn in, when there is one.
export const shownImage = (p: { imageId?: string; bakedId?: string }) => p.bakedId ?? p.imageId

const BUTTON =
  "display:inline-block;padding:14px 30px;border-radius:999px;font-family:'Fira Sans',Arial,sans-serif;font-weight:700;font-size:13px;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;"

export function sectionsHtml(o: {
  subject: string
  background: Background
  sections: Section[]
  imageUrl: (id: string | undefined) => string | null
  movie: string
  link: string
  siteUrl: string
  // Editor previews only: shown where an image hasn't been chosen yet.
  placeholder?: string
  // Editor only: marks sections, text, images and buttons so they can be edited in place.
  edit?: boolean
}) {
  const mark = (attr: string, id: string) => (o.edit ? ` data-${attr}="${escape(id)}"` : "")
  const bgImage = o.imageUrl(o.background.imageId)
  const bg = color(o.background.color)
  // Phones: 20px side margins, columns stack, and a shaped image keeps its shape as it
  // narrows (its fixed height is for 600px wide).
  const phoneCss = [
    `.ss-pad{padding-left:${PHONE_SIDE}px!important;padding-right:${PHONE_SIDE}px!important}`,
    `.ss-col{display:block!important;max-width:100%!important;width:100%!important}`,
    `.ss-gap{padding-top:24px!important;margin-left:0!important}`,
  ]
  const item = (l: Item, columns: number) => {
    // In a column the column holds the side margins.
    const inCol = columns > 1
    const pad = (bleed?: boolean) =>
      `padding:${Math.max(0, l.space)}px ${bleed || inCol ? 0 : SIDE}px 0;`
    const padClass = (bleed?: boolean) => (bleed || inCol ? "" : ' class="ss-pad"')
    switch (l.kind) {
      case "text":
        return `<tr><td${mark("text", l.id)} align="${l.align}"${padClass()} style="${pad()}${FONTS[l.font]}font-size:${l.size}px;color:${color(l.color)};text-align:${l.align};white-space:pre-line;">${escape(fill(l.text, o.movie))}</td></tr>`
      case "image": {
        const url = o.imageUrl(shownImage(l)) ?? (l.imageId ? null : (o.placeholder ?? null))
        if (!url) return ""
        const { w, h } = imageBox(l, columns)
        const cls = `ss-img-${phoneCss.length}`
        if (h) phoneCss.push(`.${cls}{height:auto!important;aspect-ratio:1/${l.ratio}}`)
        const img = `<img${mark("img", l.id)} src="${escape(url)}" alt="" class="${cls}" width="${w}"${h ? ` height="${h}"` : ""} style="display:inline-block;width:${l.width}%;max-width:100%;height:${h ? `${h}px` : "auto"};object-fit:cover;border:0;">`
        return `<tr><td align="${l.align}"${padClass(l.bleed)} style="${pad(l.bleed)}">${l.href ? `<a href="${escape(l.href)}">${img}</a>` : img}</td></tr>`
      }
      case "button": {
        const style = `${BUTTON}background:${color(l.fill ?? "#f4efe6")};color:${color(l.ink ?? "#0a0a0a")};`
        const one = (label: string, href: string, which = 1) =>
          `<a${mark("btn", l.id)}${o.edit ? ` data-which="${which}"` : ""} href="${escape(href || o.link)}" style="${style}">${escape(fill(label, o.movie))}</a>`
        // Side by side, wrapping under each other when there isn't room.
        const both = l.second
          ? `${one(l.label, l.href)}<span style="display:inline-block;width:10px;height:10px;"></span>${one(l.second.label, l.second.href, 2)}`
          : one(l.label, l.href)
        return `<tr><td align="${l.align}"${padClass()} style="${pad()}text-align:${l.align};">${both}</td></tr>`
      }
    }
  }
  const rows = o.sections
    .filter((s) => !s.hidden)
    .map((sec) => {
      const n = columnsOf(sec)
      const cols = columnItems(sec)
      let content: string
      if (n === 1) {
        content = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cols[0].map((l) => item(l, 1)).join("")}</table>`
      } else {
        // Columns sit side by side and stack on phones. Outlook on Windows gets a table.
        const w = columnWidth(n)
        const parts = cols.map(
          (list, i) =>
            `${i ? `<!--[if mso]></td><td width="${w}" valign="top" style="padding-left:${GAP}px;"><![endif]-->` : ""}<div class="ss-col${i ? " ss-gap" : ""}" style="display:inline-block;width:100%;max-width:${w}px;vertical-align:top;${i ? `margin-left:${GAP}px;` : ""}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${list.map((l) => item(l, n)).join("")}</table></div>`,
        )
        content = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="ss-pad" style="padding:0 ${SIDE}px;font-size:0;"><!--[if mso]><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="${w}" valign="top"><![endif]-->${parts.join("")}<!--[if mso]></td></tr></table><![endif]--></td></tr></table>`
      }
      const secColor = sec.color ? color(sec.color) : ""
      const photo = o.imageUrl(shownImage(sec))
      const h = Math.max(0, sec.height)
      const pad = Math.max(0, sec.padding)
      const padBottom = Math.max(0, sec.paddingBottom ?? sec.padding)
      const cell = `${secColor ? ` bgcolor="${secColor}"` : ""}${photo ? ` background="${escape(photo)}"` : ""}`
      const style = `${secColor ? `background-color:${secColor};` : ""}${photo ? `background-image:url('${escape(photo)}');background-size:cover;background-position:center;` : ""}${h ? `height:${h}px;` : ""}padding:${pad}px 0 ${padBottom}px;vertical-align:${sec.valign};`
      // Outlook on Windows ignores CSS backgrounds: it draws the photo from this instead.
      const vml = photo
        ? [
            `<!--[if gte mso 9]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:${WIDTH}px;${h ? `height:${h}px;` : ""}"><v:fill type="frame" src="${escape(photo)}" color="${secColor || bg}"/><v:textbox style="mso-fit-shape-to-text:true" inset="0,${pad}px,0,${padBottom}px"><![endif]-->`,
            `<!--[if gte mso 9]></v:textbox></v:rect><![endif]-->`,
          ]
        : ["", ""]
      return `<tr><td${mark("sec", sec.id)} valign="${sec.valign}"${h ? ` height="${h}"` : ""}${cell} style="${style}">${vml[0]}${content}${vml[1]}</td></tr>`
    })
    .join("")
  const bgStyle = bgImage
    ? `background:${bg} url('${escape(bgImage)}') center top/cover no-repeat;background-color:${bg};`
    : `background:${bg};`
  return `<!doctype html>
<html xmlns:v="urn:schemas-microsoft-com:vml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(fill(o.subject, o.movie))}</title>
<style>@media (max-width:599px){${phoneCss.join("")}}</style>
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
    .flatMap((s) => columnItems(s).flat())
    .map((l) =>
      l.kind === "text"
        ? fill(l.text, movie)
        : l.kind === "button"
          ? [l, ...(l.second ? [l.second] : [])]
              .map((b) => `${fill(b.label, movie)}: ${b.href || link}`)
              .join("\n")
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
