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

// ---- Layered sections ----
// The email is a stack of sections. In a section, FILL layers (gradients, and images set to
// fill) cover the section and stack in layer order; CONTENT layers (text, buttons, smaller
// images) sit on top of every fill, top to bottom in layer order. Layer 0 is the top of the
// Layers panel: the frontmost fill, and the first content line.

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
    // On: covers the whole section, behind the content. Off: sits in the content.
    fill: v.boolean(),
    width: v.number(),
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
    // 0 to 100: 0 is fully transparent, so a gradient can fade a colour into nothing.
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
export type LayerKind = Layer["kind"]

export const isFill = (l: Layer) => l.kind === "gradient" || (l.kind === "image" && l.fill)

export function rgba(hex: string, opacity: number) {
  const h = color(hex).slice(1)
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6)
  const n = parseInt(full, 16)
  const a = Math.max(0, Math.min(100, opacity)) / 100
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

// The CSS background for a section's fills, frontmost first (as CSS lists them).
export function fillCss(section: Section, imageUrl: (id: string | undefined) => string | null) {
  const layers = section.layers.filter((l) => !l.hidden && isFill(l))
  const images: string[] = []
  const sizes: string[] = []
  for (const l of layers) {
    if (l.kind === "gradient") {
      images.push(
        `linear-gradient(${l.angle}deg,${rgba(l.from, l.fromOpacity)},${rgba(l.to, l.toOpacity)})`,
      )
      sizes.push("100% 100%")
    } else if (l.kind === "image") {
      const url = imageUrl(l.imageId)
      if (!url) continue
      images.push(`url('${url.replace(/'/g, "%27")}')`)
      sizes.push("cover")
    }
  }
  const firstImage = layers.find((l) => l.kind === "image" && imageUrl(l.imageId))
  return {
    image: images.join(","),
    size: sizes.join(","),
    // Outlook only shows one plain background image.
    fallbackImage: firstImage && firstImage.kind === "image" ? imageUrl(firstImage.imageId) : null,
  }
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
  const rows = o.sections
    .filter((s) => !s.hidden)
    .map((sec) => {
      const fills = fillCss(sec, o.imageUrl)
      const content = sec.layers
        .filter((l) => !l.hidden && !isFill(l))
        .map((l) => {
          const pad = `padding:${Math.max(0, l.kind === "gradient" ? 0 : l.space)}px 0 0;`
          switch (l.kind) {
            case "text":
              return `<tr><td align="${l.align}" style="${pad}${FONTS[l.font]}font-size:${l.size}px;color:${color(l.color)};text-align:${l.align};white-space:pre-line;">${escape(fill(l.text, o.movie))}</td></tr>`
            case "image": {
              const url = o.imageUrl(l.imageId)
              if (!url) return ""
              const img = `<img src="${escape(url)}" alt="" width="${Math.round(5.36 * l.width)}" style="display:inline-block;width:${l.width}%;max-width:100%;height:auto;border:0;">`
              return `<tr><td align="${l.align}" style="${pad}">${l.href ? `<a href="${escape(l.href)}">${img}</a>` : img}</td></tr>`
            }
            case "button":
              return `<tr><td align="${l.align}" style="${pad}"><a href="${escape(l.href || o.link)}" style="display:inline-block;padding:16px 36px;border-radius:999px;background:#f4efe6;color:#0a0a0a;font-family:'Fira Sans',Arial,sans-serif;font-weight:700;font-size:14px;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;">${escape(fill(l.label, o.movie))}</a></td></tr>`
            default:
              return ""
          }
        })
        .join("")
      const secColor = sec.color ? color(sec.color) : ""
      const style = [
        secColor && `background-color:${secColor};`,
        fills.image &&
          `background-image:${fills.image};background-size:${fills.size};background-position:center;background-repeat:no-repeat;`,
      ]
        .filter(Boolean)
        .join("")
      return `<tr><td valign="${sec.valign}" height="${Math.max(0, sec.height)}"${secColor ? ` bgcolor="${secColor}"` : ""}${fills.fallbackImage ? ` background="${escape(fills.fallbackImage)}"` : ""} style="${style}height:${Math.max(0, sec.height)}px;padding:${Math.max(0, sec.padding)}px 32px;vertical-align:${sec.valign};">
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
    .flatMap((s) => s.layers.filter((l) => !l.hidden))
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
