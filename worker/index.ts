import {
  DEFAULT_DESCRIPTION,
  eventTitle,
  fullTitle,
  metaText,
  PAGES,
  recipeTitle,
  SITE,
} from "../src/page-meta.ts"
import { CITY, EMAIL, INSTAGRAM, referenceHtml, type ReferenceData } from "../src/site-reference.ts"

type Env = { ASSETS: { fetch: (req: Request | string) => Promise<Response> }; CONVEX_URL?: string }

type Meta = {
  kind: "event" | "title" | "recipe"
  name: string
  movie: string | null
  startsAt: number | null
  description: string
  imageUrl: string | null
  event?: {
    venue: string | null
    address: string
    priceCents: number
    soldOut: boolean
    runtimeMinutes: number | null
  }
}

const DEFAULT_IMAGE = "/og.png"
const HOME = { title: "", description: DEFAULT_DESCRIPTION, image: null }
const ROUTES = { experiences: "event", movies: "title", recipes: "recipe" } as const
const STATIC = [
  "/",
  "/experiences",
  "/movies",
  "/recipes",
  "/faq",
  "/contact",
  "/refund-policy",
  "/site-reference",
]
const APP_PATHS = [
  /^\/$/,
  /^\/(experiences|movies|recipes)(\/[^/]+)?$/,
  /^\/(contact|faq|refund-policy|site-reference|find-tickets|sign-in|sign-in-with-link|preferences|chromatic|morphs)$/,
  /^\/(dinners|events|titles)(\/[^/]+)?$/,
  /^\/account(\/tickets\/[^/]+)?$/,
  /^\/checkout\/success$/,
  /^\/tickets\/[^/]+$/,
  /^\/admin(\/.*)?$/,
]

const escape = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)

const longDate = (ts: number) =>
  new Date(ts).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "America/New_York",
  })

async function convex<T>(env: Env, path: string, args: object): Promise<T | undefined> {
  if (!env.CONVEX_URL) return undefined
  try {
    const res = await fetch(`${env.CONVEX_URL}/api/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, args, format: "json" }),
      cf: { cacheTtl: 300, cacheEverything: true },
    } as RequestInit)
    if (!res.ok) return undefined
    const body = (await res.json()) as { status: string; value: T }
    return body.status === "success" ? body.value : undefined
  } catch {
    return undefined
  }
}

async function pageMeta(env: Env, path: string): Promise<PageMeta | null> {
  const fixed = PAGES[path as keyof typeof PAGES]
  if (fixed) return { title: fixed[0], description: fixed[1], image: null, found: true }
  if (path === "/") return { ...HOME, found: true }
  const [, section, slug] = path.split("/")
  const kind = ROUTES[section as keyof typeof ROUTES]
  if (!kind || !slug) return null
  const meta = await convex<Meta | null>(env, "seo:meta", { kind, slug: decodeURIComponent(slug) })
  if (meta === undefined) return null
  if (meta === null) return { ...HOME, found: false }
  const title =
    meta.kind === "event"
      ? eventTitle(
          meta.movie ?? undefined,
          meta.startsAt === null ? "Coming soon" : longDate(meta.startsAt),
        )
      : meta.kind === "recipe"
        ? recipeTitle(meta.name, meta.movie ?? undefined)
        : meta.name
  const ld =
    meta.kind === "event" && meta.event && meta.startsAt !== null
      ? eventLd(meta, meta.startsAt, meta.event, path)
      : undefined
  return { title, description: meta.description, image: meta.imageUrl, found: true, ld }
}

const organization = (origin: string) => ({
  "@type": "Organization",
  "@id": `${origin}/#organization`,
  name: SITE,
  url: `${origin}/`,
  logo: `${origin}/mark.png`,
  email: EMAIL,
  sameAs: [INSTAGRAM],
  description: `A dinner-and-a-movie experience in ${CITY}: we screen a film and cook the food you see on screen, serving each course with its scene.`,
  areaServed: {
    "@type": "City",
    name: "Pittsburgh",
    containedInPlace: { "@type": "State", name: "Pennsylvania" },
  },
})

function eventLd(meta: Meta, startsAt: number, e: NonNullable<Meta["event"]>, path: string) {
  return (origin: string) => ({
    "@type": "Event",
    name: `${meta.name}: Dinner and a Movie in Pittsburgh`,
    description: meta.description || undefined,
    startDate: new Date(startsAt).toISOString(),
    endDate: e.runtimeMinutes
      ? new Date(startsAt + e.runtimeMinutes * 60_000).toISOString()
      : undefined,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    image: meta.imageUrl ? [meta.imageUrl] : undefined,
    location: {
      "@type": "Place",
      name: e.venue ?? SITE,
      address: {
        "@type": "PostalAddress",
        streetAddress: e.address,
        addressLocality: "Pittsburgh",
        addressRegion: "PA",
        addressCountry: "US",
      },
    },
    offers: {
      "@type": "Offer",
      price: (e.priceCents / 100).toFixed(2),
      priceCurrency: "USD",
      availability: e.soldOut ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
      url: origin + path,
    },
    organizer: { "@id": `${origin}/#organization` },
  })
}

type PageMeta = {
  title: string
  description: string
  image: string | null
  found: boolean
  ld?: (origin: string) => object
}

function rewrite(html: string, origin: string, path: string, meta: PageMeta, body?: string) {
  const title = escape(fullTitle(meta.title))
  const description = escape(metaText(meta.description))
  const image = escape(meta.image ?? origin + DEFAULT_IMAGE)
  const url = escape(origin + (path === "/" ? "/" : path))
  const graph = [
    organization(origin),
    path === "/"
      ? {
          "@type": "WebSite",
          "@id": `${origin}/#website`,
          name: SITE,
          url: `${origin}/`,
          publisher: { "@id": `${origin}/#organization` },
        }
      : null,
    meta.ld?.(origin) ?? null,
  ].filter(Boolean)
  const ld = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(
    /</g,
    "\\u003c",
  )
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escape(SITE)}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    meta.found
      ? `<link rel="canonical" href="${url}" />`
      : `<meta name="robots" content="noindex" />`,
    `<script type="application/ld+json">${ld}</script>`,
  ].join("\n    ")
  return html
    .replace(/<title>[\s\S]*?<\/title>/, "")
    .replace(/<meta\s+name="description"[\s\S]*?\/>/, "")
    .replace(/<meta\s+property="og:[^"]+"[\s\S]*?\/>/g, "")
    .replace(/<meta\s+name="twitter:card"[\s\S]*?\/>/, "")
    .replace("</head>", `  ${tags}\n  </head>`)
    .replace(/<div id="root"([^>]*)><\/div>/, (m, attrs) =>
      body ? `<div id="root"${attrs}>${body}</div>` : m,
    )
    .replace(/\n\s*\n(\s*\n)+/g, "\n")
}

async function sitemap(env: Env, origin: string) {
  const items = (await convex<{ path: string; updated: number }[]>(env, "seo:sitemap", {})) ?? []
  const urls = [
    ...STATIC.map((path) => `<url><loc>${origin}${path}</loc></url>`),
    ...items.map(
      (i) =>
        `<url><loc>${escape(origin + i.path)}</loc><lastmod>${new Date(i.updated).toISOString().slice(0, 10)}</lastmod></url>`,
    ),
  ]
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`,
    {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
      },
    },
  )
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname.replace(/\/+$/, "") || "/"
    if (path === "/sitemap.xml") return sitemap(env, url.origin)

    const isApp = APP_PATHS.some((re) => re.test(path))
    if (!isApp) {
      const asset = await env.ASSETS.fetch(req)
      if (asset.status !== 404) return asset
    }
    const res = await env.ASSETS.fetch(new Request(new URL("/", url), req))
    const meta = isApp
      ? ((await pageMeta(env, path)) ?? { ...HOME, found: true })
      : { ...HOME, found: false }
    const headers = new Headers(res.headers)
    headers.delete("Content-Length")
    headers.delete("ETag")
    // Private ticket links are never indexed.
    if (!meta.found || path.startsWith("/tickets/")) headers.set("X-Robots-Tag", "noindex")
    const body =
      path === "/site-reference"
        ? referenceHtml(await convex<ReferenceData>(env, "seo:reference", {}))
        : undefined
    return new Response(rewrite(await res.text(), url.origin, path, meta, body), {
      status: meta.found ? 200 : 404,
      headers,
    })
  },
}
